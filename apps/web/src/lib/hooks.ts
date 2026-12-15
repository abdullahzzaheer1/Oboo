import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useToast } from '../components/toast';
import { errorMessage } from './api';

/** useMutation + cache invalidation + success/error toasts, the way every screen needs it. */
export function useApiMutation<TVars, TData>(
  mutationFn: (vars: TVars) => Promise<TData>,
  options: {
    invalidate?: unknown[][];
    success?: string | ((data: TData) => string);
    onSuccess?: (data: TData) => void;
  } = {},
) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn,
    onSuccess: (data) => {
      // Almost every change adds a line to the history of a record, so an open history asks again.
      [['records'], ...(options.invalidate ?? [])].forEach((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      );
      if (options.success)
        toast(typeof options.success === 'function' ? options.success(data) : options.success);
      options.onSuccess?.(data);
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });
}

/** Closes a menu when you press somewhere else, or Escape. Put the ref on the box around its button and the menu. */
export function useOutsideClose(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);
  return ref;
}
