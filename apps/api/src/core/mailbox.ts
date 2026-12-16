/**
 * The Mailbox page's data: in development without an email service, the emails Oboo would have
 * sent. Registered only in that case, so it never exists on a server that sends real email.
 */
import { desc } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { outboxEmails } from '../db/schema';

export async function mailboxRoutes(app: FastifyInstance) {
  app.get('/dev/mailbox', async () => ({
    items: await app.db.select().from(outboxEmails).orderBy(desc(outboxEmails.createdAt)).limit(50),
  }));
  app.delete('/dev/mailbox', async () => {
    await app.db.delete(outboxEmails);
    return { ok: true };
  });
}
