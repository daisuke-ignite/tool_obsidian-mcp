import BetterSqlite3 from 'better-sqlite3'
import type Database from 'better-sqlite3'
import { initSchema, initVecSchema } from './schema.js'
import { VAULT } from '../obsidian.js'
import path from 'path'

const DB_FILENAME = '.vault-index.db'

let db: Database.Database | null = null
let vecEnabled = false

export function getDb(): Database.Database {
  if (!db) {
    const dbPath = path.join(VAULT, DB_FILENAME)
    db = new BetterSqlite3(dbPath)

    // Performance settings
    db.pragma('journal_mode = WAL')
    db.pragma('synchronous = NORMAL')
    db.pragma('cache_size = -64000') // 64MB
    db.pragma('temp_store = MEMORY')

    initSchema(db)

    // Try loading sqlite-vec extension
    try {
      const sqliteVec = require('sqlite-vec')
      sqliteVec.load(db)
      initVecSchema(db)
      vecEnabled = true
      console.log(`[vault-db] sqlite-vec extension loaded`)
    } catch (err) {
      console.log(`[vault-db] sqlite-vec not available, semantic search disabled: ${err}`)
    }

    console.log(`[vault-db] Opened database: ${dbPath}`)
  }
  return db
}

export function isVecEnabled(): boolean {
  return vecEnabled
}

export function closeDb(): void {
  if (db) {
    db.close()
    db = null
  }
}
