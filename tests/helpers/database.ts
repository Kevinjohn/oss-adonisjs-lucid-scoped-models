/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { Logger } from '@adonisjs/core/logger'
import { Emitter } from '@adonisjs/core/events'
import { Database } from '@adonisjs/lucid/database'
import { BaseModel } from '@adonisjs/lucid/orm'
import { Adapter } from '@adonisjs/lucid/orm'

/** Creates an isolated SQLite (or PostgreSQL when `DB_CLIENT=pg`) Lucid database for tests. */
export async function createTestDatabase() {
  const logger = new Logger({ enabled: false, name: 'test', level: 'info' })
  const emitter = new Emitter({} as never)

  const client = process.env.DB_CLIENT === 'pg' ? 'pg' : 'better-sqlite3'
  const connectionConfig =
    client === 'pg'
      ? {
          client: 'pg' as const,
          connection: {
            host: process.env.DB_HOST ?? '127.0.0.1',
            port: Number(process.env.DB_PORT ?? 5432),
            user: process.env.DB_USER ?? 'package_test',
            password: process.env.DB_PASSWORD ?? 'package_test',
            database: process.env.DB_DATABASE ?? 'package_test',
          },
        }
      : {
          client: 'better-sqlite3' as const,
          connection: { filename: ':memory:' },
          useNullAsDefault: true,
        }

  const db = new Database(
    {
      connection: 'primary',
      connections: { primary: connectionConfig },
    },
    logger,
    emitter
  )

  BaseModel.useAdapter(new Adapter(db))
  const conn = db.connection('primary')

  return {
    db,
    conn,
    async close() {
      await db.manager.closeAll()
    },
  }
}
