import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { appendFile, mkdir } from 'fs/promises'
import { join, dirname } from 'path'
import { VAULT } from '../obsidian.js'

export function registerAppendTool(server: McpServer): void {
  server.registerTool(
    'append_to_note',
    {
      title: 'Append to Note',
      description: 'Obsidian vaultの既存ノートに内容を追記します。ノートが存在しない場合は新規作成します。',
      inputSchema: z.object({
        path: z.string().describe('ノートのパス（vault rootからの相対パス）'),
        content: z.string().describe('追記する内容')
      })
    },
    async ({ path, content }) => {
      try {
        const fullPath = join(VAULT, path)
        await mkdir(dirname(fullPath), { recursive: true })
        // 末尾に改行を追加してから追記
        const appendContent = content.endsWith('\n') ? content : content + '\n'
        await appendFile(fullPath, appendContent, 'utf-8')
        return {
          content: [{ type: 'text' as const, text: `✅ ノートに追記しました: ${path}` }]
        }
      } catch (error) {
        return {
          content: [{
            type: 'text' as const,
            text: `追記エラー: ${error instanceof Error ? error.message : 'Unknown error'}`
          }],
          isError: true
        }
      }
    }
  )
}
