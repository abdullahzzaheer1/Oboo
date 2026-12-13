## What and why

<!-- One or two sentences: the problem and the change. Link the issue. -->

## How it was tested

- [ ] `npm run check` passes locally (typecheck, tests, build)
- [ ] New behaviour has tests (unit, API flow, or permission test as appropriate)
- [ ] Tried it in the browser (screens touched: ...)

## Checklist

- [ ] Every new tenant table has `tenant_id`, a same-tenant foreign key and is covered by RLS
- [ ] Money and quantities use the shared integer helpers (no float arithmetic)
- [ ] New endpoints check a permission and validate input with a shared zod schema
- [ ] Migration added with `npm run db:generate` (and reviewed) if the schema changed
- [ ] No secrets, customer data or `.env` files committed
- [ ] Docs / CHANGELOG updated if behaviour changed
