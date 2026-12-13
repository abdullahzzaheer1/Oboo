# ADR 0003: Multi-tenancy with a shared schema, tenant_id and row-level security

- Status: accepted
- Date: 2026-12-12

## Context

The options were:

- a database per tenant: strong isolation, but expensive operations;
- a schema per tenant: migrations multiply, and catalogs bloat;
- a shared schema with `tenant_id`: cheap and simple, but one forgotten `WHERE` leaks data.

## Decision

Use a shared schema. Every business table has `tenant_id`. Isolation is enforced three times:

1. Application queries always filter by `ctx.tenantId`.
2. PostgreSQL RLS. Each tenant transaction runs `SET LOCAL ROLE oboo_app` and `set_config('app.tenant_id', ..., true)`. Policies compare `tenant_id` to `oboo_current_tenant()`. A migration applies the policies to every table that has a `tenant_id` column, and a test fails if one is missing.
3. Composite foreign keys `(tenant_id, ref_id) → ref(tenant_id, id)`, so a document can never point at another tenant's record, even through a bug.

Platform tables (tenants, users, memberships, sessions) are global, and are only touched by auth code on the privileged connection. The app role can't read `users.password_hash` or `sessions` at all.

## Consequences

- One migration path. Cheap tenants. Isolation is verified by tests that use raw SQL.
- Developers must use `inTenant()` for tenant data. The PR checklist covers this for new tables.
- PgBouncer must run in transaction pooling mode (`SET LOCAL` is transaction-scoped).
