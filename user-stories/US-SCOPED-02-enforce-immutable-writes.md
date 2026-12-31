# US-SCOPED-02 — Keep model writes in their original scope

As an application developer, I want to persist scoped rows so that a later change cannot move a row across scopes.

**Status:** Current
**Access:** A model with a valid new key or trusted hydrated key
**Entry:** `save`, `delete`, quiet variants, `refresh` or `lockForUpdate(callback)`
**Documentation:** [Guide](../docs/reference/scope-contract.md#write-and-lifecycle-enforcement)
**Source:** [mixin.ts](../src/mixin.ts)
**Coverage:** [scoped_model.spec.ts](../tests/scoped_model.spec.ts), [scoped_model_types.spec.ts](../tests/types/scoped_model_types.spec.ts)

## Acceptance criteria

- Inserts, including multi-row and quiet creates, require a valid property. Persisted writes require the original key. Missing keys raise `E_SCOPED_MODEL_MISSING_WRITE_SCOPE`. Changing an existing key raises `E_SCOPED_MODEL_IMMUTABLE_SCOPE` even after late save hooks.
- Include the scope column when loading the row. Refresh and locking without a trusted original fail with `E_SCOPED_MODEL_MISSING_READ_SCOPE`. Reload a complete projection before retrying.
- `lockForUpdate` requires a primary key and a matching row. The callback receives the locked row in the current transaction or a new one. Its result is returned. A missing primary key or row raises Lucid's deleted-model error.
- Soft-delete mixins can be composed in either order. `Model.truncate()` always refuses.

## User flow

```mermaid
flowchart TD
    A["Create a row or load it with its scope"] --> B{"Usable scope for this operation?"}
    B -->|No| C["Supply a valid key or reload the complete row"]
    B -->|Yes| D{"Trying to move a stored row?"}
    D -->|Yes| E["Keep its original scope"]
    D -->|No| F["Save, delete, refresh or work with the locked row"]
```

## Code flow

```mermaid
flowchart TD
    A["Lucid lifecycle, including quiet writes"] --> B["$getQueryFor"]
    B -->|Insert| C["isValidScopeValue"]
    B -->|Update or delete| D["requirePersistedScopeForWrite"]
    C -->|Invalid| E["Reject missing write scope"]
    D -->|Missing or changed| F["Reject missing or immutable scope"]
    C -->|Valid| G["Delegate insert"]
    D -->|Valid| H["Build the scoped write or delegate soft delete"]
    B -->|Refresh| I["captureTrustedScope"]
    J["lockForUpdate"] --> I
    I -->|Missing| K["Reject missing read scope"]
    I -->|Refresh| L["setQueryScope on refresh query"]
    I -->|Lock with primary key| M["forScope and forUpdate in transaction"]
    M -->|Found| N["Return callback result"]
    M -->|Gone| O["E_MODEL_DELETED"]
    I -->|Lock without primary key| O
```

**Code references:** [mixin.ts](../src/mixin.ts), [state.ts](../src/state.ts), [validation.ts](../src/validation.ts)
