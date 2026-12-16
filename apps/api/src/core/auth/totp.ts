/**
 * Codes from authenticator apps: TOTP (RFC 6238) with SHA-1, 6 digits and 30-second steps, the
 * settings every common app understands. Written out here because it is a few lines of HMAC.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { BRAND } from '@oboo/shared';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const PERIOD_SECONDS = 30;

export function toBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

export function fromBase32(text: string): Buffer {
  const clean = text.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error('Not base32');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** A new key: 160 random bits, as the apps expect. */
export const newTotpSecret = () => toBase32(randomBytes(20));

export const stepAt = (ms: number) => Math.floor(ms / 1000 / PERIOD_SECONDS);

export function totpAt(secret: string, step: number): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac('sha1', fromBase32(secret)).update(message).digest();
  const offset = hmac[hmac.length - 1] & 15;
  return ((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0');
}

/**
 * The step a code belongs to when it is right for now or one step either side (phone clocks
 * drift), and newer than `after`, the step last used, so a code never works twice. Null otherwise.
 */
export function matchTotp(
  secret: string,
  code: string,
  after: number | null,
  now = Date.now(),
): number | null {
  const current = stepAt(now);
  for (const step of [current, current - 1, current + 1]) {
    if (after !== null && step <= after) continue;
    if (timingSafeEqual(Buffer.from(totpAt(secret, step)), Buffer.from(code.padEnd(6).slice(0, 6))))
      return step;
  }
  return null;
}

/** What the QR code holds: the apps read the name, the key and the settings from it. */
export function otpauthUrl(secret: string, email: string): string {
  const label = encodeURIComponent(`${BRAND.name}:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(BRAND.name)}&algorithm=SHA1&digits=6&period=${PERIOD_SECONDS}`;
}

/** The key in groups of four, for typing it in by hand. */
export const groupKey = (secret: string) => secret.replace(/(.{4})/g, '$1 ').trim();
