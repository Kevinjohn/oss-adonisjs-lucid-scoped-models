# @kevinjohn/adonisjs-lucid-scoped-models

> Pre-release `0.1.2` — fail-closed tenant and workspace scope isolation for AdonisJS 7 Lucid
> models, raw Lucid query builders, and SQLite / PostgreSQL migrations.

`@kevinjohn/adonisjs-lucid-scoped-models` enforces explicit scope boundaries directly on Lucid
models and query builders without requiring ambient AsyncLocalStorage context or a service provider.

## Features

- **Fail-closed reads and bulk queries**: `Model.all()`, `Model.find()`, `.pojo()`, `.count()`,
  `.paginate()`, relation preloads, relation sub-queries (`whereHas`, `withCount`, `loadCount`),
  and bulk `.update()` / `.delete()` / `.increment()` / `.decrement()` throw
  `E_SCOPED_MODEL_MISSING_READ_SCOPE` unless explicitly scoped via `Model.forScope(scopeId)`,
  `.withScopes((s) => s.applyScope(scopeId))`, or `Model.unscoped()`.
- **Query-builder hardening**: leading `.orWhere(...)` and `.wrapExisting().orWhere(...)` clauses
  stay inside the scope predicate, `.clearWhere()` cannot remove the scope filter, table aliases
  qualify dynamically, clones and `groupLimit()` inherit scope, and scoped `UNION` / `UNION ALL`
  rejects unscoped branches.
- **Immutable writes & quiet lifecycle**: `save`, `saveQuietly`, `create`, `createQuietly`,
  `createMany`, `createManyQuietly`, `delete`, `deleteQuietly`, and late `@beforeSave` hooks
  require a valid scope (`E_SCOPED_MODEL_MISSING_WRITE_SCOPE`) and forbid changing the scope column
  on persisted rows (`E_SCOPED_MODEL_IMMUTABLE_SCOPE`). `Model.truncate()` always fails closed.
- **Partial-projection and soft-delete safe**: persisted rows loaded without selecting the scope
  column fail closed on `refresh()`, `save()`, `delete()`, and `lockForUpdate()`. Composes cleanly
  with soft-delete mixins in either order.
- **Typed key formats**: `'string'`, `'integer'`, and `'uuid'` key types with narrowed TypeScript
  signatures (`ScopeKeyFor<K>`).
- **Hardened raw query builder**: `forScopeQuery(client, { table, column, scopeId })` applies the
  same predicate-isolation, `.clearWhere()`, alias, clone, and union protections to raw queries.
- **Database-level schema constraints**: `new ScopeConstraints(db).install(...)` installs
  idempotent, transactional SQLite and PostgreSQL triggers with deterministic 63-byte-bounded
  identifiers.

## Install

Requires Node.js 24.11.1+, `@adonisjs/core ^7.0.0` and `@adonisjs/lucid ^22.0.0`
([0.1.2 release notes](https://github.com/Kevinjohn/oss-adonisjs-lucid-scoped-models/releases/tag/v0.1.2)):

```sh
pnpm add https://github.com/Kevinjohn/oss-adonisjs-lucid-scoped-models/releases/download/v0.1.2/kevinjohn-adonisjs-lucid-scoped-models-0.1.2.tgz
```

## Quick start

```ts
import { compose } from '@adonisjs/core/helpers'
import { BaseModel, column } from '@adonisjs/lucid/orm'
import { withScopeColumn } from '@kevinjohn/adonisjs-lucid-scoped-models'

export default class Project extends compose(
  BaseModel,
  withScopeColumn({ column: 'company_id', keyType: 'uuid' })
) {
  @column({ isPrimary: true })
  declare id: string

  @column()
  declare companyId: string

  @column()
  declare name: string
}

// Scoped reads stay isolated even with leading .orWhere()
const rows = await Project.forScope(companyId).orWhere('name', 'Alpha')

// Relation preload & sub-queries require explicit scope on scoped related models
const projects = await Project.forScope(companyId).preload('tasks', (query) => {
  query.withScopes((scopes) => scopes.applyScope(companyId))
})
```

### Raw scoped queries

```ts
import { forScopeQuery } from '@kevinjohn/adonisjs-lucid-scoped-models'

await forScopeQuery(trx, {
  table: 'tasks',
  column: 'company_id',
  scopeId: companyId,
})
  .where('archived', true)
  .delete()
```

### Migration triggers

```ts
import { BaseSchema } from '@adonisjs/lucid/schema'
import { ScopeConstraints } from '@kevinjohn/adonisjs-lucid-scoped-models/migrations'

export default class extends BaseSchema {
  async up() {
    this.defer(async (db) => {
      await new ScopeConstraints(db).install({
        table: 'tasks',
        scopeColumn: 'company_id',
        references: [{ column: 'project_id', table: 'projects' }],
      })
    })
  }
}
```

## Documentation

[Search the guides and API reference](https://kevinjohn.github.io/oss-adonisjs-lucid-scoped-models/).

- [Getting started](docs/guide/getting-started.md)
- [Scope contract and limits](docs/reference/scope-contract.md)
- [Errors](docs/reference/errors.md)
- [User stories](user-stories/README.md)
- [Contributing](.github/CONTRIBUTING.md)
- [Security policy](.github/SECURITY.md)

## Development

```sh
pnpm install
pnpm check
pnpm test:built-exports
pnpm test:consumer
pnpm docs:check
pnpm docs:build
```

## Licence

MIT — see [LICENSE.md](LICENSE.md).
