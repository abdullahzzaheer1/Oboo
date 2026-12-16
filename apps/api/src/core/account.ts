/**
 * My account: one person's own password, 2-step sign-in and signed-in devices. A login is shared
 * by every company the person belongs to, so these run on the platform connection, always scoped
 * to the signed-in person, and need no company.
 */
import { passwordChangeSchema, twoFactorConfirmSchema, twoFactorOffSchema } from '@oboo/shared';
import { and, desc, eq, gt, ne } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { backupCodes, memberships, sessions, tenants, users } from '../db/schema';
import { requireAuth } from './auth/guards';
import { verifyPassword, hashPassword } from './auth/password';
import { auditEverywhere } from './auth/routes';
import { seal, unseal } from './auth/secrets';
import { groupKey, matchTotp, newTotpSecret, otpauthUrl } from './auth/totp';
import { backupCodesLeft, checkCode, replaceBackupCodes } from './auth/two-factor';
import { AppError, badRequest, conflict, forbidden } from './errors';

const wrongPassword = () => new AppError(400, 'wrong_password', 'That password is not right');

export async function accountRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  /** Companies of this person that ask everyone for 2-step sign-in. */
  const requiring = (userId: string) =>
    app.db
      .select({ name: tenants.name })
      .from(memberships)
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .where(
        and(
          eq(memberships.userId, userId),
          eq(memberships.status, 'active'),
          eq(tenants.requireTwoFactor, true),
        ),
      );

  app.get('/account', async (req) => {
    const { userId, sessionId } = req.auth!;
    const [user] = await app.db
      .select({
        name: users.name,
        email: users.email,
        createdAt: users.createdAt,
        passwordChangedAt: users.passwordChangedAt,
        twoFactorAt: users.twoFactorAt,
      })
      .from(users)
      .where(eq(users.id, userId));
    const devices = await app.db
      .select({
        id: sessions.id,
        userAgent: sessions.userAgent,
        createdAt: sessions.createdAt,
        lastSeenAt: sessions.lastSeenAt,
      })
      .from(sessions)
      .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date())))
      .orderBy(desc(sessions.lastSeenAt));
    return {
      name: user.name,
      email: user.email,
      passwordChangedAt: user.passwordChangedAt ?? user.createdAt,
      twoFactor: {
        on: !!user.twoFactorAt,
        since: user.twoFactorAt,
        backupCodesLeft: user.twoFactorAt ? await backupCodesLeft(app.db, userId) : 0,
        requiredBy: (await requiring(userId)).map((c) => c.name),
      },
      sessions: devices.map((d) => ({ ...d, current: d.id === sessionId })),
    };
  });

  /** A new password. Every other device is signed out; this one stays. */
  app.post('/account/password', async (req) => {
    const input = passwordChangeSchema.parse(req.body);
    const { userId, sessionId } = req.auth!;
    const [user] = await app.db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId));
    if (!(await verifyPassword(input.current, user.hash))) throw wrongPassword();
    const passwordHash = await hashPassword(input.password, app.config.scryptCost);
    await app.db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash, passwordChangedAt: new Date() }).where(eq(users.id, userId));
      await tx.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, sessionId)));
      await auditEverywhere(tx, userId, 'password', 'Password changed');
    });
    return { ok: true };
  });

  app.post('/account/sign-out-others', async (req) => {
    const { userId, sessionId } = req.auth!;
    const gone = await app.db
      .delete(sessions)
      .where(and(eq(sessions.userId, userId), ne(sessions.id, sessionId)))
      .returning({ id: sessions.id });
    return { signedOut: gone.length };
  });

  // ---------- 2-step sign-in ----------

  /** A new key for the authenticator app. It counts only after a right code from the app. */
  app.post('/account/two-factor/start', async (req) => {
    const { userId, email } = req.auth!;
    const [user] = await app.db.select({ on: users.twoFactorAt }).from(users).where(eq(users.id, userId));
    if (user.on) throw conflict('2-step sign-in is on already');
    const secret = newTotpSecret();
    await app.db
      .update(users)
      .set({ twoFactorSecret: seal(app.secretKey, secret) })
      .where(eq(users.id, userId));
    return { key: groupKey(secret), url: otpauthUrl(secret, email) };
  });

  /** The first code from the app proves it is set up. Turns 2-step on and gives the backup codes, once. */
  app.post('/account/two-factor/confirm', async (req) => {
    const { code } = twoFactorConfirmSchema.parse(req.body);
    const { userId } = req.auth!;
    const [user] = await app.db
      .select({ secret: users.twoFactorSecret, on: users.twoFactorAt })
      .from(users)
      .where(eq(users.id, userId));
    if (user.on) throw conflict('2-step sign-in is on already');
    if (!user.secret) throw conflict('Start again: scan the new code first');
    const step = /^\d{6}$/.test(code) ? matchTotp(unseal(app.secretKey, user.secret), code, null) : null;
    if (step === null) {
      throw new AppError(400, 'wrong_code', 'That code is not right. Type the 6 digits your app shows now.');
    }
    const codes = await app.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          twoFactorAt: new Date(),
          twoFactorStep: step,
          twoFactorFailures: 0,
          twoFactorLockedUntil: null,
        })
        .where(eq(users.id, userId));
      await auditEverywhere(tx, userId, 'two_factor', '2-step sign-in turned on');
      return replaceBackupCodes(tx, app.secretKey, userId);
    });
    return { backupCodes: codes };
  });

  /** Turning it off needs the password and a code, and is refused while a company asks for it. */
  app.post('/account/two-factor/off', async (req) => {
    const input = twoFactorOffSchema.parse(req.body);
    const { userId } = req.auth!;
    const required = await requiring(userId);
    if (required.length) {
      throw forbidden(`${required.map((c) => c.name).join(' and ')} asks everyone to use 2-step sign-in`);
    }
    const [user] = await app.db
      .select({ hash: users.passwordHash, on: users.twoFactorAt })
      .from(users)
      .where(eq(users.id, userId));
    if (!user.on) throw badRequest('2-step sign-in is off already');
    if (!(await verifyPassword(input.password, user.hash))) throw wrongPassword();
    await checkCode(app.db, app.secretKey, userId, input.code);
    await app.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ twoFactorSecret: null, twoFactorAt: null, twoFactorStep: null, twoFactorFailures: 0 })
        .where(eq(users.id, userId));
      await tx.delete(backupCodes).where(eq(backupCodes.userId, userId));
      await auditEverywhere(tx, userId, 'two_factor', '2-step sign-in turned off');
    });
    return { ok: true };
  });
}
