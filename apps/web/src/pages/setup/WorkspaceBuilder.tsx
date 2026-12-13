/**
 * Drag-and-drop workspace builder: drag apps from the library into "Your apps", reorder them,
 * drag them back to remove. Dependencies are added automatically and removal is blocked while
 * another app needs it. Everything also works with click (+ / x) and the keyboard.
 */
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  CORE_MODULES,
  dependentsOf,
  installOrder,
  MODULE_MAP,
  MODULES,
  withDependencies,
  type ModuleCategory,
  type ModuleKey,
} from '@oboo/shared';
import { Check, GripVertical, Info, Plus, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Badge, cx } from '../../components/ui';
import { APP_ICONS, APP_TINTS } from '../../lib/apps';

const CATEGORIES: ModuleCategory[] = ['Foundation', 'Sales', 'Operations', 'Finance', 'People', 'Services'];

export function AppTile({ moduleKey, size = 'md' }: { moduleKey: ModuleKey; size?: 'sm' | 'md' | 'lg' }) {
  const Icon = APP_ICONS[moduleKey];
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center bg-gradient-to-br text-white shadow-card',
        APP_TINTS[moduleKey],
        size === 'sm' && 'size-8 rounded-lg',
        size === 'md' && 'size-10 rounded-xl',
        size === 'lg' && 'size-14 rounded-2xl',
      )}
    >
      <Icon className={size === 'lg' ? 'size-7' : size === 'md' ? 'size-5' : 'size-4'} />
    </span>
  );
}

function PlannedBadge({ moduleKey }: { moduleKey: ModuleKey }) {
  const m = MODULE_MAP[moduleKey];
  return m.status === 'planned' ? <Badge tone="warning">Phase {m.phase} preview</Badge> : null;
}

function LibraryCard({
  moduleKey,
  added,
  onAdd,
}: {
  moduleKey: ModuleKey;
  added: boolean;
  onAdd: () => void;
}) {
  const m = MODULE_MAP[moduleKey];
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `lib:${moduleKey}`,
    disabled: added,
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-label={`${m.name}: ${added ? 'added' : 'drag to add'}`}
      className={cx(
        'group flex items-center gap-3 rounded-xl border bg-white p-3 transition',
        added
          ? 'border-brand-200 bg-brand-50/60'
          : 'cursor-grab border-neutral-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift active:cursor-grabbing',
        isDragging && 'opacity-40',
      )}
    >
      <AppTile moduleKey={moduleKey} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-medium text-neutral-900">{m.name}</span>
          <PlannedBadge moduleKey={moduleKey} />
        </div>
        <p className="truncate text-xs text-neutral-500">{m.tagline}</p>
      </div>
      {added ? (
        <span className="rounded-full bg-brand-600 p-1 text-white" aria-hidden>
          <Check className="size-3.5" />
        </span>
      ) : (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onAdd}
          className="rounded-lg border border-neutral-200 p-1.5 text-neutral-500 hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700"
          aria-label={`Add ${m.name}`}
        >
          <Plus className="size-4" />
        </button>
      )}
    </div>
  );
}

function WorkspaceItem({
  moduleKey,
  index,
  onRemove,
}: {
  moduleKey: ModuleKey;
  index: number;
  onRemove: () => void;
}) {
  const m = MODULE_MAP[moduleKey];
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: moduleKey,
  });
  const core = CORE_MODULES.includes(moduleKey);
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cx(
        'flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-2.5 pr-2',
        isDragging && 'z-10 opacity-40',
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="cursor-grab rounded p-1 text-neutral-400 hover:text-neutral-700 active:cursor-grabbing"
        aria-label={`Reorder ${m.name}`}
      >
        <GripVertical className="size-4" />
      </button>
      <span className="w-4 text-xs tabular-nums text-neutral-400">{index + 1}</span>
      <AppTile moduleKey={moduleKey} size="sm" />
      <span className="flex-1 text-sm font-medium text-neutral-800">{m.name}</span>
      {core ? (
        <Badge>Core</Badge>
      ) : (
        <button
          type="button"
          onClick={onRemove}
          className="rounded-md p-1 text-neutral-400 hover:bg-rose-50 hover:text-rose-600"
          aria-label={`Remove ${m.name}`}
        >
          <X className="size-4" />
        </button>
      )}
    </li>
  );
}

function Zone({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      data-over={isOver || undefined}
      className={cx(className, isOver && 'ring-2 ring-brand-400 ring-offset-2')}
    >
      {children}
    </div>
  );
}

export function WorkspaceBuilder({
  selected,
  onChange,
}: {
  selected: ModuleKey[];
  onChange: (keys: ModuleKey[]) => void;
}) {
  const [active, setActive] = useState<ModuleKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const add = (key: ModuleKey, index = selected.length) => {
    if (selected.includes(key)) return;
    // Missing dependencies go right before the app that needs them; the user's order is kept.
    const auto = installOrder([...withDependencies([key])].filter((k) => k !== key && !selected.includes(k)));
    const next = [...selected];
    next.splice(Math.min(index, next.length), 0, ...auto, key);
    onChange(next);
    setNotice(
      auto.length
        ? `Added ${auto.map((k) => MODULE_MAP[k].name).join(' and ')} - ${MODULE_MAP[key].name} needs ${auto.length > 1 ? 'them' : 'it'}.`
        : null,
    );
  };

  const remove = (key: ModuleKey) => {
    if (CORE_MODULES.includes(key)) return setNotice(`${MODULE_MAP[key].name} is always included.`);
    const blockers = dependentsOf(key, selected);
    if (blockers.length) {
      return setNotice(
        `Remove ${blockers.map((k) => MODULE_MAP[k].name).join(', ')} first - ${blockers.length > 1 ? 'they need' : 'it needs'} ${MODULE_MAP[key].name}.`,
      );
    }
    setNotice(null);
    onChange(selected.filter((k) => k !== key));
  };

  const onDragStart = ({ active: a }: DragStartEvent) =>
    setActive(String(a.id).replace(/^lib:/, '') as ModuleKey);

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    setActive(null);
    if (!over) return;
    const activeId = String(a.id);
    const overId = String(over.id);
    if (activeId.startsWith('lib:')) {
      const key = activeId.slice(4) as ModuleKey;
      if (overId === 'workspace') add(key);
      else if (selected.includes(overId as ModuleKey)) add(key, selected.indexOf(overId as ModuleKey));
      return;
    }
    const key = activeId as ModuleKey;
    if (overId === 'library') remove(key);
    else if (overId !== activeId && selected.includes(overId as ModuleKey)) {
      onChange(arrayMove(selected, selected.indexOf(key), selected.indexOf(overId as ModuleKey)));
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActive(null)}
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Zone id="library" className="space-y-6 rounded-2xl">
          {CATEGORIES.map((category) => {
            const items = MODULES.filter((m) => m.category === category);
            return (
              <section key={category}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  {category}
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {items.map((m) => (
                    <LibraryCard
                      key={m.key}
                      moduleKey={m.key}
                      added={selected.includes(m.key)}
                      onAdd={() => add(m.key)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </Zone>

        <div className="lg:sticky lg:top-6 lg:self-start">
          <Zone
            id="workspace"
            className="rounded-2xl border-2 border-dashed border-brand-200 bg-brand-50/40 p-4"
          >
            <div className="mb-3 flex items-baseline justify-between">
              <h3 className="font-semibold text-neutral-900">Your apps</h3>
              <span className="text-xs text-neutral-500">{selected.length} selected</span>
            </div>
            <SortableContext items={selected} strategy={verticalListSortingStrategy}>
              <ul className="space-y-2">
                {selected.map((key, i) => (
                  <WorkspaceItem key={key} moduleKey={key} index={i} onRemove={() => remove(key)} />
                ))}
              </ul>
            </SortableContext>
            <p className="mt-3 text-center text-xs text-neutral-500">
              Drop apps here. Drag to reorder your launcher, or drag back to remove.
            </p>
          </Zone>
          {notice && (
            <p
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm text-brand-900"
            >
              <Info className="mt-0.5 size-4 shrink-0 text-brand-600" /> {notice}
            </p>
          )}
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {active ? (
          <div className="flex w-72 items-center gap-3 rounded-xl border border-brand-300 bg-white p-3 shadow-lift">
            <AppTile moduleKey={active} />
            <span className="font-medium">{MODULE_MAP[active].name}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
