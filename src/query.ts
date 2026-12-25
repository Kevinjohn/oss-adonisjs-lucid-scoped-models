import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import type { DatabaseQueryBuilderContract } from '@adonisjs/lucid/types/querybuilder'
import type { ScopeKey, ScopeQueryOptions } from './types.ts'
import { requireScopeValue, requireSqlIdentifier, resolveKeyType } from './validation.ts'

/**
 * Starts a raw Lucid database query builder on `table` pinned to `scopeId` and wrapped in its own
 * predicate group so later `.where(...).orWhere(...)` clauses cannot escape the scope.
 *
 * Use this for bulk `.update()` / `.delete()` operations or reporting queries that bypass Lucid
 * model hooks.
 *
 * @example
 * ```ts
 * import { forScopeQuery } from '@kevinjohn/adonisjs-lucid-scoped-models'
 *
 * await forScopeQuery(trx, 'tasks', 'company_id', companyId)
 *   .where('archived', true)
 *   .delete()
 * ```
 */
export function forScopeQuery<Result = any>(
  client: QueryClientContract,
  table: string,
  column: string,
  scopeId: ScopeKey,
  options?: ScopeQueryOptions
): DatabaseQueryBuilderContract<Result> {
  const validTable = requireSqlIdentifier('table', table)
  const validColumn = requireSqlIdentifier('column', column)
  const keyType = resolveKeyType(options?.keyType)
  const validScope = requireScopeValue(scopeId, validColumn, keyType)
  return client
    .from(validTable)
    .where(`${validTable}.${validColumn}`, validScope)
    .wrapExisting() as DatabaseQueryBuilderContract<Result>
}
