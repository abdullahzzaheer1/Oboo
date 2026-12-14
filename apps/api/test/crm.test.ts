import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, signup } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let api: Awaited<ReturnType<typeof signup>>['api'];
let stages: { id: string; name: string; isWon: boolean }[];

beforeAll(async () => {
  ctx = await createTestApp();
  ({ api } = await signup(ctx.app, { modules: ['crm', 'sales'] }));
  stages = (await api.get('/api/v1/crm/stages')).items;
});
afterAll(() => ctx.close());

const titlesIn = async (stageId: string) =>
  ((await api.get('/api/v1/crm/leads')).items as { title: string; stageId: string }[])
    .filter((l) => l.stageId === stageId)
    .map((l) => l.title);

describe('CRM pipeline', () => {
  it('creates leads at the end of the first stage', async () => {
    await api.post('/api/v1/crm/leads', { title: 'A', expectedRevenue: 1000 });
    await api.post('/api/v1/crm/leads', { title: 'B', expectedRevenue: 2000 });
    await api.post('/api/v1/crm/leads', { title: 'C', expectedRevenue: 3000 });
    expect(await titlesIn(stages[0].id)).toEqual(['A', 'B', 'C']);
  });

  it('reorders within a column and moves across columns (drag and drop)', async () => {
    const leads = (await api.get('/api/v1/crm/leads')).items as { id: string; title: string }[];
    const c = leads.find((l) => l.title === 'C')!;
    await api.post(`/api/v1/crm/leads/${c.id}/move`, { stageId: stages[0].id, position: 0 });
    expect(await titlesIn(stages[0].id)).toEqual(['C', 'A', 'B']);
    const a = leads.find((l) => l.title === 'A')!;
    const moved = await api.post(`/api/v1/crm/leads/${a.id}/move`, { stageId: stages[1].id, position: 0 });
    expect(moved.stageId).toBe(stages[1].id);
    expect(await titlesIn(stages[0].id)).toEqual(['C', 'B']);
  });

  it('dropping into the won stage wins the lead; lost leads leave the board', async () => {
    const leads = (await api.get('/api/v1/crm/leads')).items as { id: string; title: string }[];
    const won = stages.find((s) => s.isWon)!;
    const b = await api.post(`/api/v1/crm/leads/${leads.find((l) => l.title === 'B')!.id}/move`, {
      stageId: won.id,
      position: 0,
    });
    expect(b).toMatchObject({ status: 'won', probability: 100 });
    const c = leads.find((l) => l.title === 'C')!;
    await api.post(`/api/v1/crm/leads/${c.id}/lost`, { reason: 'Too expensive' });
    const titles = ((await api.get('/api/v1/crm/leads')).items as { title: string }[]).map((l) => l.title);
    expect(titles).not.toContain('C');
    const summary = await api.get('/api/v1/crm/summary');
    expect(summary).toMatchObject({ open: 1, won: 1 });
    expect(Number(summary.pipeline)).toBe(1000);
  });

  it('turns a lead into a quotation, creating the customer when needed', async () => {
    const lead = await api.post('/api/v1/crm/leads', {
      title: 'Big deal',
      contactName: 'New Prospect Inc',
      email: 'p@prospect.test',
      expectedRevenue: 5000,
    });
    const order = await api.post(`/api/v1/crm/leads/${lead.id}/quotation`);
    expect(order).toMatchObject({
      partnerName: 'New Prospect Inc',
      leadId: lead.id,
      status: 'draft',
      amountTotal: '5000.00',
    });
    const updatedLead = await api.get(`/api/v1/crm/leads/${lead.id}`);
    expect(updatedLead.partnerId).toBe(order.partnerId);
  });

  it('finds lost deals and opens them again', async () => {
    const lost = async () => (await api.get('/api/v1/crm/leads?status=lost')).items;
    const [c] = await lost();
    expect(c).toMatchObject({ title: 'C', status: 'lost', lostReason: 'Too expensive', probability: 0 });
    expect((await api.get('/api/v1/crm/leads?status=all')).items).toContainEqual(
      expect.objectContaining({ title: 'C' }),
    );
    const open = await api.post(`/api/v1/crm/leads/${c.id}/move`, { stageId: c.stageId, position: 0 });
    expect(open).toMatchObject({ status: 'open', lostReason: null, probability: 10 });
    expect(await lost()).toEqual([]);
    expect((await titlesIn(c.stageId))[0]).toBe('C');
    const { past } = await api.get(`/api/v1/records/lead/${c.id}/notes`);
    expect(past[0].text).toBe(`Deal "C" opened again in ${stages[0].name}`);
    expect(past[1].text).toBe('Deal "C" lost: Too expensive');
  });

  it('a lost deal takes no place in its column', async () => {
    const stage = stages[2].id;
    const add = (title: string) => api.post('/api/v1/crm/leads', { title, stageId: stage });
    const [first] = [await add('L1'), await add('L2'), await add('L3')];
    await api.post(`/api/v1/crm/leads/${first.id}/lost`);
    const moved = await add('L4');
    await api.post(`/api/v1/crm/leads/${moved.id}/move`, { stageId: stage, position: 1 });
    expect(await titlesIn(stage)).toEqual(['L2', 'L4', 'L3']);
  });

  it('keeps Won at the end when a stage is added', async () => {
    await api.post('/api/v1/crm/stages', { name: 'Negotiation' });
    const names = (await api.get('/api/v1/crm/stages')).items.map((s: { name: string }) => s.name);
    expect(names.slice(-2)).toEqual(['Negotiation', 'Won']);
  });

  it('shows the deals and quotations of one customer', async () => {
    const [deal] = (await api.get('/api/v1/crm/leads?status=all')).items.filter(
      (l: { title: string }) => l.title === 'Big deal',
    );
    const ofCustomer = (await api.get(`/api/v1/crm/leads?status=all&partnerId=${deal.partnerId}`)).items;
    expect(ofCustomer.map((l: { title: string }) => l.title)).toEqual(['Big deal']);
    const orders = (await api.get(`/api/v1/sales/orders?leadId=${deal.id}`)).items;
    expect(orders).toHaveLength(1);
    expect((await api.get(`/api/v1/sales/orders/${orders[0].id}`)).leadTitle).toBe('Big deal');
  });

  it('validates input', async () => {
    const res = await api.request('POST', '/api/v1/crm/leads', { title: '', probability: 140 });
    expect(res.status).toBe(400);
    expect((await api.request('GET', '/api/v1/crm/leads/not-a-uuid')).status).toBe(400);
  });
});
