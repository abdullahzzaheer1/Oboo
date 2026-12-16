/**
 * In-process domain events. Modules publish facts ("a sale order was confirmed") without knowing
 * who listens; bridge code subscribes only when every module it needs is installed for the tenant.
 *
 * Handlers run synchronously inside the publisher's database transaction, so the whole business
 * operation commits or rolls back as one unit. When work needs to leave the process (emails,
 * webhooks, integrations) add a transactional outbox table - see docs/ARCHITECTURE.md.
 */
import type { ModuleKey } from '@oboo/shared';
import type { Tx } from '../db/client';
import type { TenantCtx } from './tenancy';

export interface DomainEvents {
  'sales.order.confirmed': { orderId: string };
  'sales.order.cancelled': { orderId: string };
  'purchase.order.confirmed': { orderId: string };
  'purchase.order.cancelled': { orderId: string };
  'inventory.transfer.done': { pickingId: string };
  'pos.order.paid': { orderId: string };
}

export type EventName = keyof DomainEvents;
type Handler<E extends EventName> = (tx: Tx, ctx: TenantCtx, payload: DomainEvents[E]) => Promise<void>;

interface Subscription {
  source: string;
  requires: ModuleKey[];
  handler: Handler<EventName>;
}

export class EventBus {
  private readonly subscriptions = new Map<EventName, Subscription[]>();

  on<E extends EventName>(event: E, source: string, requires: ModuleKey[], handler: Handler<E>): void {
    const list = this.subscriptions.get(event) ?? [];
    list.push({ source, requires, handler: handler as Handler<EventName> });
    this.subscriptions.set(event, list);
  }

  async emit<E extends EventName>(tx: Tx, ctx: TenantCtx, event: E, payload: DomainEvents[E]): Promise<void> {
    for (const sub of this.subscriptions.get(event) ?? []) {
      if (sub.requires.every((key) => ctx.modules.has(key))) await sub.handler(tx, ctx, payload);
    }
  }
}
