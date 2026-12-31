# US-SCOPED-06 — Remove database scope constraints

As a migration author, I want to reverse an installation so that I can retire the intended triggers.

**Status:** Operator
**Access:** Migration privileges and the original installation options
**Entry:** `new ScopeConstraints(client).drop(options)`
**Documentation:** [Guide](../docs/reference/scope-contract.md#database-trigger-scope-and-limits)
**Source:** [migrations.ts](../src/migrations.ts)
**Coverage:** [migrations.spec.ts](../tests/migrations.spec.ts)

## Acceptance criteria

- Reuse the [installation options](US-SCOPED-04-install-scope-constraints.md). Only the named constraints are targeted. Inspect `dropScopeConstraintStatements(dialect, options)` before rollback.
- Missing targets tolerate repeated drops. PostgreSQL removes the corresponding trigger functions. No statements means no transaction. A failure propagates to the transaction owner.

## User flow

```mermaid
flowchart TD
    A["Select the original rules"] --> B["Preview and drop the matching constraints"]
    B -->|Success| C["Confirm those rules are retired"]
    B -->|Failure| D["Check dialect, options and transaction state"]
```

## Code flow

```mermaid
flowchart TD
    A["ScopeConstraints.drop resolves dialect"] --> B["dropScopeConstraintStatements validates options"]
    B -->|Invalid| C["Throw before execution"]
    B -->|No rules| D["Return"]
    B -->|DDL| E["#executeAtomic uses existing or new transaction"]
    E --> F["rawQuery drops triggers and PostgreSQL functions"]
    F -->|Error| G["Propagate to owner"]
    F -->|Done| D
```

**Code references:** [migrations.ts](../src/migrations.ts), [types.ts](../src/types.ts)
