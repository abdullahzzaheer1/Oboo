# ADR 0004: Every app described once in a shared module catalog

- Status: accepted
- Date: 2026-12-12

## Context

The setup wizard, the launcher, permission names, dependency checks and the server's route gating all need to know which apps exist and how they relate.

## Decision

One catalog in `packages/shared` lists each module's key, name, category, dependencies, status (`available` or `planned`) and phase. Dependency resolution (`resolveSelection`, `installOrder`, `dependentsOf`) is a pure function in the same package.

- Installing an app creates a `tenant_modules` row, runs the module's idempotent install hook and updates launcher positions.
- Uninstalling only disables the app: tables are shared, and data is kept for a reinstall.

Planned modules can be selected in the wizard, so the workspace is shaped correctly from day one. They open a roadmap page until they ship.

## Consequences

- Adding an app means a catalog entry and a server module, and its UI then appears in the wizard automatically.
- Every tenant has every table. Unused tables cost almost nothing in PostgreSQL.
