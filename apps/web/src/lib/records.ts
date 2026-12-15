import { RECORD_APP, type FollowUpInput, type RecordType } from '@oboo/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { api } from './api';
import { useApiMutation } from './hooks';
import type { List, Member, MyFollowUps, RecordNotes } from './types';

const PATHS: Record<RecordType, string> = {
  contact: '/contacts',
  product: '/products',
  lead: '/crm',
  sale_order: '/sales',
  purchase_order: '/purchase',
  transfer: '/inventory/transfers',
  invoice: '/accounting/invoices',
};
export const pathOf = (type: RecordType, id: string) => `${PATHS[type]}/${id}`;

export const useNotes = (type: RecordType, id: string, limit: number) =>
  useQuery({
    queryKey: ['records', type, id, limit],
    queryFn: () => api.get<RecordNotes>(`/records/${type}/${id}/notes?limit=${limit}`),
    placeholderData: (previous) => previous,
  });

/** What I still have to do. Colleagues add to it too, so it asks again now and then. */
export const useMyFollowUps = () =>
  useQuery({
    queryKey: ['follow-ups'],
    queryFn: () => api.get<MyFollowUps>('/follow-ups'),
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
  });

export const useColleagues = (enabled = true) =>
  useQuery({
    queryKey: ['users'],
    queryFn: () => api.get<List<Member>>('/users'),
    enabled,
    select: (data) => data.items.filter((member) => member.status === 'active'),
  });

/** Everything that can be done with the notes and follow-ups of one record. */
export function useRecordActions(type: RecordType, id: string) {
  const options = { invalidate: [['follow-ups'], [RECORD_APP[type]]] };
  const url = `/records/${type}/${id}`;
  return {
    addNote: useApiMutation((text: string) => api.post(`${url}/notes`, { text }), options),
    removeNote: useApiMutation((noteId: string) => api.delete(`/notes/${noteId}`), options),
    plan: useApiMutation((input: FollowUpInput) => api.post(`${url}/follow-ups`, input), options),
    change: useApiMutation(
      ({ followUpId, input }: { followUpId: string; input: FollowUpInput }) =>
        api.patch(`/follow-ups/${followUpId}`, input),
      options,
    ),
    remove: useApiMutation((followUpId: string) => api.delete(`/follow-ups/${followUpId}`), options),
    finish: useApiMutation(
      ({ followUpId, done }: { followUpId: string; done: boolean }) =>
        api.post(`/follow-ups/${followUpId}/${done ? 'done' : 'undo'}`),
      options,
    ),
  };
}

// ---------- the filters of a list ----------

const lastSearch = new Map<string, string>();
/**
 * The address of a list with the filters it had when it was last open. A query in `path` chooses the tab,
 * for example "/inventory?tab=transfers", so filters of another tab don't count.
 */
export function listPath(path: string) {
  const [list, tab = ''] = path.split('?');
  const saved = lastSearch.get(list);
  return saved !== undefined && new URLSearchParams(saved).get('tab') === new URLSearchParams(tab).get('tab')
    ? list + saved
    : path;
}

/**
 * Filters that live in the address, so the browser's Back button brings them back. A filter that has its
 * starting value is left out of the address.
 */
export function useFilters<T extends Record<string, string>>(start: T) {
  const [params, setParams] = useSearchParams();
  const { pathname, search, key, state } = useLocation();
  const read = () =>
    Object.fromEntries(Object.keys(start).map((name) => [name, params.get(name) ?? start[name]])) as T;
  // The inputs need their value at once, and the address is written a moment later. So both exist.
  const [filters, setFilters] = useState(read);
  useEffect(() => {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(filters))
      if (value === start[name]) next.delete(name);
      else next.set(name, value);
    if (next.toString() !== params.toString()) setParams(next, { replace: true, state: OWN });
    // Only a change of the filters writes the address.
  }, [filters]);
  useEffect(() => {
    lastSearch.set(pathname, search);
    // Somebody opened a link to this list while it was open: take over the filters of the link.
    if (!state?.own) setFilters(read());
    // Only a new address counts.
  }, [key]);
  return [filters, (patch: Partial<T>) => setFilters((now) => ({ ...now, ...patch }))] as const;
}
const OWN = { own: true };
