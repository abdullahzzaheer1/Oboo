/**
 * Notes and follow-ups on any record. Reading needs the read permission of the app that the record belongs
 * to, writing needs its write permission, and that app has to be installed.
 */
import {
  followUpSchema,
  hasPermission,
  noteSchema,
  RECORD_APP,
  RECORD_TYPES,
  type RecordType,
} from '@oboo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requireAuth, requireModules, requireTenant } from './auth/guards';
import { forbidden } from './errors';
import { parseId, parsePatch } from './helpers';
import {
  addNote,
  assertRecord,
  changeFollowUp,
  finishFollowUp,
  getFollowUp,
  getNote,
  myFollowUps,
  planFollowUp,
  recordNotes,
  removeFollowUp,
  removeNote,
} from './records';
import { inTenant } from './tenancy';

const recordParams = z.object({ entity: z.enum(RECORD_TYPES), id: z.uuid() });
const notesQuery = z.object({ limit: z.coerce.number().int().min(1).max(500).default(30) });
const mineQuery = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) });

const can = (req: FastifyRequest, entity: RecordType, action: 'read' | 'write') =>
  hasPermission(req.auth!.permissions, `${RECORD_APP[entity]}.${action}`);

async function allow(req: FastifyRequest, entity: RecordType, action: 'read' | 'write') {
  await requireModules([RECORD_APP[entity]])(req);
  if (!can(req, entity, action))
    throw forbidden(`Your role does not allow "${RECORD_APP[entity]}.${action}"`);
}

export async function recordRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);
  app.addHook('preHandler', requireTenant);

  app.get('/records/:entity/:id/notes', async (req) => {
    const { entity, id } = recordParams.parse(req.params);
    const { limit } = notesQuery.parse(req.query);
    await allow(req, entity, 'read');
    return inTenant(req, async (tx, ctx) => {
      await assertRecord(tx, ctx, entity, id);
      return recordNotes(tx, ctx, entity, id, limit);
    });
  });

  app.post('/records/:entity/:id/notes', async (req, reply) => {
    const { entity, id } = recordParams.parse(req.params);
    const input = noteSchema.parse(req.body);
    await allow(req, entity, 'write');
    const note = await inTenant(req, async (tx, ctx) => {
      await assertRecord(tx, ctx, entity, id);
      return addNote(tx, ctx, entity, id, input);
    });
    return reply.status(201).send(note);
  });

  app.delete('/notes/:id', async (req) => {
    const id = parseId(req);
    return inTenant(req, async (tx, ctx) => {
      const note = await getNote(tx, ctx, id);
      await allow(req, note.entity, 'write');
      if (note.createdBy !== ctx.userId) throw forbidden('Only the person who wrote a note can remove it');
      await removeNote(tx, ctx, id);
      return { ok: true };
    });
  });

  app.post('/records/:entity/:id/follow-ups', async (req, reply) => {
    const { entity, id } = recordParams.parse(req.params);
    const input = followUpSchema.parse(req.body);
    await allow(req, entity, 'write');
    const row = await inTenant(req, async (tx, ctx) => {
      await assertRecord(tx, ctx, entity, id);
      return planFollowUp(tx, ctx, entity, id, input);
    });
    return reply.status(201).send(row);
  });

  app.get('/follow-ups', async (req) => {
    const { limit } = mineQuery.parse(req.query);
    const open = RECORD_TYPES.filter((e) => req.auth!.modules.has(RECORD_APP[e]) && can(req, e, 'read'));
    return inTenant(req, (tx, ctx) => myFollowUps(tx, ctx, open, limit));
  });

  app.patch('/follow-ups/:id', async (req) => {
    const id = parseId(req);
    const input = parsePatch(followUpSchema, req.body);
    return inTenant(req, async (tx, ctx) => {
      const row = await getFollowUp(tx, ctx, id);
      await allow(req, row.entity, 'write');
      await changeFollowUp(tx, ctx, row, input);
      return { ok: true };
    });
  });

  /** Whoever has to do it can also mark it as done, without permission to change the record. */
  for (const [action, done] of [
    ['done', true],
    ['undo', false],
  ] as const) {
    app.post(`/follow-ups/:id/${action}`, async (req) => {
      const id = parseId(req);
      return inTenant(req, async (tx, ctx) => {
        const row = await getFollowUp(tx, ctx, id);
        await allow(req, row.entity, row.assigneeId === ctx.userId ? 'read' : 'write');
        await finishFollowUp(tx, ctx, row, done);
        return { ok: true };
      });
    });
  }

  app.delete('/follow-ups/:id', async (req) => {
    const id = parseId(req);
    return inTenant(req, async (tx, ctx) => {
      const row = await getFollowUp(tx, ctx, id);
      await allow(req, row.entity, 'write');
      await removeFollowUp(tx, ctx, row);
      return { ok: true };
    });
  });
}
