/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import { execFile } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { readSuiteCandidate, writeSuiteEvidence } from './helpers/suite_candidate.ts'

const execFileAsync = promisify(execFile)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const fixture = join(root, 'tests/fixtures/release_consumer')
const packageName = '@kevinjohn/adonisjs-lucid-scoped-models'
const usage =
  'Usage: pnpm test:consumer [--profile=floor|latest|all] [--database=sqlite|pg] [--package=<archive.tgz>]'

/** The oldest supported peers. The `latest` profile uses the fixture's own ranges. */
const floor = {
  dependencies: { '@adonisjs/core': '7.0.0', '@adonisjs/lucid': '22.0.0' },
  devDependencies: { typescript: '5.9.3' },
}

const options = new Map<string, string>()
for (const arg of process.argv.slice(2)) {
  const match = /^--(profile|database|package)=(.+)$/.exec(arg)
  if (!match || options.has(match[1])) throw new Error(`Unexpected argument: ${arg}\n${usage}`)
  options.set(match[1], match[2])
}
const profile = options.get('profile') ?? 'latest'
const database = options.get('database') ?? 'sqlite'
if (!['floor', 'latest', 'all'].includes(profile) || !['sqlite', 'pg'].includes(database)) {
  throw new Error(usage)
}
const profiles = profile === 'all' ? ['floor', 'latest'] : [profile]
const candidate = await readSuiteCandidate()
if (candidate && (options.has('package') || profiles.length !== 1)) {
  throw new Error('A readiness candidate needs one profile and no --package')
}

async function run(command: string, args: string[], cwd: string) {
  try {
    await execFileAsync(command, args, {
      cwd,
      maxBuffer: 16 * 1024 * 1024,
      env: {
        ...process.env,
        COREPACK_ENABLE_DOWNLOAD_PROMPT: '0',
        DB_CLIENT: database === 'pg' ? 'pg' : 'better-sqlite3',
      },
    })
  } catch (error) {
    const { stdout, stderr } = error as { stdout?: string; stderr?: string }
    throw new Error(`${command} ${args.join(' ')} failed:\n${stdout ?? ''}${stderr ?? ''}`, {
      cause: error,
    })
  }
}

async function packCheckout(directory: string) {
  await mkdir(directory)
  await run('pnpm', ['build'], root)
  await run('pnpm', ['pack', '--pack-destination', directory], root)
  const entries = await readdir(directory)
  const archives = entries.filter((entry) => entry.endsWith('.tgz'))
  if (archives.length !== 1) {
    throw new Error(`Expected one tarball in ${directory}; found ${archives.length}`)
  }
  return join(directory, archives[0])
}

const { version, packageManager } = JSON.parse(
  await readFile(join(root, 'package.json'), 'utf8')
) as { version: string; packageManager: string }
const tempRoot = await mkdtemp(join(tmpdir(), 'lucid-scoped-models-consumer-'))
try {
  const supplied = options.get('package')
  const tarball =
    candidate?.path ??
    (supplied ? resolve(root, supplied) : await packCheckout(join(tempRoot, 'pack')))

  for (const selected of profiles) {
    const appDir = join(tempRoot, selected)
    await cp(fixture, appDir, { recursive: true })
    const manifestPath = join(appDir, 'package.json')
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as {
      packageManager?: string
      dependencies: Record<string, string>
      devDependencies: Record<string, string>
    }
    manifest.packageManager = packageManager
    if (selected === 'floor') {
      Object.assign(manifest.dependencies, floor.dependencies)
      Object.assign(manifest.devDependencies, floor.devDependencies)
    }
    manifest.dependencies[packageName] = `file:${tarball}`
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

    await run('pnpm', ['install', '--no-frozen-lockfile', '--strict-peer-dependencies'], appDir)
    await run('pnpm', ['exec', 'tsc', '--noEmit'], appDir)
    await run('pnpm', ['smoke'], appDir)
    if (candidate) {
      const installed = join(appDir, 'node_modules', packageName)
      await writeSuiteEvidence(candidate, installed, selected, database)
    }
    console.log(`Consumer check passed for ${packageName}@${version} (${selected}, ${database})`)
  }
} finally {
  await rm(tempRoot, { recursive: true, force: true })
}
