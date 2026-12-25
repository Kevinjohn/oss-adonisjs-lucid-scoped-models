# Roles, interfaces and source map

## Roles

- **Application developer**: composes Lucid models with `withScopeColumn`, uses `forScope` /
  `applyScope` / `forScopeQuery`, and installs schema constraints in migrations.
- **Operator / maintenance job**: runs explicitly unscoped cross-tenant queries with `Model.unscoped()`
  on models where `allowUnscoped` is enabled.

## Source map

| File                     | Responsibility                                                          |
| ------------------------ | ----------------------------------------------------------------------- |
| `index.ts`               | Root public entry point                                                 |
| `src/mixin.ts`           | `withScopeColumn` mixin, write/lifecycle checks, `lockForUpdate`        |
| `src/query_builder.ts`   | `ModelQueryBuilder` prototype wrappers (`applyWhere`, `from`, `union`)  |
| `src/where_stack.ts`     | Non-draining caller predicate grouping and scope predicate injection    |
| `src/table_reference.ts` | Dynamic active FROM table and literal-dot alias column qualification    |
| `src/state.ts`           | Private `WeakMap` state, protocol version check, `@column` verification |
| `src/query.ts`           | `forScopeQuery` hardened raw Lucid database query builder               |
| `src/migrations.ts`      | `ScopeConstraints` class and pure SQLite / PostgreSQL DDL generators    |
| `src/validation.ts`      | Scope key validation (`string`, `integer`, `uuid`) and bounded hashes   |
| `src/errors.ts`          | `E_SCOPED_MODEL_*` exception classes and constants                      |
| `src/types.ts`           | Public TypeScript interfaces and `ScopeKeyFor<K>` type helpers          |
