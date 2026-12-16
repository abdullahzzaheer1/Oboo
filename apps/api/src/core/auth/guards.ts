/**
 * Request authentication (runs on every request) and authorization guards (per route).
 * Authorization is always enforced here on the server; the web app only hides what users
 * cannot use.
 */
import { BRAND, hasPermission, MODULE_MAP, type ModuleKey } from '@oboo/shared';
import { and, eq, gt } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { memberships, roles, sessions, tenantModules, tenants, users } from '../../db/schema';
import { forbidden, unauthorized } from '../errors';
import { hashToken } from './sessions';

export interface AuthContext {
  sessionId: string;
  userId: string;
  email: string;
  name: string;
  via: 'cookie' | 'bearer';
  tenantId: string | null;
  roleKey: string | null;
  permissions: string[];
  modules: Set<string>;
  /** The company asks everyone for 2-step sign-in and this person has not turned it on yet. */
  twoFactorMissing: boolean;
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * CSRF defence for cookie-authenticated browsers: every mutating API call must carry a custom
 * header. Cross-site forms cannot set custom headers, and cross-origin fetch() with one triggers
 * a CORS preflight that we do not allow. Bearer-token clients are not exposed to CSRF.
 */
export async function csrfCheck(req: FastifyRequest) {
  if (!MUTATING.has(req.method) || !req.url.startsWith('/api/')) return;
  if (req.headers.authorization?.startsWith('Bearer ')) return;
  if (req.headers[BRAND.csrfHeader] !== '1') throw forbidden('Missing CSRF header', 'csrf_failed');
}

export async function authenticate(req: FastifyRequest) {
  req.auth = null;
  const header = req.headers.authorization;
  const via: AuthContext['via'] = header?.startsWith('Bearer ') ? 'bearer' : 'cookie';
  const token = via === 'bearer' ? header!.slice(7).trim() : req.cookies[BRAND.sessionCookie];
  if (!token) return;

  const db = req.server.db;
  const [session] = await db
    .select({
      sessionId: sessions.id,
      tenantId: sessions.tenantId,
      lastSeenAt: sessions.lastSeenAt,
      userId: users.id,
      email: users.email,
      name: users.name,
      twoFactorAt: users.twoFactorAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
        eq(users.isActive, true),
      ),
    )
    .limit(1);
  if (!session) return;

  const auth: AuthContext = {
    sessionId: session.sessionId,
    userId: session.userId,
    email: session.email,
    name: session.name,
    via,
    tenantId: null,
    roleKey: null,
    permissions: [],
    modules: new Set(),
    twoFactorMissing: false,
  };

  if (session.tenantId) {
    const [member] = await db
      .select({
        roleKey: roles.key,
        permissions: roles.permissions,
        requireTwoFactor: tenants.requireTwoFactor,
      })
      .from(memberships)
      .innerJoin(roles, eq(roles.id, memberships.roleId))
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .where(
        and(
          eq(memberships.tenantId, session.tenantId),
          eq(memberships.userId, session.userId),
          eq(memberships.status, 'active'),
          eq(tenants.status, 'active'),
        ),
      )
      .limit(1);
    if (member) {
      const installed = await db
        .select({ key: tenantModules.moduleKey })
        .from(tenantModules)
        .where(and(eq(tenantModules.tenantId, session.tenantId), eq(tenantModules.enabled, true)));
      auth.tenantId = session.tenantId;
      auth.roleKey = member.roleKey;
      auth.permissions = member.permissions;
      auth.modules = new Set(installed.map((m) => m.key));
      auth.twoFactorMissing = member.requireTwoFactor && !session.twoFactorAt;
    }
  }
  req.auth = auth;

  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60_000) {
    await db.update(sessions).set({ lastSeenAt: new Date() }).where(eq(sessions.id, session.sessionId));
  }
}

export async function requireAuth(req: FastifyRequest) {
  if (!req.auth) throw unauthorized();
}

export async function requireTenant(req: FastifyRequest) {
  if (!req.auth) throw unauthorized();
  if (!req.auth.tenantId) throw forbidden('Select a company first', 'no_tenant');
  if (req.auth.twoFactorMissing) {
    throw forbidden('Your company asks everyone to turn on 2-step sign-in first', 'two_factor_required');
  }
}

export function requireModules(keys: readonly ModuleKey[]) {
  return async (req: FastifyRequest) => {
    const missing = keys.filter((k) => !req.auth?.modules.has(k));
    if (missing.length) {
      throw forbidden(
        `Install ${missing.map((k) => MODULE_MAP[k].name).join(' and ')} to use this feature`,
        'module_not_installed',
      );
    }
  };
}

export function requirePermission(permission: string) {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.auth) throw unauthorized();
    if (!hasPermission(req.auth.permissions, permission)) {
      throw forbidden(`Your role does not allow "${permission}"`);
    }
  };
}
