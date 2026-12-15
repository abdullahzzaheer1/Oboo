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
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ASSIGNABLE_ROLES, MODULE_MAP, type ModuleKey } from '@oboo/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GripVertical, Plus, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AppIcon } from '../../components/AppIcon';
import { SampleSettings } from '../../components/sample/Sample';
import { useToast } from '../../components/toast';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  cx,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoader,
  Select,
  Tabs,
} from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { formatDate, timeAgo } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { Link } from 'react-router';
import { useSession, type Me } from '../../lib/session';
import type { Activity, CatalogModule, List, Member } from '../../lib/types';

type Tab = 'apps' | 'users' | 'company' | 'activity';

export function Settings() {
  const { can } = useSession();
  const items = (
    [
      { value: 'apps', label: 'Apps', allowed: can('modules.manage') },
      { value: 'users', label: 'Users', allowed: true },
      { value: 'company', label: 'Company', allowed: can('settings.manage') },
      { value: 'activity', label: 'Activity log', allowed: can('settings.manage') },
    ] as const
  ).filter((t) => t.allowed);
  const [tab, setTab] = useState<Tab>(items[0].value);
  return (
    <>
      <PageHeader title="Settings" subtitle="Apps, people and company preferences">
        <Tabs value={tab} onChange={setTab} items={items.map(({ value, label }) => ({ value, label }))} />
      </PageHeader>
      {tab === 'apps' && <AppsTab />}
      {tab === 'users' && <UsersTab />}
      {tab === 'company' && <CompanyTab />}
      {tab === 'activity' && <ActivityTab />}
    </>
  );
}

// ---------------------------------------------------------------- apps

function SortableRow({ module, onRemove }: { module: CatalogModule; onRemove: () => void }) {
  const { can } = useSession();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: module.key,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cx(
        'flex items-center gap-3 rounded-xl border border-neutral-200 bg-white px-3 py-2.5',
        isDragging && 'z-10 shadow-lift',
      )}
    >
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab touch-none rounded p-1 text-neutral-400 hover:text-neutral-700 active:cursor-grabbing"
        aria-label={`Drag ${module.name}`}
      >
        <GripVertical className="size-4" />
      </button>
      <AppIcon moduleKey={module.key} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-neutral-900">
          {module.name} {module.status === 'planned' && <Badge tone="warning">Phase {module.phase}</Badge>}
        </p>
        <p className="truncate text-xs text-neutral-500">{module.tagline}</p>
      </div>
      {module.key === 'crm' && can('crm.setup') && (
        <Link to="/crm/setup" className="text-sm font-medium text-brand-800 hover:underline">
          Set up
        </Link>
      )}
      {module.core ? (
        <Badge>Core</Badge>
      ) : (
        <Button variant="ghost" size="sm" onClick={onRemove}>
          Remove
        </Button>
      )}
    </li>
  );
}

function AppsTab() {
  const { setMe } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data, isLoading } = useQuery({
    queryKey: ['modules'],
    queryFn: () => api.get<List<CatalogModule>>('/modules'),
  });
  const installed = useMemo(
    () =>
      (data?.items ?? [])
        .filter((m) => m.installed)
        .sort((a, b) => (a.position ?? 99) - (b.position ?? 99) || a.key.localeCompare(b.key)),
    [data],
  );
  const available = (data?.items ?? []).filter((m) => !m.installed);
  const [order, setOrder] = useState<ModuleKey[]>([]);
  const [removing, setRemoving] = useState<CatalogModule | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setOrder(installed.map((m) => m.key)), [installed]);
  const dirty = order.join() !== installed.map((m) => m.key).join();
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const refresh = async (me?: Me) => {
    if (me) setMe(me);
    await queryClient.invalidateQueries({ queryKey: ['modules'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const install = (key: ModuleKey) =>
    run(async () => {
      const res = await api.post<{ added: ModuleKey[]; me: Me }>(`/modules/${key}/install`);
      await refresh(res.me);
      toast(
        res.added.length > 1
          ? `Installed ${res.added.map((k) => MODULE_MAP[k].name).join(', ')}`
          : `${MODULE_MAP[key].name} installed`,
      );
    });

  const uninstall = (key: ModuleKey) =>
    run(async () => {
      const res = await api.post<{ me: Me }>(`/modules/${key}/uninstall`);
      await refresh(res.me);
      setRemoving(null);
      toast(`${MODULE_MAP[key].name} removed. Its data is kept.`);
    });

  const saveOrder = () =>
    run(async () => {
      await api.put('/modules/order', { modules: order });
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      toast('Default app order saved');
    });

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setOrder((o) => arrayMove(o, o.indexOf(active.id as ModuleKey), o.indexOf(over.id as ModuleKey)));
  };

  if (isLoading) return <PageLoader />;
  const byKey = new Map(installed.map((m) => [m.key, m]));

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="min-w-0">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-neutral-900">Installed apps</h2>
            <p className="text-sm text-neutral-500">Drag to set the default launcher order for everyone.</p>
          </div>
          {dirty && (
            <Button size="sm" onClick={saveOrder} loading={busy}>
              Save order
            </Button>
          )}
        </div>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={order} strategy={verticalListSortingStrategy}>
            <ul className="space-y-2">
              {order.map((key) => {
                const m = byKey.get(key);
                return m ? <SortableRow key={key} module={m} onRemove={() => setRemoving(m)} /> : null;
              })}
            </ul>
          </SortableContext>
        </DndContext>
      </section>

      <section className="min-w-0">
        <h2 className="font-semibold text-neutral-900">Add more apps</h2>
        <p className="mb-3 text-sm text-neutral-500">Required apps are installed automatically.</p>
        {available.length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {available.map((m) => (
              <Card key={m.key} className="flex items-start gap-3 p-3">
                <AppIcon moduleKey={m.key} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-neutral-900">{m.name}</p>
                  <p className="text-xs text-neutral-500">{m.tagline}</p>
                  {m.status === 'planned' && (
                    <Badge tone="warning" className="mt-1">
                      Phase {m.phase} preview
                    </Badge>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => install(m.key)}
                  disabled={busy}
                  aria-label={`Install ${m.name}`}
                >
                  <Plus className="size-4" />
                </Button>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState title="Everything is installed" text="You are using every app Oboo offers today." />
        )}
      </section>

      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={`Remove ${removing?.name}?`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              Keep it
            </Button>
            <Button variant="danger" loading={busy} onClick={() => removing && uninstall(removing.key)}>
              Remove app
            </Button>
          </>
        }
      >
        <p className="text-sm text-neutral-600">
          The app disappears from everyone's launcher. Records it created are kept, and come back if you
          install it again. Apps that depend on it must be removed first.
        </p>
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------- users

const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  admin: 'Administrator',
  manager: 'Manager',
  user: 'User',
  viewer: 'Viewer',
};

function UsersTab() {
  const { me, can } = useSession();
  const { data, isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => api.get<List<Member>>('/users'),
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', role: 'user', password: '' });
  const manage = can('users.manage');
  const create = useApiMutation((body: typeof form) => api.post('/users', body), {
    invalidate: [['users']],
    success: 'User added',
    onSuccess: () => {
      setOpen(false);
      setForm({ name: '', email: '', role: 'user', password: '' });
    },
  });
  const changeRole = useApiMutation(
    ({ id, role }: { id: string; role: string }) => api.put(`/users/${id}/role`, { role }),
    { invalidate: [['users']], success: 'Role updated' },
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(form);
  };
  if (isLoading) return <PageLoader />;

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-neutral-500">{data?.items.length} people in this company</p>
        {manage && (
          <Button onClick={() => setOpen(true)}>
            <UserPlus className="size-4" /> Add user
          </Button>
        )}
      </div>
      <DataTable
        rows={data?.items ?? []}
        columns={[
          {
            key: 'name',
            header: 'Name',
            render: (u) => <span className="font-medium text-neutral-900">{u.name}</span>,
          },
          { key: 'email', header: 'Email', render: (u) => u.email },
          {
            key: 'role',
            header: 'Role',
            render: (u) =>
              manage && u.role !== 'owner' && u.id !== me?.user.id ? (
                <Select
                  aria-label={`Role of ${u.name}`}
                  value={u.role}
                  className="h-8 w-40"
                  onChange={(e) => changeRole.mutate({ id: u.id, role: e.target.value })}
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r] ?? r}
                    </option>
                  ))}
                </Select>
              ) : (
                <Badge tone={u.role === 'owner' ? 'brand' : 'neutral'}>{u.roleName}</Badge>
              ),
          },
          {
            key: 'login',
            header: 'Last sign-in',
            render: (u) => (u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'),
          },
        ]}
      />
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add a user"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="user-form" loading={create.isPending}>
              Add user
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={submit} className="space-y-4">
          <Field label="Full name">
            {(id) => (
              <Input
                id={id}
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            )}
          </Field>
          <Field label="Email">
            {(id) => (
              <Input
                id={id}
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            )}
          </Field>
          <Field label="Role">
            {(id) => (
              <Select id={id} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r] ?? r}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field
            label="Temporary password"
            hint="At least 10 characters. Share it privately; email invitations come in a later phase."
          >
            {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="new-password"
                minLength={10}
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            )}
          </Field>
        </form>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- company

interface Company {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  plan: string;
  createdAt: string;
  settings: NonNullable<Me['tenant']>['settings'];
}

function CompanyTab() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['company'],
    queryFn: () => api.get<Company>('/company'),
  });
  const [form, setForm] = useState<{
    name: string;
    currency: string;
    country: string;
    timezone: string;
    fiscalYearStartMonth: number;
    allowNegativeStock: boolean;
  } | null>(null);
  useEffect(() => {
    if (data)
      setForm({
        name: data.name,
        currency: data.settings.currency ?? 'USD',
        country: data.settings.country ?? '',
        timezone: data.settings.timezone ?? 'UTC',
        fiscalYearStartMonth: data.settings.fiscalYearStartMonth ?? 1,
        allowNegativeStock: data.settings.allowNegativeStock ?? false,
      });
  }, [data]);
  const save = useApiMutation(
    (f: NonNullable<typeof form>) =>
      api.put('/company', {
        name: f.name,
        settings: {
          currency: f.currency,
          country: f.country.toUpperCase(),
          timezone: f.timezone,
          fiscalYearStartMonth: f.fiscalYearStartMonth,
          allowNegativeStock: f.allowNegativeStock,
        },
      }),
    {
      invalidate: [['company'], ['me']],
      success: 'Company settings saved',
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    },
  );
  if (isLoading || !form || !data) return <PageLoader />;
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(form);
        }}
        className="max-w-2xl"
      >
        <Card className="grid gap-5 p-6 sm:grid-cols-2">
          <Field label="Company name" className="sm:col-span-2">
            {(id) => (
              <Input
                id={id}
                required
                minLength={2}
                value={form.name}
                onChange={(e) => set({ name: e.target.value })}
              />
            )}
          </Field>
          <Field label="Currency" hint="3-letter ISO code. Existing documents keep their currency.">
            {(id) => (
              <Input
                id={id}
                maxLength={3}
                value={form.currency}
                onChange={(e) => set({ currency: e.target.value.toUpperCase() })}
              />
            )}
          </Field>
          <Field label="Country code">
            {(id) => (
              <Input
                id={id}
                maxLength={2}
                value={form.country}
                onChange={(e) => set({ country: e.target.value })}
              />
            )}
          </Field>
          <Field label="Time zone" hint="Decides which day a sale belongs to.">
            {(id) => (
              <Select id={id} value={form.timezone} onChange={(e) => set({ timezone: e.target.value })}>
                {[...new Set([form.timezone, 'UTC', ...Intl.supportedValuesOf('timeZone')])].map((zone) => (
                  <option key={zone}>{zone}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Fiscal year starts (month)">
            {(id) => (
              <Input
                id={id}
                type="number"
                min={1}
                max={12}
                value={form.fiscalYearStartMonth}
                onChange={(e) => set({ fiscalYearStartMonth: Number(e.target.value) })}
              />
            )}
          </Field>
          <div className="sm:col-span-2">
            <Checkbox
              label="Allow negative stock (deliver even when the system shows nothing on hand)"
              checked={form.allowNegativeStock}
              onChange={(v) => set({ allowNegativeStock: v })}
            />
          </div>
          <p className="text-xs text-neutral-500 sm:col-span-2">
            Workspace address: <span className="font-mono">{data.slug}</span> · Plan: {data.plan} · Since{' '}
            {formatDate(data.createdAt)}
          </p>
        </Card>
        <div className="mt-4 flex justify-end">
          <Button type="submit" loading={save.isPending}>
            Save changes
          </Button>
        </div>
      </form>
      <SampleSettings />
    </>
  );
}

// ---------------------------------------------------------------- activity

function ActivityTab() {
  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => api.get<List<Activity>>('/audit-logs?limit=100'),
  });
  if (isLoading) return <PageLoader />;
  return (
    <DataTable
      rows={data?.items ?? []}
      empty={<EmptyState title="No activity yet" />}
      columns={[
        {
          key: 'when',
          header: 'When',
          render: (a) => <span title={new Date(a.createdAt).toLocaleString()}>{timeAgo(a.createdAt)}</span>,
        },
        { key: 'who', header: 'Who', render: (a) => a.userName ?? 'System' },
        { key: 'what', header: 'What', render: (a) => a.summary ?? `${a.action} ${a.entity}` },
        { key: 'entity', header: 'Record', render: (a) => <Badge>{a.entity}</Badge> },
      ]}
    />
  );
}
