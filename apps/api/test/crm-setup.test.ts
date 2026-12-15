import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, login, PASSWORD, signup } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: Awaited<ReturnType<typeof signup>>['api'];

type Stage = { id: string; name: string; isWon: boolean; deals: number };
type Field = {
  key: string;
  label: string;
  kind: string;
  options: string[];
  onCard: boolean;
  required: boolean;
  active: boolean;
};
type Setup = {
  template: string;
  stages: Stage[];
  fields: Field[];
  tags: string[];
  sources: string[];
  lostReasons: string[];
};

const SETUP = '/api/v1/crm/setup';
const LEADS = '/api/v1/crm/leads';

/** What the setup page sends: the open stages, the fields on the form and the three lists. */
const body = (setup: Setup, change: Partial<Record<string, unknown>> = {}) => ({
  template: setup.template,
  stages: setup.stages.filter((s) => !s.isWon).map(({ id, name }) => ({ id, name })),
  fields: setup.fields
    .filter((f) => f.active)
    .map(({ key, label, kind, options, onCard, required }) => ({
      key,
      label,
      kind,
      options,
      onCard,
      required,
    })),
  tags: setup.tags,
  sources: setup.sources,
  lostReasons: setup.lostReasons,
  ...change,
});

/** A shop with its own fields: Size (list), Fabric (made by the company) and Budget. */
async function shop(api: typeof owner) {
  const setup: Setup = await api.get(SETUP);
  return api.put(
    SETUP,
    body(setup, {
      template: 'shop',
      fields: [
        { key: 'phone', label: 'Phone', kind: 'phone', required: true },
        { key: 'size', label: 'Size', kind: 'list', options: ['S', 'M', 'L'], onCard: true },
        { label: 'Fabric', kind: 'list', options: ['Cotton', 'Silk', 'Lawn'], onCard: true },
        { key: 'budget', label: 'Budget', kind: 'money' },
        { key: 'sampleSent', label: 'Sample sent', kind: 'yesno' },
        { key: 'tags', label: 'Tags', kind: 'tags' },
        { key: 'source', label: 'Source', kind: 'source' },
      ],
      tags: ['Wedding', 'Eid'],
      sources: ['Walk-in', 'Instagram'],
    }),
  ) as Promise<Setup>;
}

beforeAll(async () => {
  ctx = await createTestApp();
  ({ api: owner } = await signup(ctx.app, { modules: ['crm', 'sales'] }));
  for (const [name, role] of [
    ['Ada Admin', 'admin'],
    ['Uma User', 'user'],
    ['Vera Viewer', 'viewer'],
  ])
    await owner.post('/api/v1/users', { name, email: `${role}@crm.test`, role, password: PASSWORD });
});
afterAll(() => ctx.close());

describe('a ready CRM for each business', () => {
  it('a factory starts with factory stages and fields', async () => {
    const { api } = await signup(ctx.app);
    await api.post('/api/v1/setup', { industry: 'manufacturing', modules: ['crm'] });
    const setup: Setup = await api.get(SETUP);
    expect(setup.template).toBe('factory');
    expect(setup.stages.map((s) => s.name)).toEqual([
      'Enquiry',
      'Requirements',
      'Sample sent',
      'Quotation sent',
      'Negotiation',
      'Won',
    ]);
    expect(setup.fields.find((f) => f.key === 'quantity')).toMatchObject({
      label: 'Quantity',
      kind: 'number',
      onCard: true,
      required: true,
    });
    expect(setup.sources).toContain('Trade fair');
  });

  it('a business type without its own setup gets the general one', async () => {
    const setup: Setup = await owner.get(SETUP);
    expect(setup.template).toBe('general');
    expect(setup.stages.map((s) => s.name)).toEqual(['New', 'Qualified', 'Proposal', 'Won']);
  });
});

describe('who may change the setup', () => {
  it('only the owner and admins change it; everyone with CRM reads it', async () => {
    const setup: Setup = await owner.get(SETUP);
    const admin = await login(ctx.app, 'admin@crm.test');
    const user = await login(ctx.app, 'user@crm.test');
    const viewer = await login(ctx.app, 'viewer@crm.test');
    expect((await admin.request('PUT', SETUP, body(setup))).status).toBe(200);
    for (const who of [user, viewer]) {
      expect((await who.request('GET', SETUP)).status).toBe(200);
      expect((await who.request('PUT', SETUP, body(setup))).status).toBe(403);
      expect((await who.request('POST', '/api/v1/crm/stages', { name: 'Mine' })).status).toBe(403);
      const first = setup.stages[0].id;
      expect((await who.request('PATCH', `/api/v1/crm/stages/${first}`, { name: 'X' })).status).toBe(403);
      expect((await who.request('POST', `/api/v1/crm/stages/${first}/remove`, {})).status).toBe(403);
    }
  });
});

describe('fields on a deal', () => {
  it('saves fields, and refuses wrong ones', async () => {
    const saved = await shop(owner);
    const fabric = saved.fields.find((f) => f.label === 'Fabric')!;
    expect(fabric).toMatchObject({ kind: 'list', options: ['Cotton', 'Silk', 'Lawn'], active: true });
    expect(fabric.key).toMatch(/^c_/);
    const bad = async (change: Record<string, unknown>) =>
      (await owner.request('PUT', SETUP, body(saved, change))).status;
    const fields = body(saved).fields;
    expect(await bad({ fields: [...fields, { label: 'size', kind: 'text' }] })).toBe(400);
    expect(await bad({ fields: [...fields, { label: 'Deal', kind: 'text' }] })).toBe(400);
    expect(await bad({ fields: [...fields, { label: 'Lining', kind: 'list', options: ['Yes'] }] })).toBe(400);
    expect(await bad({ fields: [...fields, { label: 'Odd', kind: 'colourful' }] })).toBe(400);
    expect(await bad({ fields: [...fields, { key: 'nope', label: 'Nope', kind: 'text' }] })).toBe(400);
    // The kind of a field stays, so what was typed in it keeps its meaning.
    expect(
      await bad({ fields: fields.map((f) => (f.key === fabric.key ? { ...f, kind: 'text' } : f)) }),
    ).toBe(400);
    const five = fields.map((f) => ({ ...f, onCard: true }));
    expect(await bad({ fields: five })).toBe(400);
    expect(await bad({ tags: ['Eid', 'eid'] })).toBe(400);
  });

  it('checks the values of a deal against the setup', async () => {
    const setup: Setup = await owner.get(SETUP);
    const fabric = setup.fields.find((f) => f.label === 'Fabric')!.key;
    const post = (deal: Record<string, unknown>) =>
      owner.request('POST', LEADS, { title: 'Wedding outfits', phone: '0300 1234567', ...deal });
    const status = async (deal: Record<string, unknown>) => (await post(deal)).status;
    expect(await status({ phone: '' })).toBe(400);
    expect(await status({ custom: { size: 'XXXL' } })).toBe(400);
    expect(await status({ custom: { budget: 'a lot' } })).toBe(400);
    expect(await status({ custom: { budget: -5 } })).toBe(400);
    expect(await status({ custom: { sampleSent: 'maybe' } })).toBe(400);
    expect(await status({ custom: { nothing: 'here' } })).toBe(400);
    expect(await status({ custom: { phone: '123' } })).toBe(400);
    expect(await status({ tags: ['Winter'] })).toBe(400);
    expect(await status({ source: 'Billboard' })).toBe(400);
    const res = await post({
      custom: { size: 'M', [fabric]: 'Silk', budget: '90000.456', sampleSent: true },
      tags: ['Wedding', 'Wedding'],
      source: 'Instagram',
      closingDate: '2026-12-31',
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      custom: { size: 'M', [fabric]: 'Silk', budget: 90000.46, sampleSent: true },
      tags: ['Wedding'],
      source: 'Instagram',
      closingDate: '2026-12-31',
    });
  });

  it('a field taken off the form keeps its values, and they come back', async () => {
    const setup: Setup = await owner.get(SETUP);
    const fabric = setup.fields.find((f) => f.label === 'Fabric')!;
    const [deal] = (await owner.get(LEADS)).items.filter(
      (d: { title: string }) => d.title === 'Wedding outfits',
    );
    const without = await owner.put(
      SETUP,
      body(setup, { fields: body(setup).fields.filter((f) => f.key !== fabric.key) }),
    );
    expect(without.fields.find((f: Field) => f.key === fabric.key)).toMatchObject({ active: false });
    expect((await owner.get(`${LEADS}/${deal.id}`)).custom[fabric.key]).toBe('Silk');
    // Saving the deal without it keeps it. Writing a new value is refused while it is off the form.
    const saved = await owner.patch(`${LEADS}/${deal.id}`, { custom: { size: 'L' } });
    expect(saved.custom).toMatchObject({ size: 'L', [fabric.key]: 'Silk' });
    expect(
      (await owner.request('PATCH', `${LEADS}/${deal.id}`, { custom: { [fabric.key]: 'Lawn' } })).status,
    ).toBe(400);
    const back = await owner.put(SETUP, body(without, { fields: [...body(without).fields, fabric] }));
    expect(back.fields.find((f: Field) => f.key === fabric.key)).toMatchObject({ active: true });
    expect(
      (await owner.patch(`${LEADS}/${deal.id}`, { custom: { [fabric.key]: 'Lawn' } })).custom[fabric.key],
    ).toBe('Lawn');
  });

  it('a field made a must later does not block older deals, unless they empty it', async () => {
    const [deal] = (await owner.get(LEADS)).items.filter(
      (d: { title: string }) => d.title === 'Wedding outfits',
    );
    const setup: Setup = await owner.get(SETUP);
    const city = { key: 'city', label: 'City', kind: 'text', options: [], onCard: false, required: true };
    await owner.put(SETUP, body(setup, { fields: [...body(setup).fields, city] }));
    expect(
      (await owner.request('PATCH', `${LEADS}/${deal.id}`, { title: 'Wedding outfits for 4' })).status,
    ).toBe(200);
    expect((await owner.request('PATCH', `${LEADS}/${deal.id}`, { custom: { city: '' } })).status).toBe(400);
    expect((await owner.request('POST', LEADS, { title: 'No city', phone: '1' })).status).toBe(400);
  });

  it('a tag or source taken off its list stays on the deals that have it', async () => {
    const setup: Setup = await owner.get(SETUP);
    await owner.put(SETUP, body(setup, { tags: ['Eid'], sources: ['Walk-in'] }));
    const [deal] = (await owner.get(LEADS)).items.filter(
      (d: { title: string }) => d.title === 'Wedding outfits for 4',
    );
    const saved = await owner.patch(`${LEADS}/${deal.id}`, { tags: ['Wedding', 'Eid'], source: 'Instagram' });
    expect(saved).toMatchObject({ tags: ['Wedding', 'Eid'], source: 'Instagram' });
  });
});

describe('stages', () => {
  it('renames, orders, adds and removes stages; Won stays last', async () => {
    const { api } = await signup(ctx.app, { modules: ['crm'] });
    const setup: Setup = await api.get(SETUP);
    const [a, b, c] = setup.stages;
    await api.patch(`/api/v1/crm/stages/${a.id}`, { name: 'Enquiry' });
    await api.post('/api/v1/crm/stages/order', { ids: [c.id, a.id, b.id] });
    await api.post('/api/v1/crm/stages', { name: 'Paperwork' });
    const names = async () => ((await api.get(SETUP)) as Setup).stages.map((s) => s.name);
    expect(await names()).toEqual(['Proposal', 'Enquiry', 'Qualified', 'Paperwork', 'Won']);
    expect((await api.request('POST', '/api/v1/crm/stages', { name: 'enquiry' })).status).toBe(400);
    expect((await api.request('POST', '/api/v1/crm/stages/order', { ids: [a.id, b.id] })).status).toBe(400);
    const won = setup.stages.find((s) => s.isWon)!;
    expect((await api.request('POST', `/api/v1/crm/stages/${won.id}/remove`, {})).status).toBe(400);

    // A stage with deals only goes once it is said where they go. Lost deals go along.
    const one = await api.post(LEADS, { title: 'One', stageId: b.id });
    const two = await api.post(LEADS, { title: 'Two', stageId: b.id });
    await api.post(`${LEADS}/${two.id}/lost`, { reason: 'Price' });
    await api.post(LEADS, { title: 'Three', stageId: c.id });
    const remove = await api.request('POST', `/api/v1/crm/stages/${b.id}/remove`, {});
    expect(remove.status).toBe(400);
    expect(remove.body.error.message).toBe('Say where the 2 deals of Qualified should go');
    await api.post(`/api/v1/crm/stages/${b.id}/remove`, { moveTo: c.id });
    expect(await names()).toEqual(['Proposal', 'Enquiry', 'Paperwork', 'Won']);
    expect((await api.get(`${LEADS}/${one.id}`)).stageId).toBe(c.id);
    expect((await api.get(`${LEADS}/${two.id}`)).stageId).toBe(c.id);
    const column = (await api.get(LEADS)).items.filter((d: { stageId: string }) => d.stageId === c.id);
    expect(column.map((d: { title: string }) => d.title)).toEqual(['Three', 'One']);
  });

  it('the setup page renames, orders, adds and removes in one save', async () => {
    const { api } = await signup(ctx.app, { modules: ['crm'] });
    const setup: Setup = await api.get(SETUP);
    const [a, b, c] = setup.stages;
    const deal = await api.post(LEADS, { title: 'Kept', stageId: b.id });
    const stages = [{ id: c.id, name: 'Offer' }, { name: 'Viewing' }, { id: a.id, name: 'New enquiry' }];
    const noMove = await api.request('PUT', SETUP, body(setup, { stages }));
    expect(noMove.status).toBe(400);
    expect((await api.get(SETUP)).stages.map((s: Stage) => s.name)).toEqual([
      'New',
      'Qualified',
      'Proposal',
      'Won',
    ]);
    const saved: Setup = await api.put(SETUP, body(setup, { stages, moves: { [b.id]: a.id } }));
    expect(saved.stages.map((s) => [s.name, s.deals])).toEqual([
      ['Offer', 0],
      ['Viewing', 0],
      ['New enquiry', 1],
      ['Won', 0],
    ]);
    expect((await api.get(`${LEADS}/${deal.id}`)).stageId).toBe(a.id);
    expect((await api.request('PUT', SETUP, body(saved, { stages: [] }))).status).toBe(400);
    expect(
      (await api.request('PUT', SETUP, body(saved, { stages: [{ name: 'A' }, { name: 'a' }] }))).status,
    ).toBe(400);
  });
});

describe('every company has its own CRM', () => {
  it("can't see or use another company's setup, fields or stages", async () => {
    const { api: other } = await signup(ctx.app, { modules: ['crm'] });
    const mine: Setup = await owner.get(SETUP);
    const theirs: Setup = await other.get(SETUP);
    expect(theirs.template).toBe('general');
    expect(theirs.fields.some((f) => f.label === 'Fabric')).toBe(false);
    const fabric = mine.fields.find((f) => f.label === 'Fabric')!.key;
    expect((await other.request('POST', LEADS, { title: 'Try', custom: { [fabric]: 'Silk' } })).status).toBe(
      400,
    );
    const myStage = mine.stages[0].id;
    expect((await other.request('PATCH', `/api/v1/crm/stages/${myStage}`, { name: 'Taken' })).status).toBe(
      400,
    );
    expect((await other.request('POST', `/api/v1/crm/stages/${myStage}/remove`, {})).status).toBe(400);
    const theirStages = theirs.stages.filter((s) => !s.isWon).map(({ name }) => ({ id: myStage, name }));
    expect(
      (await other.request('PUT', SETUP, body(theirs, { stages: theirStages.slice(0, 1) }))).status,
    ).toBe(400);
    expect(((await owner.get(SETUP)) as Setup).stages[0].name).toBe(mine.stages[0].name);
  });
});

describe('joined to the rest of Oboo', () => {
  it('confirming the quotation of a deal wins the deal', async () => {
    const { api } = await signup(ctx.app, { modules: ['crm', 'sales'] });
    const deal = await api.post(LEADS, {
      title: 'Tote bags',
      contactName: 'GreenCart',
      expectedRevenue: 500,
    });
    const quotation = await api.post(`${LEADS}/${deal.id}/quotation`);
    expect((await api.get(`${LEADS}/${deal.id}`)).status).toBe('open');
    await api.post(`/api/v1/sales/orders/${quotation.id}/confirm`);
    const won = await api.get(`${LEADS}/${deal.id}`);
    expect(won).toMatchObject({ status: 'won', probability: 100 });
    expect(won.closedAt).toBeTruthy();
    const { past } = await api.get(`/api/v1/records/lead/${deal.id}/notes`);
    expect(past[0].text).toBe(`Deal "Tote bags" won: quotation ${quotation.number} was confirmed`);
  });

  it('the home screen lists deals closing this week, late ones first', async () => {
    const { api } = await signup(ctx.app, { modules: ['crm'] });
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    await api.post(LEADS, { title: 'Late', expectedRevenue: 10, closingDate: day(-3) });
    await api.post(LEADS, { title: 'Soon', expectedRevenue: 20, closingDate: day(2) });
    await api.post(LEADS, { title: 'Later', expectedRevenue: 40, closingDate: day(30) });
    await api.post(LEADS, { title: 'Undated', expectedRevenue: 80 });
    const { deals } = await api.get('/api/v1/dashboard');
    expect(deals).toMatchObject({
      openCount: 4,
      openTotal: '150.00',
      count: 2,
      lateCount: 1,
      total: '30.00',
    });
    expect(deals.items.map((d: { title: string; dueIn: number }) => [d.title, d.dueIn])).toEqual([
      ['Late', -3],
      ['Soon', 2],
    ]);
  });

  it('reports open, won and lost deals', async () => {
    const { api } = await signup(ctx.app, { modules: ['crm'] });
    const setup: Setup = await api.get(SETUP);
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const add = (title: string, deal: Record<string, unknown> = {}) =>
      api.post(LEADS, { title, expectedRevenue: 100, ...deal });
    await add('Open A', { closingDate: day(-1) });
    await add('Open B', { stageId: setup.stages[1].id });
    const w = await add('Won', { source: 'Website' });
    await api.post(`${LEADS}/${w.id}/won`);
    const l = await add('Lost', { source: 'Website' });
    await api.post(`${LEADS}/${l.id}/lost`, { reason: 'Too expensive' });
    const report = await api.get('/api/v1/crm/report');
    expect(report.open).toMatchObject({ count: 2, total: '200.00' });
    expect(report.wonThisMonth).toEqual({ count: 1, total: '100.00' });
    expect(report.winRate).toEqual({ won: 1, closed: 2, percent: 50 });
    expect(report.byStage.map((s: { name: string; count: number }) => [s.name, s.count])).toEqual([
      ['New', 1],
      ['Qualified', 1],
      ['Proposal', 0],
    ]);
    expect(report.bySource).toEqual([{ source: 'Website', won: 1, wonTotal: '100.00', lost: 1 }]);
    expect(report.byMonth[0]).toEqual({ key: 'late', count: 1, total: '100.00' });
    expect(report.byMonth.at(-1)).toEqual({ key: 'none', count: 1, total: '100.00' });
    expect(report.lostReasons).toEqual([{ reason: 'Too expensive', count: 1 }]);
  });
});
