import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outfile = path.resolve(projectRoot, 'dist/provider-tests/verify-provider.cjs')

await build({
  entryPoints: [path.join(projectRoot, 'src/test/verify-provider.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  outfile,
  alias: {
    vscode: path.join(projectRoot, 'src/test/vscode-stub.ts'),
  },
  logLevel: 'warning',
})

const result = spawnSync(process.execPath, [outfile], { stdio: 'inherit' })
process.exit(result.status ?? 1)
