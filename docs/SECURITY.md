# Security

## Reporting a vulnerability

Please don't open a public issue. Email the maintainers privately (a security contact address will be published before launch) with steps to reproduce. We aim to acknowledge within 3 business days.

## Threat model (summary)

| Asset                 | Main threats                                    | Controls                                                                                                                                                                                                                            |
| --------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tenant business data  | One tenant reading or changing another's data   | Tenant filter in every query, PostgreSQL RLS (`oboo_app` role), same-tenant composite foreign keys, tests using raw SQL                                                                                                             |
| Accounts and sessions | Credential stuffing, session theft, CSRF        | scrypt password hashing; rate-limited login and signup; opaque random session tokens with only their SHA-256 hash stored; httpOnly + SameSite=Lax + Secure cookies; required `x-oboo-csrf` header on cookie-authenticated mutations |
| Financial integrity   | Tampering with posted entries, unbalanced books | Deferred balance trigger, posted rows that can be neither edited nor deleted (only a whole sample company can be removed), audit log the app role can't modify                                                                      |
| Privilege boundaries  | A user doing admin actions                      | Server-side `requirePermission` on every route; owner role protected; users can't change their own role                                                                                                                             |
| Platform              | XSS, clickjacking, injection                    | React escaping; CSP and security headers (helmet and nginx); parameterised SQL only (Drizzle); zod validation of every input                                                                                                        |

## Controls in place (v0.1)

- **Passwords:** scrypt with a per-user salt and configurable cost, at least 10 characters. Hashes are never returned by the API, and the app role can't even select them.
- **Sessions:** a 32-byte random token. Only its hash is stored. The session expires after `SESSION_TTL_DAYS`. Logout deletes it.
- **CSRF:** a custom header is required for cookie-authenticated non-GET requests. SameSite=Lax cookies.
- **Authorization:** role permissions with wildcards are evaluated on the server. Each module's routes are blocked when the module isn't installed.
- **Tenant isolation:** three layers ([ADR 0003](adr/0003-tenancy-shared-schema-rls.md)). Tests cover cross-tenant reads, writes and foreign keys, missing `WHERE` clauses, and a guard that every tenant table has RLS.
- **Sample companies:** a sample belongs to the person who opened it. Nobody can switch into it or be added to it, and removing it deletes only that tenant. Tests cover each of these.
- **Input validation:** a zod schema on every body and query. There are length limits and numeric bounds.
- **Errors:** stable codes. No stack traces or SQL in production responses.
- **Headers:** helmet on the API; CSP, X-Frame-Options DENY, nosniff and Referrer-Policy in nginx. Images may come from any `https://` address (the picture block of the Website app); scripts, styles and connections stay same-origin.
- **Company websites:** `/api/v1/public/sites/*` needs no sign-in. The company is found by its address on the privileged connection; everything after that runs in a normal tenant transaction under row-level security. Only a published site and its shown pages are served. Block links are limited to page addresses, `#places`, `http(s)`, `mailto:` and `tel:`; pictures to `https://`. The contact form is rate limited (5 in 10 minutes per address) and has a hidden trap field.
- **Supply chain:** a lockfile with `npm ci`, `npm audit` in CI, and Dependabot for npm, Actions and Docker base images.
- **Secrets:** `.env*` files are git- and docker-ignored. There are no secrets in images. The demo seed refuses to run in production.

## Gaps to close before selling

These are tracked in the roadmap (phases 8–10):

- [ ] Email verification, password reset and invitations instead of temporary passwords
- [ ] Two-factor authentication (TOTP or WebAuthn). Session list and revoke-all
- [ ] Account lockout and progressive delays per account, in addition to per IP
- [ ] Per-tenant API keys with scopes, instead of reusing session tokens
- [ ] File uploads with type and size validation, malware scanning and private object storage
- [ ] Encryption at rest (managed DB or disk) and encrypted, off-site backups
- [ ] Container and dependency scanning (Trivy or Grype) and SAST (CodeQL) in CI
- [ ] External penetration test, then a remediation round
- [ ] Privacy: data export and deletion per tenant, retention policy, DPA, sub-processor list, cookie notice
- [ ] Security headers on API JSON responses reviewed for cross-origin deployments

## Developer checklist

This is also in the PR template:

- New tenant table: `tenant_id`, `unique (tenant_id, id)`, composite foreign keys, `oboo_apply_tenant_rls()` in a migration.
- New route: `requirePermission(...)`, zod-validated input, `inTenant()` for any tenant data.
- Never build SQL from strings. Use Drizzle's `sql` template (it parameterises values).
- Never log secrets, tokens, passwords or full request bodies.
