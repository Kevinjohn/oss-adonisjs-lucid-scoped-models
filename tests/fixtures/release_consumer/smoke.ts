import assert from 'node:assert/strict'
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

const db = new Database(
  {
    connection: 'primary',
    connections: {
      primary: {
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
  await db.manager.closeAll()
}
