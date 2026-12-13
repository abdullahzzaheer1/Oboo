/** Platform routes available to every tenant regardless of installed apps. */
import {
  companySchema,
  hasPermission,
  MODULES,
  moduleKeySchema,
  moduleOrderSchema,
  preferencesSchema,
  resolveSelection,
  setupSchema,
  userCreateSchema,
  userRoleSchema,
  type ModuleKey,
} from '@oboo/shared';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  auditLogs,
  crmLeads,
  invoices,
  memberships,
  purchaseOrders,
  roles,
  saleOrders,
  stockPickings,
  tenantModules,
  tenants,
  users,
} from '../db/schema';
import { buildMe } from './auth/me';
import { hashPassword } from './auth/password';
import { requireAuth, requirePermission, requireTenant } from './auth/guards';
import { badRequest, conflict, notFound } from './errors';
import { audit } from './helpers';
import { installedModules, installModules, uninstallModule } from './modules-service';
import { inTenant } from './tenancy';

export async function coreRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);
  app.addHook('preHandler', requireTenant);

  // ---------- modules & setup wizard ----------

  app.get('/modules', async (req) =>
    inTenant(req, async (tx, ctx) => {
      const installed = new Map((await installedModules(tx, ctx)).map((m) => [m.moduleKey, m]));
      return {
        items: MODULES.map((m) => ({
          ...m,
          installed: installed.get(m.key)?.enabled ?? false,
          position: installed.get(m.key)?.position ?? null,
        })),
      };
    }),
  );

  /** Finish the setup wizard: company details + the apps chosen (in launcher order). */
  app.post('/setup', { preHandler: requirePermission('modules.manage') }, async (req) => {
    const input = setupSchema.parse(req.body);
    // Launcher order = exactly what the user arranged; anything they omitted (core apps,
    // dependencies) is appended after.
    const modules = [...new Set([...input.modules, ...resolveSelection(input.modules).modules])];
    await inTenant(req, async (tx, ctx) => {
      const [tenant] = await tx.select().from(tenants).where(eq(tenants.id, ctx.tenantId));
      await tx
        .update(tenants)
        .set({
          industry: input.industry,
          name: input.company.name ?? tenant.name,
          settings: { ...tenant.settings, ...input.company.settings },
          setupCompleted: true,
        })
        .where(eq(tenants.id, ctx.tenantId));
      await installModules(tx, ctx, modules, new Map(modules.map((k, i) => [k, i])));
      await audit(tx, ctx, {
        action: 'setup',
        entity: 'tenant',
        entityId: ctx.tenantId,
        summary: `Workspace set up (${input.industry})`,
      });
    });
    return buildMe(app.db, req.auth!.userId, req.auth!.tenantId);
  });

  app.post('/modules/:key/install', { preHandler: requirePermission('modules.manage') }, async (req) => {
    const { key } = z.object({ key: moduleKeySchema }).parse(req.params);
    const added = await inTenant(req, (tx, ctx) => installModules(tx, ctx, [key]));
    return { added, me: await buildMe(app.db, req.auth!.userId, req.auth!.tenantId) };
  });

  app.post('/modules/:key/uninstall', { preHandler: requirePermission('modules.manage') }, async (req) => {
    const { key } = z.object({ key: moduleKeySchema }).parse(req.params);
    await inTenant(req, (tx, ctx) => uninstallModule(tx, ctx, key));
    return { me: await buildMe(app.db, req.auth!.userId, req.auth!.tenantId) };
  });

  /** Company-wide default launcher order (drag-and-drop in Settings > Apps). */
  app.put('/modules/order', { preHandler: requirePermission('modules.manage') }, async (req) => {
    const { modules } = moduleOrderSchema.parse(req.body);
    await inTenant(req, async (tx, ctx) => {
      for (const [position, key] of modules.entries()) {
        await tx
          .update(tenantModules)
          .set({ position })
          .where(and(eq(tenantModules.tenantId, ctx.tenantId), eq(tenantModules.moduleKey, key)));
      }
    });
    return { ok: true };
  });

  /** Personal preferences, e.g. the user's own launcher order (drag-and-drop on the home screen). */
  app.put('/me/preferences', async (req) => {
    const input = preferencesSchema.parse(req.body);
    return inTenant(req, async (tx, ctx) => {
      const [member] = await tx
        .select({ preferences: memberships.preferences })
        .from(memberships)
        .where(and(eq(memberships.tenantId, ctx.tenantId), eq(memberships.userId, ctx.userId)));
      const preferences = { ...member?.preferences, ...input };
      await tx
        .update(memberships)
        .set({ preferences })
        .where(and(eq(memberships.tenantId, ctx.tenantId), eq(memberships.userId, ctx.userId)));
      return { preferences };
    });
  });

  // ---------- company ----------

  app.get('/company', async (req) =>
    inTenant(req, async (tx, ctx) => {
      const [tenant] = await tx.select().from(tenants).where(eq(tenants.id, ctx.tenantId));
      return tenant;
    }),
  );

  app.put('/company', { preHandler: requirePermission('settings.manage') }, async (req) => {
    const input = companySchema.parse(req.body);
    return inTenant(req, async (tx, ctx) => {
      const [tenant] = await tx.select().from(tenants).where(eq(tenants.id, ctx.tenantId));
      const [updated] = await tx
        .update(tenants)
        .set({ name: input.name ?? tenant.name, settings: { ...tenant.settings, ...input.settings } })
        .where(eq(tenants.id, ctx.tenantId))
        .returning();
      await audit(tx, ctx, { action: 'update', entity: 'tenant', entityId: ctx.tenantId, changes: input });
      return updated;
    });
  });

  // ---------- users & roles ----------

  app.get('/users', async (req) =>
    inTenant(req, async (tx, ctx) => ({
      items: await tx
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          lastLoginAt: users.lastLoginAt,
          status: memberships.status,
          role: roles.key,
          roleName: roles.name,
        })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .innerJoin(roles, eq(roles.id, memberships.roleId))
        .where(eq(memberships.tenantId, ctx.tenantId))
        .orderBy(asc(users.name)),
    })),
  );

  app.get('/roles', async (req) =>
    inTenant(req, async (tx, ctx) => ({
      items: await tx
        .select()
        .from(roles)
        .where(eq(roles.tenantId, ctx.tenantId))
        .orderBy(asc(roles.createdAt)),
    })),
  );

  /**
   * Add a user to this company. Identities are global, so this is a platform operation on the
   * privileged connection, explicitly scoped to the caller's tenant. In production this should
   * send an invitation email instead of setting an initial password (see roadmap).
   */
  app.post('/users', { preHandler: requirePermission('users.manage') }, async (req, reply) => {
    const input = userCreateSchema.parse(req.body);
    const tenantId = req.auth!.tenantId!;
    const passwordHash = await hashPassword(input.password, app.config.scryptCost);
    const user = await app.db.transaction(async (tx) => {
      const [role] = await tx
        .select()
        .from(roles)
        .where(and(eq(roles.tenantId, tenantId), eq(roles.key, input.role)));
      if (!role) throw badRequest('Unknown role');
      let [existing] = await tx
        .select({ id: users.id })
        .from(users)
        .where(sql`lower(${users.email}) = ${input.email}`);
      if (existing) {
        const [member] = await tx
          .select({ id: memberships.id })
          .from(memberships)
          .where(and(eq(memberships.tenantId, tenantId), eq(memberships.userId, existing.id)));
        if (member) throw conflict('This person is already a member of the company');
      } else {
        [existing] = await tx
          .insert(users)
          .values({ email: input.email, name: input.name, passwordHash })
          .returning({ id: users.id });
      }
      await tx.insert(memberships).values({ tenantId, userId: existing.id, roleId: role.id });
      await tx.insert(auditLogs).values({
        tenantId,
        userId: req.auth!.userId,
        action: 'create',
        entity: 'user',
        entityId: existing.id,
        summary: `${input.name} added as ${role.name}`,
      });
      return { id: existing.id, name: input.name, email: input.email, role: role.key };
    });
    return reply.status(201).send(user);
  });

  app.put('/users/:id/role', { preHandler: requirePermission('users.manage') }, async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const input = userRoleSchema.parse(req.body);
    return inTenant(req, async (tx, ctx) => {
      if (id === ctx.userId) throw badRequest('You cannot change your own role');
      const [member] = await tx
        .select({ id: memberships.id, roleKey: roles.key })
        .from(memberships)
        .innerJoin(roles, eq(roles.id, memberships.roleId))
        .where(and(eq(memberships.tenantId, ctx.tenantId), eq(memberships.userId, id)));
      if (!member) throw notFound('User');
      if (member.roleKey === 'owner') throw badRequest("The owner's role cannot be changed");
      const [role] = await tx
        .select()
        .from(roles)
        .where(and(eq(roles.tenantId, ctx.tenantId), eq(roles.key, input.role)));
      await tx.update(memberships).set({ roleId: role.id }).where(eq(memberships.id, member.id));
      await audit(tx, ctx, {
        action: 'role',
        entity: 'user',
        entityId: id,
        summary: `Role changed to ${role.name}`,
      });
      return { ok: true };
    });
  });

  // ---------- dashboard & activity ----------

  app.get('/dashboard', async (req) => {
    const can = (key: ModuleKey) =>
      req.auth!.modules.has(key) && hasPermission(req.auth!.permissions, `${key}.read`);
    return inTenant(req, async (tx, ctx) => {
      const kpis: {
        key: string;
        module: ModuleKey;
        label: string;
        value: string | number;
        format: 'number' | 'money';
      }[] = [];
      if (can('crm')) {
        const [r] = await tx
          .select({
            open: sql<number>`count(*) filter (where ${crmLeads.status} = 'open')::int`,
            pipeline: sql<string>`coalesce(sum(${crmLeads.expectedRevenue}) filter (where ${crmLeads.status} = 'open'), 0)`,
          })
          .from(crmLeads)
          .where(eq(crmLeads.tenantId, ctx.tenantId));
        kpis.push({
          key: 'crm.open',
          module: 'crm',
          label: 'Open opportunities',
          value: r.open,
          format: 'number',
        });
        kpis.push({
          key: 'crm.pipeline',
          module: 'crm',
          label: 'Pipeline value',
          value: r.pipeline,
          format: 'money',
        });
      }
      if (can('sales')) {
        const [r] = await tx
          .select({
            quotations: sql<number>`count(*) filter (where ${saleOrders.status} in ('draft', 'sent'))::int`,
            month: sql<string>`coalesce(sum(${saleOrders.amountTotal}) filter (where ${saleOrders.status} = 'confirmed' and ${saleOrders.confirmedAt} >= date_trunc('month', now())), 0)`,
          })
          .from(saleOrders)
          .where(eq(saleOrders.tenantId, ctx.tenantId));
        kpis.push({
          key: 'sales.quotations',
          module: 'sales',
          label: 'Open quotations',
          value: r.quotations,
          format: 'number',
        });
        kpis.push({
          key: 'sales.month',
          module: 'sales',
          label: 'Sales this month',
          value: r.month,
          format: 'money',
        });
      }
      if (can('inventory')) {
        const [r] = await tx
          .select({ ready: sql<number>`count(*)::int` })
          .from(stockPickings)
          .where(and(eq(stockPickings.tenantId, ctx.tenantId), eq(stockPickings.status, 'ready')));
        kpis.push({
          key: 'inventory.ready',
          module: 'inventory',
          label: 'Transfers to process',
          value: r.ready,
          format: 'number',
        });
      }
      if (can('purchase')) {
        const [r] = await tx
          .select({ toReceive: sql<number>`count(*)::int` })
          .from(purchaseOrders)
          .where(and(eq(purchaseOrders.tenantId, ctx.tenantId), eq(purchaseOrders.receiptStatus, 'pending')));
        kpis.push({
          key: 'purchase.receive',
          module: 'purchase',
          label: 'Orders to receive',
          value: r.toReceive,
          format: 'number',
        });
      }
      if (can('accounting')) {
        const [r] = await tx
          .select({
            receivable: sql<string>`coalesce(sum(${invoices.amountTotal} - ${invoices.amountPaid}) filter (where ${invoices.kind} = 'out_invoice'), 0)`,
            payable: sql<string>`coalesce(sum(${invoices.amountTotal} - ${invoices.amountPaid}) filter (where ${invoices.kind} = 'in_invoice'), 0)`,
          })
          .from(invoices)
          .where(and(eq(invoices.tenantId, ctx.tenantId), eq(invoices.status, 'posted')));
        kpis.push({
          key: 'accounting.receivable',
          module: 'accounting',
          label: 'Customers owe you',
          value: r.receivable,
          format: 'money',
        });
        kpis.push({
          key: 'accounting.payable',
          module: 'accounting',
          label: 'You owe vendors',
          value: r.payable,
          format: 'money',
        });
      }
      const recent = await tx
        .select({
          id: auditLogs.id,
          summary: auditLogs.summary,
          action: auditLogs.action,
          entity: auditLogs.entity,
          createdAt: auditLogs.createdAt,
          userName: users.name,
        })
        .from(auditLogs)
        .leftJoin(users, eq(users.id, auditLogs.userId))
        .where(and(eq(auditLogs.tenantId, ctx.tenantId), sql`${auditLogs.summary} is not null`))
        .orderBy(desc(auditLogs.createdAt))
        .limit(8);
      return { kpis, recent };
    });
  });

  app.get('/audit-logs', { preHandler: requirePermission('settings.manage') }, async (req) => {
    const { limit } = z
      .object({ limit: z.coerce.number().int().min(1).max(200).default(50) })
      .parse(req.query);
    return inTenant(req, async (tx, ctx) => ({
      items: await tx
        .select({
          id: auditLogs.id,
          action: auditLogs.action,
          entity: auditLogs.entity,
          entityId: auditLogs.entityId,
          summary: auditLogs.summary,
          createdAt: auditLogs.createdAt,
          userName: users.name,
        })
        .from(auditLogs)
        .leftJoin(users, eq(users.id, auditLogs.userId))
        .where(eq(auditLogs.tenantId, ctx.tenantId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(limit),
    }));
  });
}
