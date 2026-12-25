/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

/**
 * Fail-closed scope isolation mixin, query builder helper, and schema constraint helpers for
 * AdonisJS 7 Lucid models.
 */
export { withScopeColumn } from './src/mixin.ts'
export { extendModelQueryBuilder } from './src/query_builder.ts'
export { forScopeQuery } from './src/query.ts'
export {
  dropScopeConstraintStatements,
  resolveScopeConstraintDialect,
  ScopeConstraints,
  scopeConstraintStatements,
} from './src/migrations.ts'
export * as errors from './src/errors.ts'
export type {
  ScopeColumnOptions,
  ScopeConstraintDialect,
  ScopeConstraintOptions,
  ScopeConstraintReference,
  ScopedModelConstructor,
  ScopedModelStatics,
  ScopeKey,
  ScopeKeyFor,
  ScopeKeyType,
  ScopeQueryOptions,
} from './src/types.ts'
