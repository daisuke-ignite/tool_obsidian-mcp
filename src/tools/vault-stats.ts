import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { getDb } from '../db/database.js'

export function registerVaultStatsTool(server: McpServer): void {
  server.registerTool(
    'vault_stats',
    {
      title: 'Vault Statistics',
      description: 'Vaultのインデックス統計を表示。ノート総数、フォルダ別件数、タグ分布など。',
      inputSchema: z.object({})
    },
    async () => {
      try {
        const db = getDb()

        const totalNotes = (db.prepare('SELECT COUNT(*) as count FROM notes').get() as { count: number }).count
        const totalWords = (db.prepare('SELECT SUM(word_count) as total FROM notes').get() as { total: number }).total

        const folderStats = db.prepare(`
          SELECT folder, COUNT(*) as count
          FROM notes
          GROUP BY folder
          ORDER BY count DESC
          LIMIT 20
        `).all() as { folder: string; count: number }[]

        const clientStats = db.prepare(`
          SELECT client, COUNT(*) as count
          FROM notes
          WHERE client IS NOT NULL
          GROUP BY client
          ORDER BY count DESC
          LIMIT 15
        `).all() as { client: string; count: number }[]

        const recentNotes = db.prepare(`
          SELECT path, title, file_modified
          FROM notes
          ORDER BY file_modified DESC
          LIMIT 5
        `).all() as { path: string; title: string; file_modified: number }[]

        const orphanCount = (db.prepare('SELECT COUNT(*) as count FROM notes WHERE incoming_link_count = 0').get() as { count: number }).count

        let text = `## Vault統計\n\n`
        text += `- **ノート総数**: ${totalNotes}\n`
        text += `- **総語数**: ${totalWords?.toLocaleString() ?? 0}\n`
        text += `- **孤立ノート**: ${orphanCount}\n\n`

        text += `### フォルダ別\n`
        text += folderStats.map(f => `- ${f.folder || '(root)'}: ${f.count}件`).join('\n')

        if (clientStats.length > 0) {
          text += `\n\n### クライアント別\n`
          text += clientStats.map(c => `- ${c.client}: ${c.count}件`).join('\n')
        }

        text += `\n\n### 最近更新されたノート\n`
        text += recentNotes.map(n => {
          const date = new Date(n.file_modified).toISOString().split('T')[0]
          return `- ${n.title} (${date})`
        }).join('\n')

        return { content: [{ type: 'text' as const, text }] }
      } catch (error) {
        return {
          content: [{ type: 'text' as const, text: `統計取得エラー: ${error instanceof Error ? error.message : 'Unknown error'}` }],
          isError: true
        }
      }
    }
  )
}
