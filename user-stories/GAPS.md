# Decision gaps

The [scope contract](../docs/reference/scope-contract.md#read-and-query-builder-enforcement) now distinguishes a missing scope decision from an explicit opt-out. The [union checks](../src/query_builder.ts) allow an explicitly unscoped branch on a scoped root when the model permits it. The [raw wrapper](../src/query.ts) likewise checks for registered state. Neither wrapper compares keys across branches.

Whether to disallow an explicit opt-out under a scoped root remains an open contract decision. No decision requiring a single key across a union was found.

[Database triggers](../src/migrations.ts) apply to future writes. They do not audit existing rows or guarantee parent-delete integrity. Review existing data, make parent keys immutable and use composite foreign keys where needed.
