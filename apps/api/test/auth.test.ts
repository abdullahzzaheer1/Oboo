import { BRAND } from '@oboo/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InjectClient } from '../src/lib/inject-client';
import { createTestApp, PASSWORD, signup } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

describe('authentication', () => {
  it('signs up a company with an owner, system roles and the core app', async () => {
    const { me } = await signup(ctx.app, { company: 'Acme Ltd' });
    expect(me.tenant.name).toBe('Acme Ltd');
    expect(me.tenant.setupCompleted).toBe(false);
    expect(me.role.key).toBe('owner');
    expect(me.permissions).toEqual(['*']);
    expect(me.modules).toEqual(['contacts']);
  });

  it('rejects duplicate emails (case-insensitive) and weak passwords', async () => {
    const { email } = await signup(ctx.app);
    const api = new InjectClient(ctx.app);
    const dup = await api.request('POST', '/api/v1/auth/signup', {
      companyName: 'Other',
      name: 'X',
      email: email.toUpperCase(),
      password: PASSWORD,
    });
    expect(dup.status).toBe(409);
    const weak = await api.request('POST', '/api/v1/auth/signup', {
      companyName: 'Other',
      name: 'X',
      email: 'new@test.local',
      password: 'short',
    });
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe('validation_error');
  });

  it('logs in, rejects wrong passwords, and logs out', async () => {
    const { email } = await signup(ctx.app);
    const api = new InjectClient(ctx.app);
    expect(
      (await api.request('POST', '/api/v1/auth/login', { email, password: 'wrong-password!' })).status,
    ).toBe(401);
    expect(
      (await api.request('POST', '/api/v1/auth/login', { email: 'nobody@test.local', password: PASSWORD }))
        .status,
    ).toBe(401);
    const ok = await api.request('POST', '/api/v1/auth/login', { email, password: PASSWORD });
    expect(ok.status).toBe(200);
    expect((await api.request('GET', '/api/v1/auth/me')).status).toBe(200);
    await api.post('/api/v1/auth/logout');
    expect((await api.request('GET', '/api/v1/auth/me')).status).toBe(401);
  });

  it('requires the CSRF header for cookie-authenticated mutations', async () => {
    const signupRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/signup',
      headers: { [BRAND.csrfHeader]: '1' },
      payload: { companyName: 'Csrf Co', name: 'A', email: 'csrf@test.local', password: PASSWORD },
    });
    const cookie = String(signupRes.headers['set-cookie']).split(';')[0];
    const blocked = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/contacts',
      headers: { cookie },
      payload: { name: 'X' },
    });
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json().error.code).toBe('csrf_failed');
    const allowed = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/contacts',
      headers: { cookie, [BRAND.csrfHeader]: '1' },
      payload: { name: 'X' },
    });
    expect(allowed.statusCode).toBe(201);
  });

  it('accepts the session token as a Bearer token (API clients, no CSRF header needed)', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/signup',
      headers: { [BRAND.csrfHeader]: '1' },
      payload: { companyName: 'Bearer Co', name: 'B', email: 'bearer@test.local', password: PASSWORD },
    });
    const token = String(res.headers['set-cookie']).split(';')[0].split('=')[1];
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/contacts',
      headers: { authorization: `Bearer ${token}` },
      payload: { name: 'Via API' },
    });
    expect(created.statusCode).toBe(201);
    const bad = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: 'Bearer not-a-token' },
    });
    expect(bad.statusCode).toBe(401);
  });

  it('never returns the password hash', async () => {
    const { api } = await signup(ctx.app);
    const users = await api.get('/api/v1/users');
    expect(JSON.stringify(users)).not.toContain('scrypt$');
  });
});
