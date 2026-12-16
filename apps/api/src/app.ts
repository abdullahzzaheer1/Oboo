import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { sql } from 'drizzle-orm';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Config } from './config';
import type { Database, Db } from './db/client';
import {
  authenticate,
  csrfCheck,
  requireAuth,
  requireModules,
  requireTenant,
  type AuthContext,
} from './core/auth/guards';
import { accountRoutes } from './core/account';
import { authRoutes } from './core/auth/routes';
import { resolveSecretKey } from './core/auth/secrets';
import { errorHandler } from './core/errors';
import { EventBus } from './core/events';
import { recordRoutes } from './core/record-routes';
import { invitationRoutes } from './core/invitations';
import { mailboxRoutes } from './core/mailbox';
import { mailMode } from './core/mail';
import { coreRoutes } from './core/routes';
import { sampleRoutes } from './core/sample/routes';
import { serverModules } from './modules';
import { publicSiteRoutes } from './modules/website/public';

declare module 'fastify' {
  interface FastifyInstance {
    db: Db;
    config: Config;
    bus: EventBus;
    /** Locks 2-step keys in the database; see core/auth/secrets. */
    secretKey: Buffer;
  }
  interface FastifyRequest {
    auth: AuthContext | null;
  }
}

export async function buildApp({
  config,
  database,
}: {
  config: Config;
  database: Database;
}): Promise<FastifyInstance> {
  const app = Fastify({
    logger:
      config.nodeEnv === 'test'
        ? false
        : {
            level: config.logLevel,
            redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
          },
    trustProxy: config.trustProxy,
    bodyLimit: 1_048_576,
  });

  app.decorate('db', database.db);
  app.decorate('config', config);
  app.decorate('bus', new EventBus());
  app.decorate('secretKey', resolveSecretKey(config));
  app.decorateRequest('auth', null);

  await app.register(cookie);
  await app.register(helmet, { contentSecurityPolicy: false }); // JSON API; the web server sets the page CSP
  if (config.webOrigins.length) await app.register(cors, { origin: config.webOrigins, credentials: true });
  await app.register(rateLimit, { global: false });

  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler((_req, reply) =>
    reply.status(404).send({ error: { code: 'not_found', message: 'Route not found' } }),
  );
  app.addHook('onRequest', csrfCheck);
  app.addHook('onRequest', authenticate);

  app.get('/health', async () => ({ status: 'ok' }));
  app.get('/ready', async () => {
    await database.db.execute(sql`select 1`);
    return { status: 'ready', database: database.driver };
  });

  await app.register(authRoutes, { prefix: '/api/v1/auth' });
  await app.register(accountRoutes, { prefix: '/api/v1' });
  await app.register(coreRoutes, { prefix: '/api/v1' });
  await app.register(invitationRoutes, { prefix: '/api/v1' });
  if (mailMode(config) === 'mailbox') await app.register(mailboxRoutes, { prefix: '/api/v1' });
  await app.register(recordRoutes, { prefix: '/api/v1' });
  await app.register(sampleRoutes, { prefix: '/api/v1' });
  // Company websites, for visitors who are not signed in.
  await app.register(publicSiteRoutes, { prefix: '/api/v1' });

  for (const mod of serverModules) {
    mod.events?.(app.bus);
    if (!mod.routes) continue;
    await app.register(
      async (scope) => {
        scope.addHook('preHandler', requireAuth);
        scope.addHook('preHandler', requireTenant);
        scope.addHook('preHandler', requireModules(mod.requires));
        await mod.routes!(scope);
      },
      { prefix: '/api/v1' },
    );
  }

  return app;
}
