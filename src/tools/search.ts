import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { obsidianSearch } from '../obsidian.js'

export function registerSearchTool(server: McpServer): void {
  server.registerTool(
    'search_notes',
    {
      title: 'Search Notes',
      description: 'Obsidian vaultで全文検索を実行します。キーワードに関連するノートとマッチした行を返します。',
      inputSchema: z.object({
        query: z.string().describe('検索クエリ文字列'),
        limit: z.number().optional().describe('最大結果数（デフォルト: 20）')
      })
    },
    async ({ query, limit }) => {
      try {
        const results = await obsidianSearch(query, limit ?? 20)
        if (results.length === 0) {
          return {
            content: [{ type: 'text' as const, text: `"${query}" の検索結果はありませんでした。` }]
          }
        }
        const text = results.map(r => {
          const matchLines = r.matches.length > 0 ? '\n  ' + r.matches.join('\n  ') : ''
          return `📄 ${r.file}${matchLines}`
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
