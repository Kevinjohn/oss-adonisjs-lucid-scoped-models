# Errors

Every runtime failure throws a structured AdonisJS `Exception` subclass from
`@kevinjohn/adonisjs-lucid-scoped-models/errors` (also re-exported as `errors` from the root entry
point). Invalid developer configuration throws `InvalidArgumentsException` from
`@adonisjs/core/exceptions`.

| Code                                      | Class                                        | When thrown                                                                  |
| ----------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------- |
| `E_SCOPED_MODEL_MISSING_READ_SCOPE`       | `MissingReadScopeException`                  | Unscoped read, `.pojo()`, relation sub-query, bulk query, or raw union       |
| `E_SCOPED_MODEL_MISSING_WRITE_SCOPE`      | `MissingWriteScopeException`                 | Missing/invalid write scope, partial-projection write, or `Model.truncate()` |
| `E_SCOPED_MODEL_IMMUTABLE_SCOPE`          | `ImmutableScopeException`                    | Persisted model attempted to change its scope column value                   |
| `E_SCOPED_MODEL_INVALID_SCOPE`            | `InvalidScopeValueException`                 | Blank, oversized, non-integer, or malformed UUID scope key                   |
| `E_SCOPED_MODEL_UNSCOPED_DISALLOWED`      | `UnscopedReadDisallowedException`            | `Model.unscoped()` called when `allowUnscoped: false`                        |
| `E_SCOPED_MODEL_UNSUPPORTED_DIALECT`      | `UnsupportedScopeConstraintDialectException` | `ScopeConstraints` invoked against a dialect other than SQLite or Postgres   |
| `E_SCOPED_MODEL_PACKAGE_VERSION_MISMATCH` | `ScopedModelVersionMismatchException`        | Two incompatible copies of the package share one Lucid instance              |
