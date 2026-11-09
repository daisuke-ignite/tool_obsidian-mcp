import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { getDb } from '../db/database.js'

export function registerSearchVaultTool(server: McpServer): void {
  server.registerTool(
    'search_vault',
    {
      title: 'Search Vault (FTS)',
      description: 'SQLite FTS5による全文検索。Obsidian CLI不要で高速にVault内を検索します。日本語・英語対応。',
      inputSchema: z.object({
        query: z.string().describe('検索クエリ文字列'),
        folder: z.string().optional().describe('フォルダで絞り込み（例: 20_Fleeting）'),
        client: z.string().optional().describe('クライアント名で絞り込み'),
        limit: z.number().optional().describe('最大結果数（デフォルト: 20）')
      })
    },
    async ({ query, folder, client, limit }) => {
      try {
        const db = getDb()
        const maxResults = limit ?? 20

        let sql = `
          SELECT n.path, n.title, n.folder, n.tags, n.word_count,
                 snippet(notes_fts, 1, '>>>', '<<<', '...', 40) as snippet
          FROM notes_fts fts
          JOIN notes n ON n.id = fts.rowid
          WHERE notes_fts MATCH @query
        `
        const params: Record<string, string | number> = { query: `"${query}"` }

        if (folder) {
          sql += ` AND n.folder LIKE @folder`
          params['folder'] = `${folder}%`
        }
        if (client) {
          sql += ` AND n.client = @client`
          params['client'] = client
        }

        sql += ` ORDER BY rank LIMIT @limit`
        params['limit'] = maxResults

        const results = db.prepare(sql).all(params) as {
          path: string; title: string; folder: string; tags: string | null
          word_count: number; snippet: string
        }[]

        if (results.length === 0) {
          return { content: [{ type: 'text' as const, text: `"${query}" の検索結果はありませんでした。` }] }
        }

        const text = results.map((r, i) => {
          const tags = r.tags ? ` [${r.tags}]` : ''
          return `${i + 1}. **${r.title}**\n   📁 ${r.path}${tags}\n   ${r.snippet}`
        }).join('\n\n')

        return {
          content: [{ type: 'text' as const, text: `検索結果 (${results.length}件):\n\n${text}` }]
        }
      } catch (error) {
        return {
          content: [{ type: 'text' as const, text: `FTS検索エラー: ${error instanceof Error ? error.message : 'Unknown error'}` }],
          isError: true
        }
      }
    }
  )
}
