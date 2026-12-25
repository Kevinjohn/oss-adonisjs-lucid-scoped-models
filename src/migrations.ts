/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import { E_SCOPED_MODEL_UNSUPPORTED_DIALECT } from './errors.ts'
import type {
  ScopeConstraintDialect,
  ScopeConstraintOptions,
  ScopeConstraintReference,
} from './types.ts'
import { boundedSqlIdentifier, requireSqlIdentifier } from './validation.ts'

interface NormalizedReference {
  column: string
  table: string
  referencedColumn: string
}

interface NormalizedConstraintOptions {
  table: string
  scopeColumn: string
  schema?: string
  references: NormalizedReference[]
  immutable: boolean
}

function normalizeConstraintOptions(options: ScopeConstraintOptions): NormalizedConstraintOptions {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    throw new InvalidArgumentsException('scope constraint options must be an object')
  }
  const table = requireSqlIdentifier('table', options.table)
  const scopeColumn = requireSqlIdentifier('scopeColumn', options.scopeColumn)
  const schema =
    options.schema === undefined ? undefined : requireSqlIdentifier('schema', options.schema)
  if (options.immutable !== undefined && typeof options.immutable !== 'boolean') {
    throw new InvalidArgumentsException('immutable must be a boolean')
  }
  const immutable = options.immutable ?? true
  if (options.references !== undefined && !Array.isArray(options.references)) {
    throw new InvalidArgumentsException('references must be an array')
  }
  const seenColumns = new Set<string>()
  const references: NormalizedReference[] = []
  for (const reference of options.references ?? ([] as readonly ScopeConstraintReference[])) {
    if (typeof reference !== 'object' || reference === null || Array.isArray(reference)) {
      throw new InvalidArgumentsException('each scope reference must be an object')
    }
    const column = requireSqlIdentifier('reference.column', reference.column)
    if (seenColumns.has(column)) {
      throw new InvalidArgumentsException(`duplicate scope reference column: ${column}`)
    }
    seenColumns.add(column)
    const targetTable = requireSqlIdentifier('reference.table', reference.table)
    const referencedColumn =
      reference.referencedColumn === undefined
        ? 'id'
        : requireSqlIdentifier('reference.referencedColumn', reference.referencedColumn)
    references.push({ column, table: targetTable, referencedColumn })
  }
  return { table, scopeColumn, schema, references, immutable }
}

function quote(identifier: string): string {
  return `"${identifier}"`
}

function qualify(schema: string | undefined, identifier: string): string {
  return schema ? `${quote(schema)}.${quote(identifier)}` : quote(identifier)
}

function sqliteTriggerName(table: string, kind: string, column: string): string {
  return boundedSqlIdentifier(`sm_${table}_${kind}_${column}`, ['sqlite', table, kind, column])
}

function pgTriggerNames(
  schema: string | undefined,
  table: string,
  order: '0' | '1',
  kind: string,
  column: string
): { trigger: string; fn: string } {
  const scopeParts = ['pg', schema ?? '', table, kind, column]
  const trigger = boundedSqlIdentifier(`a${order}_${table}_${kind}_${column}`, scopeParts)
  const fn = boundedSqlIdentifier(`a${order}_${table}_${kind}_${column}`, scopeParts, '_fn')
  return { trigger, fn }
}

/**
 * Resolves a Lucid client dialect name to a supported scope-constraint SQL dialect.
 * Throws `E_SCOPED_MODEL_UNSUPPORTED_DIALECT` for unsupported dialects.
 *
 * @example
 * ```ts
 * import { resolveScopeConstraintDialect } from '@kevinjohn/adonisjs-lucid-scoped-models/migrations'
 *
 * const dialect = resolveScopeConstraintDialect(db.dialect.name)
 * ```
 */
export function resolveScopeConstraintDialect(dialectName: string): ScopeConstraintDialect {
  if (dialectName === 'better-sqlite3' || dialectName === 'sqlite3') return 'sqlite'
  if (dialectName === 'postgres' || dialectName === 'pg') return 'pg'
  throw new E_SCOPED_MODEL_UNSUPPORTED_DIALECT(dialectName)
}

/**
 * Builds idempotent SQL DDL statements that install same-scope reference triggers and scope-column
 * immutability triggers on `options.table` for `dialect`.
 *
 * - Every generated trigger and function identifier is deterministically hashed and bounded to
 *   63 characters so PostgreSQL `NAMEDATALEN` truncation and cross-table SQLite name collisions
 *   cannot occur.
 * - On SQLite, same-timing triggers fire newest-first, so the immutability trigger is created last.
 * - On PostgreSQL, same-timing triggers fire alphabetically, so the immutability trigger uses an
 *   `a0_` prefix and fires before `a1_` reference checks.
 * - Child triggers validate child `INSERT`/`UPDATE` writes going forward; pair with `immutable: true`
 *   on parent tables and composite foreign keys (`FOREIGN KEY (scope_column, ref_column)`) when
 *   parent-delete or concurrent-delete integrity is also required.
 *
 * @example
 * ```ts
 * import { scopeConstraintStatements } from '@kevinjohn/adonisjs-lucid-scoped-models/migrations'
 *
 * const statements = scopeConstraintStatements('pg', {
 *   table: 'tasks',
 *   scopeColumn: 'company_id',
 *   references: [{ column: 'project_id', table: 'projects' }],
 * })
 * ```
 */
export function scopeConstraintStatements(
  dialect: ScopeConstraintDialect,
  options: ScopeConstraintOptions
): string[] {
  const { table, scopeColumn, schema, references, immutable } = normalizeConstraintOptions(options)
  if (dialect === 'sqlite' && schema !== undefined) {
    throw new InvalidArgumentsException('schema option is only supported for PostgreSQL')
  }

  const statements: string[] = []
  const qTable = qualify(schema, table)
  const qScope = quote(scopeColumn)

  if (dialect === 'sqlite') {
    for (const ref of references) {
      const qCol = quote(ref.column)
      const qTarget = quote(ref.table)
      const qRefCol = quote(ref.referencedColumn)
      const insertTrigger = quote(sqliteTriggerName(table, 'ref_ins', ref.column))
      const updateTrigger = quote(sqliteTriggerName(table, 'ref_upd', ref.column))
      const existsClause = `NEW.${qCol} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${qTarget} WHERE ${qRefCol} = NEW.${qCol} AND ${qScope} = NEW.${qScope})`
      statements.push(`DROP TRIGGER IF EXISTS ${insertTrigger}`)
      statements.push(
        `CREATE TRIGGER ${insertTrigger} BEFORE INSERT ON ${qTable} WHEN ${existsClause} BEGIN SELECT RAISE(ABORT, 'cross-scope reference on ${table}.${ref.column}'); END`
      )
      statements.push(`DROP TRIGGER IF EXISTS ${updateTrigger}`)
      statements.push(
        `CREATE TRIGGER ${updateTrigger} BEFORE UPDATE OF ${qCol}, ${qScope} ON ${qTable} WHEN ${existsClause} BEGIN SELECT RAISE(ABORT, 'cross-scope reference on ${table}.${ref.column}'); END`
      )
    }
    if (immutable) {
      const immTrigger = quote(sqliteTriggerName(table, 'imm', scopeColumn))
      statements.push(`DROP TRIGGER IF EXISTS ${immTrigger}`)
      statements.push(
        `CREATE TRIGGER ${immTrigger} BEFORE UPDATE OF ${qScope} ON ${qTable} WHEN NEW.${qScope} IS NOT OLD.${qScope} BEGIN SELECT RAISE(ABORT, '${table}.${scopeColumn} is immutable'); END`
      )
    }
    return statements
  }

  if (dialect === 'pg') {
    if (immutable) {
      const names = pgTriggerNames(schema, table, '0', 'imm', scopeColumn)
      const fnName = qualify(schema, names.fn)
      const triggerName = quote(names.trigger)
      statements.push(
        `CREATE OR REPLACE FUNCTION ${fnName}() RETURNS trigger LANGUAGE plpgsql AS $scope_fn$ BEGIN IF NEW.${qScope} IS DISTINCT FROM OLD.${qScope} THEN RAISE EXCEPTION '${table}.${scopeColumn} is immutable' USING ERRCODE = '23514'; END IF; RETURN NEW; END; $scope_fn$`
      )
      statements.push(`DROP TRIGGER IF EXISTS ${triggerName} ON ${qTable}`)
      statements.push(
        `CREATE TRIGGER ${triggerName} BEFORE UPDATE OF ${qScope} ON ${qTable} FOR EACH ROW EXECUTE FUNCTION ${fnName}()`
      )
    }
    for (const ref of references) {
      const qCol = quote(ref.column)
      const qTarget = qualify(schema, ref.table)
      const qRefCol = quote(ref.referencedColumn)
      const names = pgTriggerNames(schema, table, '1', 'ref', ref.column)
      const fnName = qualify(schema, names.fn)
      const triggerName = quote(names.trigger)
      statements.push(
        `CREATE OR REPLACE FUNCTION ${fnName}() RETURNS trigger LANGUAGE plpgsql AS $scope_fn$ BEGIN IF NEW.${qCol} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${qTarget} WHERE ${qRefCol} = NEW.${qCol} AND ${qScope} = NEW.${qScope}) THEN RAISE EXCEPTION 'cross-scope reference on ${table}.${ref.column}' USING ERRCODE = '23503'; END IF; RETURN NEW; END; $scope_fn$`
      )
      statements.push(`DROP TRIGGER IF EXISTS ${triggerName} ON ${qTable}`)
      statements.push(
        `CREATE TRIGGER ${triggerName} BEFORE INSERT OR UPDATE OF ${qCol}, ${qScope} ON ${qTable} FOR EACH ROW EXECUTE FUNCTION ${fnName}()`
      )
    }
    return statements
  }

  throw new E_SCOPED_MODEL_UNSUPPORTED_DIALECT(String(dialect))
}

/**
 * Builds the SQL DDL statements that remove triggers (and PostgreSQL trigger functions) created by
 * {@link scopeConstraintStatements}.
 *
 * @example
 * ```ts
 * import { dropScopeConstraintStatements } from '@kevinjohn/adonisjs-lucid-scoped-models/migrations'
 *
 * const statements = dropScopeConstraintStatements('pg', {
 *   table: 'tasks',
 *   scopeColumn: 'company_id',
 *   references: [{ column: 'project_id', table: 'projects' }],
 * })
 * ```
 */
export function dropScopeConstraintStatements(
  dialect: ScopeConstraintDialect,
  options: ScopeConstraintOptions
): string[] {
  const { table, scopeColumn, schema, references, immutable } = normalizeConstraintOptions(options)
  if (dialect === 'sqlite' && schema !== undefined) {
    throw new InvalidArgumentsException('schema option is only supported for PostgreSQL')
  }

  const statements: string[] = []
  const qTable = qualify(schema, table)

  if (dialect === 'sqlite') {
    if (immutable) {
      statements.push(
        `DROP TRIGGER IF EXISTS ${quote(sqliteTriggerName(table, 'imm', scopeColumn))}`
      )
    }
    for (const ref of references) {
      statements.push(
        `DROP TRIGGER IF EXISTS ${quote(sqliteTriggerName(table, 'ref_upd', ref.column))}`
      )
      statements.push(
        `DROP TRIGGER IF EXISTS ${quote(sqliteTriggerName(table, 'ref_ins', ref.column))}`
      )
    }
    return statements
  }

  if (dialect === 'pg') {
    for (const ref of references) {
      const names = pgTriggerNames(schema, table, '1', 'ref', ref.column)
      statements.push(`DROP TRIGGER IF EXISTS ${quote(names.trigger)} ON ${qTable}`)
      statements.push(`DROP FUNCTION IF EXISTS ${qualify(schema, names.fn)}()`)
    }
    if (immutable) {
      const names = pgTriggerNames(schema, table, '0', 'imm', scopeColumn)
      statements.push(`DROP TRIGGER IF EXISTS ${quote(names.trigger)} ON ${qTable}`)
      statements.push(`DROP FUNCTION IF EXISTS ${qualify(schema, names.fn)}()`)
    }
    return statements
  }

  throw new E_SCOPED_MODEL_UNSUPPORTED_DIALECT(String(dialect))
}

/**
 * Installs and removes database-level scope immutability and same-scope reference triggers
 * atomically against a Lucid query client.
 *
 * @example
 * ```ts
 * import { BaseSchema } from '@adonisjs/lucid/schema'
 * import { ScopeConstraints } from '@kevinjohn/adonisjs-lucid-scoped-models/migrations'
 *
 * export default class extends BaseSchema {
 *   async up() {
 *     this.defer(async (db) => {
 *       await new ScopeConstraints(db).install({
 *         table: 'tasks',
 *         scopeColumn: 'company_id',
 *         references: [{ column: 'project_id', table: 'projects' }],
 *       })
 *     })
 *   }
 * }
 * ```
 */
export class ScopeConstraints {
  readonly #client: QueryClientContract

  constructor(client: QueryClientContract) {
    if (typeof client !== 'object' || client === null) {
      throw new InvalidArgumentsException('ScopeConstraints requires a Lucid query client')
    }
    this.#client = client
  }

  /**
   * Installs same-scope reference and scope-immutability triggers on `options.table` inside a
   * transaction (reusing the client directly when already inside a transaction).
   *
   * @example
   * ```ts
   * await new ScopeConstraints(db).install({
   *   table: 'tasks',
   *   scopeColumn: 'company_id',
   *   references: [{ column: 'project_id', table: 'projects' }],
   * })
   * ```
   */
  async install(options: ScopeConstraintOptions): Promise<void> {
    const dialect = resolveScopeConstraintDialect(this.#client.dialect.name)
    const statements = scopeConstraintStatements(dialect, options)
    await this.#executeAtomic(statements)
  }

  /**
   * Drops triggers (and PostgreSQL trigger functions) previously installed by {@link install}.
   *
   * @example
   * ```ts
   * await new ScopeConstraints(db).drop({
   *   table: 'tasks',
   *   scopeColumn: 'company_id',
   *   references: [{ column: 'project_id', table: 'projects' }],
   * })
   * ```
   */
  async drop(options: ScopeConstraintOptions): Promise<void> {
    const dialect = resolveScopeConstraintDialect(this.#client.dialect.name)
    const statements = dropScopeConstraintStatements(dialect, options)
    await this.#executeAtomic(statements)
  }

  async #executeAtomic(statements: readonly string[]): Promise<void> {
    if (statements.length === 0) return
    const run = async (client: QueryClientContract): Promise<void> => {
      for (const sql of statements) {
        await client.rawQuery(sql)
      }
    }
    if (this.#client.isTransaction) {
      await run(this.#client)
      return
    }
    await this.#client.transaction(run)
  }
}
