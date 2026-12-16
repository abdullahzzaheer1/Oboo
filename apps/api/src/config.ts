import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1')
  .optional();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().optional(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().default('pglite://./.data/oboo'),
  DB_APP_ROLE: z
    .string()
    .regex(/^[a-z_][a-z0-9_]*$/, 'DB_APP_ROLE must be a plain lowercase identifier')
    .default('oboo_app'),
  DB_POOL_MAX: z.coerce.number().int().min(1).default(10),
  AUTO_MIGRATE: bool,
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(14),
  COOKIE_SECURE: bool,
  WEB_ORIGIN: z.string().optional(),
  TRUST_PROXY: bool,
  AUTH_RATE_LIMIT: z.coerce.number().int().min(1).default(10),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  SCRYPT_COST: z.coerce.number().int().min(1024).default(32768),
  /** Where the web app lives, for links in emails. Never taken from a request, which anyone can fake. */
  APP_URL: z.url().optional(),
  /** 32 random bytes, base64. Locks 2-step keys in the database. Required in production. */
  SECRET_KEY: z.string().optional(),
  /** smtp://user:password@host:587 (or smtps://...). Without it, emails go to the Mailbox page in development. */
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('Oboo <no-reply@oboo.local>'),
});

export type Config = ReturnType<typeof loadConfig>;

export function loadConfig(env: Record<string, string | undefined> = process.env) {
  const e = envSchema.parse(env);
  const isProd = e.NODE_ENV === 'production';
  return {
    nodeEnv: e.NODE_ENV,
    isProd,
    // Dev listens on loopback only (not the LAN); containers and servers listen on all interfaces.
    host: e.HOST ?? (isProd ? '0.0.0.0' : '127.0.0.1'),
    port: e.PORT,
    databaseUrl: e.DATABASE_URL,
    dbAppRole: e.DB_APP_ROLE,
    dbPoolMax: e.DB_POOL_MAX,
    autoMigrate: e.AUTO_MIGRATE ?? !isProd,
    sessionTtlDays: e.SESSION_TTL_DAYS,
    cookieSecure: e.COOKIE_SECURE ?? isProd,
    webOrigins: e.WEB_ORIGIN ? e.WEB_ORIGIN.split(',').map((o) => o.trim()) : [],
    trustProxy: e.TRUST_PROXY ?? false,
    authRateLimit: e.AUTH_RATE_LIMIT,
    logLevel: e.LOG_LEVEL,
    scryptCost: e.SCRYPT_COST,
    appUrl: (e.APP_URL ?? (e.WEB_ORIGIN?.split(',')[0]?.trim() || 'http://localhost:5173')).replace(
      /\/+$/,
      '',
    ),
    secretKey: e.SECRET_KEY ?? null,
    smtpUrl: e.SMTP_URL || null,
    mailFrom: e.MAIL_FROM,
  };
}
