import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { Failed } from '../../components/screens/RecordPage';
import { PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';
import type { Order, OrderKind } from '../../lib/types';
import { EditOrder, NewOrder } from './OrderForm';
import { OrderView } from './OrderView';
import { ORDER_TEXT } from './text';

/** Keyed by id so moving between records (or to "new") always starts from a clean state. */
export function OrderDetail({ kind }: { kind: OrderKind }) {
  const { id = 'new' } = useParams();
  const { can } = useSession();
  if (id !== 'new') return <SavedOrder key={id} kind={kind} id={id} />;
  return can(`${kind}.write`) ? <NewOrder key={kind} kind={kind} /> : <Navigate to={`/${kind}`} replace />;
}

function SavedOrder({ kind, id }: { kind: OrderKind; id: string }) {
  const text = ORDER_TEXT[kind];
  const [editing, setEditing] = useState(false);
  const { data, error, refetch } = useQuery({
    queryKey: [kind, 'order', id],
    queryFn: () => api.get<Order>(`${text.endpoint}/${id}`),
  });
  if (!data)
    return error ? (
      <Failed back={`/${kind}`} backText={text.title} error={error} retry={refetch} />
    ) : (
      <PageLoader />
    );
  return editing ? (
    <EditOrder kind={kind} order={data} onClose={() => setEditing(false)} />
  ) : (
    <OrderView kind={kind} order={data} onEdit={() => setEditing(true)} />
  );
}
