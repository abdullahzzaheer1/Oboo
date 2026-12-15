import type { ModuleKey } from '@oboo/shared';
import type { OrderKind } from '../../lib/types';

interface OrderText {
  app: ModuleKey;
  title: string;
  new: string;
  endpoint: string;
  role: 'customer' | 'vendor';
  partner: string;
  rider: 'van' | 'truck';
  /** The button that moves the goods. */
  move: string;
  bill: string;
  cancelled: string;
}

export const ORDER_TEXT: Record<OrderKind, OrderText> = {
  sales: {
    app: 'sales',
    title: 'Sales',
    new: 'New quotation',
    endpoint: '/sales/orders',
    role: 'customer',
    partner: 'Customer',
    rider: 'van',
    move: 'Mark as delivered',
    bill: 'Create invoice',
    cancelled: 'This order was cancelled. Nothing more will be delivered or invoiced.',
  },
  purchase: {
    app: 'purchase',
    title: 'Purchase',
    new: 'New request',
    endpoint: '/purchase/orders',
    role: 'vendor',
    partner: 'Vendor',
    rider: 'truck',
    move: 'Receive goods',
    bill: 'Record the bill',
    cancelled: 'This order was cancelled. Nothing more will come in or be billed.',
  },
};

/** An order that changes also changes what the other apps show. */
export const changedBy = (kind: OrderKind) => [
  [kind],
  ['dashboard'],
  ['inventory'],
  ['products'],
  ['accounting'],
  ['crm'],
];
