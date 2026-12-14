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
import { Check, Move, Plus, Undo2 } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { AppIcon } from '../../components/AppIcon';
import { useToast } from '../../components/toast';
import { Button, cx } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { APP_TINT, appPath } from '../../lib/apps';
import { plural, roundMoney } from '../../lib/format';
import { useSession, type Me } from '../../lib/session';
import type { Dashboard } from '../../lib/types';
import { CardTitle } from './Cards';
import '../../components/icon-motion.css';

/** The user's personal launcher order: their saved order first, then any newly installed apps. */
function launcherOrder(installed: ModuleKey[], saved: ModuleKey[] | undefined): ModuleKey[] {
  const known = (saved ?? []).filter((k) => installed.includes(k));
  return [...known, ...installed.filter((k) => !known.includes(k))];
}

interface TileText {
  /** What its figure means, such as "3 open deals". */
  figure: (n: number, currency: string) => string;
  /** When there is nothing. */
  none: string;
  /** Instead of `none`, for people who can add something: the first thing to do. */
  first?: string;
  /** Only invite in a new company. Later on, nothing to do is simply good news. */
  onlyWhenNew?: boolean;
}
const TILE_TEXT: Partial<Record<ModuleKey, TileText>> = {
  contacts: { figure: (n) => plural(n, 'contact'), none: 'No contacts yet', first: 'Add a customer' },
  products: { figure: (n) => plural(n, 'product'), none: 'No products yet', first: 'Add a product' },
  crm: { figure: (n) => plural(n, 'open deal'), none: 'No open deals', first: 'Add a lead' },
  sales: {
    figure: (n) => plural(n, 'open quotation'),
    none: 'No open quotations',
    first: 'Write a quotation',
  },
  inventory: {
    figure: (n) => `${n} to process`,
    none: 'Nothing to process',
    first: 'Count your stock',
    onlyWhenNew: true,
  },
  purchase: {
    figure: (n) => `${n} to receive`,
    none: 'Nothing to receive',
    first: 'Order from a vendor',
    onlyWhenNew: true,
  },
  accounting: { figure: (n, currency) => `You owe ${roundMoney(n, currency)}`, none: 'Nothing owed' },
};

function Tile({ app, line, editing, i }: { app: ModuleKey; line: string; editing: boolean; i: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: app,
    disabled: !editing,
  });
  const { name, status } = MODULE_MAP[app];
  const look = {
    className: cx(
      'hm-app icon-motion',
      status === 'planned' && 'hm-soon',
      editing && 'hm-edit',
      isDragging && 'hm-drag',
    ),
    'data-app': app,
    style: { '--tint': APP_TINT[app], '--i': i } as CSSProperties,
  };
  const body = (
    <>
      <AppIcon moduleKey={app} size="lg" />
      <span className="min-w-0">
        <span className="block font-semibold leading-tight text-neutral-900">{name}</span>
        <span className="mt-0.5 block text-sm leading-snug text-neutral-600 max-sm:text-xs">{line}</span>
      </span>
    </>
  );
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cx('min-w-0 rounded-[20px]', isDragging && 'relative z-10')}
      {...(editing ? { ...attributes, ...listeners, 'aria-label': `${name}, drag to reorder` } : {})}
    >
      {editing ? (
        <div {...look}>{body}</div>
      ) : (
        <Link to={appPath(app)} {...look}>
          {body}
        </Link>
      )}
    </div>
  );
}

/** The installed apps as tiles. "Arrange" lets each user drag them into their own order. */
export function Apps({ figures, fresh }: { figures: Dashboard['apps'] | undefined; fresh: boolean }) {
  const { me, setMe, can, currency } = useSession();
  const toast = useToast();
  const order = useMemo(() => launcherOrder(me?.modules ?? [], me?.preferences.appOrder), [me]);
  const [draft, setDraft] = useState<ModuleKey[] | null>(null);
  const [saving, setSaving] = useState(false);
  const tiles = draft ?? order;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!draft || !over || active.id === over.id) return;
    setDraft(arrayMove(draft, draft.indexOf(active.id as ModuleKey), draft.indexOf(over.id as ModuleKey)));
  };

  const save = async (appOrder: ModuleKey[]) => {
    if (!me) return;
    setSaving(true);
    try {
      const { preferences } = await api.put<{ preferences: Me['preferences'] }>('/me/preferences', {
        appOrder,
      });
      setMe({ ...me, preferences });
      setDraft(null);
      toast(appOrder.length ? 'Your order is saved' : 'Back to the company order');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const lineFor = (app: ModuleKey): string => {
    if (MODULE_MAP[app].status === 'planned') return 'Coming next';
    if (!figures) return '\u00a0'; // still loading, so keep the line's place
    const text = TILE_TEXT[app];
    const figure = figures[app];
    if (!text || figure === undefined) return ''; // not for this user's role
    if (Number(figure) > 0) return text.figure(Number(figure), currency);
    return text.first && can(`${app}.write`) && (fresh || !text.onlyWhenNew) ? text.first : text.none;
  };

  return (
    <section aria-label="Apps" className="space-y-2">
      <CardTitle
        side={
          draft ? (
            <span className="flex gap-2">
              <Button variant="ghost" className="h-11" onClick={() => save([])} disabled={saving}>
                <Undo2 className="size-4" /> Reset
              </Button>
              <Button variant="secondary" className="h-11" onClick={() => setDraft(null)} disabled={saving}>
                Cancel
              </Button>
              <Button className="h-11" onClick={() => save(draft)} loading={saving}>
                <Check className="size-4" /> Done
              </Button>
            </span>
          ) : (
            <Button variant="ghost" className="h-11" onClick={() => setDraft(order)}>
              <Move className="size-4" /> Arrange
            </Button>
          )
        }
      >
        {draft ? 'Drag your apps into the order you like' : 'Your apps'}
      </CardTitle>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={tiles} strategy={rectSortingStrategy}>
          <div className="hm-apps">
            {tiles.map((app, i) => (
              <Tile key={app} app={app} i={i} line={lineFor(app)} editing={!!draft} />
            ))}
            {!draft && can('modules.manage') && (
              <Link to="/settings" className="hm-app hm-add">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-[13px] bg-white text-brand-700">
                  <Plus className="size-7" aria-hidden />
                </span>
                <span className="font-semibold text-neutral-900">Add apps</span>
              </Link>
            )}
          </div>
        </SortableContext>
      </DndContext>
    </section>
  );
}
