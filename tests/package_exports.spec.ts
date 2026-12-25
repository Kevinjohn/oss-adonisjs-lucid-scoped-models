/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from '@japa/runner'

const root = fileURLToPath(new URL('../', import.meta.url))
const useBuilt = process.env.TEST_BUILT_EXPORTS === '1'

test.group('package exports', () => {
  test('exposes root, errors, and migrations entry points cleanly', async ({ assert }) => {
    const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as {
      exports: Record<string, string | { types: string; default: string }>
    }

    assert.deepEqual(Object.keys(manifest.exports).sort(), [
      '.',
      './errors',
      './migrations',
      './types',
    ])

    const rootMod = await import(useBuilt ? '../build/index.js' : '../index.ts')
    const errorsMod = await import(useBuilt ? '../build/src/errors.js' : '../src/errors.ts')
    const migrationsMod = await import(
      useBuilt ? '../build/src/migrations.js' : '../src/migrations.ts'
    )

    assert.isFunction(rootMod.withScopeColumn)
    assert.isFunction(rootMod.extendModelQueryBuilder)
    assert.isFunction(rootMod.forScopeQuery)
    assert.isFunction(rootMod.ScopeConstraints)
    assert.isFunction(rootMod.scopeConstraintStatements)
    assert.isFunction(rootMod.dropScopeConstraintStatements)
    assert.isFunction(rootMod.resolveScopeConstraintDialect)
    assert.equal(
      rootMod.errors.E_SCOPED_MODEL_MISSING_READ_SCOPE.code,
      'E_SCOPED_MODEL_MISSING_READ_SCOPE'
    )
    assert.equal(errorsMod.E_SCOPED_MODEL_IMMUTABLE_SCOPE.code, 'E_SCOPED_MODEL_IMMUTABLE_SCOPE')
    assert.equal(
      errorsMod.E_SCOPED_MODEL_PACKAGE_VERSION_MISMATCH.code,
      'E_SCOPED_MODEL_PACKAGE_VERSION_MISMATCH'
    )
    assert.isFunction(migrationsMod.ScopeConstraints)
    assert.isFunction(migrationsMod.scopeConstraintStatements)
  })
})
