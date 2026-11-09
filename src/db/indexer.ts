import fs from 'fs'
import path from 'path'
import { getDb, isVecEnabled } from './database.js'
import { parseFrontmatter } from '../utils/frontmatter.js'
import { extractWikiLinks } from '../utils/wikilinks.js'
import { VAULT } from '../obsidian.js'

const EXCLUDED_DIRS = new Set(['.obsidian', '.git', '.trash', 'node_modules', '.vault-index.db'])

// Embedding queue for background processing
const embeddingQueue: number[] = []
let embeddingRunning = false

export function indexAll(vaultPath: string = VAULT): { indexed: number; skipped: number } {
  const db = getDb()
  let indexed = 0
  let skipped = 0

  const existingPaths = new Set<string>()
  const rows = db.prepare('SELECT path, file_modified FROM notes').all() as { path: string; file_modified: number }[]
  const modifiedMap = new Map(rows.map(r => [r.path, r.file_modified]))

  const upsert = db.prepare(`
    INSERT INTO notes (path, title, folder, content, frontmatter, tags, client, project, status, outgoing_links, word_count, file_modified, indexed_at)
    VALUES (@path, @title, @folder, @content, @frontmatter, @tags, @client, @project, @status, @outgoing_links, @word_count, @file_modified, @indexed_at)
    ON CONFLICT(path) DO UPDATE SET
      title=@title, folder=@folder, content=@content, frontmatter=@frontmatter,
      tags=@tags, client=@client, project=@project, status=@status,
      outgoing_links=@outgoing_links, word_count=@word_count,
      file_modified=@file_modified, indexed_at=@indexed_at
  `)

  const insertMany = db.transaction((files: string[]) => {
    for (const filePath of files) {
      const relativePath = path.relative(vaultPath, filePath)
      existingPaths.add(relativePath)

      const stat = fs.statSync(filePath)
      const mtimeMs = Math.floor(stat.mtimeMs)

      // Skip if not modified
      if (modifiedMap.get(relativePath) === mtimeMs) {
        skipped++
        continue
      }

      const content = fs.readFileSync(filePath, 'utf-8')
      const meta = parseFrontmatter(content, filePath)
      const links = extractWikiLinks(content)
      const folder = path.dirname(relativePath)
      const wordCount = content.replace(/\s+/g, ' ').trim().split(' ').length

      upsert.run({
        path: relativePath,
        title: meta.title,
        folder: folder === '.' ? '' : folder,
        content,
        frontmatter: meta.frontmatterRaw,
        tags: meta.tags.length > 0 ? meta.tags.join(',') : null,
        client: meta.client ?? inferClient(relativePath),
        project: meta.project ?? null,
        status: meta.status ?? null,
        outgoing_links: JSON.stringify(links),
        word_count: wordCount,
        file_modified: mtimeMs,
        indexed_at: Date.now()
      })
      indexed++
    }
  })

  const mdFiles = collectMdFiles(vaultPath)
  insertMany(mdFiles)

  // Remove deleted files
  const deletedPaths = [...modifiedMap.keys()].filter(p => !existingPaths.has(p))
  if (deletedPaths.length > 0) {
    const deleteStmt = db.prepare('DELETE FROM notes WHERE path = ?')
    const deleteMany = db.transaction((paths: string[]) => {
      for (const p of paths) deleteStmt.run(p)
    })
    deleteMany(deletedPaths)
    console.log(`[vault-db] Removed ${deletedPaths.length} deleted files`)
  }

  return { indexed, skipped }
}

export function indexFile(filePath: string, vaultPath: string = VAULT): void {
  const db = getDb()
  const relativePath = path.relative(vaultPath, filePath)

  if (!fs.existsSync(filePath)) {
    db.prepare('DELETE FROM notes WHERE path = ?').run(relativePath)
    console.log(`[vault-db] Removed: ${relativePath}`)
    return
  }

  const stat = fs.statSync(filePath)
  const content = fs.readFileSync(filePath, 'utf-8')
  const meta = parseFrontmatter(content, filePath)
  const links = extractWikiLinks(content)
  const folder = path.dirname(relativePath)
  const wordCount = content.replace(/\s+/g, ' ').trim().split(' ').length

  db.prepare(`
    INSERT INTO notes (path, title, folder, content, frontmatter, tags, client, project, status, outgoing_links, word_count, file_modified, indexed_at)
    VALUES (@path, @title, @folder, @content, @frontmatter, @tags, @client, @project, @status, @outgoing_links, @word_count, @file_modified, @indexed_at)
    ON CONFLICT(path) DO UPDATE SET
      title=@title, folder=@folder, content=@content, frontmatter=@frontmatter,
      tags=@tags, client=@client, project=@project, status=@status,
      outgoing_links=@outgoing_links, word_count=@word_count,
      file_modified=@file_modified, indexed_at=@indexed_at
  `).run({
    path: relativePath,
    title: meta.title,
    folder: folder === '.' ? '' : folder,
    content,
    frontmatter: meta.frontmatterRaw,
    tags: meta.tags.length > 0 ? meta.tags.join(',') : null,
    client: meta.client ?? inferClient(relativePath),
    project: meta.project ?? null,
    status: meta.status ?? null,
    outgoing_links: JSON.stringify(links),
    word_count: wordCount,
    file_modified: Math.floor(stat.mtimeMs),
    indexed_at: Date.now()
  })
}

function collectMdFiles(dir: string): string[] {
  const files: string[] = []
  const entries = fs.readdirSync(dir, { withFileTypes: true })

  for (const entry of entries) {
    if (EXCLUDED_DIRS.has(entry.name)) continue
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...collectMdFiles(fullPath))
    } else if (entry.name.endsWith('.md')) {
      files.push(fullPath)
    }
  }
  return files
}

function inferClient(relativePath: string): string | null {
  // 20_Fleeting/ClientName/... → ClientName
  const parts = relativePath.split('/')
  if (parts.length >= 3 && parts[0] === '20_Fleeting') {
    return parts[1] ?? null
  }
  return null
}

export async function processEmbeddingQueue(): Promise<void> {
  if (!isVecEnabled() || embeddingRunning) return

  const db = getDb()

  // Find notes without embeddings
  const unembedded = db.prepare(`
    SELECT n.id, n.title, n.content
    FROM notes n
    LEFT JOIN note_embeddings e ON e.note_id = n.id
    WHERE e.note_id IS NULL
  `).all() as { id: number; title: string; content: string }[]

  if (unembedded.length === 0) return

  embeddingRunning = true
  console.log(`[vault-db] Generating embeddings for ${unembedded.length} notes...`)

  try {
    const { generateEmbedding } = await import('./embedder.js')
    const deleteEmb = db.prepare('DELETE FROM note_embeddings WHERE note_id = CAST(? AS INT)')
    const insertEmb = db.prepare('INSERT INTO note_embeddings (note_id, embedding) VALUES (CAST(? AS INT), ?)')

    let processed = 0
    for (const note of unembedded) {
      try {
        const text = `${note.title}\n${note.content.slice(0, 1000)}`
        const embedding = await generateEmbedding(text)
        deleteEmb.run(note.id)
        insertEmb.run(note.id, Buffer.from(embedding.buffer))
        processed++
        if (processed % 100 === 0) {
          console.log(`[vault-db] Embeddings: ${processed}/${unembedded.length}`)
        }
      } catch (err) {
        console.log(`[vault-db] Embedding error for note ${note.id}: ${err}`)
      }
    }
    console.log(`[vault-db] Embeddings complete: ${processed}/${unembedded.length}`)
  } catch (err) {
    console.log(`[vault-db] Embedding pipeline error: ${err}`)
  } finally {
    embeddingRunning = false
  }
}

export function updateBacklinkCounts(vaultPath: string = VAULT): void {
  const db = getDb()

  // Reset all counts
  db.prepare('UPDATE notes SET incoming_link_count = 0').run()

  // Count incoming links
  const allNotes = db.prepare('SELECT path, outgoing_links FROM notes').all() as { path: string; outgoing_links: string }[]
  const titleToPath = new Map<string, string>()
  for (const note of allNotes) {
    const title = path.basename(note.path, '.md')
    titleToPath.set(title, note.path)
  }

  const linkCounts = new Map<string, number>()
  for (const note of allNotes) {
    const links: string[] = JSON.parse(note.outgoing_links || '[]')
    for (const link of links) {
      const targetPath = titleToPath.get(link)
      if (targetPath) {
        linkCounts.set(targetPath, (linkCounts.get(targetPath) ?? 0) + 1)
      }
    }
  }

  const updateStmt = db.prepare('UPDATE notes SET incoming_link_count = ? WHERE path = ?')
  const updateMany = db.transaction(() => {
    for (const [notePath, count] of linkCounts) {
      updateStmt.run(count, notePath)
    }
  })
  updateMany()
}
