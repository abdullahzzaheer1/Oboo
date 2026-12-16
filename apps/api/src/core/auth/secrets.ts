/**
 * The server key and what it locks. A 2-step key must be read back to check codes, so it cannot be
 * hashed like a password: it is encrypted (AES-256-GCM) with a key that lives outside the database.
 * Backup codes are short, so their fingerprints are made with the same key: a stolen database alone
 * is not enough to try them all offline.
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Config } from '../../config';
import { hashToken } from './sessions';

const DEV_KEY_FILE = '.data/secret.key';

export function resolveSecretKey(config: Config): Buffer {
  if (config.secretKey) {
    const key = Buffer.from(config.secretKey, 'base64');
    if (key.length !== 32)
      throw new Error('SECRET_KEY must be 32 random bytes in base64: openssl rand -base64 32');
    return key;
  }
  if (config.isProd) throw new Error('Set SECRET_KEY in production: openssl rand -base64 32');
  if (config.nodeEnv === 'test') return randomBytes(32);
  // Development: one key for this computer, kept next to the embedded database.
  if (existsSync(DEV_KEY_FILE)) return Buffer.from(readFileSync(DEV_KEY_FILE, 'utf8').trim(), 'base64');
  mkdirSync(dirname(DEV_KEY_FILE), { recursive: true });
  const key = randomBytes(32);
  writeFileSync(DEV_KEY_FILE, key.toString('base64'), { mode: 0o600 });
  return key;
}

export function seal(key: Buffer, plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), data]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
    .join('.');
}

export function unseal(key: Buffer, sealed: string): string {
  const [version, iv, tag, data] = sealed.split('.');
  if (version !== 'v1' || !iv || !tag || !data) throw new Error('Unknown sealed value');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}

/** A fingerprint that needs the server key to make. */
export const keyedHash = (key: Buffer, value: string) =>
  createHmac('sha256', key).update(value).digest('hex');

/** A random link token (256 bits) and the fingerprint that is stored in its place. */
export function newToken() {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}
