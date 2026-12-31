# US-SCOPED-04 — Install database scope constraints

As a migration author, I want to enforce scope rules at the database so that future writes respect them.

**Status:** Operator
**Access:** Migration access on SQLite or PostgreSQL
**Entry:** `new ScopeConstraints(client).install(options)`
**Documentation:** [Guide](../docs/reference/scope-contract.md#database-trigger-scope-and-limits)
**Source:** [migrations.ts](../src/migrations.ts)
**Coverage:** [migrations.spec.ts](../tests/migrations.spec.ts)

## Acceptance criteria

- Set `table` and `scopeColumn`. Optional `immutable` defaults to true. Each optional `references` entry needs a unique child `column` and target `table`. `referencedColumn` defaults to `id`. Only PostgreSQL accepts `schema`.
- Preview SQL with `scopeConstraintStatements(dialect, options)`. Invalid identifiers or duplicate child columns reject. Unsupported clients raise `E_SCOPED_MODEL_UNSUPPORTED_DIALECT`.
- Reinstalling replaces the named triggers using deterministic names bounded to 63 characters. No references and `immutable: false` yield no work. An existing transaction remains caller-owned. Review [trigger limits](GAPS.md) before relying on them.

## User flow

```mermaid
flowchart TD
    A["Choose immutable keys and same-scope references"] --> B["Preview or install constraints"]
    B -->|Invalid settings| A
    B -->|No rules| C["No schema changes"]
    B -->|Installed| D["Future writes are checked"]
    B -->|Failure| E["Roll back the migration and correct it"]
```

## Code flow

```mermaid
flowchart TD
    A["ScopeConstraints.install"] --> B["resolveScopeConstraintDialect"]
    B --> C["scopeConstraintStatements validates and generates DDL"]
    C -->|Invalid| D["Reject before execution"]
    C -->|Empty| E["Return without transaction"]
    C -->|Statements| F["#executeAtomic reuses or opens transaction"]
    F --> G["rawQuery executes ordered drops and creates"]
    G -->|Failure| H["Propagate to transaction owner"]
    G -->|Success| I["Return to migration"]
```

**Code references:** [migrations.ts](../src/migrations.ts), [types.ts](../src/types.ts), [validation.ts](../src/validation.ts)
