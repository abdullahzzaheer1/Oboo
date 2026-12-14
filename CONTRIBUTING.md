# Contributing to Oboo

## Setup

```bash
npm install
npm run dev        # http://localhost:5173
npm run check      # run before every push
```

## Git workflow: trunk-based

- `main` is always releasable and protected. Require pull requests, a green CI and one review. Disallow force-pushes.
- Work on short-lived branches cut from `main`, merged within a few days:

  | Prefix                                      | Use                                            |
  | ------------------------------------------- | ---------------------------------------------- |
  | `feat/<area>-<topic>`                       | New behavior, e.g. `feat/inventory-backorders` |
  | `fix/<area>-<topic>`                        | Bug fix                                        |
  | `chore/…`, `docs/…`, `refactor/…`, `test/…` | Everything else                                |

- Keep pull requests small (under ~400 changed lines where possible) and focused on one logical change. Schema changes and their migration go in the same PR.
- **Squash-merge.** The PR title becomes the commit message and follows [Conventional Commits](https://www.conventionalcommits.org):

  ```
  feat(sales): allow discounts per order line
  fix(inventory): refuse validation when quants are locked by another transfer
  docs: add restore drill to deployment guide
  ```

  Use `!` or a `BREAKING CHANGE:` footer for incompatible API or database changes.

- Rebase on `main` rather than merging `main` into your branch.

## Releases

- Versions follow [SemVer](https://semver.org). Pre-1.0, minor versions may contain breaking changes, which must be called out in the changelog.
- Release steps:
  1. Update `CHANGELOG.md`: move the "Unreleased" entries under the new version.
  2. Tag `vX.Y.Z` on `main`.
  3. CI builds the images, which you push with that tag.
  4. Deploy using the steps in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
- **Hotfix:** branch from the release tag (`hotfix/x.y.z+1`), fix, tag, deploy, then merge back into `main`.

## Code standards

- TypeScript strict. Prettier formatting (`npm run format`); CI checks it.
- Validate all input with zod schemas from `packages/shared`.
- All tenant data goes through `inTenant()`. New tenant tables follow the checklist in [docs/DATABASE.md](docs/DATABASE.md).
- Money: use the integer helpers in `packages/shared/src/money.ts`, never float arithmetic.
- Modules don't import each other. Integrations go in bridges ([docs/MODULES.md](docs/MODULES.md)).
- UI: use the components in `apps/web/src/components/ui.tsx` and the design tokens (orange brand, neutral grays, blue for information, yellow for warnings). White text goes on `brand-600` or darker, never on the lighter orange. Every interactive element must be reachable by keyboard.
- Tests: every behavior change comes with tests ([docs/TESTING.md](docs/TESTING.md)).

## Never commit

`.env` files, credentials, keys, database dumps, customer data, or code copied from other ERP products (see [docs/COMMERCIALIZATION.md](docs/COMMERCIALIZATION.md)).
