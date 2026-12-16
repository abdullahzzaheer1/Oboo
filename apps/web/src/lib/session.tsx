import { hasPermission, type ModuleKey, type SampleState } from '@oboo/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { api, ApiError } from './api';

export interface Me {
  user: { id: string; email: string; name: string; twoFactor: boolean };
  tenant: {
    id: string;
    name: string;
    slug: string;
    industry: string | null;
    plan: string;
    setupCompleted: boolean;
    settings: {
      currency?: string;
      country?: string;
      timezone?: string;
      fiscalYearStartMonth?: number;
      allowNegativeStock?: boolean;
    };
    /** Set in a sample company: the real company it was opened from. */
    sample: { originId: string; originName: string } | null;
    /** Everyone in this company must use 2-step sign-in. */
    requireTwoFactor: boolean;
  } | null;
  role: { key: string; name: string } | null;
  permissions: string[];
  modules: ModuleKey[];
  preferences: { appOrder?: ModuleKey[] };
  companies: { id: string; name: string; slug: string; sample: boolean }[];
  /** The sample company this person opened, if there is one. */
  sample: SampleState | null;
  /** The company asks for 2-step sign-in and this person has not turned it on yet. */
  twoFactorSetupRequired: boolean;
}

/** Signing in answers with the session, or asks for the code of the authenticator app first. */
export type SignIn = Me | { twoFactor: { ticket: string } };
export const needsCode = (r: SignIn): r is { twoFactor: { ticket: string } } =>
  'twoFactor' in r && !('user' in r);

interface Session {
  me: Me | null;
  loading: boolean;
  setMe: (me: Me | null) => void;
  logout: () => Promise<void>;
  can: (permission: string) => boolean;
  has: (module: ModuleKey) => boolean;
  currency: string;
}

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await api.get<Me>('/auth/me');
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
  });

  const setMe = useCallback((me: Me | null) => queryClient.setQueryData(['me'], me), [queryClient]);

  const value = useMemo<Session>(() => {
    const me = data ?? null;
    return {
      me,
      loading: isLoading,
      setMe,
      logout: async () => {
        await api.post('/auth/logout');
        // Say "signed out" first. After clear() the screen no longer hears about 'me', so it
        // kept showing the old company. Then forget everything else the last person loaded.
        queryClient.setQueryData(['me'], null);
        queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' });
      },
      can: (permission) => !!me && hasPermission(me.permissions, permission),
      has: (module) => !!me?.modules.includes(module),
      currency: me?.tenant?.settings.currency ?? 'USD',
    };
  }, [data, isLoading, setMe, queryClient]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>');
  return ctx;
}
