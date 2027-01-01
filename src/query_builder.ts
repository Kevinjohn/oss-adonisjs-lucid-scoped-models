/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import type { LucidModel, ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import { E_SCOPED_MODEL_MISSING_READ_SCOPE } from './errors.ts'
import {
  assertScopedColumnMapping,
  copyQueryScope,
  getQueryScope,
  isScopedModel,
  resolveScopedModelMeta,
  setQueryScope,
} from './state.ts'
import { qualifyColumnReference } from './table_reference.ts'
import { applyScopedWhereStack, type GroupedQuery } from './where_stack.ts'

type ScopedQueryLike = ModelQueryBuilderContract<LucidModel> &
  GroupedQuery & {
    isChildQuery?: boolean
  }

type ApplyWhere = (this: ScopedQueryLike) => void
type ApplyQueryFlags = (this: ScopedQueryLike, clone: ScopedQueryLike) => void
type FromMethod = (this: ScopedQueryLike, table: unknown) => unknown
type UnionMethod = (this: ScopedQueryLike, queries: unknown, wrap?: boolean) => unknown

type Patch = {
  name: string
  value: object
  previous?: PropertyDescriptor
}

const WRAPPED_METHOD = Symbol.for('@kevinjohn/adonisjs-lucid-scoped-models/wrapped-method')
type WrappedMethod = { [WRAPPED_METHOD]?: string }

const propagating = new WeakSet<object>()

export function isWrappedMethod(method: unknown, name: string): boolean {
  return typeof method === 'function' && (method as WrappedMethod)[WRAPPED_METHOD] === name
}

function wrapApplyQueryFlags(original: ApplyQueryFlags): ApplyQueryFlags {
  return function (this: ScopedQueryLike, clone: ScopedQueryLike) {
    if (propagating.has(clone)) return original.call(this, clone)
    propagating.add(clone)
    try {
      original.call(this, clone)
      copyQueryScope(this, clone)
    } finally {
      propagating.delete(clone)
    }
  }
}

function wrapApplyWhere(original: ApplyWhere): ApplyWhere {
  return function (this: ScopedQueryLike) {
    if (!this.isChildQuery && isScopedModel(this.model)) {
      const meta = resolveScopedModelMeta(this.model)
      assertScopedColumnMapping(this.model, meta)
      const state = getQueryScope(this)
      if (!state) {
        throw new E_SCOPED_MODEL_MISSING_READ_SCOPE(this.model.name, meta.column)
      }
      if (state.kind === 'scoped') {
        applyScopedWhereStack(this, qualifyColumnReference(this, state.column), state.value)
      }
    }
    original.call(this)
  }
}

function wrapFrom(original: FromMethod): FromMethod {
  return function (this: ScopedQueryLike, table: unknown) {
    if (
      !this.isChildQuery &&
      isScopedModel(this.model) &&
      typeof table === 'object' &&
      table !== null &&
      !getQueryScope(this) &&
      (table as { model?: unknown }).model === this.model &&
      getQueryScope(table) !== undefined
    ) {
      // Derived queries such as Lucid's groupLimit() select from an already-scoped subquery of the
      // same model whose own applyWhere() enforces the scope predicate.
      setQueryScope(this, { kind: 'unscoped' })
    }
    return original.call(this, table)
  }
}

function isAllowedUnionBranch(branch: unknown): boolean {
  if (typeof branch !== 'object' || branch === null) return false
  if (getQueryScope(branch) !== undefined) return true
  if ('model' in branch && isScopedModel((branch as { model?: unknown }).model)) {
    // A scoped ModelQueryBuilder enforces its own scope inside applyWhere() when toKnex() runs.
    return true
  }
  return false
}

function wrapUnion(original: UnionMethod): UnionMethod {
  return function (this: ScopedQueryLike, queries: unknown, wrap?: boolean) {
    if (!this.isChildQuery && isScopedModel(this.model)) {
      const meta = resolveScopedModelMeta(this.model)
      assertScopedColumnMapping(this.model, meta)
      const state = getQueryScope(this)
      if (!state) {
        throw new E_SCOPED_MODEL_MISSING_READ_SCOPE(this.model.name, meta.column)
      }
      if (state.kind === 'scoped') {
        const branches = Array.isArray(queries) ? queries : [queries]
        for (const branch of branches) {
          if (!isAllowedUnionBranch(branch)) {
            throw new E_SCOPED_MODEL_MISSING_READ_SCOPE(this.model.name, meta.column)
          }
        }
      }
    }
    return original.call(this, queries, wrap)
  }
}

function planWrapper<Method extends object>(
  prototype: Record<string, unknown>,
  name: string,
  wrap: (original: Method) => Method
): Patch[] {
  const original = prototype[name]
  if (typeof original !== 'function') {
    throw new InvalidArgumentsException(`Expected a query builder method: ${name}`)
  }
  if (isWrappedMethod(original, name)) return []
  const value = wrap(original as Method)
  Object.defineProperty(value, WRAPPED_METHOD, { value: name })
  return [{ name, value, previous: Object.getOwnPropertyDescriptor(prototype, name) }]
}

/**
 * Registers the scope-enforcement query wrappers on a Lucid model query builder prototype.
 * `withScopeColumn()` calls this automatically for Lucid's `ModelQueryBuilder`; call it directly
 * only if you use a custom builder class. Repeated calls on the same builder are idempotent.
 *
 * @example
 * ```ts
 * import { ModelQueryBuilder } from '@adonisjs/lucid/orm'
 * import { extendModelQueryBuilder } from '@kevinjohn/adonisjs-lucid-scoped-models'
 *
 * extendModelQueryBuilder(ModelQueryBuilder)
 * ```
 */
export function extendModelQueryBuilder(builder: { prototype: object }): void {
  const prototype = builder?.prototype as Record<string, unknown> | undefined
  if (!prototype || typeof prototype !== 'object') {
    throw new InvalidArgumentsException('builder must have a prototype object')
  }
  const patches = [
    ...planWrapper(prototype, 'applyQueryFlags', wrapApplyQueryFlags),
    ...planWrapper(prototype, 'applyWhere', wrapApplyWhere),
    ...planWrapper(prototype, 'from', wrapFrom),
    ...planWrapper(prototype, 'union', wrapUnion),
    ...planWrapper(prototype, 'unionAll', wrapUnion),
  ]
  const attempted: Patch[] = []
  try {
    for (const patch of patches) {
      const { name, value, previous } = patch
      Object.defineProperty(prototype, name, {
        configurable: previous?.configurable ?? true,
        enumerable: previous?.enumerable ?? false,
        writable: previous?.writable ?? true,
        value,
      })
      attempted.push(patch)
    }
  } catch (error) {
    for (const { name, previous } of attempted.reverse()) {
      if (previous) Object.defineProperty(prototype, name, previous)
      else delete prototype[name]
    }
    throw error
  }
}
