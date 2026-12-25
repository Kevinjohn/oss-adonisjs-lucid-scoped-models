/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { createHash } from 'node:crypto'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import { E_SCOPED_MODEL_INVALID_SCOPE } from './errors.ts'
import type { ScopeKey, ScopeKeyFor, ScopeKeyType } from './types.ts'

const sqlIdentifierPattern = /^[a-zA-Z_][a-zA-Z0-9_]*$/
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const maxSqlIdentifierLength = 63
const maxStringScopeLength = 255
const hashSuffixLength = 12

/** Whether `value` is a plain unquoted SQL identifier (`[a-zA-Z_][a-zA-Z0-9_]*`, max 63 chars). */
export function isSqlIdentifier(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= maxSqlIdentifierLength &&
    sqlIdentifierPattern.test(value)
  )
}

/** Require a plain SQL identifier or throw `InvalidArgumentsException`. */
export function requireSqlIdentifier(label: string, value: unknown): string {
  if (!isSqlIdentifier(value)) {
    throw new InvalidArgumentsException(
      `${label} must be a plain SQL identifier (up to ${maxSqlIdentifierLength} characters)`
    )
  }
  return value
}

/**
 * Build a deterministic, collision-resistant SQL identifier bounded to PostgreSQL's 63-byte
 * `NAMEDATALEN - 1` limit. The SHA-256 suffix covers the exact NUL-separated tuple of parts so
 * distinct `(schema, table, kind, column)` tuples never collide even when truncated.
 */
export function boundedSqlIdentifier(
  prefix: string,
  parts: readonly string[],
  suffix = ''
): string {
  const hash = createHash('sha256')
    .update(parts.join('\0'))
    .digest('hex')
    .slice(0, hashSuffixLength)
  const tail = `_${hash}${suffix}`
  const maxPrefixLength = maxSqlIdentifierLength - tail.length
  const head = prefix.slice(0, maxPrefixLength).replace(/_+$/, '')
  return `${head}${tail}`
}

/** Convert a snake_case column name to its default camelCase Lucid property name. */
export function snakeToCamel(name: string): string {
  return name.replace(/_([a-zA-Z0-9])/g, (_, char: string) => char.toUpperCase())
}

/** Validate `keyType` option, defaulting to `'string'`. */
export function resolveKeyType(value: unknown): ScopeKeyType {
  if (value === undefined) return 'string'
  if (value === 'string' || value === 'integer' || value === 'uuid') return value
  throw new InvalidArgumentsException('keyType must be "string", "integer", or "uuid"')
}

/** Whether `value` is a valid scope key for `keyType`. */
export function isValidScopeValue<K extends ScopeKeyType>(
  value: unknown,
  keyType: K
): value is ScopeKeyFor<K> {
  if (keyType === 'integer') {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
  }
  if (keyType === 'uuid') {
    return typeof value === 'string' && uuidPattern.test(value)
  }
  return (
    typeof value === 'string' && value.length <= maxStringScopeLength && value.trim().length > 0
  )
}

/** Validate a scope key or throw `E_SCOPED_MODEL_INVALID_SCOPE`. */
export function requireScopeValue<K extends ScopeKeyType>(
  value: unknown,
  column: string,
  keyType: K
): ScopeKeyFor<K> {
  if (!isValidScopeValue(value, keyType)) {
    throw new E_SCOPED_MODEL_INVALID_SCOPE(column, keyType)
  }
  return value as ScopeKeyFor<K>
}

export type { ScopeKey }
