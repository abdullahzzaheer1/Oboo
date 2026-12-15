/** The books behind the invoices: every journal entry, and the balance of each account. */
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, Info } from 'lucide-react';
import { Failed } from '../../components/screens/RecordPage';
import { Badge, Card, cx, DataTable, EmptyState, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import { useSession } from '../../lib/session';
import type { Entry, List, TrialBalance } from '../../lib/types';

const NEWEST = 50;

export function Entries() {
  const { currency } = useSession();
  const { data, error, refetch } = useQuery({
    queryKey: ['accounting', 'entries'],
    queryFn: () => api.get<List<Entry>>(`/accounting/entries?limit=${NEWEST}`),
  });
  if (!data) return error ? <Failed error={error} retry={refetch} /> : <PageLoader />;
  if (!data.items.length)
    return (
      <EmptyState
        title="No journal entries yet"
        text="When you post an invoice, a bill or a payment, its entry is written here by itself."
      />
    );
  const money = (amount: string) => (Number(amount) ? formatMoney(amount, currency) : '');
  return (
    <div className="space-y-3">
      {data.items.map((entry) => (
        <Card key={entry.id} className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-neutral-100 bg-neutral-50/70 px-4 py-2.5">
            <b className="font-medium">{entry.number}</b>
            <Badge>{entry.journalCode}</Badge>
            <span className="text-sm text-neutral-600">{entry.reference}</span>
            <span className="ml-auto text-sm text-neutral-600">{formatDate(entry.date)}</span>
          </div>
          <table className="w-full text-sm">
            <thead className="sr-only">
              <tr>
                <th scope="col">Account</th>
                <th scope="col">Debit</th>
                <th scope="col">Credit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {entry.lines.map((line, i) => (
                <tr key={i}>
                  <td className="px-4 py-2 text-neutral-800">
                    {line.accountName}
                    <span className="block text-neutral-600">
                      {line.accountCode}
                      {line.label && `, ${line.label}`}
                    </span>
                  </td>
                  <td className="py-2 pl-2 text-right align-top tabular-nums sm:w-36">{money(line.debit)}</td>
                  <td className="py-2 pl-2 pr-4 text-right align-top tabular-nums sm:w-36">
                    {money(line.credit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ))}
      {data.items.length === NEWEST && (
        <p className="pt-1 text-center text-sm text-neutral-600">These are the newest {NEWEST}.</p>
      )}
    </div>
  );
}

const WIDE = 'hidden sm:table-cell';

export function Trial() {
  const { currency } = useSession();
  const { data, error, refetch } = useQuery({
    queryKey: ['accounting', 'trial'],
    queryFn: () => api.get<TrialBalance>('/accounting/trial-balance'),
  });
  if (!data) return error ? <Failed error={error} retry={refetch} /> : <PageLoader />;
  return (
    <div className="space-y-4">
      <p
        className={cx(
          'flex items-center gap-2 rounded-xl px-4 py-3 text-sm',
          data.balanced ? 'bg-teal-50 text-teal-800' : 'bg-rose-50 text-rose-800',
        )}
      >
        {data.balanced ? (
          <CircleCheck className="size-4 shrink-0" aria-hidden />
        ) : (
          <Info className="size-4 shrink-0" aria-hidden />
        )}
        {data.balanced
          ? 'Your books balance: all debits together equal all credits.'
          : 'Debits and credits do not match. Contact support.'}
      </p>
      <DataTable
        rows={data.accounts.map((a) => ({ ...a, id: a.accountId }))}
        columns={[
          { key: 'code', header: 'Code', className: WIDE, render: (a) => a.code },
          {
            key: 'name',
            header: 'Account',
            render: (a) => <span className="text-neutral-900">{a.name}</span>,
          },
          { key: 'type', header: 'Type', className: WIDE, render: (a) => <Badge>{a.type}</Badge> },
          {
            key: 'debit',
            header: 'Debit',
            align: 'right',
            className: WIDE,
            render: (a) => formatMoney(a.debit, currency),
          },
          {
            key: 'credit',
            header: 'Credit',
            align: 'right',
            className: WIDE,
            render: (a) => formatMoney(a.credit, currency),
          },
          {
            key: 'balance',
            header: 'Balance',
            align: 'right',
            render: (a) => <b className="font-medium">{formatMoney(a.balance, currency)}</b>,
          },
        ]}
      />
      <p className="flex flex-wrap justify-end gap-x-8 gap-y-1 px-4 text-sm font-semibold tabular-nums">
        <span>Debit {formatMoney(data.totalDebit, currency)}</span>
        <span>Credit {formatMoney(data.totalCredit, currency)}</span>
      </p>
    </div>
  );
}
