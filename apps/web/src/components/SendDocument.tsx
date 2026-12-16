/** A quotation's or an invoice's paper: open its PDF, or send it to the customer by email. */
import { FileDown, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useApiMutation } from '../lib/hooks';
import { AreaField, TextField } from './screens/form';
import { Button, cx, Modal } from './ui';

/** Opens the PDF in a new tab; the browser can print it or save it from there. */
export function PdfLink({
  path,
  label = 'PDF',
  className,
}: {
  path: string;
  label?: string;
  className?: string;
}) {
  return (
    <a
      href={`/api/v1${path}`}
      target="_blank"
      rel="noopener"
      className={cx(
        'inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:border-brand-300 hover:bg-brand-50',
        className,
      )}
    >
      <FileDown className="size-4" aria-hidden />
      {label}
    </a>
  );
}

export interface SendDefaults {
  to: string;
  subject: string;
  message: string;
}

/** The email form: who gets it, the subject and the words. The PDF goes along by itself. */
export function SendByEmail<T>({
  open,
  onClose,
  path,
  title,
  defaults,
  fileName,
  invalidate,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  /** Where the email is sent from, such as /sales/orders/:id/email. */
  path: string;
  title: string;
  defaults: SendDefaults;
  fileName: string;
  invalidate: unknown[][];
  onSent: (result: T) => void;
}) {
  const [values, setValues] = useState(defaults);
  const send = useApiMutation(() => api.post<T>(path, values), {
    invalidate,
    success: `Sent to ${values.to}`,
    onSuccess: (result) => {
      onSent(result);
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send.mutate(undefined);
  };
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form onSubmit={submit} className="space-y-4">
        <TextField
          label="To"
          type="email"
          required
          autoFocus
          value={values.to}
          onChange={(to) => setValues({ ...values, to })}
        />
        <TextField
          label="Subject"
          required
          maxLength={200}
          value={values.subject}
          onChange={(subject) => setValues({ ...values, subject })}
        />
        <AreaField
          label="Message"
          rows={6}
          maxLength={5000}
          value={values.message}
          onChange={(message) => setValues({ ...values, message })}
        />
        <p className="flex items-center gap-2 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">
          <FileDown className="size-4 shrink-0" aria-hidden />
          <span className="[overflow-wrap:anywhere]">{fileName} goes along with it.</span>
        </p>
        <div className="flex flex-wrap justify-end gap-2 border-t border-neutral-100 pt-4">
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Not now
          </Button>
          <Button type="submit" className="h-11" loading={send.isPending}>
            <Mail className="size-4" aria-hidden />
            Send
          </Button>
        </div>
      </form>
    </Modal>
  );
}
