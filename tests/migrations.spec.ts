/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { test } from '@japa/runner'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import {
  dropScopeConstraintStatements,
  errors,
  resolveScopeConstraintDialect,
  ScopeConstraints,
  scopeConstraintStatements,
} from '../index.ts'
import { createTestDatabase } from './helpers/database.ts'

test.group('ScopeConstraints & SQL statement generators', () => {
  test('resolves supported Lucid dialect names and rejects unsupported dialects', ({ assert }) => {
    assert.equal(resolveScopeConstraintDialect('better-sqlite3'), 'sqlite')
    assert.equal(resolveScopeConstraintDialect('sqlite3'), 'sqlite')
    assert.equal(resolveScopeConstraintDialect('postgres'), 'pg')
    assert.equal(resolveScopeConstraintDialect('pg'), 'pg')

    assert.throws(
      () => resolveScopeConstraintDialect('mysql'),
      errors.E_SCOPED_MODEL_UNSUPPORTED_DIALECT
    )
    assert.throws(
      () =>
        scopeConstraintStatements('mysql' as never, {
          table: 'tasks',
          scopeColumn: 'company_id',
        }),
      errors.E_SCOPED_MODEL_UNSUPPORTED_DIALECT
    )
    assert.throws(
      () =>
        dropScopeConstraintStatements('mysql' as never, {
          table: 'tasks',
          scopeColumn: 'company_id',
        }),
      errors.E_SCOPED_MODEL_UNSUPPORTED_DIALECT
    )
  })

  test('validates options and rejects invalid identifiers, duplicates, or schema on SQLite', ({
    assert,
  }) => {
    assert.throws(() => new ScopeConstraints(null as never), InvalidArgumentsException)
    assert.throws(
      () => scopeConstraintStatements('sqlite', null as never),
      InvalidArgumentsException
    )
    assert.throws(() => scopeConstraintStatements('sqlite', [] as never), InvalidArgumentsException)
    assert.throws(
      () => scopeConstraintStatements('sqlite', { table: 'bad table', scopeColumn: 'company_id' }),
      InvalidArgumentsException
    )
    assert.throws(
      () => scopeConstraintStatements('sqlite', { table: 'tasks', scopeColumn: '1bad' }),
      InvalidArgumentsException
    )
    assert.throws(
      () =>
        scopeConstraintStatements('sqlite', {
          table: 'tasks',
          scopeColumn: 'company_id',
          immutable: 'yes' as never,
        }),
      InvalidArgumentsException
    )
    assert.throws(
      () =>
        scopeConstraintStatements('sqlite', {
          table: 'tasks',
          scopeColumn: 'company_id',
          references: 'bad' as never,
        }),
      InvalidArgumentsException
    )
    assert.throws(
      () =>
        scopeConstraintStatements('sqlite', {
          table: 'tasks',
          scopeColumn: 'company_id',
          references: [null as never],
        }),
      InvalidArgumentsException
    )
    assert.throws(
      () =>
        scopeConstraintStatements('sqlite', {
          table: 'tasks',
          scopeColumn: 'company_id',
          references: [
            { column: 'project_id', table: 'projects' },
            { column: 'project_id', table: 'other' },
          ],
        }),
      InvalidArgumentsException
    )
    assert.throws(
      () =>
        scopeConstraintStatements('sqlite', {
          table: 'tasks',
          scopeColumn: 'company_id',
          schema: 'app',
        }),
      InvalidArgumentsException
    )
    assert.throws(
      () =>
        dropScopeConstraintStatements('sqlite', {
          table: 'tasks',
          scopeColumn: 'company_id',
          schema: 'app',
        }),
      InvalidArgumentsException
    )
  })

  test('generates bounded <= 63-char collision-free identifiers for PostgreSQL and SQLite', ({
    assert,
  }) => {
    const longTable = 'very_long_organization_workspace_project_allocations_table'
    const longColumn = 'assigned_parent_project_allocation_reference_id'

    const pgSql = scopeConstraintStatements('pg', {
      table: longTable,
      scopeColumn: 'organization_workspace_company_id',
      schema: 'tenant_app',
      references: [{ column: longColumn, table: 'projects', referencedColumn: 'uuid_key' }],
    })
    assert.equal(pgSql.length, 6)
    assert.include(pgSql[0], '"tenant_app"."a0_')
    assert.include(pgSql[0], '$scope_fn$')
    assert.include(pgSql[1], 'DROP TRIGGER IF EXISTS')
    assert.include(
      pgSql[2],
      'ON "tenant_app"."very_long_organization_workspace_project_allocations_table"'
    )
    assert.include(pgSql[3], '"tenant_app"."a1_')
    assert.include(pgSql[3], 'FROM "tenant_app"."projects" WHERE "uuid_key"')

    // Every generated trigger and function identifier respects PostgreSQL's 63-byte NAMEDATALEN limit.
    for (const stmt of pgSql) {
      for (const match of stmt.matchAll(/"([a-zA-Z0-9_]+)"/g)) {
        assert.isAtMost(match[1].length, 63, `identifier exceeded 63 chars: ${match[1]}`)
      }
    }

    const pgDrop = dropScopeConstraintStatements('pg', {
      table: longTable,
      scopeColumn: 'organization_workspace_company_id',
      schema: 'tenant_app',
      references: [{ column: longColumn, table: 'projects' }],
    })
    assert.equal(pgDrop.length, 4)

    // Unqualified PostgreSQL (no schema) and immutable: false.
    const pgNoSchema = scopeConstraintStatements('pg', {
      table: 'tasks',
      scopeColumn: 'company_id',
      immutable: false,
      references: [{ column: 'project_id', table: 'projects' }],
    })
    assert.equal(pgNoSchema.length, 3)
    const pgNoSchemaDrop = dropScopeConstraintStatements('pg', {
      table: 'tasks',
      scopeColumn: 'company_id',
      immutable: false,
      references: [{ column: 'project_id', table: 'projects' }],
    })
    assert.equal(pgNoSchemaDrop.length, 2)

    // Cross-table SQLite collision check + full SQLite DDL (including immutable & drop) for both SQLite and PG test runs.
    const sqliteFull = scopeConstraintStatements('sqlite', {
      table: 'tasks',
      scopeColumn: 'company_id',
      references: [{ column: 'project_id', table: 'projects' }],
    })
    assert.equal(sqliteFull.length, 6)
    const sqliteFullDrop = dropScopeConstraintStatements('sqlite', {
      table: 'tasks',
      scopeColumn: 'company_id',
      references: [{ column: 'project_id', table: 'projects' }],
    })
    assert.equal(sqliteFullDrop.length, 3)
    const sqliteNoImmDrop = dropScopeConstraintStatements('sqlite', {
      table: 'tasks',
      scopeColumn: 'company_id',
      immutable: false,
      references: [{ column: 'project_id', table: 'projects' }],
    })
    assert.equal(sqliteNoImmDrop.length, 2)

    const first = scopeConstraintStatements('sqlite', {
      table: 'a_b',
      scopeColumn: 'company_id',
      immutable: false,
      references: [{ column: 'c', table: 'parents' }],
    })
    const second = scopeConstraintStatements('sqlite', {
      table: 'a',
      scopeColumn: 'company_id',
      immutable: false,
      references: [{ column: 'b_c', table: 'parents' }],
    })
    assert.notEqual(first[0], second[0])
    assert.notEqual(first[2], second[2])
  })

  test('enforces same-scope references and immutability live on SQLite, idempotently and atomically', async ({
    assert,
  }) => {
    const ctx = await createTestDatabase()
    try {
      await ctx.conn.schema.createTable('projects', (table) => {
        table.string('id').primary()
        table.string('company_id').notNullable()
      })
      await ctx.conn.schema.createTable('tasks', (table) => {
        table.string('id').primary()
        table.string('company_id').notNullable()
        table.string('project_id').nullable()
      })

      const constraints = new ScopeConstraints(ctx.conn)
      const options = {
        table: 'tasks',
        scopeColumn: 'company_id',
        references: [{ column: 'project_id', table: 'projects' }],
      }
      await constraints.install(options)
      // Re-installing is idempotent because DROP TRIGGER IF EXISTS precedes CREATE TRIGGER.
      await constraints.install(options)

      // No-op when immutable: false and no references.
      await constraints.install({ table: 'tasks', scopeColumn: 'company_id', immutable: false })
      await constraints.drop({ table: 'tasks', scopeColumn: 'company_id', immutable: false })

      await ctx.conn.table('projects').insert([
        { id: 'p-a', company_id: 'co-a' },
        { id: 'p-b', company_id: 'co-b' },
      ])

      // Same-scope insert and nullable FK insert succeed.
      await ctx.conn.table('tasks').insert([
        { id: 't-1', company_id: 'co-a', project_id: 'p-a' },
        { id: 't-null', company_id: 'co-a', project_id: null },
      ])

      // Cross-scope insert fails.
      await assert.rejects(
        () =>
          ctx.conn.table('tasks').insert({
            id: 't-cross',
            company_id: 'co-a',
            project_id: 'p-b',
          }),
        /cross-scope reference on tasks\.project_id/
      )

      // Cross-scope update fails.
      await assert.rejects(
        () => ctx.conn.from('tasks').where('id', 't-1').update({ project_id: 'p-b' }),
        /cross-scope reference on tasks\.project_id/
      )

      // Scope mutation fails with immutability error first.
      await assert.rejects(
        () =>
          ctx.conn
            .from('tasks')
            .where('id', 't-1')
            .update({ company_id: 'co-b', project_id: 'p-b' }),
        /tasks\.company_id is immutable/
      )

      // Works inside an existing transaction without nesting.
      await ctx.conn.transaction(async (trx) => {
        await new ScopeConstraints(trx).drop(options)
      })

      // After drop, update succeeds.
      await ctx.conn.from('tasks').where('id', 't-1').update({ company_id: 'co-b' })
      const updated = await ctx.conn.from('tasks').where('id', 't-1').first()
      assert.equal(updated.company_id, 'co-b')
    } finally {
      await ctx.close()
    }
  })
})
