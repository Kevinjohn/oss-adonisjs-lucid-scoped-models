# Agent instructions for @kevinjohn/adonisjs-lucid-scoped-models

## Package purpose

Fail-closed scope isolation for AdonisJS 7 Lucid models (`withScopeColumn`), hardened raw Lucid
query builders (`forScopeQuery`), and SQLite / PostgreSQL schema constraints (`ScopeConstraints`).

## Public entry points

- `@kevinjohn/adonisjs-lucid-scoped-models` (`index.ts`)
- `@kevinjohn/adonisjs-lucid-scoped-models/errors` (`src/errors.ts`)
- `@kevinjohn/adonisjs-lucid-scoped-models/migrations` (`src/migrations.ts`)
- `@kevinjohn/adonisjs-lucid-scoped-models/types` (`src/types.ts`)

## Key invariants to preserve

1. Read enforcement happens at `ModelQueryBuilder.prototype.applyWhere` / `applyQueryFlags` /
   `from` / `union` / `unionAll` using private `WeakMap` state — never rely solely on `@beforeFind`
   or `@beforeFetch` hooks.
2. Write and immutability enforcement runs inside `$getQueryFor` against private hydrated scope
   state (as well as `@beforeSave` / `@beforeDelete` for fast failure), so `*Quietly()` methods,
   late hooks, partial projections, and soft-delete composition stay fail-closed.
3. All exported SQL trigger and function names must remain deterministic, collision-resistant, and
   bounded to 63 characters (`NAMEDATALEN - 1`).
4. Configuration errors throw `InvalidArgumentsException` from `@adonisjs/core/exceptions`; runtime
   scope errors throw exported `E_SCOPED_MODEL_*` constants.
5. Maintain 100% statement, branch, function, and line coverage across `index.ts` and `src/**/*.ts`.

## Verification commands

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:built-exports
pnpm test:consumer
pnpm docs:check
pnpm docs:build
```
