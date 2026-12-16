/**
 * "Ask Oboo" in the top bar: the in-app helper. It answers from /assistant/summary, which holds
 * only what the signed-in person may read, and it can open an app's page.
 */
import type { ModuleKey } from '@oboo/shared';
import { MODULE_MAP } from '@oboo/shared';
import { lazy, Suspense, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import { api } from '../../lib/api';
import { appPath } from '../../lib/apps';
import { useSession } from '../../lib/session';
import { Spinner } from '../ui';
import { APP_AGENT_ID } from './agents';
import { Orb } from './Orb';

const AgentChat = lazy(() => import('./AgentChat'));

const SUGGESTIONS = ["How are today's sales?", 'Which products are running low?', 'Who still owes us money?'];

export function AppHelper() {
  const { me } = useSession();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const clientTools = useMemo(
    () => ({
      get_business_summary: async () => JSON.stringify(await api.get('/assistant/summary')),
      open_page: ({ page }: { page?: unknown }) => {
        if (page === 'home') navigate('/');
        else if (page === 'settings') navigate('/settings');
        else if (typeof page === 'string' && me?.modules.includes(page as ModuleKey))
          navigate(appPath(page as ModuleKey));
        else return `The ${String(page)} app is not installed in this company.`;
        return `Opened ${page === 'home' || page === 'settings' ? page : MODULE_MAP[page as ModuleKey].name}.`;
      },
    }),
    [me, navigate],
  );

  if (!APP_AGENT_ID || !me?.tenant) return null;
  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 py-1 pl-1 pr-3 text-sm font-medium text-brand-800 hover:bg-brand-100"
      >
        <Orb small />
        <span className="hidden sm:inline">Ask Oboo</span>
        <span className="sr-only sm:hidden">Ask Oboo</span>
      </button>
      {open &&
        // Not inside the top bar: its blurred background would hold the panel inside its own box.
        createPortal(
          <div className="fixed inset-x-2 bottom-2 top-16 z-50 sm:inset-x-auto sm:right-4 sm:top-20 sm:bottom-4 sm:w-[400px]">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center rounded-2xl border border-neutral-200 bg-white shadow-lift">
                  <Spinner />
                </div>
              }
            >
              <AgentChat
                className="h-full"
                agentId={APP_AGENT_ID}
                title="Ask Oboo"
                hint={
                  <>
                    Ask about <strong>{me.tenant.name}</strong>: sales, money owed, stock, deals, tickets. You
                    can write in English or Roman Urdu. The helper only reads; it never changes anything.
                  </>
                }
                suggestions={SUGGESTIONS}
                dynamicVariables={{ user_name: me.user.name.split(' ')[0], company_name: me.tenant.name }}
                clientTools={clientTools}
                onClose={() => setOpen(false)}
              />
            </Suspense>
          </div>,
          document.body,
        )}
    </>
  );
}
