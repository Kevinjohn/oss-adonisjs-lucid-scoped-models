# US-SCOPED-02: Enforce immutable scoped writes and lifecycle

## Goal

As an application developer, I want inserts, updates, deletes, quiet lifecycle writes, refreshes,
and row locks on a scoped model to require a valid scope and forbid scope mutation, even when
composed with soft-delete mixins.

## Contract

- Inserts (`save`, `saveQuietly`, `create`, `createQuietly`, `createMany`, `createManyQuietly`)
  require a valid key matching `keyType` (`'string'`, `'integer'`, or `'uuid'`) or throw
  `E_SCOPED_MODEL_MISSING_WRITE_SCOPE`.
- Persisted rows reject scope mutation on `save`, `saveQuietly`, `delete`, `deleteQuietly`, and
  late `@beforeSave` hooks with `E_SCOPED_MODEL_IMMUTABLE_SCOPE`.
- Partial projections without the scope column fail closed on `refresh`, `save`, `delete`, and
  `lockForUpdate`.
- `Model.truncate()` throws `E_SCOPED_MODEL_MISSING_WRITE_SCOPE`.
- `row.lockForUpdate(cb)` scopes the locked read to the row's trusted scope.
- Composition with soft-delete mixins works in either composition order.

## Verification

- `tests/scoped_model.spec.ts`
- `tests/types/scoped_model_types.spec.ts`
