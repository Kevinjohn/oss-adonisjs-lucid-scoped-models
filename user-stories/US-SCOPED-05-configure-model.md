# US-SCOPED-05 — Configure a scoped model

As an application developer, I want to map a scope column so that Lucid can enforce a deliberate scope choice.

**Status:** Current
**Access:** AdonisJS host with Lucid and a scope column
**Entry:** Compose `BaseModel` with `withScopeColumn(options)` and declare the mapped `@column`
**Documentation:** [Guide](../docs/guide/getting-started.md)
**Source:** [mixin.ts](../src/mixin.ts)
**Coverage:** [scoped_model.spec.ts](../tests/scoped_model.spec.ts), [package_exports.spec.ts](../tests/package_exports.spec.ts)

## Acceptance criteria

- Install the package with its [required peers](../docs/guide/getting-started.md#install). No provider is required. Set `column` and optionally `property` (defaults to camel case), `keyType` and `allowUnscoped` (defaults to true). See [input rules](REFERENCE.md#inputs).
- Map the property to the physical column. A missing or mismatched mapping fails on use. Correct the declaration and issue a new scoped query.
- The mixin extends Lucid's default model query builder. If using a custom builder class, call `extendModelQueryBuilder(builder)` for that class before use. Repeated calls on the same builder are safe. No request-derived key is supplied automatically.

## User flow

```mermaid
flowchart TD
    A["Install and map the model property"] --> B["Choose the key type and maintenance access"]
    B -->|Default builder| C["Try a scoped query"]
    B -->|Custom builder| E["Register the custom builder class"]
    E --> C
    C -->|Mapping error| A
    C -->|Valid| D["Use the model with explicit scope choices"]
```

## Code flow

```mermaid
flowchart TD
    A["withScopeColumn checks options"] -->|Invalid| B["InvalidArgumentsException"]
    A -->|Valid| C["extendModelQueryBuilder on ModelQueryBuilder"]
    C --> D["applyScopeColumnMixin registers model metadata"]
    D -->|Default| E["forScope calls assertScopedColumnMapping"]
    D -->|Custom| G["Host calls extendModelQueryBuilder on the custom class"]
    G --> E
    E -->|Mismatch| B
    E -->|Valid| F["Validate key and return scoped builder"]
```

**Code references:** [mixin.ts](../src/mixin.ts), [state.ts](../src/state.ts), [validation.ts](../src/validation.ts), [query_builder.ts](../src/query_builder.ts), [index.ts](../index.ts)
