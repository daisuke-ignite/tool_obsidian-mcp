import chokidar from 'chokidar'
import { indexFile } from './indexer.js'
import { VAULT } from '../obsidian.js'
import path from 'path'

let watcher: chokidar.FSWatcher | null = null

export function startWatcher(vaultPath: string = VAULT): void {
  if (watcher) return

  const watchPath = path.join(vaultPath, '**/*.md')

  watcher = chokidar.watch(watchPath, {
    ignored: [
      '**/node_modules/**',
      '**/.obsidian/**',
      '**/.git/**',
      '**/.trash/**'
    ],
    ignoreInitial: true,
    awaitWriteFinish: {
      stabilityThreshold: 500,
      pollInterval: 100
    }
  })

  const handleChange = (filePath: string) => {
    try {
      indexFile(filePath, vaultPath)
      console.log(`[vault-db] Updated: ${path.relative(vaultPath, filePath)}`)
    } catch (err) {
      console.log(`[vault-db] Error indexing ${filePath}: ${err}`)
    }
  }

  watcher.on('add', handleChange)
  watcher.on('change', handleChange)
  watcher.on('unlink', (filePath) => {
    try {
      indexFile(filePath, vaultPath)
      console.log(`[vault-db] Removed: ${path.relative(vaultPath, filePath)}`)
    } catch (err) {
      console.log(`[vault-db] Error removing ${filePath}: ${err}`)
    }
  })

  console.log(`[vault-db] Watching for changes in: ${vaultPath}`)
}

export function stopWatcher(): void {
  if (watcher) {
    watcher.close()
    watcher = null
  }
}
