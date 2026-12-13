import { useMutation, useQueryClient } from '@tanstack/react-query';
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
      options.invalidate?.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
      if (options.success)
        toast(typeof options.success === 'function' ? options.success(data) : options.success);
      options.onSuccess?.(data);
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });
}
