/**
 * Making a company: the company itself, its roles, its owner and the core apps. Sign-up and the sample company
 * both use it. Platform code: it runs on the privileged connection, inside the caller's transaction.
 */
import { randomBytes } from 'node:crypto';
import { CORE_MODULES, SYSTEM_ROLES, type SystemRoleKey } from '@oboo/shared';
import type { Tx } from '../db/client';
import { memberships, roles, tenantModules, tenants } from '../db/schema';

export type CompanySettings = typeof tenants.$inferInsert.settings;

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${base || 'company'}-${randomBytes(3).toString('hex')}`;
}

export async function createCompany(
  tx: Tx,
  input: { name: string; settings: CompanySettings; ownerId: string },
): Promise<string> {
  const [tenant] = await tx
    .insert(tenants)
    .values({ name: input.name, slug: slugify(input.name), settings: input.settings })
    .returning({ id: tenants.id });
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
  await tx.insert(memberships).values({ tenantId: tenant.id, userId: input.ownerId, roleId: ownerRole.id });
  await tx
    .insert(tenantModules)
    .values(CORE_MODULES.map((moduleKey, position) => ({ tenantId: tenant.id, moduleKey, position })));
  return tenant.id;
}
