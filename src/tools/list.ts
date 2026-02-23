import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { obsidianListFiles } from '../obsidian.js'

export function registerListTool(server: McpServer): void {
  server.registerTool(
    'list_notes',
    {
      title: 'List Notes',
      description: 'Obsidian vaultの指定フォルダ内のノート一覧を返します。',
      inputSchema: z.object({
        folder: z.string().describe('フォルダパス（vault rootからの相対パス、例: "20_Fleeting"）')
      })
    },
    async ({ folder }) => {
      try {
        const files = await obsidianListFiles(folder)
        if (files.length === 0) {
          return {
            content: [{ type: 'text' as const, text: `フォルダ "${folder}" にノートはありません。` }]
          }
        }
        const text = files.map(f => `• ${f}`).join('\n')
        return {
          content: [{ type: 'text' as const, text: `📁 ${folder} (${files.length}件):\n\n${text}` }]
        }
      } catch (error) {
        return {
          content: [{
            type: 'text' as const,
            text: `一覧取得エラー: ${error instanceof Error ? error.message : 'Unknown error'}`
          }],
          isError: true
        }
      }
    }
  )
}
