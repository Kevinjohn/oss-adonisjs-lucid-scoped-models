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
import { BaseModel, column } from '@adonisjs/lucid/orm'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import { forScopeQuery, withScopeColumn } from '../../index.ts'
import type { ScopeKeyFor } from '../../src/types.ts'

class StringScoped extends compose(BaseModel, withScopeColumn({ column: 'company_id' })) {
  @column({ isPrimary: true })
  declare id: string
  @column()
  declare companyId: string
}

class IntegerScoped extends compose(
  BaseModel,
  withScopeColumn({ column: 'tenant_id', keyType: 'integer' })
) {
  @column({ isPrimary: true })
  declare id: number
  @column()
  declare tenantId: number
}

class UuidScoped extends compose(
  BaseModel,
  withScopeColumn({ column: 'workspace_id', keyType: 'uuid' })
) {
  @column({ isPrimary: true })
  declare id: string
  @column()
  declare workspaceId: string
}

test.group('Scoped model public types', () => {
  test('narrows ScopeKeyFor and static forScope / forScopeQuery parameters by keyType', ({
    expectTypeOf,
  }) => {
    expectTypeOf<ScopeKeyFor<'string'>>().toEqualTypeOf<string>()
    expectTypeOf<ScopeKeyFor<'integer'>>().toEqualTypeOf<number>()
    expectTypeOf<ScopeKeyFor<'uuid'>>().toEqualTypeOf<string>()

    expectTypeOf(StringScoped.forScope).parameter(0).toEqualTypeOf<string>()
    expectTypeOf(IntegerScoped.forScope).parameter(0).toEqualTypeOf<number>()
    expectTypeOf(UuidScoped.forScope).parameter(0).toEqualTypeOf<string>()

    const checkRaw = (client: QueryClientContract) => {
      forScopeQuery(client, { table: 'projects', column: 'company_id', scopeId: 'co-a' })
      forScopeQuery(client, {
        table: 'items',
        column: 'tenant_id',
        keyType: 'integer',
        scopeId: 42,
      })
      forScopeQuery(client, {
        table: 'docs',
        column: 'workspace_id',
        keyType: 'uuid',
        scopeId: '550e8400-e29b-41d4-a716-446655440000',
      })
    }
    expectTypeOf(checkRaw).toBeFunction()
  })
})
