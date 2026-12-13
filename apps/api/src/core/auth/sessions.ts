import { createHash, randomBytes } from 'node:crypto';
import { BRAND } from '@oboo/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from '../../db/client';
import { sessions } from '../../db/schema';

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Opaque, revocable session tokens: 256 bits of randomness, only the hash is stored. */
export async function createSession(
  db: Db,
  req: FastifyRequest,
  reply: FastifyReply,
  input: { userId: string; tenantId: string | null },
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + req.server.config.sessionTtlDays * 86_400_000);
  await db.insert(sessions).values({
    userId: input.userId,
    tenantId: input.tenantId,
    tokenHash: hashToken(token),
    expiresAt,
    ip: req.ip,
    userAgent: req.headers['user-agent']?.slice(0, 300) ?? null,
  });
  reply.setCookie(BRAND.sessionCookie, token, {
    httpOnly: true,
    secure: req.server.config.cookieSecure,
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
  return { token, expiresAt };
}

export function clearSessionCookie(req: FastifyRequest, reply: FastifyReply) {
  reply.clearCookie(BRAND.sessionCookie, {
    path: '/',
    httpOnly: true,
    secure: req.server.config.cookieSecure,
    sameSite: 'lax',
  });
}
