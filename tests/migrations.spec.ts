import { randomUUID } from 'node:crypto'
import { Emitter } from '@adonisjs/core/events'
import { AppFactory } from '@adonisjs/core/factories/app'
import { LoggerFactory } from '@adonisjs/core/factories/logger'
import { Database } from '@adonisjs/lucid/database'
import { getActiveTest, test } from '@japa/runner'
import {
  dropScopeGuards,
  dropScopeGuardStatements,
  errors,
  guardScope,
  guardScopeStatements,
  resolveScopeGuardDialect,
} from '../index.ts'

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

test.group('Schema scope guard statements', () => {
  test('resolves supported Lucid dialect names and refuses unsupported dialects', ({ assert }) => {
    assert.equal(resolveScopeGuardDialect('better-sqlite3'), 'sqlite')
    assert.equal(resolveScopeGuardDialect('sqlite3'), 'sqlite')
    assert.equal(resolveScopeGuardDialect('postgres'), 'pg')
    assert.equal(resolveScopeGuardDialect('pg'), 'pg')
    assert.throws(
      () => resolveScopeGuardDialect('mysql2'),
      errors.E_UNSUPPORTED_SCOPE_GUARD_DIALECT
    )
    assert.throws(
      () => guardScopeStatements('mysql' as never, { table: 'tasks', scopeColumn: 'company_id' }),
      errors.E_UNSUPPORTED_SCOPE_GUARD_DIALECT
    )
    assert.throws(
      () =>
        dropScopeGuardStatements('mysql' as never, { table: 'tasks', scopeColumn: 'company_id' }),
      errors.E_UNSUPPORTED_SCOPE_GUARD_DIALECT
    )
  })

  test('validates options and rejects invalid SQL identifiers and duplicate references', ({
    assert,
  }) => {
    for (const invalid of [null, [], 'tasks']) {
      assert.throws(
        () => guardScopeStatements('sqlite', invalid as never),
        errors.E_INVALID_SCOPE_CONFIGURATION
      )
    }
    assert.throws(
      () => guardScopeStatements('sqlite', { table: 'bad-table', scopeColumn: 'company_id' }),
      errors.E_INVALID_SCOPE_CONFIGURATION
    )
    assert.throws(
      () => guardScopeStatements('sqlite', { table: 'tasks', scopeColumn: 'bad-col' }),
      errors.E_INVALID_SCOPE_CONFIGURATION
    )
    assert.throws(
      () =>
        guardScopeStatements('sqlite', {
          table: 'tasks',
          scopeColumn: 'company_id',
          immutable: 'yes' as never,
        }),
      errors.E_INVALID_SCOPE_CONFIGURATION
    )
    assert.throws(
      () =>
        guardScopeStatements('sqlite', {
          table: 'tasks',
          scopeColumn: 'company_id',
          references: 'projects' as never,
        }),
      errors.E_INVALID_SCOPE_CONFIGURATION
    )
    assert.throws(
      () =>
        guardScopeStatements('sqlite', {
          table: 'tasks',
          scopeColumn: 'company_id',
          references: [null as never],
        }),
      errors.E_INVALID_SCOPE_CONFIGURATION
    )
    assert.throws(
      () =>
        guardScopeStatements('sqlite', {
          table: 'tasks',
          scopeColumn: 'company_id',
          references: [
            { column: 'project_id', table: 'projects' },
            { column: 'project_id', table: 'other' },
          ],
        }),
      errors.E_INVALID_SCOPE_CONFIGURATION
    )
    assert.throws(
      () =>
        guardScopeStatements('sqlite', {
          table: 'tasks',
          scopeColumn: 'company_id',
          references: [{ column: 'project_id', table: 'projects', referencedColumn: 'bad-id' }],
        }),
      errors.E_INVALID_SCOPE_CONFIGURATION
    )
  })

  test('generates ordered SQLite and PostgreSQL statements with optional immutability and custom referencedColumn', ({
    assert,
  }) => {
    const options = {
      table: 'tasks',
      scopeColumn: 'company_id',
      references: [{ column: 'project_slug', table: 'projects', referencedColumn: 'slug' }],
    } as const

    const sqliteUp = guardScopeStatements('sqlite', options)
    assert.lengthOf(sqliteUp, 3)
    assert.include(sqliteUp[0], 'BEFORE INSERT ON "tasks"')
    assert.include(sqliteUp[0], 'WHERE "slug" = NEW."project_slug"')
    assert.include(sqliteUp[1], 'BEFORE UPDATE OF "project_slug", "company_id"')
    assert.include(sqliteUp[2], '"tasks_company_id_immutable"')

    const sqliteDown = dropScopeGuardStatements('sqlite', options)
    assert.deepEqual(sqliteDown, [
      'DROP TRIGGER IF EXISTS "tasks_company_id_immutable"',
      'DROP TRIGGER IF EXISTS "tasks_project_slug_scope_update"',
      'DROP TRIGGER IF EXISTS "tasks_project_slug_scope_insert"',
    ])

    const pgUp = guardScopeStatements('pg', options)
    assert.lengthOf(pgUp, 4)
    assert.include(pgUp[0], '"tasks_0_immutable_company_id_fn"')
    assert.include(pgUp[1], '"tasks_0_immutable_company_id"')
    assert.include(pgUp[2], '"tasks_1_scope_project_slug_fn"')
    assert.include(pgUp[3], '"tasks_1_scope_project_slug"')

    const pgDown = dropScopeGuardStatements('pg', options)
    assert.deepEqual(pgDown, [
      'DROP TRIGGER IF EXISTS "tasks_1_scope_project_slug" ON "tasks"',
      'DROP FUNCTION IF EXISTS "tasks_1_scope_project_slug_fn"()',
      'DROP TRIGGER IF EXISTS "tasks_0_immutable_company_id" ON "tasks"',
      'DROP FUNCTION IF EXISTS "tasks_0_immutable_company_id_fn"()',
    ])

    // immutable: false omits the immutability trigger on both dialects.
    assert.lengthOf(
      guardScopeStatements('sqlite', {
        table: 'tasks',
        scopeColumn: 'company_id',
        immutable: false,
      }),
      0
    )
    assert.lengthOf(
      dropScopeGuardStatements('sqlite', {
        table: 'tasks',
        scopeColumn: 'company_id',
        immutable: false,
      }),
      0
    )
    assert.lengthOf(
      guardScopeStatements('pg', { table: 'tasks', scopeColumn: 'company_id', immutable: false }),
      0
    )
    assert.lengthOf(
      dropScopeGuardStatements('pg', {
        table: 'tasks',
        scopeColumn: 'company_id',
        immutable: false,
      }),
      0
    )
  })
})

test.group(`Schema scope guards on ${dbClient}`, () => {
  test('enforces same-scope references and scope immutability at the database layer, then drops cleanly', async ({
    assert,
  }) => {
    const { client } = await createDatabase()
    const suffix = randomUUID().replaceAll('-', '').slice(0, 12)
    const projectsTable = `projects_${suffix}`
    const tasksTable = `tasks_${suffix}`

    await client.schema.createTable(projectsTable, (table) => {
      table.string('id').primary()
      table.string('company_id').notNullable()
    })
    await client.schema.createTable(tasksTable, (table) => {
      table.string('id').primary()
      table.string('company_id').notNullable()
      table.string('project_id').nullable()
    })

    const guardOptions = {
      table: tasksTable,
      scopeColumn: 'company_id',
      references: [{ column: 'project_id', table: projectsTable }],
    }
    await guardScope(client, guardOptions)

    await client.table(projectsTable).multiInsert([
      { id: 'proj-a', company_id: 'acme' },
      { id: 'proj-b', company_id: 'beta' },
    ])

    // Same-scope reference and NULL reference succeed.
    await client.table(tasksTable).insert({ id: 't1', company_id: 'acme', project_id: 'proj-a' })
    await client.table(tasksTable).insert({ id: 't2', company_id: 'acme', project_id: null })

    // Cross-scope insert is rejected by the database trigger.
    await assert.rejects(
      () =>
        client.transaction((savepoint) =>
          savepoint
            .table(tasksTable)
            .insert({ id: 't-cross', company_id: 'acme', project_id: 'proj-b' })
        ),
      /cross-scope reference/
    )

    // Cross-scope update is rejected by the database trigger.
    await assert.rejects(
      () =>
        client.transaction((savepoint) =>
          savepoint.from(tasksTable).where('id', 't1').update({ project_id: 'proj-b' })
        ),
      /cross-scope reference/
    )

    // Scope column mutation is rejected by the immutability trigger.
    await assert.rejects(
      () =>
        client.transaction((savepoint) =>
          savepoint.from(tasksTable).where('id', 't1').update({ company_id: 'beta' })
        ),
      /is immutable/
    )

    // Dropping guards removes enforcement cleanly and is idempotent.
    await dropScopeGuards(client, guardOptions)
    await dropScopeGuards(client, guardOptions)
    await client.from(tasksTable).where('id', 't1').update({ company_id: 'beta' })
    const moved = await client.from(tasksTable).where('id', 't1').firstOrFail()
    assert.equal(moved.company_id, 'beta')
  })
})
