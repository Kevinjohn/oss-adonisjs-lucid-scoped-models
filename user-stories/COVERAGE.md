# Capability coverage

| Capability                                       | Story        | Primary tests                            |
| ------------------------------------------------ | ------------ | ---------------------------------------- |
| Fail-closed reads, `.pojo()`, bulk, sub-queries  | US-SCOPED-01 | `tests/scoped_model.spec.ts`             |
| Leading `.orWhere()`, `.clearWhere()`, aliases   | US-SCOPED-01 | `tests/scoped_model.spec.ts`             |
| `UNION` / `UNION ALL` branch enforcement         | US-SCOPED-01 | `tests/scoped_model.spec.ts`             |
| Write validation, immutability, `*Quietly()`     | US-SCOPED-02 | `tests/scoped_model.spec.ts`             |
| Partial projection safety & `lockForUpdate()`    | US-SCOPED-02 | `tests/scoped_model.spec.ts`             |
| Soft-delete composition in both orders           | US-SCOPED-02 | `tests/scoped_model.spec.ts`             |
| Key type narrowing (`string`, `integer`, `uuid`) | US-SCOPED-02 | `tests/types/scoped_model_types.spec.ts` |
| Hardened raw `forScopeQuery`                     | US-SCOPED-03 | `tests/scoped_model.spec.ts`             |
| SQLite & PostgreSQL `ScopeConstraints`           | US-SCOPED-04 | `tests/migrations.spec.ts`               |
| Built exports & packed consumer install          | US-SCOPED-01 | `tests/package_exports.spec.ts`          |
