/** Shapes returned by the Oboo API (numeric columns arrive as strings to keep exact precision). */
import type { FollowUpKind, ModuleKey, ModuleManifest, RecordType } from '@oboo/shared';

export interface List<T> {
  items: T[];
}
/** A list that also counts every record, not only the ones it returns. */
export interface CountedList<T, C = Record<string, number>> extends List<T> {
  counts: C;
}

export interface FollowUp {
  id: string;
  entity: RecordType;
  entityId: string;
  kind: FollowUpKind;
  text: string;
  dueDate: string;
  /** Days until it is due, in the company's calendar. Below zero it is late. */
  dueIn: number;
  assigneeId: string | null;
  assigneeName: string | null;
}

/** Rows of a list carry the follow-up that is due first. */
interface HasNext {
  next?: FollowUp | null;
}

export interface PastItem {
  id: string;
  type: 'note' | 'follow_up' | 'change';
  text: string;
  kind: FollowUpKind | null;
  userId: string | null;
  userName: string | null;
  at: string;
}

export interface RecordNotes {
  today: string;
  planned: FollowUp[];
  past: PastItem[];
  more: boolean;
}

export interface MyFollowUps {
  /** Late or due today. */
  now: number;
  total: number;
  items: (FollowUp & { title: string })[];
}

export interface Contact extends HasNext {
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

export interface Product extends HasNext {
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

export interface Lead extends HasNext {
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

export interface OrderSummary extends HasNext {
  id: string;
  number: string;
  partnerId: string;
  partnerName: string;
  status: 'draft' | 'sent' | 'confirmed' | 'cancelled';
  orderDate: string;
  amountTotal: string;
  amountPaid: string;
  confirmedAt: string | null;
  createdById?: string | null;
  createdByName: string | null;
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
  createdBy: string | null;
  leadId?: string | null;
  leadTitle?: string | null;
  lines: DocLine[];
  pickings: { id: string; number: string; status: string; kind: string; doneAt: string | null }[];
  invoices: {
    id: string;
    number: string | null;
    status: string;
    paymentStatus: string;
    amountTotal: string;
    amountPaid: string;
    invoiceDate: string;
    paidOn: string | null;
  }[];
}

export interface Transfer extends HasNext {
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
  saleOrderId: string | null;
  purchaseOrderId: string | null;
  moves: { id: string; productName?: string; description: string | null; quantity: string; status: string }[];
}

export interface StockRow {
  productId: string;
  name: string;
  sku: string | null;
  uom: string;
  lowStockLevel: string | null;
  onHand: string;
  incoming: string;
  outgoing: string;
  /** On hand, minus what is promised to customers. */
  available: string;
  low: boolean;
}

export interface InvoiceSummary extends HasNext {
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
  /** Days until it is due. Below zero it is late. */
  dueIn: number | null;
}

export interface Invoice extends InvoiceSummary {
  partnerId: string;
  amountUntaxed: string;
  amountTax: string;
  reference: string | null;
  createdBy: string | null;
  createdByName: string | null;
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
