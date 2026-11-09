import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { getDb } from '../db/database.js'

export function registerFindNotesTool(server: McpServer): void {
  server.registerTool(
    'find_notes',
    {
      title: 'Find Notes',
      description: '構造化クエリでノートを検索。フォルダ、クライアント、タグ、更新日時でフィルタリング可能。',
      inputSchema: z.object({
        folder: z.string().optional().describe('フォルダで絞り込み（例: 20_Fleeting）'),
        client: z.string().optional().describe('クライアント名で絞り込み'),
        tags: z.string().optional().describe('タグで絞り込み（カンマ区切りでAND検索）'),
        modified_after: z.string().optional().describe('この日時以降に更新されたノート（ISO 8601形式、例: 2026-03-01）'),
        sort: z.enum(['modified', 'title', 'word_count', 'links']).optional().describe('ソート順（デフォルト: modified）'),
        limit: z.number().optional().describe('最大結果数（デフォルト: 20）')
      })
    },
    async ({ folder, client, tags, modified_after, sort, limit }) => {
      try {
        const db = getDb()
        const maxResults = limit ?? 20

        let sql = 'SELECT path, title, folder, tags, client, word_count, incoming_link_count, file_modified FROM notes WHERE 1=1'
        const params: Record<string, string | number> = {}

        if (folder) {
          sql += ` AND folder LIKE @folder`
          params['folder'] = `${folder}%`
        }
        if (client) {
          sql += ` AND client = @client`
          params['client'] = client
        }
        if (tags) {
          const tagList = tags.split(',').map(t => t.trim())
          tagList.forEach((tag, i) => {
            sql += ` AND tags LIKE @tag${i}`
            params[`tag${i}`] = `%${tag}%`
          })
        }
        if (modified_after) {
          const ts = new Date(modified_after).getTime()
          sql += ` AND file_modified >= @modified_after`
          params['modified_after'] = ts
        }

        const sortMap: Record<string, string> = {
          modified: 'file_modified DESC',
          title: 'title ASC',
          word_count: 'word_count DESC',
          links: 'incoming_link_count DESC'
        }
        sql += ` ORDER BY ${sortMap[sort ?? 'modified']}`
        sql += ` LIMIT @limit`
        params['limit'] = maxResults

        const results = db.prepare(sql).all(params) as {
          path: string; title: string; folder: string; tags: string | null
          client: string | null; word_count: number; incoming_link_count: number
          file_modified: number
        }[]

        if (results.length === 0) {
          return { content: [{ type: 'text' as const, text: '条件に一致するノートはありませんでした。' }] }
        }

        const text = results.map((r, i) => {
          const date = new Date(r.file_modified).toISOString().split('T')[0]
          const tags = r.tags ? ` [${r.tags}]` : ''
          const client = r.client ? ` 👤${r.client}` : ''
          return `${i + 1}. **${r.title}**\n   📁 ${r.path}${tags}${client}\n   📝 ${r.word_count}語 | 🔗 ${r.incoming_link_count}被リンク | 📅 ${date}`
        }).join('\n\n')

        return {
          content: [{ type: 'text' as const, text: `検索結果 (${results.length}件):\n\n${text}` }]
        }
      } catch (error) {
        return {
          content: [{ type: 'text' as const, text: `検索エラー: ${error instanceof Error ? error.message : 'Unknown error'}` }],
          isError: true
        }
      }
    }
  )
}
