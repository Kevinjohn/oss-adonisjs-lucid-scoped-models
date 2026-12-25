/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import type { RawBuilderContract } from '@adonisjs/lucid/types/querybuilder'

type KnexBuilderLike = {
  _single?: { table?: unknown }
  client: { wrapIdentifier(value: string, queryContext?: unknown): string }
  queryContext(): unknown
}

export type QueryWithTable = {
  knexQuery: unknown
  client: { raw(sql: string): RawBuilderContract }
  model?: { table: string }
}

/** Extract an explicit table alias from a string (`"table as alias"`) or object (`{ alias: "table" }`). */
export function parseTableAlias(table: unknown): string | undefined {
  if (typeof table === 'string') {
    const separatorIndex = table.search(/ as /i)
    if (separatorIndex === -1) return undefined
    return table.slice(separatorIndex + 4).trim() || undefined
  }
  if (table && typeof table === 'object' && !Array.isArray(table)) {
    const entries = Object.entries(table)
    if (entries.length === 1 && typeof entries[0][1] === 'string') {
      return entries[0][0].trim() || undefined
    }
  }
  return undefined
}

/** Resolve the active FROM table name or alias on a Lucid model or database query builder. */
export function resolveTableReference(query: QueryWithTable, fallbackTable: string): string {
  const table = (query.knexQuery as KnexBuilderLike)._single?.table
  return (
    parseTableAlias(table) ??
    (typeof table === 'string' ? table : (query.model?.table ?? fallbackTable))
  )
}

/**
 * Qualify `column` against the query's active FROM table or alias. When an explicit alias contains
 * a literal dot, build a raw identifier with the active Knex dialect wrapper so Knex does not split
 * the alias on the dot.
 */
export function qualifyColumnReference(
  query: QueryWithTable,
  column: string,
  fallbackTable = ''
): string | RawBuilderContract {
  const tableReference = resolveTableReference(query, fallbackTable)
  if (!tableReference.includes('.')) return `${tableReference}.${column}`

  const knexQuery = query.knexQuery as KnexBuilderLike
  const isTableAlias = parseTableAlias(knexQuery._single?.table) === tableReference
  if (!isTableAlias) return `${tableReference}.${column}`

  const context = knexQuery.queryContext()
  return query.client.raw(
    `${knexQuery.client.wrapIdentifier(tableReference.trim(), context)}.${knexQuery.client.wrapIdentifier(column.trim(), context)}`
  )
}
