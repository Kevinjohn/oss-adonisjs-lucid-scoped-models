import type { NormalizeConstructor } from '@adonisjs/core/types/helpers'
import type { BaseModel } from '@adonisjs/lucid/orm'
import type {
  LucidModel,
  ModelAdapterOptions,
  ModelQueryBuilderContract,
  QueryScope,
} from '@adonisjs/lucid/types/model'

/** A validated scope (tenant/workspace/company) primary key value. */
export type ScopeKey = string | number

/** Supported scope column key types. */
export type ScopeKeyType = 'string' | 'integer'

/** Options for `withScopeColumn`. */
export interface ScopeColumnOptions {
  /** Database column name holding the scope key, e.g. `'company_id'` or `'tenant_id'`. */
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
   */
  keyType?: ScopeKeyType
  /**
   * Whether `Model.unscoped()` is permitted on this model as an explicit escape hatch.
   * Defaults to `true`. Set to `false` to refuse unscoped reads entirely.
   */
  allowUnscoped?: boolean
}

/** Options for `forScopeQuery`. */
export interface ScopeQueryOptions {
  /** Expected type of the scope key. Defaults to `'string'`. */
  keyType?: ScopeKeyType
}

/** Static members added to a Lucid model composed with `withScopeColumn`. */
export interface ScopedModelStatics {
  /**
   * Named Lucid scope that restricts an existing query builder (such as a relation `.preload()`
   * callback) to `scopeId` and satisfies the fail-closed read guard.
   */
  applyScope: QueryScope<
    LucidModel,
    (query: ModelQueryBuilderContract<LucidModel>, scopeId: ScopeKey) => void
  >

  /**
   * Starts a model query restricted to `scopeId`, wrapped in its own predicate group so later
   * `.where(...).orWhere(...)` clauses cannot escape the scope.
   */
  forScope<M extends LucidModel>(
    this: M,
    scopeId: ScopeKey,
    options?: ModelAdapterOptions
  ): ModelQueryBuilderContract<M, InstanceType<M>>

  /**
   * Starts an explicitly unscoped model query for maintenance or cross-scope operator paths.
   * Throws `E_UNSCOPED_READ_DISALLOWED` when configured with `allowUnscoped: false`.
   */
  unscoped<M extends LucidModel>(
    this: M,
    options?: ModelAdapterOptions
  ): ModelQueryBuilderContract<M, InstanceType<M>>
}

/** Constructor type returned by `withScopeColumn(options)(Superclass)`. */
export type ScopedModelConstructor<T extends NormalizeConstructor<typeof BaseModel>> = Omit<
  T,
  'constructor'
> &
  ScopedModelStatics & {
    new (...args: any[]): InstanceType<T>
  }

/** Supported SQL dialects for schema scope-guard triggers. */
export type ScopeGuardDialect = 'sqlite' | 'pg'

/** A same-scope foreign-key reference enforced by `guardScope`. */
export interface ScopeReference {
  /** Foreign-key column on the guarded table (for example `'project_id'`). */
  column: string
  /** Referenced parent table name (for example `'projects'`). */
  table: string
  /** Referenced key column on `table`. Defaults to `'id'`. */
  referencedColumn?: string
}

/** Options for `guardScope` and `dropScopeGuards`. */
export interface GuardScopeOptions {
  /** Table being guarded (for example `'tasks'`). */
  table: string
  /** Scope column name shared by `table` and every referenced table (for example `'company_id'`). */
  scopeColumn: string
  /**
   * Same-scope foreign-key references to enforce. Each non-null value in `ref.column` must match
   * a row in `ref.table` with the same `scopeColumn` value.
   */
  references?: readonly ScopeReference[]
  /**
   * Whether to reject updates that change `scopeColumn` on existing rows. Defaults to `true`.
   */
  immutable?: boolean
}
