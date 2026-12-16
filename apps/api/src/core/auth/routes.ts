/**
 * Platform-level auth routes. These run on the privileged connection (no tenant transaction)
 * because they create tenants and look users up across tenants, and every query is explicitly
 * scoped to the authenticated user, or to the person a link or ticket belongs to.
 */
import {
  acceptInviteSchema,
  forgotPasswordSchema,
  joinInviteSchema,
  loginCodeSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from '@oboo/shared';
import { and, asc, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Executor, Tx } from '../../db/client';
import {
  auditLogs,
  invitations,
  loginTickets,
  memberships,
  passwordResets,
  roles,
  sampleCompanies,
  sessions,
  tenants,
  users,
} from '../../db/schema';
import { createCompany } from '../companies';
import { AppError, conflict, forbidden, unauthorized } from '../errors';
import { mailMode, resetEmail, sendEmail } from '../mail';
import { sampleCompany } from '../sample/service';
import { requireAuth } from './guards';
import { buildMe } from './me';
import { burnPasswordCheck, hashPassword, verifyPassword } from './password';
import { newToken } from './secrets';
import { clearSessionCookie, createSession, hashToken } from './sessions';
import { checkCode } from './two-factor';

export const RESET_MINUTES = 30;
/** Reset emails for one address in an hour; more are quietly not sent. */
export const RESETS_PER_HOUR = 3;
export const TICKET_MINUTES = 5;

const linkGone = (what: string) =>
  new AppError(410, 'link_expired', `This ${what} link has run out or was already used. Ask for a new one.`);

/** The invitation behind a link, if it is still open. */
async function openInvitation(app: FastifyInstance, token: string) {
  const [row] = await app.db
    .select({
      id: invitations.id,
      tenantId: invitations.tenantId,
      email: invitations.email,
      name: invitations.name,
      roleId: invitations.roleId,
      roleName: roles.name,
      company: tenants.name,
      inviter: users.name,
    })
    .from(invitations)
    .innerJoin(tenants, eq(tenants.id, invitations.tenantId))
    .innerJoin(roles, eq(roles.id, invitations.roleId))
    .leftJoin(users, eq(users.id, invitations.invitedBy))
    .where(
      and(
        eq(invitations.tokenHash, hashToken(token)),
        isNull(invitations.acceptedAt),
        isNull(invitations.cancelledAt),
        gt(invitations.expiresAt, new Date()),
        eq(tenants.status, 'active'),
      ),
    );
  if (!row) throw linkGone('invite');
  return row;
}
type Invite = Awaited<ReturnType<typeof openInvitation>>;

/** Makes the person an active member with the invited role, and closes the invitation, once. */
async function acceptInto(tx: Tx, invite: Invite, userId: string, name: string) {
  const [closed] = await tx
    .update(invitations)
    .set({ acceptedAt: new Date(), acceptedBy: userId })
    .where(
      and(eq(invitations.id, invite.id), isNull(invitations.acceptedAt), isNull(invitations.cancelledAt)),
    )
    .returning({ id: invitations.id });
  if (!closed) throw linkGone('invite');
  const [member] = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.tenantId, invite.tenantId), eq(memberships.userId, userId)));
  if (member) {
    await tx
      .update(memberships)
      .set({ roleId: invite.roleId, status: 'active' })
      .where(eq(memberships.id, member.id));
  } else {
    await tx.insert(memberships).values({ tenantId: invite.tenantId, userId, roleId: invite.roleId });
  }
  await tx.insert(auditLogs).values({
    tenantId: invite.tenantId,
    userId,
    action: 'invite',
    entity: 'user',
    entityId: userId,
    summary: `${name} joined as ${invite.roleName}`,
  });
}

export async function authRoutes(app: FastifyInstance) {
  const rateLimit = { rateLimit: { max: app.config.authRateLimit, timeWindow: '1 minute' } };

  /** Opens a session after the password (and the code, with 2-step on), in the company asked for. */
  async function finishLogin(
    req: FastifyRequest,
    reply: FastifyReply,
    userId: string,
    tenantSlug?: string | null,
  ) {
    const rows = await app.db
      .select({
        id: tenants.id,
        slug: tenants.slug,
        sample: sampleCompanies.sampleId,
        ready: sampleCompanies.readyAt,
      })
      .from(memberships)
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .leftJoin(sampleCompanies, eq(sampleCompanies.sampleId, tenants.id))
      .where(
        and(eq(memberships.userId, userId), eq(memberships.status, 'active'), eq(tenants.status, 'active')),
      )
      .orderBy(asc(memberships.createdAt));
    // Signing in opens a real company. The sample shop is one click away from there.
    const companies = rows.filter((c) => !c.sample || c.ready);
    const tenant =
      companies.find((c) => c.slug === tenantSlug) ??
      companies.find((c) => !c.sample) ??
      companies[0] ??
      null;

    await app.db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, userId));
    await createSession(app.db, req, reply, { userId, tenantId: tenant?.id ?? null });
    return buildMe(app.db, userId, tenant?.id ?? null);
  }

  /** With 2-step on there is no session yet: the browser gets a ticket to bring back with the code. */
  async function twoFactorTicket(userId: string, tenantSlug?: string | null) {
    await app.db
      .delete(loginTickets)
      .where(and(eq(loginTickets.userId, userId), lt(loginTickets.expiresAt, new Date())));
    const { token, hash } = newToken();
    await app.db.insert(loginTickets).values({
      userId,
      tokenHash: hash,
      tenantSlug: tenantSlug ?? null,
      expiresAt: new Date(Date.now() + TICKET_MINUTES * 60_000),
    });
    return { twoFactor: { ticket: token } };
  }

  app.post('/signup', { config: rateLimit }, async (req, reply) => {
    const input = signupSchema.parse(req.body);
    const [existing] = await app.db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${input.email}`);
    if (existing) throw conflict('An account with this email already exists. Sign in instead.');

    const passwordHash = await hashPassword(input.password, app.config.scryptCost);
    const { userId, tenantId } = await app.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email: input.email, name: input.name, passwordHash, passwordChangedAt: new Date() })
        .returning({ id: users.id });
      const tenantId = await createCompany(tx, {
        name: input.companyName,
        settings: { currency: 'USD', timezone: 'UTC', fiscalYearStartMonth: 1 },
        ownerId: user.id,
      });
      return { userId: user.id, tenantId };
    });

    await createSession(app.db, req, reply, { userId, tenantId });
    return reply.status(201).send(await buildMe(app.db, userId, tenantId));
  });

  app.post('/login', { config: rateLimit }, async (req, reply) => {
    const input = loginSchema.parse(req.body);
    const [user] = await app.db
      .select({
        id: users.id,
        passwordHash: users.passwordHash,
        isActive: users.isActive,
        twoFactorAt: users.twoFactorAt,
      })
      .from(users)
      .where(sql`lower(${users.email}) = ${input.email}`);
    if (!user) {
      await burnPasswordCheck(input.password, app.config.scryptCost);
      throw unauthorized('Incorrect email or password');
    }
    if (!(await verifyPassword(input.password, user.passwordHash)) || !user.isActive) {
      throw unauthorized('Incorrect email or password');
    }
    if (user.twoFactorAt) return twoFactorTicket(user.id, input.tenantSlug);
    return finishLogin(req, reply, user.id, input.tenantSlug);
  });

  /** The second step: the code from the app, or a backup code, with the ticket from the first. */
  app.post('/login/code', { config: rateLimit }, async (req, reply) => {
    const input = loginCodeSchema.parse(req.body);
    const [ticket] = await app.db
      .select({ id: loginTickets.id, userId: loginTickets.userId, tenantSlug: loginTickets.tenantSlug })
      .from(loginTickets)
      .innerJoin(users, eq(users.id, loginTickets.userId))
      .where(
        and(
          eq(loginTickets.tokenHash, hashToken(input.ticket)),
          gt(loginTickets.expiresAt, new Date()),
          eq(users.isActive, true),
        ),
      );
    if (!ticket) throw new AppError(401, 'ticket_expired', 'That took too long. Sign in again.');
    await checkCode(app.db, app.secretKey, ticket.userId, input.code);
    await app.db.delete(loginTickets).where(eq(loginTickets.id, ticket.id));
    return finishLogin(req, reply, ticket.userId, ticket.tenantSlug);
  });

  app.post('/logout', async (req, reply) => {
    if (req.auth) await app.db.delete(sessions).where(eq(sessions.id, req.auth.sessionId));
    clearSessionCookie(req, reply);
    return { ok: true };
  });

  app.get('/me', { preHandler: requireAuth }, async (req) =>
    buildMe(app.db, req.auth!.userId, req.auth!.tenantId),
  );

  app.post('/switch-company', { preHandler: requireAuth }, async (req) => {
    const { tenantId } = z.object({ tenantId: z.uuid() }).parse(req.body);
    const [member] = await app.db
      .select({ id: memberships.id })
      .from(memberships)
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.userId, req.auth!.userId),
          eq(memberships.status, 'active'),
          eq(tenants.status, 'active'),
        ),
      );
    if (!member) throw forbidden('You are not a member of that company');
    const sample = await sampleCompany(app.db, tenantId);
    if (sample && !sample.readyAt) throw conflict('The sample shop is still being filled');
    await app.db.update(sessions).set({ tenantId }).where(eq(sessions.id, req.auth!.sessionId));
    return buildMe(app.db, req.auth!.userId, tenantId);
  });

  // ---------- forgot password ----------

  /**
   * Always answers the same, so nobody can find out which emails have an account. A person gets at
   * most a few emails an hour; asking again makes the older links stop working.
   */
  app.post('/forgot', { config: rateLimit }, async (req) => {
    const input = forgotPasswordSchema.parse(req.body);
    const [user] = await app.db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(and(sql`lower(${users.email}) = ${input.email}`, eq(users.isActive, true)));
    if (user) {
      const [recent] = await app.db
        .select({ n: sql<number>`count(*)::int` })
        .from(passwordResets)
        .where(
          and(
            eq(passwordResets.userId, user.id),
            gt(passwordResets.createdAt, new Date(Date.now() - 3_600_000)),
          ),
        );
      if ((recent?.n ?? 0) < RESETS_PER_HOUR) {
        const { token, hash } = newToken();
        await app.db
          .update(passwordResets)
          .set({ usedAt: new Date() })
          .where(and(eq(passwordResets.userId, user.id), isNull(passwordResets.usedAt)));
        await app.db.insert(passwordResets).values({
          userId: user.id,
          tokenHash: hash,
          expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000),
        });
        const email = resetEmail({
          to: user.email,
          name: user.name,
          url: `${app.config.appUrl}/reset#${token}`,
          minutes: RESET_MINUTES,
        });
        // A real email service is slow: send after answering, so the answer takes about as long
        // for an email with an account as for one without.
        const sending = sendEmail(app, email).catch((err) => req.log.error({ err }, 'reset email failed'));
        if (mailMode(app.config) === 'mailbox') await sending;
      }
    }
    return { ok: true };
  });

  /** Whether a reset link still works, so the page can say so before anyone types a password. */
  app.post('/reset/check', { config: rateLimit }, async (req) => {
    const { token } = z.object({ token: z.string().max(200) }).parse(req.body);
    const [row] = await app.db
      .select({ email: users.email })
      .from(passwordResets)
      .innerJoin(users, eq(users.id, passwordResets.userId))
      .where(
        and(
          eq(passwordResets.tokenHash, hashToken(token)),
          isNull(passwordResets.usedAt),
          gt(passwordResets.expiresAt, new Date()),
          eq(users.isActive, true),
        ),
      );
    if (!row) throw linkGone('reset');
    return { email: row.email };
  });

  /** Saves the new password, signs the person out everywhere, and signs them in here. */
  app.post('/reset', { config: rateLimit }, async (req, reply) => {
    const input = resetPasswordSchema.parse(req.body);
    const passwordHash = await hashPassword(input.password, app.config.scryptCost);
    const user = await app.db.transaction(async (tx) => {
      const [used] = await tx
        .update(passwordResets)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(passwordResets.tokenHash, hashToken(input.token)),
            isNull(passwordResets.usedAt),
            gt(passwordResets.expiresAt, new Date()),
          ),
        )
        .returning({ userId: passwordResets.userId });
      if (!used) throw linkGone('reset');
      const [user] = await tx
        .update(users)
        .set({ passwordHash, passwordChangedAt: new Date() })
        .where(and(eq(users.id, used.userId), eq(users.isActive, true)))
        .returning({ id: users.id, twoFactorAt: users.twoFactorAt });
      if (!user) throw linkGone('reset');
      await tx.delete(sessions).where(eq(sessions.userId, user.id));
      await tx.delete(loginTickets).where(eq(loginTickets.userId, user.id));
      await auditEverywhere(tx, user.id, 'password', 'Password reset by email');
      return user;
    });
    // A reset proves the email, not the phone: with 2-step on, the code is still asked.
    if (user.twoFactorAt) return twoFactorTicket(user.id);
    return finishLogin(req, reply, user.id);
  });

  // ---------- invitations ----------

  /** Who invited whom to what, for the Join page. Says whether the email already has an account. */
  app.post('/invite/check', { config: rateLimit }, async (req) => {
    const { token } = z.object({ token: z.string().max(200) }).parse(req.body);
    const invite = await openInvitation(app, token);
    const [account] = await app.db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${invite.email.toLowerCase()}`);
    return {
      company: invite.company,
      inviter: invite.inviter,
      name: invite.name,
      email: invite.email,
      role: invite.roleName,
      hasAccount: !!account,
      signedInAs: req.auth?.email ?? null,
    };
  });

  /** A new person: they choose their password, and become a member of the company. */
  app.post('/invite/accept', { config: rateLimit }, async (req, reply) => {
    const input = acceptInviteSchema.parse(req.body);
    const invite = await openInvitation(app, input.token);
    const [existing] = await app.db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${invite.email.toLowerCase()}`);
    if (existing) throw new AppError(409, 'has_account', 'You already use Oboo. Sign in to join.');
    const passwordHash = await hashPassword(input.password, app.config.scryptCost);
    const userId = await app.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email: invite.email, name: input.name, passwordHash, passwordChangedAt: new Date() })
        .returning({ id: users.id });
      await acceptInto(tx, invite, user.id, input.name);
      return user.id;
    });
    await createSession(app.db, req, reply, { userId, tenantId: invite.tenantId });
    return reply.status(201).send(await buildMe(app.db, userId, invite.tenantId));
  });

  /** Someone who already uses Oboo, signed in with the invited email, joins the company. */
  app.post('/invite/join', { preHandler: requireAuth, config: rateLimit }, async (req) => {
    const input = joinInviteSchema.parse(req.body);
    const invite = await openInvitation(app, input.token);
    const auth = req.auth!;
    if (auth.email.toLowerCase() !== invite.email.toLowerCase()) {
      throw forbidden(
        `This invite is for ${invite.email}. Sign in with that email to join.`,
        'wrong_account',
      );
    }
    await app.db.transaction(async (tx) => acceptInto(tx, invite, auth.userId, auth.name));
    await app.db.update(sessions).set({ tenantId: invite.tenantId }).where(eq(sessions.id, auth.sessionId));
    return buildMe(app.db, auth.userId, invite.tenantId);
  });
}

/** Writes one line in the Activity log of every company the person is an active member of. */
export async function auditEverywhere(tx: Executor, userId: string, action: string, summary: string) {
  const companies = await tx
    .select({ tenantId: memberships.tenantId })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.status, 'active')));
  if (!companies.length) return;
  await tx.insert(auditLogs).values(
    companies.map(({ tenantId }) => ({
      tenantId,
      userId,
      action,
      entity: 'user',
      entityId: userId,
      summary,
    })),
  );
}
