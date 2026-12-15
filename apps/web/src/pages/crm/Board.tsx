/**
 * The deals as cards on a board. Drag them within a stage to put the important ones first, and to another
 * stage to move them on. On a phone a quick swipe scrolls the board: hold a card for a moment to pick it up.
 */
import {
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
  type DragEndEvent,
  type DragOverEvent,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { fromCents, toCents } from '@oboo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router';
import { Due, Face } from '../../components/screens/follow';
import { stageLook, type StageLook } from '../../components/screens/steps';
import { cx } from '../../components/ui';
import { roundMoney } from '../../lib/format';
import { pathOf } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { Lead, List, Stage } from '../../lib/types';
import { customerOf, Stars, useDeals, useMoveDeal } from './deal';

type Columns = Record<string, string[]>;

const inOrder = (deals: Lead[], stageId: string) =>
  deals.filter((d) => d.stageId === stageId).sort((a, b) => a.position - b.position);

const columnsOf = (stages: Stage[], deals: Lead[]): Columns =>
  Object.fromEntries(stages.map((s) => [s.id, inOrder(deals, s.id).map((d) => d.id)]));

const columnWith = (columns: Columns, id: string) =>
  id in columns ? id : Object.keys(columns).find((key) => columns[key].includes(id));

/** The arrow keys: left and right go to the top of the stage next to it, up and down past the next card. */
const withArrows: KeyboardCoordinateGetter = (event, { context }) => {
  const { collisionRect: at, droppableContainers, droppableRects, over } = context;
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.code];
  if (!step || !at) return;
  event.preventDefault();
  const sideways = event.code === 'ArrowLeft' || event.code === 'ArrowRight';
  const spots = droppableContainers.getEnabled().flatMap(({ id, data }) => {
    const rect = droppableRects.get(id);
    // Only cards have `sortable` data, the stages do not.
    if (!rect || !!data.current?.sortable === sideways) return [];
    if (sideways) return [{ x: rect.left, y: rect.top, far: (rect.left - at.left) * step }];
    if (id === over?.id || Math.abs(rect.left - at.left) > rect.width / 2) return [];
    const y = step > 0 ? rect.bottom - at.height : rect.top;
    return [{ x: rect.left, y, far: (y - at.top) * step }];
  });
  const next = spots.filter((s) => s.far > at.width / (sideways ? 2 : 99)).sort((a, b) => a.far - b.far)[0];
  return next && { x: next.x, y: next.y };
};

function DealCard({ deal, lifted }: { deal: Lead; lifted?: boolean }) {
  const { currency } = useSession();
  return (
    <div className={cx('sc-deal', lifted && 'sc-lifted')}>
      <p className="font-medium leading-snug text-neutral-900 [overflow-wrap:anywhere]">{deal.title}</p>
      <p className="mt-0.5 text-sm text-neutral-600 [overflow-wrap:anywhere]">
        {customerOf(deal) ?? 'No customer yet'}
      </p>
      <p className="mt-2.5 flex items-center justify-between">
        <b className="text-base font-semibold tabular-nums">{roundMoney(deal.expectedRevenue, currency)}</b>
        <Stars value={deal.priority} />
      </p>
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

function Card({ deal, writable }: { deal: Lead; writable: boolean }) {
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
      <DealCard deal={deal} />
    </li>
  );
}

function Column({
  stage,
  look,
  deals,
  writable,
  onAdd,
}: {
  stage: Stage;
  look: StageLook;
  deals: Lead[];
  writable: boolean;
  onAdd: () => void;
}) {
  const { currency } = useSession();
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  const total = fromCents(deals.reduce((sum, d) => sum + toCents(d.expectedRevenue), 0));
  return (
    <section
      className="sc-stage"
      aria-label={stage.name}
      data-over={isOver ? '' : undefined}
      style={
        { '--c': look.color, '--paper': look.paper, '--on': look.ink ? '#2a1608' : '#fff' } as CSSProperties
      }
    >
      <h2>
        <span className="min-w-0 truncate" title={stage.name}>
          {stage.name}
        </span>
        <i>{deals.length}</i>
        <b>{roundMoney(total, currency)}</b>
        {writable && (
          <button type="button" onClick={onAdd} aria-label={`New deal in ${stage.name}`}>
            <Plus className="size-4" aria-hidden />
          </button>
        )}
      </h2>
      <SortableContext items={deals.map((d) => d.id)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef}>
          {deals.map((d) => (
            <Card key={d.id} deal={d} writable={writable} />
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
  show,
  writable,
  onAdd,
  onAddStage,
}: {
  stages: Stage[];
  /** The filters. Cards they hide keep their place in the column. */
  show: (deal: Lead) => boolean;
  writable: boolean;
  onAdd: (stageId: string) => void;
  onAddStage: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: deals = [] } = useDeals('active');
  const move = useMoveDeal();
  // While a card is in the air the columns are in here. Otherwise they come from the data.
  const [drag, setDrag] = useState<{ id: string; columns: Columns } | null>(null);
  const resting = columnsOf(stages, deals.filter(show));
  const columns = drag?.columns ?? resting;
  const byId = new Map(deals.map((d) => [d.id, d]));
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: withArrows,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  );

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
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

  const title = (id: string | number) =>
    byId.get(String(id))?.title ?? stages.find((s) => s.id === id)?.name ?? 'the board';
  const where = (id: string | number, over: string | number) =>
    over === id ? `in ${title(columnWith(columns, String(id)) ?? '')}` : `at ${title(over)}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${title(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${title(active.id)} is ${where(active.id, over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      `Dropped ${title(active.id)}${over ? ` ${where(active.id, over.id)}` : ''}.`,
    onDragCancel: ({ active }) => `${title(active.id)} went back to its place.`,
  };

  const lifted = drag && byId.get(drag.id);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            'Press Enter to open the deal. Press Space to pick it up, the arrow keys to move it, Space to drop it and Escape to put it back.',
        },
      }}
      onDragStart={({ active }) => setDrag({ id: String(active.id), columns: resting })}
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
        {stages.map((stage) => (
          <Column
            key={stage.id}
            stage={stage}
            look={stageLook(stages, stage.id)}
            writable={writable}
            deals={(columns[stage.id] ?? []).map((id) => byId.get(id)).filter((d): d is Lead => !!d)}
            onAdd={() => onAdd(stage.id)}
          />
        ))}
        {writable && (
          <button type="button" className="sc-new-stage" onClick={onAddStage}>
            <Plus className="size-4" aria-hidden />
            Add a stage
          </button>
        )}
      </div>
      <DragOverlay>{lifted && <DealCard deal={lifted} lifted />}</DragOverlay>
    </DndContext>
  );
}
