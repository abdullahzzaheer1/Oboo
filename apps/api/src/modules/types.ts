import type { ModuleKey } from '@oboo/shared';
import type { FastifyInstance } from 'fastify';
import type { Tx } from '../db/client';
import type { EventBus } from '../core/events';
import type { TenantCtx } from '../core/tenancy';

/**
 * A server-side module. Two kinds:
 *  - an app (key = a catalog ModuleKey), e.g. `crm`, `inventory`;
 *  - a bridge (key like `sale_stock`) that only activates when all of `requires` are installed,
 *    so apps never import each other directly.
 *
 * Routes are registered under /api/v1 and automatically guarded: authenticated, tenant selected,
 * and every module in `requires` installed for the tenant. Routes add their own permission checks.
 */
export interface ServerModule {
  key: string;
  requires: ModuleKey[];
  /** Idempotent seed run when the app is installed for a tenant (inside the tenant transaction). */
  install?: (tx: Tx, ctx: TenantCtx) => Promise<void>;
  routes?: (app: FastifyInstance) => void | Promise<void>;
  events?: (bus: EventBus) => void;
}
