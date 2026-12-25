# Lucid Scoped Models: notes for coding agents

Use this package when an AdonisJS 7 application uses Lucid 22 models and needs fail-closed
row-level tenant/workspace/company isolation without ambient `AsyncLocalStorage` state.

## Fit check

Requires Node.js 24.11.1+, AdonisJS 7 and Lucid 22. Tested against SQLite (`better-sqlite3`) and
PostgreSQL 16. The application owns authentication, authorization, HTTP scope resolution, and
transactions.

## Entrypoints

- `@kevinjohn/adonisjs-lucid-scoped-models`: `withScopeColumn`, `forScopeQuery`, `guardScope`,
  `dropScopeGuards`, `guardScopeStatements`, `dropScopeGuardStatements`,
  `resolveScopeGuardDialect`, `errors`.
- `@kevinjohn/adonisjs-lucid-scoped-models/migrations`: schema guard helpers.
- `@kevinjohn/adonisjs-lucid-scoped-models/errors`: typed `Exception` subclasses and `E_*`
  aliases.
- `@kevinjohn/adonisjs-lucid-scoped-models/types`: TypeScript types.

## Invariants: do not break these

1. **Reads fail closed.** `Model.all()`, `find()`, `findOrFail()`, `findBy()`, `query()`,
   `paginate()`, and `.preload()` on scoped models throw `E_MISSING_READ_SCOPE` unless marked via
   `Model.forScope(scopeId)`, `.withScopes((s) => s.applyScope(scopeId))`, or `Model.unscoped()`.
2. **Scoped markers are unforgeable.** The `WeakSet` of authorized query builders is private to
   each `withScopeColumn(...)` invocation.
3. **Scope columns are immutable on persisted rows.** Mutating the scope property on a persisted
   model throws `E_IMMUTABLE_SCOPE` on `save()` and `delete()`.
4. **Raw/bulk queries bypass Lucid model hooks.** Always use `Model.forScope(scopeId)` or
   `forScopeQuery(trx, table, column, scopeId)` for bulk updates and deletes, and always start
   caller predicates with `.where(...)` before any `.orWhere(...)`.
5. **Pair model hooks with database triggers.** Install `guardScope(db, ...)` in migrations so
   raw SQL and bulk queries cannot create cross-scope foreign keys or mutate the scope column.
6. **No ambient state.** Pass `scopeId` and `{ client: trx }` explicitly at every call site.

## Source map

- `src/mixin.ts`: `withScopeColumn` mixin, private `WeakSet` read guard, write/immutability hooks,
  and `$getQueryFor` defense-in-depth.
- `src/query.ts`: `forScopeQuery` helper for raw Lucid query builders.
- `src/migrations.ts`: SQLite and PostgreSQL trigger generators and executors (`guardScope`,
  `dropScopeGuards`).
- `src/validation.ts`: SQL identifier and scope key validators.
- `src/errors.ts`: typed AdonisJS `Exception` subclasses and `E_*` aliases.
