import { build } from 'esbuild'
import { mkdirSync } from 'fs'

mkdirSync('dist', { recursive: true })

await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node18',
  outfile: 'dist/index.js',
  format: 'cjs',
  // @modelcontextprotocol/sdk はバンドルに含める（ESMのため）
  // node_modules の他パッケージは external にする
  packages: 'external'
})

console.log('Build complete: dist/index.js')
