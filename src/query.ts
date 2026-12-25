/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import type { DatabaseQueryBuilderContract } from '@adonisjs/lucid/types/querybuilder'
import { E_SCOPED_MODEL_MISSING_READ_SCOPE } from './errors.ts'
import { getQueryScope, setQueryScope } from './state.ts'
import { qualifyColumnReference, type QueryWithTable } from './table_reference.ts'
import type { ScopeKey, ScopeKeyType, ScopeQueryOptions } from './types.ts'
import { requireScopeValue, requireSqlIdentifier, resolveKeyType } from './validation.ts'
import { applyScopedWhereStack, type GroupedQuery } from './where_stack.ts'

type ScopedDbQuery = DatabaseQueryBuilderContract<any> &
  GroupedQuery &
  QueryWithTable & {
    applyWhere(): void
    clone(): ScopedDbQuery
    union(queries: unknown, wrap?: boolean): ScopedDbQuery
    unionAll(queries: unknown, wrap?: boolean): ScopedDbQuery
  }

function attachRawScopeEnforcement(
  query: ScopedDbQuery,
  table: string,
  column: string,
  scopeValue: ScopeKey
): ScopedDbQuery {
  setQueryScope(query, { kind: 'scoped', column, value: scopeValue })

  const originalApplyWhere = query.applyWhere.bind(query)
  query.applyWhere = function applyScopedDbWhere(this: ScopedDbQuery) {
    applyScopedWhereStack(this, qualifyColumnReference(this, column, table), scopeValue)
    originalApplyWhere()
  }

  const originalClone = query.clone.bind(query)
  query.clone = function cloneScopedDbQuery() {
    const cloned = originalClone() as ScopedDbQuery
    return attachRawScopeEnforcement(cloned, table, column, scopeValue)
  }

  const wrapUnion =
    (method: 'union' | 'unionAll') =>
    (queries: unknown, wrap?: boolean): ScopedDbQuery => {
      const branches = Array.isArray(queries) ? queries : [queries]
      for (const branch of branches) {
        if (typeof branch !== 'object' || branch === null || getQueryScope(branch) === undefined) {
          throw new E_SCOPED_MODEL_MISSING_READ_SCOPE(table, column)
        }
      }
      const original = Object.getPrototypeOf(query)[method] as (
        q: unknown,
        w?: boolean
      ) => ScopedDbQuery
      return original.call(query, queries, wrap)
    }

  query.union = wrapUnion('union')
  query.unionAll = wrapUnion('unionAll')
  return query
}

/**
 * Starts a raw Lucid database query builder on `options.table` pinned to `options.scopeId`.
 * All caller predicates (including leading `.orWhere(...)` clauses) are grouped inside the scope
 * predicate when SQL is compiled, `.clearWhere()` cannot strip the scope filter, clones inherit
 * the scope, and table aliases are qualified dynamically.
 *
 * Use this for reporting queries or raw bulk writes that do not go through a Lucid model.
 *
 * @example
 * ```ts
 * import { forScopeQuery } from '@kevinjohn/adonisjs-lucid-scoped-models'
 *
 * await forScopeQuery(trx, {
 *   table: 'tasks',
 *   column: 'company_id',
 *   scopeId: companyId,
 * })
 *   .where('archived', true)
 *   .delete()
 * ```
 */
export function forScopeQuery<K extends ScopeKeyType = 'string', Result = any>(
  client: QueryClientContract,
  options: ScopeQueryOptions<K>
): DatabaseQueryBuilderContract<Result> {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    throw new InvalidArgumentsException('forScopeQuery options must be an object')
  }
  const table = requireSqlIdentifier('table', options.table)
  const column = requireSqlIdentifier('column', options.column)
  const keyType = resolveKeyType(options.keyType) as K
  const validScope = requireScopeValue(options.scopeId, column, keyType)
  const query = client.from(table) as ScopedDbQuery
  return attachRawScopeEnforcement(
    query,
    table,
    column,
    validScope
  ) as DatabaseQueryBuilderContract<Result>
}
