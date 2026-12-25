# Architecture decisions

## Query-builder compilation over fetch hooks

Early prototypes enforced read scoping inside `@beforeFind`, `@beforeFetch`, and `@beforePaginate`
hooks. Adversarial testing against Lucid 22 demonstrated that `.pojo()`, relation sub-queries
(`whereHas`, `withCount`, `loadCount`), bulk `.update()` / `.delete()`, `.clearWhere()`, and
leading `.orWhere()` clauses bypass model hooks. Enforcing scope inside `ModelQueryBuilder.prototype`
(`applyWhere`, `applyQueryFlags`, `from`, `union`, `unionAll`) with a private `WeakMap` closes all
of those vectors in one place.

## `$getQueryFor` enforcement and trusted hydrated scope

`*Quietly()` lifecycle methods (`saveQuietly`, `createQuietly`, `deleteQuietly`) skip `@beforeSave`
and `@beforeDelete`, and late application hooks can mutate fields after mixin hooks run. Enforcing
write validity and immutability inside `$getQueryFor` against a private `WeakMap` of trusted
hydrated originals closes quiet-write bypasses, late-hook mutations, and partial-projection scope
forgeries while remaining compatible with soft-delete mixins in both composition orders.

## Bounded hashed trigger identifiers and `ScopeConstraints` class

PostgreSQL truncates unquoted and quoted identifiers beyond 63 bytes (`NAMEDATALEN - 1`), and
SQLite triggers share a database-wide namespace where `${table}_${column}` can collide across
tables (`a_b` + `c` vs `a` + `b_c`). Prefixing a human-readable slug with a 12-character SHA-256
digest of the NUL-separated `(dialect, schema, table, kind, column)` tuple guarantees deterministic,
collision-free identifiers within 63 bytes. Database I/O lives on the `ScopeConstraints` class in
line with suite packaging conventions.
