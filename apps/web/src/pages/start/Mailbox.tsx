/**
 * The test Mailbox: while Oboo has no email service (in development), the emails it would send land here,
 * so a reset or an invitation link can be opened. On a server that sends real email this page has nothing.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Inbox, Paperclip, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, EmptyState, PageLoader } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { timeAgo } from '../../lib/format';

interface Email {
  id: string;
  toAddress: string;
  subject: string;
  text: string;
  attachments: { filename: string; contentType: string; size: number }[];
  createdAt: string;
}

/** Turns the addresses in an email's text into links, without reading any HTML. */
function Linked({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <p className="text-sm whitespace-pre-wrap text-neutral-800">
      {parts.map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a key={i} href={part} className="font-medium break-all text-brand-700 underline">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  );
}

export function Mailbox() {
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const mail = useQuery({
    queryKey: ['mailbox'],
    queryFn: () => api.get<{ items: Email[] }>('/dev/mailbox'),
    refetchInterval: 4000,
    retry: false,
  });
  if (mail.isError)
    return (
      <div className="mx-auto max-w-2xl p-6">
        <EmptyState
          icon={<Inbox className="size-5" />}
          title="No test mailbox here"
          text={
            mail.error instanceof ApiError && mail.error.status === 404
              ? 'This Oboo sends real emails, so they are in the real inboxes.'
              : 'The mailbox could not be read.'
          }
        />
      </div>
    );
  if (!mail.data) return <PageLoader />;
  const items = mail.data.items;
  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Test mailbox</h1>
          <p className="text-sm text-neutral-600">
            Emails Oboo would send, kept here while no email service is set up. Only for testing.
          </p>
        </div>
        <Button
          variant="secondary"
          disabled={!items.length}
          onClick={async () => {
            await api.delete('/dev/mailbox');
            qc.invalidateQueries({ queryKey: ['mailbox'] });
          }}
        >
          <Trash2 className="size-4" /> Empty
        </Button>
      </div>
      {!items.length ? (
        <EmptyState
          icon={<Inbox className="size-5" />}
          title="No emails yet"
          text="Ask for a new password, invite someone, or email a quotation."
        />
      ) : (
        <ul className="space-y-3">
          {items.map((m) => (
            <li key={m.id}>
              <Card className="p-4">
                <button
                  type="button"
                  className="w-full text-left"
                  aria-expanded={open === m.id}
                  onClick={() => setOpen(open === m.id ? null : m.id)}
                >
                  <p className="font-medium text-neutral-900">{m.subject}</p>
                  <p className="text-xs text-neutral-500">
                    To {m.toAddress} · {timeAgo(m.createdAt)}
                    {m.attachments.length > 0 && ` · ${m.attachments.length} attached`}
                  </p>
                </button>
                {open === m.id && (
                  <div className="mt-3 border-t border-neutral-100 pt-3">
                    <Linked text={m.text} />
                    {m.attachments.map((file, n) => (
                      <a
                        key={file.filename}
                        href={`/api/v1/dev/mailbox/${m.id}/files/${n}`}
                        target="_blank"
                        rel="noopener"
                        className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 text-sm font-medium text-brand-900 hover:bg-brand-100"
                      >
                        <Paperclip className="size-4" aria-hidden />
                        {file.filename}
                        <span className="text-xs font-normal text-brand-800">
                          {Math.max(1, Math.round(file.size / 1024))} KB
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
