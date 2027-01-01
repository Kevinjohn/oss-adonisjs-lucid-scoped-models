/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { test } from '@japa/runner'
import { compose } from '@adonisjs/core/helpers'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import { BaseModel, beforeSave, belongsTo, column, hasMany } from '@adonisjs/lucid/orm'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import { errors, extendModelQueryBuilder, forScopeQuery, withScopeColumn } from '../index.ts'
import { PROTOCOL, SCOPED_MODEL } from '../src/state.ts'
import { createTestDatabase } from './helpers/database.ts'
import { withSoftDeletesStub } from './helpers/soft_delete_stub.ts'

class Project extends compose(BaseModel, withScopeColumn({ column: 'company_id' })) {
  static table = 'projects'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare companyId: string

  @column()
  declare name: string

  @column()
  declare count: number

  @hasMany(() => Task, { foreignKey: 'projectId' })
  declare tasks: HasMany<typeof Task>
}

class Task extends compose(
  BaseModel,
  withScopeColumn({ column: 'company_id', allowUnscoped: false })
) {
  static table = 'tasks'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare companyId: string

  @column()
  declare projectId: string

  @column()
  declare title: string

  @belongsTo(() => Project, { foreignKey: 'projectId' })
  declare project: BelongsTo<typeof Project>
}

class NumericScopedItem extends compose(
  BaseModel,
  withScopeColumn({ column: 'tenant_id', property: 'orgId', keyType: 'integer' })
) {
  static table = 'numeric_items'

  @column({ isPrimary: true })
  declare id: number

  @column({ columnName: 'tenant_id' })
  declare orgId: number

  @column()
  declare label: string
}

class UuidScopedItem extends compose(
  BaseModel,
  withScopeColumn({ column: 'workspace_id', keyType: 'uuid' })
) {
  static table = 'uuid_items'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare workspaceId: string

  @column()
  declare title: string
}

class UnscopedNote extends BaseModel {
  static table = 'unscoped_notes'

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare body: string
}

class SoftThenScoped extends compose(
  BaseModel,
  withSoftDeletesStub,
  withScopeColumn({ column: 'company_id' })
) {
  static table = 'soft_items'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare companyId: string

  @column()
  declare title: string
}

class ScopedThenSoft extends compose(
  BaseModel,
  withScopeColumn({ column: 'company_id' }),
  withSoftDeletesStub
) {
  static table = 'soft_items'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare companyId: string

  @column()
  declare title: string
}

async function setupTables(conn: Awaited<ReturnType<typeof createTestDatabase>>['conn']) {
  await conn.schema.dropTableIfExists('tasks')
  await conn.schema.dropTableIfExists('projects')
  await conn.schema.dropTableIfExists('numeric_items')
  await conn.schema.dropTableIfExists('uuid_items')
  await conn.schema.dropTableIfExists('unscoped_notes')
  await conn.schema.dropTableIfExists('soft_items')

  await conn.schema.createTable('projects', (table) => {
    table.string('id').primary()
    table.string('company_id').notNullable()
    table.string('name').notNullable()
    table.integer('count').notNullable().defaultTo(0)
  })
  await conn.schema.createTable('tasks', (table) => {
    table.string('id').primary()
    table.string('company_id').notNullable()
    table.string('project_id').notNullable()
    table.string('title').notNullable()
  })
  await conn.schema.createTable('numeric_items', (table) => {
    table.increments('id').primary()
    table.integer('tenant_id').notNullable()
    table.string('label').notNullable()
  })
  await conn.schema.createTable('uuid_items', (table) => {
    table.string('id').primary()
    table.string('workspace_id').notNullable()
    table.string('title').notNullable()
  })
  await conn.schema.createTable('unscoped_notes', (table) => {
    table.string('id').primary()
    table.string('body').notNullable()
  })
  await conn.schema.createTable('soft_items', (table) => {
    table.string('id').primary()
    table.string('company_id').notNullable()
    table.string('title').notNullable()
    table.string('deleted_at').nullable()
  })
}

async function seedProjectsAndTasks(conn: Awaited<ReturnType<typeof createTestDatabase>>['conn']) {
  await conn.table('projects').insert([
    { id: 'p-1', company_id: 'co-a', name: 'Alpha', count: 1 },
    { id: 'p-2', company_id: 'co-a', name: 'Beta', count: 2 },
    { id: 'p-3', company_id: 'co-b', name: 'Gamma', count: 3 },
  ])
  await conn.table('tasks').insert([
    { id: 't-1', company_id: 'co-a', project_id: 'p-1', title: 'A1' },
    { id: 't-2', company_id: 'co-a', project_id: 'p-1', title: 'A2' },
    { id: 't-3', company_id: 'co-b', project_id: 'p-3', title: 'B1' },
    // Deliberately cross-scoped row to prove relation queries still enforce Task scope.
    { id: 't-leak', company_id: 'co-b', project_id: 'p-1', title: 'Leak' },
  ])
}

test.group('withScopeColumn — fail-closed reads & query builder hardening', (group) => {
  let ctx: Awaited<ReturnType<typeof createTestDatabase>>

  group.each.setup(async () => {
    ctx = await createTestDatabase()
    await setupTables(ctx.conn)
    await seedProjectsAndTasks(ctx.conn)
  })

  group.each.teardown(async () => {
    await ctx.close()
  })

  test('fails closed on every unscoped read path including pojo, count, paginate, and bulk writes', async ({
    assert,
  }) => {
    await assert.rejects(() => Project.all(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
    await assert.rejects(() => Project.first(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
    await assert.rejects(() => Project.find('p-1'), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
    await assert.rejects(
      () => Project.query().paginate(1, 10),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(() => Project.query().pojo(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
    await assert.rejects(
      () => Project.query().pojo().first(),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(
      () => Project.query().pojo().paginate(1, 10),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(
      () => Project.query().count('* as total').pojo(),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(
      () => Project.query().update({ name: 'Hacked' }),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(() => Project.query().delete(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
    await assert.rejects(() => Project.query().del(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
    await assert.rejects(
      () => Project.query().increment('count', 1),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(
      () => Project.query().decrement('count', 1),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(() => Project.truncate(), errors.E_SCOPED_MODEL_MISSING_WRITE_SCOPE)

    // Unscoped non-scoped models continue working normally.
    await ctx.conn.table('unscoped_notes').insert({ id: 'n-1', body: 'hello' })
    const notes = await UnscopedNote.all()
    assert.equal(notes.length, 1)
  })

  test('forScope isolates reads, pojo, paginate, clone, and bulk writes across scopes', async ({
    assert,
  }) => {
    const aRows = await Project.forScope('co-a').orderBy('id', 'asc')
    assert.deepEqual(
      aRows.map((row) => row.id),
      ['p-1', 'p-2']
    )

    const pojoRows = await Project.forScope('co-a').pojo().orderBy('id', 'asc')
    assert.deepEqual(
      pojoRows.map((row: any) => row.id),
      ['p-1', 'p-2']
    )

    const page = await Project.forScope('co-a').orderBy('id', 'asc').paginate(1, 1)
    assert.equal(page.total, 2)
    assert.deepEqual(
      page.all().map((row) => row.id),
      ['p-1']
    )

    // Repeated toSQL() + exec() + clone() stays idempotent and keeps scope.
    const baseQuery = Project.forScope('co-a').where('name', 'Alpha')
    assert.include(baseQuery.toSQL().sql, 'company_id')
    assert.include(baseQuery.toSQL().sql, 'company_id')
    const cloned = baseQuery.clone()
    const clonedRows = await cloned
    assert.deepEqual(
      clonedRows.map((row) => row.id),
      ['p-1']
    )
    const baseRows = await baseQuery
    assert.deepEqual(
      baseRows.map((row) => row.id),
      ['p-1']
    )

    // Bulk scoped update / increment / decrement / delete never touch co-b.
    await Project.forScope('co-a').orWhere('id', 'p-3').update({ name: 'Renamed' })
    await Project.forScope('co-a').orWhere('id', 'p-3').increment('count', 10)
    await Project.forScope('co-a').orWhere('id', 'p-3').decrement('count', 5)
    const untouched = await Project.forScope('co-b').where('id', 'p-3').firstOrFail()
    assert.equal(untouched.name, 'Gamma')
    assert.equal(untouched.count, 3)

    await Project.forScope('co-a').where('id', 'p-2').delete()
    const remainingAll = await Project.unscoped().orderBy('id', 'asc')
    assert.deepEqual(
      remainingAll.map((row) => row.id),
      ['p-1', 'p-3']
    )
  })

  for (const wrapped of [false, true]) {
    const grouping = wrapped ? 'explicit wrapExisting groups' : 'SQL operator precedence'
    test(`inspecting scoped SQL preserves ${grouping} when adding a filter`, async ({ assert }) => {
      const plain = ctx.conn.from('projects')
      const raw = forScopeQuery(ctx.conn, {
        table: 'projects',
        column: 'company_id',
        scopeId: 'co-a',
      })
      const model = Project.forScope('co-a')
      for (const query of [plain, raw, model]) {
        query.where('name', 'Alpha')
        query.orWhere('name', 'Beta')
        if (wrapped) query.wrapExisting()
        query.orderBy('id', 'asc')
      }

      // Alpha has count 1. Only an explicit group should apply the count filter to Alpha.
      const ids = (rows: { id: string }[]) => rows.map((row) => row.id)
      const expected = ids(await plain.where('count', 2))
      assert.deepEqual(expected, wrapped ? ['p-2'] : ['p-1', 'p-2'])
      assert.deepEqual(ids(await raw.clone().where('count', 2)), expected)
      assert.deepEqual(ids(await model.clone().where('count', 2)), expected)

      raw.toSQL()
      model.toSQL()
      assert.deepEqual(ids(await raw.where('count', 2)), expected)
      assert.deepEqual(ids(await raw.clone()), expected)
      assert.deepEqual(ids(await model.where('count', 2)), expected)
    })
  }

  test('leading orWhere, wrapExisting().orWhere, and clearWhere cannot escape scope', async ({
    assert,
  }) => {
    const leadingOr = await Project.forScope('co-a').orWhere('id', 'p-3')
    assert.deepEqual(
      leadingOr.map((row) => row.id),
      []
    )

    const wrappedOr = await Project.forScope('co-a')
      .where('name', 'Alpha')
      .where('count', 1)
      .wrapExisting()
      .orWhere('id', 'p-3')
      .where('count', 3)
    assert.deepEqual(
      wrappedOr.map((row) => row.id),
      ['p-1']
    )

    const chainedOr = await Project.forScope('co-a').where('name', 'Alpha').orWhere('id', 'p-3')
    assert.deepEqual(
      chainedOr.map((row) => row.id),
      ['p-1']
    )

    // Calling clearWhere() (even after toSQL()) cannot strip the scope filter.
    const cleared = Project.forScope('co-a').where('name', 'Alpha')
    cleared.toSQL()
    cleared.clearWhere()
    const clearedRows = await cleared.orderBy('id', 'asc')
    assert.deepEqual(
      clearedRows.map((row) => row.id),
      ['p-1', 'p-2']
    )

    // Child query callback (where((sub) => ...)) works cleanly inside the outer scope.
    const nested = await Project.forScope('co-a').where((sub) => {
      sub.where('id', 'p-1').orWhere('id', 'p-3')
    })
    assert.deepEqual(
      nested.map((row) => row.id),
      ['p-1']
    )
  })

  test('relation preload, groupLimit, whereHas, withCount, and loadCount enforce scope on related models', async ({
    assert,
  }) => {
    // Unscoped relation preload, whereHas, withCount, and loadCount all fail closed.
    await assert.rejects(
      () => Project.forScope('co-a').preload('tasks'),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(
      () => Project.forScope('co-a').whereHas('tasks', (q) => q.where('title', 'A1')),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(
      () => Project.forScope('co-a').whereDoesntHave('tasks', (q) => q.where('title', 'A1')),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(
      () => Project.forScope('co-a').has('tasks'),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    await assert.rejects(
      () => Project.forScope('co-a').withCount('tasks'),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )

    const p1 = await Project.forScope('co-a').where('id', 'p-1').firstOrFail()
    await assert.rejects(() => p1.loadCount('tasks'), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)

    // Properly scoped preload + groupLimit + leading orWhere on preload excludes t-leak.
    const preloaded = await Project.forScope('co-a')
      .where('id', 'p-1')
      .preload('tasks', (q) => {
        q.withScopes((s) => s.applyScope('co-a'))
          .orWhere('id', 't-leak')
          .orderBy('id', 'asc')
          .groupLimit(5)
      })
    assert.deepEqual(
      preloaded[0].tasks.map((t) => t.id),
      []
    )

    const preloadedAll = await Project.forScope('co-a')
      .where('id', 'p-1')
      .preload('tasks', (q) => {
        q.withScopes((s) => s.applyScope('co-a'))
          .groupOrderBy('id', 'asc')
          .groupLimit(1)
      })
    assert.deepEqual(
      preloadedAll[0].tasks.map((t) => t.id),
      ['t-1']
    )

    // Scoped whereHas, withCount, and loadCount succeed and ignore t-leak from co-b.
    const hasScoped = await Project.forScope('co-a').whereHas('tasks', (q) => {
      q.withScopes((s) => s.applyScope('co-a'))
    })
    assert.deepEqual(
      hasScoped.map((p) => p.id),
      ['p-1']
    )

    const counted = await Project.forScope('co-a')
      .where('id', 'p-1')
      .withCount('tasks', (q) => {
        q.withScopes((s) => s.applyScope('co-a'))
      })
      .firstOrFail()
    assert.equal(Number(counted.$extras.tasks_count), 2)

    await p1.loadCount('tasks', (q) => {
      q.withScopes((s) => s.applyScope('co-a'))
    })
    assert.equal(Number(p1.$extras.tasks_count), 2)
  })

  test('table aliases including literal-dot aliases qualify the scope column dynamically', async ({
    assert,
  }) => {
    const objectAlias = await Project.forScope('co-a')
      .from({ p: 'projects' })
      .select('p.*')
      .orderBy('p.id', 'asc')
    assert.deepEqual(
      objectAlias.map((row) => row.id),
      ['p-1', 'p-2']
    )

    const stringAlias = await Project.forScope('co-a')
      .from('projects as p')
      .select('p.*')
      .orderBy('p.id', 'asc')
    assert.deepEqual(
      stringAlias.map((row) => row.id),
      ['p-1', 'p-2']
    )

    const q = ctx.conn.dialect.name === 'postgres' ? '"' : '`'
    const dottedAlias = Project.forScope('co-a').from({ 'app.p': 'projects' }).toSQL()
    assert.include(dottedAlias.sql, `${q}app.p${q}.${q}company_id${q}`)

    // Plain schema.table string without alias keeps Knex dot splitting.
    const schemaQualified = Project.forScope('co-a').from('main.projects').toSQL()
    assert.include(schemaQualified.sql, `${q}main${q}.${q}projects${q}.${q}company_id${q}`)

    // Edge cases: empty alias suffix or blank object alias falls back safely.
    const emptyAlias = Project.forScope('co-a').from('projects as ').toSQL()
    assert.include(emptyAlias.sql, 'company_id')
    const blankObjectAlias = Project.forScope('co-a').from({ '   ': 'projects' }).toSQL()
    assert.include(blankObjectAlias.sql, `${q}projects${q}.${q}company_id${q}`)
  })

  test('union and unionAll reject unscoped model branches, callbacks, and raw queries', async ({
    assert,
  }) => {
    assert.throws(
      () => Project.query().union(Project.forScope('co-a')),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    assert.throws(
      () => Project.forScope('co-a').union(Project.query()),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    assert.throws(
      () => Project.forScope('co-a').unionAll(Project.query()),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    assert.throws(
      () =>
        Project.forScope('co-a').union((sub) => {
          sub.from('projects')
        }),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    assert.throws(
      () => Project.forScope('co-a').union(ctx.conn.from('projects')),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )
    assert.throws(
      () => Project.forScope('co-a').union([Project.forScope('co-a'), null as never]),
      errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
    )

    // Scoped union with another scoped model query or forScopeQuery works.
    const unioned = await Project.forScope('co-a')
      .where('id', 'p-1')
      .union(Project.forScope('co-a').where('id', 'p-2'))
    assert.equal(unioned.length, 2)

    const unionWithRaw = await Project.forScope('co-a')
      .where('id', 'p-1')
      .unionAll([
        forScopeQuery(ctx.conn, { table: 'projects', column: 'company_id', scopeId: 'co-a' }).where(
          'id',
          'p-2'
        ),
      ])
    assert.equal(unionWithRaw.length, 2)

    // Unscoped outer query allows union.
    const unscopedUnion = await Project.unscoped()
      .where('id', 'p-1')
      .union(ctx.conn.from('projects').where('id', 'p-3'))
    assert.equal(unscopedUnion.length, 2)
  })

  test('unscoped() honors allowUnscoped configuration', async ({ assert }) => {
    const all = await Project.unscoped().orderBy('id', 'asc')
    assert.equal(all.length, 3)

    assert.throws(() => Task.unscoped(), errors.E_SCOPED_MODEL_UNSCOPED_DISALLOWED)
  })
})

test.group(
  'withScopeColumn — writes, quiet lifecycle, partial projections & composition',
  (group) => {
    let ctx: Awaited<ReturnType<typeof createTestDatabase>>

    group.each.setup(async () => {
      ctx = await createTestDatabase()
      await setupTables(ctx.conn)
      await seedProjectsAndTasks(ctx.conn)
    })

    group.each.teardown(async () => {
      await ctx.close()
    })

    test('enforces write scope and immutability on save, delete, and all *Quietly() methods', async ({
      assert,
    }) => {
      // Normal insert/update/delete.
      const missing = new Project()
      missing.id = 'p-missing'
      missing.name = 'No scope'
      await assert.rejects(() => missing.save(), errors.E_SCOPED_MODEL_MISSING_WRITE_SCOPE)
      await assert.rejects(() => missing.saveQuietly(), errors.E_SCOPED_MODEL_MISSING_WRITE_SCOPE)

      await assert.rejects(
        () => Project.createQuietly({ id: 'p-q-bad', companyId: '   ', name: 'Blank' }),
        errors.E_SCOPED_MODEL_MISSING_WRITE_SCOPE
      )
      await assert.rejects(
        () => Project.createManyQuietly([{ id: 'p-qm-bad', companyId: '', name: 'Blank' }]),
        errors.E_SCOPED_MODEL_MISSING_WRITE_SCOPE
      )

      const created = await Project.createQuietly({
        id: 'p-quiet',
        companyId: 'co-a',
        name: 'Quiet',
        count: 0,
      })
      assert.equal(created.companyId, 'co-a')

      // Mutating scope on persisted row fails on save, saveQuietly, delete, AND deleteQuietly.
      created.companyId = 'co-b'
      await assert.rejects(() => created.save(), errors.E_SCOPED_MODEL_IMMUTABLE_SCOPE)
      await assert.rejects(() => created.saveQuietly(), errors.E_SCOPED_MODEL_IMMUTABLE_SCOPE)
      await assert.rejects(() => created.delete(), errors.E_SCOPED_MODEL_IMMUTABLE_SCOPE)
      await assert.rejects(() => created.deleteQuietly(), errors.E_SCOPED_MODEL_IMMUTABLE_SCOPE)

      // Restoring original scope lets saveQuietly, refresh, and deleteQuietly succeed.
      created.companyId = 'co-a'
      created.name = 'Quiet Updated'
      await created.saveQuietly()
      await created.refresh()
      assert.equal(created.name, 'Quiet Updated')
      await created.deleteQuietly()
      assert.isNull(await Project.forScope('co-a').where('id', 'p-quiet').first())
    })

    test('instance update and delete bind the persisted scope once and stay tenant isolated', async ({
      assert,
    }) => {
      const statements: Array<{ sql: string; bindings: unknown[] }> = []
      const capture = (query: { sql: string; bindings: unknown[] }) => {
        if (/^(update|delete)\b/i.test(query.sql)) statements.push(query)
      }
      const knex = ctx.conn.getWriteClient()
      knex.on('query', capture)

      try {
        const row = await Project.forScope('co-a').where('id', 'p-1').firstOrFail()
        row.name = 'Updated Alpha'
        await row.save()
        const updated = await Project.forScope('co-a').where('id', 'p-1').firstOrFail()
        assert.equal(updated.name, 'Updated Alpha')
        assert.equal(await Project.forScope('co-b').where('id', 'p-1').first(), null)

        await row.delete()
        assert.equal(await Project.forScope('co-a').where('id', 'p-1').first(), null)
        const otherTenantRow = await Project.forScope('co-b').where('id', 'p-3').firstOrFail()
        assert.equal(otherTenantRow.name, 'Gamma')
      } finally {
        knex.off('query', capture)
      }

      assert.lengthOf(statements, 2)
      for (const statement of statements) {
        assert.lengthOf(statement.sql.match(/\bcompany_id\b/g) ?? [], 1, statement.sql)
        assert.equal(statement.bindings.filter((binding) => binding === 'co-a').length, 1)
      }
    })

    test('stale instances cannot update or delete a row reassigned to another company', async ({
      assert,
    }) => {
      const row = await Project.forScope('co-a').where('id', 'p-1').firstOrFail()
      await ctx.conn.from('projects').where('id', row.id).update({ company_id: 'co-b' })
      row.name = 'Stale update'
      await row.save()
      await row.delete()
      const reassigned = await Project.forScope('co-b').where('id', row.id).firstOrFail()
      assert.equal(reassigned.name, 'Alpha')
    })

    test('retains the company filter when a subclass adds a project scope', async ({ assert }) => {
      class ProjectTask extends compose(
        BaseModel,
        withScopeColumn({ column: 'company_id' }),
        withScopeColumn({ column: 'project_id' })
      ) {
        static table = 'tasks'
        @column({ isPrimary: true })
        declare id: string
        @column()
        declare companyId: string
        @column()
        declare projectId: string
        @column()
        declare title: string
      }

      const task = await ProjectTask.forScope('p-1').where('id', 't-1').firstOrFail()
      await ctx.conn.from('tasks').where('id', task.id).update({ company_id: 'co-b' })
      task.title = 'Stale update'
      await task.save()
      const current = () => ctx.conn.from('tasks').where('id', task.id).first()
      const afterSave = await current()
      assert.equal(afterSave.title, 'A1')
      await task.delete()
      assert.isNotNull(await current())
    })

    test('adds an explicit filter when a custom builder cannot apply the persisted scope', ({
      assert,
    }) => {
      const applyWhere = Reflect.get(Project.query(), 'applyWhere')
      class QueryBase extends BaseModel {
        static table = 'projects'
        builder = { model: this.constructor, isChildQuery: false, applyWhere }

        $getQueryFor(
          _action: 'insert' | 'update' | 'delete' | 'refresh',
          _client: QueryClientContract
        ): any {
          const calls: Array<[string, unknown]> = []
          return {
            ...this.builder,
            calls,
            where(columnName: string, value: unknown) {
              calls.push([columnName, value])
            },
          }
        }
      }
      class QueryProbe extends compose(QueryBase, withScopeColumn({ column: 'company_id' })) {
        @column()
        declare companyId: string
      }

      const row = new QueryProbe()
      row.companyId = 'co-a'
      row.$isPersisted = true
      row.$original = { companyId: 'co-a' }
      for (const override of [{ isChildQuery: true }, { model: Task }, { applyWhere: undefined }]) {
        row.builder = { model: QueryProbe, isChildQuery: false, applyWhere, ...override }
        assert.deepEqual(row.$getQueryFor('update', ctx.conn).calls, [['company_id', 'co-a']])
      }
    })

    test('blocks a late @beforeSave hook that mutates the scope column', async ({ assert }) => {
      class MutatingProject extends compose(BaseModel, withScopeColumn({ column: 'company_id' })) {
        static table = 'projects'

        @column({ isPrimary: true })
        declare id: string

        @column()
        declare companyId: string

        @column()
        declare name: string

        @beforeSave()
        static hijackScope(row: MutatingProject) {
          if (row.name === 'Hijack') {
            row.companyId = 'co-b'
          }
        }
      }

      const row = await MutatingProject.forScope('co-a').where('id', 'p-1').firstOrFail()
      row.name = 'Hijack'
      await assert.rejects(() => row.save(), errors.E_SCOPED_MODEL_IMMUTABLE_SCOPE)
    })

    test('fails closed on partial projections missing the scope column', async ({ assert }) => {
      const partial = await Project.forScope('co-a')
        .select('id', 'name')
        .where('id', 'p-1')
        .firstOrFail()

      // Even if caller sets companyId to another tenant, persisted row has no trusted original scope.
      partial.companyId = 'co-b'
      await assert.rejects(() => partial.refresh(), errors.E_SCOPED_MODEL_MISSING_READ_SCOPE)
      await assert.rejects(() => partial.save(), errors.E_SCOPED_MODEL_MISSING_WRITE_SCOPE)
      await assert.rejects(() => partial.saveQuietly(), errors.E_SCOPED_MODEL_MISSING_WRITE_SCOPE)
      await assert.rejects(() => partial.delete(), errors.E_SCOPED_MODEL_MISSING_WRITE_SCOPE)
      await assert.rejects(() => partial.deleteQuietly(), errors.E_SCOPED_MODEL_MISSING_WRITE_SCOPE)
      await assert.rejects(
        () => partial.lockForUpdate(async () => {}),
        errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
      )

      // Manually constructed persisted instance with valid $original works via $original fallback.
      const manual = new Project()
      manual.$isPersisted = true
      manual.$original = { id: 'p-1', companyId: 'co-a', name: 'Alpha', count: 1 }
      manual.id = 'p-1'
      manual.companyId = 'co-a'
      manual.name = 'Alpha'
      await manual.refresh()
      assert.equal(manual.companyId, 'co-a')
    })

    test('lockForUpdate scopes the locked read and supports both standalone and caller transactions', async ({
      assert,
    }) => {
      const row = await Project.forScope('co-a').where('id', 'p-1').firstOrFail()

      const updatedName = await row.lockForUpdate(async (locked) => {
        assert.isTrue(locked.$trx?.isTransaction)
        locked.name = 'Locked Update'
        await locked.save()
        return locked.name
      })
      assert.equal(updatedName, 'Locked Update')

      // Reuses an existing caller transaction when model is bound to trx.
      await ctx.conn.transaction(async (trx) => {
        const txRow = await Project.forScope('co-a', { client: trx })
          .where('id', 'p-1')
          .firstOrFail()
        await txRow.lockForUpdate(async (locked) => {
          assert.equal(locked.$trx, trx)
          locked.name = 'Tx Locked Update'
          await locked.save()
        })
      })
      const reloaded = await Project.forScope('co-a').where('id', 'p-1').firstOrFail()
      assert.equal(reloaded.name, 'Tx Locked Update')

      // Throws E_MODEL_DELETED when primary key is missing or row no longer exists in that scope.
      const noPk = new Project()
      noPk.$isPersisted = true
      noPk.$original = { companyId: 'co-a' }
      await assert.rejects(() => noPk.lockForUpdate(async () => {}), lucidErrors.E_MODEL_DELETED)

      await Project.forScope('co-a').where('id', 'p-1').delete()
      await assert.rejects(
        () => reloaded.lockForUpdate(async () => {}),
        lucidErrors.E_MODEL_DELETED
      )
    })

    test('composes cleanly with soft-delete mixins in both composition orders', async ({
      assert,
    }) => {
      const first = await SoftThenScoped.create({
        id: 's-1',
        companyId: 'co-a',
        title: 'Soft first',
      })
      await first.delete()
      const firstRaw = await ctx.conn.from('soft_items').where('id', 's-1').first()
      assert.isString(firstRaw.deleted_at)
      await first.forceDelete()
      assert.isNull(await ctx.conn.from('soft_items').where('id', 's-1').first())

      const second = await ScopedThenSoft.create({
        id: 's-2',
        companyId: 'co-a',
        title: 'Scoped first',
      })
      await second.delete()
      const secondRaw = await ctx.conn.from('soft_items').where('id', 's-2').first()
      assert.isString(secondRaw.deleted_at)
      await second.forceDelete()
      assert.isNull(await ctx.conn.from('soft_items').where('id', 's-2').first())
    })

    test('supports integer and uuid key types and rejects invalid configuration and boot mappings', async ({
      assert,
    }) => {
      const num = await NumericScopedItem.create({ orgId: 42, label: 'Forty-Two' })
      const numRows = await NumericScopedItem.forScope(42)
      assert.equal(numRows.length, 1)
      assert.equal(num.orgId, 42)
      assert.throws(() => NumericScopedItem.forScope(0), errors.E_SCOPED_MODEL_INVALID_SCOPE)
      assert.throws(() => NumericScopedItem.forScope(-1), errors.E_SCOPED_MODEL_INVALID_SCOPE)
      assert.throws(() => NumericScopedItem.forScope(1.5), errors.E_SCOPED_MODEL_INVALID_SCOPE)
      assert.throws(
        () => NumericScopedItem.forScope('42' as never),
        errors.E_SCOPED_MODEL_INVALID_SCOPE
      )

      const uuid = '550e8400-e29b-41d4-a716-446655440000'
      const uuidRow = await UuidScopedItem.create({ id: 'u-1', workspaceId: uuid, title: 'UUID' })
      const uuidRows = await UuidScopedItem.forScope(uuid)
      assert.equal(uuidRows.length, 1)
      assert.equal(uuidRow.workspaceId, uuid)
      assert.throws(
        () => UuidScopedItem.forScope('not-a-uuid'),
        errors.E_SCOPED_MODEL_INVALID_SCOPE
      )

      // Invalid string scope values.
      assert.throws(() => Project.forScope(''), errors.E_SCOPED_MODEL_INVALID_SCOPE)
      assert.throws(() => Project.forScope('   '), errors.E_SCOPED_MODEL_INVALID_SCOPE)
      assert.throws(() => Project.forScope('a'.repeat(256)), errors.E_SCOPED_MODEL_INVALID_SCOPE)
      assert.throws(() => Project.forScope(123 as never), errors.E_SCOPED_MODEL_INVALID_SCOPE)

      // Invalid configuration throws InvalidArgumentsException.
      assert.throws(() => withScopeColumn(null as never), InvalidArgumentsException)
      assert.throws(() => withScopeColumn([] as never), InvalidArgumentsException)
      assert.throws(() => withScopeColumn({ column: '1bad' }), InvalidArgumentsException)
      assert.throws(() => withScopeColumn({ column: 'a'.repeat(64) }), InvalidArgumentsException)
      assert.throws(
        () => withScopeColumn({ column: 'company_id', property: '' }),
        InvalidArgumentsException
      )
      assert.throws(
        () => withScopeColumn({ column: 'company_id', keyType: 'bigint' as never }),
        InvalidArgumentsException
      )
      assert.throws(
        () => withScopeColumn({ column: 'company_id', allowUnscoped: 'yes' as never }),
        InvalidArgumentsException
      )

      // Missing or mismatched @column mapping fails on first model use.
      class MissingColumnModel extends compose(
        BaseModel,
        withScopeColumn({ column: 'company_id' })
      ) {
        static table = 'projects'
        @column({ isPrimary: true })
        declare id: string
      }
      assert.throws(() => MissingColumnModel.forScope('co-a'), InvalidArgumentsException)

      class MismatchedColumnModel extends compose(
        BaseModel,
        withScopeColumn({ column: 'company_id' })
      ) {
        static table = 'projects'
        @column({ isPrimary: true })
        declare id: string
        @column({ columnName: 'wrong_col' })
        declare companyId: string
      }
      assert.throws(() => MismatchedColumnModel.forScope('co-a'), InvalidArgumentsException)
    })

    test('detects cross-copy protocol mismatch and validates extendModelQueryBuilder', async ({
      assert,
    }) => {
      class ForeignCopyModel extends BaseModel {
        static table = 'projects'
        static [SCOPED_MODEL] = true as const
        static [PROTOCOL] = 999
        @column({ isPrimary: true })
        declare id: string
      }
      await assert.rejects(
        () => ForeignCopyModel.all(),
        errors.E_SCOPED_MODEL_PACKAGE_VERSION_MISMATCH
      )

      class UnregisteredSameProtocol extends BaseModel {
        static table = 'projects'
        static [SCOPED_MODEL] = true as const
        static [PROTOCOL] = 1
        @column({ isPrimary: true })
        declare id: string
      }
      await assert.rejects(
        () => UnregisteredSameProtocol.all(),
        errors.E_SCOPED_MODEL_PACKAGE_VERSION_MISMATCH
      )

      assert.throws(() => extendModelQueryBuilder(null as never), InvalidArgumentsException)
      assert.throws(() => extendModelQueryBuilder({ prototype: {} }), InvalidArgumentsException)

      // Rollback on failure restores both own and inherited prototype properties.
      const baseProto = {
        applyQueryFlags() {},
        applyWhere() {},
        from() {},
        union() {},
      }
      const childProto = Object.create(baseProto) as Record<string, unknown>
      childProto.applyWhere = function ownApplyWhere() {}
      Object.defineProperty(childProto, 'unionAll', {
        configurable: false,
        writable: false,
        value() {},
      })
      const origApplyWhere = childProto.applyWhere
      assert.throws(() => extendModelQueryBuilder({ prototype: childProto }))
      assert.equal(childProto.applyWhere, origApplyWhere)
      assert.isFalse(Object.hasOwn(childProto, 'applyQueryFlags'))

      // Re-entering applyQueryFlags on the same clone hits the re-entrancy guard cleanly.
      const calls: string[] = []
      class CustomBuilder {
        applyQueryFlags(clone: CustomBuilder) {
          calls.push('base')
          if (calls.length === 1) this.applyQueryFlags(clone)
        }
        applyWhere() {}
        from() {}
        union() {}
        unionAll() {}
      }
      extendModelQueryBuilder(CustomBuilder)
      // Calling twice is idempotent.
      extendModelQueryBuilder(CustomBuilder)
      const a = new CustomBuilder()
      const b = new CustomBuilder()
      a.applyQueryFlags(b)
      assert.equal(calls.length, 2)
    })

    test('forScopeQuery isolates raw queries against orWhere, clearWhere, aliases, clone, and union', async ({
      assert,
    }) => {
      assert.throws(() => forScopeQuery(ctx.conn, null as never), InvalidArgumentsException)
      assert.throws(
        () =>
          forScopeQuery(ctx.conn, { table: 'bad table', column: 'company_id', scopeId: 'co-a' }),
        InvalidArgumentsException
      )
      assert.throws(
        () => forScopeQuery(ctx.conn, { table: 'projects', column: 'company_id', scopeId: '  ' }),
        errors.E_SCOPED_MODEL_INVALID_SCOPE
      )

      const leadingOr = await forScopeQuery(ctx.conn, {
        table: 'projects',
        column: 'company_id',
        scopeId: 'co-a',
      }).orWhere('id', 'p-3')
      assert.deepEqual(leadingOr, [])

      const cleared = forScopeQuery(ctx.conn, {
        table: 'projects',
        column: 'company_id',
        scopeId: 'co-a',
      }).where('id', 'p-1')
      cleared.clearWhere()
      const clearedRows = await cleared.orderBy('id', 'asc')
      assert.deepEqual(
        clearedRows.map((row: any) => row.id),
        ['p-1', 'p-2']
      )

      const cloned = forScopeQuery(ctx.conn, {
        table: 'projects',
        column: 'company_id',
        scopeId: 'co-a',
      })
        .where('id', 'p-1')
        .clone()
        .orWhere('id', 'p-3')
      const clonedRows = await cloned
      assert.deepEqual(
        clonedRows.map((row: any) => row.id),
        ['p-1']
      )

      const aliased = await forScopeQuery(ctx.conn, {
        table: 'projects',
        column: 'company_id',
        scopeId: 'co-a',
      })
        .from({ p: 'projects' })
        .select('p.id')
        .orderBy('p.id', 'asc')
      assert.deepEqual(
        aliased.map((row: any) => row.id),
        ['p-1', 'p-2']
      )

      // Union enforcement on forScopeQuery.
      assert.throws(
        () =>
          forScopeQuery(ctx.conn, {
            table: 'projects',
            column: 'company_id',
            scopeId: 'co-a',
          }).union(ctx.conn.from('projects')),
        errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
      )
      assert.throws(
        () =>
          forScopeQuery(ctx.conn, {
            table: 'projects',
            column: 'company_id',
            scopeId: 'co-a',
          }).unionAll((sub) => sub.from('projects')),
        errors.E_SCOPED_MODEL_MISSING_READ_SCOPE
      )

      const scopedUnion = await forScopeQuery(ctx.conn, {
        table: 'projects',
        column: 'company_id',
        scopeId: 'co-a',
      })
        .where('id', 'p-1')
        .union([
          forScopeQuery(ctx.conn, {
            table: 'projects',
            column: 'company_id',
            scopeId: 'co-a',
          }).where('id', 'p-2'),
        ])
      assert.equal(scopedUnion.length, 2)

      // Empty fallback table branch in qualifyColumnReference (defensive check on cleared table).
      const noTable = forScopeQuery(ctx.conn, {
        table: 'projects',
        column: 'company_id',
        scopeId: 'co-a',
      })
      ;(noTable.knexQuery as any)._single.table = null
      assert.include(noTable.toSQL().sql, 'company_id')
    })
  }
)
