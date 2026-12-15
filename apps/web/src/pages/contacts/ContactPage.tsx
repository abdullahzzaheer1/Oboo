import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { SaveBar, useDraft } from '../../components/screens/form';
import {
  Archive,
  Failed,
  Papers,
  Reach,
  RecordPage,
  Section,
  type PaperLink,
} from '../../components/screens/RecordPage';
import { invoiceState, useOrderRoad, type Road } from '../../components/screens/steps';
import { Button, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { listPath, pathOf } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { Contact, InvoiceSummary, Lead, List, OrderSummary } from '../../lib/types';
import { NewDeal } from '../crm/Crm';
import { useSetup, useStages } from '../crm/deal';
import { ContactFields, contactForm, placeOf } from './contact';

export function ContactPage() {
  const { id = '' } = useParams();
  const { data, error, refetch } = useQuery({
    queryKey: ['contacts', 'one', id],
    queryFn: () => api.get<Contact>(`/contacts/${id}`),
  });
  if (!data)
    return error ? (
      <Failed back="/contacts" backText="Contacts" error={error} retry={refetch} />
    ) : (
      <PageLoader />
    );
  return <ContactView key={id} contact={data} />;
}

function ContactView({ contact }: { contact: Contact }) {
  const { can } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const writable = can('contacts.write') && contact.active;
  const { values, changes, dirty, set, reset } = useDraft(contactForm(contact));
  // Other apps show the name of the contact too.
  const invalidate = [['contacts'], ['crm'], ['sales'], ['purchase'], ['inventory'], ['accounting']];
  const save = useApiMutation(() => api.patch<Contact>(`/contacts/${contact.id}`, changes), {
    invalidate,
    success: 'Contact saved',
    onSuccess: (next) => {
      queryClient.setQueryData(['contacts', 'one', contact.id], next);
      reset();
    },
  });
  const archive = useApiMutation(() => api.delete(`/contacts/${contact.id}`), {
    invalidate: [['contacts']],
    success: 'Contact archived',
    onSuccess: () => navigate(listPath('/contacts')),
  });
  const role =
    contact.isCustomer && contact.isVendor
      ? 'Customer and vendor'
      : contact.isVendor
        ? 'Vendor'
        : contact.isCustomer
          ? 'Customer'
          : 'Contact';
  const place = placeOf(contact);
  return (
    <RecordPage
      type="contact"
      id={contact.id}
      back="/contacts"
      backText="Contacts"
      title={contact.name}
      sub={
        <>
          {role}
          {place && ` in ${place}`}
          {!contact.active && <b>, archived</b>}
          <Reach phone={contact.phone} email={contact.email} />
        </>
      }
    >
      <Section title="Details">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty) save.mutate(undefined);
          }}
        >
          <fieldset disabled={!writable || save.isPending} className="min-w-0">
            <ContactFields values={values} set={set} />
          </fieldset>
          <SaveBar dirty={dirty} busy={save.isPending} onUndo={reset} />
        </form>
        {writable && (
          <Archive
            what="contact"
            text="It leaves your lists. Orders and invoices keep it."
            busy={archive.isPending}
            onArchive={() => archive.mutate(undefined)}
          />
        )}
      </Section>
      <Related contact={contact} />
    </RecordPage>
  );
}

/** Deals, orders and invoices of one contact, as far as the user may see them. */
function Related({ contact }: { contact: Contact }) {
  const { can, has, currency } = useSession();
  const saleRoad = useOrderRoad('sales');
  const purchaseRoad = useOrderRoad('purchase');
  const may = (app: 'crm' | 'sales' | 'purchase' | 'accounting') => has(app) && can(`${app}.read`);
  const of = `partnerId=${contact.id}&limit=20`;
  const canDeal = has('crm') && can('crm.write') && contact.isCustomer !== false;
  const [adding, setAdding] = useState(false);
  const stages = useStages(may('crm'));
  const setup = useSetup(canDeal);

  const deals = useQuery({
    queryKey: ['crm', 'leads', 'of-contact', contact.id],
    queryFn: () => api.get<List<Lead>>(`/crm/leads?status=all&partnerId=${contact.id}`),
    enabled: may('crm'),
  });
  const sales = useQuery({
    queryKey: ['sales', 'orders', 'of-contact', contact.id],
    queryFn: () => api.get<List<OrderSummary>>(`/sales/orders?${of}`),
    enabled: may('sales'),
  });
  const purchases = useQuery({
    queryKey: ['purchase', 'orders', 'of-contact', contact.id],
    queryFn: () => api.get<List<OrderSummary>>(`/purchase/orders?${of}`),
    enabled: may('purchase'),
  });
  const invoices = useQuery({
    queryKey: ['accounting', 'invoices', 'of-contact', contact.id],
    queryFn: () => api.get<List<InvoiceSummary>>(`/accounting/invoices?${of}`),
    enabled: may('accounting'),
  });

  const where = ({ stops, at, stopped }: Road) => stopped ?? stops[at].label;
  const side = (amount: string, code: string, state: string) => (
    <>
      <span className="font-medium tabular-nums text-neutral-900">{formatMoney(amount, code)}</span>
      <span className="block">{state}</span>
    </>
  );
  const STATE = { open: 'Open', won: 'Won', lost: 'Lost' };
  const links: PaperLink[] = [
    ...(deals.data?.items ?? []).slice(0, 20).map((d) => ({
      key: d.id,
      to: pathOf('lead', d.id),
      kind: 'Deal',
      text: d.tags.length ? `${d.title} (${d.tags.join(', ')})` : d.title,
      side: side(
        d.expectedRevenue,
        currency,
        d.status === 'open'
          ? (stages.data?.find((s) => s.id === d.stageId)?.name ?? STATE.open)
          : STATE[d.status],
      ),
    })),
    ...(sales.data?.items ?? []).map((o) => ({
      key: o.id,
      to: pathOf('sale_order', o.id),
      kind: 'Sale',
      text: o.number,
      side: side(o.amountTotal, o.currency, where(saleRoad(o))),
    })),
    ...(purchases.data?.items ?? []).map((o) => ({
      key: o.id,
      to: pathOf('purchase_order', o.id),
      kind: 'Purchase',
      text: o.number,
      side: side(o.amountTotal, o.currency, where(purchaseRoad(o))),
    })),
    ...(invoices.data?.items ?? []).map((i) => ({
      key: i.id,
      to: pathOf('invoice', i.id),
      kind: i.kind === 'out_invoice' ? 'Invoice' : 'Bill',
      text: i.number ?? 'Draft',
      side: side(i.amountTotal, i.currency, invoiceState(i)),
    })),
  ];
  if (!links.length && !canDeal) return null;
  return (
    <Section
      title="Deals and papers"
      side={
        canDeal &&
        setup.data && (
          <Button variant="secondary" className="h-11" onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden />
            New deal
          </Button>
        )
      }
    >
      {links.length ? (
        <Papers links={links} />
      ) : (
        <p className="text-sm text-neutral-600">No deal or paper for {contact.name} yet.</p>
      )}
      {adding && setup.data && (
        <NewDeal setup={setup.data} partnerId={contact.id} onClose={() => setAdding(false)} />
      )}
    </Section>
  );
}
