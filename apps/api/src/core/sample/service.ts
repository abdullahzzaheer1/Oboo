/**
 * The sample company of one person: opening it, filling it step by step, and removing it again.
 * Platform code on the privileged connection. Every query names the person or the sample it is about, and only a
 * company listed as this person's sample can ever be removed.
 */
import { CORE_MODULES, SAMPLE_NAME, sampleSteps, type ModuleKey, type SampleState } from '@oboo/shared';
import { and, asc, eq, isNull, lt, or, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { queryRows, type Db } from '../../db/client';
import { sampleCompanies, sessions, tenantModules, tenants } from '../../db/schema';
import { createCompany } from '../companies';
import { addDays } from '../helpers';
import { fillerSession, FILLER_AGENT, runStep, STEP_HOURS, StoryClock } from './fill';
import { writeStory } from './story';

export type SampleRow = typeof sampleCompanies.$inferSelect;

export async function findSample(db: Db, userId: string): Promise<SampleRow | undefined> {
  const [row] = await db.select().from(sampleCompanies).where(eq(sampleCompanies.userId, userId));
  return row;
}

/** The row of a company if it is a sample company. */
export async function sampleCompany(db: Db, tenantId: string | null): Promise<SampleRow | undefined> {
  if (!tenantId) return undefined;
  const [row] = await db.select().from(sampleCompanies).where(eq(sampleCompanies.sampleId, tenantId));
  return row;
}

const isBusy = (row: SampleRow) => !!row.busyUntil && row.busyUntil.getTime() > Date.now();

async function enabledModules(db: Db, tenantId: string) {
  const rows = await db
    .select({ key: tenantModules.moduleKey })
    .from(tenantModules)
    .where(and(eq(tenantModules.tenantId, tenantId), eq(tenantModules.enabled, true)))
    .orderBy(asc(tenantModules.position), asc(tenantModules.moduleKey));
  return rows.map((r) => r.key as ModuleKey);
}

export async function sampleState(db: Db, row: SampleRow): Promise<SampleState> {
  const [origin] = await db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, row.originId));
  const steps = sampleSteps(await enabledModules(db, row.sampleId));
  return {
    id: row.sampleId,
    name: SAMPLE_NAME,
    originId: row.originId,
    originName: origin?.name ?? '',
    steps: steps.map(({ key, label }) => ({ key, label })),
    done: Math.min(row.stepsDone, steps.length),
    ready: !!row.readyAt,
    busy: isBusy(row),
  };
}

/** A time zone the database knows. A company with an odd one works in UTC, as its home screen does. */
async function knownZone(db: Db, zone: string | undefined) {
  if (!zone) return 'UTC';
  try {
    await db.execute(sql`select now() at time zone ${zone}`);
    return zone;
  } catch {
    return 'UTC';
  }
}

/** The day the sample was opened, in its time zone: the story ends on it, also when filling goes past midnight. */
async function storyToday(db: Db, row: SampleRow, zone: string) {
  const [r] = await queryRows<{ today: string }>(
    db,
    sql`select to_char(${row.createdAt.toISOString()}::timestamptz at time zone ${zone}, 'YYYY-MM-DD') as today`,
  );
  return r.today;
}

async function sampleSettings(db: Db, sampleId: string) {
  const [row] = await db.select({ settings: tenants.settings }).from(tenants).where(eq(tenants.id, sampleId));
  return row?.settings ?? {};
}

/**
 * Removes a sample company with everything in it. Its posted journal entries may go only here: the setting makes
 * the database allow it for this one company, in this one transaction.
 */
export async function removeSample(db: Db, row: SampleRow) {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('oboo.removing_tenant', ${row.sampleId}, true)`);
    // A step that is still running stops: its session goes. The person's own sessions go back home.
    await tx
      .delete(sessions)
      .where(and(eq(sessions.tenantId, row.sampleId), eq(sessions.userAgent, FILLER_AGENT)));
    await tx
      .update(sessions)
      .set({ tenantId: row.originId })
      .where(and(eq(sessions.userId, row.userId), eq(sessions.tenantId, row.sampleId)));
    await tx.execute(
      sql`delete from tenants where id = ${row.sampleId} and exists (
            select 1 from sample_companies s where s.sample_id = tenants.id and s.user_id = ${row.userId})`,
    );
  });
}

/** Makes the sample company with the apps of the company it is opened from. Filling it comes after. */
export async function openSample(app: FastifyInstance, userId: string, originId: string) {
  const db = app.db;
  const [origin] = await db
    .select({ settings: tenants.settings })
    .from(tenants)
    .where(eq(tenants.id, originId));
  const { currency, country, timezone, fiscalYearStartMonth } = origin.settings;
  const sampleId = await db.transaction(async (tx) => {
    const id = await createCompany(tx, {
      name: SAMPLE_NAME,
      settings: { currency, country, timezone, fiscalYearStartMonth },
      ownerId: userId,
    });
    await tx.insert(sampleCompanies).values({ sampleId: id, originId, userId });
    return id;
  });
  const row = (await findSample(db, userId))!;
  const modules = (await enabledModules(db, originId)).filter((key) => !CORE_MODULES.includes(key));
  const filler = await fillerSession(app, userId, sampleId);
  try {
    const zone = await knownZone(db, timezone);
    const today = await storyToday(db, row, zone);
    const clock = await StoryClock.start(db, sampleId, today, zone, 8);
    // A shop that sells what it makes: the shop CRM, then its own stages.
    await clock.at(addDays(today, -380), () =>
      filler.api.post('/api/v1/setup', { industry: 'retail', modules, company: {} }),
    );
    await clock.flush();
  } catch (error) {
    await filler.end();
    await removeSample(db, row);
    throw error;
  }
  await filler.end();
  return row;
}

/** Does the next step of filling. Two requests never fill at once: the first one takes the sample for a while. */
export async function fillNext(app: FastifyInstance, userId: string): Promise<SampleState | null> {
  const db = app.db;
  const [row] = await db
    .update(sampleCompanies)
    .set({ busyUntil: sql`now() + interval '5 minutes'` })
    .where(
      and(
        eq(sampleCompanies.userId, userId),
        isNull(sampleCompanies.readyAt),
        or(isNull(sampleCompanies.busyUntil), lt(sampleCompanies.busyUntil, sql`now()`)),
      ),
    )
    .returning();
  if (!row) {
    const now = await findSample(db, userId);
    return now ? sampleState(db, now) : null;
  }
  const modules = await enabledModules(db, row.sampleId);
  const steps = sampleSteps(modules);
  const step = steps[row.stepsDone];
  if (step) {
    const settings = await sampleSettings(db, row.sampleId);
    const zone = await knownZone(db, settings.timezone);
    const today = await storyToday(db, row, zone);
    const story = writeStory({ today, currency: settings.currency, country: settings.country, modules });
    const filler = await fillerSession(app, userId, row.sampleId);
    try {
      const clock = await StoryClock.start(db, row.sampleId, today, zone, STEP_HOURS[step.key]);
      await runStep(step.key, {
        db,
        api: filler.api,
        sampleId: row.sampleId,
        story,
        modules: new Set(modules),
        clock,
      });
    } catch (error) {
      await filler.end();
      // Half a step can't be done again: the sample goes, and opening it again starts afresh.
      await removeSample(db, row);
      throw error;
    }
    await filler.end();
  }
  const done = row.stepsDone + (step ? 1 : 0);
  const [after] = await db
    .update(sampleCompanies)
    .set({ stepsDone: done, busyUntil: null, readyAt: done >= steps.length ? new Date() : null })
    .where(eq(sampleCompanies.sampleId, row.sampleId))
    .returning();
  return sampleState(db, after);
}
