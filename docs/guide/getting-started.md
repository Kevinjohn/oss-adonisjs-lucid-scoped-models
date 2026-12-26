# Getting started

`@kevinjohn/adonisjs-lucid-scoped-models` adds fail-closed tenant, workspace, or organisation
isolation to AdonisJS 7 Lucid models without requiring a service provider or ambient request state.

## Install

Requires Node.js 24.11.1+, `@adonisjs/core ^7.0.0` and `@adonisjs/lucid ^22.0.0`
([0.1.1 release notes](https://github.com/Kevinjohn/oss-adonisjs-lucid-scoped-models/releases/tag/v0.1.1)):

```sh
pnpm add https://github.com/Kevinjohn/oss-adonisjs-lucid-scoped-models/releases/download/v0.1.1/kevinjohn-adonisjs-lucid-scoped-models-0.1.1.tgz
```

## Compose a scoped model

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
```

## Query within a scope

```ts
// Scoped read: leading .orWhere() and .clearWhere() cannot escape companyId.
const projects = await Project.forScope(companyId).where('name', 'Alpha').orWhere('name', 'Beta')

// Relation preload / whereHas / withCount on a scoped related model.
const withTasks = await Project.forScope(companyId).preload('tasks', (query) => {
  query.withScopes((scopes) => scopes.applyScope(companyId))
})

// Explicit cross-scope operator query (disabled when allowUnscoped: false).
const allProjects = await Project.unscoped().orderBy('id', 'asc')
```

## Raw query builder

For raw reporting queries or bulk writes outside a model class, use `forScopeQuery`:

```ts
import { forScopeQuery } from '@kevinjohn/adonisjs-lucid-scoped-models'

await forScopeQuery(trx, {
  table: 'tasks',
  column: 'company_id',
  scopeId: companyId,
  keyType: 'uuid',
})
  .where('archived', true)
  .delete()
```

## Database-level constraints

Install SQLite or PostgreSQL triggers in migrations with `ScopeConstraints`:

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

  async down() {
    this.defer(async (db) => {
      await new ScopeConstraints(db).drop({
        table: 'tasks',
        scopeColumn: 'company_id',
        references: [{ column: 'project_id', table: 'projects' }],
      })
    })
  }
}
```
