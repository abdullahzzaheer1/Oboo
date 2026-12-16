/** Employees: the team directory. Everyone may read it; managers and admins change it. */
import { employeeSchema } from '@oboo/shared';
import { and, asc, eq, ilike, isNotNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { hrEmployees } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { notFound } from '../../core/errors';
import { audit, changedFields, likePattern, listQuery, parseId, parsePatch } from '../../core/helpers';
import { inTenant } from '../../core/tenancy';
import type { ServerModule } from '../types';

const employeeQuery = listQuery.extend({
  status: z.enum(['active', 'left']).default('active'),
  department: z.string().trim().max(80).optional(),
});

export const hrModule: ServerModule = {
  key: 'hr',
  requires: ['hr'],
  routes(app) {
    app.get('/hr/employees', { preHandler: requirePermission('hr.read') }, async (req) => {
      const q = employeeQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const mine = eq(hrEmployees.tenantId, ctx.tenantId);
        const where: SQL[] = [mine, eq(hrEmployees.status, q.status)];
        if (q.department) where.push(eq(hrEmployees.department, q.department));
        if (q.search)
          where.push(
            or(
              ilike(hrEmployees.name, likePattern(q.search)),
              ilike(hrEmployees.jobTitle, likePattern(q.search)),
              ilike(hrEmployees.email, likePattern(q.search)),
              ilike(hrEmployees.phone, likePattern(q.search)),
            )!,
          );
        const items = await tx
          .select()
          .from(hrEmployees)
          .where(and(...where))
          .orderBy(asc(hrEmployees.name))
          .limit(q.limit)
          .offset(q.offset);
        const [counts] = await tx
          .select({
            active: sql<number>`(count(*) filter (where ${hrEmployees.status} = 'active'))::int`,
            left: sql<number>`(count(*) filter (where ${hrEmployees.status} = 'left'))::int`,
          })
          .from(hrEmployees)
          .where(mine);
        const departments = await tx
          .selectDistinct({ name: hrEmployees.department })
          .from(hrEmployees)
          .where(and(mine, isNotNull(hrEmployees.department)))
          .orderBy(asc(hrEmployees.department));
        return { items, counts, departments: departments.map((d) => d.name!) };
      });
    });

    app.post('/hr/employees', { preHandler: requirePermission('hr.write') }, async (req, reply) => {
      const input = employeeSchema.parse(req.body);
      const employee = await inTenant(req, async (tx, ctx) => {
        const [row] = await tx
          .insert(hrEmployees)
          .values({ ...input, tenantId: ctx.tenantId })
          .returning();
        await audit(tx, ctx, {
          action: 'create',
          entity: 'employee',
          entityId: row.id,
          summary: `${row.name} joined the team`,
        });
        return row;
      });
      return reply.status(201).send(employee);
    });

    app.patch('/hr/employees/:id', { preHandler: requirePermission('hr.write') }, async (req) => {
      const id = parseId(req);
      const input = parsePatch(employeeSchema, req.body);
      return inTenant(req, async (tx, ctx) => {
        const mine = and(eq(hrEmployees.tenantId, ctx.tenantId), eq(hrEmployees.id, id));
        const [before] = await tx.select().from(hrEmployees).where(mine);
        if (!before) throw notFound('Employee');
        const [row] = await tx.update(hrEmployees).set(input).where(mine).returning();
        const changes = changedFields(before, row, input);
        if (Object.keys(changes).length)
          await audit(tx, ctx, {
            action: 'update',
            entity: 'employee',
            entityId: id,
            summary:
              row.status === 'left' && before.status !== 'left' ? `${row.name} left the team` : undefined,
            changes,
          });
        return row;
      });
    });
  },
};
