/**
 * The sample company: open it, fill it one step at a time while a window ticks the steps off, and remove it.
 * Only owners and admins open one. It belongs to the person who opened it: nobody else is ever a member.
 */
import { hasPermission, SAMPLE_PERMISSION } from '@oboo/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { sessions } from '../../db/schema';
import { buildMe } from '../auth/me';
import { requireAuth, requireTenant } from '../auth/guards';
import { AppError, conflict, forbidden, notFound } from '../errors';
import { fillNext, findSample, openSample, removeSample, sampleCompany, sampleState } from './service';

const failed = () =>
  new AppError(
    500,
    'sample_failed',
    'The sample shop could not be filled. Nothing else was changed. Try again.',
  );

export async function sampleRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  /** Opens the sample company, or gives the one this person has. Starts again if filling it stopped halfway. */
  app.post('/sample', { preHandler: requireTenant }, async (req) => {
    const { userId, tenantId, permissions } = req.auth!;
    if (!hasPermission(permissions, SAMPLE_PERMISSION))
      throw forbidden('Only owners and admins can open the sample shop');
    if (await sampleCompany(app.db, tenantId)) throw conflict('You are in the sample shop already');
    const existing = await findSample(app.db, userId);
    if (existing) {
      const state = await sampleState(app.db, existing);
      if (state.ready || state.busy) return state;
      await removeSample(app.db, existing);
    }
    try {
      return await sampleState(app.db, await openSample(app, userId, tenantId!));
    } catch (error) {
      req.log.error({ err: error }, 'opening the sample company failed');
      throw failed();
    }
  });

  /** Fills the next step. The window calls it until the sample is ready. */
  app.post('/sample/next', async (req) => {
    try {
      const state = await fillNext(app, req.auth!.userId);
      if (!state) throw notFound('Sample shop');
      return state;
    } catch (error) {
      if (error instanceof AppError) throw error;
      req.log.error({ err: error }, 'filling the sample company failed');
      throw failed();
    }
  });

  /** Removes the sample company and everything in it. Whoever was in it is back in their own company. */
  app.post('/sample/remove', async (req) => {
    const { userId, sessionId } = req.auth!;
    const row = await findSample(app.db, userId);
    if (!row) throw notFound('Sample shop');
    const state = await sampleState(app.db, row);
    if (!state.ready && state.busy) throw conflict('The sample shop is being filled. Try again in a moment.');
    await removeSample(app.db, row);
    const [session] = await app.db
      .select({ tenantId: sessions.tenantId })
      .from(sessions)
      .where(eq(sessions.id, sessionId));
    return buildMe(app.db, userId, session?.tenantId ?? null);
  });
}
