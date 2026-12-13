import {
  CORE_MODULES,
  dependentsOf,
  installOrder,
  MODULE_MAP,
  withDependencies,
  type ModuleKey,
} from '@oboo/shared';
import { and, eq } from 'drizzle-orm';
import type { Tx } from '../db/client';
import { tenantModules } from '../db/schema';
import { appModules } from '../modules';
import { badRequest, conflict } from './errors';
import { audit } from './helpers';
import type { TenantCtx } from './tenancy';

export async function installedModules(tx: Tx, ctx: TenantCtx) {
  return tx.select().from(tenantModules).where(eq(tenantModules.tenantId, ctx.tenantId));
}

/**
 * Install modules (plus their dependencies) for the tenant: run each app's idempotent install
 * hook in dependency order, and record it as enabled. Returns the keys that were newly enabled.
 */
export async function installModules(
  tx: Tx,
  ctx: TenantCtx,
  keys: ModuleKey[],
  positions: Map<ModuleKey, number> = new Map(),
): Promise<ModuleKey[]> {
  const current = await installedModules(tx, ctx);
  const enabled = new Set(current.filter((m) => m.enabled).map((m) => m.moduleKey));
  const maxPosition = Math.max(-1, ...current.map((m) => m.position));
  const wanted = installOrder(withDependencies(keys));
  const added: ModuleKey[] = [];

  for (const [i, key] of wanted.entries()) {
    const position = positions.get(key) ?? (enabled.has(key) ? undefined : maxPosition + 1 + i);
    await tx
      .insert(tenantModules)
      .values({ tenantId: ctx.tenantId, moduleKey: key, enabled: true, position: position ?? 0 })
      .onConflictDoUpdate({
        target: [tenantModules.tenantId, tenantModules.moduleKey],
        set: position === undefined ? { enabled: true } : { enabled: true, position },
      });
    ctx.modules.add(key); // visible to event handlers later in this same transaction
    await appModules.get(key)?.install?.(tx, ctx);
    if (!enabled.has(key)) {
      added.push(key);
      await audit(tx, ctx, {
        action: 'install',
        entity: 'module',
        summary: `${MODULE_MAP[key].name} installed`,
      });
    }
  }
  return added;
}

/** Disable a module. Data is kept (re-installing restores it); dependents must be removed first. */
export async function uninstallModule(tx: Tx, ctx: TenantCtx, key: ModuleKey) {
  if (CORE_MODULES.includes(key))
    throw badRequest(`${MODULE_MAP[key].name} is a core app and cannot be removed`);
  const current = await installedModules(tx, ctx);
  const enabled = current.filter((m) => m.enabled).map((m) => m.moduleKey as ModuleKey);
  if (!enabled.includes(key)) return;
  const dependents = dependentsOf(key, enabled);
  if (dependents.length) {
    throw conflict(
      `Remove ${dependents.map((k) => MODULE_MAP[k].name).join(', ')} first - they depend on ${MODULE_MAP[key].name}`,
      {
        dependents,
      },
    );
  }
  await tx
    .update(tenantModules)
    .set({ enabled: false })
    .where(and(eq(tenantModules.tenantId, ctx.tenantId), eq(tenantModules.moduleKey, key)));
  ctx.modules.delete(key);
  await audit(tx, ctx, {
    action: 'uninstall',
    entity: 'module',
    summary: `${MODULE_MAP[key].name} removed (data kept)`,
  });
}
