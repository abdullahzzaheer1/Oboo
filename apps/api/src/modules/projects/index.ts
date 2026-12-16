/** Projects: work for a customer or for the company, on a board of tasks (to do, doing, done). */
import { moveTaskSchema, projectSchema, taskSchema } from '@oboo/shared';
import { and, asc, desc, eq, gt, gte, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { Tx } from '../../db/client';
import { partners, projects, projectTasks, users } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { notFound } from '../../core/errors';
import { assertPartner, audit, parseId, parsePatch } from '../../core/helpers';
import { assertMember } from '../../core/people';
import { inTenant, type TenantCtx } from '../../core/tenancy';
import type { ServerModule } from '../types';

const taskParams = z.object({ id: z.uuid() });
const assignee = alias(users, 'assignee');

const taskCount = (stage?: string) =>
  sql<number>`(select count(*)::int from project_tasks t where t.tenant_id = ${projects.tenantId}
    and t.project_id = ${projects.id}${stage ? sql` and t.stage = ${stage}` : sql``})`;

async function getProject(tx: Tx, ctx: TenantCtx, id: string) {
  const [project] = await tx
    .select({ project: projects, partnerName: partners.name })
    .from(projects)
    .leftJoin(partners, eq(partners.id, projects.partnerId))
    .where(and(eq(projects.tenantId, ctx.tenantId), eq(projects.id, id)));
  if (!project) throw notFound('Project');
  const tasks = await tx
    .select({
      id: projectTasks.id,
      title: projectTasks.title,
      stage: projectTasks.stage,
      position: projectTasks.position,
      assigneeId: projectTasks.assigneeId,
      assigneeName: assignee.name,
      dueDate: projectTasks.dueDate,
      doneAt: projectTasks.doneAt,
    })
    .from(projectTasks)
    .leftJoin(assignee, eq(assignee.id, projectTasks.assigneeId))
    .where(and(eq(projectTasks.tenantId, ctx.tenantId), eq(projectTasks.projectId, id)))
    .orderBy(asc(projectTasks.position), asc(projectTasks.createdAt));
  return { ...project.project, partnerName: project.partnerName, tasks };
}

async function lockTask(tx: Tx, ctx: TenantCtx, id: string) {
  const [task] = await tx
    .select()
    .from(projectTasks)
    .where(and(eq(projectTasks.tenantId, ctx.tenantId), eq(projectTasks.id, id)))
    .for('update');
  if (!task) throw notFound('Task');
  return task;
}

/** Puts a task at a place in a column and closes the gaps it leaves behind. */
async function placeTask(
  tx: Tx,
  ctx: TenantCtx,
  task: { id: string; projectId: string; stage: string; position: number },
  stage: string,
  position: number,
) {
  const inProject = and(eq(projectTasks.tenantId, ctx.tenantId), eq(projectTasks.projectId, task.projectId));
  // Out of its old place...
  await tx
    .update(projectTasks)
    .set({ position: sql`${projectTasks.position} - 1` })
    .where(and(inProject, eq(projectTasks.stage, task.stage), gt(projectTasks.position, task.position)));
  // ...and into the new one, never past the end of the column.
  const [{ n }] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(projectTasks)
    .where(and(inProject, eq(projectTasks.stage, stage), ne(projectTasks.id, task.id)));
  const at = Math.min(position, n);
  await tx
    .update(projectTasks)
    .set({ position: sql`${projectTasks.position} + 1` })
    .where(
      and(
        inProject,
        eq(projectTasks.stage, stage),
        gte(projectTasks.position, at),
        ne(projectTasks.id, task.id),
      ),
    );
  return at;
}

export const projectsModule: ServerModule = {
  key: 'projects',
  requires: ['projects'],
  routes(app) {
    app.get('/projects', { preHandler: requirePermission('projects.read') }, async (req) =>
      inTenant(req, async (tx, ctx) => {
        const items = await tx
          .select({
            id: projects.id,
            name: projects.name,
            partnerId: projects.partnerId,
            partnerName: partners.name,
            deadline: projects.deadline,
            status: projects.status,
            tasks: taskCount(),
            done: taskCount('done'),
          })
          .from(projects)
          .leftJoin(partners, eq(partners.id, projects.partnerId))
          .where(eq(projects.tenantId, ctx.tenantId))
          .orderBy(asc(projects.status), desc(projects.createdAt))
          .limit(200);
        return { items };
      }),
    );

    app.get('/projects/:id', { preHandler: requirePermission('projects.read') }, async (req) =>
      inTenant(req, (tx, ctx) => getProject(tx, ctx, parseId(req))),
    );

    app.post('/projects', { preHandler: requirePermission('projects.write') }, async (req, reply) => {
      const input = projectSchema.parse(req.body);
      const project = await inTenant(req, async (tx, ctx) => {
        if (input.partnerId) await assertPartner(tx, ctx, input.partnerId);
        const [row] = await tx
          .insert(projects)
          .values({ ...input, tenantId: ctx.tenantId, createdBy: ctx.userId })
          .returning({ id: projects.id });
        await audit(tx, ctx, {
          action: 'create',
          entity: 'project',
          entityId: row.id,
          summary: `Project ${input.name} started`,
        });
        return getProject(tx, ctx, row.id);
      });
      return reply.status(201).send(project);
    });

    app.patch('/projects/:id', { preHandler: requirePermission('projects.write') }, async (req) => {
      const id = parseId(req);
      const input = parsePatch(projectSchema, req.body);
      return inTenant(req, async (tx, ctx) => {
        if (input.partnerId) await assertPartner(tx, ctx, input.partnerId);
        const [row] = await tx
          .update(projects)
          .set(input)
          .where(and(eq(projects.tenantId, ctx.tenantId), eq(projects.id, id)))
          .returning({ name: projects.name, status: projects.status });
        if (!row) throw notFound('Project');
        if (input.status)
          await audit(tx, ctx, {
            action: 'update',
            entity: 'project',
            entityId: id,
            summary: `Project ${row.name} ${row.status === 'done' ? 'finished' : 'opened again'}`,
          });
        return getProject(tx, ctx, id);
      });
    });

    app.post(
      '/projects/:id/tasks',
      { preHandler: requirePermission('projects.write') },
      async (req, reply) => {
        const id = parseId(req);
        const input = taskSchema.parse(req.body);
        const project = await inTenant(req, async (tx, ctx) => {
          const [project] = await tx
            .select({ id: projects.id })
            .from(projects)
            .where(and(eq(projects.tenantId, ctx.tenantId), eq(projects.id, id)))
            .for('update');
          if (!project) throw notFound('Project');
          await assertMember(tx, ctx, input.assigneeId);
          // A new task goes to the bottom of its column.
          const [{ n }] = await tx
            .select({ n: sql<number>`count(*)::int` })
            .from(projectTasks)
            .where(
              and(
                eq(projectTasks.tenantId, ctx.tenantId),
                eq(projectTasks.projectId, id),
                eq(projectTasks.stage, input.stage),
              ),
            );
          await tx.insert(projectTasks).values({
            ...input,
            tenantId: ctx.tenantId,
            projectId: id,
            position: n,
            doneAt: input.stage === 'done' ? new Date() : null,
          });
          return getProject(tx, ctx, id);
        });
        return reply.status(201).send(project);
      },
    );

    app.patch('/projects/tasks/:id', { preHandler: requirePermission('projects.write') }, async (req) => {
      const { id } = taskParams.parse(req.params);
      const input = parsePatch(taskSchema, req.body);
      return inTenant(req, async (tx, ctx) => {
        const task = await lockTask(tx, ctx, id);
        if (input.assigneeId) await assertMember(tx, ctx, input.assigneeId);
        const { stage, ...rest } = input;
        const moved = stage && stage !== task.stage;
        const position = moved
          ? await placeTask(tx, ctx, task, stage, Number.MAX_SAFE_INTEGER)
          : task.position;
        await tx
          .update(projectTasks)
          .set({
            ...rest,
            ...(moved && { stage, position, doneAt: stage === 'done' ? new Date() : null }),
          })
          .where(eq(projectTasks.id, id));
        return getProject(tx, ctx, task.projectId);
      });
    });

    /** Dragging a task on the board, to another column or another place in the same one. */
    app.post('/projects/tasks/:id/move', { preHandler: requirePermission('projects.write') }, async (req) => {
      const { id } = taskParams.parse(req.params);
      const input = moveTaskSchema.parse(req.body);
      return inTenant(req, async (tx, ctx) => {
        const task = await lockTask(tx, ctx, id);
        const position = await placeTask(tx, ctx, task, input.stage, input.position);
        await tx
          .update(projectTasks)
          .set({
            stage: input.stage,
            position,
            ...(input.stage !== task.stage && { doneAt: input.stage === 'done' ? new Date() : null }),
          })
          .where(eq(projectTasks.id, id));
        return getProject(tx, ctx, task.projectId);
      });
    });

    app.delete('/projects/tasks/:id', { preHandler: requirePermission('projects.write') }, async (req) => {
      const { id } = taskParams.parse(req.params);
      return inTenant(req, async (tx, ctx) => {
        const task = await lockTask(tx, ctx, id);
        await tx.delete(projectTasks).where(eq(projectTasks.id, id));
        await tx
          .update(projectTasks)
          .set({ position: sql`${projectTasks.position} - 1` })
          .where(
            and(
              eq(projectTasks.tenantId, ctx.tenantId),
              eq(projectTasks.projectId, task.projectId),
              eq(projectTasks.stage, task.stage),
              gt(projectTasks.position, task.position),
            ),
          );
        return getProject(tx, ctx, task.projectId);
      });
    });
  },
};
