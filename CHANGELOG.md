# Changelog

## Unreleased

## 0.1.0 - 2026-12-25

- Add `withScopeColumn` fail-closed Lucid model mixin enforcing explicit scoped reads (`forScope`,
  `applyScope`, optional `unscoped`), `wrapExisting()` predicate isolation, non-blank write scopes,
  scope-column immutability on persisted rows, pagination propagation, and `$getQueryFor`
  defense-in-depth.
- Add `forScopeQuery` helper for scoped raw Lucid query builder operations.
- Add SQLite and PostgreSQL schema trigger helpers (`guardScope`, `dropScopeGuards`,
  `guardScopeStatements`, `dropScopeGuardStatements`, `resolveScopeGuardDialect`) enforcing
  same-scope foreign-key references and scope-column immutability at the database layer.
- Export typed exceptions from `.` (`errors`) and `./errors`.
