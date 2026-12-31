# Decision gaps

The [scope contract](../docs/reference/scope-contract.md#read-and-query-builder-enforcement) describes refusal of unscoped branches. The [union checks](../src/query_builder.ts) reject missing decisions but allow an explicitly unscoped branch on a scoped root. The broader guide wording can therefore mislead callers. Whether to disallow that explicit opt-out is an open contract decision. They do not require every branch to select the same key. The [raw wrapper](../src/query.ts) likewise looks for registered state. The stories describe this distinction. No decision requiring a single key across a union was found.

[Database triggers](../src/migrations.ts) apply to future writes. They do not audit existing rows or guarantee parent-delete integrity. Review existing data, make parent keys immutable and use composite foreign keys where needed.
