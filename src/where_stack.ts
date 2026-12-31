/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import type { RawBuilderContract } from '@adonisjs/lucid/types/querybuilder'
import type { ScopeKey } from './types.ts'

const SCOPE_NODE = Symbol('@kevinjohn/adonisjs-lucid-scoped-models/scope-node')

type ScopeNode = { kind: 'replay'; groups: WhereNode[][] } | { kind: 'predicate' }
type WhereNode = { method: string; args: unknown[]; [SCOPE_NODE]?: ScopeNode }
type KnexWhere = Record<string, (...args: unknown[]) => unknown>

export type GroupedQuery = {
  whereStack: WhereNode[][]
  getWrappingMethod(method: string): { method: string; wrappingMethod: string }
  where(column: string | RawBuilderContract, value: ScopeKey): unknown
}

/** Replay caller where groups inside a single grouped sub-clause without draining them. */
function replayGroups(query: GroupedQuery, knexQuery: KnexWhere, groups: WhereNode[][]): void {
  if (groups.length === 1) {
    for (const { method, args } of groups[0]) knexQuery[method](...args)
    return
  }
  for (const [first, ...rest] of groups) {
    if (!first) continue
    const { method, wrappingMethod } = query.getWrappingMethod(first.method)
    knexQuery[wrappingMethod]((subquery: KnexWhere) => {
      subquery[method](...first.args)
      for (const node of rest) subquery[node.method](...node.args)
    })
  }
}

/**
 * Collect the caller's where groups, unwrapping any previous replay node and dropping any prior
 * injected scope predicate node so repeated `toSQL()` / `exec()` / `clone()` runs stay idempotent.
 */
function collectCallerGroups(grouped: GroupedQuery): WhereNode[][] {
  const groups: WhereNode[][] = []
  for (const collection of grouped.whereStack) {
    if (collection.length === 0) {
      if (groups.length > 0) groups.push([])
      continue
    }
    let target: WhereNode[] | undefined
    for (const node of collection) {
      const state = node[SCOPE_NODE]
      if (state) {
        if (state.kind === 'replay') {
          groups.push(...state.groups.map((group) => [...group]))
          target = groups.at(-1)
        }
        continue
      }
      if (!target) groups.push((target = []))
      target.push(node)
    }
  }
  return groups
}

/**
 * Isolate every caller predicate (including leading `.orWhere(...)` and `.wrapExisting().orWhere(...)`
 * groups) inside one parenthesized `WHERE (...)` group ANDed with the required scope equality.
 *
 * Keeping `whereStack` at length 1 also prevents Lucid's `applyWhere()` from draining caller
 * predicates on repeated compilations (`toSQL()` followed by `exec()` or `paginate()`).
 */
export function applyScopedWhereStack(
  query: GroupedQuery,
  reference: string | RawBuilderContract,
  value: ScopeKey
): void {
  const callerGroups = collectCallerGroups(query)
  query.whereStack = [[]]
  if (callerGroups.length > 0) {
    query.whereStack[0].push({
      method: 'where',
      args: [(knexQuery: KnexWhere) => replayGroups(query, knexQuery, callerGroups)],
      [SCOPE_NODE]: { kind: 'replay', groups: callerGroups },
    })
  }
  query.where(reference, value)
  query.whereStack[0].at(-1)![SCOPE_NODE] = { kind: 'predicate' }
}
