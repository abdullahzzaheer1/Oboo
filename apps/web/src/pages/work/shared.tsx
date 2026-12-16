/** Pieces the Employees, Projects and Helpdesk screens share. */
import { useQuery } from '@tanstack/react-query';
import { inkOf } from '../../components/screens/follow';
import { api } from '../../lib/api';

/** The people of the company who can be given a task or a ticket. */
export function useTeam() {
  return useQuery({
    queryKey: ['users'],
    queryFn: () => api.get<{ items: { id: string; name: string; status: string }[] }>('/users'),
    select: (data) => data.items.filter((p) => p.status === 'active'),
    staleTime: 60_000,
  });
}

/**
 * A link that opens one record in a window over the list, keeping the list's filters in the
 * address, so Back closes it again.
 */
export function openLink<T extends Record<string, string>>(filters: T, start: T, id: string) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value !== start[key] && key !== 'open') params.set(key, value);
  params.set('open', id);
  return `?${params}`;
}

/** A coloured round letter for a person or a company. */
export function Initial({ name, size = 9 }: { name: string; size?: 7 | 9 }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-xl font-semibold text-white ${size === 7 ? 'size-7 text-xs' : 'size-9'}`}
      style={{ background: inkOf(name) }}
      aria-hidden
    >
      {[...name][0]?.toUpperCase()}
    </span>
  );
}
