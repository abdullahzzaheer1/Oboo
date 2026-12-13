/**
 * Platform-level auth routes. These run on the privileged connection (no tenant transaction)
 * because they create tenants and look users up across tenants, and every query is explicitly
 * scoped to the authenticated user.
 */
import { randomBytes } from 'node:crypto';
import { CORE_MODULES, loginSchema, signupSchema, SYSTEM_ROLES, type SystemRoleKey } from '@oboo/shared';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { memberships, roles, sessions, tenantModules, tenants, users } from '../../db/schema';
import { conflict, forbidden, unauthorized } from '../errors';
import { requireAuth } from './guards';
import { buildMe } from './me';
import { burnPasswordCheck, hashPassword, verifyPassword } from './password';
import { clearSessionCookie, createSession } from './sessions';

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${base || 'company'}-${randomBytes(3).toString('hex')}`;
}

export async function authRoutes(app: FastifyInstance) {
  const rateLimit = { rateLimit: { max: app.config.authRateLimit, timeWindow: '1 minute' } };

  app.post('/signup', { config: rateLimit }, async (req, reply) => {
    const input = signupSchema.parse(req.body);
    const [existing] = await app.db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${input.email}`);
    if (existing) throw conflict('An account with this email already exists. Sign in instead.');

    const passwordHash = await hashPassword(input.password, app.config.scryptCost);
    const { userId, tenantId } = await app.db.transaction(async (tx) => {
      const [tenant] = await tx
        .insert(tenants)
        .values({
          name: input.companyName,
          slug: slugify(input.companyName),
          settings: { currency: 'USD', timezone: 'UTC', fiscalYearStartMonth: 1 },
        })
        .returning({ id: tenants.id });
      const [user] = await tx
        .insert(users)
        .values({ email: input.email, name: input.name, passwordHash })
        .returning({ id: users.id });
      const createdRoles = await tx
        .insert(roles)
        .values(
          (Object.keys(SYSTEM_ROLES) as SystemRoleKey[]).map((key) => ({
            tenantId: tenant.id,
            key,
            name: SYSTEM_ROLES[key].name,
            permissions: SYSTEM_ROLES[key].permissions,
            isSystem: true,
          })),
        )
        .returning({ id: roles.id, key: roles.key });
      const ownerRole = createdRoles.find((r) => r.key === 'owner')!;
      await tx.insert(memberships).values({ tenantId: tenant.id, userId: user.id, roleId: ownerRole.id });
      await tx
        .insert(tenantModules)
        .values(CORE_MODULES.map((moduleKey, position) => ({ tenantId: tenant.id, moduleKey, position })));
      return { userId: user.id, tenantId: tenant.id };
    });

    await createSession(app.db, req, reply, { userId, tenantId });
    return reply.status(201).send(await buildMe(app.db, userId, tenantId));
  });

  app.post('/login', { config: rateLimit }, async (req, reply) => {
    const input = loginSchema.parse(req.body);
    const [user] = await app.db
      .select({ id: users.id, passwordHash: users.passwordHash, isActive: users.isActive })
      .from(users)
      .where(sql`lower(${users.email}) = ${input.email}`);
    if (!user) {
      await burnPasswordCheck(input.password, app.config.scryptCost);
      throw unauthorized('Incorrect email or password');
    }
    if (!(await verifyPassword(input.password, user.passwordHash)) || !user.isActive) {
      throw unauthorized('Incorrect email or password');
    }

    const companies = await app.db
      .select({ id: tenants.id, slug: tenants.slug })
      .from(memberships)
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .where(
        and(eq(memberships.userId, user.id), eq(memberships.status, 'active'), eq(tenants.status, 'active')),
      )
      .orderBy(asc(memberships.createdAt));
    const tenant = companies.find((c) => c.slug === input.tenantSlug) ?? companies[0] ?? null;

    await app.db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
    await createSession(app.db, req, reply, { userId: user.id, tenantId: tenant?.id ?? null });
    return buildMe(app.db, user.id, tenant?.id ?? null);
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
    await app.db.update(sessions).set({ tenantId }).where(eq(sessions.id, req.auth!.sessionId));
    return buildMe(app.db, req.auth!.userId, tenantId);
  });
}
