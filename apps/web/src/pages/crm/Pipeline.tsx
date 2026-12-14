/**
 * CRM pipeline: a kanban board. Drag cards within a column to prioritise, across columns to move
 * them through stages. Dropping a card in a "won" stage wins the opportunity (server-side rule).
 */
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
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
import { fromCents, toCents } from '@oboo/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Plus, Star, ThumbsDown, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import {
  Badge,
  Button,
  Card,
  cx,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoader,
  Select,
  Stat,
  Textarea,
} from '../../components/ui';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import type { Contact, Lead, List, Order, Stage } from '../../lib/types';

type Columns = Record<string, string[]>;

function group(stages: Stage[], leads: Lead[]): Columns {
  const cols: Columns = Object.fromEntries(stages.map((s) => [s.id, []]));
  for (const l of [...leads].sort((a, b) => a.position - b.position)) cols[l.stageId]?.push(l.id);
  return cols;
}

function Priority({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  return (
    <span className="inline-flex" aria-label={`Priority ${value} of 3`}>
      {[1, 2, 3].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(value === n ? n - 1 : n)}
          className={cx('p-0.5', onChange ? 'cursor-pointer' : 'cursor-default')}
          aria-label={onChange ? `Set priority ${n}` : undefined}
        >
          <Star
            className={cx('size-3.5', n <= value ? 'fill-warning-400 text-warning-400' : 'text-neutral-300')}
          />
        </button>
      ))}
    </span>
  );
}

function LeadCard({ lead, currency, overlay }: { lead: Lead; currency: string; overlay?: boolean }) {
  return (
    <div
      className={cx(
        'rounded-xl border border-neutral-200 bg-white p-3 text-left shadow-card',
        overlay && 'rotate-2 shadow-lift ring-2 ring-brand-300',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-neutral-900">{lead.title}</p>
        {lead.status === 'won' && <Trophy className="size-4 shrink-0 text-teal-600" />}
      </div>
      <p className="mt-0.5 text-xs text-neutral-500">
        {lead.partnerName ?? lead.contactName ?? 'No customer yet'}
      </p>
      <div className="mt-2 flex items-center justify-between">
        <span className="text-sm font-semibold tabular-nums text-neutral-800">
          {formatMoney(lead.expectedRevenue, currency)}
        </span>
        <Priority value={lead.priority} />
      </div>
    </div>
  );
}

function SortableLead({
  lead,
  currency,
  onOpen,
  disabled,
}: {
  lead: Lead;
  currency: string;
  onOpen: () => void;
  disabled: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: lead.id,
    disabled,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      className={cx(
        'cursor-pointer touch-none list-none rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
        isDragging && 'opacity-40',
      )}
    >
      <LeadCard lead={lead} currency={currency} />
    </li>
  );
}

function Column({
  stage,
  leads,
  currency,
  onAdd,
  onOpen,
  canWrite,
}: {
  stage: Stage;
  leads: Lead[];
  currency: string;
  onAdd: () => void;
  onOpen: (l: Lead) => void;
  canWrite: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  const total = fromCents(leads.reduce((sum, l) => sum + toCents(l.expectedRevenue), 0));
  return (
    <section className="flex w-72 shrink-0 flex-col" aria-label={stage.name}>
      <header className="mb-2 flex items-center justify-between px-1">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
            {stage.name}{' '}
            <span className="rounded-full bg-neutral-100 px-1.5 text-xs font-medium text-neutral-500">
              {leads.length}
            </span>
            {stage.isWon && <Badge tone="success">Won</Badge>}
          </h2>
          <p className="text-xs tabular-nums text-neutral-500">{formatMoney(total, currency)}</p>
        </div>
        {canWrite && (
          <button
            onClick={onAdd}
            className="rounded-md p-1 text-neutral-400 hover:bg-white hover:text-brand-700"
            aria-label={`Add to ${stage.name}`}
          >
            <Plus className="size-4" />
          </button>
        )}
      </header>
      <SortableContext items={leads.map((l) => l.id)} strategy={verticalListSortingStrategy}>
        <ul
          ref={setNodeRef}
          className={cx(
            'flex min-h-40 flex-1 flex-col gap-2 rounded-2xl p-2 transition-colors',
            isOver ? 'bg-brand-50 ring-2 ring-brand-200' : 'bg-neutral-100/70',
          )}
        >
          {leads.map((l) => (
            <SortableLead
              key={l.id}
              lead={l}
              currency={currency}
              onOpen={() => onOpen(l)}
              disabled={!canWrite}
            />
          ))}
        </ul>
      </SortableContext>
    </section>
  );
}

interface LeadForm {
  title: string;
  partnerId: string;
  contactName: string;
  email: string;
  phone: string;
  expectedRevenue: string;
  probability: string;
  priority: number;
  notes: string;
  stageId?: string;
}

const blank: LeadForm = {
  title: '',
  partnerId: '',
  contactName: '',
  email: '',
  phone: '',
  expectedRevenue: '0',
  probability: '10',
  priority: 0,
  notes: '',
};

export function Pipeline() {
  const { can, has, currency } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const stagesQ = useQuery({
    queryKey: ['crm', 'stages'],
    queryFn: () => api.get<List<Stage>>('/crm/stages'),
  });
  const leadsQ = useQuery({ queryKey: ['crm', 'leads'], queryFn: () => api.get<List<Lead>>('/crm/leads') });
  const summaryQ = useQuery({
    queryKey: ['crm', 'summary'],
    queryFn: () => api.get<{ open: number; won: number; pipeline: string; weighted: string }>('/crm/summary'),
  });
  const contactsQ = useQuery({
    queryKey: ['contacts', 'customer', ''],
    queryFn: () => api.get<List<Contact>>('/contacts?limit=200&role=customer'),
  });
  const stages = useMemo(() => stagesQ.data?.items ?? [], [stagesQ.data]);
  const leads = useMemo(() => leadsQ.data?.items ?? [], [leadsQ.data]);
  const byId = useMemo(() => new Map(leads.map((l) => [l.id, l])), [leads]);
  const canWrite = can('crm.write');

  const [columns, setColumns] = useState<Columns>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [origin, setOrigin] = useState<{ stageId: string; index: number } | null>(null);
  const [editing, setEditing] = useState<{ lead: Lead | null; form: LeadForm } | null>(null);
  const [lostFor, setLostFor] = useState<Lead | null>(null);
  const [lostReason, setLostReason] = useState('');
  const [newStage, setNewStage] = useState<string | null>(null);

  useEffect(() => {
    if (!activeId) setColumns(group(stages, leads));
  }, [stages, leads, activeId]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const invalidate = [['crm'], ['dashboard']];
  const move = useApiMutation(
    ({ id, stageId, position }: { id: string; stageId: string; position: number }) =>
      api.post<Lead>(`/crm/leads/${id}/move`, { stageId, position }),
    {
      invalidate,
    },
  );
  const save = useApiMutation(
    ({ id, form }: { id: string | null; form: LeadForm }) => {
      const body = {
        title: form.title,
        partnerId: form.partnerId || null,
        contactName: form.contactName,
        email: form.email,
        phone: form.phone,
        expectedRevenue: Number(form.expectedRevenue) || 0,
        probability: Number(form.probability) || 0,
        priority: form.priority,
        notes: form.notes,
        ...(id ? {} : form.stageId ? { stageId: form.stageId } : {}),
      };
      return id ? api.patch<Lead>(`/crm/leads/${id}`, body) : api.post<Lead>('/crm/leads', body);
    },
    { invalidate, success: 'Opportunity saved', onSuccess: () => setEditing(null) },
  );
  const won = useApiMutation((id: string) => api.post<Lead>(`/crm/leads/${id}/won`), {
    invalidate,
    success: 'Marked as won',
    onSuccess: () => setEditing(null),
  });
  const lost = useApiMutation(
    ({ id, reason }: { id: string; reason: string }) => api.post<Lead>(`/crm/leads/${id}/lost`, { reason }),
    {
      invalidate,
      success: 'Marked as lost',
      onSuccess: () => {
        setLostFor(null);
        setEditing(null);
        setLostReason('');
      },
    },
  );
  const quote = useApiMutation((id: string) => api.post<Order>(`/crm/leads/${id}/quotation`, {}), {
    invalidate: [['crm'], ['contacts'], ['sales']],
    success: (o) => `Quotation ${o.number} created`,
    onSuccess: (o) => navigate(`/sales/${o.id}`),
  });
  const addStage = useApiMutation((name: string) => api.post<Stage>('/crm/stages', { name }), {
    invalidate: [['crm', 'stages']],
    success: 'Stage added',
    onSuccess: () => setNewStage(null),
  });

  const findColumn = (id: string) =>
    id in columns ? id : Object.keys(columns).find((k) => columns[k].includes(id));

  const onDragStart = ({ active }: DragStartEvent) => {
    const id = String(active.id);
    const stageId = findColumn(id)!;
    setActiveId(id);
    setOrigin({ stageId, index: columns[stageId].indexOf(id) });
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = findColumn(String(active.id));
    const to = findColumn(String(over.id));
    if (!from || !to || from === to) return;
    setColumns((prev) => {
      const target = [...prev[to]];
      const overIndex = target.indexOf(String(over.id));
      target.splice(overIndex >= 0 ? overIndex : target.length, 0, String(active.id));
      return { ...prev, [from]: prev[from].filter((x) => x !== active.id), [to]: target };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id);
    const to = over ? findColumn(String(over.id)) : undefined;
    if (!to || !origin) {
      setActiveId(null);
      return;
    }
    let list = columns[to];
    const oldIndex = list.indexOf(id);
    const overIndex = list.indexOf(String(over!.id));
    if (overIndex >= 0 && overIndex !== oldIndex) list = arrayMove(list, oldIndex, overIndex);
    const next = { ...columns, [to]: list };
    setColumns(next);
    const position = list.indexOf(id);
    if (to !== origin.stageId || position !== origin.index) {
      // Optimistic: reflect the move in the cache right away so the board does not jump back.
      queryClient.setQueryData<List<Lead>>(['crm', 'leads'], (old) =>
        old ? { items: old.items.map((l) => (l.id === id ? { ...l, stageId: to } : l)) } : old,
      );
      move.mutate(
        { id, stageId: to, position },
        { onError: () => queryClient.invalidateQueries({ queryKey: ['crm', 'leads'] }) },
      );
    }
    setActiveId(null);
    setOrigin(null);
  };

  const openLead = (l: Lead) =>
    setEditing({
      lead: l,
      form: {
        title: l.title,
        partnerId: l.partnerId ?? '',
        contactName: l.contactName ?? '',
        email: l.email ?? '',
        phone: l.phone ?? '',
        expectedRevenue: l.expectedRevenue,
        probability: String(l.probability),
        priority: l.priority,
        notes: l.notes ?? '',
      },
    });
  const set = (patch: Partial<LeadForm>) =>
    editing && setEditing({ ...editing, form: { ...editing.form, ...patch } });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (editing) save.mutate({ id: editing.lead?.id ?? null, form: editing.form });
  };

  if (stagesQ.isLoading || leadsQ.isLoading) return <PageLoader />;
  const active = activeId ? byId.get(activeId) : null;
  const s = summaryQ.data;

  return (
    <>
      <PageHeader
        title="Pipeline"
        subtitle="Drag opportunities between stages as deals progress"
        actions={
          canWrite && (
            <>
              <Button variant="secondary" onClick={() => setNewStage('')}>
                Add stage
              </Button>
              <Button onClick={() => setEditing({ lead: null, form: blank })}>
                <Plus className="size-4" /> New opportunity
              </Button>
            </>
          )
        }
      />
      {s && (
        <div className="mb-6 grid gap-3 sm:grid-cols-4">
          <Stat label="Open" value={s.open} />
          <Stat label="Won" value={s.won} />
          <Stat label="Pipeline" value={formatMoney(s.pipeline, currency)} />
          <Stat
            label="Weighted"
            value={formatMoney(s.weighted, currency)}
            hint="Expected revenue × probability"
          />
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-4">
          {stages.map((stage) => (
            <Column
              key={stage.id}
              stage={stage}
              currency={currency}
              canWrite={canWrite}
              leads={(columns[stage.id] ?? []).map((id) => byId.get(id)).filter((l): l is Lead => !!l)}
              onOpen={openLead}
              onAdd={() => setEditing({ lead: null, form: { ...blank, stageId: stage.id } })}
            />
          ))}
        </div>
        <DragOverlay>{active ? <LeadCard lead={active} currency={currency} overlay /> : null}</DragOverlay>
      </DndContext>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.lead ? editing.lead.title : 'New opportunity'}
        wide
        footer={
          <>
            {editing?.lead && canWrite && (
              <div className="mr-auto flex flex-wrap gap-2">
                {editing.lead.status !== 'won' && (
                  <Button
                    variant="secondary"
                    onClick={() => won.mutate(editing.lead!.id)}
                    loading={won.isPending}
                  >
                    <Trophy className="size-4" /> Won
                  </Button>
                )}
                <Button variant="danger" onClick={() => setLostFor(editing.lead)}>
                  <ThumbsDown className="size-4" /> Lost
                </Button>
                {has('sales') && can('sales.write') && (
                  <Button
                    variant="secondary"
                    onClick={() => quote.mutate(editing.lead!.id)}
                    loading={quote.isPending}
                  >
                    <FileText className="size-4" /> Quotation
                  </Button>
                )}
              </div>
            )}
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Close
            </Button>
            {canWrite && (
              <Button type="submit" form="lead-form" loading={save.isPending}>
                Save
              </Button>
            )}
          </>
        }
      >
        {editing && (
          <form id="lead-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <fieldset disabled={!canWrite} className="contents">
              <Field label="Opportunity" className="sm:col-span-2">
                {(id) => (
                  <Input
                    id={id}
                    required
                    autoFocus
                    placeholder="e.g. 200 bags for Riverside Café"
                    value={editing.form.title}
                    onChange={(e) => set({ title: e.target.value })}
                  />
                )}
              </Field>
              <Field
                label="Customer"
                hint="Leave empty for a new prospect; a customer is created when you quote."
              >
                {(id) => (
                  <Select
                    id={id}
                    value={editing.form.partnerId}
                    onChange={(e) => set({ partnerId: e.target.value })}
                  >
                    <option value="">- New prospect -</option>
                    {contactsQ.data?.items.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Contact name">
                {(id) => (
                  <Input
                    id={id}
                    value={editing.form.contactName}
                    onChange={(e) => set({ contactName: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Email">
                {(id) => (
                  <Input
                    id={id}
                    type="email"
                    value={editing.form.email}
                    onChange={(e) => set({ email: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Phone">
                {(id) => (
                  <Input
                    id={id}
                    value={editing.form.phone}
                    onChange={(e) => set({ phone: e.target.value })}
                  />
                )}
              </Field>
              <Field label={`Expected revenue (${currency})`}>
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    min="0"
                    step="0.01"
                    value={editing.form.expectedRevenue}
                    onChange={(e) => set({ expectedRevenue: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Probability (%)">
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    min="0"
                    max="100"
                    value={editing.form.probability}
                    onChange={(e) => set({ probability: e.target.value })}
                  />
                )}
              </Field>
              <div className="space-y-1.5">
                <span className="block text-sm font-medium text-neutral-700">Priority</span>
                <Priority
                  value={editing.form.priority}
                  onChange={canWrite ? (v) => set({ priority: v }) : undefined}
                />
              </div>
              <Field label="Notes" className="sm:col-span-2">
                {(id) => (
                  <Textarea
                    id={id}
                    value={editing.form.notes}
                    onChange={(e) => set({ notes: e.target.value })}
                  />
                )}
              </Field>
            </fieldset>
          </form>
        )}
      </Modal>

      <Modal
        open={!!lostFor}
        onClose={() => setLostFor(null)}
        title="Mark as lost"
        footer={
          <>
            <Button variant="secondary" onClick={() => setLostFor(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={lost.isPending}
              onClick={() => lostFor && lost.mutate({ id: lostFor.id, reason: lostReason })}
            >
              Mark as lost
            </Button>
          </>
        }
      >
        <Field label="Why was it lost?" hint="Optional. Helps you spot patterns later.">
          {(id) => (
            <Input
              id={id}
              autoFocus
              value={lostReason}
              onChange={(e) => setLostReason(e.target.value)}
              placeholder="Price, timing, competitor..."
            />
          )}
        </Field>
      </Modal>

      <Modal
        open={newStage !== null}
        onClose={() => setNewStage(null)}
        title="Add a stage"
        footer={
          <Button
            loading={addStage.isPending}
            disabled={!newStage?.trim()}
            onClick={() => newStage && addStage.mutate(newStage.trim())}
          >
            Add stage
          </Button>
        }
      >
        <Field label="Stage name">
          {(id) => (
            <Input id={id} autoFocus value={newStage ?? ''} onChange={(e) => setNewStage(e.target.value)} />
          )}
        </Field>
      </Modal>
      {!stages.length && (
        <Card className="p-6 text-sm text-neutral-500">
          No stages yet. Add your first stage to start tracking opportunities.
        </Card>
      )}
    </>
  );
}
