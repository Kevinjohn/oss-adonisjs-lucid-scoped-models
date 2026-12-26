import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { compose } from '@adonisjs/core/helpers'
import { Emitter } from '@adonisjs/core/events'
import { Logger } from '@adonisjs/core/logger'
import { Database } from '@adonisjs/lucid/database'
import { Adapter, BaseModel, column } from '@adonisjs/lucid/orm'
import { errors, forScopeQuery, withScopeColumn } from '@kevinjohn/adonisjs-lucid-scoped-models'
import { ScopeConstraints } from '@kevinjohn/adonisjs-lucid-scoped-models/migrations'

class Project extends compose(BaseModel, withScopeColumn({ column: 'company_id' })) {
  static table = 'projects'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare companyId: string

  @column()
  declare name: string
}

const usePg = process.env.DB_CLIENT === 'pg'
const schema = `scoped_models_consumer_${randomUUID().replaceAll('-', '')}`
const db = new Database(
  {
    connection: 'primary',
    connections: {
      primary: usePg
        ? {
            client: 'pg',
            connection: {
              host: process.env.DB_HOST,
              port: Number(process.env.DB_PORT),
              user: process.env.DB_USER,
              password: process.env.DB_PASSWORD,
              database: process.env.DB_DATABASE,
            },
            searchPath: [schema],
          }
        : {
            client: 'better-sqlite3',
            connection: { filename: ':memory:' },
            useNullAsDefault: true,
          },
    },
  },
  new Logger({ enabled: false, name: 'consumer', level: 'info' }),
  new Emitter({} as never)
)

BaseModel.useAdapter(new Adapter(db))
const conn = db.connection('primary')

try {
  assert.equal(conn.dialect.name, usePg ? 'postgres' : 'better-sqlite3')
  if (usePg) await conn.rawQuery(`CREATE SCHEMA "${schema}"`)
  await conn.schema.createTable('projects', (table) => {
    table.string('id').primary()
    table.string('company_id').notNullable()
    table.string('name').notNullable()
  })

  await new ScopeConstraints(conn).install({
    table: 'projects',
    scopeColumn: 'company_id',
  })

  await Project.create({ id: 'p-1', companyId: 'co-a', name: 'Alpha' })
  await Project.create({ id: 'p-2', companyId: 'co-b', name: 'Beta' })

  await assert.rejects(() => Project.all(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
  await assert.rejects(() => Project.query().pojo(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)

  const scoped = await Project.forScope('co-a').orWhere('id', 'p-2')
  assert.deepEqual(
    scoped.map((row) => row.id),
    []
  )

  const raw = await forScopeQuery(conn, {
    table: 'projects',
    column: 'company_id',
    scopeId: 'co-a',
  })
  assert.equal(raw.length, 1)
} finally {
  if (usePg) await conn.rawQuery(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
  await db.manager.closeAll()
}
