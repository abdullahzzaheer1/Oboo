import { FOLLOW_UP_KINDS, RECORD_APP, type FollowUpKind, type RecordType } from '@oboo/shared';
import { ArrowDown, Check } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { errorMessage } from '../../lib/api';
import { addDays, timeAgo } from '../../lib/format';
import { useColleagues, useNotes, useRecordActions } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { FollowUp, PastItem } from '../../lib/types';
import { Button, Card, Input, Select, Spinner } from '../ui';
import { Due, Face, KindSign, KINDS, kindStyle } from './follow';

const SHORT = 30;
const DAY = 86_400_000;
const CARD = 'notes';

/** Notes, planned follow-ups and the history of one record. The same card stands on every record. */
export function Notes({ type, id }: { type: RecordType; id: string }) {
  const { me, can } = useSession();
  const writable = can(`${RECORD_APP[type]}.write`);
  const [limit, setLimit] = useState(SHORT);
  const { data, error, refetch } = useNotes(type, id, limit);
  const actions = useRecordActions(type, id);
  const [editing, setEditing] = useState<FollowUp | null>(null);

  return (
    <Card id={CARD} className="sc-notes">
      <h2 className="text-lg font-semibold tracking-tight">Notes and follow-ups</h2>
      {!data ? (
        error ? (
          <div className="mt-3 space-y-3 text-sm text-neutral-700">
            <p>The notes could not be loaded. {errorMessage(error)}</p>
            <Button variant="secondary" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="flex h-40 items-center justify-center">
            <Spinner />
          </div>
        )
      ) : (
        <>
          {data.planned.length > 0 && (
            <ul className="sc-papers" aria-label="Planned">
              {data.planned.map((f) => (
                <li key={f.id} style={kindStyle(f.kind)}>
                  <KindSign kind={f.kind} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium leading-snug text-neutral-900 [overflow-wrap:anywhere]">
                      {f.text}
                    </p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-700">
                      <Due follow={f} />
                      {KINDS[f.kind].label}
                      {f.assigneeName && `, ${f.assigneeName}`}
                      {writable && (
                        <button type="button" className="sc-small" onClick={() => setEditing(f)}>
                          Change<span className="sr-only">: {f.text}</span>
                        </button>
                      )}
                    </p>
                  </div>
                  {(writable || f.assigneeId === me?.user.id) && (
                    <button
                      type="button"
                      className="sc-finish"
                      title="Mark as done"
                      aria-label={`Mark as done: ${f.text}`}
                      disabled={actions.finish.isPending}
                      onClick={() => {
                        if (editing?.id === f.id) setEditing(null);
                        actions.finish.mutate({ followUpId: f.id, done: true });
                      }}
                    >
                      <Check className="size-5" strokeWidth={3} aria-hidden />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {writable && (
            <Write
              key={editing?.id ?? 'new'}
              actions={actions}
              today={data.today}
              editing={editing}
              onClose={() => setEditing(null)}
            />
          )}
          <ol className="sc-past" aria-label="History">
            {data.past.map((item) => (
              <Past
                key={`${item.type} ${item.id}`}
                item={item}
                mine={item.userId === me?.user.id}
                writable={writable}
                actions={actions}
              />
            ))}
            {!data.past.length && (
              <li>
                <p className="text-sm text-neutral-600">
                  Nothing yet. Notes from your team and every change show up here.
                </p>
              </li>
            )}
          </ol>
          {data.more && (
            <Button variant="secondary" className="mt-4 h-11 w-full" onClick={() => setLimit(500)}>
              Show older
            </Button>
          )}
        </>
      )}
    </Card>
  );
}

/**
 * On a phone the notes come after the details, so this stands at the top: what has to be done next, and the way
 * down to the notes.
 */
export function NextFollowUp({ type, id }: { type: RecordType; id: string }) {
  const { data } = useNotes(type, id, SHORT);
  const next = data?.planned[0];
  return (
    <button
      type="button"
      className="sc-jump"
      onClick={() => document.getElementById(CARD)?.scrollIntoView({ block: 'start' })}
    >
      <span className="min-w-0 flex-1 truncate">{next?.text ?? 'Notes and follow-ups'}</span>
      {next && <Due follow={next} />}
      <ArrowDown className="size-4 shrink-0" aria-hidden />
    </button>
  );
}

type Actions = ReturnType<typeof useRecordActions>;

/** Writes a note, plans a follow-up, or changes one that is planned. */
function Write({
  actions,
  today,
  editing,
  onClose,
}: {
  actions: Actions;
  today: string;
  editing: FollowUp | null;
  onClose: () => void;
}) {
  const { me } = useSession();
  const [mode, setMode] = useState<'note' | 'follow'>(editing ? 'follow' : 'note');
  const [text, setText] = useState(editing?.text ?? '');
  const [kind, setKind] = useState<FollowUpKind>(editing?.kind ?? 'call');
  const [due, setDue] = useState(editing?.dueDate ?? addDays(today, 1));
  const [who, setWho] = useState(editing?.assigneeId ?? me!.user.id);
  const colleagues = useColleagues(mode === 'follow');
  const box = useRef<HTMLTextAreaElement>(null);
  const people = colleagues.data ?? [me!.user];
  const busy = actions.addNote.isPending || actions.plan.isPending || actions.change.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    const onSuccess = () => setText('');
    const input = { kind, text: value, dueDate: due, assigneeId: who };
    if (editing) actions.change.mutate({ followUpId: editing.id, input }, { onSuccess: onClose });
    else if (mode === 'note') actions.addNote.mutate(value, { onSuccess });
    else actions.plan.mutate(input, { onSuccess });
  };
  const choose = (next: 'note' | 'follow') => {
    setMode(next);
    box.current?.focus();
  };

  return (
    <form onSubmit={submit} className="sc-write" data-mode={mode}>
      {editing ? (
        <p className="font-semibold">Change the follow-up</p>
      ) : (
        <div className="sc-modes" role="group" aria-label="What to add">
          <button type="button" aria-pressed={mode === 'note'} onClick={() => choose('note')}>
            Write a note
          </button>
          <button type="button" aria-pressed={mode === 'follow'} onClick={() => choose('follow')}>
            Plan a follow-up
          </button>
        </div>
      )}
      {mode === 'follow' && (
        <div className="sc-kinds" role="group" aria-label="Kind of follow-up">
          {FOLLOW_UP_KINDS.map((k) => {
            const { label, icon: Icon } = KINDS[k];
            return (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                style={kindStyle(k)}
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </button>
            );
          })}
        </div>
      )}
      <textarea
        ref={box}
        autoFocus={!!editing}
        aria-label={mode === 'note' ? 'Note' : 'What has to be done'}
        rows={2}
        maxLength={mode === 'note' ? 5000 : 500}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={mode === 'note' ? 'What should your team know?' : 'What has to be done?'}
      />
      {mode === 'follow' && (
        <div className="sc-pick" role="group" aria-label="When">
          {(
            [
              ['Today', 0],
              ['Tomorrow', 1],
              ['Next week', 7],
            ] as const
          ).map(([label, days]) => (
            <button
              key={label}
              type="button"
              aria-pressed={due === addDays(today, days)}
              onClick={() => setDue(addDays(today, days))}
            >
              {label}
            </button>
          ))}
          <label className="sc-date">
            <span className="sr-only">Another day</span>
            <Input type="date" required value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {mode === 'follow' ? (
          <label className="flex min-w-0 items-center gap-2 text-sm text-neutral-700">
            Who
            <Select className="h-11 w-36" value={who} onChange={(e) => setWho(e.target.value)}>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
              {editing?.assigneeId && !people.some((p) => p.id === editing.assigneeId) && (
                <option value={editing.assigneeId}>{editing.assigneeName ?? 'Someone who left'}</option>
              )}
            </Select>
          </label>
        ) : (
          <span className="text-sm text-neutral-600">Only your team sees this.</span>
        )}
        <span className="ml-auto flex flex-wrap justify-end gap-2">
          {editing && (
            <>
              <Button
                variant="danger"
                className="h-11"
                loading={actions.remove.isPending}
                onClick={() => actions.remove.mutate(editing.id, { onSuccess: onClose })}
              >
                Remove
              </Button>
              <Button variant="secondary" className="h-11" onClick={onClose}>
                Cancel
              </Button>
            </>
          )}
          <Button type="submit" className="h-11" disabled={!text.trim()} loading={busy}>
            {editing ? 'Save' : mode === 'note' ? 'Add note' : 'Plan it'}
          </Button>
        </span>
      </div>
    </form>
  );
}

/** One line of the history: a note with a face, a follow-up that was done, or a change that Oboo wrote down. */
function Past({
  item,
  mine,
  writable,
  actions,
}: {
  item: PastItem;
  mine: boolean;
  writable: boolean;
  actions: Actions;
}) {
  const [asking, setAsking] = useState(false);
  const name = item.userName ?? 'Someone who left';
  const when = (
    <time dateTime={item.at} title={new Date(item.at).toLocaleString()}>
      {timeAgo(item.at)}
    </time>
  );
  if (item.type === 'change')
    return (
      <li data-auto="">
        <span className="sc-dot" aria-hidden />
        <p className="min-w-0 text-sm text-neutral-600 [overflow-wrap:anywhere]">
          {item.text}.{' '}
          <span className="text-neutral-500">
            {name}, {when}
          </span>
        </p>
      </li>
    );
  const fresh = Date.now() - Date.parse(item.at) < DAY;
  return (
    <li>
      <Face name={name} />
      <div className="min-w-0">
        <p className="text-sm">
          <b className="font-semibold">{name}</b> <span className="text-neutral-500">{when}</span>
        </p>
        <p className="mt-0.5 whitespace-pre-line text-[15px] leading-relaxed text-neutral-800 [overflow-wrap:anywhere]">
          {item.kind && (
            <span className="sc-was">
              <Check className="size-3.5" strokeWidth={3} aria-hidden />
              {KINDS[item.kind].label} done
            </span>
          )}
          {item.text}
        </p>
        {item.type === 'follow_up' && fresh && (writable || mine) && (
          <button
            type="button"
            className="sc-small"
            disabled={actions.finish.isPending}
            onClick={() => actions.finish.mutate({ followUpId: item.id, done: false })}
          >
            Not done yet<span className="sr-only">: {item.text}</span>
          </button>
        )}
        {item.type === 'note' && mine && writable && (
          <span className="flex items-center gap-3 text-sm text-neutral-600">
            {asking ? (
              <>
                Remove this note?
                <button
                  type="button"
                  className="sc-small"
                  disabled={actions.removeNote.isPending}
                  onClick={() => actions.removeNote.mutate(item.id)}
                >
                  Yes, remove
                </button>
                <button type="button" className="sc-small" onClick={() => setAsking(false)}>
                  Keep it
                </button>
              </>
            ) : (
              <button type="button" className="sc-small" onClick={() => setAsking(true)}>
                Remove<span className="sr-only"> note: {item.text}</span>
              </button>
            )}
          </span>
        )}
      </div>
    </li>
  );
}
