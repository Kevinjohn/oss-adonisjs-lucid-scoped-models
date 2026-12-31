# User story catalogue

Model integration, reads, writes, raw queries and database constraints for scoped Lucid applications.

Reviewed [source `fa15e6c5d57bce85d0a45cb26f54738e0002342d`](https://github.com/Kevinjohn/oss-adonisjs-lucid-scoped-models/tree/fa15e6c5d57bce85d0a45cb26f54738e0002342d). The manifest is at `0.1.2`. This source includes [unreleased changes](../CHANGELOG.md#unreleased) since that version. All 4 existing IDs are retained.

| Story                                                      | Action                                    | Status   |
| ---------------------------------------------------------- | ----------------------------------------- | -------- |
| [US-SCOPED-01](US-SCOPED-01-enforce-scoped-model-reads.md) | Read scoped models                        | Current  |
| [US-SCOPED-02](US-SCOPED-02-enforce-immutable-writes.md)   | Keep model writes in their original scope | Current  |
| [US-SCOPED-03](US-SCOPED-03-run-hardened-raw-queries.md)   | Run a scoped database query               | Current  |
| [US-SCOPED-04](US-SCOPED-04-install-scope-constraints.md)  | Install database scope constraints        | Operator |
| [US-SCOPED-05](US-SCOPED-05-configure-model.md)            | Configure a scoped model                  | Current  |
| [US-SCOPED-06](US-SCOPED-06-remove-constraints.md)         | Remove database scope constraints         | Operator |

See [coverage](COVERAGE.md), [roles and shared rules](REFERENCE.md), [decision gaps](GAPS.md) and the [story template](TEMPLATE.md).
