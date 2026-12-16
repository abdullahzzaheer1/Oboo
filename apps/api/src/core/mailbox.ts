/**
 * The Mailbox page's data: in development without an email service, the emails Oboo would have
 * sent. Registered only in that case, so it never exists on a server that sends real email.
 */
import { desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { outboxEmails } from '../db/schema';
import { notFound } from './errors';

const fileParams = z.object({ id: z.uuid(), n: z.coerce.number().int().min(0).max(20) });

export async function mailboxRoutes(app: FastifyInstance) {
  app.get('/dev/mailbox', async () => {
    const rows = await app.db.select().from(outboxEmails).orderBy(desc(outboxEmails.createdAt)).limit(50);
    // The list names the attached files; each one is opened on its own.
    return {
      items: rows.map(({ attachments, ...email }) => ({
        ...email,
        attachments: attachments.map(({ filename, contentType, size }) => ({ filename, contentType, size })),
      })),
    };
  });
  app.get('/dev/mailbox/:id/files/:n', async (req, reply) => {
    const { id, n } = fileParams.parse(req.params);
    const [email] = await app.db.select().from(outboxEmails).where(eq(outboxEmails.id, id));
    const file = email?.attachments[n];
    if (!file) throw notFound('Attachment');
    return reply
      .header('Content-Type', file.contentType)
      .header('Content-Disposition', `inline; filename="${file.filename.replace(/["\\]/g, '')}"`)
      .send(Buffer.from(file.data, 'base64'));
  });
  app.delete('/dev/mailbox', async () => {
    await app.db.delete(outboxEmails);
    return { ok: true };
  });
}
