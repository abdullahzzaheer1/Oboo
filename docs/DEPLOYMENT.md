# Deployment

Oboo ships as two containers plus PostgreSQL:

| Component | Image                                                                    | Notes                                                                                      |
| --------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `api`     | `apps/api/Dockerfile` (Node 24 Alpine, runs as the non-root `node` user) | Stateless. Scale horizontally. Health: `/health` (liveness), `/ready` (database reachable) |
| `web`     | `apps/web/Dockerfile` (nginx)                                            | Serves the SPA, proxies `/api` to `api:3000` and sets security headers. Health: `/healthz` |
| `db`      | PostgreSQL 15+ (17 recommended)                                          | The only stateful part. Back it up                                                         |

> Verification status: the Dockerfiles and compose file have **not** been run on the development machine, because Docker wasn't available. CI builds both images and runs an API smoke test against PostgreSQL on every push (`.github/workflows/ci.yml`). Treat the first deploy as a staging exercise.

## Option A: one server with Docker Compose

Good for pilots and the first customers (up to tens of tenants).

```bash
cp deploy/compose.env.example .env      # set a long random POSTGRES_PASSWORD
docker compose up -d --build
docker compose logs -f api              # migrations run on first start (AUTO_MIGRATE=true)
```

The app is then on `http://<server>:8080`. Before real users arrive:

1. Put HTTPS in front, for example with Caddy (`reverse_proxy localhost:8080`), Traefik or a cloud load balancer. Keep `COOKIE_SECURE=true`.
2. Firewall everything except 80 and 443. The compose file never publishes PostgreSQL.
3. Schedule backups (see below) and **test a restore**.
4. After the first deploy, consider `AUTO_MIGRATE=false` and run migrations as an explicit release step (`docker compose run --rm api node dist/migrate.js`).

## Option B: managed platform

For example Render, Railway, Fly.io, AWS ECS/Fargate, Google Cloud Run or Azure Container Apps.

- **Database:** managed PostgreSQL (RDS, Cloud SQL, Neon, Supabase, Crunchy). Enable automated backups and point-in-time recovery.
- **API:** deploy the `api` image with `DATABASE_URL`, `NODE_ENV=production` and `TRUST_PROXY=true`. Run two or more instances.
- **Web:** either deploy the `web` image (change `proxy_pass` in `nginx.conf` to your API URL), or host `apps/web/dist` on a CDN and route `/api/*` to the API at the CDN/load balancer, keeping the **same origin** so cookies stay first-party.
- If the web app must live on a different origin, set `WEB_ORIGIN` on the API and make sure the cookie domain and SameSite settings fit. Same-origin is strongly recommended.

## Option C: Kubernetes (later)

When you need autoscaling and zero-downtime rollouts across many tenants: Deployments for `api` and `web`, an Ingress with TLS, managed PostgreSQL outside the cluster, and a migration Job per release (`node dist/migrate.js`) run before the rollout. Use PgBouncer in **transaction** mode if connection counts grow; it's compatible with the `SET LOCAL` tenancy model.

## Configuration

| Variable           | Default                                                      | Notes                                                                                                                                                                  |
| ------------------ | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`     | `pglite://./.data/oboo`                                      | `postgres://user:pass@host:5432/db` in production. The server warns if PGlite is used in production                                                                    |
| `DB_APP_ROLE`      | `oboo_app`                                                   | The RLS role the API switches to. It's created by migration 0001 and granted to the connecting user                                                                    |
| `DB_POOL_MAX`      | `10`                                                         | Per API instance                                                                                                                                                       |
| `AUTO_MIGRATE`     | on in dev, off in production                                 |                                                                                                                                                                        |
| `NODE_ENV`         | `development`                                                | `production` turns on secure cookies and turns off auto-migrate by default. Unexpected errors never expose details, in any mode                                        |
| `HOST` / `PORT`    | `127.0.0.1` in development, `0.0.0.0` in production / `3000` | Development listens on loopback only                                                                                                                                   |
| `COOKIE_SECURE`    | true in production                                           |                                                                                                                                                                        |
| `TRUST_PROXY`      | `false`                                                      | Set it to `true` behind nginx or a load balancer, so rate limits see the real client IP                                                                                |
| `WEB_ORIGIN`       | unset                                                        | Only for a cross-origin web app (enables CORS for that origin)                                                                                                         |
| `SESSION_TTL_DAYS` | `14`                                                         |                                                                                                                                                                        |
| `AUTH_RATE_LIMIT`  | `10`                                                         | Login and signup attempts per minute per IP                                                                                                                            |
| `LOG_LEVEL`        | `info`                                                       | Structured JSON logs (pino)                                                                                                                                            |
| `APP_URL`          | the first `WEB_ORIGIN`, else `http://localhost:5173`         | The address people open Oboo at. Links in emails (new password, invitations) are built from it, never from request headers                                             |
| `SECRET_KEY`       | made in `.data/secret.key` in development                    | **Required in production.** 32 random bytes in base64 (`openssl rand -base64 32`). Locks the keys of 2-step sign-in. Keep it safe: without it, 2-step can't be checked |
| `SMTP_URL`         | unset                                                        | `smtps://user:pass@host:465`. Without it, development keeps emails in the test Mailbox at `/mailbox`, and production sends none (it logs a warning)                    |
| `MAIL_FROM`        | `Oboo <no-reply@oboo.local>`                                 | The sender of emails                                                                                                                                                   |

The web app takes two optional build settings for the AI voice agents (see `apps/web/.env.example`): `VITE_ELEVENLABS_SITE_AGENT_ID` and `VITE_ELEVENLABS_APP_AGENT_ID`. Pass them with `docker build --build-arg`. They are not secret, but add your domain to each agent's allowlist on ElevenLabs, or the agents won't answer.

Secrets (`DATABASE_URL`, the database password, `SECRET_KEY`, `SMTP_URL`) belong in the platform's secret store or a root-only `.env`. Never put them in the repository or in images.

### Database privileges (recommended for production)

- Use a dedicated database owner role for migrations, and give the API a login role that doesn't own the tables and has been granted `oboo_app`.
- At minimum, never run the API as a PostgreSQL superuser on a shared cluster.
- Migration 0001 creates `oboo_app` and grants it to the connecting user. If the connecting user can't create roles, create the role manually first:

  ```sql
  CREATE ROLE oboo_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  GRANT oboo_app TO <api_user>;
  ```

## Backups and restore

- **Managed database:** enable daily snapshots and point-in-time recovery, with at least 7–30 days of retention.
- **Self-hosted:** run a nightly `pg_dump` and keep encrypted copies off the server. For example:

  ```bash
  docker compose exec -T db pg_dump -U oboo -Fc oboo > backups/oboo-$(date +%F).dump
  # restore into a fresh database:
  docker compose exec -T db pg_restore -U oboo -d oboo_restore --clean --if-exists < backups/oboo-YYYY-MM-DD.dump
  ```

- **Restore drill:** at least monthly, restore into staging, start the API against it and check `/ready`, then sign in and open an invoice. A backup that has never been restored doesn't count.

## Releases, upgrades and rollback

1. Tag a release (`vX.Y.Z`) once `main` is green. CI builds the images, which you then push to your registry with the tag.
2. **Back up the database** (or take a snapshot).
3. Run migrations (a release Job, or `AUTO_MIGRATE`). Migrations are written expand-then-contract, so the previous release still works with the new schema.
4. Roll out the new `api`, then the new `web`.
5. **Rollback:** redeploy the previous image tags. Restore the backup only if a migration was destructive, which the expand/contract rule is meant to avoid.

## Monitoring

Production readiness, phase 10:

- Ship JSON logs to a log store. Include the tenant id in the log context (planned).
- Add uptime checks on `/ready` and `https://<host>/healthz`.
- Add error tracking (Sentry or similar). The web build emits hidden source maps you can upload. The `web` image deletes them, so they're never served.
- Watch database metrics: connections, slow queries (`pg_stat_statements`), disk and replication lag.
