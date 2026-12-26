# User story catalogue

Package version: `0.1.1`. Covers fail-closed scoped Lucid model reads and writes, hardened raw
scoped queries, database-level scope constraints, and installed package consumption.

## Index

| Story                                                      | Action                                                            | Status  |
| ---------------------------------------------------------- | ----------------------------------------------------------------- | ------- |
| [US-SCOPED-01](US-SCOPED-01-enforce-scoped-model-reads.md) | Fail closed on unscoped reads, relations, bulk writes, and unions | Current |
| [US-SCOPED-02](US-SCOPED-02-enforce-immutable-writes.md)   | Enforce write scope, immutability, quiet writes, and composition  | Current |
| [US-SCOPED-03](US-SCOPED-03-run-hardened-raw-queries.md)   | Run hardened raw Lucid queries pinned to one scope                | Current |
| [US-SCOPED-04](US-SCOPED-04-install-scope-constraints.md)  | Install idempotent SQLite and PostgreSQL scope triggers           | Current |

## Files

- [Template and maintenance rules](TEMPLATE.md)
- [Roles, interfaces and source map](REFERENCE.md)
- [Capability coverage](COVERAGE.md)
- [Decision gaps](GAPS.md)
