# US-SCOPED-01: Enforce scoped model reads

## Goal

As an application developer, I want every read, relation sub-query, bulk model query, and union on a
scoped Lucid model to fail closed unless an explicit scope is supplied, so cross-tenant data leaks
cannot slip through omitted filters or operator precedence bugs.

## Contract

- Unscoped reads (`all`, `find`, `first`, `paginate`, `pojo`, `count`, relation `preload`,
  `whereHas`, `whereDoesntHave`, `has`, `withCount`, `loadCount`) and unscoped bulk writes
  (`update`, `delete`, `del`, `increment`, `decrement`) throw `E_SCOPED_MODEL_MISSING_READ_SCOPE`.
- `Model.forScope(scopeId)` and `.withScopes((s) => s.applyScope(scopeId))` isolate all caller
  predicates (including leading `.orWhere(...)` and `.wrapExisting().orWhere(...)`), resist
  `.clearWhere()`, qualify dynamic table aliases, and propagate through `.clone()`, `.paginate()`,
  and `.groupLimit()`.
- `Model.unscoped()` permits explicit cross-scope reads unless `allowUnscoped: false`
  (`E_SCOPED_MODEL_UNSCOPED_DISALLOWED`).
- Scoped `union` and `unionAll` reject raw callbacks, unscoped model queries, and raw DB builders.

## Verification

- `tests/scoped_model.spec.ts`
- `tests/package_exports.spec.ts`
