# US-SCOPED-03 — Run a scoped database query

As an application developer, I want to pin a reporting or bulk query to a key so that it works without a model.

**Status:** Current
**Access:** A Lucid client and an authorized scope key
**Entry:** `forScopeQuery(client, { table, column, scopeId, keyType })`
**Documentation:** [Guide](../docs/reference/scope-contract.md#read-and-query-builder-enforcement)
**Source:** [query.ts](../src/query.ts)
**Coverage:** [scoped_model.spec.ts](../tests/scoped_model.spec.ts)

## Acceptance criteria

- Supply `table`, `column` and `scopeId`. See [identifier and key rules](REFERENCE.md#inputs) for optional `keyType`. Invalid configuration raises `InvalidArgumentsException` and invalid keys raise `E_SCOPED_MODEL_INVALID_SCOPE`.
- The returned builder qualifies aliases and preserves the scope through clones, `clearWhere`, `orWhere`, `wrapExisting` and filters added after `toSQL()`.
- Raw `union` and `unionAll` require registered state on every branch. A callback or unregistered query raises `E_SCOPED_MODEL_MISSING_READ_SCOPE`. See [branch responsibilities](REFERENCE.md#query-boundaries).

## User flow

```mermaid
flowchart TD
    A["Choose table, scope column and key"] --> B{"Valid inputs?"}
    B -->|No| A
    B -->|Yes| C["Filter or clone the report"]
    C -->|Unsupported branch| D["Replace it with a scoped query"]
    D --> C
    C -->|Accepted| E["Execute and inspect the result"]
```

## Code flow

```mermaid
flowchart TD
    A["forScopeQuery validates identifiers and scope"] -->|Invalid| B["Throw before client.from"]
    A -->|Valid| C["client.from then attachRawScopeEnforcement"]
    C -->|Clone| D["cloneScopedDbQuery reapplies wrappers"]
    D --> C
    C -->|Union| E["wrapUnion checks getQueryScope on branches"]
    E -->|Missing| F["E_SCOPED_MODEL_MISSING_READ_SCOPE"]
    E -->|Allowed| G["applyScopedDbWhere"]
    C -->|Compile| G
    G --> H["applyScopedWhereStack then original applyWhere"]
```

**Code references:** [query.ts](../src/query.ts), [validation.ts](../src/validation.ts), [where_stack.ts](../src/where_stack.ts), [table_reference.ts](../src/table_reference.ts), [state.ts](../src/state.ts)
