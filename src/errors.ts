import { Exception } from '@adonisjs/core/exceptions'
import type { ScopeKeyType } from './types.ts'

/** A model read executed without an explicit scope (`forScope`, `applyScope`, or `unscoped`). */
export class MissingReadScopeException extends Exception {
  static code = 'E_MISSING_READ_SCOPE'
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

/** A model save or delete attempted without a valid scope value on the row. */
export class MissingWriteScopeException extends Exception {
  static code = 'E_MISSING_WRITE_SCOPE'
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
  static code = 'E_IMMUTABLE_SCOPE'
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
  static code = 'E_INVALID_SCOPE_VALUE'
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
  static code = 'E_UNSCOPED_READ_DISALLOWED'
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

/** Options supplied to `withScopeColumn`, `forScopeQuery`, or schema guard helpers are invalid. */
export class InvalidScopeConfigurationException extends Exception {
  static code = 'E_INVALID_SCOPE_CONFIGURATION'
  static status = 500

  constructor(message: string) {
    super(message)
  }
}

/** A schema guard helper was invoked against an unsupported database dialect. */
export class UnsupportedScopeGuardDialectException extends Exception {
  static code = 'E_UNSUPPORTED_SCOPE_GUARD_DIALECT'
  static status = 500

  constructor(
    /** The Lucid dialect name reported by the query client. */
    readonly dialect: string
  ) {
    super(`Unsupported dialect for scope guards: ${dialect}`)
  }
}

/** Compatibility alias for {@link MissingReadScopeException}. */
export const E_MISSING_READ_SCOPE = MissingReadScopeException
/** Compatibility alias for {@link MissingWriteScopeException}. */
export const E_MISSING_WRITE_SCOPE = MissingWriteScopeException
/** Compatibility alias for {@link ImmutableScopeException}. */
export const E_IMMUTABLE_SCOPE = ImmutableScopeException
/** Compatibility alias for {@link InvalidScopeValueException}. */
export const E_INVALID_SCOPE_VALUE = InvalidScopeValueException
/** Compatibility alias for {@link UnscopedReadDisallowedException}. */
export const E_UNSCOPED_READ_DISALLOWED = UnscopedReadDisallowedException
/** Compatibility alias for {@link InvalidScopeConfigurationException}. */
export const E_INVALID_SCOPE_CONFIGURATION = InvalidScopeConfigurationException
/** Compatibility alias for {@link UnsupportedScopeGuardDialectException}. */
export const E_UNSUPPORTED_SCOPE_GUARD_DIALECT = UnsupportedScopeGuardDialectException
