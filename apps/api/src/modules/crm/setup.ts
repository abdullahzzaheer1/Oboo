/**
 * The CRM as each company sets it up: its stages, the fields on a deal, its tags, sources and lost reasons.
 * Nothing typed on a deal is lost when the setup changes: a field taken off the form is kept, hidden.
 */
import { randomUUID } from 'node:crypto';
import {
  checkCrmValue,
  CRM_CORE_LABELS,
  CRM_FIELD_KINDS,
  CRM_LIMITS,
  CRM_TEMPLATES,
  crmTemplateFor,
  isBuiltinField,
  isEmptyValue,
  isPresetField,
  knownField,
  templateFields,
  type CrmField,
  type CrmFieldKind,
  type CrmSetupInput,
  type CrmTemplateKey,
  type CrmValue,
  type LeadInput,
} from '@oboo/shared';
import { and, asc, count, eq, max, sql } from 'drizzle-orm';
import type { Tx } from '../../db/client';
import { crmLeads, crmSetups, crmStages, tenants } from '../../db/schema';
import { badRequest } from '../../core/errors';
import { audit } from '../../core/helpers';
import type { TenantCtx } from '../../core/tenancy';

export interface Setup {
  template: string;
  fields: CrmField[];
  tags: string[];
  sources: string[];
  lostReasons: string[];
}

/** Won always comes last, also when the company added stages after it was set up. */
export const stageOrder = () => [asc(crmStages.isWon), asc(crmStages.sequence), asc(crmStages.createdAt)];

export function templateSetup(key: CrmTemplateKey): Setup {
  const t = CRM_TEMPLATES[key];
  return {
    template: key,
    fields: templateFields(key),
    tags: [...t.tags],
    sources: [...t.sources],
    lostReasons: [...t.lostReasons],
  };
}

/** A company that has not saved a setup yet works with the general one. */
export async function loadSetup(tx: Tx, ctx: TenantCtx): Promise<Setup> {
  const [row] = await tx.select().from(crmSetups).where(eq(crmSetups.tenantId, ctx.tenantId));
  if (!row) return templateSetup('general');
  const { template, fields, tags, sources, lostReasons } = row;
  return { template, fields, tags, sources, lostReasons };
}

/** Run when CRM is installed: the ready setup for the business type picked at sign-up. */
export async function installSetup(tx: Tx, ctx: TenantCtx) {
  const [hasStage] = await tx
    .select({ id: crmStages.id })
    .from(crmStages)
    .where(eq(crmStages.tenantId, ctx.tenantId))
    .limit(1);
  const [hasSetup] = await tx
    .select({ id: crmSetups.tenantId })
    .from(crmSetups)
    .where(eq(crmSetups.tenantId, ctx.tenantId));
  if (hasStage && hasSetup) return;
  const [tenant] = await tx
    .select({ industry: tenants.industry })
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId));
  // Stages from before setups existed stay. Their fields are the general ones.
  const key = hasStage ? 'general' : crmTemplateFor(tenant?.industry);
  if (!hasStage) {
    const names = CRM_TEMPLATES[key].stages as readonly string[];
    await tx
      .insert(crmStages)
      .values([
        ...names.map((name, i) => ({ tenantId: ctx.tenantId, name, sequence: (i + 1) * 10, isWon: false })),
        { tenantId: ctx.tenantId, name: 'Won', sequence: (names.length + 1) * 10, isWon: true },
      ]);
  }
  if (!hasSetup) await tx.insert(crmSetups).values({ tenantId: ctx.tenantId, ...templateSetup(key) });
}

const lower = (s: string) => s.toLowerCase();

/** Checks the fields the setup page sends, and keeps the ones it left out hidden. */
function buildFields(before: CrmField[], input: CrmSetupInput['fields']): CrmField[] {
  const saved = new Map(before.map((f) => [f.key, f]));
  const keys = new Set<string>();
  const labels = new Set(CRM_CORE_LABELS.map(lower));
  const fields: CrmField[] = [];
  for (const f of input) {
    const known = f.key ? knownField(f.key) : null;
    const old = f.key ? saved.get(f.key) : undefined;
    let key = f.key;
    let { label, kind } = f as { label: string; kind: string };
    let options = (f.options ?? []).map((o) => o.trim());
    if (key && isBuiltinField(key)) {
      ({ label, kind } = known!);
      options = [];
    } else if (key && (old || isPresetField(key))) {
      const was = old?.kind ?? known!.kind;
      if (kind !== was)
        throw badRequest(
          `You can't change what kind of field ${old?.label ?? label} is. Make a new field instead.`,
        );
    } else if (key) {
      throw badRequest(`There is no field called ${key}`);
    } else {
      if (!CRM_FIELD_KINDS.includes(kind as CrmFieldKind))
        throw badRequest(`Pick what kind of field ${label} is`);
      key = `c_${randomUUID().replace(/-/g, '').slice(0, 10)}`;
    }
    if (keys.has(key)) throw badRequest(`${label} is on the form twice`);
    keys.add(key);
    if (labels.has(lower(label))) throw badRequest(`There is already a field called ${label}`);
    labels.add(lower(label));
    if (kind === 'list') {
      if (options.length < 2) throw badRequest(`Give ${label} at least 2 choices`);
      if (new Set(options.map(lower)).size !== options.length)
        throw badRequest(`${label} has a choice twice`);
    } else if (!isBuiltinField(key)) options = [];
    fields.push({
      key,
      label,
      kind: kind as CrmField['kind'],
      options,
      onCard: !!f.onCard,
      required: !!f.required,
      active: true,
    });
  }
  if (fields.filter((f) => f.onCard).length > CRM_LIMITS.onCard)
    throw badRequest(`A card shows up to ${CRM_LIMITS.onCard} fields`);
  // Fields taken off the form stay, hidden, with what was typed in them.
  for (const old of before)
    if (!keys.has(old.key) && !isBuiltinField(old.key))
      fields.push({ ...old, onCard: false, required: false, active: false });
  return fields;
}

async function openStages(tx: Tx, ctx: TenantCtx) {
  return tx
    .select()
    .from(crmStages)
    .where(and(eq(crmStages.tenantId, ctx.tenantId), eq(crmStages.isWon, false)))
    .orderBy(...stageOrder());
}

/** Deals in a stage, also won and lost ones. */
async function dealsIn(tx: Tx, ctx: TenantCtx, stageId: string) {
  const [row] = await tx
    .select({ n: count() })
    .from(crmLeads)
    .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.stageId, stageId)));
  return row.n;
}

/** Takes a stage away. Its deals go to the end of `to` first. */
async function dropStage(
  tx: Tx,
  ctx: TenantCtx,
  stage: { id: string; name: string },
  to: string | undefined,
) {
  const n = await dealsIn(tx, ctx, stage.id);
  if (n) {
    if (!to || to === stage.id)
      throw badRequest(`Say where the ${n === 1 ? 'deal' : `${n} deals`} of ${stage.name} should go`);
    const [{ last }] = await tx
      .select({ last: max(crmLeads.position) })
      .from(crmLeads)
      .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.stageId, to)));
    await tx
      .update(crmLeads)
      .set({ stageId: to, position: sql`${crmLeads.position} + ${(last ?? -1) + 1}` })
      .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.stageId, stage.id)));
  }
  await tx.delete(crmStages).where(and(eq(crmStages.tenantId, ctx.tenantId), eq(crmStages.id, stage.id)));
  return n;
}

function checkNames(names: string[]) {
  const seen = new Set<string>();
  for (const name of names) {
    if (lower(name) === 'won') throw badRequest('Won is already the last stage');
    if (seen.has(lower(name))) throw badRequest(`There are two stages called ${name}`);
    seen.add(lower(name));
  }
}

/** Saves the whole setup at once: what the setup page sends. */
export async function saveSetup(
  tx: Tx,
  ctx: TenantCtx,
  input: CrmSetupInput & { moves: Record<string, string> },
) {
  const before = await loadSetup(tx, ctx);
  const fields = buildFields(before.fields, input.fields);
  checkNames(input.stages.map((s) => s.name));

  const open = await openStages(tx, ctx);
  const byId = new Map(open.map((s) => [s.id, s]));
  const kept = new Set<string>();
  for (const s of input.stages) {
    if (!s.id) continue;
    if (!byId.has(s.id) || kept.has(s.id))
      throw badRequest('That stage is not there any more. Load the page again.');
    kept.add(s.id);
  }
  for (const stage of open.filter((s) => !kept.has(s.id))) {
    const to = input.moves[stage.id];
    if (to && !kept.has(to)) throw badRequest(`Deals can only move to a stage that stays`);
    await dropStage(tx, ctx, stage, to);
  }
  for (const [i, s] of input.stages.entries()) {
    const sequence = (i + 1) * 10;
    if (s.id)
      await tx
        .update(crmStages)
        .set({ name: s.name, sequence })
        .where(and(eq(crmStages.tenantId, ctx.tenantId), eq(crmStages.id, s.id)));
    else await tx.insert(crmStages).values({ tenantId: ctx.tenantId, name: s.name, sequence, isWon: false });
  }

  const row = {
    template: input.template,
    fields,
    tags: input.tags,
    sources: input.sources,
    lostReasons: input.lostReasons,
    updatedBy: ctx.userId,
  };
  await tx
    .insert(crmSetups)
    .values({ tenantId: ctx.tenantId, ...row })
    .onConflictDoUpdate({ target: crmSetups.tenantId, set: { ...row, updatedAt: new Date() } });
  await audit(tx, ctx, {
    action: 'update',
    entity: 'crm_setup',
    entityId: ctx.tenantId,
    summary: 'CRM setup changed',
  });
}

// ---------- stages, one change at a time (from the board) ----------

export async function addStage(tx: Tx, ctx: TenantCtx, name: string) {
  const open = await openStages(tx, ctx);
  if (open.length >= CRM_LIMITS.stages)
    throw badRequest(`A board can have up to ${CRM_LIMITS.stages} stages`);
  checkNames([...open.map((s) => s.name), name]);
  const [{ maxSeq }] = await tx
    .select({ maxSeq: max(crmStages.sequence) })
    .from(crmStages)
    .where(eq(crmStages.tenantId, ctx.tenantId));
  const [row] = await tx
    .insert(crmStages)
    .values({ tenantId: ctx.tenantId, name, sequence: (maxSeq ?? 0) + 10, isWon: false })
    .returning();
  return row;
}

export async function renameStage(tx: Tx, ctx: TenantCtx, id: string, name: string) {
  const [stage] = await tx
    .select()
    .from(crmStages)
    .where(and(eq(crmStages.tenantId, ctx.tenantId), eq(crmStages.id, id)));
  if (!stage) throw badRequest('Stage not found');
  if (!stage.isWon)
    checkNames([...(await openStages(tx, ctx)).filter((s) => s.id !== id).map((s) => s.name), name]);
  const [row] = await tx
    .update(crmStages)
    .set({ name })
    .where(and(eq(crmStages.tenantId, ctx.tenantId), eq(crmStages.id, id)))
    .returning();
  return row;
}

export async function orderStages(tx: Tx, ctx: TenantCtx, ids: string[]) {
  const open = await openStages(tx, ctx);
  if (
    ids.length !== open.length ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => open.some((s) => s.id === id))
  )
    throw badRequest('Send every stage before Won once. Load the page again.');
  for (const [i, id] of ids.entries())
    await tx
      .update(crmStages)
      .set({ sequence: (i + 1) * 10 })
      .where(and(eq(crmStages.tenantId, ctx.tenantId), eq(crmStages.id, id)));
}

export async function removeStage(tx: Tx, ctx: TenantCtx, id: string, moveTo: string | undefined) {
  const [stage] = await tx
    .select()
    .from(crmStages)
    .where(and(eq(crmStages.tenantId, ctx.tenantId), eq(crmStages.id, id)));
  if (!stage) throw badRequest('Stage not found');
  if (stage.isWon) throw badRequest("Won can't be taken away. Every board ends with it.");
  const open = await openStages(tx, ctx);
  if (open.length === 1) throw badRequest('Keep at least one stage before Won');
  if (moveTo && !open.some((s) => s.id === moveTo && s.id !== id))
    throw badRequest('Deals can only move to another stage before Won');
  const moved = await dropStage(tx, ctx, stage, moveTo);
  await audit(tx, ctx, {
    action: 'update',
    entity: 'crm_setup',
    entityId: ctx.tenantId,
    summary: `Stage ${stage.name} taken away${moved ? `, its deals moved` : ''}`,
  });
}

// ---------- the values on a deal ----------

type Saved = Pick<
  LeadInput,
  'contactName' | 'email' | 'phone' | 'closingDate' | 'source' | 'probability' | 'priority'
> & {
  tags: string[];
  custom: Record<string, CrmValue>;
};

/**
 * Checks what is sent for a deal against the company's setup. `before` is the saved deal when it changes.
 * Returns the tags and own-field values to save (the own fields are merged with what was saved).
 */
export function checkDeal(setup: Setup, input: Partial<LeadInput>, before?: Saved) {
  const fields = new Map(setup.fields.map((f) => [f.key, f]));
  let custom: Record<string, CrmValue> | undefined;
  if (input.custom !== undefined) {
    custom = { ...(before?.custom ?? {}) };
    for (const [key, raw] of Object.entries(input.custom)) {
      const field = fields.get(key);
      if (!field || isBuiltinField(key)) throw badRequest(`There is no field called ${key}`);
      if (isEmptyValue(raw)) {
        delete custom[key];
        continue;
      }
      if (!field.active) {
        if (before?.custom[key] === raw) continue;
        throw badRequest(`${field.label} is not on the deal form any more`);
      }
      const checked = checkCrmValue(field, raw);
      if ('error' in checked) throw badRequest(checked.error);
      custom[key] = checked.value;
    }
  }
  // Sources and tags come from the company's lists. A deal keeps one that was taken off a list since.
  if (input.source && input.source !== before?.source && !setup.sources.includes(input.source))
    throw badRequest(`Pick a source from the list. ${input.source} is not in it.`);
  let tags: string[] | undefined;
  if (input.tags !== undefined) {
    tags = [...new Set(input.tags)];
    const off = tags.find((tag) => !setup.tags.includes(tag) && !before?.tags.includes(tag));
    if (off) throw badRequest(`Pick tags from the list. ${off} is not in it.`);
  }
  for (const f of setup.fields) {
    if (!f.active || !f.required) continue;
    const builtin = isBuiltinField(f.key);
    const sent = builtin ? f.key in input : !!input.custom && f.key in input.custom;
    // A deal from before the field was made a must is only stopped when it empties the field.
    if (before && !sent) continue;
    const value = builtin
      ? f.key === 'tags'
        ? (tags ?? before?.tags)
        : (input as Record<string, unknown>)[f.key]
      : (custom ?? before?.custom ?? {})[f.key];
    if (isEmptyValue(value)) throw badRequest(`Fill in ${f.label}`);
  }
  return { custom, tags };
}
