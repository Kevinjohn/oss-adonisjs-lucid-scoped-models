/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import type { NormalizeConstructor } from '@adonisjs/core/types/helpers'
import type { BaseModel } from '@adonisjs/lucid/orm'
import type {
  LucidModel,
  ModelAdapterOptions,
  ModelQueryBuilderContract,
  QueryScope,
} from '@adonisjs/lucid/types/model'

/** A validated scope (tenant, workspace, or company) key value. */
export type ScopeKey = string | number

/** Supported scope column key types. */
export type ScopeKeyType = 'string' | 'integer' | 'uuid'

/** Narrowed TypeScript value type for a given {@link ScopeKeyType}. */
export type ScopeKeyFor<K extends ScopeKeyType = 'string'> = K extends 'integer' ? number : string

/** Options for `withScopeColumn`. */
export interface ScopeColumnOptions<K extends ScopeKeyType = 'string'> {
  /** Database column name holding the scope key, for example `'company_id'` or `'tenant_id'`. */
  column: string
  /**
   * Model property name mapped to `column`. Defaults to camelCase of `column`
   * (for example `'company_id'` becomes `'companyId'`).
   */
  property?: string
  /**
   * Expected type of the scope key. Defaults to `'string'`.
   * - `'string'`: non-blank string up to 255 UTF-16 code units.
   * - `'integer'`: positive safe integer.
   * - `'uuid'`: canonical 36-character hexadecimal UUID string.
   */
  keyType?: K
  /**
   * Whether `Model.unscoped()` is permitted on this model as an explicit escape hatch.
   * Defaults to `true`. Set to `false` to refuse unscoped reads entirely.
   */
  allowUnscoped?: boolean
}

/** Options for `forScopeQuery`. */
export interface ScopeQueryOptions<K extends ScopeKeyType = 'string'> {
  /** Database table name to query, for example `'tasks'`. */
  table: string
  /** Scope column name on `table`, for example `'company_id'`. */
  column: string
  /** Scope key value to pin on the query. */
  scopeId: ScopeKeyFor<K>
  /** Expected type of `scopeId`. Defaults to `'string'`. */
  keyType?: K
}

/** Static members added to a Lucid model composed with `withScopeColumn`. */
export interface ScopedModelStatics<K extends ScopeKeyType = 'string'> {
  /**
   * Named Lucid scope that restricts an existing query builder (such as a relation `.preload()`
   * or `.whereHas()` callback) to `scopeId` and satisfies the fail-closed read requirement.
   *
   * @example
   * ```ts
   * const projects = await Project.forScope(companyId).preload('tasks', (query) => {
   *   query.withScopes((scopes) => scopes.applyScope(companyId))
   * })
   * ```
   */
  applyScope: QueryScope<
    LucidModel,
    (query: ModelQueryBuilderContract<LucidModel>, scopeId: ScopeKeyFor<K>) => void
  >

  /**
   * Starts a model query restricted to `scopeId`. All caller predicates (including leading
   * `.orWhere(...)` clauses) are grouped inside the scope predicate when SQL is built, and
   * `.clearWhere()` cannot strip the scope filter.
   *
   * @example
   * ```ts
   * const projects = await Project.forScope(companyId).where('archived', false)
   * ```
   */
  forScope<M extends LucidModel>(
    this: M,
    scopeId: ScopeKeyFor<K>,
    options?: ModelAdapterOptions
  ): ModelQueryBuilderContract<M, InstanceType<M>>

  /**
   * Starts an explicitly unscoped model query for maintenance or cross-scope operator paths.
   * Throws `E_SCOPED_MODEL_UNSCOPED_DISALLOWED` when configured with `allowUnscoped: false`.
   *
   * @example
   * ```ts
   * const allProjects = await Project.unscoped().orderBy('id', 'asc')
   * ```
   */
  unscoped<M extends LucidModel>(
    this: M,
    options?: ModelAdapterOptions
  ): ModelQueryBuilderContract<M, InstanceType<M>>
}

/** Constructor type returned by `withScopeColumn(options)(Superclass)`. */
export type ScopedModelConstructor<
  T extends NormalizeConstructor<typeof BaseModel>,
  K extends ScopeKeyType = 'string',
> = Omit<T, 'constructor'> &
  ScopedModelStatics<K> & {
    new (...args: any[]): InstanceType<T>
  }

/** Supported SQL dialects for schema scope-constraint triggers. */
export type ScopeConstraintDialect = 'sqlite' | 'pg'

/** A same-scope foreign-key reference enforced by `ScopeConstraints`. */
export interface ScopeConstraintReference {
  /** Foreign-key column on the constrained table (for example `'project_id'`). */
  column: string
  /** Referenced parent table name (for example `'projects'`). */
  table: string
  /** Referenced key column on `table`. Defaults to `'id'`. */
  referencedColumn?: string
}

/** Options for `ScopeConstraints` and its pure SQL statement builders. */
export interface ScopeConstraintOptions {
  /** Table being constrained (for example `'tasks'`). */
  table: string
  /** Scope column name shared by `table` and every referenced table (for example `'company_id'`). */
  scopeColumn: string
  /**
   * Optional PostgreSQL schema name (for example `'app'`). When set, table references and trigger
   * functions are schema-qualified. Rejected on SQLite.
   */
  schema?: string
  /**
   * Same-scope foreign-key references to enforce. Each non-null value in `ref.column` must match
   * a row in `ref.table` with the same `scopeColumn` value.
   */
  references?: readonly ScopeConstraintReference[]
  /**
   * Whether to reject updates that change `scopeColumn` on existing rows. Defaults to `true`.
   */
  immutable?: boolean
}
