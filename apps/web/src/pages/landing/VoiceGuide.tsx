/**
 * "Talk to Oboo" on the homepage: an AI voice guide that answers visitors' questions about Oboo
 * and can take them to sign-up. It knows only what its prompt on ElevenLabs says, never any company's data.
 */
import { Mic } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import { SITE_AGENT_ID } from '../../components/assistant/agents';
import { Spinner } from '../../components/ui';

const AgentChat = lazy(() => import('../../components/assistant/AgentChat'));

const SUGGESTIONS = ['What can Oboo do for a clothing shop?', 'Which apps are there?', 'How do I start?'];

export function VoiceGuide({ signup }: { signup: string }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const clientTools = useMemo(
    () => ({
      open_sign_up: () => {
        navigate(signup);
        return 'The sign-up page is open.';
      },
    }),
    [navigate, signup],
  );

  if (!SITE_AGENT_ID) return null;
  return (
    <div className="lp-guide">
      {open ? (
        // Outside the page's own styles, which would restyle the panel's headings and text.
        createPortal(
          <div className="fixed inset-x-2 bottom-2 z-50 h-[min(560px,78vh)] sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[380px]">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center rounded-2xl border border-neutral-200 bg-white shadow-lift">
                  <Spinner />
                </div>
              }
            >
              <AgentChat
                className="h-full"
                agentId={SITE_AGENT_ID}
                title="Talk to Oboo"
                hint="Hi! Ask me how Oboo could run your shop or business, what each app does, or how to start. Tap the microphone to talk, or type."
                suggestions={SUGGESTIONS}
                clientTools={clientTools}
                onClose={() => setOpen(false)}
              />
            </Suspense>
          </div>,
          document.body,
        )
      ) : (
        <button className="lp-guide-btn" onClick={() => setOpen(true)}>
          <span className="lp-guide-mic" aria-hidden>
            <Mic />
          </span>
          Talk to Oboo
          <svg className="lp-guide-doodle" viewBox="0 0 60 24" aria-hidden>
            <path d="M4 18c8-10 14-12 20-6s12 4 18-4 10-4 14 0" />
          </svg>
        </button>
      )}
    </div>
  );
}
