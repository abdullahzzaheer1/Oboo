/**
 * The public side of the Website app: what visitors see, without signing in.
 *
 * The company is found by its address (tenants.slug) on the privileged connection. Everything after that
 * runs in a normal tenant transaction, so row-level security still keeps each company's data apart.
 */
import { siteContactSchema, type SiteBlock } from '@oboo/shared';
import { and, asc, eq, max } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Tx } from '../../db/client';
import {
  crmLeads,
  crmStages,
  memberships,
  partners,
  products,
  roles,
  tenantModules,
  tenants,
  websitePages,
  websiteSites,
} from '../../db/schema';
import { notFound } from '../../core/errors';
import { audit } from '../../core/helpers';
import { withTenant, type TenantCtx } from '../../core/tenancy';

const addressParams = z.object({ address: z.string().trim().toLowerCase().min(1).max(80) });
const pageQuery = z.object({ page: z.string().trim().toLowerCase().max(40).optional() });

const siteGone = () => notFound('Website');

/** The company behind a site address, its apps and an owner to act for. Not found while offline. */
async function findSite(app: FastifyInstance, address: string) {
  const [tenant] = await app.db
    .select({ id: tenants.id, settings: tenants.settings })
    .from(tenants)
    .where(eq(tenants.slug, address));
  if (!tenant) throw siteGone();
  const apps = await app.db
    .select({ key: tenantModules.moduleKey })
    .from(tenantModules)
    .where(and(eq(tenantModules.tenantId, tenant.id), eq(tenantModules.enabled, true)));
  const modules = new Set(apps.map((a) => a.key));
  if (!modules.has('website')) throw siteGone();
  const [owner] = await app.db
    .select({ userId: memberships.userId })
    .from(memberships)
    .innerJoin(roles, and(eq(roles.tenantId, memberships.tenantId), eq(roles.id, memberships.roleId)))
    .where(and(eq(memberships.tenantId, tenant.id), eq(roles.key, 'owner'), eq(memberships.status, 'active')))
    .orderBy(asc(memberships.createdAt))
    .limit(1);
  if (!owner) throw siteGone();
  return { tenantId: tenant.id, currency: tenant.settings.currency ?? 'USD', modules, ownerId: owner.userId };
}

type Found = Awaited<ReturnType<typeof findSite>>;

function asCompany<T>(app: FastifyInstance, found: Found, fn: (tx: Tx, ctx: TenantCtx) => Promise<T>) {
  return withTenant(
    app.db,
    {
      appRole: app.config.dbAppRole,
      tenantId: found.tenantId,
      userId: found.ownerId,
      modules: found.modules,
      bus: app.bus,
    },
    fn,
  );
}

async function publishedSite(tx: Tx, ctx: TenantCtx) {
  const [site] = await tx.select().from(websiteSites).where(eq(websiteSites.tenantId, ctx.tenantId));
  if (!site?.published) throw siteGone();
  return site;
}

export async function publicSiteRoutes(app: FastifyInstance) {
  app.get('/public/sites/:address', async (req) => {
    const { address } = addressParams.parse(req.params);
    const { page: wanted } = pageQuery.parse(req.query);
    const found = await findSite(app, address);
    return asCompany(app, found, async (tx, ctx) => {
      const site = await publishedSite(tx, ctx);
      const pages = await tx
        .select({
          title: websitePages.title,
          slug: websitePages.slug,
          isHome: websitePages.isHome,
          blocks: websitePages.blocks,
        })
        .from(websitePages)
        .where(and(eq(websitePages.tenantId, ctx.tenantId), eq(websitePages.published, true)))
        .orderBy(asc(websitePages.position), asc(websitePages.createdAt));
      const page = wanted ? pages.find((p) => p.slug === wanted) : pages.find((p) => p.isHome);
      if (!page) throw notFound('Page');
      const shown = page.blocks.filter(
        (b): b is Extract<SiteBlock, { type: 'products' }> => b.type === 'products',
      );
      const items =
        shown.length && found.modules.has('products')
          ? await tx
              .select({ id: products.id, name: products.name, price: products.salePrice, uom: products.uom })
              .from(products)
              .where(and(eq(products.tenantId, ctx.tenantId), eq(products.active, true)))
              .orderBy(asc(products.name))
              .limit(Math.max(...shown.map((b) => b.count)))
          : [];
      return {
        site: { name: site.name, theme: site.theme },
        currency: found.currency,
        menu: pages.map((p) => ({ title: p.title, slug: p.slug, isHome: p.isHome })),
        page: { title: page.title, slug: page.slug, blocks: page.blocks },
        products: items,
      };
    });
  });

  app.post(
    '/public/sites/:address/contact',
    { config: { rateLimit: { max: 5, timeWindow: '10 minutes' } } },
    async (req) => {
      const { address } = addressParams.parse(req.params);
      const input = siteContactSchema.parse(req.body);
      // The trap field is hidden from people, so only robots fill it. They get a thank-you and nothing else.
      if (input.extra) return { ok: true };
      const found = await findSite(app, address);
      await asCompany(app, found, async (tx, ctx) => {
        await publishedSite(tx, ctx);
        const pages = await tx
          .select({ blocks: websitePages.blocks })
          .from(websitePages)
          .where(and(eq(websitePages.tenantId, ctx.tenantId), eq(websitePages.published, true)));
        if (!pages.some((p) => p.blocks.some((b) => b.type === 'contact'))) throw notFound('Contact form');
        const note = [input.message, input.page && `Sent from the page "${input.page}" of the website.`]
          .filter(Boolean)
          .join('\n\n');
        if (found.modules.has('crm')) await saveAsDeal(tx, ctx, input, note);
        else await saveAsContact(tx, ctx, input, note);
      });
      return { ok: true };
    },
  );
}

type ContactInput = ReturnType<typeof siteContactSchema.parse>;

/** A message becomes a new deal in the first stage of the CRM, with the website as its source. */
async function saveAsDeal(tx: Tx, ctx: TenantCtx, input: ContactInput, note: string) {
  const [stage] = await tx
    .select()
    .from(crmStages)
    .where(eq(crmStages.tenantId, ctx.tenantId))
    // The first open stage, in the order the CRM shows them.
    .orderBy(asc(crmStages.isWon), asc(crmStages.sequence), asc(crmStages.createdAt))
    .limit(1);
  if (!stage) return saveAsContact(tx, ctx, input, note);
  const [{ last }] = await tx
    .select({ last: max(crmLeads.position) })
    .from(crmLeads)
    .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.stageId, stage.id)));
  const [lead] = await tx
    .insert(crmLeads)
    .values({
      tenantId: ctx.tenantId,
      title: `Website: ${input.name}`,
      contactName: input.name,
      email: input.email,
      phone: input.phone || null,
      notes: note,
      source: 'Website',
      stageId: stage.id,
      status: stage.isWon ? 'won' : 'open',
      ownerId: ctx.userId,
      position: (last ?? -1) + 1,
    })
    .returning({ id: crmLeads.id });
  await audit(tx, ctx, {
    action: 'create',
    entity: 'lead',
    entityId: lead.id,
    summary: `Message from the website by ${input.name} became a deal`,
  });
}

/** Without the CRM, the person who wrote lands in Contacts with the message in the notes. */
async function saveAsContact(tx: Tx, ctx: TenantCtx, input: ContactInput, note: string) {
  const [row] = await tx
    .insert(partners)
    .values({
      tenantId: ctx.tenantId,
      kind: 'person',
      name: input.name,
      email: input.email,
      phone: input.phone || null,
      notes: `Message from the website:\n${note}`,
      isCustomer: true,
    })
    .returning({ id: partners.id });
  await audit(tx, ctx, {
    action: 'create',
    entity: 'partner',
    entityId: row.id,
    summary: `Message from the website by ${input.name} saved as a contact`,
  });
}
