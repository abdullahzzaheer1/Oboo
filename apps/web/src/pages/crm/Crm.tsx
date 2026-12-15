import { fromCents, toCents } from '@oboo/shared';
import { ArrowDown, ArrowUp, ChartColumn, Columns3, List, Plus, SlidersHorizontal } from 'lucide-react';
import { useState, type CSSProperties, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Band } from '../../components/screens/Band';
import { Due, Face } from '../../components/screens/follow';
import { useDraft } from '../../components/screens/form';
import { Failed } from '../../components/screens/RecordPage';
import { Records, RowTitle, type Col } from '../../components/screens/Records';
import { stageLook } from '../../components/screens/steps';
import { Chip, NoMatch, SearchBox, Tools } from '../../components/screens/tools';
import { Button, EmptyState, Field, Input, Modal, PageLoader, Select } from '../../components/ui';
import { api } from '../../lib/api';
import { addDays, localToday, plural, roundMoney, shortDate } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { pathOf, useFilters } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { CrmSetup, Lead, Stage } from '../../lib/types';
import { Board } from './Board';
import {
  CHANGED,
  customerOf,
  dealBody,
  DealFields,
  newDeal,
  Stars,
  TagList,
  useDeals,
  useSetup,
  useStages,
} from './deal';

const START = {
  find: '',
  status: '',
  mine: '',
  due: '',
  none: '',
  top: '',
  soon: '',
  tag: '',
  source: '',
  view: '',
  sort: 'due',
  down: '',
};
type SortKey = 'title' | 'stage' | 'value' | 'closing' | 'due';

/** Everything a search looks in: the deal, the customer, its tags, source and the company's own fields. */
const words = (d: Lead) =>
  [d.title, d.partnerName, d.contactName, d.source, ...d.tags, ...Object.values(d.custom)]
    .join(' ')
    .toLowerCase();

const sum = (deals: Lead[], part = (_: Lead) => 1) =>
  fromCents(Math.round(deals.reduce((total, d) => total + toCents(d.expectedRevenue) * part(d), 0)));

/** The pipeline: every deal on a board or in a list, with one set of filters for both. */
export function Crm() {
  const { me, can, currency } = useSession();
  const writable = can('crm.write');
  const canSetup = can('crm.setup');
  const [f, setFilters] = useFilters(START);
  const lost = f.status === 'lost';
  const stagesQ = useStages();
  const setupQ = useSetup();
  const activeQ = useDeals('active');
  const lostQ = useDeals('lost', lost);
  const [adding, setAdding] = useState<{ stageId?: string } | null>(null);
  const [stageOpen, setStageOpen] = useState(false);

  const failed = [stagesQ, setupQ, activeQ, lostQ].find((q) => q.isError && !q.data);
  if (failed) return <Failed error={failed.error} retry={failed.refetch} />;
  if (!stagesQ.data || !setupQ.data || !activeQ.data) return <PageLoader />;
  const stages = stagesQ.data;
  const setup = setupQ.data;
  const all = activeQ.data;

  const find = f.find.trim().toLowerCase();
  const weekEnd = addDays(localToday(), 6);
  const show = (d: Lead) =>
    (!find || words(d).includes(find)) &&
    (!f.status || d.status === f.status) &&
    (!f.mine || d.ownerId === me?.user.id) &&
    (!f.due || (!!d.next && d.next.dueIn <= 0)) &&
    (!f.none || (!d.next && d.status === 'open')) &&
    (!f.top || d.priority === 3) &&
    (!f.soon || (d.status === 'open' && !!d.closingDate && d.closingDate <= weekEnd)) &&
    (!f.tag || d.tags.includes(f.tag)) &&
    (!f.source || d.source === f.source);
  const filtered = !!(find || f.status || f.mine || f.due || f.none || f.top || f.soon || f.tag || f.source);
  const shown = (lost ? (lostQ.data ?? []) : all).filter(show);
  const clear = () =>
    setFilters({ find: '', status: '', mine: '', due: '', none: '', top: '', soon: '', tag: '', source: '' });
  const tags = [...new Set([...setup.tags, ...all.flatMap((d) => d.tags)])];
  const sources = [...new Set([...setup.sources, ...all.flatMap((d) => (d.source ? [d.source] : []))])];

  // A board needs width. On a phone the list is the better start.
  const board =
    !lost && (f.view ? f.view === 'board' : !matchMedia('(max-width: 640px)').matches) && stages.length > 0;
  const open = all.filter((d) => d.status === 'open');
  const late = open.filter((d) => d.next && d.next.dueIn < 0).length;

  return (
    <>
      <Band
        app="crm"
        title="Deals"
        news={
          open.length ? (
            <>
              {late > 0 && (
                <>
                  <b>{plural(late, 'follow-up')}</b> {late === 1 ? 'is' : 'are'} late.{' '}
                </>
              )}
              {roundMoney(sum(open), currency)} in {plural(open.length, 'open deal')}. Counting the chance of
              winning,{' '}
              {roundMoney(
                sum(open, (d) => d.probability / 100),
                currency,
              )}
              .
            </>
          ) : (
            'No open deal right now.'
          )
        }
        actions={
          <>
            <Link to="/crm/reports" className="sc-link-button">
              <ChartColumn className="size-4" aria-hidden />
              Reports
            </Link>
            {canSetup && (
              <Link to="/crm/setup" className="sc-link-button">
                <SlidersHorizontal className="size-4" aria-hidden />
                Set up
              </Link>
            )}
            {writable && stages.length > 0 && (
              <Button className="h-11" onClick={() => setAdding({})}>
                <Plus className="size-4" aria-hidden />
                New deal
              </Button>
            )}
          </>
        }
      />
      <Tools>
        <SearchBox
          value={f.find}
          onChange={(find) => setFilters({ find })}
          label="Search deals or customers"
        />
        <div className="min-w-0 flex-[1_1_130px] sm:w-40 sm:flex-none">
          <Select
            className="h-11 text-base sm:text-sm"
            aria-label="Which deals"
            value={f.status}
            onChange={(e) => setFilters({ status: e.target.value })}
          >
            <option value="">Open and won</option>
            <option value="open">Open</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
          </Select>
        </div>
        {!lost && (
          <div className="sc-switch" role="group" aria-label="View">
            <button type="button" aria-pressed={board} onClick={() => setFilters({ view: 'board' })}>
              <Columns3 className="size-4" aria-hidden />
              Board
            </button>
            <button type="button" aria-pressed={!board} onClick={() => setFilters({ view: 'list' })}>
              <List className="size-4" aria-hidden />
              List
            </button>
          </div>
        )}
        <div className="sc-chips">
          {(
            [
              ['mine', 'My deals'],
              ['due', 'Follow-up due'],
              ['none', 'No follow-up'],
              ['top', 'Top priority'],
              ['soon', 'Closing this week'],
            ] as const
          ).map(([key, label]) => (
            <Chip key={key} on={!!f[key]} onClick={() => setFilters({ [key]: f[key] ? '' : '1' })}>
              {label}
            </Chip>
          ))}
          {tags.length > 0 && (
            <Select
              className="h-10 w-auto text-base sm:text-sm"
              aria-label="Tag"
              value={f.tag}
              onChange={(e) => setFilters({ tag: e.target.value })}
            >
              <option value="">Any tag</option>
              {tags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          )}
          {sources.length > 0 && (
            <Select
              className="h-10 w-auto text-base sm:text-sm"
              aria-label="Source"
              value={f.source}
              onChange={(e) => setFilters({ source: e.target.value })}
            >
              <option value="">Any source</option>
              {sources.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          )}
          {filtered && (
            <p className="text-sm text-neutral-700">
              {plural(shown.length, 'deal')}, {roundMoney(sum(shown), currency)}
              <button type="button" className="sc-small ml-3 min-h-11" onClick={clear}>
                Show all
              </button>
            </p>
          )}
        </div>
      </Tools>

      {lost && !lostQ.data ? (
        <PageLoader />
      ) : filtered && !shown.length ? (
        <NoMatch what="deal" onClear={clear} />
      ) : board ? (
        <Board
          stages={stages}
          setup={setup}
          show={show}
          writable={writable}
          canSetup={canSetup}
          onAdd={(stageId) => setAdding({ stageId })}
          onAddStage={() => setStageOpen(true)}
        />
      ) : shown.length ? (
        <DealList
          deals={shown}
          stages={stages}
          sort={f.sort as SortKey}
          down={!!f.down}
          setSort={setFilters}
        />
      ) : (
        <EmptyState
          title={stages.length ? 'No deals yet' : 'No stages yet'}
          text={
            stages.length
              ? 'A deal is a sale you hope to make. Add one, plan the next call, and move it along.'
              : 'Stages are the steps of a sale, such as New and Proposal. Add the first one to begin.'
          }
          action={
            canSetup &&
            !stages.length && (
              <Button className="h-11" onClick={() => setStageOpen(true)}>
                Add a stage
              </Button>
            )
          }
        />
      )}
      {adding && <NewDeal setup={setup} stageId={adding.stageId} onClose={() => setAdding(null)} />}
      {stageOpen && <NewStage onClose={() => setStageOpen(false)} />}
    </>
  );
}

function DealList({
  deals,
  stages,
  sort,
  down,
  setSort,
}: {
  deals: Lead[];
  stages: Stage[];
  sort: SortKey;
  down: boolean;
  setSort: (patch: { sort: string; down: string }) => void;
}) {
  const { currency } = useSession();
  const rank = (d: Lead) =>
    ({
      title: d.title.toLowerCase(),
      stage: stages.findIndex((s) => s.id === d.stageId),
      value: Number(d.expectedRevenue),
      closing: d.closingDate ?? '9999',
      // Deals without a follow-up come after every day.
      due: d.next?.dueDate ?? '9999',
    })[sort];
  const rows = deals
    .map((deal) => ({ deal, by: rank(deal) }))
    .sort((a, b) => (a.by < b.by ? -1 : a.by > b.by ? 1 : 0) * (down ? -1 : 1))
    .map(({ deal }) => deal);
  const head = (key: SortKey, text: string) => {
    const Arrow = down ? ArrowDown : ArrowUp;
    return (
      <button
        type="button"
        className="sc-sort"
        aria-label={`Sort by ${text.toLowerCase()}`}
        // Biggest value first, everything else from the start.
        onClick={() => setSort({ sort: key, down: (sort === key ? !down : key === 'value') ? '1' : '' })}
      >
        {text}
        {sort === key && <Arrow className="size-3.5" aria-hidden />}
      </button>
    );
  };
  const cols: Col<Lead>[] = [
    {
      key: 'title',
      head: head('title', 'Deal'),
      on: 'title',
      cell: (d) => (
        <>
          <RowTitle small={customerOf(d)}>{d.title}</RowTitle>
          <TagList tags={d.tags} />
        </>
      ),
    },
    {
      key: 'stage',
      head: head('stage', 'Stage'),
      cell: (d) =>
        d.status === 'lost' ? (
          <span className="text-rose-700 [overflow-wrap:anywhere]">
            Lost{d.lostReason && `: ${d.lostReason}`}
          </span>
        ) : (
          <span className="sc-spot" style={{ '--c': stageLook(stages, d.stageId).color } as CSSProperties}>
            {stages.find((s) => s.id === d.stageId)?.name}
          </span>
        ),
    },
    {
      key: 'value',
      head: head('value', 'Value'),
      on: 'side',
      right: true,
      cell: (d) => <b className="font-semibold">{roundMoney(d.expectedRevenue, currency)}</b>,
    },
    { key: 'priority', head: 'Priority', on: 'hide', cell: (d) => <Stars value={d.priority} /> },
    {
      key: 'closing',
      head: head('closing', 'Closing'),
      on: 'hide',
      cell: (d) =>
        d.closingDate && (
          <span className={d.status === 'open' && d.closingDate < localToday() ? 'text-rose-700' : undefined}>
            {shortDate(d.closingDate)}
          </span>
        ),
    },
    {
      key: 'due',
      head: head('due', 'Follow-up'),
      cell: (d) =>
        d.next ? (
          <Due follow={d.next} />
        ) : (
          d.status === 'open' && <span className="text-sm text-neutral-600">No follow-up</span>
        ),
    },
    { key: 'owner', head: 'Who', on: 'end', cell: (d) => <Face name={d.ownerName} small /> },
  ];
  return <Records rows={rows} cols={cols} to={(d) => pathOf('lead', d.id)} />;
}

/** A new deal: on the board, or for one customer from their page. */
export function NewDeal({
  setup,
  stageId,
  partnerId,
  onClose,
}: {
  setup: CrmSetup;
  stageId?: string;
  partnerId?: string;
  onClose: () => void;
}) {
  const { me } = useSession();
  const { values, set } = useDraft(newDeal(me!.user.id, partnerId));
  const create = useApiMutation(
    () => api.post<Lead>('/crm/leads', { ...dealBody(values, setup), ...(stageId && { stageId }) }),
    { invalidate: [...CHANGED, ['contacts']], success: 'Deal added', onSuccess: onClose },
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(undefined);
  };
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="New deal"
      footer={
        <>
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="new-deal" className="h-11" loading={create.isPending}>
            Add deal
          </Button>
        </>
      }
    >
      <form id="new-deal" onSubmit={submit}>
        <DealFields values={values} set={set} setup={setup} />
      </form>
    </Modal>
  );
}

function NewStage({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const add = useApiMutation(() => api.post<Stage>('/crm/stages', { name: name.trim() }), {
    invalidate: [['crm', 'stages']],
    success: 'Stage added',
    onSuccess: onClose,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) add.mutate(undefined);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Add a stage"
      footer={
        <Button
          type="submit"
          form="new-stage"
          className="h-11"
          loading={add.isPending}
          disabled={!name.trim()}
        >
          Add stage
        </Button>
      }
    >
      <form id="new-stage" onSubmit={submit}>
        <Field label="Name" hint="It goes in front of Won, which is always the last stage.">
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
