/** How the steps of a document look on its road: the name, sign and colour of every stop, and the day it was passed. */
import {
  invoiceProgress,
  purchaseProgress,
  saleProgress,
  transferProgress,
  type Progress,
  type StepKey,
} from '@oboo/shared';
import {
  Banknote,
  FileText,
  Handshake,
  PackageCheck,
  PackageOpen,
  Receipt,
  Send,
  Sparkles,
  Trophy,
  UserCheck,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import { shortDate } from '../../lib/format';
import { useSession } from '../../lib/session';
import type { InvoiceSummary, Lead, Order, OrderKind, OrderSummary, Stage, Transfer } from '../../lib/types';

export interface Stop {
  key: string;
  label: string;
  icon: LucideIcon;
  color: string;
  /** The colour of the sign is light, so what stands on it is dark. */
  ink?: boolean;
  done: boolean;
  when?: string;
}
export interface Road {
  stops: Stop[];
  at: number;
  part: number;
  /** Why it goes no further, for example "Cancelled". */
  stopped?: string;
}

const BLUE = '#1d5fa6';
const PINK = '#c93a73';
const ORANGE = '#b94305';
const TEAL = '#0e8577';
const YELLOW = '#f5b301';
const RED = '#cf4b3c';
const BROWN = '#7a3d1b';

type Look = [label: string, icon: LucideIcon, color: string];
type Labels = Partial<Record<StepKey, Look>>;
type Days = Partial<Record<StepKey, string | null | undefined>>;

const SALE: Labels = {
  draft: ['Quotation', FileText, BLUE],
  sent: ['Sent', Send, PINK],
  confirmed: ['Confirmed', Handshake, ORANGE],
  delivered: ['Delivered', PackageCheck, TEAL],
  invoiced: ['Invoiced', Receipt, RED],
  paid: ['Paid', Banknote, YELLOW],
};
const PURCHASE: Labels = {
  draft: ['Request', FileText, BLUE],
  confirmed: ['Ordered', Handshake, ORANGE],
  received: ['Received', Warehouse, TEAL],
  billed: ['Billed', Receipt, RED],
  paid: ['Paid', Banknote, YELLOW],
};
const INVOICE: Labels = {
  draft: ['Draft', FileText, BLUE],
  posted: ['Posted', Receipt, ORANGE],
  paid: ['Paid', Banknote, TEAL],
};
const DELIVERY: Labels = {
  ready: ['Ready to go', PackageOpen, ORANGE],
  done: ['Delivered', PackageCheck, TEAL],
};
const RECEIPT: Labels = {
  ready: ['On the way', PackageOpen, ORANGE],
  done: ['Received', Warehouse, TEAL],
};

function road({ steps, at, part, cancelled }: Progress, labels: Labels, days: Days = {}): Road {
  return {
    at,
    part,
    stopped: cancelled ? 'Cancelled' : undefined,
    stops: steps.map(({ key, done }) => {
      const [label, icon, color] = labels[key]!;
      const day = days[key];
      return {
        key,
        label,
        icon,
        color,
        ink: color === YELLOW,
        done,
        when: done && day ? shortDate(day) : undefined,
      };
    }),
  };
}

const latest = (days: (string | null | undefined)[]) =>
  days
    .filter((d): d is string => !!d)
    .sort()
    .at(-1);

/** The road of an order. The details of one order know more days than a row of the list. */
export function useOrderRoad(kind: OrderKind) {
  const { has } = useSession();
  const apps = { inventory: has('inventory'), accounting: has('accounting') };
  return (order: OrderSummary | Order): Road => {
    const papers = 'invoices' in order ? order.invoices.filter((i) => i.status !== 'cancelled') : [];
    const moved = 'pickings' in order ? latest(order.pickings.map((p) => p.doneAt)) : undefined;
    const billed = latest(papers.map((i) => i.invoiceDate));
    const paid = latest(papers.map((i) => i.paidOn));
    const days: Days = { draft: order.orderDate, confirmed: order.confirmedAt, paid };
    return kind === 'sales'
      ? road(
          saleProgress(
            {
              ...order,
              deliveryStatus: order.deliveryStatus ?? 'no',
              invoiceStatus: order.invoiceStatus ?? 'no',
            },
            apps,
          ),
          SALE,
          { ...days, delivered: moved, invoiced: billed },
        )
      : road(
          purchaseProgress(
            { ...order, receiptStatus: order.receiptStatus ?? 'no', billStatus: order.billStatus ?? 'no' },
            apps,
          ),
          PURCHASE,
          { ...days, received: moved, billed },
        );
  };
}

export const invoiceRoad = (invoice: InvoiceSummary, paidOn?: string) =>
  road(invoiceProgress(invoice), INVOICE, {
    draft: invoice.status === 'draft' ? invoice.invoiceDate : undefined,
    posted: invoice.invoiceDate,
    paid: paidOn,
  });

/** Whether an invoice was paid, for a line in a list of papers. */
export const invoiceState = ({ status, paymentStatus }: { status: string; paymentStatus: string }) =>
  status === 'draft'
    ? 'Draft'
    : status === 'cancelled'
      ? 'Cancelled'
      : paymentStatus === 'paid'
        ? 'Paid'
        : paymentStatus === 'partial'
          ? 'Part paid'
          : 'Not paid';

export const transferRoad = (transfer: Transfer) =>
  road(transferProgress(transfer), transfer.kind === 'receipt' ? RECEIPT : DELIVERY, {
    ready: transfer.scheduledAt,
    done: transfer.doneAt,
  });

// ---------- deals: every company has its own stages ----------

const STAGE_COLORS = [
  { color: BLUE, paper: '#e3eefa' },
  { color: YELLOW, paper: '#fff5d6', ink: true },
  { color: PINK, paper: '#fdeaf1' },
  { color: ORANGE, paper: '#fff0e4' },
  { color: BROWN, paper: '#f6ece5' },
];
const STAGE_SIGNS = [Sparkles, UserCheck, FileText, Handshake];

export interface StageLook {
  color: string;
  paper: string;
  ink?: boolean;
  icon: LucideIcon;
}
/** Won is always green. The other stages take the next colour in their order on the board. */
export function stageLook(stages: Stage[], id: string): StageLook {
  const i = Math.max(
    0,
    stages.findIndex((s) => s.id === id),
  );
  return stages[i]?.isWon
    ? { color: TEAL, paper: '#def2ee', icon: Trophy }
    : { ...STAGE_COLORS[i % STAGE_COLORS.length], icon: STAGE_SIGNS[i % STAGE_SIGNS.length] };
}

export function dealRoad(deal: Lead, stages: Stage[]): Road {
  const at = Math.max(
    0,
    stages.findIndex((s) => s.id === deal.stageId),
  );
  return {
    at,
    part: 0,
    stopped: deal.status === 'lost' ? 'Lost' : undefined,
    stops: stages.map((stage, i) => ({
      key: stage.id,
      label: stage.name,
      ...stageLook(stages, stage.id),
      done: i <= at,
    })),
  };
}
