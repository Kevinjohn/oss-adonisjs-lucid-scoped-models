# Changelog

All notable changes to `@kevinjohn/adonisjs-lucid-scoped-models` are documented in this file.

## Unreleased

## 0.1.5 - 2027-01-02

### Changed

- Build and test with patched `minimatch` and `glob` releases. Applications never install them
  through this package, and its published code is unchanged.

## 0.1.4 - 2027-01-01

### Fixed

- Bind the persisted scope once when updating or deleting a model instance. Child,
  different-model and unwrapped builders retain the explicit filter, as do inner scope columns.

## 0.1.3 - 2026-12-31

### Fixed

- Preserve Lucid `WHERE` precedence and `.wrapExisting()` boundaries when scoped SQL is inspected
  before more predicates are added.

## 0.1.2 - 2026-12-27

- Move the guides and generated API reference to Astro Starlight. The documentation build checks
  local links, assets and heading anchors in the downloadable site. The published code
  is unchanged.

## 0.1.1 - 2026-12-26

First published release. Version 0.1.0 was prepared but never published. Its
[changelog entry](https://github.com/Kevinjohn/oss-adonisjs-lucid-scoped-models/blob/v0.1.1/CHANGELOG.md) lists what the
package contains.

### Added

- Add install instructions for the release archive.

### Tests

- The packed consumer check runs on SQLite and PostgreSQL, with the oldest and latest supported peers.

## 0.1.0 - 2026-12-25

- Add `withScopeColumn` fail-closed scope mixin for AdonisJS 7 Lucid models with query-builder
  enforcement (`applyWhere`, `applyQueryFlags`, `from`, `union`, `unionAll`), write/immutability
  enforcement across `*Quietly()` methods and late hooks, partial-projection safety, scoped
  `lockForUpdate()`, soft-delete composition safety, and `'string' | 'integer' | 'uuid'` key types.
- Add `forScopeQuery` hardened raw Lucid database query builder.
- Add `ScopeConstraints`, `scopeConstraintStatements`, `dropScopeConstraintStatements`, and
  `resolveScopeConstraintDialect` for idempotent, transactional SQLite and PostgreSQL triggers with
  deterministic 63-byte-bounded identifiers and optional PostgreSQL `schema` qualification.
- Add `E_SCOPED_MODEL_*` structured exceptions (`@kevinjohn/adonisjs-lucid-scoped-models/errors`).
