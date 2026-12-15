/**
 * The story of the sample company: a made-up pottery shop and its last 12 months. Everything here is invented.
 * It is worked out from the company's today, currency and country only, so the same day always gives the same
 * shop. Amounts are in the company's currency: the dollar prices below are scaled to it.
 */
import { addDays } from '../helpers';

/** Roughly how many of a currency one dollar buys, so that a mug costs what a mug costs. */
const PER_DOLLAR: Record<string, number> = {
  AED: 3.7,
  ARS: 900,
  AUD: 1.5,
  BDT: 120,
  BHD: 0.4,
  BRL: 5.5,
  CAD: 1.4,
  CHF: 0.9,
  CLP: 950,
  CNY: 7.2,
  COP: 4000,
  CZK: 23,
  DKK: 7,
  EGP: 50,
  EUR: 0.9,
  GBP: 0.8,
  GHS: 15,
  HKD: 7.8,
  HUF: 360,
  IDR: 16000,
  INR: 85,
  JPY: 150,
  KES: 130,
  KRW: 1350,
  KWD: 0.3,
  LKR: 300,
  MAD: 10,
  MXN: 18,
  MYR: 4.5,
  NGN: 1500,
  NOK: 10.5,
  NPR: 135,
  NZD: 1.7,
  OMR: 0.4,
  PEN: 3.7,
  PHP: 57,
  PKR: 280,
  PLN: 4,
  QAR: 3.6,
  RUB: 90,
  SAR: 3.75,
  SEK: 10.5,
  SGD: 1.3,
  THB: 35,
  TRY: 35,
  UAH: 41,
  USD: 1,
  VND: 25000,
  ZAR: 18,
};

/** A usual sales tax on goods, so invoices look like the ones the company sends. */
const TAX: Record<string, number> = {
  AE: 5,
  AU: 10,
  BD: 15,
  CA: 5,
  DE: 19,
  ES: 21,
  FR: 20,
  GB: 20,
  IN: 12,
  IT: 22,
  NL: 21,
  NZ: 15,
  PK: 18,
  SA: 15,
  US: 8,
};

const CITIES: Record<string, string[]> = {
  PK: ['Lahore', 'Karachi', 'Islamabad', 'Multan', 'Faisalabad', 'Peshawar'],
  IN: ['Mumbai', 'Jaipur', 'Pune', 'Delhi', 'Kochi', 'Bengaluru'],
  GB: ['Leeds', 'Bristol', 'York', 'London', 'Brighton', 'Manchester'],
  US: ['Portland', 'Austin', 'Denver', 'Santa Fe', 'Boston', 'Seattle'],
  AE: ['Dubai', 'Sharjah', 'Abu Dhabi', 'Ajman', 'Dubai', 'Sharjah'],
};

/** Prices that look chosen by a person: 3,500 not 3,497.20. */
function nice(value: number): number {
  if (value >= 1000) return Math.round(value / 50) * 50;
  if (value >= 100) return Math.round(value / 5) * 5;
  if (value >= 20) return Math.round(value);
  return Math.round(value * 2) / 2;
}

/** The same numbers every time: a small seeded generator. */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type CustomerKind = 'cafe' | 'hotel' | 'shop' | 'kitchen' | 'person';

export interface StoryContact {
  key: string;
  name: string;
  kind: 'company' | 'person';
  trade: CustomerKind | 'vendor';
  email: string;
  phone: string;
  city?: string;
  isCustomer: boolean;
  isVendor: boolean;
  day: string;
}

export interface StoryProduct {
  sku: string;
  name: string;
  type: 'storable' | 'consumable' | 'service';
  salePrice: number;
  cost: number;
  taxRate: number;
  lowStockLevel: number | null;
  /** How many are free to sell at the end of the story. Only three are below their low stock level. */
  finalStock: number;
}

export interface StoryLine {
  sku?: string;
  description?: string;
  quantity: number;
  unitPrice?: number;
}

export type PurchaseState = 'rfq' | 'on_the_way' | 'billed' | 'paid';

export interface StoryPurchase {
  vendor: string;
  day: string;
  lines: StoryLine[];
  state: PurchaseState;
  receivedDay: string;
  billDay: string;
  paidDay: string;
}

export interface StoryDeal {
  title: string;
  /** A customer's key, or a person who isn't a customer yet. */
  customer?: string;
  contactName?: string;
  value: number;
  stage: number;
  probability: number;
  priority: number;
  source: string;
  tags: string[];
  quantity: number;
  glaze: string;
  product: string;
  day: string;
  closingDate: string;
  outcome: 'open' | 'won' | 'lost';
  /** When a lost deal was lost. A won deal is won by its order. */
  closedDay?: string;
  lostReason?: string;
}

export type OrderState = 'draft' | 'sent' | 'cancelled' | 'waiting' | 'delivered' | 'invoiced';

export interface StoryOrder {
  customer: string;
  day: string;
  lines: StoryLine[];
  state: OrderState;
  /** The deal whose quotation this order is. */
  deal?: number;
  deliveredDay: string;
  invoiceDay: string;
  /** Parts of the total paid, and when. 1 is everything that is left. */
  payments: { day: string; share: number }[];
  note?: string;
}

export interface StoryNote {
  on: RecordRef;
  text: string;
  day: string;
}

export interface StoryFollowUp {
  on: RecordRef;
  kind: 'call' | 'email' | 'meeting' | 'todo';
  text: string;
  dueDate: string;
}

/** A record of the story: a contact or product by key, a deal, order or purchase by its place in the story. */
export type RecordRef =
  | { type: 'contact'; key: string }
  | { type: 'product'; sku: string }
  | { type: 'lead'; index: number }
  | { type: 'sale_order'; index: number }
  | { type: 'purchase_order'; index: number }
  | { type: 'invoice'; order: number };

export const POTTERY_CRM = {
  stages: ['New enquiry', 'Samples shown', 'Price sent', 'Talking terms'],
  glazes: ['Blue', 'White', 'Speckled', 'Earth brown'],
  tags: ['Café', 'Hotel', 'Gift shop', 'Repeat customer', 'Logo on mugs'],
  sources: ['Instagram', 'Walk-in', 'Referral', 'Trade fair', 'WhatsApp'],
  lostReasons: ['Too expensive', 'Chose another potter', 'Needed it sooner', 'No reply'],
};

export interface Story {
  today: string;
  /** When the shop started using the app: before anything else happened. */
  startDay: string;
  contacts: StoryContact[];
  products: StoryProduct[];
  /** Stock counted on the first day, so that no delivery ever had to wait for goods. */
  openingStock: Record<string, number>;
  productDay: string;
  purchases: StoryPurchase[];
  deals: StoryDeal[];
  orders: StoryOrder[];
  notes: StoryNote[];
  followUps: StoryFollowUp[];
}

export function writeStory(input: {
  today: string;
  currency?: string;
  country?: string;
  /** The apps the sample has. Stock only moves with Inventory. */
  modules: readonly string[];
}): Story {
  const { today } = input;
  const day = (daysAgo: number) => addDays(today, -daysAgo);
  const rate = PER_DOLLAR[input.currency ?? 'USD'] ?? 1;
  const money = (dollars: number) => nice(dollars * rate);
  const taxRate = TAX[input.country ?? ''] ?? 10;
  const cities = CITIES[input.country ?? ''] ?? [];
  const next = random(20261215);
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  const between = (low: number, high: number) => low + Math.floor(next() * (high - low + 1));

  // ---------- people and companies ----------
  let phone = 100;
  const contact = (
    key: string,
    name: string,
    trade: StoryContact['trade'],
    mail: string,
    daysAgo: number,
  ): StoryContact => {
    phone += 1;
    return {
      key,
      name,
      kind: trade === 'person' ? 'person' : 'company',
      trade,
      email: mail,
      phone: `555-0${phone}`,
      city: cities.length ? cities[phone % cities.length] : undefined,
      isCustomer: trade !== 'vendor',
      isVendor: trade === 'vendor',
      day: day(daysAgo),
    };
  };
  const contacts = [
    contact('clay', 'River Clay Works', 'vendor', 'orders@riverclay.example', 372),
    contact('kiln', 'Sunny Kiln Workshop', 'vendor', 'hello@sunnykiln.example', 371),
    contact('boxes', 'Pack Right Boxes', 'vendor', 'sales@packright.example', 368),
    contact('chai', 'Chai Corner Café', 'cafe', 'hello@chaicorner.example', 365),
    contact('hilltop', 'Hilltop Hotel', 'hotel', 'purchasing@hilltophotel.example', 360),
    contact('leaf', 'Little Leaf Gift Shop', 'shop', 'shop@littleleaf.example', 352),
    contact('bluedoor', 'Blue Door Bakery', 'cafe', 'orders@bluedoor.example', 340),
    contact('saffron', 'Saffron Kitchen', 'kitchen', 'chef@saffronkitchen.example', 318),
    contact('sara', 'Sara Malik', 'person', 'sara.malik@mail.example', 300),
    contact('lakeview', 'Lakeview Guest House', 'hotel', 'stay@lakeview.example', 270),
    contact('reading', 'The Reading Room Café', 'cafe', 'team@readingroom.example', 230),
    contact('green', 'Green Corner Plant Studio', 'shop', 'plants@greencorner.example', 190),
    contact('oldtown', 'Old Town Inn', 'hotel', 'manager@oldtowninn.example', 150),
    contact('tom', 'Tom Reed', 'person', 'tom.reed@mail.example', 120),
    contact('hearth', 'Home & Hearth Store', 'shop', 'buying@homehearth.example', 80),
  ];
  const customers = contacts.filter((c) => c.isCustomer);

  // ---------- products ----------
  const product = (
    sku: string,
    name: string,
    dollars: number,
    costDollars: number,
    lowStockLevel: number | null,
    finalStock: number,
    type: StoryProduct['type'] = 'storable',
  ): StoryProduct => ({
    sku,
    name,
    type,
    salePrice: money(dollars),
    cost: money(costDollars),
    taxRate: type === 'service' ? 0 : taxRate,
    lowStockLevel,
    finalStock,
  });
  const products = [
    product('MUG-BLU', 'Classic mug, blue glaze', 14, 5, 20, 64),
    product('MUG-WHT', 'Classic mug, white glaze', 14, 5, 20, 48),
    product('MUG-SPK', 'Speckled latte mug', 16, 6, 15, 6),
    product('CUP-ESP', 'Espresso cups, set of 2', 18, 7, 10, 22),
    product('BWL-CER', 'Cereal bowl', 12, 4.5, 15, 40),
    product('BWL-RMN', 'Ramen bowl', 20, 8, 10, 18),
    product('BWL-SRV', 'Large serving bowl', 32, 13, 6, 11),
    product('POT-SML', 'Small teapot', 38, 16, 5, 9),
    product('POT-FAM', 'Family teapot', 52, 22, 4, 1),
    product('PLT-HNG', 'Hanging planter', 24, 9, 6, 2),
    product('PLT-DSK', 'Desk planter', 15, 5.5, 10, 27),
    product('BOX-GFT', 'Gift box', 3, 1, null, 0, 'consumable'),
    product('SRV-LOGO', 'Logo printed on a mug', 4, 0, null, 0, 'service'),
    product('SRV-CLASS', 'Pottery class, 2 hours', 45, 0, null, 0, 'service'),
  ];

  // ---------- purchases ----------
  const clayBag = { description: 'Stoneware clay, 25 kg bag', unitPrice: money(30) };
  const glaze = { description: 'Glaze powder, 5 kg', unitPrice: money(42) };
  const purchase = (
    vendor: string,
    daysAgo: number,
    lines: StoryLine[],
    state: PurchaseState,
    paidAfter = 20,
  ): StoryPurchase => ({
    vendor,
    day: day(daysAgo),
    lines,
    state,
    receivedDay: day(Math.max(daysAgo - 5, 0)),
    billDay: day(Math.max(daysAgo - 5, 0)),
    paidDay: day(Math.max(daysAgo - 5 - paidAfter, 0)),
  });
  const purchases = [
    purchase(
      'clay',
      330,
      [
        { ...clayBag, quantity: 20 },
        { ...glaze, quantity: 4 },
      ],
      'paid',
    ),
    purchase(
      'kiln',
      300,
      [
        { sku: 'POT-SML', quantity: 12 },
        { sku: 'PLT-DSK', quantity: 30 },
      ],
      'paid',
      25,
    ),
    purchase('boxes', 240, [{ sku: 'BOX-GFT', quantity: 200 }], 'paid', 14),
    purchase('clay', 180, [{ ...clayBag, quantity: 24 }], 'paid', 18),
    purchase(
      'kiln',
      120,
      [
        { sku: 'POT-SML', quantity: 10 },
        { sku: 'BWL-SRV', quantity: 12 },
      ],
      'billed',
    ),
    purchase('boxes', 45, [{ sku: 'BOX-GFT', quantity: 150 }], 'billed'),
    purchase(
      'kiln',
      9,
      [
        { sku: 'POT-FAM', quantity: 12 },
        { sku: 'PLT-HNG', quantity: 20 },
        { sku: 'MUG-SPK', quantity: 48 },
      ],
      'on_the_way',
    ),
    purchase(
      'clay',
      2,
      [
        { ...clayBag, quantity: 30 },
        { ...glaze, quantity: 6 },
      ],
      'rfq',
    ),
  ];

  // ---------- deals ----------
  const deal = (
    title: string,
    who: { customer?: string; contactName?: string },
    dollars: number,
    stage: number,
    more: Partial<StoryDeal> & { daysAgo: number; closesIn: number },
  ): StoryDeal => ({
    title,
    ...who,
    value: money(dollars),
    stage,
    probability: [10, 30, 50, 70][stage],
    priority: 0,
    source: 'Instagram',
    tags: [],
    quantity: 0,
    glaze: 'Blue',
    product: 'Mugs',
    outcome: 'open',
    ...more,
    day: day(more.daysAgo),
    closingDate: addDays(today, more.closesIn),
  });
  const deals: StoryDeal[] = [
    deal('Logo mugs for Chai Corner', { customer: 'chai' }, 1400, 3, {
      daysAgo: 96,
      closesIn: -60,
      outcome: 'won',
      tags: ['Café', 'Logo on mugs'],
      quantity: 100,
      source: 'Instagram',
      priority: 2,
    }),
    deal('Breakfast set for Hilltop Hotel', { customer: 'hilltop' }, 2600, 3, {
      daysAgo: 82,
      closesIn: -36,
      outcome: 'won',
      tags: ['Hotel', 'Repeat customer'],
      quantity: 120,
      glaze: 'White',
      product: 'Mugs and cereal bowls',
      source: 'Referral',
      priority: 2,
    }),
    deal('Gift shelf for Little Leaf', { customer: 'leaf' }, 900, 3, {
      daysAgo: 52,
      closesIn: -21,
      outcome: 'won',
      tags: ['Gift shop'],
      quantity: 40,
      glaze: 'Speckled',
      product: 'Planters and mugs',
      source: 'Trade fair',
      priority: 1,
    }),
    deal('Ramen bowls for a noodle bar', { contactName: 'Imran at Noodle Lane' }, 1100, 2, {
      daysAgo: 70,
      closesIn: -40,
      outcome: 'lost',
      closedDay: day(40),
      lostReason: 'Too expensive',
      quantity: 60,
      glaze: 'Earth brown',
      product: 'Ramen bowls',
      source: 'Walk-in',
    }),
    deal('Wedding favours for 150 guests', { contactName: 'Hina Raza' }, 750, 1, {
      daysAgo: 55,
      closesIn: -30,
      outcome: 'lost',
      closedDay: day(30),
      lostReason: 'Needed it sooner',
      quantity: 150,
      glaze: 'White',
      product: 'Small cups',
      source: 'WhatsApp',
    }),
    deal('Teapots for Lakeview Guest House', { customer: 'lakeview' }, 1300, 3, {
      daysAgo: 30,
      closesIn: 5,
      tags: ['Hotel'],
      quantity: 24,
      glaze: 'White',
      product: 'Family teapots',
      source: 'Referral',
      priority: 2,
    }),
    deal('Planters for Green Corner', { customer: 'green' }, 800, 3, {
      daysAgo: 26,
      closesIn: 12,
      tags: ['Gift shop', 'Repeat customer'],
      quantity: 40,
      glaze: 'Earth brown',
      product: 'Hanging planters',
      source: 'Walk-in',
    }),
    deal('Speckled mugs for The Reading Room', { customer: 'reading' }, 1000, 2, {
      daysAgo: 20,
      closesIn: 9,
      tags: ['Café'],
      quantity: 60,
      glaze: 'Speckled',
      product: 'Latte mugs',
      source: 'Instagram',
      priority: 1,
    }),
    deal('Café start-up set', { contactName: 'Bilal at Maple Street Café' }, 2200, 2, {
      daysAgo: 16,
      closesIn: 20,
      tags: ['Café', 'Logo on mugs'],
      quantity: 100,
      glaze: 'Blue',
      product: 'Mugs, cups and plates',
      source: 'Instagram',
      priority: 1,
    }),
    deal('Serving bowls for Saffron Kitchen', { customer: 'saffron' }, 650, 1, {
      daysAgo: 12,
      closesIn: 18,
      tags: ['Repeat customer'],
      quantity: 20,
      glaze: 'Earth brown',
      product: 'Serving bowls',
      source: 'Referral',
    }),
    deal('Gift boxes for an office', { contactName: 'Office manager, Bright Path Studio' }, 1800, 1, {
      daysAgo: 9,
      closesIn: 25,
      tags: ['Logo on mugs'],
      quantity: 80,
      glaze: 'Blue',
      product: 'Mugs in gift boxes',
      source: 'Trade fair',
    }),
    deal('Room mugs for the new wing', { customer: 'oldtown' }, 1500, 0, {
      daysAgo: 6,
      closesIn: 40,
      tags: ['Hotel', 'Repeat customer'],
      quantity: 80,
      glaze: 'White',
      source: 'WhatsApp',
    }),
    deal('Pottery class for 10 people', { contactName: 'Nora Ellis' }, 450, 0, {
      daysAgo: 3,
      closesIn: 21,
      quantity: 10,
      glaze: 'Earth brown',
      product: 'Class',
      source: 'Instagram',
    }),
    deal('Matching bowls for Blue Door Bakery', { customer: 'bluedoor' }, 700, 0, {
      daysAgo: 1,
      closesIn: 30,
      tags: ['Café'],
      quantity: 36,
      glaze: 'Speckled',
      product: 'Cereal bowls',
      source: 'WhatsApp',
    }),
  ];

  // ---------- sales orders ----------
  const BUYS: Record<CustomerKind, string[]> = {
    cafe: ['MUG-BLU', 'MUG-WHT', 'MUG-SPK', 'CUP-ESP', 'BWL-CER'],
    hotel: ['MUG-WHT', 'BWL-CER', 'POT-SML', 'BWL-SRV', 'CUP-ESP'],
    shop: ['PLT-DSK', 'PLT-HNG', 'POT-SML', 'MUG-SPK', 'BOX-GFT'],
    kitchen: ['BWL-RMN', 'BWL-SRV', 'BWL-CER'],
    person: ['MUG-BLU', 'POT-FAM', 'PLT-DSK', 'SRV-CLASS'],
  };
  const SIZE: Record<CustomerKind, [number, number]> = {
    cafe: [6, 18],
    hotel: [6, 16],
    shop: [3, 10],
    kitchen: [4, 12],
    person: [1, 2],
  };
  const linesFor = (who: StoryContact): StoryLine[] => {
    const trade = who.trade as CustomerKind;
    const count = trade === 'person' ? 1 : between(1, 3);
    const skus = new Set<string>();
    while (skus.size < count) skus.add(pick(BUYS[trade]));
    const lines: StoryLine[] = [...skus].map((sku) => ({ sku, quantity: between(...SIZE[trade]) }));
    if (trade === 'cafe' && next() < 0.2) lines.push({ sku: 'SRV-LOGO', quantity: lines[0].quantity });
    return lines;
  };
  // The quotations of the won deals, with what they sold.
  const dealLines: Record<number, StoryLine[]> = {
    0: [
      { sku: 'MUG-BLU', quantity: 100 },
      { sku: 'SRV-LOGO', quantity: 100 },
    ],
    1: [
      { sku: 'MUG-WHT', quantity: 60 },
      { sku: 'BWL-CER', quantity: 60 },
    ],
    2: [
      { sku: 'PLT-HNG', quantity: 12 },
      { sku: 'PLT-DSK', quantity: 16 },
      { sku: 'MUG-SPK', quantity: 12 },
    ],
  };
  const dealDays: Record<number, number> = { 0: 60, 1: 36, 2: 21 };

  // Days ago of each order, oldest first: more orders as the shop grows. The last ones are set by hand, so each
  // state of a recent order is there.
  const recent = [13, 11, 9, 8, 6, 5, 3, 2, 1, 0];
  const older: number[] = [];
  for (let i = 0; i < 50; i++) older.push(Math.round(362 - 345 * (i / 49) ** 0.8) + between(0, 2));
  const offsets = [...older.map((d) => Math.max(d, 15)), ...recent];
  const regulars = customers.filter((c) => c.trade !== 'person');
  const orders: StoryOrder[] = offsets.map((daysAgo, i) => {
    // Customers only buy after they became one.
    const known = customers.filter((c) => c.day <= day(daysAgo));
    const pool = next() < 0.8 ? known.filter((c) => regulars.includes(c)) : known;
    const who = pick(pool.length ? pool : known);
    return {
      customer: who.key,
      day: day(daysAgo),
      lines: linesFor(who),
      state: 'invoiced',
      deliveredDay: day(Math.max(daysAgo - 2, 0)),
      invoiceDay: day(Math.max(daysAgo - 2, 0)),
      payments: [],
      note: i === 20 ? 'Wrap each piece in paper: they go into gift hampers.' : undefined,
    };
  });
  // The quotations of won deals, in their place by date.
  for (const [index, lines] of Object.entries(dealLines)) {
    const d = deals[Number(index)];
    const daysAgo = dealDays[Number(index)];
    orders.push({
      customer: d.customer!,
      day: day(daysAgo),
      lines,
      state: 'invoiced',
      deal: Number(index),
      deliveredDay: day(daysAgo - 3),
      invoiceDay: day(daysAgo - 3),
      payments: [],
    });
  }
  orders.sort((a, b) => a.day.localeCompare(b.day));

  // States of the recent ones, newest first.
  const newest: [OrderState, string?][] = [
    ['draft'],
    ['sent'],
    ['draft'],
    ['waiting'],
    ['sent'],
    ['waiting'],
    ['draft', 'The customer will collect from the shop.'],
    ['delivered'],
    ['delivered'],
  ];
  for (const [i, [state, note]] of newest.entries()) {
    const order = orders[orders.length - 1 - i];
    order.state = state;
    if (note) order.note = note;
  }
  // One quotation, months ago, that the customer said no to.
  const cancelled = orders.findIndex((o) => o.day >= day(150) && o.deal === undefined);
  orders[cancelled].state = 'cancelled';

  // Payments: old invoices are paid, a few are late, some recent ones are part paid.
  let late = 0;
  let partNotDue = 0;
  let partLate = 0;
  for (const order of orders) {
    if (order.state !== 'invoiced') continue;
    const age = (Date.parse(today) - Date.parse(order.invoiceDay)) / 86_400_000;
    const paidAfter = between(8, 28);
    const payDay = addDays(order.invoiceDay, paidAfter);
    if (age <= 30) {
      if (partNotDue < 2 && age > 6) {
        partNotDue += 1;
        order.payments = [{ day: addDays(order.invoiceDay, 3), share: 0.5 }];
      }
    } else if (age <= 75 && late < 3 && order.deal === undefined) {
      late += 1;
    } else if (age > 75 && age < 140 && partLate < 1 && order.deal === undefined) {
      partLate += 1;
      order.payments = [{ day: addDays(order.invoiceDay, 20), share: 0.4 }];
    } else {
      order.payments = [{ day: payDay < today ? payDay : addDays(today, -1), share: 1 }];
    }
  }

  // ---------- stock ----------
  // Stock comes in by purchases and goes out by deliveries, only with Inventory. The first count is what makes
  // the end come out right, and never less than what keeps every day of the history above zero. Orders waiting
  // for delivery hold their goods: the shelf has those on top of what is free to sell.
  const openingStock: Record<string, number> = {};
  if (input.modules.includes('inventory')) {
    const changes: Record<string, { day: string; quantity: number }[]> = {};
    const held: Record<string, number> = {};
    const add = (sku: string, day: string, quantity: number) => (changes[sku] ??= []).push({ day, quantity });
    for (const o of orders)
      for (const l of o.lines) {
        if (!l.sku) continue;
        if (o.state === 'waiting') held[l.sku] = (held[l.sku] ?? 0) + l.quantity;
        if (o.state === 'delivered' || o.state === 'invoiced') add(l.sku, o.deliveredDay, -l.quantity);
      }
    if (input.modules.includes('purchase'))
      for (const p of purchases)
        if (p.state === 'billed' || p.state === 'paid')
          for (const l of p.lines) if (l.sku) add(l.sku, p.receivedDay, l.quantity);
    for (const p of products) {
      if (p.type !== 'storable') continue;
      // Goods that come in on a day are on the shelf before that day's deliveries leave.
      const list = (changes[p.sku] ?? []).sort(
        (x, y) => x.day.localeCompare(y.day) || y.quantity - x.quantity,
      );
      let level = 0;
      let lowest = 0;
      for (const c of list) {
        level += c.quantity;
        lowest = Math.min(lowest, level);
      }
      const opening = Math.max(p.finalStock + (held[p.sku] ?? 0) - level, -lowest);
      openingStock[p.sku] = opening;
      p.finalStock = opening + level - (held[p.sku] ?? 0);
    }
  }

  // ---------- notes and follow-ups ----------
  const invoiced = orders.map((o, i) => ({ o, i })).filter(({ o }) => o.state === 'invoiced');
  const lateOrder = invoiced.find(({ o }) => !o.payments.length && o.invoiceDay < day(30));
  const partOrder = invoiced.find(({ o }) => o.payments.some((p) => p.share < 1));
  const waiting = orders.findIndex((o) => o.state === 'waiting');
  const noteOrder = orders.findIndex((o) => o.note && o.state === 'invoiced');
  const recentNote = orders.findIndex((o) => o.note && o.state !== 'invoiced');

  const notes: StoryNote[] = [
    {
      on: { type: 'contact', key: 'clay' },
      text: 'Clay gets dearer every January. Order a big batch in December.',
      day: day(320),
    },
    {
      on: { type: 'contact', key: 'kiln' },
      text: 'They fire our big batches. Book the kiln two weeks ahead.',
      day: day(290),
    },
    {
      on: { type: 'contact', key: 'chai' },
      text: 'Likes deliveries before 10 in the morning, when the café is quiet.',
      day: day(200),
    },
    {
      on: { type: 'contact', key: 'hilltop' },
      text: 'Pays at the end of the month. Ask for the purchasing team, not reception.',
      day: day(150),
    },
    {
      on: { type: 'contact', key: 'leaf' },
      text: 'Sells our planters on the front shelf. Wants new colours every season.',
      day: day(90),
    },
    {
      on: { type: 'contact', key: 'sara' },
      text: 'Comes to the Saturday class. Bought two teapots as gifts.',
      day: day(60),
    },
    {
      on: { type: 'contact', key: 'lakeview' },
      text: 'New owner since spring. Wants a warmer, earthier look.',
      day: day(31),
    },
    {
      on: { type: 'product', sku: 'POT-FAM' },
      text: 'Lids break easily in transit: pack with two layers of paper.',
      day: day(120),
    },
    {
      on: { type: 'product', sku: 'MUG-SPK' },
      text: 'Batch 14 came out a little lighter. Customers like it.',
      day: day(70),
    },
    {
      on: { type: 'product', sku: 'PLT-HNG' },
      text: 'Rope for the hangers is on the top shelf of the back store.',
      day: day(100),
    },
    {
      on: { type: 'lead', index: 3 },
      text: 'They found cheaper bowls from a factory. Ask again when they open a second branch.',
      day: day(40),
    },
    {
      on: { type: 'lead', index: 5 },
      text: 'Asked for the family teapot in white. Sent photos on WhatsApp.',
      day: day(20),
    },
    {
      on: { type: 'lead', index: 7 },
      text: 'Loved the speckled sample. Asked if it is dishwasher safe: it is.',
      day: day(15),
    },
    {
      on: { type: 'lead', index: 8 },
      text: 'Opening in two months. Needs mugs, espresso cups and their logo.',
      day: day(14),
    },
    { on: { type: 'lead', index: 9 }, text: 'The chef wants bowls that stack well.', day: day(10) },
    { on: { type: 'purchase_order', index: 6 }, text: 'Their driver only comes on Tuesdays.', day: day(8) },
  ];
  if (noteOrder >= 0)
    notes.push({
      on: { type: 'sale_order', index: noteOrder },
      text: orders[noteOrder].note!,
      day: orders[noteOrder].day,
    });
  if (recentNote >= 0)
    notes.push({
      on: { type: 'sale_order', index: recentNote },
      text: orders[recentNote].note!,
      day: orders[recentNote].day,
    });
  if (partOrder)
    notes.push({
      on: { type: 'invoice', order: partOrder.i },
      text: 'Asked to pay in two parts. The rest comes next month.',
      day: partOrder.o.payments[0].day,
    });
  notes.push({
    on: { type: 'contact', key: 'hearth' },
    text: 'Found us at the trade fair. Interested in gift boxes for the holidays.',
    day: day(78),
  });

  const followUps: StoryFollowUp[] = [
    {
      on: { type: 'contact', key: 'oldtown' },
      kind: 'call',
      text: 'Ask how the new mugs are doing',
      dueDate: day(4),
    },
    {
      on: { type: 'contact', key: 'hilltop' },
      kind: 'call',
      text: 'Call about the unpaid invoice',
      dueDate: day(3),
    },
    {
      on: { type: 'lead', index: 7 },
      kind: 'email',
      text: 'Send the price list for speckled mugs',
      dueDate: day(2),
    },
    { on: { type: 'lead', index: 5 }, kind: 'meeting', text: 'Show the white family teapot', dueDate: today },
    { on: { type: 'contact', key: 'reading' }, kind: 'call', text: 'Agree a delivery time', dueDate: today },
    {
      on: { type: 'product', sku: 'POT-FAM' },
      kind: 'todo',
      text: 'Check when the family teapots arrive',
      dueDate: today,
    },
    {
      on: { type: 'lead', index: 8 },
      kind: 'email',
      text: 'Send the logo mock-up',
      dueDate: addDays(today, 3),
    },
    {
      on: { type: 'lead', index: 6 },
      kind: 'call',
      text: 'Follow up on the planters price',
      dueDate: addDays(today, 4),
    },
    {
      on: { type: 'purchase_order', index: 6 },
      kind: 'todo',
      text: 'Count the teapots and planters when they arrive',
      dueDate: addDays(today, 5),
    },
    {
      on: { type: 'contact', key: 'leaf' },
      kind: 'meeting',
      text: 'Bring the spring colours to Little Leaf',
      dueDate: addDays(today, 6),
    },
  ];
  if (waiting >= 0)
    followUps.push({
      on: { type: 'sale_order', index: waiting },
      kind: 'todo',
      text: 'Pack the order and book the driver',
      dueDate: day(1),
    });
  if (lateOrder)
    followUps.push({
      on: { type: 'invoice', order: lateOrder.i },
      kind: 'email',
      text: 'Send a friendly payment reminder',
      dueDate: addDays(today, 2),
    });

  return {
    today,
    startDay: day(380),
    contacts,
    products,
    openingStock,
    productDay: day(375),
    purchases,
    deals,
    orders,
    notes,
    followUps,
  };
}
