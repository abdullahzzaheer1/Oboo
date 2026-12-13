# ADR 0002: Modular monolith, not microservices

- Status: accepted
- Date: 2026-12-12

## Context

ERP workflows cross module boundaries constantly. Confirming a sale reserves stock, which later produces an invoice and then a journal entry. These steps must be atomic. The team is small.

## Decision

Build one API process with internal modules. Modules don't import each other's internals. Cross-module behavior lives in **bridges**, which activate only when every module they need is installed, and is triggered by domain events that are handled inside the same database transaction.

## Consequences

- Atomic workflows without distributed transactions or sagas. Easy local development and deployment.
- Boundaries are enforced by convention and code review, not by the network. A lint rule for import boundaries is on the roadmap.
- A module can still be extracted later: its events become messages through an outbox.
