/**
 * A conversation with one of the ElevenLabs agents, typed or spoken. Typing opens a text-only session;
 * the microphone button opens a voice session. Loaded only when someone opens it.
 */
import { ConversationProvider, useConversation, type ClientTools } from '@elevenlabs/react';
import { Mic, MicOff, PhoneOff, Send, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Underline } from '../../pages/landing/Brush';
import { cx } from '../ui';
import { WORKLETS } from './agents';
import { Orb } from './Orb';

export interface AgentChatProps {
  agentId: string;
  title: string;
  /** Shown until the conversation starts. */
  hint: ReactNode;
  /** Questions to start with, one tap each. */
  suggestions?: string[];
  dynamicVariables?: Record<string, string>;
  clientTools: ClientTools;
  onClose: () => void;
  className?: string;
}

interface Line {
  id: number;
  who: 'you' | 'agent' | 'note';
  text: string;
}

export default function AgentChat(props: AgentChatProps) {
  return (
    <ConversationProvider>
      <Chat {...props} />
    </ConversationProvider>
  );
}

function Chat({
  agentId,
  title,
  hint,
  suggestions = [],
  dynamicVariables,
  clientTools,
  onClose,
  className,
}: AgentChatProps) {
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [voice, setVoice] = useState(false);
  const [wantVoice, setWantVoice] = useState(false);
  const voiceRef = useRef(false);
  const pending = useRef<string | null>(null);
  const nextId = useRef(0);
  const list = useRef<HTMLOListElement>(null);
  const add = (who: Line['who'], text: string) =>
    setLines((all) => [...all, { id: nextId.current++, who, text }]);

  const conversation = useConversation({
    clientTools,
    onConnect: () => {
      if (pending.current) conversation.sendUserMessage(pending.current);
      pending.current = null;
    },
    onMessage: ({ message, role }) => {
      // Typed words are on screen already; spoken ones arrive here as the agent heard them.
      if (role === 'user' && !voiceRef.current) return;
      add(role === 'user' ? 'you' : 'agent', message);
    },
    onError: (message) => add('note', `Something went wrong: ${message}`),
    onDisconnect: () => {
      voiceRef.current = false;
      setVoice(false);
    },
  });
  const { status, isSpeaking, isMuted, setMuted, startSession, endSession, sendUserMessage } = conversation;
  const live = status === 'connected' || status === 'connecting';

  const session = (textOnly: boolean) => ({
    agentId,
    connectionType: 'websocket' as const,
    dynamicVariables,
    workletPaths: WORKLETS,
    ...(textOnly && { textOnly: true, overrides: { conversation: { textOnly: true } } }),
  });

  useEffect(() => {
    list.current?.lastElementChild?.scrollIntoView({ block: 'nearest' });
  }, [lines]);

  // A text session has to close before a voice one can open.
  useEffect(() => {
    if (!wantVoice || status !== 'disconnected') return;
    setWantVoice(false);
    voiceRef.current = true;
    setVoice(true);
    startSession(session(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantVoice, status]);

  useEffect(() => () => endSession(), [endSession]);

  const send = (text: string) => {
    const words = text.trim();
    if (!words) return;
    add('you', words);
    setDraft('');
    if (status === 'connected') sendUserMessage(words);
    else {
      pending.current = words;
      if (status === 'disconnected') startSession(session(true));
    }
  };

  const talk = async () => {
    try {
      // Ask first, so a refusal gets a clear answer instead of a broken call.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      add('note', 'The microphone is not allowed in this browser. You can type instead.');
      return;
    }
    if (status !== 'disconnected') endSession();
    setWantVoice(true);
  };

  const close = () => {
    endSession();
    onClose();
  };

  const thinking = status === 'connected' && !voice && lines.at(-1)?.who === 'you';
  const state = !live
    ? null
    : status === 'connecting'
      ? 'Connecting…'
      : voice
        ? isSpeaking
          ? 'Speaking…'
          : isMuted
            ? 'Microphone off'
            : 'Listening…'
        : null;

  return (
    <section
      role="dialog"
      aria-label={title}
      data-drawn
      style={{ '--lp-orange': 'var(--color-brand-500)' } as CSSProperties}
      className={cx(
        'flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-lift',
        className,
      )}
    >
      <header className="flex items-center gap-3 border-b border-neutral-200 bg-brand-50 px-4 py-3">
        <Orb active={voice && live} speaking={isSpeaking} />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-neutral-900">
            <Underline color="orange">{title}</Underline>
          </h2>
          <p className="text-xs text-neutral-600" aria-live="polite">
            {state ?? 'Type a question, or tap the microphone to talk'}
          </p>
        </div>
        <button
          onClick={close}
          aria-label="Close"
          className="rounded-lg p-2 text-neutral-500 hover:bg-white hover:text-neutral-900"
        >
          <X className="size-5" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {lines.length === 0 ? (
          <div className="space-y-3">
            <div className="text-sm text-neutral-700">{hint}</div>
            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-full border border-brand-200 bg-white px-3 py-1.5 text-left text-sm text-brand-800 hover:bg-brand-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <ol ref={list} aria-label="Conversation" aria-live="polite" className="space-y-2">
            {lines.map((line) => (
              <li
                key={line.id}
                className={cx(
                  'max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm',
                  line.who === 'you' && 'ml-auto rounded-br-md bg-brand-700 text-white',
                  line.who === 'agent' && 'rounded-bl-md bg-neutral-100 text-neutral-900',
                  line.who === 'note' && 'mx-auto bg-amber-50 text-center text-amber-900',
                )}
              >
                <span className="sr-only">
                  {line.who === 'you' ? 'You: ' : line.who === 'agent' ? 'Oboo: ' : ''}
                </span>
                {line.text}
              </li>
            ))}
            {thinking && (
              <li className="w-fit rounded-2xl rounded-bl-md bg-neutral-100 px-3 py-2 text-sm text-neutral-600">
                <span className="sr-only">Oboo is writing</span>
                <span aria-hidden className="inline-flex gap-1">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="size-1.5 rounded-full bg-neutral-400 motion-safe:animate-bounce"
                      style={{ animationDelay: `${i * 120}ms` }}
                    />
                  ))}
                </span>
              </li>
            )}
          </ol>
        )}
      </div>

      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          send(draft);
        }}
        className="flex items-center gap-2 border-t border-neutral-200 p-3"
      >
        <label className="sr-only" htmlFor={`${agentId}-ask`}>
          Your question
        </label>
        <input
          id={`${agentId}-ask`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask something…"
          autoComplete="off"
          className="min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
        />
        <button
          type="submit"
          aria-label="Send"
          disabled={!draft.trim()}
          className="rounded-xl bg-brand-700 p-2.5 text-white hover:bg-brand-800 disabled:opacity-40"
        >
          <Send className="size-4" />
        </button>
        {voice && live ? (
          <>
            <button
              type="button"
              onClick={() => setMuted(!isMuted)}
              aria-label={isMuted ? 'Turn the microphone on' : 'Turn the microphone off'}
              className="rounded-xl border border-neutral-300 p-2.5 text-neutral-700 hover:bg-neutral-50"
            >
              {isMuted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </button>
            <button
              type="button"
              onClick={() => endSession()}
              aria-label="Stop talking"
              className="rounded-xl bg-rose-700 p-2.5 text-white hover:bg-rose-800"
            >
              <PhoneOff className="size-4" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={talk}
            aria-label="Talk"
            className="rounded-xl border border-brand-300 p-2.5 text-brand-800 hover:bg-brand-50"
          >
            <Mic className="size-4" />
          </button>
        )}
      </form>
      <p className="px-4 pb-2 text-[11px] text-neutral-500">
        Answers come from an AI voice agent run by ElevenLabs and can be wrong.
      </p>
    </section>
  );
}
