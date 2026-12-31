# US-SCOPED-01 — Read scoped models

As an application developer, I want to query records within an authorized scope so that unrelated records stay out of my results.

**Status:** Current
**Access:** Host supplies a valid key for each scoped model query
**Entry:** `Model.forScope(scopeId, adapterOptions?)` or `withScopes(s => s.applyScope(scopeId))`
**Documentation:** [Guide](../docs/reference/scope-contract.md#read-and-query-builder-enforcement)
**Source:** [mixin.ts](../src/mixin.ts)
**Coverage:** [scoped_model.spec.ts](../tests/scoped_model.spec.ts)

## Acceptance criteria

- Apply the named scope separately to scoped relation preloads, existence checks and aggregates. A missing decision fails with `E_SCOPED_MODEL_MISSING_READ_SCOPE` on reads and bulk updates, deletes, increments or decrements.
- Leading `orWhere`, `clearWhere`, aliases, clones, pagination and derived `groupLimit` queries preserve scope. Inspecting `toSQL()` before adding filters preserves Lucid precedence and explicit `wrapExisting()` groups.
- On a scoped root, `union` and `unionAll` reject bare callbacks and plain database builders. An explicitly unscoped root bypasses that branch check. An explicit `Model.unscoped()` branch is accepted even on a scoped root. A model branch with no decision fails its own scope check. Do not rely on the root to restrict other branches. Check [each branch](REFERENCE.md#query-boundaries).
- `Model.unscoped(adapterOptions?)` explicitly opts into cross-scope access unless disabled, when it raises `E_SCOPED_MODEL_UNSCOPED_DISALLOWED`.

## User flow

```mermaid
flowchart TD
    A["Choose the authorized scope for each query"] --> B["Filter, inspect or combine results"]
    B --> C{"Every query has an allowed scope decision?"}
    C -->|No| D["Correct the missing or invalid decision"]
    C -->|Yes| E["Read rows or apply the requested bulk operation"]
```

## Code flow

```mermaid
flowchart TD
    A["forScope or applyScope validates the key"] --> B["setQueryScope stores scoped state"]
    U["unscoped"] -->|Allowed| B1["setQueryScope records explicit opt-out"]
    U -->|Disabled| X["Refuse unscoped access"]
    B --> C["On a scoped root wrapUnion checks any union branches"]
    C -->|Unsupported| E
    B -->|No union| D
    C -->|Registered state or scoped model| D["wrapApplyWhere checks mapping and query state"]
    B1 -->|No union branch restriction| D
    N["Plain Model.query without a scope decision"] -->|Union| E
    N -->|Other reads| D
    D -->|Absent| E["E_SCOPED_MODEL_MISSING_READ_SCOPE"]
    D -->|Scoped| F["applyScopedWhereStack restores groups and adds qualified equality"]
    F --> G["Lucid compiles and executes the query"]
    D -->|Explicit opt-out| G
```

**Code references:** [mixin.ts](../src/mixin.ts), [state.ts](../src/state.ts), [validation.ts](../src/validation.ts), [query_builder.ts](../src/query_builder.ts), [where_stack.ts](../src/where_stack.ts), [table_reference.ts](../src/table_reference.ts)
