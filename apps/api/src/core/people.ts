/** Checks for the person a task or a ticket is given to. */
import { and, eq } from 'drizzle-orm';
import type { Tx } from '../db/client';
import { memberships } from '../db/schema';
import { badRequest } from './errors';
import type { TenantCtx } from './tenancy';

/** Work can only be given to someone who is in the company now. */
export async function assertMember(tx: Tx, ctx: TenantCtx, userId: string | null | undefined) {
  if (!userId) return;
  const [member] = await tx
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(
      and(
        eq(memberships.tenantId, ctx.tenantId),
        eq(memberships.userId, userId),
        eq(memberships.status, 'active'),
      ),
    );
  if (!member) throw badRequest('Choose someone from your company');
}
