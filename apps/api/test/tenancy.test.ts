import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { queryRows } from '../src/db/client';
import { EventBus } from '../src/core/events';
import { withTenant } from '../src/core/tenancy';
import { createTestApp, signup } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let a: Awaited<ReturnType<typeof signup>>;
let b: Awaited<ReturnType<typeof signup>>;
let contactB: { id: string };

beforeAll(async () => {
  ctx = await createTestApp();
  a = await signup(ctx.app, { company: 'Tenant A', modules: ['sales'] });
  b = await signup(ctx.app, { company: 'Tenant B', modules: ['sales'] });
  await a.api.post('/api/v1/contacts', { name: 'Alice (A)' });
  contactB = await b.api.post('/api/v1/contacts', { name: 'Bob (B)' });
});
afterAll(() => ctx.close());

/** Run raw SQL exactly as the API does: as oboo_app with the tenant setting applied. */
const asTenant = <T>(tenantId: string, query: ReturnType<typeof sql>) =>
  withTenant(
    ctx.database.db,
    { appRole: 'oboo_app', tenantId, userId: a.me.user.id, modules: new Set(), bus: new EventBus() },
    (tx) => queryRows<T>(tx, query),
  );

describe('tenant isolation - API layer', () => {
  it('lists only the current tenant records', async () => {
    const list = await a.api.get('/api/v1/contacts');
    expect(list.items.map((c: { name: string }) => c.name)).toEqual(['Alice (A)']);
  });

  it("returns 404 for another tenant's record id (read and write)", async () => {
    expect((await a.api.request('GET', `/api/v1/contacts/${contactB.id}`)).status).toBe(404);
    expect((await a.api.request('PATCH', `/api/v1/contacts/${contactB.id}`, { name: 'hacked' })).status).toBe(
      404,
    );
    expect((await b.api.get(`/api/v1/contacts/${contactB.id}`)).name).toBe('Bob (B)');
  });

  it("cannot reference another tenant's records in documents", async () => {
    const res = await a.api.request('POST', '/api/v1/sales/orders', {
      partnerId: contactB.id,
      lines: [{ description: 'x', quantity: 1, unitPrice: 1 }],
    });
    expect(res.status).toBe(400);
  });
});

describe('tenant isolation - database layer (row-level security)', () => {
  it('hides other tenants rows even without a WHERE clause', async () => {
    const rows = await asTenant<{ name: string }>(a.me.tenant.id, sql`select name from partners`);
    expect(rows.map((r) => r.name)).toEqual(['Alice (A)']);
    const noTenant = await withTenant(
      ctx.database.db,
      {
        appRole: 'oboo_app',
        tenantId: '00000000-0000-0000-0000-000000000000',
        userId: a.me.user.id,
        modules: new Set(),
        bus: new EventBus(),
      },
      (tx) => queryRows(tx, sql`select * from partners`),
    );
    expect(noTenant).toEqual([]);
  });

  it('rejects writes into another tenant', async () => {
    await expect(
      asTenant(
        a.me.tenant.id,
        sql`insert into partners (tenant_id, name) values (${b.me.tenant.id}, 'sneaky')`,
      ),
    ).rejects.toThrow();
  });

  it('rejects cross-tenant foreign keys (composite tenant FKs)', async () => {
    await expect(
      asTenant(
        a.me.tenant.id,
        sql`insert into sale_orders (tenant_id, number, partner_id) values (${a.me.tenant.id}, 'X1', ${contactB.id})`,
      ),
    ).rejects.toThrow();
  });

  it('denies the app role access to sessions and password hashes', async () => {
    await expect(asTenant(a.me.tenant.id, sql`select * from sessions`)).rejects.toThrow();
    await expect(asTenant(a.me.tenant.id, sql`select password_hash from users`)).rejects.toThrow();
    const users = await asTenant<{ email: string }>(a.me.tenant.id, sql`select email from users`);
    expect(users).toHaveLength(1);
  });

  it('keeps the audit log append-only for the app role', async () => {
    await expect(asTenant(a.me.tenant.id, sql`delete from audit_logs`)).rejects.toThrow();
  });

  it('prevents a tenant from changing its own plan', async () => {
    await expect(asTenant(a.me.tenant.id, sql`update tenants set plan = 'enterprise'`)).rejects.toThrow();
  });

  it('has row-level security enabled on every table with a tenant_id column', async () => {
    const missing = await queryRows<{ relname: string }>(
      ctx.database.db,
      sql`select c.relname from pg_class c
          join pg_namespace n on n.oid = c.relnamespace
          join pg_attribute a on a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
          where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'sessions' and not c.relrowsecurity`,
    );
    expect(missing.map((m) => m.relname)).toEqual([]);
  });
});
