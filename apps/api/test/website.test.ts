import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InjectClient } from '../src/lib/inject-client';
import { createTestApp, login, PASSWORD, signup } from './helpers';

let app: FastifyInstance;
let close: () => Promise<void>;
let owner: Awaited<ReturnType<typeof signup>>;
let address: string;
const V1 = '/api/v1';

beforeAll(async () => {
  ({ app, close } = await createTestApp());
  owner = await signup(app, {
    company: 'Noor Textiles',
    modules: ['contacts', 'products', 'crm', 'website'],
  });
  address = (await owner.api.get(`${V1}/website`)).address;
});
afterAll(() => close());

const visitor = () => new InjectClient(app);
const site = (page?: string) =>
  visitor().request('GET', `${V1}/public/sites/${address}${page ? `?page=${page}` : ''}`);

describe('Website app', () => {
  it('starts with a site named after the company and three pages, offline', async () => {
    const view = await owner.api.get(`${V1}/website`);
    expect(view.site).toMatchObject({ name: 'Noor Textiles', theme: 'sunset', published: false });
    expect(view.pages.map((p: { slug: string }) => p.slug)).toEqual(['home', 'about', 'contact']);
    expect(view.pages[0].isHome).toBe(true);
    expect((await site()).status).toBe(404);
  });

  it('shows the published site to visitors, with live products', async () => {
    await owner.api.patch(`${V1}/website`, { published: true, theme: 'ocean' });
    await owner.api.post(`${V1}/products`, { name: 'Lawn suit', salePrice: 45 });
    const res = await site();
    expect(res.status).toBe(200);
    expect(res.body.site).toEqual({ name: 'Noor Textiles', theme: 'ocean' });
    expect(res.body.page.slug).toBe('home');
    expect(res.body.menu.map((m: { slug: string }) => m.slug)).toEqual(['home', 'about', 'contact']);
    expect(res.body.products.map((p: { name: string }) => p.name)).toEqual(['Lawn suit']);
    expect((await site('about')).body.page.title).toBe('About us');
    expect((await site('nowhere')).status).toBe(404);
  });

  it('saves blocks, and refuses links that could run a script', async () => {
    const { pages } = await owner.api.get(`${V1}/website`);
    const home = pages[0].id;
    const hero = {
      id: 'h1',
      type: 'hero',
      title: 'Summer lawn is here',
      text: 'Soft cotton prints.',
      button: 'Shop now',
      link: 'contact',
      art: 'shop',
    };
    const bad = await owner.api.request('PATCH', `${V1}/website/pages/${home}`, {
      blocks: [{ ...hero, link: 'javascript:alert(1)' }],
    });
    expect(bad.status).toBe(400);
    const twice = await owner.api.request('PATCH', `${V1}/website/pages/${home}`, { blocks: [hero, hero] });
    expect(twice.status).toBe(400);
    const picture = await owner.api.request('PATCH', `${V1}/website/pages/${home}`, {
      blocks: [{ id: 'p1', type: 'image', url: 'http://plain.example/pic.jpg', alt: '', caption: '' }],
    });
    expect(picture.status).toBe(400);
    await owner.api.patch(`${V1}/website/pages/${home}`, {
      blocks: [hero, { id: 't1', type: 'text', heading: 'Our story', body: 'Since 1998.' }],
    });
    const res = await site();
    expect(res.body.page.blocks.map((b: { type: string }) => b.type)).toEqual(['hero', 'text']);
    expect(res.body.products).toEqual([]);
  });

  it('adds pages that stay hidden until shown, and keeps addresses unique', async () => {
    const taken = await owner.api.request('POST', `${V1}/website/pages`, { title: 'About', slug: 'about' });
    expect(taken.status).toBe(409);
    const page = await owner.api.post(`${V1}/website/pages`, { title: 'Offers', slug: 'offers' });
    expect(page.published).toBe(false);
    expect((await site('offers')).status).toBe(404);
    await owner.api.patch(`${V1}/website/pages/${page.id}`, { published: true });
    expect((await site('offers')).status).toBe(200);

    const { pages } = await owner.api.get(`${V1}/website`);
    const ids = pages.map((p: { id: string }) => p.id);
    await owner.api.post(`${V1}/website/pages/order`, { ids: [ids[0], ids[3], ids[1], ids[2]] });
    expect((await site()).body.menu.map((m: { slug: string }) => m.slug)).toEqual([
      'home',
      'offers',
      'about',
      'contact',
    ]);
    await owner.api.request('DELETE', `${V1}/website/pages/${page.id}`);
    expect((await site('offers')).status).toBe(404);
  });

  it('keeps the home page: it cannot be hidden or removed', async () => {
    const { pages } = await owner.api.get(`${V1}/website`);
    const home = pages.find((p: { isHome: boolean }) => p.isHome).id;
    expect(
      (await owner.api.request('PATCH', `${V1}/website/pages/${home}`, { published: false })).status,
    ).toBe(400);
    expect((await owner.api.request('DELETE', `${V1}/website/pages/${home}`)).status).toBe(400);
  });

  it('turns a contact-form message into a CRM deal, and ignores robots', async () => {
    const sent = await visitor().request('POST', `${V1}/public/sites/${address}/contact`, {
      name: 'Sana Ali',
      email: 'sana@example.com',
      phone: '0300 1234567',
      message: 'Do you make school uniforms?',
      page: 'contact',
    });
    expect(sent.status).toBe(200);
    const trap = await visitor().request('POST', `${V1}/public/sites/${address}/contact`, {
      name: 'Bot',
      email: 'bot@example.com',
      message: 'cheap pills',
      extra: 'http://spam.example',
    });
    expect(trap.status).toBe(200);
    const { items } = await owner.api.get(`${V1}/crm/leads`);
    const deals = items.filter((d: { source: string }) => d.source === 'Website');
    expect(deals).toHaveLength(1);
    expect(deals[0]).toMatchObject({ title: 'Website: Sana Ali', email: 'sana@example.com' });
    const log = await owner.api.get(`${V1}/audit-logs`);
    expect(JSON.stringify(log)).toContain('Message from the website by Sana Ali became a deal');
  });

  it('saves the message as a contact when the company has no CRM', async () => {
    const shop = await signup(app, { company: 'Corner Bakery', modules: ['contacts', 'website'] });
    const { address: bakery } = await shop.api.get(`${V1}/website`);
    await shop.api.patch(`${V1}/website`, { published: true });
    const sent = await visitor().request('POST', `${V1}/public/sites/${bakery}/contact`, {
      name: 'Bilal',
      email: 'bilal@example.com',
      message: 'Cake for 20 people on Friday?',
    });
    expect(sent.status).toBe(200);
    const { items } = await shop.api.get(`${V1}/contacts?search=Bilal`);
    expect(items[0]).toMatchObject({ name: 'Bilal', email: 'bilal@example.com' });
  });

  it('keeps each company to its own pages, and lets only writers change them', async () => {
    const other = await signup(app, { company: 'Other Co', modules: ['contacts', 'website'] });
    const { pages } = await owner.api.get(`${V1}/website`);
    expect((await other.api.request('GET', `${V1}/website/pages/${pages[0].id}`)).status).toBe(404);
    expect(
      (await other.api.request('PATCH', `${V1}/website/pages/${pages[0].id}`, { title: 'Mine now' })).status,
    ).toBe(404);

    await owner.api.post(`${V1}/users`, {
      name: 'Vera Viewer',
      email: 'site-viewer@test.local',
      role: 'viewer',
      password: PASSWORD,
    });
    const viewer = await login(app, 'site-viewer@test.local');
    expect((await viewer.request('GET', `${V1}/website`)).status).toBe(200);
    expect((await viewer.request('PATCH', `${V1}/website`, { published: false })).status).toBe(403);
  });

  it('gives no site for a company without the Website app', async () => {
    const plain = await signup(app, { company: 'No Site Ltd', modules: ['contacts'] });
    const slug = plain.me.tenant?.slug ?? plain.me.tenants?.[0]?.slug;
    expect((await visitor().request('GET', `${V1}/public/sites/${slug}`)).status).toBe(404);
    expect((await plain.api.request('GET', `${V1}/website`)).status).toBe(403);
  });
});
