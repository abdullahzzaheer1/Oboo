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

  it('validates input', async () => {
    const res = await api.request('POST', '/api/v1/crm/leads', { title: '', probability: 140 });
    expect(res.status).toBe(400);
    expect((await api.request('GET', '/api/v1/crm/leads/not-a-uuid')).status).toBe(400);
  });
});
