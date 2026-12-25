/**
 * Fail-closed tenant/scope isolation mixin, query builder helper, and schema triggers for
 * AdonisJS 7 Lucid models.
 */
export { withScopeColumn } from './src/mixin.ts'
export { forScopeQuery } from './src/query.ts'
export {
  dropScopeGuards,
  dropScopeGuardStatements,
  guardScope,
  guardScopeStatements,
  resolveScopeGuardDialect,
} from './src/migrations.ts'
export * as errors from './src/errors.ts'
export type {
  GuardScopeOptions,
  ScopeColumnOptions,
  ScopedModelConstructor,
  ScopedModelStatics,
  ScopeGuardDialect,
  ScopeKey,
  ScopeKeyType,
  ScopeQueryOptions,
  ScopeReference,
} from './src/types.ts'
