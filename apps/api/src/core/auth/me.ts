import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { memberships, roles, tenantModules, tenants, users } from '../../db/schema';

/** The session payload the web app boots from: who am I, which company, what can I use. */
export async function buildMe(db: Db, userId: string, tenantId: string | null) {
  const [user] = await db
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, userId));

  const companies = await db
    .select({ id: tenants.id, name: tenants.name, slug: tenants.slug })
    .from(memberships)
    .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .where(
      and(eq(memberships.userId, userId), eq(memberships.status, 'active'), eq(tenants.status, 'active')),
    )
    .orderBy(asc(tenants.name));

  if (!tenantId)
    return { user, tenant: null, role: null, permissions: [], modules: [], preferences: {}, companies };

  const [row] = await db
    .select({
      tenant: {
        id: tenants.id,
        name: tenants.name,
        slug: tenants.slug,
        industry: tenants.industry,
        plan: tenants.plan,
        setupCompleted: tenants.setupCompleted,
        settings: tenants.settings,
      },
      roleKey: roles.key,
      roleName: roles.name,
      permissions: roles.permissions,
      preferences: memberships.preferences,
    })
    .from(memberships)
    .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .innerJoin(roles, eq(roles.id, memberships.roleId))
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.userId, userId)));

  if (!row)
    return { user, tenant: null, role: null, permissions: [], modules: [], preferences: {}, companies };

  const installed = await db
    .select({ key: tenantModules.moduleKey })
    .from(tenantModules)
    .where(and(eq(tenantModules.tenantId, tenantId), eq(tenantModules.enabled, true)))
    .orderBy(asc(tenantModules.position), asc(tenantModules.moduleKey));

  return {
    user,
    tenant: row.tenant,
    role: { key: row.roleKey, name: row.roleName },
    permissions: row.permissions,
    modules: installed.map((m) => m.key),
    preferences: row.preferences,
    companies,
  };
}
