import { InvalidScopeConfigurationException, InvalidScopeValueException } from './errors.ts'
import type { ScopeKey, ScopeKeyType } from './types.ts'

const sqlIdentifierPattern = /^[a-zA-Z_][a-zA-Z0-9_]*$/
const maxStringScopeLength = 255

/** Whether `value` is a plain unquoted SQL identifier (`[a-zA-Z_][a-zA-Z0-9_]*`). */
export function isSqlIdentifier(value: unknown): value is string {
  return typeof value === 'string' && sqlIdentifierPattern.test(value)
}

/** Require a plain SQL identifier or throw `E_INVALID_SCOPE_CONFIGURATION`. */
export function requireSqlIdentifier(label: string, value: unknown): string {
  if (!isSqlIdentifier(value)) {
    throw new InvalidScopeConfigurationException(`${label} must be a plain SQL identifier`)
  }
  return value
}

/** Convert a snake_case column name to its default camelCase Lucid property name. */
export function snakeToCamel(name: string): string {
  return name.replace(/_([a-zA-Z0-9])/g, (_, char: string) => char.toUpperCase())
}

/** Validate `keyType` option, defaulting to `'string'`. */
export function resolveKeyType(value: unknown): ScopeKeyType {
  if (value === undefined) return 'string'
  if (value === 'string' || value === 'integer') return value
  throw new InvalidScopeConfigurationException('keyType must be "string" or "integer"')
}

/** Whether `value` is a valid scope key for `keyType`. */
export function isValidScopeValue(value: unknown, keyType: ScopeKeyType): value is ScopeKey {
  if (keyType === 'integer') {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
  }
  return (
    typeof value === 'string' && value.length <= maxStringScopeLength && value.trim().length > 0
  )
}

/** Validate a scope key or throw `E_INVALID_SCOPE_VALUE`. */
export function requireScopeValue(value: unknown, column: string, keyType: ScopeKeyType): ScopeKey {
  if (!isValidScopeValue(value, keyType)) {
    throw new InvalidScopeValueException(column, keyType)
  }
  return value
}
