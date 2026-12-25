# Package overview

`@kevinjohn/adonisjs-lucid-scoped-models` provides three complementary layers for multi-tenant
AdonisJS 7 Lucid applications:

1. **`withScopeColumn(options)`** — Lucid model mixin enforcing explicit scope on reads, writes,
   relation sub-queries, bulk model operations, and instance lifecycle methods.
2. **`forScopeQuery(client, options)`** — hardened raw Lucid `DatabaseQueryBuilder` pinned to a
   scope key.
3. **`ScopeConstraints`** (`@kevinjohn/adonisjs-lucid-scoped-models/migrations`) — idempotent,
   transactional SQLite and PostgreSQL trigger installation for scope immutability and same-scope
   references.

See [Scope contract](scope-contract.md) for the exact security guarantees and boundaries, and
[Errors](errors.md) for every error code.
