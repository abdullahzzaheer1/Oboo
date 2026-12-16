/**
 * Inviting people into a company, and the owner's "everyone must use 2-step" switch.
 *
 * A login is global, so invitations are written on the platform connection, always filtered to the
 * caller's company. A link is only ever shown or sent when it is made; the database keeps its
 * fingerprint. Copy link and Send again therefore make a new link, and the older one stops working.
 */
import { inviteSchema, requireTwoFactorSchema } from '@oboo/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { auditLogs, invitations, memberships, roles, tenants, users } from '../db/schema';
import { requireAuth, requirePermission, requireTenant } from './auth/guards';
import { newToken } from './auth/secrets';
import { AppError, badRequest, conflict, forbidden, notFound } from './errors';
import { parseId } from './helpers';
import { inviteEmail, sendEmail } from './mail';
import { sampleCompany } from './sample/service';

export const INVITE_DAYS = 7;

export async function invitationRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);
  app.addHook('preHandler', requireTenant);
  const manage = { preHandler: requirePermission('users.manage') };

  const audit = (req: FastifyRequest, entityId: string | null, action: string, summary: string) =>
    app.db.insert(auditLogs).values({
      tenantId: req.auth!.tenantId!,
      userId: req.auth!.userId,
      action,
      entity: 'invitation',
      entityId,
      summary,
    });

  /** An open invitation of this company, by id. */
  async function find(req: FastifyRequest) {
    const id = parseId(req);
    const [row] = await app.db
      .select({
        id: invitations.id,
        email: invitations.email,
        name: invitations.name,
        roleName: roles.name,
        company: tenants.name,
      })
      .from(invitations)
      .innerJoin(roles, eq(roles.id, invitations.roleId))
      .innerJoin(tenants, eq(tenants.id, invitations.tenantId))
      .where(
        and(
          eq(invitations.id, id),
          eq(invitations.tenantId, req.auth!.tenantId!),
          isNull(invitations.acceptedAt),
          isNull(invitations.cancelledAt),
        ),
      );
    if (!row) throw notFound('Invitation');
    return row;
  }

  /** Gives the invitation a new link for another week. */
  async function renew(id: string, countSend: boolean) {
    const { token, hash } = newToken();
    await app.db
      .update(invitations)
      .set({
        tokenHash: hash,
        expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
        ...(countSend ? { sent: sql`${invitations.sent} + 1` } : {}),
      })
      .where(eq(invitations.id, id));
    return `${app.config.appUrl}/join#${token}`;
  }

  /** Sends the invite email. Answers whether it went, so the page can offer the link instead. */
  async function send(
    req: FastifyRequest,
    invite: { email: string; name: string; roleName: string; company: string },
    link: string,
  ) {
    try {
      await sendEmail(
        app,
        inviteEmail({
          to: invite.email,
          name: invite.name,
          inviter: req.auth!.name,
          company: invite.company,
          role: invite.roleName,
          url: link,
          days: INVITE_DAYS,
        }),
      );
      return true;
    } catch (err) {
      req.log.error({ err }, 'invite email failed');
      return false;
    }
  }

  app.post('/invitations', manage, async (req, reply) => {
    const input = inviteSchema.parse(req.body);
    const tenantId = req.auth!.tenantId!;
    if (await sampleCompany(app.db, tenantId)) {
      throw forbidden('The sample shop is only for you. Invite people to your own company instead.');
    }
    const [role] = await app.db
      .select({ id: roles.id, name: roles.name })
      .from(roles)
      .where(and(eq(roles.tenantId, tenantId), eq(roles.key, input.role)));
    if (!role) throw badRequest('Unknown role');
    const [member] = await app.db
      .select({ id: memberships.id })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.status, 'active'),
          sql`lower(${users.email}) = ${input.email}`,
        ),
      );
    if (member) throw conflict('This person is already a member of the company');
    const [open] = await app.db
      .select({ id: invitations.id, expiresAt: invitations.expiresAt })
      .from(invitations)
      .where(
        and(
          eq(invitations.tenantId, tenantId),
          sql`lower(${invitations.email}) = ${input.email}`,
          isNull(invitations.acceptedAt),
          isNull(invitations.cancelledAt),
        ),
      );
    if (open && open.expiresAt > new Date()) {
      throw conflict(`${input.email} is invited already. Use Send again on their row.`);
    }
    // An invitation that ran out makes way for the new one.
    if (open)
      await app.db.update(invitations).set({ cancelledAt: new Date() }).where(eq(invitations.id, open.id));

    const { token, hash } = newToken();
    const [created] = await app.db
      .insert(invitations)
      .values({
        tenantId,
        email: input.email,
        name: input.name,
        roleId: role.id,
        invitedBy: req.auth!.userId,
        tokenHash: hash,
        expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
      })
      .returning({ id: invitations.id });
    await audit(req, created.id, 'invite', `${input.name} (${input.email}) invited as ${role.name}`);
    const [company] = await app.db
      .select({ name: tenants.name })
      .from(tenants)
      .where(eq(tenants.id, tenantId));
    const link = `${app.config.appUrl}/join#${token}`;
    const emailSent = await send(req, { ...input, roleName: role.name, company: company.name }, link);
    return reply.status(201).send({ id: created.id, link, emailSent });
  });

  app.post('/invitations/:id/resend', manage, async (req) => {
    const invite = await find(req);
    const link = await renew(invite.id, true);
    const emailSent = await send(req, invite, link);
    if (!emailSent)
      throw new AppError(502, 'email_failed', 'The email could not be sent. Use Copy link instead.');
    await audit(req, invite.id, 'invite', `Invite sent again to ${invite.email}`);
    return { ok: true };
  });

  /** A fresh link to send another way, such as WhatsApp. The link in the email stops working. */
  app.post('/invitations/:id/link', manage, async (req) => {
    const invite = await find(req);
    return { link: await renew(invite.id, false) };
  });

  app.delete('/invitations/:id', manage, async (req) => {
    const invite = await find(req);
    await app.db.update(invitations).set({ cancelledAt: new Date() }).where(eq(invitations.id, invite.id));
    await audit(req, invite.id, 'cancel', `Invite for ${invite.email} cancelled`);
    return { ok: true };
  });

  /** Only the owner decides that everyone must use 2-step sign-in, and only with it on themselves. */
  app.put('/company/two-factor', async (req) => {
    const { required } = requireTwoFactorSchema.parse(req.body);
    const { tenantId, userId, roleKey } = req.auth!;
    if (roleKey !== 'owner') throw forbidden('Only the owner can change this');
    if (required) {
      const [me] = await app.db.select({ on: users.twoFactorAt }).from(users).where(eq(users.id, userId));
      if (!me.on) {
        throw conflict('Turn on 2-step sign-in for yourself first, in Settings → My account.');
      }
    }
    await app.db.update(tenants).set({ requireTwoFactor: required }).where(eq(tenants.id, tenantId!));
    await app.db.insert(auditLogs).values({
      tenantId: tenantId!,
      userId,
      action: 'update',
      entity: 'tenant',
      entityId: tenantId,
      summary: required ? 'Everyone must use 2-step sign-in' : '2-step sign-in is up to each person',
    });
    return { required };
  });
}
