import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, signup } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

describe('module system and setup wizard', () => {
  it('setup keeps the exact order the user arranged', async () => {
    const { api } = await signup(ctx.app);
    const me = await api.post('/api/v1/setup', {
      industry: 'custom',
      modules: ['crm', 'contacts', 'sales', 'products'],
    });
    expect(me.modules).toEqual(['crm', 'contacts', 'sales', 'products']);
  });

  it('setup installs chosen apps plus dependencies (appended after the chosen ones)', async () => {
    const { api } = await signup(ctx.app);
    const me = await api.post('/api/v1/setup', {
      industry: 'services',
      modules: ['sales', 'crm'],
      company: { name: 'Renamed Co', settings: { currency: 'eur', country: 'DE' } },
    });
    expect(me.tenant.setupCompleted).toBe(true);
    expect(me.tenant.name).toBe('Renamed Co');
    expect(me.tenant.settings.currency).toBe('EUR');
    expect(me.modules).toEqual(['sales', 'crm', 'contacts', 'products']);
  });

  it('blocks routes of apps that are not installed', async () => {
    const { api } = await signup(ctx.app);
    const res = await api.request('GET', '/api/v1/crm/leads');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('module_not_installed');
  });

  it('runs install hooks (seed data) once, idempotently', async () => {
    const { api } = await signup(ctx.app);
    await api.post('/api/v1/modules/crm/install');
    await api.post('/api/v1/modules/crm/install');
    const stages = await api.get('/api/v1/crm/stages');
    expect(stages.items.map((s: { name: string }) => s.name)).toEqual([
      'New',
      'Qualified',
      'Proposal',
      'Won',
    ]);
  });

  it('refuses to remove an app others depend on, and never removes core apps', async () => {
    const { api } = await signup(ctx.app, { modules: ['sales'] });
    const blocked = await api.request('POST', '/api/v1/modules/products/uninstall');
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.details.dependents).toEqual(['sales']);
    expect((await api.request('POST', '/api/v1/modules/contacts/uninstall')).status).toBe(400);
  });

  it('keeps data when an app is removed and re-installed', async () => {
    const { api } = await signup(ctx.app, { modules: ['sales'] });
    const customer = await api.post('/api/v1/contacts', { name: 'Keeper' });
    await api.post('/api/v1/sales/orders', {
      partnerId: customer.id,
      lines: [{ description: 'Svc', quantity: 1, unitPrice: 10 }],
    });
    await api.post('/api/v1/modules/sales/uninstall');
    expect((await api.request('GET', '/api/v1/sales/orders')).status).toBe(403);
    await api.post('/api/v1/modules/sales/install');
    expect((await api.get('/api/v1/sales/orders')).items).toHaveLength(1);
  });

  it('installs Manufacturing and Point of Sale with the apps they need', async () => {
    const { api } = await signup(ctx.app, { modules: ['manufacturing', 'pos'] });
    const catalog = await api.get('/api/v1/modules');
    const app = (key: string) => catalog.items.find((m: { key: string }) => m.key === key);
    expect(app('manufacturing')).toMatchObject({ installed: true, status: 'available' });
    expect(app('pos')).toMatchObject({ installed: true, status: 'available' });
    expect(app('inventory')).toMatchObject({ installed: true });
    expect(app('sales')).toMatchObject({ installed: true });
  });

  it('saves personal launcher order and company default order', async () => {
    const { api } = await signup(ctx.app, { modules: ['crm', 'sales'] });
    await api.put('/api/v1/me/preferences', { appOrder: ['sales', 'crm', 'contacts', 'products'] });
    await api.put('/api/v1/modules/order', { modules: ['crm', 'contacts', 'sales', 'products'] });
    const me = await api.get('/api/v1/auth/me');
    expect(me.preferences.appOrder).toEqual(['sales', 'crm', 'contacts', 'products']);
    expect(me.modules).toEqual(['crm', 'contacts', 'sales', 'products']);
  });
});
