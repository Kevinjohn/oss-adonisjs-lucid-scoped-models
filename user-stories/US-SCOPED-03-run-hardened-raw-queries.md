# US-SCOPED-03: Run hardened raw scoped queries

## Goal

As an application developer, I want a raw Lucid database query builder pinned to a single scope for
reporting and bulk operations outside Lucid models, with the same `.orWhere()`, `.clearWhere()`,
alias, clone, and union protections as scoped models.

## Contract

- `forScopeQuery(client, { table, column, scopeId, keyType })` validates identifiers
  (`InvalidArgumentsException`) and `scopeId` (`E_SCOPED_MODEL_INVALID_SCOPE`).
- Leading `.orWhere()`, `.clearWhere()`, `.clone()`, and `.from({ alias: table })` preserve the
  pinned scope equality.
- `.union()` and `.unionAll()` reject unscoped queries and raw callbacks with
  `E_SCOPED_MODEL_MISSING_READ_SCOPE`.

## Verification

- `tests/scoped_model.spec.ts`
- `tests/types/scoped_model_types.spec.ts`
