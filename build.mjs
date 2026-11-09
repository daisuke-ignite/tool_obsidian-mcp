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
  // native modules & heavy deps are external
  packages: 'external'
})

console.log('Build complete: dist/index.js')
