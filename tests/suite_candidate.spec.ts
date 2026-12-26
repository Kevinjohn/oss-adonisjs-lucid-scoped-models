/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from '@japa/runner'
import { readSuiteCandidate, writeSuiteEvidence } from '../bin/helpers/suite_candidate.ts'

async function candidateFixture() {
  const directory = await mkdtemp(join(tmpdir(), 'suite-candidate-'))
  const path = join(directory, 'package.tgz')
  await writeFile(path, 'archive')
  await writeFile(join(directory, 'package.json'), '{"name":"@scope/example","version":"1.2.3"}')
  const sha256 = createHash('sha256').update('archive').digest('hex')
  const env = {
    SUITE_CANDIDATE_TARBALL: path,
    SUITE_CANDIDATE_SHA256: sha256,
    SUITE_CONSUMER_EVIDENCE: join(directory, 'evidence.json'),
  }
  return { directory, path, sha256, env }
}

test.group('release readiness candidate', () => {
  test('records the verified archive and installed version as evidence', async ({
    assert,
    cleanup,
  }) => {
    const { directory, sha256, env } = await candidateFixture()
    cleanup(() => rm(directory, { recursive: true, force: true }))
    const candidate = await readSuiteCandidate(env)
    await writeSuiteEvidence(candidate!, directory, 'floor', 'none')
    assert.deepEqual(JSON.parse(await readFile(env.SUITE_CONSUMER_EVIDENCE, 'utf8')), {
      name: '@scope/example',
      version: '1.2.3',
      sha256,
      profile: 'floor',
      database: 'none',
      archives: { '@scope/example': sha256 },
    })
  })

  test('refuses a partial, relative, mismatched or changed candidate', async ({
    assert,
    cleanup,
  }) => {
    const { directory, path, env } = await candidateFixture()
    cleanup(() => rm(directory, { recursive: true, force: true }))
    assert.isUndefined(await readSuiteCandidate({}))
    await assert.rejects(
      () => readSuiteCandidate({ ...env, SUITE_CONSUMER_EVIDENCE: undefined }),
      /must be set together/
    )
    await assert.rejects(
      () => readSuiteCandidate({ ...env, SUITE_CANDIDATE_TARBALL: 'package.tgz' }),
      /must be absolute/
    )
    await assert.rejects(
      () => readSuiteCandidate({ ...env, SUITE_CANDIDATE_SHA256: '0'.repeat(64) }),
      /SHA-256 mismatch/
    )
    const candidate = await readSuiteCandidate(env)
    await writeFile(path, 'changed')
    await assert.rejects(
      () => writeSuiteEvidence(candidate!, directory, 'floor', 'none'),
      /changed during the consumer check/
    )
  })
})
