# US-SCOPED-04: Install database scope constraints

## Goal

As an application developer, I want idempotent, transactional SQLite and PostgreSQL triggers that
forbid scope column mutation and cross-scope foreign-key references at the database layer.

## Contract

- `new ScopeConstraints(client).install(options)` and `.drop(options)` run inside a transaction
  (reusing an active transaction client) and emit `DROP TRIGGER IF EXISTS` before `CREATE TRIGGER`.
- Generated identifiers are deterministically hashed and bounded to 63 bytes to avoid PostgreSQL
  `NAMEDATALEN` truncation and cross-table SQLite name collisions.
- Optional PostgreSQL `schema` qualifies tables and functions; passing `schema` on SQLite throws
  `InvalidArgumentsException`.
- Unsupported dialects throw `E_SCOPED_MODEL_UNSUPPORTED_DIALECT`.

## Verification

- `tests/migrations.spec.ts`
