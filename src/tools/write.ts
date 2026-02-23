import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { writeFile, mkdir } from 'fs/promises'
import { join, dirname } from 'path'
import { VAULT } from '../obsidian.js'

export function registerWriteTool(server: McpServer): void {
  server.registerTool(
    'write_note',
    {
      title: 'Write Note',
      description: 'Obsidian vaultにノートを作成または上書きします。存在しないフォルダは自動作成します。',
      inputSchema: z.object({
        path: z.string().describe('ノートのパス（vault rootからの相対パス、例: "20_Fleeting/note.md"）'),
        content: z.string().describe('ノートの内容（Markdown形式）')
      })
    },
    async ({ path, content }) => {
      try {
        const fullPath = join(VAULT, path)
        await mkdir(dirname(fullPath), { recursive: true })
        await writeFile(fullPath, content, 'utf-8')
        return {
          content: [{ type: 'text' as const, text: `✅ ノートを保存しました: ${path}` }]
        }
      } catch (error) {
        return {
          content: [{
            type: 'text' as const,
            text: `書き込みエラー: ${error instanceof Error ? error.message : 'Unknown error'}`
          }],
          isError: true
        }
      }
    }
  )
}
