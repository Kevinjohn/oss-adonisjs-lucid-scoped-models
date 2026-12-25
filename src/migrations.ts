import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import {
  InvalidScopeConfigurationException,
  UnsupportedScopeGuardDialectException,
} from './errors.ts'
import type { GuardScopeOptions, ScopeGuardDialect, ScopeReference } from './types.ts'
import { requireSqlIdentifier } from './validation.ts'

interface NormalizedReference {
  column: string
  table: string
  referencedColumn: string
}

interface NormalizedGuardOptions {
  table: string
  scopeColumn: string
  references: NormalizedReference[]
  immutable: boolean
}

function normalizeGuardOptions(options: GuardScopeOptions): NormalizedGuardOptions {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    throw new InvalidScopeConfigurationException('guardScope options must be an object')
  }
  const table = requireSqlIdentifier('table', options.table)
  const scopeColumn = requireSqlIdentifier('scopeColumn', options.scopeColumn)
  if (options.immutable !== undefined && typeof options.immutable !== 'boolean') {
    throw new InvalidScopeConfigurationException('immutable must be a boolean')
  }
  const immutable = options.immutable ?? true
  if (options.references !== undefined && !Array.isArray(options.references)) {
    throw new InvalidScopeConfigurationException('references must be an array')
  }
  const seenColumns = new Set<string>()
  const references: NormalizedReference[] = []
  for (const reference of options.references ?? ([] as readonly ScopeReference[])) {
    if (typeof reference !== 'object' || reference === null || Array.isArray(reference)) {
      throw new InvalidScopeConfigurationException('each scope reference must be an object')
    }
    const column = requireSqlIdentifier('reference.column', reference.column)
    if (seenColumns.has(column)) {
      throw new InvalidScopeConfigurationException(`duplicate scope reference column: ${column}`)
    }
    seenColumns.add(column)
    const targetTable = requireSqlIdentifier('reference.table', reference.table)
    const referencedColumn =
      reference.referencedColumn === undefined
        ? 'id'
        : requireSqlIdentifier('reference.referencedColumn', reference.referencedColumn)
    references.push({ column, table: targetTable, referencedColumn })
  }
  return { table, scopeColumn, references, immutable }
}

function quote(identifier: string): string {
  return `"${identifier}"`
}

/**
 * Resolves a Lucid client dialect name to a supported scope-guard SQL dialect.
 * Throws `E_UNSUPPORTED_SCOPE_GUARD_DIALECT` for unsupported dialects.
 */
export function resolveScopeGuardDialect(dialectName: string): ScopeGuardDialect {
  if (dialectName === 'better-sqlite3' || dialectName === 'sqlite3') return 'sqlite'
  if (dialectName === 'postgres' || dialectName === 'pg') return 'pg'
  throw new UnsupportedScopeGuardDialectException(dialectName)
}

/**
 * Builds the SQL DDL statements that install same-scope foreign-key triggers and scope-column
 * immutability triggers on `options.table` for `dialect`.
 *
 * - On SQLite, same-timing triggers fire newest-first, so the immutability trigger is created last
 *   and reports scope changes directly.
 * - On PostgreSQL, same-timing triggers fire in alphabetical order, so the immutability trigger
 *   uses a `0_immutable` prefix and fires before `1_scope` reference checks.
 */
export function guardScopeStatements(
  dialect: ScopeGuardDialect,
  options: GuardScopeOptions
): string[] {
  const { table, scopeColumn, references, immutable } = normalizeGuardOptions(options)
  const statements: string[] = []
  const qTable = quote(table)
  const qScope = quote(scopeColumn)

  if (dialect === 'sqlite') {
    for (const ref of references) {
      const qCol = quote(ref.column)
      const qTarget = quote(ref.table)
      const qRefCol = quote(ref.referencedColumn)
      const existsClause = `NEW.${qCol} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${qTarget} WHERE ${qRefCol} = NEW.${qCol} AND ${qScope} = NEW.${qScope})`
      statements.push(
        `CREATE TRIGGER ${quote(`${table}_${ref.column}_scope_insert`)} BEFORE INSERT ON ${qTable} WHEN ${existsClause} BEGIN SELECT RAISE(ABORT, 'cross-scope reference on ${table}.${ref.column}'); END`
      )
      statements.push(
        `CREATE TRIGGER ${quote(`${table}_${ref.column}_scope_update`)} BEFORE UPDATE OF ${qCol}, ${qScope} ON ${qTable} WHEN ${existsClause} BEGIN SELECT RAISE(ABORT, 'cross-scope reference on ${table}.${ref.column}'); END`
      )
    }
    if (immutable) {
      statements.push(
        `CREATE TRIGGER ${quote(`${table}_${scopeColumn}_immutable`)} BEFORE UPDATE OF ${qScope} ON ${qTable} WHEN NEW.${qScope} IS NOT OLD.${qScope} BEGIN SELECT RAISE(ABORT, '${table}.${scopeColumn} is immutable'); END`
      )
    }
    return statements
  }

  if (dialect === 'pg') {
    if (immutable) {
      const fnName = quote(`${table}_0_immutable_${scopeColumn}_fn`)
      const triggerName = quote(`${table}_0_immutable_${scopeColumn}`)
      statements.push(
        `CREATE OR REPLACE FUNCTION ${fnName}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.${qScope} IS DISTINCT FROM OLD.${qScope} THEN RAISE EXCEPTION '${table}.${scopeColumn} is immutable' USING ERRCODE = '23514'; END IF; RETURN NEW; END; $$`
      )
      statements.push(
        `CREATE TRIGGER ${triggerName} BEFORE UPDATE OF ${qScope} ON ${qTable} FOR EACH ROW EXECUTE FUNCTION ${fnName}()`
      )
    }
    for (const ref of references) {
      const qCol = quote(ref.column)
      const qTarget = quote(ref.table)
      const qRefCol = quote(ref.referencedColumn)
      const fnName = quote(`${table}_1_scope_${ref.column}_fn`)
      const triggerName = quote(`${table}_1_scope_${ref.column}`)
      statements.push(
        `CREATE OR REPLACE FUNCTION ${fnName}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.${qCol} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${qTarget} WHERE ${qRefCol} = NEW.${qCol} AND ${qScope} = NEW.${qScope}) THEN RAISE EXCEPTION 'cross-scope reference on ${table}.${ref.column}' USING ERRCODE = '23503'; END IF; RETURN NEW; END; $$`
      )
      statements.push(
        `CREATE TRIGGER ${triggerName} BEFORE INSERT OR UPDATE OF ${qCol}, ${qScope} ON ${qTable} FOR EACH ROW EXECUTE FUNCTION ${fnName}()`
      )
    }
    return statements
  }

  throw new UnsupportedScopeGuardDialectException(String(dialect))
}

/**
 * Builds the SQL DDL statements that remove triggers (and PostgreSQL trigger functions) created by
 * {@link guardScopeStatements}.
 */
export function dropScopeGuardStatements(
  dialect: ScopeGuardDialect,
  options: GuardScopeOptions
): string[] {
  const { table, scopeColumn, references, immutable } = normalizeGuardOptions(options)
  const statements: string[] = []
  const qTable = quote(table)

  if (dialect === 'sqlite') {
    if (immutable) {
      statements.push(`DROP TRIGGER IF EXISTS ${quote(`${table}_${scopeColumn}_immutable`)}`)
    }
    for (const ref of references) {
      statements.push(`DROP TRIGGER IF EXISTS ${quote(`${table}_${ref.column}_scope_update`)}`)
      statements.push(`DROP TRIGGER IF EXISTS ${quote(`${table}_${ref.column}_scope_insert`)}`)
    }
    return statements
  }

  if (dialect === 'pg') {
    for (const ref of references) {
      const triggerName = quote(`${table}_1_scope_${ref.column}`)
      const fnName = quote(`${table}_1_scope_${ref.column}_fn`)
      statements.push(`DROP TRIGGER IF EXISTS ${triggerName} ON ${qTable}`)
      statements.push(`DROP FUNCTION IF EXISTS ${fnName}()`)
    }
    if (immutable) {
      const triggerName = quote(`${table}_0_immutable_${scopeColumn}`)
      const fnName = quote(`${table}_0_immutable_${scopeColumn}_fn`)
      statements.push(`DROP TRIGGER IF EXISTS ${triggerName} ON ${qTable}`)
      statements.push(`DROP FUNCTION IF EXISTS ${fnName}()`)
    }
    return statements
  }

  throw new UnsupportedScopeGuardDialectException(String(dialect))
}

/**
 * Installs same-scope reference and scope-immutability triggers on `options.table` using `client`.
 *
 * @example
 * ```ts
 * import { BaseSchema } from '@adonisjs/lucid/schema'
 * import { guardScope } from '@kevinjohn/adonisjs-lucid-scoped-models/migrations'
 *
 * export default class extends BaseSchema {
 *   async up() {
 *     this.defer(async (db) => {
 *       await guardScope(db, {
 *         table: 'tasks',
 *         scopeColumn: 'company_id',
 *         references: [{ column: 'project_id', table: 'projects' }],
 *       })
 *     })
 *   }
 * }
 * ```
 */
export async function guardScope(
  client: QueryClientContract,
  options: GuardScopeOptions
): Promise<void> {
  const dialect = resolveScopeGuardDialect(client.dialect.name)
  for (const sql of guardScopeStatements(dialect, options)) {
    await client.rawQuery(sql)
  }
}

/**
 * Drops triggers (and PostgreSQL trigger functions) installed by {@link guardScope}.
 */
export async function dropScopeGuards(
  client: QueryClientContract,
  options: GuardScopeOptions
): Promise<void> {
  const dialect = resolveScopeGuardDialect(client.dialect.name)
  for (const sql of dropScopeGuardStatements(dialect, options)) {
    await client.rawQuery(sql)
  }
}
