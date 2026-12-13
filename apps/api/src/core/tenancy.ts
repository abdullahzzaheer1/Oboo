/**
 * Multi-tenancy, layer 2 of 2 (layer 1 is explicit tenant filters in every query).
 *
 * Every tenant-scoped unit of work runs in one transaction that
 *   1. switches to the unprivileged `oboo_app` role (SET LOCAL ROLE), so row-level security
 *      policies apply even if a query forgets its tenant filter, and
 *   2. publishes the tenant and user ids as transaction-local settings read by those policies.
 * Both settings vanish at COMMIT/ROLLBACK, so pooled connections never leak tenant context.
 */
import { sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { Db, Tx } from '../db/client';
import type { DomainEvents, EventBus, EventName } from './events';

export interface TenantCtx {
  tenantId: string;
  userId: string;
  /** Module keys installed for this tenant (mutated when modules are installed mid-request). */
  modules: Set<string>;
  emit<E extends EventName>(event: E, payload: DomainEvents[E]): Promise<void>;
}

export async function withTenant<T>(
  db: Db,
  options: { appRole: string | null; tenantId: string; userId: string; modules: Set<string>; bus: EventBus },
  fn: (tx: Tx, ctx: TenantCtx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    if (options.appRole) await tx.execute(sql.raw(`set local role "${options.appRole}"`));
    await tx.execute(
      sql`select set_config('app.tenant_id', ${options.tenantId}, true), set_config('app.user_id', ${options.userId}, true)`,
    );
    const ctx: TenantCtx = {
      tenantId: options.tenantId,
      userId: options.userId,
      modules: options.modules,
      emit: (event, payload) => options.bus.emit(tx, ctx, event, payload),
    };
    return fn(tx, ctx);
  });
}

/** Run `fn` in a tenant transaction for the authenticated request (guards must have run). */
export function inTenant<T>(req: FastifyRequest, fn: (tx: Tx, ctx: TenantCtx) => Promise<T>): Promise<T> {
  const auth = req.auth;
  if (!auth?.tenantId) throw new Error('inTenant() called without an authenticated tenant');
  const app = req.server;
  return withTenant(
    app.db,
    {
      appRole: app.config.dbAppRole,
      tenantId: auth.tenantId,
      userId: auth.userId,
      modules: auth.modules,
      bus: app.bus,
    },
    fn,
  );
}
