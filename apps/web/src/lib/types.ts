/** Shapes returned by the Oboo API (numeric columns arrive as strings to keep exact precision). */
import type { ModuleKey, ModuleManifest } from '@oboo/shared';

export interface List<T> {
  items: T[];
}

export interface Contact {
  id: string;
  kind: 'person' | 'company';
  name: string;
  email: string | null;
  phone: string | null;
  street: string | null;
  city: string | null;
  zip: string | null;
  country: string | null;
  taxId: string | null;
  isCustomer: boolean;
  isVendor: boolean;
  notes: string | null;
  active: boolean;
}

export interface Product {
  id: string;
  sku: string | null;
  name: string;
  type: 'storable' | 'consumable' | 'service';
  salePrice: string;
  cost: string;
  taxRate: string;
  uom: string;
  lowStockLevel: string | null;
  active: boolean;
  onHand?: string;
}

export interface Stage {
  id: string;
  name: string;
  sequence: number;
  isWon: boolean;
}

export interface Lead {
  id: string;
  title: string;
  partnerId: string | null;
  partnerName: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  stageId: string;
  status: 'open' | 'won' | 'lost';
  expectedRevenue: string;
  probability: number;
  priority: number;
  ownerId: string | null;
  ownerName: string | null;
  position: number;
  lostReason: string | null;
  notes: string | null;
  createdAt: string;
}

export type OrderKind = 'sales' | 'purchase';

export interface OrderSummary {
  id: string;
  number: string;
  partnerId: string;
  partnerName: string;
  status: 'draft' | 'sent' | 'confirmed' | 'cancelled';
  orderDate: string;
  amountTotal: string;
  currency: string;
  invoiceStatus?: string;
  deliveryStatus?: string;
  billStatus?: string;
  receiptStatus?: string;
}

export interface DocLine {
  id: string;
  productId: string | null;
  description: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
  subtotal: string;
}

export interface Order extends OrderSummary {
  amountUntaxed: string;
  amountTax: string;
  notes: string | null;
  lines: DocLine[];
  pickings: { id: string; number: string; status: string; kind: string }[];
  invoices: {
    id: string;
    number: string | null;
    status: string;
    paymentStatus: string;
    amountTotal: string;
  }[];
}

export interface Transfer {
  id: string;
  number: string;
  kind: 'receipt' | 'delivery' | 'internal' | 'adjustment';
  status: 'draft' | 'ready' | 'done' | 'cancelled';
  origin: string | null;
  partnerName: string | null;
  scheduledAt: string;
  doneAt: string | null;
}

export interface TransferDetail extends Transfer {
  moves: { id: string; productName?: string; description: string | null; quantity: string; status: string }[];
}

export interface StockRow {
  productId: string;
  name: string;
  sku: string | null;
  uom: string;
  onHand: string;
  incoming: string;
  outgoing: string;
}

export interface InvoiceSummary {
  id: string;
  number: string | null;
  kind: 'out_invoice' | 'in_invoice';
  partnerName: string;
  status: 'draft' | 'posted' | 'cancelled';
  paymentStatus: 'not_paid' | 'partial' | 'paid';
  invoiceDate: string;
  dueDate: string | null;
  amountTotal: string;
  amountPaid: string;
  currency: string;
}

export interface Invoice extends InvoiceSummary {
  partnerId: string;
  amountUntaxed: string;
  amountTax: string;
  reference: string | null;
  saleOrderId: string | null;
  purchaseOrderId: string | null;
  lines: DocLine[];
  payments: { id: string; number: string; amount: string; date: string; kind: string }[];
}

export interface Entry {
  id: string;
  number: string;
  date: string;
  reference: string | null;
  status: string;
  journalCode: string;
  lines: { accountCode: string; accountName: string; label: string | null; debit: string; credit: string }[];
}

export interface TrialBalance {
  accounts: {
    accountId: string;
    code: string;
    name: string;
    type: string;
    debit: string;
    credit: string;
    balance: string;
  }[];
  totalDebit: string;
  totalCredit: string;
  balanced: boolean;
}

export interface CatalogModule extends ModuleManifest {
  installed: boolean;
  position: number | null;
}

export interface Member {
  id: string;
  name: string;
  email: string;
  lastLoginAt: string | null;
  status: string;
  role: string;
  roleName: string;
}

export interface Role {
  id: string;
  key: string;
  name: string;
  permissions: string[];
}

export interface Activity {
  id: string;
  summary: string | null;
  action: string;
  entity: string;
  createdAt: string;
  userName: string | null;
}

/** Sales of one day or one month. `date` is its first day. */
export interface SalesBar {
  date: string;
  amount: string;
  orders: number;
}

export interface UnpaidInvoice {
  id: string;
  number: string;
  partnerName: string;
  left: string;
  currency: string;
  partPaid: boolean;
  /** Days until it is due. Below zero it is late. */
  dueIn: number | null;
}

export interface LowProduct {
  productId: string;
  name: string;
  uom: string;
  /** On hand, minus what is promised to customers. */
  available: string;
  lowStockLevel: string | null;
  incoming: string;
  outgoing: string;
}

/** The home screen. A part is null (or missing from `apps`) when the user can't read that app. */
export interface Dashboard {
  apps: Partial<Record<ModuleKey, number | string>>;
  sales: { days: SalesBar[]; daysBefore: string; months: SalesBar[] } | null;
  unpaid: { count: number; lateCount: number; total: string; late: string; items: UnpaidInvoice[] } | null;
  lowStock: { count: number; items: LowProduct[] } | null;
  recent: (Activity & { app: ModuleKey | null })[];
}
