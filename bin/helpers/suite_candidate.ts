/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'

/** The archive Code Conventions release readiness asks this consumer check to verify. */
export interface SuiteCandidate {
  path: string
  sha256: string
  evidence: string
}

async function sha256Of(path: string) {
  return createHash('sha256')
    .update(await readFile(path))
    .digest('hex')
}

/** Reads and verifies the supplied candidate. Returns undefined outside a readiness run. */
export async function readSuiteCandidate(
  env: NodeJS.ProcessEnv = process.env
): Promise<SuiteCandidate | undefined> {
  const path = env.SUITE_CANDIDATE_TARBALL
  const sha256 = env.SUITE_CANDIDATE_SHA256
  const evidence = env.SUITE_CONSUMER_EVIDENCE
  if (!path && !sha256 && !evidence) return undefined
  if (!path || !sha256 || !evidence) {
    throw new Error(
      'SUITE_CANDIDATE_TARBALL, SUITE_CANDIDATE_SHA256 and SUITE_CONSUMER_EVIDENCE must be set together'
    )
  }
  if (!isAbsolute(path) || !isAbsolute(evidence)) {
    throw new Error('Suite candidate and evidence paths must be absolute')
  }
  if ((await sha256Of(path)) !== sha256) throw new Error('Candidate archive SHA-256 mismatch')
  return { path, sha256, evidence }
}

/** Records what the consumer installed, once its checks have passed. */
export async function writeSuiteEvidence(
  candidate: SuiteCandidate,
  installedRoot: string,
  profile: string,
  database: string
) {
  if ((await sha256Of(candidate.path)) !== candidate.sha256) {
    throw new Error('Candidate archive changed during the consumer check')
  }
  const { name, version } = JSON.parse(
    await readFile(join(installedRoot, 'package.json'), 'utf8')
  ) as { name: string; version: string }
  await writeFile(
    candidate.evidence,
    `${JSON.stringify(
      {
        name,
        version,
        sha256: candidate.sha256,
        profile,
        database,
        archives: { [name]: candidate.sha256 },
      },
      null,
      2
    )}\n`
  )
}
