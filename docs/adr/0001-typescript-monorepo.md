# ADR 0001: TypeScript monorepo with a shared package

- Status: accepted
- Date: 2026-12-12

## Context

The UI and the API need the same rules: the module catalog and dependencies, input validation, permissions and money rounding. Drift between client and server rules is a classic source of ERP bugs, for example a total that is shown differently from the total that is saved.

## Decision

Use one npm-workspaces monorepo with `apps/api`, `apps/web` and `packages/shared`, all in TypeScript. Shared rules live in `packages/shared` and are imported by both apps. The API bundles the shared package at build time.

## Consequences

- One `npm run check` validates everything, and a change to a schema breaks both sides at compile time.
- Python or Java ERP libraries can't be reused. Accepted: the domain logic is ours to write anyway (clean room).
