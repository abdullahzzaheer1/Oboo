/** The small parts of a follow-up that lists, records and the top bar share. */
import type { FollowUpKind } from '@oboo/shared';
import { ListTodo, Mail, Phone, Users, type LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { formatDate, plural } from '../../lib/format';
import type { FollowUp } from '../../lib/types';
import { cx } from '../ui';

export const KINDS: Record<
  FollowUpKind,
  { label: string; icon: LucideIcon; color: string; paper: string; ink?: boolean }
> = {
  call: { label: 'Call', icon: Phone, color: '#0e8577', paper: '#def2ee' },
  email: { label: 'Email', icon: Mail, color: '#1d5fa6', paper: '#e3eefa' },
  meeting: { label: 'Meeting', icon: Users, color: '#c93a73', paper: '#fdeaf1' },
  todo: { label: 'To do', icon: ListTodo, color: '#f5b301', paper: '#fff5d6', ink: true },
};

export const kindStyle = (kind: FollowUpKind) => {
  const { color, paper, ink } = KINDS[kind];
  return { '--c': color, '--paper': paper, '--on': ink ? '#2a1608' : '#fff' } as CSSProperties;
};

export function KindSign({ kind }: { kind: FollowUpKind }) {
  const Icon = KINDS[kind].icon;
  return (
    <span className="sc-kind" style={kindStyle(kind)}>
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

const dueText = ({ dueIn, dueDate }: FollowUp) =>
  dueIn < 0
    ? `${plural(-dueIn, 'day')} late`
    : dueIn === 0
      ? 'Today'
      : dueIn === 1
        ? 'Tomorrow'
        : dueIn < 7
          ? `In ${dueIn} days`
          : formatDate(dueDate);

/** When something has to happen. Late is red, today is yellow, later is plain. */
export function Due({ follow }: { follow: FollowUp }) {
  const { icon: Icon, label } = KINDS[follow.kind];
  return (
    <span
      className="sc-due"
      data-when={follow.dueIn < 0 ? 'late' : follow.dueIn === 0 ? 'today' : 'later'}
      title={`${label}: ${follow.text}`}
    >
      <Icon className="size-3.5" aria-hidden />
      <span className="sr-only">{label}, </span>
      {dueText(follow)}
    </span>
  );
}

/** Always the same colour for the same name. White is readable on all of them. */
const INKS = ['#b94305', '#0a6b60', '#1d5fa6', '#8f2450', '#7a3d1b', '#5b3f99'];
export const inkOf = (name: string) =>
  INKS[[...name].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)!) >>> 0, 7) % INKS.length];

export function Face({ name, small }: { name: string | null | undefined; small?: boolean }) {
  if (!name) return null;
  return (
    <span
      title={name}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        small ? 'size-6 text-xs' : 'size-9 text-sm',
      )}
      style={{ background: inkOf(name) }}
    >
      <span aria-hidden>{[...name][0].toUpperCase()}</span>
      <span className="sr-only">{name}</span>
    </span>
  );
}
