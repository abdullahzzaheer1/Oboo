import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, login, PASSWORD, signup } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: Awaited<ReturnType<typeof signup>>;

beforeAll(async () => {
  ctx = await createTestApp();
  owner = await signup(ctx.app, { modules: ['sales', 'accounting'] });
  await owner.api.post('/api/v1/users', {
    name: 'Vera Viewer',
    email: 'viewer@test.local',
    role: 'viewer',
    password: PASSWORD,
  });
  await owner.api.post('/api/v1/users', {
    name: 'Uma User',
    email: 'user@test.local',
    role: 'user',
    password: PASSWORD,
  });
});
afterAll(() => ctx.close());

describe('role-based access control (enforced server-side)', () => {
  it('viewer can read but not write', async () => {
    const viewer = await login(ctx.app, 'viewer@test.local');
    expect((await viewer.request('GET', '/api/v1/contacts')).status).toBe(200);
    expect((await viewer.request('POST', '/api/v1/contacts', { name: 'Nope' })).status).toBe(403);
    expect((await viewer.request('POST', '/api/v1/modules/crm/install')).status).toBe(403);
  });

  it('user can sell but cannot post accounting entries or manage users', async () => {
    const user = await login(ctx.app, 'user@test.local');
    const customer = await user.post('/api/v1/contacts', { name: 'Customer' });
    const order = await user.post('/api/v1/sales/orders', {
      partnerId: customer.id,
      lines: [{ description: 'Svc', quantity: 1, unitPrice: 50 }],
    });
    await user.post(`/api/v1/sales/orders/${order.id}/confirm`);
    const invoice = await user.post(`/api/v1/sales/orders/${order.id}/invoice`); // drafting is allowed
    expect((await user.request('POST', `/api/v1/accounting/invoices/${invoice.id}/post`)).status).toBe(403);
    expect(
      (
        await user.request('POST', '/api/v1/users', {
          name: 'X',
          email: 'x@test.local',
          role: 'admin',
          password: PASSWORD,
        })
      ).status,
    ).toBe(403);
    expect((await owner.api.request('POST', `/api/v1/accounting/invoices/${invoice.id}/post`)).status).toBe(
      200,
    );
  });

  it("owner can change roles but not their own or the owner's", async () => {
    const users = (await owner.api.get('/api/v1/users')).items as { id: string; email: string }[];
    const viewer = users.find((u) => u.email === 'viewer@test.local')!;
    await owner.api.put(`/api/v1/users/${viewer.id}/role`, { role: 'manager' });
    const asManager = await login(ctx.app, 'viewer@test.local');
    expect((await asManager.request('POST', '/api/v1/contacts', { name: 'Now allowed' })).status).toBe(201);
    expect(
      (await owner.api.request('PUT', `/api/v1/users/${owner.me.user.id}/role`, { role: 'viewer' })).status,
    ).toBe(400);
  });

  it('a user in two companies only sees the active one, and can switch', async () => {
    const other = await signup(ctx.app, { company: 'Second Co' });
    await other.api.post('/api/v1/users', {
      name: 'Uma User',
      email: 'user@test.local',
      role: 'viewer',
      password: 'ignored-existing-user',
    });
    const user = await login(ctx.app, 'user@test.local');
    const me = await user.get('/api/v1/auth/me');
    expect(me.companies).toHaveLength(2);
    const second = me.companies.find((c: { name: string }) => c.name === 'Second Co');
    const switched = await user.post('/api/v1/auth/switch-company', { tenantId: second.id });
    expect(switched.tenant.name).toBe('Second Co');
    expect(switched.role.key).toBe('viewer');
    expect((await user.request('POST', '/api/v1/contacts', { name: 'x' })).status).toBe(403);
  });
});
