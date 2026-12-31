# Scope contract

## Read and query builder enforcement

`withScopeColumn` registers prototype wrappers on Lucid's `ModelQueryBuilder` (`applyWhere`,
`applyQueryFlags`, `from`, `union`, `unionAll`) backed by a private `WeakMap` so external callers
cannot forge scope state.

- **Unscoped reads fail closed** (`E_SCOPED_MODEL_MISSING_READ_SCOPE`), including `Model.all()`,
  `Model.find()`, `Model.first()`, `.pojo()`, `.count()`, `.paginate()`, relation preloads,
  relation sub-queries (`whereHas`, `whereDoesntHave`, `has`, `doesntHave`, `withCount`,
  `withAggregate`, `loadCount`, `loadAggregate`), and unscoped bulk model writes
  (`Model.query().update()`, `.delete()`, `.del()`, `.increment()`, `.decrement()`).
- **Predicate isolation**: the caller's `WHERE` expression is grouped with the required scope
  equality while preserving Lucid's SQL precedence and explicit `.wrapExisting()` boundaries.
  Inspecting SQL before adding more predicates does not change the result.
- **`.clearWhere()` resilience**: clearing `WHERE` clauses removes caller predicates only; the
  private scope state re-injects the scope predicate when SQL is compiled.
- **Dynamic table-alias qualification**: `.from({ p: 'projects' })`, `.from('projects as p')`, and
  literal-dot aliases qualify the scope column against the active table reference at compile time.
- **Clones, pagination, and `groupLimit()`**: scope state propagates through `applyQueryFlags()`
  and derived `from(scopedSubQuery)` queries.
- **`UNION` / `UNION ALL`**. Choose the authorized scope for each branch. The root query's
  scope does not filter other branches or require them to use the same key. A scoped root
  rejects raw callbacks and plain database builders. A scoped model's `Model.query()` without
  a scope decision fails its own scope check. When the model allows `Model.unscoped()`, that
  explicit opt-out is accepted as a branch and can return rows from other scopes.

## Write and lifecycle enforcement

- **Inserts** (`save`, `saveQuietly`, `create`, `createQuietly`, `createMany`, `createManyQuietly`)
  require a valid scope key (`E_SCOPED_MODEL_MISSING_WRITE_SCOPE`).
- **Updates and deletes** (`save`, `saveQuietly`, `delete`, `deleteQuietly`) verify the trusted
  original hydrated scope, reject scope mutation (`E_SCOPED_MODEL_IMMUTABLE_SCOPE`) even from a
  late `@beforeSave` hook, and pin the scope column in the underlying query.
- **Partial projections**: persisted rows loaded without selecting the scope column have no trusted
  original scope and fail closed on `refresh()`, `save()`, `delete()`, and `lockForUpdate()`.
- **`Model.truncate()`** always fails closed (`E_SCOPED_MODEL_MISSING_WRITE_SCOPE`).
- **`row.lockForUpdate()`** scopes the locked read to the row's trusted scope and preserves any
  active caller transaction.
- **Soft-delete composition**: `$getQueryFor('delete')` works whether a soft-delete mixin (returning
  a `{ del, delete }` handle) is composed before or after `withScopeColumn`.

## Database trigger scope and limits

`ScopeConstraints` generates deterministic, SHA-256-suffixed identifiers bounded to 63 characters
(respecting PostgreSQL `NAMEDATALEN` and preventing cross-table SQLite collisions), runs inside a
transaction, and emits `DROP TRIGGER IF EXISTS` before `CREATE TRIGGER` so installation is
idempotent.

Trigger limits to account for in schema design:

- Triggers validate child `INSERT` and `UPDATE` writes going forward; they do not retroactively
  audit pre-existing rows.
- Child-only triggers do not prevent a parent row from changing its scope or being deleted
  concurrently. Always install `immutable: true` on parent tables too, and pair with composite
  foreign keys (`FOREIGN KEY (company_id, project_id) REFERENCES projects (company_id, id)`) where
  strict parent-delete referential integrity is required.
- Raw `db.from(...)` or `db.rawQuery(...)` calls bypass Lucid model wrappers by design; use
  `forScopeQuery` or database-level constraints (and PostgreSQL Row-Level Security where
  appropriate) for defence in depth.
