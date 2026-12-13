import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';

/** An expected, user-facing error. Anything else becomes a generic 500 and is logged. */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'bad_request', message, details);
export const unauthorized = (message = 'Please sign in to continue') =>
  new AppError(401, 'unauthenticated', message);
export const forbidden = (message = 'You do not have permission to do this', code = 'forbidden') =>
  new AppError(403, code, message);
export const notFound = (what: string) => new AppError(404, 'not_found', `${what} not found`);
export const conflict = (message: string, details?: unknown) =>
  new AppError(409, 'conflict', message, details);

/** PostgreSQL SQLSTATE codes mapped to safe, generic client messages. */
const PG_ERRORS: Record<string, [number, string, string]> = {
  '23505': [409, 'duplicate', 'A record with the same unique value already exists'],
  '23503': [409, 'reference_error', 'A related record is missing or still in use'],
  '23514': [422, 'constraint_violation', 'The data violates a business rule'],
  '22P02': [400, 'invalid_input', 'Invalid input value'],
  '42501': [403, 'forbidden', 'You do not have permission to do this'],
};

function pgCode(err: unknown): string | undefined {
  let current: unknown = err;
  for (let depth = 0; current && depth < 4; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

export function errorHandler(err: FastifyError | Error, req: FastifyRequest, reply: FastifyReply) {
  if (err instanceof AppError) {
    return reply
      .status(err.statusCode)
      .send({ error: { code: err.code, message: err.message, details: err.details } });
  }
  if (err instanceof ZodError) {
    return reply.status(400).send({
      error: {
        code: 'validation_error',
        message: err.issues[0]?.message ?? 'Some fields are invalid',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
  }
  const code = pgCode(err);
  if (code && PG_ERRORS[code]) {
    const [status, errorCode, message] = PG_ERRORS[code];
    req.log.warn({ err, pgCode: code }, 'database constraint error');
    return reply.status(status).send({ error: { code: errorCode, message } });
  }
  const statusCode = (err as FastifyError).statusCode;
  if (statusCode && statusCode < 500) {
    return reply
      .status(statusCode)
      .send({ error: { code: (err as FastifyError).code ?? 'bad_request', message: err.message } });
  }
  req.log.error({ err }, 'unhandled error');
  return reply
    .status(500)
    .send({ error: { code: 'internal_error', message: 'Something went wrong. Please try again.' } });
}
