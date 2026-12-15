/**
 * Set up your CRM: pick the business, then drag the stages, the fields of a deal, the tags, sources and lost
 * reasons until the CRM fits. Nothing changes until Save. Only the owner and admins come here.
 */
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  horizontalListSortingStrategy,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  CRM_BUILTIN_FIELDS,
  CRM_CORE_LABELS,
  CRM_FIELD_KINDS,
  CRM_KIND_NAMES,
  CRM_LIMITS,
  CRM_PRESET_FIELDS,
  CRM_TEMPLATE_KEYS,
  CRM_TEMPLATES,
  isBuiltinField,
  isPresetField,
  templateFields,
  type CrmField,
  type CrmFieldKind,
  type CrmTemplateKey,
} from '@oboo/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Briefcase,
  Building2,
  Check,
  Factory,
  GripVertical,
  House,
  Plus,
  Shirt,
  Sparkles,
  Truck,
  UtensilsCrossed,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Navigate } from 'react-router';
import { Band } from '../../components/screens/Band';
import { Failed } from '../../components/screens/RecordPage';
import { Button, cx, Input, PageLoader, Select } from '../../components/ui';
import { useToast } from '../../components/toast';
import { api } from '../../lib/api';
import { addDays, localToday, plural, roundMoney } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import type { CrmSetup } from '../../lib/types';
import { CardFields, CHANGED, useSetup } from './deal';

// ---------- the draft: what is on screen until it is saved ----------

interface DraftStage {
  /** The id for dragging: the saved id, or one made up for a new stage. */
  ref: string;
  id?: string;
  name: string;
  deals: number;
}
interface DraftField {
  ref: string;
  /** Missing for a field made now. */
  key?: string;
  label: string;
  kind: CrmField['kind'];
  options: string[];
  onCard: boolean;
  required: boolean;
}
interface Draft {
  template: string;
  stages: DraftStage[];
  fields: DraftField[];
  tags: string[];
  sources: string[];
  lostReasons: string[];
  /** Where the deals of a saved stage that was taken away go. */
  moves: Record<string, string>;
}

let made = 0;
const newRef = () => `new-${++made}`;

const toDraftField = (f: CrmField): DraftField => ({
  ref: f.key,
  key: f.key,
  label: f.label,
  kind: f.kind,
  options: f.options,
  onCard: f.onCard,
  required: f.required,
});

const draftOf = (setup: CrmSetup): Draft => ({
  template: setup.template,
  stages: setup.stages
    .filter((s) => !s.isWon)
    .map((s) => ({ ref: s.id, id: s.id, name: s.name, deals: s.deals })),
  fields: setup.fields.filter((f) => f.active).map(toDraftField),
  tags: setup.tags,
  sources: setup.sources,
  lostReasons: setup.lostReasons,
  moves: {},
});

/**
 * A ready setup in place of the draft. The stages that are there keep their deals: the first ones get the
 * new names, and the ones left over are taken away (their deals are moved, see Moves).
 */
function fromTemplate(draft: Draft, key: CrmTemplateKey): Draft {
  const t = CRM_TEMPLATES[key];
  const names = t.stages as readonly string[];
  return {
    template: key,
    stages: names.map((name, i) =>
      draft.stages[i] ? { ...draft.stages[i], name } : { ref: newRef(), name, deals: 0 },
    ),
    fields: templateFields(key).map(toDraftField),
    tags: [...t.tags],
    sources: [...t.sources],
    lostReasons: [...t.lostReasons],
    moves: {},
  };
}

/** Saved stages with deals that the draft took away. */
const takenAway = (draft: Draft, setup: CrmSetup) =>
  setup.stages.filter((s) => !s.isWon && s.deals > 0 && !draft.stages.some((d) => d.id === s.id));

const bodyOf = (draft: Draft, setup: CrmSetup) => {
  const kept = draft.stages.filter((s) => s.id);
  return {
    template: draft.template,
    stages: draft.stages.map(({ id, name }) => ({ id, name: name.trim() })),
    moves: Object.fromEntries(
      takenAway(draft, setup).map((s) => [s.id, draft.moves[s.id] ?? kept[0]?.id ?? '']),
    ),
    fields: draft.fields.map(({ key, label, kind, options, onCard, required }) => ({
      key,
      label,
      kind,
      options,
      onCard,
      required,
    })),
    tags: draft.tags,
    sources: draft.sources,
    lostReasons: draft.lostReasons,
  };
};

const ICONS: Record<CrmTemplateKey, LucideIcon> = {
  general: Building2,
  shop: Shirt,
  factory: Factory,
  wholesale: Truck,
  services: Briefcase,
  realestate: House,
  events: UtensilsCrossed,
  blank: Sparkles,
};

// ---------- the page ----------

export function CrmSetupPage() {
  const { can } = useSession();
  const setup = useSetup();
  if (!can('crm.setup')) return <Navigate to="/crm" replace />;
  if (setup.isError && !setup.data)
    return <Failed back="/crm" backText="Deals" error={setup.error} retry={setup.refetch} />;
  if (!setup.data) return <PageLoader />;
  return <Editor key={JSON.stringify(setup.data)} setup={setup.data} />;
}

function Editor({ setup }: { setup: CrmSetup }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState(() => draftOf(setup));
  const [history, setHistory] = useState<Draft[]>([]);
  const [typing, setTyping] = useState<string | null>(null);
  /** `what` names a run of typing in one box: the whole run is one step for Undo. */
  const change = (next: Draft, what?: string) => {
    if (!what || what !== typing) setHistory((h) => [...h.slice(-49), draft]);
    setTyping(what ?? null);
    setDraft(next);
  };
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(setup));
  const away = takenAway(draft, setup);
  const kept = draft.stages.filter((s) => s.id);
  const blocked = away.length > 0 && !kept.length;

  const save = useApiMutation(() => api.put<CrmSetup>('/crm/setup', bodyOf(draft, setup)), {
    invalidate: CHANGED,
    success: 'Your CRM is saved. Everyone in your company sees it now.',
    onSuccess: (saved) => queryClient.setQueryData(['crm', 'setup'], saved),
  });
  const undo = () => {
    const last = history.at(-1);
    if (!last) return;
    setHistory(history.slice(0, -1));
    setTyping(null);
    setDraft(last);
  };
  const pickTemplate = (key: CrmTemplateKey) => {
    if (key === draft.template) return;
    change(fromTemplate(draft, key));
    toast(`Ready CRM for ${CRM_TEMPLATES[key].name}. Undo brings back what you had.`, 'info');
  };

  return (
    <>
      <Band
        app="crm"
        title="Set up your CRM"
        news="Pick your business, then drag things until the CRM fits how you sell. Nothing changes until you save."
      />
      <div className="sc-setup">
        <Step
          n={1}
          title="What is your business?"
          hint="Each one comes ready, with its stages, fields and tags."
        >
          <div className="sc-biz" role="group" aria-label="Business">
            {CRM_TEMPLATE_KEYS.map((key) => {
              const Icon = ICONS[key];
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={draft.template === key}
                  onClick={() => pickTemplate(key)}
                >
                  <Icon className="size-6" aria-hidden />
                  <b>{CRM_TEMPLATES[key].name}</b>
                  <span>{CRM_TEMPLATES[key].description}</span>
                </button>
              );
            })}
          </div>
        </Step>

        <Step
          n={2}
          title="The stages a deal goes through"
          hint="Drag a stage by its grip, or use the arrows. Type to rename. Won always comes last."
        >
          <Stages draft={draft} change={change} />
          {away.length > 0 && <Moves draft={draft} change={change} away={away} />}
        </Step>

        <Step
          n={3}
          title="What you write on a deal"
          hint={`Drag a field into your form, or tap it. Pick up to ${CRM_LIMITS.onCard} to show on the cards of the board.`}
        >
          <Fields draft={draft} change={change} setup={setup} />
        </Step>

        <Step
          n={4}
          title="Tags, sources and lost reasons"
          hint="These are the choices on every deal. Drag to change the order."
        >
          <div className="sc-lists">
            {(
              [
                ['tags', 'Tags', 'For example Wedding', 30],
                ['sources', 'Where deals come from', 'For example Instagram', 30],
                ['lostReasons', 'Why deals are lost', 'For example Too expensive', 60],
              ] as const
            ).map(([key, title, example, max]) => (
              <Words
                key={key}
                title={title}
                example={example}
                max={max}
                words={draft[key]}
                onChange={(words) => change({ ...draft, [key]: words })}
              />
            ))}
          </div>
        </Step>
      </div>

      <div className="sc-save sc-setup-save" data-dirty={dirty ? '' : undefined}>
        <span className="mr-auto text-sm text-neutral-700">
          {blocked
            ? 'Keep one of your stages, so the deals have somewhere to go.'
            : dirty
              ? 'Not saved yet'
              : 'Everything is saved'}
        </span>
        <Button
          variant="secondary"
          className="h-11"
          disabled={!history.length || save.isPending}
          onClick={undo}
        >
          Undo
        </Button>
        <Button
          variant="secondary"
          className="h-11"
          disabled={!dirty || save.isPending}
          onClick={() => change(draftOf(setup))}
        >
          Start over
        </Button>
        <Button
          className="h-11"
          loading={save.isPending}
          disabled={!dirty || blocked}
          onClick={() => save.mutate(undefined)}
        >
          Save my CRM
        </Button>
      </div>
    </>
  );
}

const Step = ({
  n,
  title,
  hint,
  children,
}: {
  n: number;
  title: string;
  hint: string;
  children: ReactNode;
}) => (
  <section className="sc-setup-step" aria-labelledby={`step-${n}`}>
    <div className="sc-setup-head">
      <span aria-hidden>{n}</span>
      <div>
        <h2 id={`step-${n}`}>{title}</h2>
        <p>{hint}</p>
      </div>
    </div>
    {children}
  </section>
);

const useSorting = () =>
  useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

/** Moves `ref` within a list after a drag ended over `over`. */
function moved<T extends { ref: string }>(list: T[], { active, over }: DragEndEvent) {
  const from = list.findIndex((x) => x.ref === active.id);
  const to = list.findIndex((x) => x.ref === over?.id);
  return from < 0 || to < 0 || from === to ? null : arrayMove(list, from, to);
}

// ---------- stages ----------

type Change = (next: Draft, what?: string) => void;

function Stages({ draft, change }: { draft: Draft; change: Change }) {
  const sensors = useSorting();
  const { stages } = draft;
  const set = (next: DraftStage[], what?: string) => change({ ...draft, stages: next }, what);
  const shift = (i: number, by: number) => set(arrayMove(stages, i, i + by));
  const freeName = () => {
    const used = new Set(stages.map((s) => s.name.trim().toLowerCase()));
    let name = 'New stage';
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `New stage ${n}`;
    return name;
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={(e) => {
        const next = moved(stages, e);
        if (next) set(next);
      }}
    >
      <div className="sc-stages">
        <SortableContext items={stages.map((s) => s.ref)} strategy={horizontalListSortingStrategy}>
          {stages.map((stage, i) => (
            <StageBox
              key={stage.ref}
              stage={stage}
              first={i === 0}
              last={i === stages.length - 1}
              only={stages.length === 1}
              onRename={(name) =>
                set(
                  stages.map((s) => (s.ref === stage.ref ? { ...s, name } : s)),
                  `stage:${stage.ref}`,
                )
              }
              onShift={(by) => shift(i, by)}
              onRemove={() => set(stages.filter((s) => s.ref !== stage.ref))}
            />
          ))}
        </SortableContext>
        <div className="sc-stage-box sc-won">
          <p>
            <Check className="size-4" aria-hidden /> Won
          </p>
          <span>Always last. Lost deals are kept apart, each with its reason.</span>
        </div>
        <button
          type="button"
          className="sc-add-stage"
          disabled={stages.length >= CRM_LIMITS.stages}
          onClick={() => set([...stages, { ref: newRef(), name: freeName(), deals: 0 }])}
        >
          <Plus className="size-4" aria-hidden />
          Add a stage
        </button>
      </div>
    </DndContext>
  );
}

function StageBox({
  stage,
  first,
  last,
  only,
  onRename,
  onShift,
  onRemove,
}: {
  stage: DraftStage;
  first: boolean;
  last: boolean;
  only: boolean;
  onRename: (name: string) => void;
  onShift: (by: number) => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: stage.ref });
  const name = stage.name || 'this stage';
  return (
    <div
      ref={setNodeRef}
      className={cx('sc-stage-box', isDragging && 'sc-dragging')}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <p>
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="sc-grip"
          {...attributes}
          {...listeners}
          aria-label={`Move stage ${name}`}
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
        <Input
          aria-label="Stage name"
          maxLength={60}
          value={stage.name}
          onChange={(e) => onRename(e.target.value)}
          className={cx('h-10 text-base sm:text-sm', !stage.name.trim() && 'border-rose-500')}
        />
      </p>
      <span>{stage.id ? plural(stage.deals, 'deal') : 'New'}</span>
      <div className="sc-stage-tools">
        <button type="button" aria-label={`Move ${name} left`} disabled={first} onClick={() => onShift(-1)}>
          <ArrowLeft className="size-4" aria-hidden />
        </button>
        <button type="button" aria-label={`Move ${name} right`} disabled={last} onClick={() => onShift(1)}>
          <ArrowRight className="size-4" aria-hidden />
        </button>
        <button type="button" aria-label={`Remove ${name}`} disabled={only} onClick={onRemove}>
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** A saved stage with deals was taken away: say where its deals go. */
function Moves({ draft, change, away }: { draft: Draft; change: Change; away: CrmSetup['stages'] }) {
  const kept = draft.stages.filter((s) => s.id);
  return (
    <div className="sc-moves">
      <p className="font-medium">Deals to move</p>
      {away.map((stage) => (
        <label key={stage.id}>
          <span>
            {stage.name} has {plural(stage.deals, 'deal')}. Move {stage.deals === 1 ? 'it' : 'them'} to
          </span>
          {kept.length ? (
            <Select
              className="h-11 w-auto text-base sm:text-sm"
              value={draft.moves[stage.id] ?? kept[0].id}
              onChange={(e) => change({ ...draft, moves: { ...draft.moves, [stage.id]: e.target.value } })}
            >
              {kept.map((s) => (
                <option key={s.ref} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          ) : (
            <b className="text-rose-700">Keep one of your saved stages first</b>
          )}
        </label>
      ))}
      <p className="text-sm text-neutral-600">
        Won and lost deals of these stages move along, so they stay in your reports.
      </p>
    </div>
  );
}

// ---------- fields ----------

const SHELF = 'shelf:';
const FORM = 'form';

/** Example values, only for the picture of a card and of the form. */
const EXAMPLE: Record<string, string | number | boolean> = {
  size: 'M',
  colour: 'Maroon',
  occasion: 'Wedding',
  budget: 50000,
  product: 'Cotton bags',
  quantity: 1000,
  material: 'Cotton',
  sampleSent: true,
  propertyType: 'House',
  bedrooms: 3,
  city: 'Lahore',
  monthlyQuantity: 200,
  creditDays: 30,
  service: 'Website',
  guests: 150,
  menu: 'Menu B',
};
const DAYS: Record<string, number> = { deliveryDate: 20, visitDate: 3, startDate: 30, eventDate: 60 };

function exampleOf(field: DraftField, i: number): string | number | boolean {
  if (field.key && field.key in EXAMPLE) {
    const v = EXAMPLE[field.key];
    return field.kind === 'list' && !field.options.includes(String(v)) ? (field.options[0] ?? '') : v;
  }
  if (field.key && field.key in DAYS) return addDays(localToday(), DAYS[field.key]);
  return (
    {
      text: 'Some words',
      number: 12,
      money: 5000,
      date: addDays(localToday(), 7 + i),
      list: field.options[0] ?? '',
      yesno: true,
    }[field.kind as CrmFieldKind] ?? ''
  );
}

const asField = (f: DraftField): CrmField => ({ ...f, key: f.key ?? f.ref, active: true });

function Fields({ draft, change, setup }: { draft: Draft; change: Change; setup: CrmSetup }) {
  const toast = useToast();
  const sensors = useSorting();
  const [lifted, setLifted] = useState<string | null>(null);
  const { fields } = draft;
  const set = (next: DraftField[], what?: string) => change({ ...draft, fields: next }, what);
  const onForm = new Set(fields.map((f) => f.key).filter(Boolean));
  const own = setup.fields.filter(
    (f) => !isBuiltinField(f.key) && !isPresetField(f.key) && !onForm.has(f.key),
  );
  const shelf = (key: string): DraftField | null => {
    if (isBuiltinField(key)) {
      const b = CRM_BUILTIN_FIELDS[key];
      return { ref: key, key, label: b.label, kind: b.kind, options: [], onCard: false, required: false };
    }
    if (isPresetField(key)) {
      const p: { label: string; kind: CrmFieldKind; options?: readonly string[] } = CRM_PRESET_FIELDS[key];
      return {
        ref: key,
        key,
        label: p.label,
        kind: p.kind,
        options: [...(p.options ?? [])],
        onCard: false,
        required: false,
      };
    }
    const saved = setup.fields.find((f) => f.key === key);
    return saved ? toDraftField(saved) : null;
  };
  const taken = (label: string) =>
    [...CRM_CORE_LABELS, ...fields.map((f) => f.label)].some(
      (l) => l.toLowerCase() === label.trim().toLowerCase(),
    );
  const add = (field: DraftField | null, at = fields.length) => {
    if (!field) return;
    if (fields.length >= CRM_LIMITS.fields)
      return toast(`A deal can have up to ${CRM_LIMITS.fields} fields`, 'error');
    if (taken(field.label)) return toast(`There is already a field called ${field.label}`, 'error');
    set([...fields.slice(0, at), field, ...fields.slice(at)]);
  };
  const update = (ref: string, patch: Partial<DraftField>) => {
    if (patch.onCard && fields.filter((f) => f.onCard).length >= CRM_LIMITS.onCard)
      return toast(
        `A card shows up to ${CRM_LIMITS.onCard} fields, so it stays easy to read. Switch one off first.`,
        'error',
      );
    set(
      fields.map((f) => (f.ref === ref ? { ...f, ...patch } : f)),
      'label' in patch ? `label:${ref}` : undefined,
    );
  };

  // A field from the shelf lands where it is dropped on the form. A row of the form moves within it.
  const collide: CollisionDetection = (args) =>
    String(args.active.id).startsWith(SHELF) ? pointerWithin(args) : closestCenter(args);
  const onDragEnd = (e: DragEndEvent) => {
    setLifted(null);
    const id = String(e.active.id);
    if (id.startsWith(SHELF)) {
      if (!e.over) return;
      const at = fields.findIndex((f) => f.ref === e.over!.id);
      return add(shelf(id.slice(SHELF.length)), at < 0 ? fields.length : at);
    }
    const next = moved(fields, e);
    if (next) set(next);
  };

  const builtins = Object.keys(CRM_BUILTIN_FIELDS).filter((k) => !onForm.has(k));
  const presets = Object.keys(CRM_PRESET_FIELDS).filter((k) => !onForm.has(k));
  const chip = (key: string, label: string) => (
    <ShelfChip key={key} id={key} label={label} onAdd={() => add(shelf(key))} />
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collide}
      onDragStart={(e) => setLifted(String(e.active.id))}
      onDragCancel={() => setLifted(null)}
      onDragEnd={onDragEnd}
    >
      <div className="sc-fields">
        <div>
          <h3>Fields you can add</h3>
          <p className="sc-addable-name">Everyday</p>
          <div className="sc-addable">
            {builtins.length ? (
              builtins.map((k) => chip(k, CRM_BUILTIN_FIELDS[k as keyof typeof CRM_BUILTIN_FIELDS].label))
            ) : (
              <em>All on your form</em>
            )}
          </div>
          <p className="sc-addable-name">For different trades</p>
          <div className="sc-addable">
            {presets.map((k) => chip(k, CRM_PRESET_FIELDS[k as keyof typeof CRM_PRESET_FIELDS].label))}
          </div>
          {own.length > 0 && (
            <>
              <p className="sc-addable-name">Your own, taken off the form</p>
              <div className="sc-addable">{own.map((f) => chip(f.key, f.label))}</div>
            </>
          )}
          <OwnField
            taken={taken}
            onAdd={(field) => {
              const hidden = own.find(
                (f) => f.label.toLowerCase() === field.label.toLowerCase() && f.kind === field.kind,
              );
              // The same field again brings back what was typed in it.
              add(
                hidden
                  ? { ...toDraftField(hidden), options: field.kind === 'list' ? field.options : [] }
                  : field,
              );
            }}
          />
        </div>
        <FormList fields={fields} set={set} update={update} />
        <Example draft={draft} />
      </div>
      <DragOverlay>
        {lifted?.startsWith(SHELF) && (
          <span className="sc-addable-chip sc-lifted">
            <Plus className="size-4" aria-hidden />
            {shelf(lifted.slice(SHELF.length))?.label}
          </span>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function ShelfChip({ id, label, onAdd }: { id: string; label: string; onAdd: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: SHELF + id });
  return (
    <button
      ref={setNodeRef}
      type="button"
      className={cx('sc-addable-chip', isDragging && 'opacity-40')}
      {...attributes}
      {...listeners}
      // Keyboard and tap add it at the end of the form. The mouse can drag it to its place.
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onAdd();
        }
      }}
      onClick={onAdd}
      aria-label={`Add ${label}`}
      aria-roledescription="field"
    >
      <Plus className="size-4" aria-hidden />
      {label}
    </button>
  );
}

function FormList({
  fields,
  set,
  update,
}: {
  fields: DraftField[];
  set: (next: DraftField[]) => void;
  update: (ref: string, patch: Partial<DraftField>) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: FORM });
  return (
    <div>
      <h3>Your deal form</h3>
      <p className="sc-form-fixed">
        Deal, customer, expected value and who <em>always there</em>
      </p>
      <SortableContext items={fields.map((f) => f.ref)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="sc-form" data-over={isOver ? '' : undefined}>
          {fields.map((field, i) => (
            <FieldRow
              key={field.ref}
              field={field}
              first={i === 0}
              last={i === fields.length - 1}
              onChange={(patch) => update(field.ref, patch)}
              onShift={(by) => set(arrayMove(fields, i, i + by))}
              onRemove={() => set(fields.filter((f) => f.ref !== field.ref))}
            />
          ))}
          {!fields.length && <li className="sc-drophere">Drag fields here</li>}
        </ul>
      </SortableContext>
    </div>
  );
}

function FieldRow({
  field,
  first,
  last,
  onChange,
  onShift,
  onRemove,
}: {
  field: DraftField;
  first: boolean;
  last: boolean;
  onChange: (patch: Partial<DraftField>) => void;
  onShift: (by: number) => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: field.ref });
  const [editing, setEditing] = useState(false);
  const fixed = !!field.key && isBuiltinField(field.key);
  return (
    <li
      ref={setNodeRef}
      className={cx('sc-field-row', isDragging && 'sc-dragging')}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <div className="sc-field-top">
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="sc-grip"
          {...attributes}
          {...listeners}
          aria-label={`Move ${field.label}`}
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
        <span className="sc-field-name">
          {field.label}
          <em>{CRM_KIND_NAMES[field.kind]}</em>
        </span>
        {!fixed && (
          <button
            type="button"
            className="sc-small"
            aria-expanded={editing}
            onClick={() => setEditing(!editing)}
          >
            {editing ? 'Done' : 'Edit'}
          </button>
        )}
      </div>
      {editing && (
        <div className="sc-field-edit">
          <label>
            <span>Name</span>
            <Input
              className="h-10 text-base sm:text-sm"
              maxLength={40}
              value={field.label}
              onChange={(e) => onChange({ label: e.target.value })}
            />
          </label>
          {field.kind === 'list' && (
            <label>
              <span>Choices, split by commas</span>
              <Input
                className="h-10 text-base sm:text-sm"
                defaultValue={field.options.join(', ')}
                onBlur={(e) =>
                  onChange({
                    options: [
                      ...new Set(
                        e.target.value
                          .split(',')
                          .map((o) => o.trim())
                          .filter(Boolean),
                      ),
                    ].slice(0, CRM_LIMITS.options),
                  })
                }
              />
            </label>
          )}
        </div>
      )}
      {field.kind === 'list' && !editing && <p className="sc-field-choices">{field.options.join(', ')}</p>}
      <div className="sc-field-tools">
        <button
          type="button"
          className="sc-toggle"
          aria-pressed={field.onCard}
          onClick={() => onChange({ onCard: !field.onCard })}
        >
          On card
        </button>
        <button
          type="button"
          className="sc-toggle"
          aria-pressed={field.required}
          onClick={() => onChange({ required: !field.required })}
        >
          Must fill
        </button>
        <span className="ml-auto" />
        <button
          type="button"
          aria-label={`Move ${field.label} up`}
          disabled={first}
          onClick={() => onShift(-1)}
        >
          <ArrowUp className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          aria-label={`Move ${field.label} down`}
          disabled={last}
          onClick={() => onShift(1)}
        >
          <ArrowDown className="size-4" aria-hidden />
        </button>
        <button type="button" aria-label={`Remove ${field.label}`} onClick={onRemove}>
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </li>
  );
}

function OwnField({
  taken,
  onAdd,
}: {
  taken: (label: string) => boolean;
  onAdd: (field: DraftField) => void;
}) {
  const toast = useToast();
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<CrmFieldKind>('text');
  const [choices, setChoices] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const options = [
      ...new Set(
        choices
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean),
      ),
    ];
    if (!label.trim()) return toast('Give the field a name', 'error');
    if (taken(label)) return toast(`There is already a field called ${label.trim()}`, 'error');
    if (kind === 'list' && options.length < 2)
      return toast('Give the list at least 2 choices, split by commas', 'error');
    onAdd({
      ref: newRef(),
      label: label.trim(),
      kind,
      options: kind === 'list' ? options : [],
      onCard: false,
      required: false,
    });
    setLabel('');
    setChoices('');
  };
  return (
    <form className="sc-own" onSubmit={submit}>
      <h3>Make your own field</h3>
      <div>
        <Input
          aria-label="Name of the new field"
          placeholder="Name, for example Fabric"
          maxLength={40}
          className="h-11 text-base sm:text-sm"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Select
          aria-label="Kind of field"
          className="h-11 text-base sm:text-sm"
          value={kind}
          onChange={(e) => setKind(e.target.value as CrmFieldKind)}
        >
          {CRM_FIELD_KINDS.map((k) => (
            <option key={k} value={k}>
              {CRM_KIND_NAMES[k]}
            </option>
          ))}
        </Select>
        {kind === 'list' && (
          <Input
            aria-label="Choices, split by commas"
            placeholder="Choices, split by commas: Cotton, Silk, Lawn"
            className="h-11 basis-full text-base sm:text-sm"
            value={choices}
            onChange={(e) => setChoices(e.target.value)}
          />
        )}
        <Button type="submit" className="h-11">
          Add to my form
        </Button>
      </div>
    </form>
  );
}

/** A deal card and the form, as they look with the draft. The values are examples. */
function Example({ draft }: { draft: Draft }) {
  const { currency } = useSession();
  const fields = draft.fields.map(asField);
  const custom = Object.fromEntries(draft.fields.map((f, i) => [f.key ?? f.ref, exampleOf(f, i)]));
  const deal = {
    status: 'open' as const,
    closingDate: addDays(localToday(), 10),
    source: draft.sources[0] ?? null,
    tags: draft.tags.slice(0, 2),
    probability: 60,
    priority: 2,
    contactName: 'Sara N.',
    phone: '03xx xxxxxxx',
    email: 'name@example.com',
    custom,
  };
  return (
    <div className="sc-example">
      <h3>A deal card</h3>
      <div className="sc-deal">
        <p className="font-medium text-neutral-900">A deal</p>
        <p className="mt-0.5 text-sm text-neutral-600">A customer</p>
        <p className="mt-2.5 font-semibold tabular-nums">{roundMoney(25000, currency)}</p>
        <CardFields deal={deal} fields={fields} />
      </div>
      <h3>Adding a deal</h3>
      <ul className="sc-example-form">
        {['Deal', 'Customer', 'Expected value', ...draft.fields.map((f) => f.label), 'Who'].map(
          (label, i) => {
            const field = draft.fields[i - 3];
            return (
              <li key={`${label}-${i}`}>
                {label}
                {field?.required && <em> must fill</em>}
              </li>
            );
          },
        )}
      </ul>
      <p className="text-xs text-neutral-600">An example, not a real deal.</p>
    </div>
  );
}

// ---------- tags, sources, lost reasons ----------

function Words({
  title,
  example,
  max,
  words,
  onChange,
}: {
  title: string;
  example: string;
  max: number;
  words: string[];
  onChange: (words: string[]) => void;
}) {
  const toast = useToast();
  const sensors = useSorting();
  const [typed, setTyped] = useState('');
  const items = words.map((w) => ({ ref: w }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const word = typed.trim();
    if (!word) return;
    if (words.some((w) => w.toLowerCase() === word.toLowerCase()))
      return toast(`${word} is already there`, 'error');
    if (words.length >= CRM_LIMITS.words) return toast(`Up to ${CRM_LIMITS.words} here`, 'error');
    onChange([...words, word]);
    setTyped('');
  };
  return (
    <div className="sc-words">
      <h3>{title}</h3>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={(e) => {
          const next = moved(items, e);
          if (next) onChange(next.map((x) => x.ref));
        }}
      >
        <SortableContext items={words} strategy={rectSortingStrategy}>
          <ul aria-label={title}>
            {words.map((word) => (
              <Word key={word} word={word} onRemove={() => onChange(words.filter((w) => w !== word))} />
            ))}
            {!words.length && <li className="text-sm text-neutral-600">None yet</li>}
          </ul>
        </SortableContext>
      </DndContext>
      <form onSubmit={submit}>
        <Input
          aria-label={`New: ${title}`}
          placeholder={example}
          maxLength={max}
          className="h-11 text-base sm:text-sm"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
        <Button type="submit" variant="secondary" className="h-11">
          Add
        </Button>
      </form>
    </div>
  );
}

function Word({ word, onRemove }: { word: string; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: word });
  return (
    <li
      ref={setNodeRef}
      className={cx('sc-word', isDragging && 'sc-dragging')}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <span {...attributes} {...listeners} aria-label={`Move ${word}`}>
        {word}
      </span>
      <button type="button" aria-label={`Remove ${word}`} onClick={onRemove}>
        <X className="size-4" aria-hidden />
      </button>
    </li>
  );
}
