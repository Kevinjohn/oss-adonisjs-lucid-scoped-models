/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { Exception } from '@adonisjs/core/exceptions'
import type { ScopeKeyType } from './types.ts'

/** A model read or bulk query ran without an explicit scope (`forScope`, `applyScope`, or `unscoped`). */
export class MissingReadScopeException extends Exception {
  static code = 'E_SCOPED_MODEL_MISSING_READ_SCOPE'
  static status = 500

  constructor(
    /** The Lucid model name whose read was refused. */
    readonly model: string,
    /** The scope database column required on the model. */
    readonly column: string
  ) {
    super(`An explicit ${column} scope is required to read ${model}`)
  }
}

/** A model save, delete, or truncate ran without a valid scope value on the row or operation. */
export class MissingWriteScopeException extends Exception {
  static code = 'E_SCOPED_MODEL_MISSING_WRITE_SCOPE'
  static status = 500

  constructor(
    /** The Lucid model name whose write was refused. */
    readonly model: string,
    /** The scope database column required on the model. */
    readonly column: string
  ) {
    super(`A valid ${column} scope is required to write ${model}`)
  }
}

/** A persisted model attempted to change its scope column value. */
export class ImmutableScopeException extends Exception {
  static code = 'E_SCOPED_MODEL_IMMUTABLE_SCOPE'
  static status = 500

  constructor(
    /** The Lucid model name whose scope mutation was refused. */
    readonly model: string,
    /** The immutable scope database column on the model. */
    readonly column: string
  ) {
    super(`Cannot change ${column} on persisted ${model}`)
  }
}

/** A caller supplied a malformed or blank scope key to a scope helper. */
export class InvalidScopeValueException extends Exception {
  static code = 'E_SCOPED_MODEL_INVALID_SCOPE'
  static status = 500

  constructor(
    /** The scope database column being filtered. */
    readonly column: string,
    /** The expected scope key type. */
    readonly keyType: ScopeKeyType
  ) {
    super(`Invalid ${keyType} scope value for ${column}`)
  }
}

/** A caller invoked `unscoped()` on a model configured with `allowUnscoped: false`. */
export class UnscopedReadDisallowedException extends Exception {
  static code = 'E_SCOPED_MODEL_UNSCOPED_DISALLOWED'
  static status = 500

  constructor(
    /** The Lucid model name that forbids unscoped reads. */
    readonly model: string,
    /** The scope database column configured on the model. */
    readonly column: string
  ) {
    super(`Unscoped reads are disallowed on ${model} (${column})`)
  }
}

/** A schema constraint helper was invoked against an unsupported database dialect. */
export class UnsupportedScopeConstraintDialectException extends Exception {
  static code = 'E_SCOPED_MODEL_UNSUPPORTED_DIALECT'
  static status = 500

  constructor(
    /** The Lucid dialect name reported by the query client. */
    readonly dialect: string
  ) {
    super(`Unsupported dialect for scope constraints: ${dialect}`)
  }
}

/** Two incompatible copies of `@kevinjohn/adonisjs-lucid-scoped-models` share the same Lucid instance. */
export class ScopedModelVersionMismatchException extends Exception {
  static code = 'E_SCOPED_MODEL_PACKAGE_VERSION_MISMATCH'
  static status = 500

  constructor(
    /** The Lucid model name composed by another copy of the package. */
    readonly model: string
  ) {
    super(
      `${model} was composed by another copy of @kevinjohn/adonisjs-lucid-scoped-models; install a single copy per Lucid instance`
    )
  }
}

/** Exported error constant for {@link MissingReadScopeException}. */
export const E_SCOPED_MODEL_MISSING_READ_SCOPE = MissingReadScopeException
/** Exported error constant for {@link MissingWriteScopeException}. */
export const E_SCOPED_MODEL_MISSING_WRITE_SCOPE = MissingWriteScopeException
/** Exported error constant for {@link ImmutableScopeException}. */
export const E_SCOPED_MODEL_IMMUTABLE_SCOPE = ImmutableScopeException
/** Exported error constant for {@link InvalidScopeValueException}. */
export const E_SCOPED_MODEL_INVALID_SCOPE = InvalidScopeValueException
/** Exported error constant for {@link UnscopedReadDisallowedException}. */
export const E_SCOPED_MODEL_UNSCOPED_DISALLOWED = UnscopedReadDisallowedException
/** Exported error constant for {@link UnsupportedScopeConstraintDialectException}. */
export const E_SCOPED_MODEL_UNSUPPORTED_DIALECT = UnsupportedScopeConstraintDialectException
/** Exported error constant for {@link ScopedModelVersionMismatchException}. */
export const E_SCOPED_MODEL_PACKAGE_VERSION_MISMATCH = ScopedModelVersionMismatchException
