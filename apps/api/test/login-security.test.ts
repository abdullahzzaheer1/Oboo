import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { stepAt, totpAt, toBase32 } from '../src/core/auth/totp';
import { queryRows } from '../src/db/client';
import { InjectClient } from '../src/lib/inject-client';
import { addMember, createTestApp, login, PASSWORD, signup } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

const V1 = '/api/v1';
const run = (query: ReturnType<typeof sql>) => queryRows<any>(ctx.database.db, query);
const NEW_PASSWORD = 'a-brand-new-password';

/** The newest email in the Mailbox for an address, and the secret part of its link. */
async function lastEmail(to: string) {
  const { items } = await new InjectClient(ctx.app).ok<{
    items: { toAddress: string; subject: string; text: string }[];
  }>('GET', `${V1}/dev/mailbox`);
  const email = items.find((m) => m.toAddress === to);
  return email ? { ...email, token: email.text.match(/#([A-Za-z0-9_-]{20,})/)?.[1] ?? '' } : null;
}

/** Turns 2-step on for a signed-in person. Returns their key and backup codes. */
async function turnOn(api: InjectClient) {
  const { key } = await api.ok<{ key: string }>('POST', `${V1}/account/two-factor/start`);
  const secret = key.replace(/ /g, '');
  const { backupCodes } = await api.ok<{ backupCodes: string[] }>(
    'POST',
    `${V1}/account/two-factor/confirm`,
    {
      code: totpAt(secret, stepAt(Date.now())),
    },
  );
  return { secret, backupCodes };
}
/** A code for the next 30-second step, so it differs from one just used (phones may run ahead by one). */
const nextCode = (secret: string) => totpAt(secret, stepAt(Date.now()) + 1);

describe('codes from authenticator apps', () => {
  it('match the RFC 6238 examples', () => {
    const secret = toBase32(Buffer.from('12345678901234567890'));
    expect(totpAt(secret, Math.floor(59 / 30))).toBe('287082');
    expect(totpAt(secret, Math.floor(1111111109 / 30))).toBe('081804');
    expect(totpAt(secret, Math.floor(1234567890 / 30))).toBe('005924');
  });
});

describe('forgot password', () => {
  it('answers the same for a known and an unknown email, and only mails the known one', async () => {
    const { email } = await signup(ctx.app);
    const guest = new InjectClient(ctx.app);
    const known = await guest.request('POST', `${V1}/auth/forgot`, { email });
    const unknown = await guest.request('POST', `${V1}/auth/forgot`, { email: 'nobody-here@test.local' });
    expect(known).toEqual(unknown);
    expect(known.status).toBe(200);
    expect(await lastEmail('nobody-here@test.local')).toBeNull();
    const mail = await lastEmail(email);
    expect(mail?.subject).toBe('Choose a new Oboo password');
    expect(mail?.text).toContain('http://localhost:5173/reset#');
  });

  it('a reset link works once, signs out other devices and signs in here', async () => {
    const { api: old, email } = await signup(ctx.app);
    await new InjectClient(ctx.app).ok('POST', `${V1}/auth/forgot`, { email });
    const { token } = (await lastEmail(email))!;
    const guest = new InjectClient(ctx.app);
    expect(await guest.ok('POST', `${V1}/auth/reset/check`, { token })).toEqual({ email });
    const me = await guest.ok('POST', `${V1}/auth/reset`, { token, password: NEW_PASSWORD });
    expect(me.user.email).toBe(email);
    expect((await guest.request('GET', `${V1}/auth/me`)).status).toBe(200);
    expect((await old.request('GET', `${V1}/auth/me`)).status).toBe(401);
    const again = await new InjectClient(ctx.app).request('POST', `${V1}/auth/reset`, {
      token,
      password: PASSWORD,
    });
    expect(again.status).toBe(410);
    expect(
      (await new InjectClient(ctx.app).request('POST', `${V1}/auth/login`, { email, password: PASSWORD }))
        .status,
    ).toBe(401);
    await login(ctx.app, email, NEW_PASSWORD);
  });

  it('a reset link does not work after 30 minutes, nor after a newer one was asked for', async () => {
    const { email } = await signup(ctx.app);
    const guest = new InjectClient(ctx.app);
    await guest.ok('POST', `${V1}/auth/forgot`, { email });
    const first = (await lastEmail(email))!.token;
    await guest.ok('POST', `${V1}/auth/forgot`, { email });
    const second = (await lastEmail(email))!.token;
    expect(second).not.toBe(first);
    expect((await guest.request('POST', `${V1}/auth/reset/check`, { token: first })).status).toBe(410);
    await run(sql`update password_resets set expires_at = now() - interval '1 minute'
      where user_id = (select id from users where email = ${email})`);
    const late = await guest.request('POST', `${V1}/auth/reset`, { token: second, password: NEW_PASSWORD });
    expect(late.status).toBe(410);
  });

  it('sends at most three emails an hour to one address', async () => {
    const { email } = await signup(ctx.app);
    const guest = new InjectClient(ctx.app);
    for (let i = 0; i < 5; i++) await guest.ok('POST', `${V1}/auth/forgot`, { email });
    const [row] = await run(sql`select count(*)::int as n from outbox_emails where to_address = ${email}`);
    expect(row.n).toBe(3);
  });
});

describe('invitations', () => {
  it('an invite waits in the list; accepting makes an active member with the role', async () => {
    const owner = await signup(ctx.app, { company: 'Rang Textiles' });
    const created = await owner.api.ok('POST', `${V1}/invitations`, {
      name: 'Bilal',
      email: 'Bilal@Invite.test',
      role: 'manager',
    });
    expect(created.emailSent).toBe(true);
    const mail = (await lastEmail('bilal@invite.test'))!;
    expect(mail.subject).toBe(`${owner.me.user.name} invited you to Rang Textiles on Oboo`);
    expect(mail.token).toBe(created.link.split('#')[1]);

    let list = await owner.api.get(`${V1}/users`);
    expect(list.invites).toMatchObject([
      { name: 'Bilal', email: 'bilal@invite.test', role: 'manager', expired: false },
    ]);
    expect(list.items).toHaveLength(1);

    const guest = new InjectClient(ctx.app);
    const check = await guest.ok('POST', `${V1}/auth/invite/check`, { token: mail.token });
    expect(check).toMatchObject({
      company: 'Rang Textiles',
      name: 'Bilal',
      role: 'Manager',
      hasAccount: false,
    });
    const me = await guest.ok('POST', `${V1}/auth/invite/accept`, {
      token: mail.token,
      name: 'Bilal K',
      password: PASSWORD,
    });
    expect(me.tenant.name).toBe('Rang Textiles');
    expect(me.role.key).toBe('manager');

    list = await owner.api.get(`${V1}/users`);
    expect(list.invites).toHaveLength(0);
    expect(list.items.map((u: { name: string; status: string }) => `${u.name}:${u.status}`)).toContain(
      'Bilal K:active',
    );
    const again = await new InjectClient(ctx.app).request('POST', `${V1}/auth/invite/accept`, {
      token: mail.token,
      name: 'Someone',
      password: PASSWORD,
    });
    expect(again.status).toBe(410);
  });

  it('someone who already uses Oboo signs in to join, and only with the invited email', async () => {
    const owner = await signup(ctx.app);
    const existing = await signup(ctx.app);
    const stranger = await signup(ctx.app);
    const { link } = await owner.api.ok('POST', `${V1}/invitations`, {
      name: 'Has one',
      email: existing.email,
      role: 'user',
    });
    const token = link.split('#')[1];
    const accept = await new InjectClient(ctx.app).request('POST', `${V1}/auth/invite/accept`, {
      token,
      name: 'Has one',
      password: PASSWORD,
    });
    expect(accept.status).toBe(409);
    expect(accept.body.error.code).toBe('has_account');
    expect((await stranger.api.request('POST', `${V1}/auth/invite/join`, { token })).status).toBe(403);
    const me = await existing.api.ok('POST', `${V1}/auth/invite/join`, { token });
    expect(me.tenant.id).toBe(owner.me.tenant.id);
    expect(me.companies).toHaveLength(2);
  });

  it('a link stops working after 7 days, after Cancel, and after Copy link makes a new one', async () => {
    const owner = await signup(ctx.app);
    const guest = new InjectClient(ctx.app);
    const a = await owner.api.ok('POST', `${V1}/invitations`, {
      name: 'A',
      email: 'a@invite.test',
      role: 'user',
    });
    const fresh = await owner.api.ok('POST', `${V1}/invitations/${a.id}/link`);
    expect(
      (await guest.request('POST', `${V1}/auth/invite/check`, { token: a.link.split('#')[1] })).status,
    ).toBe(410);
    expect(
      (await guest.request('POST', `${V1}/auth/invite/check`, { token: fresh.link.split('#')[1] })).status,
    ).toBe(200);
    await owner.api.ok('DELETE', `${V1}/invitations/${a.id}`);
    expect(
      (await guest.request('POST', `${V1}/auth/invite/check`, { token: fresh.link.split('#')[1] })).status,
    ).toBe(410);

    const b = await owner.api.ok('POST', `${V1}/invitations`, {
      name: 'B',
      email: 'b@invite.test',
      role: 'user',
    });
    await run(sql`update invitations set expires_at = now() - interval '1 minute' where id = ${b.id}`);
    expect(
      (await guest.request('POST', `${V1}/auth/invite/check`, { token: b.link.split('#')[1] })).status,
    ).toBe(410);
    expect((await owner.api.get(`${V1}/users`)).invites).toMatchObject([{ id: b.id, expired: true }]);
    // An invitation that ran out makes way for a new one; an open one does not.
    const b2 = await owner.api.ok('POST', `${V1}/invitations`, {
      name: 'B',
      email: 'b@invite.test',
      role: 'user',
    });
    expect(
      (
        await owner.api.request('POST', `${V1}/invitations`, {
          name: 'B',
          email: 'b@invite.test',
          role: 'user',
        })
      ).status,
    ).toBe(409);
    await owner.api.ok('POST', `${V1}/invitations/${b2.id}/resend`);
    expect((await lastEmail('b@invite.test'))!.token).not.toBe(b2.link.split('#')[1]);
  });

  it('another company cannot see or touch an invitation, and a viewer cannot invite', async () => {
    const owner = await signup(ctx.app);
    const other = await signup(ctx.app);
    const inv = await owner.api.ok('POST', `${V1}/invitations`, {
      name: 'C',
      email: 'c@invite.test',
      role: 'user',
    });
    expect((await other.api.get(`${V1}/users`)).invites).toHaveLength(0);
    for (const [method, url] of [
      ['POST', `${V1}/invitations/${inv.id}/link`],
      ['POST', `${V1}/invitations/${inv.id}/resend`],
      ['DELETE', `${V1}/invitations/${inv.id}`],
    ] as const) {
      expect((await other.api.request(method, url)).status).toBe(404);
    }
    const viewer = await addMember(ctx.app, owner.api, { name: 'V', email: 'v@invite.test', role: 'viewer' });
    expect(
      (
        await viewer.request('POST', `${V1}/invitations`, {
          name: 'D',
          email: 'd@invite.test',
          role: 'admin',
        })
      ).status,
    ).toBe(403);
    expect((await viewer.request('POST', `${V1}/invitations/${inv.id}/link`)).status).toBe(403);
    expect(
      (
        await owner.api.request('POST', `${V1}/invitations`, {
          name: 'V',
          email: 'v@invite.test',
          role: 'user',
        })
      ).status,
    ).toBe(409);
  });
});

describe('2-step sign-in', () => {
  it('with it on, the password alone gives no session; the right code does, once', async () => {
    const { api, email } = await signup(ctx.app);
    const { secret } = await turnOn(api);
    const guest = new InjectClient(ctx.app);
    const first = await guest.ok('POST', `${V1}/auth/login`, { email, password: PASSWORD });
    expect(first.user).toBeUndefined();
    expect(first.twoFactor.ticket).toEqual(expect.any(String));
    expect((await guest.request('GET', `${V1}/auth/me`)).status).toBe(401);

    const wrong = await guest.request('POST', `${V1}/auth/login/code`, {
      ticket: first.twoFactor.ticket,
      code: '000000',
    });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe('wrong_code');
    const code = nextCode(secret);
    const me = await guest.ok('POST', `${V1}/auth/login/code`, { ticket: first.twoFactor.ticket, code });
    expect(me.user.twoFactor).toBe(true);
    expect((await guest.request('GET', `${V1}/auth/me`)).status).toBe(200);

    // The ticket is used up, and the same code does not work twice.
    expect(
      (await guest.request('POST', `${V1}/auth/login/code`, { ticket: first.twoFactor.ticket, code })).status,
    ).toBe(401);
    const second = await new InjectClient(ctx.app).ok('POST', `${V1}/auth/login`, {
      email,
      password: PASSWORD,
    });
    const reused = await new InjectClient(ctx.app).request('POST', `${V1}/auth/login/code`, {
      ticket: second.twoFactor.ticket,
      code,
    });
    expect(reused.status).toBe(400);
  });

  it('five wrong codes in a row make the person wait', async () => {
    const { api, email } = await signup(ctx.app);
    const { secret } = await turnOn(api);
    const guest = new InjectClient(ctx.app);
    const { twoFactor } = await guest.ok('POST', `${V1}/auth/login`, { email, password: PASSWORD });
    for (let i = 0; i < 4; i++) {
      expect(
        (await guest.request('POST', `${V1}/auth/login/code`, { ticket: twoFactor.ticket, code: '111111' }))
          .status,
      ).toBe(400);
    }
    const fifth = await guest.request('POST', `${V1}/auth/login/code`, {
      ticket: twoFactor.ticket,
      code: '111111',
    });
    expect(fifth.status).toBe(429);
    const right = await guest.request('POST', `${V1}/auth/login/code`, {
      ticket: twoFactor.ticket,
      code: nextCode(secret),
    });
    expect(right.status).toBe(429);
    expect(right.body.error.message).toMatch(/Try again in 15 minutes/);
  });

  it('a backup code works once, in any letters and with or without the dash', async () => {
    const { api, email } = await signup(ctx.app);
    const { backupCodes } = await turnOn(api);
    expect(backupCodes).toHaveLength(10);
    expect(new Set(backupCodes).size).toBe(10);
    const code = backupCodes[3].toUpperCase().replace('-', ' ');
    const signIn = async () => {
      const guest = new InjectClient(ctx.app);
      const { twoFactor } = await guest.ok('POST', `${V1}/auth/login`, { email, password: PASSWORD });
      return guest.request('POST', `${V1}/auth/login/code`, { ticket: twoFactor.ticket, code });
    };
    expect((await signIn()).status).toBe(200);
    expect((await signIn()).status).toBe(400);
    expect((await api.get(`${V1}/account`)).twoFactor.backupCodesLeft).toBe(9);
  });

  it('turning it off needs the password and a code; a reset still asks for the code', async () => {
    const { api, email } = await signup(ctx.app);
    const { secret, backupCodes } = await turnOn(api);
    expect((await api.get(`${V1}/account`)).twoFactor).toMatchObject({ on: true, backupCodesLeft: 10 });
    expect(
      (
        await api.request('POST', `${V1}/account/two-factor/off`, {
          password: 'not-my-password',
          code: nextCode(secret),
        })
      ).status,
    ).toBe(400);
    expect(
      (await api.request('POST', `${V1}/account/two-factor/off`, { password: PASSWORD, code: '123456' }))
        .status,
    ).toBe(400);

    await new InjectClient(ctx.app).ok('POST', `${V1}/auth/forgot`, { email });
    const guest = new InjectClient(ctx.app);
    const reset = await guest.ok('POST', `${V1}/auth/reset`, {
      token: (await lastEmail(email))!.token,
      password: NEW_PASSWORD,
    });
    expect(reset.twoFactor.ticket).toEqual(expect.any(String));
    expect((await guest.request('GET', `${V1}/auth/me`)).status).toBe(401);
    await guest.ok('POST', `${V1}/auth/login/code`, {
      ticket: reset.twoFactor.ticket,
      code: nextCode(secret),
    });

    const off = await guest.ok('POST', `${V1}/account/two-factor/off`, {
      password: NEW_PASSWORD,
      code: backupCodes[0],
    });
    expect(off).toEqual({ ok: true });
    const plain = await new InjectClient(ctx.app).ok('POST', `${V1}/auth/login`, {
      email,
      password: NEW_PASSWORD,
    });
    expect(plain.user.twoFactor).toBe(false);
  });

  it('a new password from My account signs out the other devices only', async () => {
    const { api, email } = await signup(ctx.app);
    const other = await login(ctx.app, email);
    expect(
      (await api.request('POST', `${V1}/account/password`, { current: 'wrong-one', password: NEW_PASSWORD }))
        .status,
    ).toBe(400);
    await api.ok('POST', `${V1}/account/password`, { current: PASSWORD, password: NEW_PASSWORD });
    expect((await api.request('GET', `${V1}/auth/me`)).status).toBe(200);
    expect((await other.request('GET', `${V1}/auth/me`)).status).toBe(401);
    const third = await login(ctx.app, email, NEW_PASSWORD);
    expect((await api.ok('GET', `${V1}/account`)).sessions).toHaveLength(2);
    expect(await api.ok('POST', `${V1}/account/sign-out-others`)).toEqual({ signedOut: 1 });
    expect((await third.request('GET', `${V1}/auth/me`)).status).toBe(401);
  });

  it('when the owner asks everyone for it, people without it must set it up first', async () => {
    const owner = await signup(ctx.app, { company: 'Strict Co' });
    const member = await addMember(ctx.app, owner.api, { name: 'M', email: 'm@strict.test', role: 'admin' });
    expect((await member.request('PUT', `${V1}/company/two-factor`, { required: true })).status).toBe(403);
    const early = await owner.api.request('PUT', `${V1}/company/two-factor`, { required: true });
    expect(early.status).toBe(409);
    await turnOn(owner.api);
    await owner.api.ok('PUT', `${V1}/company/two-factor`, { required: true });
    expect((await owner.api.get(`${V1}/users`)).requireTwoFactor).toBe(true);

    const me = await member.get(`${V1}/auth/me`);
    expect(me.twoFactorSetupRequired).toBe(true);
    const blocked = await member.request('GET', `${V1}/contacts`);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('two_factor_required');
    const { secret } = await turnOn(member);
    expect((await member.get(`${V1}/auth/me`)).twoFactorSetupRequired).toBe(false);
    expect((await member.request('GET', `${V1}/contacts`)).status).toBe(200);
    const off = await member.request('POST', `${V1}/account/two-factor/off`, {
      password: PASSWORD,
      code: nextCode(secret),
    });
    expect(off.status).toBe(403);
    const users = (await owner.api.get(`${V1}/users`)).items as { name: string; twoFactor: boolean }[];
    expect(users.every((u) => u.twoFactor)).toBe(true);
  });

  it('every change shows in the Activity log', async () => {
    const owner = await signup(ctx.app);
    await turnOn(owner.api);
    const inv = await owner.api.ok('POST', `${V1}/invitations`, {
      name: 'E',
      email: 'e@log.test',
      role: 'user',
    });
    await owner.api.ok('DELETE', `${V1}/invitations/${inv.id}`);
    const { items } = await owner.api.get(`${V1}/audit-logs`);
    const said = items.map((i: { summary: string }) => i.summary);
    expect(said).toEqual(
      expect.arrayContaining([
        '2-step sign-in turned on',
        'E (e@log.test) invited as User',
        'Invite for e@log.test cancelled',
      ]),
    );
  });
});
