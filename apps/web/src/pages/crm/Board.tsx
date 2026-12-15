/**
 * The deals as cards on a board. Drag them within a stage to put the important ones first, and to another
 * stage to move them on. On a phone a quick swipe scrolls the board: hold a card for a moment to pick it up.
 * The owner and admins also drag whole stages by their grip, and rename or remove them from the stage menu.
 */
import {
  closestCenter,
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core';
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { fromCents, toCents } from '@oboo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { GripVertical, MoreHorizontal, Plus } from 'lucide-react';
import { useState, type CSSProperties, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Due, Face } from '../../components/screens/follow';
import { stageLook, type StageLook } from '../../components/screens/steps';
import { Button, cx, Field, Input, Modal, Select } from '../../components/ui';
import { api } from '../../lib/api';
import { plural, roundMoney } from '../../lib/format';
import { useApiMutation, useOutsideClose } from '../../lib/hooks';
import { pathOf } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { CrmSetup, Lead, List, Stage } from '../../lib/types';
import { CardFields, CHANGED, customerOf, useDeals, useMoveDeal } from './deal';

type Columns = Record<string, string[]>;

/** Stages are dragged by an id of their own, so they never mix with the drop area of their cards. */
const STAGE = 'stage:';
const isStage = (data: { current?: Record<string, unknown> } | undefined) => data?.current?.type === 'stage';

const inOrder = (deals: Lead[], stageId: string) =>
  deals.filter((d) => d.stageId === stageId).sort((a, b) => a.position - b.position);

const columnsOf = (stages: Stage[], deals: Lead[]): Columns =>
  Object.fromEntries(stages.map((s) => [s.id, inOrder(deals, s.id).map((d) => d.id)]));

const columnWith = (columns: Columns, id: string) =>
  id in columns ? id : Object.keys(columns).find((key) => columns[key].includes(id));

/**
 * The arrow keys. A card: left and right go to the top of the stage next to it, up and down past the next card.
 * A stage: left and right swap it with the stage next to it.
 */
const withArrows: KeyboardCoordinateGetter = (event, { context }) => {
  const { active, collisionRect: at, droppableContainers, droppableRects, over } = context;
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.code];
  if (!step || !at) return;
  event.preventDefault();
  const sideways = event.code === 'ArrowLeft' || event.code === 'ArrowRight';
  const movingStage = isStage(active?.data);
  if (movingStage && !sideways) return;
  const spots = droppableContainers.getEnabled().flatMap(({ id, data }) => {
    const rect = droppableRects.get(id);
    if (!rect || isStage(data) !== movingStage) return [];
    if (movingStage) return [{ x: rect.left, y: rect.top, far: (rect.left - at.left) * step }];
    // Only cards have `sortable` data, the stages do not.
    if (!!data.current?.sortable === sideways) return [];
    if (sideways) return [{ x: rect.left, y: rect.top, far: (rect.left - at.left) * step }];
    if (id === over?.id || Math.abs(rect.left - at.left) > rect.width / 2) return [];
    const y = step > 0 ? rect.bottom - at.height : rect.top;
    return [{ x: rect.left, y, far: (y - at.top) * step }];
  });
  const next = spots.filter((s) => s.far > at.width / (sideways ? 2 : 99)).sort((a, b) => a.far - b.far)[0];
  return next && { x: next.x, y: next.y };
};

/** A dragged stage only lands on stages, a dragged card only on cards and columns. */
const collide: CollisionDetection = (args) => {
  const stage = isStage(args.active.data);
  const droppableContainers = args.droppableContainers.filter((c) => isStage(c.data) === stage);
  return (stage ? closestCenter : closestCorners)({ ...args, droppableContainers });
};

function DealCard({ deal, setup, lifted }: { deal: Lead; setup: CrmSetup; lifted?: boolean }) {
  const { currency } = useSession();
  return (
    <div className={cx('sc-deal', lifted && 'sc-lifted')}>
      <p className="font-medium leading-snug text-neutral-900 [overflow-wrap:anywhere]">{deal.title}</p>
      <p className="mt-0.5 text-sm text-neutral-600 [overflow-wrap:anywhere]">
        {customerOf(deal) ?? 'No customer yet'}
      </p>
      <p className="mt-2.5">
        <b className="text-base font-semibold tabular-nums">{roundMoney(deal.expectedRevenue, currency)}</b>
      </p>
      <CardFields deal={deal} fields={setup.fields} />
      <p className="mt-2.5 flex min-h-6 items-center justify-between gap-2">
        {deal.next ? (
          <Due follow={deal.next} />
        ) : (
          <span className="text-sm text-neutral-600">{deal.status === 'open' && 'No follow-up'}</span>
        )}
        <Face name={deal.ownerName} small />
      </p>
    </div>
  );
}

function Card({ deal, setup, writable }: { deal: Lead; setup: CrmSetup; writable: boolean }) {
  const navigate = useNavigate();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: deal.id,
    disabled: !writable,
  });
  const open = () => navigate(pathOf('lead', deal.id));
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      role="link"
      tabIndex={0}
      aria-disabled={undefined}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !isDragging) open();
        else listeners?.onKeyDown?.(e);
      }}
      className={cx('cursor-pointer select-none rounded-2xl', isDragging && 'opacity-30')}
    >
      <DealCard deal={deal} setup={setup} />
    </li>
  );
}

type StageAction = { kind: 'rename' | 'remove'; stage: Stage } | { kind: 'move'; stage: Stage; by: -1 | 1 };

/** The menu of a stage: rename, move and remove it. */
function StageMenu({
  stage,
  first,
  last,
  onPick,
}: {
  stage: Stage;
  first: boolean;
  last: boolean;
  onPick: (action: StageAction) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, () => setOpen(false));
  const pick = (action: StageAction) => {
    setOpen(false);
    onPick(action);
  };
  return (
    <div ref={ref} className="sc-stage-menu">
      <button
        type="button"
        aria-label={`Change stage ${stage.name}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </button>
      {open && (
        <ul>
          <li>
            <button type="button" onClick={() => pick({ kind: 'rename', stage })}>
              Rename
            </button>
          </li>
          {!stage.isWon && (
            <>
              <li>
                <button type="button" disabled={first} onClick={() => pick({ kind: 'move', stage, by: -1 })}>
                  Move left
                </button>
              </li>
              <li>
                <button type="button" disabled={last} onClick={() => pick({ kind: 'move', stage, by: 1 })}>
                  Move right
                </button>
              </li>
              <li>
                <button type="button" onClick={() => pick({ kind: 'remove', stage })}>
                  Remove
                </button>
              </li>
            </>
          )}
        </ul>
      )}
    </div>
  );
}

function Column({
  stage,
  look,
  deals,
  setup,
  writable,
  canSetup,
  first,
  last,
  onAdd,
  onPick,
}: {
  stage: Stage;
  look: StageLook;
  deals: Lead[];
  setup: CrmSetup;
  writable: boolean;
  canSetup: boolean;
  first: boolean;
  last: boolean;
  onAdd: () => void;
  onPick: (action: StageAction) => void;
}) {
  const { currency } = useSession();
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  const sortable = useSortable({
    id: STAGE + stage.id,
    data: { type: 'stage' },
    disabled: !canSetup || stage.isWon,
  });
  const total = fromCents(deals.reduce((sum, d) => sum + toCents(d.expectedRevenue), 0));
  return (
    <section
      ref={sortable.setNodeRef}
      className={cx('sc-stage', sortable.isDragging && 'sc-stage-lifted')}
      aria-label={stage.name}
      data-over={isOver ? '' : undefined}
      style={
        {
          '--c': look.color,
          '--paper': look.paper,
          '--on': look.ink ? '#2a1608' : '#fff',
          transform: CSS.Translate.toString(sortable.transform),
          transition: sortable.transition,
        } as CSSProperties
      }
    >
      <div className="sc-stage-head">
        {canSetup && !stage.isWon && (
          <button
            type="button"
            ref={sortable.setActivatorNodeRef}
            className="sc-grip"
            {...sortable.attributes}
            {...sortable.listeners}
            aria-label={`Move stage ${stage.name}`}
          >
            <GripVertical className="size-4" aria-hidden />
          </button>
        )}
        <h2 className="min-w-0 truncate" title={stage.name}>
          {stage.name}
        </h2>
        <i>{deals.length}</i>
        <b>{roundMoney(total, currency)}</b>
        {writable && (
          <button type="button" onClick={onAdd} aria-label={`New deal in ${stage.name}`}>
            <Plus className="size-4" aria-hidden />
          </button>
        )}
        {canSetup && <StageMenu stage={stage} first={first} last={last} onPick={onPick} />}
      </div>
      <SortableContext items={deals.map((d) => d.id)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef}>
          {deals.map((d) => (
            <Card key={d.id} deal={d} setup={setup} writable={writable} />
          ))}
          {!deals.length && (
            <li className="sc-drophere">{writable ? 'Drop a deal here' : 'No deals here'}</li>
          )}
        </ul>
      </SortableContext>
    </section>
  );
}

export function Board({
  stages,
  setup,
  show,
  writable,
  canSetup,
  onAdd,
  onAddStage,
}: {
  stages: Stage[];
  setup: CrmSetup;
  /** The filters. Cards they hide keep their place in the column. */
  show: (deal: Lead) => boolean;
  writable: boolean;
  /** The owner and admins: they change the stages too. */
  canSetup: boolean;
  onAdd: (stageId: string) => void;
  onAddStage: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: deals = [] } = useDeals('active');
  const move = useMoveDeal();
  const order = useApiMutation((ids: string[]) => api.post('/crm/stages/order', { ids }), {
    invalidate: [['crm']],
  });
  const [action, setAction] = useState<StageAction | null>(null);
  // While a card is in the air the columns are in here. Otherwise they come from the data.
  const [drag, setDrag] = useState<{ id: string; columns: Columns } | null>(null);
  const resting = columnsOf(stages, deals.filter(show));
  const columns = drag?.columns ?? resting;
  const byId = new Map(deals.map((d) => [d.id, d]));
  const open = stages.filter((s) => !s.isWon);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: withArrows,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  );

  /** Puts the open stages in a new order: on screen at once, then on the server. */
  const reorder = (ids: string[]) => {
    void queryClient.cancelQueries({ queryKey: ['crm', 'stages'] });
    queryClient.setQueryData<List<Stage>>(['crm', 'stages'], (old) => {
      if (!old) return old;
      const at = new Map(ids.map((id, i) => [id, i]));
      return { items: [...old.items].sort((a, b) => (at.get(a.id) ?? 99) - (at.get(b.id) ?? 99)) };
    });
    order.mutate(ids);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || isStage(active.data)) return;
    const id = String(active.id);
    setDrag((now) => {
      if (!now) return now;
      const from = columnWith(now.columns, id);
      const to = columnWith(now.columns, String(over.id));
      if (!from || !to || from === to) return now;
      const target = [...now.columns[to]];
      const place = target.indexOf(String(over.id));
      target.splice(place < 0 ? target.length : place, 0, id);
      return {
        id,
        columns: { ...now.columns, [from]: now.columns[from].filter((x) => x !== id), [to]: target },
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (isStage(active.data)) {
      const ids = open.map((s) => s.id);
      const from = ids.indexOf(String(active.id).slice(STAGE.length));
      const to = over ? ids.indexOf(String(over.id).slice(STAGE.length)) : -1;
      if (from >= 0 && to >= 0 && from !== to) reorder(arrayMove(ids, from, to));
      return;
    }
    const id = String(active.id);
    const deal = byId.get(id);
    const to = over ? columnWith(columns, String(over.id)) : undefined;
    setDrag(null);
    if (!deal || !to) return;
    let list = columns[to];
    const place = list.indexOf(String(over!.id));
    if (place >= 0) list = arrayMove(list, list.indexOf(id), place);
    if (list.join() === resting[to].join()) return;

    // The server counts the place in the whole column, also the cards that a filter hides.
    const column = inOrder(deals, to).filter((d) => d.id !== id);
    const at = (other: string | undefined) => column.findIndex((d) => d.id === other);
    const index = list.indexOf(id);
    const position = index > 0 ? at(list[index - 1]) + 1 : Math.max(0, at(list[1]));
    column.splice(position, 0, deal);
    const places = new Map(column.map((d, i) => [d.id, i]));

    // Show the new place at once. The answer of the server follows.
    const key = ['crm', 'leads', 'active'];
    void queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData<List<Lead>>(
      key,
      (old) =>
        old && {
          items: old.items.map((d) => ({
            ...d,
            ...(d.id === id && { stageId: to }),
            position: places.get(d.id) ?? d.position,
          })),
        },
    );
    move.mutate(
      { id, stageId: to, position },
      { onError: () => queryClient.invalidateQueries({ queryKey: key }) },
    );
  };

  const nameOf = (id: string | number) => {
    const key = String(id).replace(STAGE, '');
    return byId.get(key)?.title ?? stages.find((s) => s.id === key)?.name ?? 'the board';
  };
  const where = (id: string | number, over: string | number) =>
    String(id).startsWith(STAGE)
      ? `next to ${nameOf(over)}`
      : over === id
        ? `in ${nameOf(columnWith(columns, String(id)) ?? '')}`
        : `at ${nameOf(over)}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nameOf(active.id)} is ${where(active.id, over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      `Dropped ${nameOf(active.id)}${over ? ` ${where(active.id, over.id)}` : ''}.`,
    onDragCancel: ({ active }) => `${nameOf(active.id)} went back to its place.`,
  };

  const pick = (a: StageAction) => {
    if (a.kind !== 'move') return setAction(a);
    const ids = open.map((s) => s.id);
    const from = ids.indexOf(a.stage.id);
    reorder(arrayMove(ids, from, from + a.by));
  };

  const lifted = drag && byId.get(drag.id);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collide}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            'Press Enter to open the deal. Press Space to pick it up, the arrow keys to move it, Space to drop it and Escape to put it back.',
        },
      }}
      onDragStart={({ active }) =>
        !isStage(active.data) && setDrag({ id: String(active.id), columns: resting })
      }
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDrag(null)}
    >
      <div
        className="sc-board"
        tabIndex={0}
        role="region"
        aria-label="Deals by stage"
        style={{ '--n': stages.length } as CSSProperties}
      >
        <SortableContext items={stages.map((s) => STAGE + s.id)} strategy={horizontalListSortingStrategy}>
          {stages.map((stage) => (
            <Column
              key={stage.id}
              stage={stage}
              look={stageLook(stages, stage.id)}
              setup={setup}
              writable={writable}
              canSetup={canSetup}
              first={stage.id === open[0]?.id}
              last={stage.id === open.at(-1)?.id}
              deals={(columns[stage.id] ?? []).map((id) => byId.get(id)).filter((d): d is Lead => !!d)}
              onAdd={() => onAdd(stage.id)}
              onPick={pick}
            />
          ))}
        </SortableContext>
        {canSetup && (
          <button type="button" className="sc-new-stage" onClick={onAddStage}>
            <Plus className="size-4" aria-hidden />
            Add a stage
          </button>
        )}
      </div>
      <DragOverlay>{lifted && <DealCard deal={lifted} setup={setup} lifted />}</DragOverlay>
      {action?.kind === 'rename' && <RenameStage stage={action.stage} onClose={() => setAction(null)} />}
      {action?.kind === 'remove' && (
        <RemoveStage stage={action.stage} setup={setup} onClose={() => setAction(null)} />
      )}
    </DndContext>
  );
}

function RenameStage({ stage, onClose }: { stage: Stage; onClose: () => void }) {
  const [name, setName] = useState(stage.name);
  const save = useApiMutation(() => api.patch<Stage>(`/crm/stages/${stage.id}`, { name: name.trim() }), {
    invalidate: [['crm']],
    success: 'Stage renamed',
    onSuccess: onClose,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) save.mutate(undefined);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Rename ${stage.name}`}
      footer={
        <Button
          type="submit"
          form="rename-stage"
          className="h-11"
          loading={save.isPending}
          disabled={!name.trim()}
        >
          Save
        </Button>
      }
    >
      <form id="rename-stage" onSubmit={submit}>
        <Field label="Name">
          {(id) => (
            <Input
              id={id}
              className="h-11"
              autoFocus
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
      </form>
    </Modal>
  );
}

/** A stage with deals goes only once it is said where they move, so no deal is left without a stage. */
function RemoveStage({ stage, setup, onClose }: { stage: Stage; setup: CrmSetup; onClose: () => void }) {
  const others = setup.stages.filter((s) => !s.isWon && s.id !== stage.id);
  const deals = setup.stages.find((s) => s.id === stage.id)?.deals ?? 0;
  const [moveTo, setMoveTo] = useState(others[0]?.id ?? '');
  const remove = useApiMutation(() => api.post(`/crm/stages/${stage.id}/remove`, deals ? { moveTo } : {}), {
    invalidate: CHANGED,
    success: `${stage.name} removed`,
    onSuccess: onClose,
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={`Remove ${stage.name}?`}
      footer={
        <>
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Keep it
          </Button>
          <Button
            variant="danger"
            className="h-11"
            loading={remove.isPending}
            disabled={!others.length}
            onClick={() => remove.mutate(undefined)}
          >
            Remove stage
          </Button>
        </>
      }
    >
      {!others.length ? (
        <p className="text-sm text-neutral-700">Every board keeps at least one stage before Won.</p>
      ) : deals ? (
        <Field
          label={`Its ${plural(deals, 'deal')} move to`}
          hint="Won and lost deals of this stage move along, so they stay in your reports."
        >
          {(id) => (
            <Select id={id} className="h-11" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
              {others.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : (
        <p className="text-sm text-neutral-700">No deal is in this stage.</p>
      )}
    </Modal>
  );
}
