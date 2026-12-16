/** The people of the company: members and their roles, invitations that wait, and the 2-step rule. */
import { ASSIGNABLE_ROLES } from '@oboo/shared';
import { useQuery } from '@tanstack/react-query';
import { Copy, Mail, RotateCw, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useToast } from '../../components/toast';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DataTable,
  Field,
  Input,
  Modal,
  PageLoader,
  Select,
} from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { formatDate, timeAgo } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import type { Member } from '../../lib/types';

export const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  admin: 'Administrator',
  manager: 'Manager',
  user: 'User',
  viewer: 'Viewer',
};

interface WaitingInvite {
  id: string;
  name: string;
  email: string;
  role: string;
  roleName: string;
  sent: number;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  expired: boolean;
}

interface People {
  items: (Member & { twoFactor: boolean })[];
  invites: WaitingInvite[];
  requireTwoFactor: boolean;
}

const copy = async (text: string) => {
  await navigator.clipboard.writeText(text);
};

export function UsersTab() {
  const { me, can } = useSession();
  const toast = useToast();
  const { data, isLoading } = useQuery({ queryKey: ['users'], queryFn: () => api.get<People>('/users') });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', role: 'user' });
  const [made, setMade] = useState<{ link: string; emailSent: boolean; email: string } | null>(null);
  const manage = can('users.manage');
  const owner = me?.role?.key === 'owner';

  const invite = useApiMutation(
    (body: typeof form) => api.post<{ id: string; link: string; emailSent: boolean }>('/invitations', body),
    {
      invalidate: [['users']],
      onSuccess: (r) => {
        setMade({ link: r.link, emailSent: r.emailSent, email: form.email });
        setForm({ name: '', email: '', role: 'user' });
      },
    },
  );
  const resend = useApiMutation((id: string) => api.post(`/invitations/${id}/resend`), {
    invalidate: [['users']],
    success: 'Invitation sent again, with a new link',
  });
  const cancel = useApiMutation((id: string) => api.delete(`/invitations/${id}`), {
    invalidate: [['users']],
    success: 'Invitation cancelled',
  });
  const changeRole = useApiMutation(
    ({ id, role }: { id: string; role: string }) => api.put(`/users/${id}/role`, { role }),
    { invalidate: [['users']], success: 'Role updated' },
  );
  const rule = useApiMutation((required: boolean) => api.put('/company/two-factor', { required }), {
    invalidate: [['users'], ['me']],
    success: (r: unknown) =>
      (r as { required: boolean }).required
        ? 'Everyone must now use 2-step sign-in'
        : '2-step sign-in is a choice again',
  });

  const copyLink = async (id: string) => {
    try {
      const { link } = await api.post<{ link: string }>(`/invitations/${id}/link`);
      await copy(link);
      toast('A new link is copied. Send it on WhatsApp or any way you like. The emailed one stops working.');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    invite.mutate(form);
  };
  const close = () => {
    setOpen(false);
    setMade(null);
  };
  if (isLoading || !data) return <PageLoader />;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-neutral-500">
          {data.items.length} people in this company
          {data.invites.length > 0 && `, ${data.invites.length} invited`}
        </p>
        {manage && (
          <Button onClick={() => setOpen(true)}>
            <UserPlus className="size-4" /> Invite someone
          </Button>
        )}
      </div>

      {owner && (
        <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="flex items-center gap-2 font-medium text-neutral-900">
              <ShieldCheck className="size-4 text-brand-700" /> Everyone must use 2-step sign-in
            </p>
            <p className="text-sm text-neutral-600">
              {me?.user.twoFactor
                ? 'People without it are asked to set it up before they can work.'
                : 'Turn it on for yourself first, in the My account tab.'}
            </p>
          </div>
          <Checkbox
            label={data.requireTwoFactor ? 'On' : 'Off'}
            checked={rule.isPending ? !!rule.variables : data.requireTwoFactor}
            onChange={(v) => rule.mutate(v)}
          />
        </Card>
      )}

      <DataTable
        rows={data.items}
        columns={[
          {
            key: 'name',
            header: 'Name',
            render: (u) => (
              <span className="inline-flex flex-wrap items-center gap-2 font-medium text-neutral-900">
                {u.name}
                {u.twoFactor && (
                  <Badge tone="success">
                    <ShieldCheck className="size-3" /> 2-step
                  </Badge>
                )}
              </span>
            ),
          },
          { key: 'email', header: 'Email', render: (u) => u.email },
          {
            key: 'role',
            header: 'Role',
            render: (u) =>
              manage && u.role !== 'owner' && u.id !== me?.user.id ? (
                <Select
                  aria-label={`Role of ${u.name}`}
                  value={u.role}
                  className="h-8 w-40"
                  onChange={(e) => changeRole.mutate({ id: u.id, role: e.target.value })}
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r] ?? r}
                    </option>
                  ))}
                </Select>
              ) : (
                <Badge tone={u.role === 'owner' ? 'brand' : 'neutral'}>{u.roleName}</Badge>
              ),
          },
          {
            key: 'login',
            header: 'Last sign-in',
            render: (u) => (u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'),
          },
        ]}
      />

      {data.invites.length > 0 && (
        <Card className="mt-6 p-5">
          <h2 className="text-lg font-semibold tracking-tight">Waiting to join</h2>
          <p className="text-sm text-neutral-600">An invitation link works for 7 days.</p>
          <ul className="mt-3 divide-y divide-neutral-100">
            {data.invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
                <Mail className="size-5 text-neutral-400" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-neutral-900">
                    {i.name} <span className="font-normal text-neutral-500">· {i.email}</span>
                  </p>
                  <p className="text-xs text-neutral-500">
                    {i.roleName} · sent {i.sent === 1 ? 'once' : `${i.sent} times`}, last{' '}
                    {timeAgo(i.updatedAt)} ·{' '}
                    {i.expired ? 'the link has expired' : `works until ${formatDate(i.expiresAt)}`}
                  </p>
                </div>
                {i.expired && <Badge tone="warning">Expired</Badge>}
                {manage && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" onClick={() => copyLink(i.id)}>
                      <Copy className="size-4" /> Copy link
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={resend.isPending && resend.variables === i.id}
                      onClick={() => resend.mutate(i.id)}
                    >
                      <RotateCw className="size-4" /> Send again
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Cancel the invitation of ${i.name}`}
                      onClick={() => cancel.mutate(i.id)}
                    >
                      <X className="size-4" /> Cancel
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        open={open}
        onClose={close}
        title={made ? 'Invitation ready' : 'Invite someone'}
        footer={
          made ? (
            <Button onClick={close}>Done</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" form="invite-form" loading={invite.isPending}>
                <Mail className="size-4" /> Send invitation
              </Button>
            </>
          )
        }
      >
        {made ? (
          <div className="space-y-3 text-sm text-neutral-700">
            <p>
              {made.emailSent
                ? `An email with a link to join is on its way to ${made.email}.`
                : `The email to ${made.email} could not be sent. Copy the link and send it another way.`}{' '}
              They choose their own password. You can also send the link on WhatsApp:
            </p>
            <p className="rounded-lg bg-neutral-100 px-3 py-2 font-mono text-xs break-all">{made.link}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                copy(made.link)
                  .then(() => toast('Link copied'))
                  .catch(() => toast('Copy did not work. Select the link and copy it.', 'error'))
              }
            >
              <Copy className="size-4" /> Copy link
            </Button>
          </div>
        ) : (
          <form id="invite-form" onSubmit={submit} className="space-y-4">
            <Field label="Full name">
              {(id) => (
                <Input
                  id={id}
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              )}
            </Field>
            <Field label="Email">
              {(id) => (
                <Input
                  id={id}
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              )}
            </Field>
            <Field label="Role" hint="You can change it later.">
              {(id) => (
                <Select
                  id={id}
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r] ?? r}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <p className="text-sm text-neutral-600">
              They get an email with a link to join. Nobody types a password for someone else.
            </p>
          </form>
        )}
      </Modal>
    </>
  );
}
