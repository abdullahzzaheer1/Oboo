import {
  newPageSchema,
  siteSettingsSchema,
  sitePageSchema,
  starterPages,
  type SiteBlock,
} from '@oboo/shared';
import { and, asc, eq, max, ne } from 'drizzle-orm';
import type { Tx } from '../../db/client';
import { tenants, websitePages, websiteSites } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { badRequest, conflict, notFound } from '../../core/errors';
import { audit, changedFields, parseId, parsePatch } from '../../core/helpers';
import { inTenant, type TenantCtx } from '../../core/tenancy';
import type { ServerModule } from '../types';

/** Makes the site and its starter pages, worded for the kind of business. Runs once per company. */
export async function installWebsite(tx: Tx, ctx: TenantCtx) {
  const [site] = await tx
    .select({ tenantId: websiteSites.tenantId })
    .from(websiteSites)
    .where(eq(websiteSites.tenantId, ctx.tenantId));
  if (site) return;
  const [tenant] = await tx
    .select({ name: tenants.name, industry: tenants.industry })
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId));
  const name = tenant?.name ?? 'Our company';
  await tx.insert(websiteSites).values({ tenantId: ctx.tenantId, name });
  const pages = starterPages(name, tenant?.industry);
  await tx.insert(websitePages).values(
    pages.map((p, position) => ({
      tenantId: ctx.tenantId,
      title: p.title,
      slug: p.slug,
      isHome: p.isHome,
      published: p.published,
      blocks: p.blocks,
      position,
    })),
  );
}

async function loadSite(tx: Tx, ctx: TenantCtx) {
  const [site] = await tx.select().from(websiteSites).where(eq(websiteSites.tenantId, ctx.tenantId));
  if (!site) throw notFound('Website');
  return site;
}

async function slugTaken(tx: Tx, ctx: TenantCtx, slug: string, except?: string) {
  const where = [eq(websitePages.tenantId, ctx.tenantId), eq(websitePages.slug, slug)];
  if (except) where.push(ne(websitePages.id, except));
  const [row] = await tx
    .select({ id: websitePages.id })
    .from(websitePages)
    .where(and(...where));
  return Boolean(row);
}

const pageList = {
  id: websitePages.id,
  title: websitePages.title,
  slug: websitePages.slug,
  isHome: websitePages.isHome,
  published: websitePages.published,
  position: websitePages.position,
  updatedAt: websitePages.updatedAt,
};

export const websiteModule: ServerModule = {
  key: 'website',
  requires: ['website'],

  install: installWebsite,

  routes(app) {
    app.get('/website', { preHandler: requirePermission('website.read') }, async (req) =>
      inTenant(req, async (tx, ctx) => {
        const site = await loadSite(tx, ctx);
        const [tenant] = await tx
          .select({ slug: tenants.slug })
          .from(tenants)
          .where(eq(tenants.id, ctx.tenantId));
        const pages = await tx
          .select(pageList)
          .from(websitePages)
          .where(eq(websitePages.tenantId, ctx.tenantId))
          .orderBy(asc(websitePages.position), asc(websitePages.createdAt));
        return {
          site: { name: site.name, theme: site.theme, published: site.published, updatedAt: site.updatedAt },
          address: tenant?.slug ?? '',
          pages,
        };
      }),
    );

    app.patch('/website', { preHandler: requirePermission('website.write') }, async (req) => {
      const input = parsePatch(siteSettingsSchema, req.body);
      return inTenant(req, async (tx, ctx) => {
        const before = await loadSite(tx, ctx);
        const [row] = await tx
          .update(websiteSites)
          .set({ ...input, updatedBy: ctx.userId })
          .where(eq(websiteSites.tenantId, ctx.tenantId))
          .returning();
        const changes = changedFields(before, row, input);
        if (Object.keys(changes).length)
          await audit(tx, ctx, {
            action: 'update',
            entity: 'website',
            summary:
              'published' in changes
                ? row.published
                  ? 'Website published'
                  : 'Website taken offline'
                : 'Website settings changed',
            changes,
          });
        return { name: row.name, theme: row.theme, published: row.published, updatedAt: row.updatedAt };
      });
    });

    app.post('/website/pages', { preHandler: requirePermission('website.write') }, async (req, reply) => {
      const input = newPageSchema.parse(req.body);
      const page = await inTenant(req, async (tx, ctx) => {
        await loadSite(tx, ctx);
        if (await slugTaken(tx, ctx, input.slug))
          throw conflict(`A page with the address "${input.slug}" exists`);
        const [{ last }] = await tx
          .select({ last: max(websitePages.position) })
          .from(websitePages)
          .where(eq(websitePages.tenantId, ctx.tenantId));
        const blocks: SiteBlock[] = [
          { id: 'b1', type: 'text', heading: input.title, body: 'Write something about this page.' },
        ];
        const [row] = await tx
          .insert(websitePages)
          .values({ ...input, tenantId: ctx.tenantId, blocks, published: false, position: (last ?? -1) + 1 })
          .returning();
        await audit(tx, ctx, {
          action: 'create',
          entity: 'website_page',
          entityId: row.id,
          summary: `Web page "${row.title}" added`,
        });
        return row;
      });
      return reply.status(201).send(page);
    });

    app.get('/website/pages/:id', { preHandler: requirePermission('website.read') }, async (req) => {
      const id = parseId(req);
      return inTenant(req, async (tx, ctx) => {
        const [row] = await tx
          .select()
          .from(websitePages)
          .where(and(eq(websitePages.tenantId, ctx.tenantId), eq(websitePages.id, id)));
        if (!row) throw notFound('Page');
        return row;
      });
    });

    app.patch('/website/pages/:id', { preHandler: requirePermission('website.write') }, async (req) => {
      const id = parseId(req);
      const input = parsePatch(sitePageSchema, req.body);
      return inTenant(req, async (tx, ctx) => {
        const mine = and(eq(websitePages.tenantId, ctx.tenantId), eq(websitePages.id, id));
        const [before] = await tx.select().from(websitePages).where(mine);
        if (!before) throw notFound('Page');
        if (input.slug && (await slugTaken(tx, ctx, input.slug, id)))
          throw conflict(`A page with the address "${input.slug}" exists`);
        if (before.isHome && input.published === false)
          throw badRequest('The home page is always on the site. Take the whole site offline instead.');
        const [row] = await tx.update(websitePages).set(input).where(mine).returning();
        const what = [
          input.blocks && 'content',
          input.title !== undefined && input.title !== before.title && 'name',
          input.slug !== undefined && input.slug !== before.slug && 'address',
          input.published !== undefined &&
            input.published !== before.published &&
            (row.published ? 'shown' : 'hidden'),
        ].filter(Boolean);
        if (what.length)
          await audit(tx, ctx, {
            action: 'update',
            entity: 'website_page',
            entityId: id,
            summary: `Web page "${row.title}" changed: ${what.join(', ')}`,
          });
        return row;
      });
    });

    app.post('/website/pages/order', { preHandler: requirePermission('website.write') }, async (req) => {
      const ids = sitePageOrder(req.body);
      return inTenant(req, async (tx, ctx) => {
        const rows = await tx
          .select({ id: websitePages.id })
          .from(websitePages)
          .where(eq(websitePages.tenantId, ctx.tenantId));
        if (rows.length !== ids.length || !rows.every((r) => ids.includes(r.id)))
          throw badRequest('Send every page once, in the new order');
        for (const [position, id] of ids.entries())
          await tx
            .update(websitePages)
            .set({ position })
            .where(and(eq(websitePages.tenantId, ctx.tenantId), eq(websitePages.id, id)));
        return { ok: true };
      });
    });

    app.delete('/website/pages/:id', { preHandler: requirePermission('website.write') }, async (req) => {
      const id = parseId(req);
      return inTenant(req, async (tx, ctx) => {
        const mine = and(eq(websitePages.tenantId, ctx.tenantId), eq(websitePages.id, id));
        const [row] = await tx.select().from(websitePages).where(mine);
        if (!row) throw notFound('Page');
        if (row.isHome) throw badRequest('The home page cannot be removed');
        await tx.delete(websitePages).where(mine);
        await audit(tx, ctx, {
          action: 'delete',
          entity: 'website_page',
          entityId: id,
          summary: `Web page "${row.title}" removed`,
        });
        return { ok: true };
      });
    });
  },
};

function sitePageOrder(body: unknown): string[] {
  const ids = (body as { ids?: unknown })?.ids;
  const uuid = /^[0-9a-f-]{36}$/i;
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 200 ||
    !ids.every((x) => typeof x === 'string' && uuid.test(x))
  )
    throw badRequest('Send the page ids in their new order');
  if (new Set(ids).size !== ids.length) throw badRequest('A page is twice in the order');
  return ids as string[];
}
