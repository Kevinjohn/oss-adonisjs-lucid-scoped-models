# AdonisJS Lucid Scoped Models

Fail-closed tenant/scope isolation mixin, raw query helper, and schema triggers for AdonisJS 7
Lucid models.

## Why

Implicit ambient tenant context (`AsyncLocalStorage`) hides scope boundaries and breaks easily
around background jobs, scripts, and explicit database transactions. This package enforces
**explicit, fail-closed scoping** instead:

- Every model read (`all`, `first`, `find`, `findOrFail`, `findBy`, `query`, `paginate`, and
  relation `.preload()`) **throws `E_MISSING_READ_SCOPE`** unless the caller explicitly passed a
  scope via `Model.forScope(scopeId)`, `.withScopes((s) => s.applyScope(scopeId))`, or opted out
  with `Model.unscoped()`.
- `forScope` and `applyScope` isolate the scope predicate with Lucid's `wrapExisting()` so
  chained `.where(...).orWhere(...)` clauses stay inside the scope.
- Every model save and delete requires a valid non-blank scope key (`E_MISSING_WRITE_SCOPE`), and
  persisted rows refuse scope-column mutations (`E_IMMUTABLE_SCOPE`).
- Instance `refresh()`, `save()`, and `delete()` pin their generated SQL query to the row's
  original scope column as defense-in-depth.
- `guardScope` / `dropScopeGuards` install matching SQLite and PostgreSQL triggers to block
  cross-scope foreign-key references and scope-column updates at the database layer.

## Requirements

- Node.js `>=24.11.1`
- `@adonisjs/core` `^7.0.0`
- `@adonisjs/lucid` `^22.0.0`

## Usage

### 1. Compose a scoped Lucid model

```ts
import { compose } from '@adonisjs/core/helpers'
import { BaseModel, column } from '@adonisjs/lucid/orm'
import { withScopeColumn } from '@kevinjohn/adonisjs-lucid-scoped-models'

export default class Project extends compose(BaseModel, withScopeColumn({ column: 'company_id' })) {
  @column({ isPrimary: true })
  declare id: string

  @column()
  declare companyId: string

  @column()
  declare name: string
}
```

Use `{ column: 'tenant_id', property: 'tenantId', keyType: 'integer' }` for positive-integer
scope keys, or `allowUnscoped: false` to disallow `Model.unscoped()` on sensitive models.

### 2. Read and write explicitly by scope

```ts
// Scoped reads (with optional caller transaction):
const projects = await Project.forScope(companyId, { client: trx })
  .where('status', 'active')
  .orWhere('status', 'draft')

// Scoped pagination:
const page = await Project.forScope(companyId).paginate(1, 25)

// Scoped relation preloads:
const project = await Project.forScope(companyId)
  .where('id', projectId)
  .preload('tasks', (tasks) => tasks.withScopes((s) => s.applyScope(companyId)))
  .firstOrFail()

// Explicit cross-scope maintenance read (when allowUnscoped is true, the default):
const allProjects = await Project.unscoped()
```

### 3. Bulk queries (where Lucid bypasses model hooks)

Lucid's query builder `.update()` and `.delete()` do not run model hooks. Use `Model.forScope(...)`
or `forScopeQuery(...)` so the scope predicate is still enforced and grouped:

```ts
import { forScopeQuery } from '@kevinjohn/adonisjs-lucid-scoped-models'

await forScopeQuery(trx, 'tasks', 'company_id', companyId).where('archived', true).delete()
```

Note: Do not chain `.orWhere(...)` as the very first predicate directly after `forScope` /
`forScopeQuery`; always begin your caller predicates with `.where(...)` before `.orWhere(...)`.

### 4. Database-layer scope guards (SQLite & PostgreSQL)

```ts
import { BaseSchema } from '@adonisjs/lucid/schema'
import { dropScopeGuards, guardScope } from '@kevinjohn/adonisjs-lucid-scoped-models/migrations'

export default class extends BaseSchema {
  async up() {
    this.defer(async (db) => {
      await guardScope(db, {
        table: 'tasks',
        scopeColumn: 'company_id',
        references: [{ column: 'project_id', table: 'projects' }],
      })
    })
  }

  async down() {
    this.defer(async (db) => {
      await dropScopeGuards(db, {
        table: 'tasks',
        scopeColumn: 'company_id',
        references: [{ column: 'project_id', table: 'projects' }],
      })
    })
  }
}
```

## Non-goals

- No `AsyncLocalStorage` ambient tenant context.
- No HTTP subdomain/header tenant resolution (use `@kevinjohn/adonisjs-access-control` scope
  middleware or application route middleware).
- No database-per-tenant or schema-per-tenant connection switching.

## License

MIT. See [LICENSE.md](LICENSE.md).
