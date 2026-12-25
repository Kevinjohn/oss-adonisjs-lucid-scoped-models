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

const execFileAsync = promisify(execFile)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const fixture = join(root, 'tests/fixtures/release_consumer')
const packageName = '@kevinjohn/adonisjs-lucid-scoped-models'

async function run(command: string, args: string[], cwd: string) {
  const { stdout, stderr } = await execFileAsync(command, args, {
    cwd,
    env: { ...process.env, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' },
  })
  return { stdout, stderr }
}

let tempRoot = ''
try {
  const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as {
    name: string
    version: string
    packageManager: string
  }

  tempRoot = await mkdtemp(join(tmpdir(), 'lucid-scoped-models-consumer-'))
  const packDir = join(tempRoot, 'pack')
  const appDir = join(tempRoot, 'app')
  await mkdir(packDir, { recursive: true })
  await mkdir(appDir, { recursive: true })

  await run('pnpm', ['build'], root)
  await run('pnpm', ['pack', '--pack-destination', packDir], root)
  const entries = await readdir(packDir)
  const archives = entries.filter((entry) => entry.endsWith('.tgz'))
  if (archives.length !== 1) {
    throw new Error(`Expected one tarball in ${packDir}; found ${archives.length}`)
  }
  const tarball = join(packDir, archives[0])

  for (const file of ['package.json', 'pnpm-workspace.yaml', 'tsconfig.json', 'smoke.ts']) {
    await cp(join(fixture, file), join(appDir, file))
  }

  const consumerManifestPath = join(appDir, 'package.json')
  const consumerManifest = JSON.parse(await readFile(consumerManifestPath, 'utf8')) as {
    packageManager?: string
    dependencies: Record<string, string>
  }
  consumerManifest.packageManager = manifest.packageManager
  consumerManifest.dependencies[packageName] = `file:${tarball}`
  await writeFile(consumerManifestPath, `${JSON.stringify(consumerManifest, null, 2)}\n`)

  await run('pnpm', ['install', '--no-frozen-lockfile'], appDir)
  await run('pnpm', ['exec', 'tsc', '--noEmit'], appDir)
  await run('pnpm', ['smoke'], appDir)
  console.log(`Consumer smoke test passed for ${manifest.name}@${manifest.version}`)
} finally {
  if (tempRoot) {
    await rm(tempRoot, { recursive: true, force: true })
  }
}
