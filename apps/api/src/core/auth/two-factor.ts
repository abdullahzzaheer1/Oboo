/**
 * 2-step sign-in: checking codes, counting wrong ones, and backup codes. The routes that turn it
 * on and off live in core/account; signing in with a code lives in core/auth/routes.
 */
import { BACKUP_CODE_ALPHABET } from '@oboo/shared';
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import type { Db, Executor } from '../../db/client';
import { backupCodes, users } from '../../db/schema';
import { AppError, badRequest } from '../errors';
import { keyedHash, unseal } from './secrets';
import { matchTotp } from './totp';

export const MAX_WRONG_CODES = 5;
export const LOCK_MINUTES = 15;
export const BACKUP_CODE_COUNT = 10;

/** Ten fresh backup codes, shown once as "k7rq-2mxd". */
export function newBackupCodes(): string[] {
  return Array.from({ length: BACKUP_CODE_COUNT }, () => {
    const raw = Array.from(
      { length: 8 },
      () => BACKUP_CODE_ALPHABET[randomInt(BACKUP_CODE_ALPHABET.length)],
    ).join('');
    return `${raw.slice(0, 4)}-${raw.slice(4)}`;
  });
}

export const backupCodeHash = (key: Buffer, code: string) =>
  keyedHash(key, `backup:${code.replace(/-/g, '')}`);

/** Replaces a person's backup codes with new ones and gives them back to show once. */
export async function replaceBackupCodes(db: Executor, key: Buffer, userId: string): Promise<string[]> {
  const codes = newBackupCodes();
  await db.delete(backupCodes).where(eq(backupCodes.userId, userId));
  await db.insert(backupCodes).values(codes.map((code) => ({ userId, codeHash: backupCodeHash(key, code) })));
  return codes;
}

export async function backupCodesLeft(db: Db, userId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(backupCodes)
    .where(and(eq(backupCodes.userId, userId), isNull(backupCodes.usedAt)));
  return row?.n ?? 0;
}

const tooMany = (until: Date) =>
  new AppError(
    429,
    'too_many_codes',
    `Too many wrong codes. Try again in ${Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000))} minutes.`,
  );

/**
 * Checks a code from someone with 2-step on: a code from their app, or one of their unused backup
 * codes. A right code is used up. Wrong codes are counted, and after five in a row codes are
 * refused for a while. `code` is already normalised by twoFactorCodeSchema.
 */
export async function checkCode(
  db: Db,
  key: Buffer,
  userId: string,
  code: string,
): Promise<{ backup: boolean }> {
  const [user] = await db
    .select({
      secret: users.twoFactorSecret,
      on: users.twoFactorAt,
      step: users.twoFactorStep,
      lockedUntil: users.twoFactorLockedUntil,
    })
    .from(users)
    .where(eq(users.id, userId));
  if (!user?.on || !user.secret) throw badRequest('2-step sign-in is off');
  if (user.lockedUntil && user.lockedUntil > new Date()) throw tooMany(user.lockedUntil);

  let right = false;
  let backup = false;
  if (/^\d{6}$/.test(code)) {
    const step = matchTotp(unseal(key, user.secret), code, user.step);
    // Only one request can move the step forward, so the same code never signs in twice.
    if (step !== null) {
      const moved = await db
        .update(users)
        .set({ twoFactorStep: step })
        .where(and(eq(users.id, userId), or(isNull(users.twoFactorStep), lt(users.twoFactorStep, step))))
        .returning({ id: users.id });
      right = moved.length > 0;
    }
  } else {
    const used = await db
      .update(backupCodes)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(backupCodes.userId, userId),
          eq(backupCodes.codeHash, backupCodeHash(key, code)),
          isNull(backupCodes.usedAt),
        ),
      )
      .returning({ id: backupCodes.id });
    right = backup = used.length > 0;
  }

  if (right) {
    await db.update(users).set({ twoFactorFailures: 0 }).where(eq(users.id, userId));
    return { backup };
  }

  const [counted] = await db
    .update(users)
    .set({ twoFactorFailures: sql`${users.twoFactorFailures} + 1` })
    .where(eq(users.id, userId))
    .returning({ failures: users.twoFactorFailures });
  if (counted.failures >= MAX_WRONG_CODES) {
    const until = new Date(Date.now() + LOCK_MINUTES * 60_000);
    await db
      .update(users)
      .set({ twoFactorFailures: 0, twoFactorLockedUntil: until })
      .where(eq(users.id, userId));
    throw tooMany(until);
  }
  throw new AppError(
    400,
    'wrong_code',
    'That code is not right. Check that your phone shows the right time, and try again.',
  );
}
