# Capability coverage

The [source review](README.md) covers 6 actions. Existing IDs carry forward. New means newly documented in this catalogue.

| Story                                                      | Action                                    | Access                                                     | Status   | Catalogue |
| ---------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------- | -------- | --------- |
| [US-SCOPED-01](US-SCOPED-01-enforce-scoped-model-reads.md) | Read scoped models                        | Host supplies a valid key for each scoped model query      | Current  | Existing  |
| [US-SCOPED-02](US-SCOPED-02-enforce-immutable-writes.md)   | Keep model writes in their original scope | A model with a valid new key or trusted hydrated key       | Current  | Existing  |
| [US-SCOPED-03](US-SCOPED-03-run-hardened-raw-queries.md)   | Run a scoped database query               | A Lucid client and an authorized scope key                 | Current  | Existing  |
| [US-SCOPED-04](US-SCOPED-04-install-scope-constraints.md)  | Install database scope constraints        | Migration access on SQLite or PostgreSQL                   | Operator | Existing  |
| [US-SCOPED-05](US-SCOPED-05-configure-model.md)            | Configure a scoped model                  | AdonisJS host with Lucid and a scope column                | Current  | New       |
| [US-SCOPED-06](US-SCOPED-06-remove-constraints.md)         | Remove database scope constraints         | Migration privileges and the original installation options | Operator | New       |
