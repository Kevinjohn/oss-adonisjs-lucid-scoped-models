# Decision gaps

No open implementation gaps for v0.1.1.

## Known architectural boundaries (by design)

- Raw `db.from(...)` and `db.rawQuery(...)` calls do not go through Lucid's `ModelQueryBuilder`;
  applications should use `forScopeQuery`, database triggers (`ScopeConstraints`), composite foreign
  keys, or PostgreSQL Row-Level Security for defence in depth.
- `ScopeConstraints` triggers validate child writes going forward and do not retroactively check
  pre-existing rows or prevent concurrent parent deletion without composite foreign keys.
