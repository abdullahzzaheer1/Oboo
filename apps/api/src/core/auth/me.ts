import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { memberships, roles, sampleCompanies, tenantModules, tenants, users } from '../../db/schema';
import { findSample, sampleState } from '../sample/service';

/** The session payload the web app boots from: who am I, which company, what can I use. */
export async function buildMe(db: Db, userId: string, tenantId: string | null) {
  const [account] = await db
    .select({ id: users.id, email: users.email, name: users.name, twoFactorAt: users.twoFactorAt })
    .from(users)
    .where(eq(users.id, userId));
  const user = { id: account.id, email: account.email, name: account.name, twoFactor: !!account.twoFactorAt };

  const rows = await db
    .select({
      id: tenants.id,
      name: tenants.name,
      slug: tenants.slug,
      sampleOf: sampleCompanies.originId,
      ready: sampleCompanies.readyAt,
    })
    .from(memberships)
    .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .leftJoin(sampleCompanies, eq(sampleCompanies.sampleId, tenants.id))
    .where(
      and(eq(memberships.userId, userId), eq(memberships.status, 'active'), eq(tenants.status, 'active')),
    )
    .orderBy(asc(tenants.name));
  // A sample company shows once it is filled.
  const companies = rows
    .filter((c) => !c.sampleOf || c.ready)
    .map(({ id, name, slug, sampleOf }) => ({ id, name, slug, sample: !!sampleOf }));

  const own = await findSample(db, userId);
  const sample = own ? await sampleState(db, own) : null;

  if (!tenantId)
    return {
      user,
      tenant: null,
      role: null,
      permissions: [],
      modules: [],
      preferences: {},
      companies,
      sample,
      twoFactorSetupRequired: false,
    };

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
        requireTwoFactor: tenants.requireTwoFactor,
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
    return {
      user,
      tenant: null,
      role: null,
      permissions: [],
      modules: [],
      preferences: {},
      companies,
      sample,
      twoFactorSetupRequired: false,
    };

  const installed = await db
    .select({ key: tenantModules.moduleKey })
    .from(tenantModules)
    .where(and(eq(tenantModules.tenantId, tenantId), eq(tenantModules.enabled, true)))
    .orderBy(asc(tenantModules.position), asc(tenantModules.moduleKey));

  // In a sample company: the real company it came from, which nothing here ever reaches.
  const inSample = rows.find((c) => c.id === tenantId)?.sampleOf ?? null;
  const [origin] = inSample
    ? await db.select({ id: tenants.id, name: tenants.name }).from(tenants).where(eq(tenants.id, inSample))
    : [];

  return {
    user,
    tenant: { ...row.tenant, sample: origin ? { originId: origin.id, originName: origin.name } : null },
    role: { key: row.roleKey, name: row.roleName },
    permissions: row.permissions,
    modules: installed.map((m) => m.key),
    preferences: row.preferences,
    companies,
    sample,
    /** The company asks everyone for 2-step sign-in: until it is on, only the setup page opens. */
    twoFactorSetupRequired: row.tenant.requireTwoFactor && !user.twoFactor,
  };
}
