import type { NormalizeConstructor } from '@adonisjs/core/types/helpers'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import {
  type BaseModel,
  beforeDelete,
  beforeFetch,
  beforeFind,
  beforePaginate,
  beforeSave,
  scope,
} from '@adonisjs/lucid/orm'
import type {
  LucidModel,
  LucidRow,
  ModelAdapterOptions,
  ModelQueryBuilderContract,
} from '@adonisjs/lucid/types/model'
import {
  ImmutableScopeException,
  InvalidScopeConfigurationException,
  MissingReadScopeException,
  MissingWriteScopeException,
  UnscopedReadDisallowedException,
} from './errors.ts'
import type { ScopeColumnOptions, ScopedModelConstructor, ScopeKey } from './types.ts'
import {
  isValidScopeValue,
  requireScopeValue,
  requireSqlIdentifier,
  resolveKeyType,
  snakeToCamel,
} from './validation.ts'

/**
 * Composes a Lucid model with fail-closed scope isolation on reads, writes, pagination, and
 * instance refresh/update/delete queries.
 *
 * - Reads without `Model.forScope(scopeId)`, `.withScopes((s) => s.applyScope(scopeId))`, or
 *   `Model.unscoped()` fail closed with `E_MISSING_READ_SCOPE`.
 * - Saves and deletes require a valid non-blank scope key (`E_MISSING_WRITE_SCOPE`), and persisted
 *   rows cannot change their scope column (`E_IMMUTABLE_SCOPE`).
 * - `forScope` and `applyScope` isolate the scope predicate with `wrapExisting()` so chained
 *   `.where(...).orWhere(...)` clauses stay inside the scope.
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
export function withScopeColumn(options: ScopeColumnOptions) {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    throw new InvalidScopeConfigurationException('withScopeColumn options must be an object')
  }

  const column = requireSqlIdentifier('column', options.column)
  const property = options.property === undefined ? snakeToCamel(column) : options.property
  if (typeof property !== 'string' || property.trim().length === 0) {
    throw new InvalidScopeConfigurationException('property must be a non-empty string')
  }
  const keyType = resolveKeyType(options.keyType)
  if (options.allowUnscoped !== undefined && typeof options.allowUnscoped !== 'boolean') {
    throw new InvalidScopeConfigurationException('allowUnscoped must be a boolean')
  }
  const allowUnscoped = options.allowUnscoped ?? true

  // Private to this mixin definition so external code cannot forge a scoped marker.
  const scopedQueries = new WeakSet<object>()

  const applyScope = scope(
    (query: ModelQueryBuilderContract<LucidModel>, scopeId: ScopeKey): void => {
      const validScope = requireScopeValue(scopeId, column, keyType)
      scopedQueries.add(query)
      query.wrapExisting()
      query.where(`${query.model.table}.${column}`, validScope)
      query.wrapExisting()
    }
  )

  function requireReadScope(query: ModelQueryBuilderContract<LucidModel>): void {
    if (!scopedQueries.has(query)) {
      throw new MissingReadScopeException(query.model.name, column)
    }
  }

  function requireWriteScope(row: LucidRow): void {
    const modelName = row.constructor.name
    const value = Reflect.get(row, property)
    if (!isValidScopeValue(value, keyType)) {
      throw new MissingWriteScopeException(modelName, column)
    }
    if (row.$isPersisted && Object.hasOwn(row.$dirty, property)) {
      throw new ImmutableScopeException(modelName, column)
    }
  }

  function resolvePersistedScope(row: LucidRow): unknown {
    return Object.hasOwn(row.$original, property)
      ? row.$original[property]
      : Reflect.get(row, property)
  }

  return function applyScopeColumnMixin<T extends NormalizeConstructor<typeof BaseModel>>(
    Superclass: T
  ): ScopedModelConstructor<T> {
    class ScopedModel extends Superclass {
      static applyScope = applyScope

      static forScope<M extends LucidModel>(
        this: M,
        scopeId: ScopeKey,
        adapterOptions?: ModelAdapterOptions
      ): ModelQueryBuilderContract<M, InstanceType<M>> {
        const validScope = requireScopeValue(scopeId, column, keyType)
        const query = this.query(adapterOptions)
        scopedQueries.add(query)
        query.where(`${this.table}.${column}`, validScope)
        query.wrapExisting()
        return query
      }

      static unscoped<M extends LucidModel>(
        this: M,
        adapterOptions?: ModelAdapterOptions
      ): ModelQueryBuilderContract<M, InstanceType<M>> {
        if (!allowUnscoped) {
          throw new UnscopedReadDisallowedException(this.name, column)
        }
        const query = this.query(adapterOptions)
        scopedQueries.add(query)
        return query
      }

      @beforeFind()
      @beforeFetch()
      static requireScopedRead(query: ModelQueryBuilderContract<typeof ScopedModel>): void {
        requireReadScope(query)
      }

      @beforePaginate()
      static requireScopedPaginate([countQuery, query]: [
        ModelQueryBuilderContract<typeof ScopedModel>,
        ModelQueryBuilderContract<typeof ScopedModel>,
      ]): void {
        requireReadScope(query)
        scopedQueries.add(countQuery)
      }

      @beforeSave()
      @beforeDelete()
      static requireScopedWrite(row: LucidRow): void {
        requireWriteScope(row)
      }

      $getQueryFor(
        action: 'insert' | 'update' | 'delete' | 'refresh',
        client: QueryClientContract
      ): any {
        if (action === 'insert') return super.$getQueryFor('insert', client)

        const scopeValue = resolvePersistedScope(this)
        if (!isValidScopeValue(scopeValue, keyType)) {
          throw action === 'refresh'
            ? new MissingReadScopeException(this.constructor.name, column)
            : new MissingWriteScopeException(this.constructor.name, column)
        }
        const query = super.$getQueryFor(action, client)
        if (action === 'refresh') {
          scopedQueries.add(query)
        }
        query.where(column, scopeValue)
        return query
      }
    }

    return ScopedModel as unknown as ScopedModelConstructor<T>
  }
}
