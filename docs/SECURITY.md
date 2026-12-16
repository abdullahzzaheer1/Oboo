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
- **Sign-in links and 2-step:** reset and invitation links carry a 256-bit random token after the `#`, so it never reaches a server log; only its SHA-256 is stored, and a link works once. Links are built from `APP_URL`, never from request headers. The reset answer is the same for every address, and the email is sent in the background when a real email service is used, so timing tells nothing. A new password signs out every session. 2-step keys are sealed with AES-256-GCM under `SECRET_KEY`; backup codes are stored as keyed HMACs and work once; a code can't be used twice (the last step is kept); 5 wrong codes lock for 15 minutes; the ticket between password and code lasts 5 minutes and works once. The tenant database role may read whether a member uses 2-step, never the key, and can't write invitations.
- **Quotations and invoices by email:** only people who may change sales (or accounting, for invoices) can send them, at most 20 a minute, and only for their own company's documents (row-level security as everywhere). The email comes from `MAIL_FROM`; replies go to the person who sent it. The subject loses line breaks, so no header can be added. PDFs are made on the server from the saved document, never from what the browser sends, and are served with `Cache-Control: no-store`. The test Mailbox, which keeps attached files, exists only in development without `SMTP_URL`.
- **Company websites:** `/api/v1/public/sites/*` needs no sign-in. The company is found by its address on the privileged connection; everything after that runs in a normal tenant transaction under row-level security. Only a published site and its shown pages are served. Block links are limited to page addresses, `#places`, `http(s)`, `mailto:` and `tel:`; pictures to `https://`. The contact form is rate limited (5 in 10 minutes per address) and has a hidden trap field.
- **AI voice agents (optional):** "Talk to Oboo" and "Ask Oboo" run on ElevenLabs. What a person types or says, and the agent's answers, go to ElevenLabs, which keeps the conversation for 30 days (voice recordings are not kept). "Ask Oboo" also sends the figures of `GET /assistant/summary`: only the apps the person's role can read, and no email addresses, phone numbers or notes. It reads; it has no tool that changes anything. Each agent only answers pages served from the addresses on its allowlist on ElevenLabs, with a daily limit of conversations. nginx allows the microphone for the page itself and connections to `api.elevenlabs.io`. The audio worklets are served from Oboo, so scripts stay same-origin. Browsers that need audio resampling load one more worklet from `cdn.jsdelivr.net`, which the policy blocks: voice may then fail there, and typing still works. Leave the agent ids out of the build and none of this is used.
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
