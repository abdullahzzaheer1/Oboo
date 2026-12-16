import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { queryRows } from '../src/db/client';
import { addMember, createTestApp, signup } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: Awaited<ReturnType<typeof signup>>;
let seller: Awaited<ReturnType<typeof addMember>>;
let sellerId: string;
let customer: { id: string };
const V1 = '/api/v1';
const run = (query: ReturnType<typeof sql>) => queryRows<any>(ctx.database.db, query);

beforeAll(async () => {
  ctx = await createTestApp();
  owner = await signup(ctx.app, {
    company: 'Noor Textiles',
    modules: ['contacts', 'hr', 'projects', 'helpdesk'],
  });
  seller = await addMember(ctx.app, owner.api, {
    name: 'Sana Seller',
    email: 'sana@noor.example',
    role: 'user',
  });
  sellerId = (await seller.get(`${V1}/auth/me`)).user.id;
  customer = await owner.api.post(`${V1}/contacts`, { name: 'Rang Boutique' });
});
afterAll(() => ctx.close());

describe('Employees', () => {
  it('keeps the team with departments, and the people who left apart', async () => {
    await owner.api.post(`${V1}/hr/employees`, {
      name: 'Ali Raza',
      jobTitle: 'Cutter',
      department: 'Stitching',
    });
    await owner.api.post(`${V1}/hr/employees`, {
      name: 'Hina Noor',
      jobTitle: 'Designer',
      department: 'Design',
      email: '',
      startDate: '2024-03-01',
    });
    const bilal = await owner.api.post(`${V1}/hr/employees`, { name: 'Bilal Khan', department: 'Stitching' });
    await owner.api.patch(`${V1}/hr/employees/${bilal.id}`, { status: 'left' });

    const list = await owner.api.get(`${V1}/hr/employees`);
    expect(list.items.map((e: any) => e.name)).toEqual(['Ali Raza', 'Hina Noor']);
    expect(list.counts).toEqual({ active: 2, left: 1 });
    expect(list.departments).toEqual(['Design', 'Stitching']);
    expect(list.items[1]).toMatchObject({ email: null, startDate: '2024-03-01' });
    expect((await owner.api.get(`${V1}/hr/employees?status=left`)).items[0].name).toBe('Bilal Khan');
    expect((await owner.api.get(`${V1}/hr/employees?search=design`)).items.map((e: any) => e.name)).toEqual([
      'Hina Noor',
    ]);
    const [log] = await run(
      sql`select summary from audit_logs where entity_id = ${bilal.id} and action = 'update'`,
    );
    expect(log.summary).toBe('Bilal Khan left the team');
  });

  it('lets everyone read the team, but only managers and admins change it', async () => {
    expect((await seller.get(`${V1}/hr/employees`)).items.length).toBe(2);
    const res = await seller.request('POST', `${V1}/hr/employees`, { name: 'Someone' });
    expect(res.status).toBe(403);
    expect((await owner.api.request('POST', `${V1}/hr/employees`, { name: '' })).status).toBe(400);
  });
});

describe('Projects', () => {
  it('runs a board of tasks: new tasks at the bottom, moves close the gaps, done is dated', async () => {
    const project = await owner.api.post(`${V1}/projects`, {
      name: 'Eid collection shoot',
      partnerId: customer.id,
      deadline: '2027-03-20',
    });
    expect(project.partnerName).toBe('Rang Boutique');
    let board = project;
    for (const title of ['Book the studio', 'Pick 12 suits', 'Hire a model'])
      board = await seller.post(`${V1}/projects/${project.id}/tasks`, { title });
    const ids = Object.fromEntries(board.tasks.map((t: any) => [t.title, t.id]));
    const column = (b: any, stage: string) =>
      b.tasks.filter((t: any) => t.stage === stage).map((t: any) => `${t.position}:${t.title}`);
    expect(column(board, 'todo')).toEqual(['0:Book the studio', '1:Pick 12 suits', '2:Hire a model']);

    board = await seller.post(`${V1}/projects/tasks/${ids['Pick 12 suits']}/move`, {
      stage: 'doing',
      position: 0,
    });
    expect(column(board, 'todo')).toEqual(['0:Book the studio', '1:Hire a model']);
    expect(column(board, 'doing')).toEqual(['0:Pick 12 suits']);

    board = await seller.post(`${V1}/projects/tasks/${ids['Hire a model']}/move`, {
      stage: 'todo',
      position: 0,
    });
    expect(column(board, 'todo')).toEqual(['0:Hire a model', '1:Book the studio']);

    board = await seller.patch(`${V1}/projects/tasks/${ids['Book the studio']}`, {
      stage: 'done',
      assigneeId: sellerId,
    });
    const done = board.tasks.find((t: any) => t.title === 'Book the studio');
    expect(done).toMatchObject({ stage: 'done', position: 0, assigneeName: 'Sana Seller' });
    expect(done.doneAt).not.toBeNull();
    expect(column(board, 'todo')).toEqual(['0:Hire a model']);

    const { items } = await owner.api.get(`${V1}/projects`);
    expect(items[0]).toMatchObject({ name: 'Eid collection shoot', tasks: 3, done: 1 });

    board = await seller.request('DELETE', `${V1}/projects/tasks/${ids['Hire a model']}`).then((r) => r.body);
    expect(column(board, 'todo')).toEqual([]);
  });

  it('gives tasks only to people of the company, and finishes a project', async () => {
    const project = await owner.api.post(`${V1}/projects`, { name: 'New shop sign' });
    const other = await signup(ctx.app, { modules: ['projects'] });
    const res = await owner.api.request('POST', `${V1}/projects/${project.id}/tasks`, {
      title: 'Paint it',
      assigneeId: other.me.user.id,
    });
    expect(res.status).toBe(400);
    const finished = await owner.api.patch(`${V1}/projects/${project.id}`, { status: 'done' });
    expect(finished.status).toBe('done');
    expect((await other.api.request('GET', `${V1}/projects/${project.id}`)).status).toBe(404);
  });
});

describe('Helpdesk', () => {
  it('numbers tickets, puts urgent ones first and dates the solving', async () => {
    const a = await seller.post(`${V1}/helpdesk/tickets`, {
      subject: 'Wrong size delivered',
      partnerId: customer.id,
    });
    const b = await seller.post(`${V1}/helpdesk/tickets`, {
      subject: 'Torn dupatta',
      priority: 'urgent',
      assigneeId: sellerId,
    });
    expect([a.number, b.number]).toEqual(['T00001', 'T00002']);
    expect(a).toMatchObject({ status: 'new', partnerName: 'Rang Boutique' });
    expect(b.assigneeName).toBe('Sana Seller');

    let list = await owner.api.get(`${V1}/helpdesk/tickets?status=waiting`);
    expect(list.items.map((t: any) => t.number)).toEqual(['T00002', 'T00001']);
    expect(list.counts).toMatchObject({ all: 2, waiting: 2, new: 2, urgent: 1, solved: 0 });

    const solved = await seller.patch(`${V1}/helpdesk/tickets/${b.id}`, { status: 'solved' });
    expect(solved.solvedAt).not.toBeNull();
    list = await owner.api.get(`${V1}/helpdesk/tickets`);
    expect(list.counts).toMatchObject({ waiting: 1, solved: 1, urgent: 0 });
    expect(list.items.map((t: any) => t.number)).toEqual(['T00001', 'T00002']); // solved ones last
    const reopened = await seller.patch(`${V1}/helpdesk/tickets/${b.id}`, { status: 'open' });
    expect(reopened.solvedAt).toBeNull();
    const logs = await run(sql`select summary from audit_logs where entity_id = ${b.id} order by created_at`);
    expect(logs.map((l: any) => l.summary)).toEqual([
      'Ticket T00002 opened: Torn dupatta',
      'Ticket T00002 was solved',
      'Ticket T00002 is being worked on',
    ]);
  });

  it('keeps tickets inside the company, and a viewer can only read', async () => {
    const ticket = await owner.api.post(`${V1}/helpdesk/tickets`, { subject: 'Late parcel' });
    const other = await signup(ctx.app, { modules: ['contacts', 'helpdesk'] });
    expect((await other.api.request('GET', `${V1}/helpdesk/tickets/${ticket.id}`)).status).toBe(404);
    expect((await other.api.get(`${V1}/helpdesk/tickets`)).items).toEqual([]);
    const viewer = await addMember(ctx.app, owner.api, {
      name: 'Vera',
      email: 'vera@noor.example',
      role: 'viewer',
    });
    expect((await viewer.get(`${V1}/helpdesk/tickets`)).counts.all).toBe(3);
    expect(
      (await viewer.request('PATCH', `${V1}/helpdesk/tickets/${ticket.id}`, { status: 'solved' })).status,
    ).toBe(403);
  });
});
