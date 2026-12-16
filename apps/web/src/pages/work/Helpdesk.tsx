/** Helpdesk: customer problems as tickets. Urgent ones come first; solved ones go to the end. */
import { ticketSchema, type TicketStatus } from '@oboo/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { LifeBuoy, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { PartnerSelect } from '../../components/PartnerSelect';
import { Band } from '../../components/screens/Band';
import { AreaField, SelectField, TextField } from '../../components/screens/form';
import { Failed } from '../../components/screens/RecordPage';
import { Records, RowTitle, type Col } from '../../components/screens/Records';
import { NoMatch, Pills, SearchBox, Tools } from '../../components/screens/tools';
import { Badge, Button, EmptyState, Modal, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { plural, timeAgo } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useFilters } from '../../lib/records';
import { useSession } from '../../lib/session';
import { Initial, openLink, useTeam } from './shared';

interface Ticket {
  id: string;
  number: string;
  subject: string;
  description: string | null;
  partnerId: string | null;
  partnerName: string | null;
  priority: 'low' | 'normal' | 'urgent';
  status: TicketStatus;
  assigneeId: string | null;
  assigneeName: string | null;
  createdAt: string;
}
interface TicketList {
  items: Ticket[];
  counts: { all: number; waiting: number; new: number; open: number; solved: number; urgent: number };
}

const START = { find: '', status: 'waiting', open: '' };
const STATUS: Record<TicketStatus, { label: string; tone: 'info' | 'warning' | 'success' }> = {
  new: { label: 'New', tone: 'info' },
  open: { label: 'Being worked on', tone: 'warning' },
  solved: { label: 'Solved', tone: 'success' },
};

const COLS: Col<Ticket>[] = [
  {
    key: 'subject',
    head: 'Problem',
    on: 'title',
    cell: (t) => <RowTitle small={`${t.number} · ${timeAgo(t.createdAt)}`}>{t.subject}</RowTitle>,
  },
  { key: 'customer', head: 'Customer', cell: (t) => t.partnerName },
  {
    key: 'priority',
    head: 'Priority',
    cell: (t) =>
      t.priority === 'urgent' ? (
        <Badge tone="danger">Urgent</Badge>
      ) : t.priority === 'low' ? (
        <Badge>Low</Badge>
      ) : null,
  },
  {
    key: 'who',
    head: 'Handled by',
    on: 'hide',
    cell: (t) =>
      t.assigneeName && (
        <span className="inline-flex items-center gap-2">
          <Initial name={t.assigneeName} size={7} />
          {t.assigneeName}
        </span>
      ),
  },
  {
    key: 'status',
    head: 'Status',
    on: 'side',
    cell: (t) => <Badge tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge>,
  },
];

export function Helpdesk() {
  const { can } = useSession();
  const writable = can('helpdesk.write');
  const [f, setFilters] = useFilters(START);
  const [adding, setAdding] = useState(false);
  const search = f.find.trim();
  const query = new URLSearchParams({
    limit: '200',
    ...(f.status !== 'all' && { status: f.status }),
    ...(search && { search }),
  }).toString();
  const { data, error, refetch } = useQuery({
    queryKey: ['helpdesk', 'tickets', query],
    queryFn: () => api.get<TicketList>(`/helpdesk/tickets?${query}`),
    placeholderData: keepPreviousData,
  });
  if (!data) return error ? <Failed error={error} retry={refetch} /> : <PageLoader />;
  const { items, counts } = data;
  const opened = f.open ? items.find((t) => t.id === f.open) : undefined;
  return (
    <>
      <Band
        app="helpdesk"
        title="Helpdesk"
        news={
          counts.all
            ? counts.waiting
              ? `${plural(counts.waiting, 'problem')} waiting${counts.urgent ? `, ${counts.urgent} urgent` : ''}.`
              : 'Every problem is solved.'
            : 'When a customer has a problem, write it here and solve it step by step.'
        }
        actions={
          writable && (
            <Button className="h-11" onClick={() => setAdding(true)}>
              <Plus className="size-4" aria-hidden />
              New ticket
            </Button>
          )
        }
      />
      {counts.all === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={<LifeBuoy className="size-5" />}
            title="No tickets yet"
            text="A wrong size, a late parcel, a question: each one becomes a numbered ticket."
          />
        </div>
      ) : (
        <>
          <Tools>
            <Pills
              value={f.status}
              onChange={(status) => setFilters({ status })}
              items={[
                { value: 'waiting', label: 'Waiting', count: counts.waiting },
                { value: 'new', label: 'New', count: counts.new },
                { value: 'open', label: 'Being worked on', count: counts.open },
                { value: 'solved', label: 'Solved', count: counts.solved },
                { value: 'all', label: 'All', count: counts.all },
              ]}
            />
            <SearchBox
              value={f.find}
              onChange={(find) => setFilters({ find })}
              label="Search problem, number or customer"
            />
          </Tools>
          {items.length ? (
            <Records rows={items} cols={COLS} to={(t) => openLink(f, START, t.id)} />
          ) : (
            <NoMatch what="ticket" onClear={() => setFilters({ find: '', status: 'all' })} />
          )}
        </>
      )}
      {adding && <TicketForm onClose={() => setAdding(false)} />}
      {opened && (
        <TicketForm
          key={opened.id}
          ticket={opened}
          readOnly={!writable}
          onClose={() => setFilters({ open: '' })}
        />
      )}
    </>
  );
}

function TicketForm({
  ticket,
  readOnly,
  onClose,
}: {
  ticket?: Ticket;
  readOnly?: boolean;
  onClose: () => void;
}) {
  const { has, me } = useSession();
  const team = useTeam().data ?? [];
  const [v, setV] = useState({
    subject: ticket?.subject ?? '',
    description: ticket?.description ?? '',
    partnerId: ticket?.partnerId ?? '',
    priority: ticket?.priority ?? 'normal',
    status: ticket?.status ?? 'new',
    assigneeId: ticket?.assigneeId ?? '',
  });
  const set = (patch: Partial<typeof v>) => setV({ ...v, ...patch });
  const save = useApiMutation(
    (body: typeof v) =>
      ticket
        ? api.patch<Ticket>(`/helpdesk/tickets/${ticket.id}`, body)
        : api.post<Ticket>('/helpdesk/tickets', body),
    {
      invalidate: [['helpdesk'], ['dashboard']],
      success: (t) =>
        t.status === 'solved' && ticket?.status !== 'solved' ? `${t.number} solved` : `${t.number} saved`,
      onSuccess: onClose,
    },
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ticketSchema.safeParse(v).success) save.mutate(v);
  };
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={ticket ? `${ticket.number}: ${ticket.subject}` : 'New ticket'}
      footer={
        readOnly ? (
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Close
          </Button>
        ) : (
          <>
            {ticket && ticket.status !== 'solved' && (
              <Button
                variant="secondary"
                className="mr-auto h-11"
                disabled={save.isPending}
                onClick={() => save.mutate({ ...v, status: 'solved' })}
              >
                Mark solved
              </Button>
            )}
            <Button variant="secondary" className="h-11" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="ticket-form" className="h-11" loading={save.isPending}>
              {ticket ? 'Save' : 'Open ticket'}
            </Button>
          </>
        )
      }
    >
      <form id="ticket-form" onSubmit={submit}>
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="The problem"
            className="sm:col-span-2"
            required
            maxLength={200}
            autoFocus={!ticket}
            placeholder="Wrong size delivered"
            value={v.subject}
            onChange={(subject) => set({ subject })}
          />
          {has('contacts') && (
            <PartnerSelect
              label="Customer"
              role="customer"
              empty="No customer"
              value={v.partnerId}
              onChange={(partnerId) => set({ partnerId })}
            />
          )}
          <SelectField
            label="Priority"
            value={v.priority}
            onChange={(priority) => set({ priority: priority as Ticket['priority'] })}
          >
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="urgent">Urgent</option>
          </SelectField>
          <SelectField label="Handled by" value={v.assigneeId} onChange={(assigneeId) => set({ assigneeId })}>
            <option value="">Nobody yet</option>
            {team.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id === me?.user.id ? `${p.name} (me)` : p.name}
              </option>
            ))}
          </SelectField>
          {ticket && (
            <SelectField
              label="Status"
              value={v.status}
              onChange={(status) => set({ status: status as TicketStatus })}
            >
              <option value="new">New</option>
              <option value="open">Being worked on</option>
              <option value="solved">Solved</option>
            </SelectField>
          )}
          <AreaField
            label="What happened"
            className="sm:col-span-2"
            rows={5}
            maxLength={5000}
            value={v.description}
            onChange={(description) => set({ description })}
          />
        </fieldset>
      </form>
    </Modal>
  );
}
