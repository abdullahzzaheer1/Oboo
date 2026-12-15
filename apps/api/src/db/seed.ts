/**
 * `npm run db:seed` - create a demo company with realistic data, through the public API.
 * Prints the generated demo login once. Never run against production.
 */
import { randomBytes } from 'node:crypto';
import { buildApp } from '../app';
import { loadConfig } from '../config';
import { InjectClient } from '../lib/inject-client';
import { connectDatabase } from './client';

const config = loadConfig();
if (config.isProd) throw new Error('Refusing to seed demo data in production');

const database = await connectDatabase(config.databaseUrl);
await database.migrate();
const app = await buildApp({ config: { ...config, nodeEnv: 'test' }, database });
const api = new InjectClient(app);

const email = `demo+${randomBytes(3).toString('hex')}@oboo.local`;
const password = randomBytes(12).toString('base64url');

await api.post('/api/v1/auth/signup', {
  companyName: 'Cyan Coffee Roasters',
  name: 'Demo Admin',
  email,
  password,
});
await api.post('/api/v1/setup', {
  industry: 'distribution',
  modules: ['crm', 'sales', 'purchase', 'inventory', 'accounting', 'projects', 'helpdesk'],
  company: { settings: { currency: 'USD', country: 'US', timezone: 'UTC', fiscalYearStartMonth: 1 } },
});

const customer = (name: string, mail: string) =>
  api.post('/api/v1/contacts', { name, email: mail, isCustomer: true });
const [bean, cafe, hotel] = [
  await api.post('/api/v1/contacts', {
    name: 'Highland Bean Co.',
    email: 'orders@highland.example',
    isCustomer: false,
    isVendor: true,
  }),
  await customer('Corner Cafe', 'hello@cornercafe.example'),
  await customer('Seaside Hotel', 'purchasing@seaside.example'),
];
const product = (
  name: string,
  sku: string,
  salePrice: number,
  cost: number,
  more: { type?: string; lowStockLevel?: number } = {},
) => api.post('/api/v1/products', { name, sku, salePrice, cost, taxRate: 10, ...more });
const [espresso, decaf, grinder, training] = [
  await product('Espresso blend 1kg', 'ESP-1KG', 24, 11),
  await product('Decaf blend 1kg', 'DEC-1KG', 26, 12.5),
  await product('Burr grinder', 'GRD-01', 189, 95, { lowStockLevel: 8 }),
  await product('Barista training (hour)', 'SRV-TRAIN', 60, 0, { type: 'service' }),
];
await api.post('/api/v1/inventory/adjustments', { productId: espresso.id, countedQuantity: 120 });
await api.post('/api/v1/inventory/adjustments', { productId: decaf.id, countedQuantity: 40 });
await api.post('/api/v1/inventory/adjustments', { productId: grinder.id, countedQuantity: 6 });

const stages = (await api.get('/api/v1/crm/stages')).items;
await api.post('/api/v1/crm/leads', {
  title: 'Weekly espresso supply',
  partnerId: cafe.id,
  expectedRevenue: 4800,
  probability: 40,
  stageId: stages[1].id,
  // A distributor gets the wholesale CRM, where a phone number must be filled.
  phone: '555-0101',
  custom: { city: 'Portland', monthlyQuantity: 40, creditDays: 30 },
});
await api.post('/api/v1/crm/leads', {
  title: 'Hotel breakfast coffee',
  partnerId: hotel.id,
  expectedRevenue: 12500,
  probability: 20,
  priority: 2,
  phone: '555-0102',
  custom: { city: 'Seattle', monthlyQuantity: 120 },
});
await api.post('/api/v1/crm/leads', {
  title: 'Office coffee program',
  contactName: 'Dana at Northwind',
  expectedRevenue: 3200,
  probability: 10,
  phone: '555-0103',
});

const order = await api.post('/api/v1/sales/orders', {
  partnerId: cafe.id,
  lines: [
    { productId: espresso.id, quantity: 20 },
    { productId: grinder.id, quantity: 1 },
    { productId: training.id, quantity: 2 },
  ],
});
await api.post(`/api/v1/sales/orders/${order.id}/confirm`);
const invoice = await api.post(`/api/v1/sales/orders/${order.id}/invoice`);
await api.post(`/api/v1/accounting/invoices/${invoice.id}/post`);
await api.post('/api/v1/sales/orders', {
  partnerId: hotel.id,
  lines: [{ productId: decaf.id, quantity: 12 }],
});

const po = await api.post('/api/v1/purchase/orders', {
  partnerId: bean.id,
  lines: [{ productId: espresso.id, quantity: 60 }],
});
await api.post(`/api/v1/purchase/orders/${po.id}/confirm`);

await app.close();
await database.close();
console.log('\nDemo company "Cyan Coffee Roasters" created.');
console.log(`  Email:    ${email}`);
console.log(`  Password: ${password}`);
console.log('  (shown once - change it after signing in)\n');
