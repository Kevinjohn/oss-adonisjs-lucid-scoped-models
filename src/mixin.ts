/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import type { NormalizeConstructor } from '@adonisjs/core/types/helpers'
import type { QueryClientContract, TransactionClientContract } from '@adonisjs/lucid/types/database'
import {
  type BaseModel,
  beforeDelete,
  beforeSave,
  ModelQueryBuilder,
  scope,
} from '@adonisjs/lucid/orm'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type {
  LucidModel,
  LucidRow,
  ModelAdapterOptions,
  ModelQueryBuilderContract,
} from '@adonisjs/lucid/types/model'
import {
  E_SCOPED_MODEL_IMMUTABLE_SCOPE,
  E_SCOPED_MODEL_MISSING_READ_SCOPE,
  E_SCOPED_MODEL_MISSING_WRITE_SCOPE,
  E_SCOPED_MODEL_UNSCOPED_DISALLOWED,
} from './errors.ts'
import { extendModelQueryBuilder, isWrappedMethod } from './query_builder.ts'
import {
  assertScopedColumnMapping,
  PROTOCOL,
  PROTOCOL_VERSION,
  registerScopedModel,
  resolveScopedModelMeta,
  SCOPED_MODEL,
  setQueryScope,
} from './state.ts'
import type {
  ScopeColumnOptions,
  ScopedModelConstructor,
  ScopeKeyFor,
  ScopeKeyType,
} from './types.ts'
import {
  isValidScopeValue,
  requireScopeValue,
  requireSqlIdentifier,
  resolveKeyType,
  snakeToCamel,
} from './validation.ts'

type QueryWithScopedWhere = {
  applyWhere?: unknown
  isChildQuery?: boolean
  model?: unknown
}

/**
 * Composes a Lucid model with fail-closed scope isolation on reads, writes, bulk queries,
 * relation sub-queries, clones, pagination, and instance lifecycle operations.
 *
 * - Reads, `.pojo()`, `.count()`, `.paginate()`, relation sub-queries (`.whereHas()`,
 *   `.withCount()`, etc.), and bulk `.update()` / `.delete()` / `.increment()` / `.decrement()`
 *   without `Model.forScope(scopeId)`, `.withScopes((s) => s.applyScope(scopeId))`, or
 *   `Model.unscoped()` fail closed with `E_SCOPED_MODEL_MISSING_READ_SCOPE`.
 * - Caller predicates (including leading `.orWhere(...)` and `.wrapExisting().orWhere(...)`) keep
 *   Lucid's SQL precedence and explicit grouping while being isolated by the scope equality.
 *   `.clearWhere()` cannot strip the scope predicate, and table aliases (`.from({ alias: 'table' })`)
 *   are qualified dynamically.
 * - Saves, deletes, and `*Quietly()` writes require a valid scope value
 *   (`E_SCOPED_MODEL_MISSING_WRITE_SCOPE`), persisted rows cannot change their scope column
 *   (`E_SCOPED_MODEL_IMMUTABLE_SCOPE`), and `Model.truncate()` always fails closed.
 *
 * @example
 * ```ts
 * import { compose } from '@adonisjs/core/helpers'
 * import { BaseModel, column } from '@adonisjs/lucid/orm'
 * import { withScopeColumn } from '@kevinjohn/adonisjs-lucid-scoped-models'
 *
 * export default class Project extends compose(
 *   BaseModel,
 *   withScopeColumn({ column: 'company_id' })
 * ) {
 *   @column({ isPrimary: true })
 *   declare id: string
 *
 *   @column()
 *   declare companyId: string
 * }
 * ```
 */
export function withScopeColumn<K extends ScopeKeyType = 'string'>(options: ScopeColumnOptions<K>) {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    throw new InvalidArgumentsException('withScopeColumn options must be an object')
  }

  const column = requireSqlIdentifier('column', options.column)
  const property = options.property === undefined ? snakeToCamel(column) : options.property
  if (typeof property !== 'string' || property.trim().length === 0) {
    throw new InvalidArgumentsException('property must be a non-empty string')
  }
  const keyType = resolveKeyType(options.keyType) as K
  if (options.allowUnscoped !== undefined && typeof options.allowUnscoped !== 'boolean') {
    throw new InvalidArgumentsException('allowUnscoped must be a boolean')
  }
  const allowUnscoped = options.allowUnscoped ?? true

  extendModelQueryBuilder(ModelQueryBuilder)

  // Trusted original scope value captured when a persisted row hydrates, immune to partial
  // projections or later mutation of the row property.
  const hydratedScopes = new WeakMap<LucidRow, ScopeKeyFor<K>>()

  function captureTrustedScope(row: LucidRow): ScopeKeyFor<K> | undefined {
    const cached = hydratedScopes.get(row)
    if (cached !== undefined) return cached
    if (Object.hasOwn(row.$original, property)) {
      const original = row.$original[property]
      if (isValidScopeValue(original, keyType)) {
        hydratedScopes.set(row, original)
        return original
      }
    }
    return undefined
  }

  function requirePersistedScopeForWrite(row: LucidRow): ScopeKeyFor<K> {
    const modelName = row.constructor.name
    const persistedScope = captureTrustedScope(row)
    if (persistedScope === undefined) {
      throw new E_SCOPED_MODEL_MISSING_WRITE_SCOPE(modelName, column)
    }
    const current = Reflect.get(row, property)
    if (current !== persistedScope) {
      throw new E_SCOPED_MODEL_IMMUTABLE_SCOPE(modelName, column)
    }
    return persistedScope
  }

  function requireWriteScope(row: LucidRow): void {
    const modelName = row.constructor.name
    if (row.$isPersisted) {
      requirePersistedScopeForWrite(row)
      return
    }
    const value = Reflect.get(row, property)
    if (!isValidScopeValue(value, keyType)) {
      throw new E_SCOPED_MODEL_MISSING_WRITE_SCOPE(modelName, column)
    }
  }

  const applyScope = scope(
    (query: ModelQueryBuilderContract<LucidModel>, scopeId: ScopeKeyFor<K>): void => {
      const validScope = requireScopeValue(scopeId, column, keyType)
      setQueryScope(query, { kind: 'scoped', column, value: validScope })
    }
  )

  const meta = { column, property, keyType, allowUnscoped }

  return function applyScopeColumnMixin<T extends NormalizeConstructor<typeof BaseModel>>(
    Superclass: T
  ): ScopedModelConstructor<T, K> {
    class ScopedModel extends Superclass {
      static readonly [SCOPED_MODEL] = true as const
      static readonly [PROTOCOL] = PROTOCOL_VERSION
      static applyScope = applyScope

      static forScope<M extends LucidModel>(
        this: M,
        scopeId: ScopeKeyFor<K>,
        adapterOptions?: ModelAdapterOptions
      ): ModelQueryBuilderContract<M, InstanceType<M>> {
        assertScopedColumnMapping(this, meta)
        const validScope = requireScopeValue(scopeId, column, keyType)
        const query = this.query(adapterOptions)
        setQueryScope(query, { kind: 'scoped', column, value: validScope })
        return query
      }

      static unscoped<M extends LucidModel>(
        this: M,
        adapterOptions?: ModelAdapterOptions
      ): ModelQueryBuilderContract<M, InstanceType<M>> {
        assertScopedColumnMapping(this, meta)
        if (!allowUnscoped) {
          throw new E_SCOPED_MODEL_UNSCOPED_DISALLOWED(this.name, column)
        }
        const query = this.query(adapterOptions)
        setQueryScope(query, { kind: 'unscoped' })
        return query
      }

      static async truncate(): Promise<void> {
        throw new E_SCOPED_MODEL_MISSING_WRITE_SCOPE(this.name, column)
      }

      @beforeSave()
      @beforeDelete()
      static requireScopedWrite(row: LucidRow): void {
        assertScopedColumnMapping(row.constructor as LucidModel, meta)
        requireWriteScope(row)
      }

      $hydrateOriginals(): void {
        super.$hydrateOriginals()
        if (Object.hasOwn(this.$original, property)) {
          const original = this.$original[property]
          if (isValidScopeValue(original, keyType)) {
            hydratedScopes.set(this, original)
          }
        }
      }

      $getQueryFor(
        action: 'insert' | 'update' | 'delete' | 'refresh',
        client: QueryClientContract
      ): any {
        if (action === 'insert') {
          const value = Reflect.get(this, property)
          if (!isValidScopeValue(value, keyType)) {
            throw new E_SCOPED_MODEL_MISSING_WRITE_SCOPE(this.constructor.name, column)
          }
          return super.$getQueryFor('insert', client)
        }

        if (action === 'refresh') {
          const persistedScope = captureTrustedScope(this)
          if (persistedScope === undefined) {
            throw new E_SCOPED_MODEL_MISSING_READ_SCOPE(this.constructor.name, column)
          }
          const query = super.$getQueryFor('refresh', client)
          setQueryScope(query, { kind: 'scoped', column, value: persistedScope })
          return query
        }

        const persistedScope = requirePersistedScopeForWrite(this)
        const query = super.$getQueryFor(action, client)
        // Guard against mixins such as withSoftDeletes returning a custom { del, delete } handle.
        if (query && typeof query.where === 'function') {
          setQueryScope(query, { kind: 'scoped', column, value: persistedScope })
          // The wrapped root builder compiles only the concrete model’s outermost scope.
          const scopedQuery = query as QueryWithScopedWhere
          if (
            scopedQuery.isChildQuery ||
            scopedQuery.model !== this.constructor ||
            resolveScopedModelMeta(this.constructor as LucidModel) !== meta ||
            !isWrappedMethod(scopedQuery.applyWhere, 'applyWhere')
          ) {
            query.where(column, persistedScope)
          }
        }
        return query
      }

      async lockForUpdate<Result>(
        callback: (row: this) => Result | Promise<Result>
      ): Promise<Result> {
        const persistedScope = captureTrustedScope(this)
        if (persistedScope === undefined) {
          throw new E_SCOPED_MODEL_MISSING_READ_SCOPE(this.constructor.name, column)
        }
        const primaryKeyValue = this.$primaryKeyValue
        if (primaryKeyValue === undefined) {
          throw new lucidErrors.E_MODEL_DELETED()
        }
        const Model = this.constructor as typeof ScopedModel & LucidModel
        const queryClient = Model.$adapter.modelClient(this)
        const run = async (trx: TransactionClientContract): Promise<Result> => {
          const locked = await Model.forScope(persistedScope, { client: trx })
            .forUpdate()
            .where(Model.primaryKey, primaryKeyValue)
            .first()
          if (!locked) {
            throw new lucidErrors.E_MODEL_DELETED()
          }
          return callback(locked as this)
        }
        if (queryClient.isTransaction) {
          return run(queryClient as TransactionClientContract)
        }
        return queryClient.transaction(run)
      }
    }

    registerScopedModel(ScopedModel, meta)

    return ScopedModel as unknown as ScopedModelConstructor<T, K>
  }
}
