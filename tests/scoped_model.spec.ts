import { randomUUID } from 'node:crypto'
import { compose } from '@adonisjs/core/helpers'
import { Emitter } from '@adonisjs/core/events'
import { AppFactory } from '@adonisjs/core/factories/app'
import { LoggerFactory } from '@adonisjs/core/factories/logger'
import { Database } from '@adonisjs/lucid/database'
import { BaseModel, column, hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import { getActiveTest, test } from '@japa/runner'
import { errors, forScopeQuery, withScopeColumn } from '../index.ts'

const dbClient = process.env.DB_CLIENT ?? 'better-sqlite3'
if (dbClient !== 'pg' && dbClient !== 'better-sqlite3') {
  throw new Error(`Unsupported DB_CLIENT: ${dbClient}. Use better-sqlite3 or pg.`)
}

async function createDatabase() {
  const activeTest = getActiveTest()
  if (!activeTest) throw new Error('Database fixtures require an active test')

  const app = new AppFactory().create(new URL('../', import.meta.url), () => {})
  const db = new Database(
    {
      connection: dbClient,
      connections: {
        'better-sqlite3': {
          client: 'better-sqlite3',
          connection: { filename: ':memory:' },
        },
        'pg': {
          client: 'pg',
          connection: {
            host: process.env.DB_HOST ?? '127.0.0.1',
            port: Number(process.env.DB_PORT ?? 55435),
            user: process.env.DB_USER ?? 'package_test',
            password: process.env.DB_PASSWORD ?? 'package_test',
            database: process.env.DB_DATABASE ?? 'package_test',
          },
        },
      },
    },
    new LoggerFactory().create(),
    new Emitter(app)
  )

  let pgTransaction: Awaited<ReturnType<Database['beginGlobalTransaction']>> | undefined
  activeTest.cleanup(async () => {
    try {
      await pgTransaction?.rollback()
    } finally {
      await db.manager.closeAll()
    }
  })
  if (dbClient === 'pg') pgTransaction = await db.beginGlobalTransaction()
  const client = pgTransaction ?? db.connection()
  return { db, client }
}

async function createStringFixture(options: { allowUnscoped?: boolean } = {}) {
  const { db, client } = await createDatabase()
  const suffix = randomUUID().replaceAll('-', '').slice(0, 12)
  const projectsTable = `projects_${suffix}`
  const tasksTable = `tasks_${suffix}`

  await client.schema.createTable(projectsTable, (table) => {
    table.string('id').primary()
    table.string('company_id').notNullable()
    table.string('name').notNullable()
    table.string('status').notNullable().defaultTo('active')
  })
  await client.schema.createTable(tasksTable, (table) => {
    table.string('id').primary()
    table.string('company_id').notNullable()
    table.string('project_id').notNullable()
    table.string('title').notNullable()
  })

  class Task extends compose(BaseModel, withScopeColumn({ column: 'company_id', ...options })) {
    static table = tasksTable
    static selfAssignPrimaryKey = true

    @column({ isPrimary: true })
    declare id: string

    @column()
    declare companyId: string

    @column()
    declare projectId: string

    @column()
    declare title: string
  }

  class Project extends compose(BaseModel, withScopeColumn({ column: 'company_id', ...options })) {
    static table = projectsTable
    static selfAssignPrimaryKey = true

    @column({ isPrimary: true })
    declare id: string

    @column()
    declare companyId: string

    @column()
    declare name: string

    @column()
    declare status: string

    @hasMany(() => Task, { foreignKey: 'projectId' })
    declare tasks: HasMany<typeof Task>
  }

  Project.useAdapter(db.modelAdapter())
  Task.useAdapter(db.modelAdapter())

  return { db, client, Project, Task, projectsTable, tasksTable }
}

test.group(`Scoped models on ${dbClient}`, () => {
  test('validates withScopeColumn options eagerly', ({ assert }) => {
    for (const invalid of [null, [], 'company_id', 42]) {
      assert.throws(() => withScopeColumn(invalid as never), errors.E_INVALID_SCOPE_CONFIGURATION)
    }
    for (const badColumn of ['', 'company-id', '1company', 'company id', 42]) {
      assert.throws(
        () => withScopeColumn({ column: badColumn as never }),
        errors.E_INVALID_SCOPE_CONFIGURATION
      )
    }
    for (const badProperty of ['', '   ', 42]) {
      assert.throws(
        () => withScopeColumn({ column: 'company_id', property: badProperty as never }),
        errors.E_INVALID_SCOPE_CONFIGURATION
      )
    }
    assert.throws(
      () => withScopeColumn({ column: 'company_id', keyType: 'uuid' as never }),
      errors.E_INVALID_SCOPE_CONFIGURATION
    )
    assert.throws(
      () => withScopeColumn({ column: 'company_id', allowUnscoped: 'yes' as never }),
      errors.E_INVALID_SCOPE_CONFIGURATION
    )
  })

  test('fails closed on every unscoped model read path', async ({ assert }) => {
    const { Project } = await createStringFixture()
    const created = await Project.create({
      id: 'p1',
      companyId: 'acme',
      name: 'Alpha',
      status: 'active',
    })

    for (const attempt of [
      () => Project.all(),
      () => Project.first(),
      () => Project.find(created.id),
      () => Project.findOrFail(created.id),
      () => Project.findBy('name', 'Alpha'),
      () => Project.query().exec(),
      () => Project.query().paginate(1, 10),
    ]) {
      const error = await attempt().then(
        () => assert.fail('Expected unscoped read to fail closed'),
        (cause: unknown) => cause
      )
      assert.instanceOf(error, errors.E_MISSING_READ_SCOPE)
      assert.include(error as InstanceType<typeof errors.E_MISSING_READ_SCOPE>, {
        code: 'E_MISSING_READ_SCOPE',
        model: 'Project',
        column: 'company_id',
      })
    }
  })

  test('isolates reads, orWhere chains, pagination, transactions, and preloads by scope', async ({
    assert,
  }) => {
    const { client, Project, Task } = await createStringFixture()
    await Project.createMany([
      { id: 'p1', companyId: 'acme', name: 'Acme Active', status: 'active' },
      { id: 'p2', companyId: 'acme', name: 'Acme Draft', status: 'draft' },
      { id: 'p3', companyId: 'beta', name: 'Beta Draft', status: 'draft' },
      { id: 'p4', companyId: 'beta', name: 'Beta Archived', status: 'archived' },
    ])
    await Task.createMany([
      { id: 't1', companyId: 'acme', projectId: 'p1', title: 'Acme Task' },
      { id: 't2', companyId: 'beta', projectId: 'p1', title: 'Leak Attempt' },
    ])

    // Chained .where(...).orWhere(...) stays inside the tenant scope.
    const acmeMatches = await Project.forScope('acme')
      .where('status', 'active')
      .orWhere('status', 'draft')
      .orderBy('id', 'asc')
    assert.deepEqual(
      acmeMatches.map((row) => row.id),
      ['p1', 'p2']
    )

    // Named applyScope wraps existing caller .where(...).orWhere(...) groups too.
    const viaScope = await Project.query()
      .where('status', 'draft')
      .orWhere('status', 'archived')
      .withScopes((scopes) => scopes.applyScope('beta'))
      .orderBy('id', 'asc')
    assert.deepEqual(
      viaScope.map((row) => row.id),
      ['p3', 'p4']
    )

    // Pagination propagates scope verification to the count query.
    const page = await Project.forScope('acme').orderBy('id', 'asc').paginate(1, 1)
    assert.equal(page.total, 2)
    assert.deepEqual(
      page.all().map((row) => row.id),
      ['p1']
    )

    // Explicit transaction client passes through forScope cleanly.
    const inTrx = await client.transaction(async (trx) => {
      return Project.forScope('beta', { client: trx }).orderBy('id', 'asc')
    })
    assert.deepEqual(
      inTrx.map((row) => row.id),
      ['p3', 'p4']
    )

    // Preloading a scoped child fails closed without applyScope, and isolates rows with it.
    await assert.rejects(
      () => Project.forScope('acme').where('id', 'p1').preload('tasks').firstOrFail(),
      errors.E_MISSING_READ_SCOPE
    )
    const loaded = await Project.forScope('acme')
      .where('id', 'p1')
      .preload('tasks', (tasks) => tasks.withScopes((scopes) => scopes.applyScope('acme')))
      .firstOrFail()
    assert.deepEqual(
      loaded.tasks.map((task) => task.id),
      ['t1']
    )
  })

  test('supports explicit unscoped reads and disallows them when allowUnscoped is false', async ({
    assert,
  }) => {
    const allowed = await createStringFixture()
    await allowed.Project.createMany([
      { id: 'p1', companyId: 'acme', name: 'Acme', status: 'active' },
      { id: 'p2', companyId: 'beta', name: 'Beta', status: 'active' },
    ])
    const all = await allowed.Project.unscoped().orderBy('id', 'asc')
    assert.deepEqual(
      all.map((row) => row.id),
      ['p1', 'p2']
    )

    const strict = await createStringFixture({ allowUnscoped: false })
    assert.throws(() => strict.Project.unscoped(), errors.E_UNSCOPED_READ_DISALLOWED)
  })

  test('enforces valid write scope, immutability, refresh, and defense-in-depth instance queries', async ({
    assert,
  }) => {
    const { client, Project } = await createStringFixture()

    // Missing or blank scope fails on create.
    for (const badScope of ['', '   ', 'x'.repeat(256), undefined, 42]) {
      const row = new Project()
      row.id = `bad-${String(badScope).slice(0, 6)}`
      row.name = 'Bad'
      row.status = 'active'
      Reflect.set(row, 'companyId', badScope)
      await assert.rejects(() => row.save(), errors.E_MISSING_WRITE_SCOPE)
    }

    const project = await Project.create({
      id: 'p1',
      companyId: 'acme',
      name: 'Original',
      status: 'active',
    })

    // Updating non-scope fields and refreshing works.
    project.name = 'Renamed'
    await project.save()
    await project.refresh()
    assert.equal(project.name, 'Renamed')

    // Mutating companyId on a persisted row fails on save and delete.
    project.companyId = 'beta'
    await assert.rejects(() => project.save(), errors.E_IMMUTABLE_SCOPE)
    await assert.rejects(() => project.delete(), errors.E_IMMUTABLE_SCOPE)

    // Restoring original scope allows clean delete.
    project.companyId = 'acme'
    await project.delete()
    assert.isNull(await Project.forScope('acme').where('id', 'p1').first())

    // Defense-in-depth: $getQueryFor rejects corrupted/missing scope on quiet updates & refresh.
    const corrupted = new Project()
    corrupted.id = 'p2'
    corrupted.name = 'Corrupted'
    corrupted.status = 'active'
    Reflect.set(corrupted, 'companyId', '')
    assert.throws(() => corrupted.$getQueryFor('refresh', client), errors.E_MISSING_READ_SCOPE)
    assert.throws(() => corrupted.$getQueryFor('update', client), errors.E_MISSING_WRITE_SCOPE)
    assert.throws(() => corrupted.$getQueryFor('delete', client), errors.E_MISSING_WRITE_SCOPE)

    // Invalid scope values passed to forScope / applyScope fail immediately.
    for (const badScope of ['', '   ', 'x'.repeat(256), 123 as never, null as never]) {
      assert.throws(() => Project.forScope(badScope), errors.E_INVALID_SCOPE_VALUE)
      assert.throws(
        () => Project.query().withScopes((scopes) => scopes.applyScope(badScope)),
        errors.E_INVALID_SCOPE_VALUE
      )
    }
  })

  test('supports integer scope keys and custom property names', async ({ assert }) => {
    const { db, client } = await createDatabase()
    const tableName = `items_${randomUUID().replaceAll('-', '').slice(0, 12)}`
    await client.schema.createTable(tableName, (table) => {
      table.increments('id')
      table.integer('tenant_id').notNullable()
      table.string('title').notNullable()
    })

    class Item extends compose(
      BaseModel,
      withScopeColumn({ column: 'tenant_id', property: 'orgId', keyType: 'integer' })
    ) {
      static table = tableName

      @column({ isPrimary: true })
      declare id: number

      @column({ columnName: 'tenant_id' })
      declare orgId: number

      @column()
      declare title: string
    }
    Item.useAdapter(db.modelAdapter())

    const first = await Item.create({ orgId: 10, title: 'Ten' })
    await Item.create({ orgId: 20, title: 'Twenty' })

    const found = await Item.forScope(10)
    assert.deepEqual(
      found.map((item) => item.title),
      ['Ten']
    )

    first.orgId = 20
    await assert.rejects(() => first.save(), errors.E_IMMUTABLE_SCOPE)

    for (const badInt of [0, -1, 1.5, '10' as never, Number.NaN]) {
      assert.throws(() => Item.forScope(badInt), errors.E_INVALID_SCOPE_VALUE)
    }
  })

  test('forScopeQuery isolates bulk raw updates and deletes with orWhere', async ({ assert }) => {
    const { client, Project, projectsTable } = await createStringFixture()
    await Project.createMany([
      { id: 'p1', companyId: 'acme', name: 'A1', status: 'active' },
      { id: 'p2', companyId: 'acme', name: 'A2', status: 'draft' },
      { id: 'p3', companyId: 'beta', name: 'B1', status: 'draft' },
    ])

    await forScopeQuery(client, projectsTable, 'company_id', 'acme')
      .where('status', 'active')
      .orWhere('status', 'draft')
      .update({ status: 'archived' })

    const beta = await Project.forScope('beta').where('id', 'p3').firstOrFail()
    assert.equal(beta.status, 'draft')

    await forScopeQuery(client, projectsTable, 'company_id', 'acme')
      .where('id', 'p1')
      .orWhere('status', 'archived')
      .delete()

    assert.isEmpty(await Project.forScope('acme'))
    assert.lengthOf(await Project.forScope('beta'), 1)

    // Validation errors on forScopeQuery.
    assert.throws(
      () => forScopeQuery(client, 'bad-table', 'company_id', 'acme'),
      errors.E_INVALID_SCOPE_CONFIGURATION
    )
    assert.throws(
      () => forScopeQuery(client, projectsTable, 'company_id', 0, { keyType: 'integer' }),
      errors.E_INVALID_SCOPE_VALUE
    )
  })
})
