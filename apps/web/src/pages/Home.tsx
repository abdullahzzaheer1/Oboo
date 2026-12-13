import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { MODULE_MAP, type ModuleKey } from '@oboo/shared';
import { useQuery } from '@tanstack/react-query';
import { Check, Move, Plus, Undo2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useToast } from '../components/toast';
import { Button, Card, cx, Spinner, Stat } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { appPath } from '../lib/apps';
import { formatMoney, timeAgo } from '../lib/format';
import { useSession, type Me } from '../lib/session';
import type { Activity, Kpi } from '../lib/types';
import { AppTile } from './setup/WorkspaceBuilder';

/** The user's personal launcher order: their saved order first, then any newly installed apps. */
function launcherOrder(installed: ModuleKey[], saved: ModuleKey[] | undefined): ModuleKey[] {
  const known = (saved ?? []).filter((k) => installed.includes(k));
  return [...known, ...installed.filter((k) => !known.includes(k))];
}

function LauncherTile({ moduleKey, editing }: { moduleKey: ModuleKey; editing: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: moduleKey,
    disabled: !editing,
  });
  const m = MODULE_MAP[moduleKey];
  const body = (
    <>
      <AppTile moduleKey={moduleKey} size="lg" />
      <span className="text-sm font-medium text-neutral-800">{m.name}</span>
      {m.status === 'planned' && (
        <span className="-mt-1.5 text-[11px] text-amber-700">Coming in phase {m.phase}</span>
      )}
    </>
  );
  const className = cx(
    'flex flex-col items-center gap-2 rounded-2xl p-3 text-center transition',
    editing
      ? 'cursor-grab touch-none bg-white ring-1 ring-dashed ring-brand-300 active:cursor-grabbing'
      : 'hover:-translate-y-0.5 hover:bg-white hover:shadow-card',
    isDragging && 'z-10 opacity-80 shadow-lift',
  );
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
    >
      {editing ? (
        <div className={className} aria-label={`${m.name}, drag to reorder`}>
          {body}
        </div>
      ) : (
        <Link to={appPath(moduleKey)} className={className}>
          {body}
        </Link>
      )}
    </div>
  );
}

export function Home() {
  const { me, setMe, can } = useSession();
  const toast = useToast();
  const currency = me?.tenant?.settings.currency ?? 'USD';
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<{ kpis: Kpi[]; recent: Activity[] }>('/dashboard'),
  });
  const order = useMemo(() => launcherOrder(me?.modules ?? [], me?.preferences.appOrder), [me]);
  const [draft, setDraft] = useState<ModuleKey[] | null>(null);
  const [saving, setSaving] = useState(false);
  const editing = draft !== null;
  const tiles = draft ?? order;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!draft || !over || active.id === over.id) return;
    setDraft(arrayMove(draft, draft.indexOf(active.id as ModuleKey), draft.indexOf(over.id as ModuleKey)));
  };

  const save = async (appOrder: ModuleKey[] | undefined) => {
    if (!me) return;
    setSaving(true);
    try {
      const { preferences } = await api.put<{ preferences: Me['preferences'] }>('/me/preferences', {
        appOrder: appOrder ?? [],
      });
      setMe({ ...me, preferences });
      setDraft(null);
      toast(appOrder ? 'Launcher saved' : 'Launcher reset to the company order');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-10">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-brand-700">{me?.tenant?.name}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-neutral-900">
            {greeting}, {me?.user.name.split(' ')[0]}
          </h1>
        </div>
        <div className="flex gap-2">
          {editing ? (
            <>
              <Button variant="ghost" onClick={() => save(undefined)} disabled={saving}>
                <Undo2 className="size-4" /> Reset
              </Button>
              <Button variant="secondary" onClick={() => setDraft(null)} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={() => save(draft)} loading={saving}>
                <Check className="size-4" /> Done
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setDraft(order)}>
              <Move className="size-4" /> Arrange apps
            </Button>
          )}
        </div>
      </section>

      <section aria-label="Apps">
        {editing && (
          <p className="mb-3 text-sm text-neutral-500">
            Drag apps to arrange your launcher. This only changes your own view.
          </p>
        )}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={tiles} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
              {tiles.map((key) => (
                <LauncherTile key={key} moduleKey={key} editing={editing} />
              ))}
              {!editing && can('modules.manage') && (
                <Link
                  to="/settings"
                  className="flex flex-col items-center gap-2 rounded-2xl p-3 text-center transition hover:bg-white hover:shadow-card"
                >
                  <span className="flex size-14 items-center justify-center rounded-2xl border-2 border-dashed border-neutral-300 text-neutral-400">
                    <Plus className="size-6" />
                  </span>
                  <span className="text-sm font-medium text-neutral-500">Add apps</span>
                </Link>
              )}
            </div>
          </SortableContext>
        </DndContext>
      </section>

      {isLoading ? (
        <Spinner />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="lg:col-span-2" aria-label="Key figures">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-500">
              At a glance
            </h2>
            {data?.kpis.length ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {data.kpis.map((k) => (
                  <Link
                    key={k.key}
                    to={appPath(k.module)}
                    className="block transition hover:-translate-y-0.5"
                  >
                    <Stat
                      label={k.label}
                      value={k.format === 'money' ? formatMoney(k.value, currency) : k.value}
                      hint={MODULE_MAP[k.module].name}
                    />
                  </Link>
                ))}
              </div>
            ) : (
              <Card className="p-6 text-sm text-neutral-500">
                Install CRM, Sales, Inventory, Purchase or Accounting to see key figures here.
              </Card>
            )}
          </section>
          <section aria-label="Recent activity">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-500">
              Recent activity
            </h2>
            <Card className="divide-y divide-neutral-100">
              {data?.recent.length ? (
                data.recent.map((a) => (
                  <div key={a.id} className="px-4 py-3">
                    <p className="text-sm text-neutral-800">{a.summary}</p>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      {a.userName ?? 'System'} · {timeAgo(a.createdAt)}
                    </p>
                  </div>
                ))
              ) : (
                <p className="px-4 py-6 text-sm text-neutral-500">
                  Nothing yet. Activity from your team shows up here.
                </p>
              )}
            </Card>
          </section>
        </div>
      )}
    </div>
  );
}
