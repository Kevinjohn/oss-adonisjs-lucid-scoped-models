# Roles and shared rules

Current means available under the stated conditions. Operator covers setup and maintenance. These labels describe availability. Test links identify supporting scenarios.

An application developer maps the scope property. The host chooses each authorized key. An operator must have explicit host permission for maintenance across scopes. The package does not select a scope from the request.

## Inputs

Use plain SQL identifiers of at most 63 characters. Start with an ASCII letter or underscore, then use letters, digits or underscores. `keyType` defaults to `string` (nonblank, up to 255 UTF-16 code units). `integer` takes a positive safe integer. `uuid` takes a canonical 36-character hexadecimal UUID. Check the [public options](../src/types.ts), [validation](../src/validation.ts) and [exception classes](../src/errors.ts).

## Query boundaries

The [model wrappers](../src/query_builder.ts) and [raw builder](../src/query.ts) track state per builder. For unions, select each branch deliberately. They do not compare scope keys across branches. An explicit `Model.unscoped()` carries a recorded decision and differs from a plain `Model.query()` with no decision. Pass trusted branches only. Direct database queries do not inherit model checks.

See the [public exports](../index.ts), [builder state](../src/state.ts), [alias resolution](../src/table_reference.ts) and [predicate grouping](../src/where_stack.ts).
