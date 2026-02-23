import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { VAULT } from '../obsidian.js'

export function registerReadTool(server: McpServer): void {
  server.registerTool(
    'read_note',
    {
      title: 'Read Note',
      description: 'Obsidian vaultのノートの内容を返します。pathはvault rootからの相対パス（例: "20_Fleeting/note.md"）。',
      inputSchema: z.object({
        path: z.string().describe('ノートのパス（vault rootからの相対パス）')
      })
    },
    async ({ path }) => {
      try {
        const fullPath = join(VAULT, path)
        const content = await readFile(fullPath, 'utf-8')
        return {
          content: [{ type: 'text' as const, text: content }]
        }
      } catch (error) {
        const isNotFound = (error as NodeJS.ErrnoException).code === 'ENOENT'
        return {
          content: [{
            type: 'text' as const,
            text: isNotFound
              ? `ノートが見つかりません: ${path}`
              : `読み込みエラー: ${error instanceof Error ? error.message : 'Unknown error'}`
          }],
          isError: true
        }
      }
    }
  )
}
