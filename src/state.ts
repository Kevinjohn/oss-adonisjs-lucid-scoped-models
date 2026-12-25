/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import type { LucidModel } from '@adonisjs/lucid/types/model'
import { E_SCOPED_MODEL_PACKAGE_VERSION_MISMATCH } from './errors.ts'
import type { ScopeKey, ScopeKeyType } from './types.ts'

export const SCOPED_MODEL = Symbol.for('@kevinjohn/adonisjs-lucid-scoped-models/model')
export const PROTOCOL = Symbol.for('@kevinjohn/adonisjs-lucid-scoped-models/protocol')
export const PROTOCOL_VERSION = 1

export interface ScopedModelMeta {
  readonly column: string
  readonly property: string
  readonly keyType: ScopeKeyType
  readonly allowUnscoped: boolean
}

export type QueryScopeState =
  | { readonly kind: 'scoped'; readonly column: string; readonly value: ScopeKey }
  | { readonly kind: 'unscoped' }

// Private to this package instance so external code cannot forge query scope state.
const modelMetaByClass = new WeakMap<object, ScopedModelMeta>()
const validatedModels = new WeakSet<object>()
const queryStates = new WeakMap<object, QueryScopeState>()

type MarkedModel = LucidModel & {
  [SCOPED_MODEL]?: true
  [PROTOCOL]?: number
}

export function registerScopedModel(model: object, meta: ScopedModelMeta): void {
  modelMetaByClass.set(model, meta)
}

export function isScopedModel(model: unknown): model is MarkedModel {
  return typeof model === 'function' && (model as MarkedModel)[SCOPED_MODEL] === true
}

/**
 * Resolve the scope metadata for a model composed with `withScopeColumn`, walking the prototype
 * chain so subclasses inherit the configuration of their scoped base class. Rejects models
 * composed by a separate copy of the package.
 */
export function resolveScopedModelMeta(model: MarkedModel): ScopedModelMeta {
  if (model[PROTOCOL] !== PROTOCOL_VERSION) {
    throw new E_SCOPED_MODEL_PACKAGE_VERSION_MISMATCH(model.name)
  }
  let current: object | null = model
  while (current && current !== Function.prototype) {
    const meta = modelMetaByClass.get(current)
    if (meta) return meta
    current = Object.getPrototypeOf(current)
  }
  throw new E_SCOPED_MODEL_PACKAGE_VERSION_MISMATCH(model.name)
}

export function setQueryScope(query: object, state: QueryScopeState): void {
  queryStates.set(query, state)
}

export function getQueryScope(query: object): QueryScopeState | undefined {
  return queryStates.get(query)
}

export function copyQueryScope(source: object, target: object): void {
  const state = queryStates.get(source)
  if (state) queryStates.set(target, state)
}

/**
 * Verify once per concrete model class that `@column` declares `meta.property` mapped to
 * `meta.column`. Runs after class definition completes so decorator ordering never false-fails.
 */
export function assertScopedColumnMapping(model: LucidModel, meta: ScopedModelMeta): void {
  if (validatedModels.has(model)) return
  model.boot()
  const definition = model.$getColumn(meta.property)
  if (!definition) {
    throw new InvalidArgumentsException(
      `${model.name} must declare @column for scope property "${meta.property}"`
    )
  }
  if (definition.columnName !== meta.column) {
    throw new InvalidArgumentsException(
      `${model.name}.${meta.property} maps to column "${definition.columnName}", expected "${meta.column}"`
    )
  }
  validatedModels.add(model)
}
