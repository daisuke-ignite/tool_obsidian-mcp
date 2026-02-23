import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

import { registerSearchTool } from './tools/search.js'
import { registerReadTool } from './tools/read.js'
import { registerWriteTool } from './tools/write.js'
import { registerAppendTool } from './tools/append.js'
import { registerListTool } from './tools/list.js'

// stdioトランスポートはstdoutをプロトコル通信に使うため、
// console.logがstdoutに出るとMCPクライアントが壊れる
console.log = (...args) => {
  process.stderr.write(args.map(a => String(a)).join(' ') + '\n')
}

const SERVER_NAME = 'obsidian-memory'
const SERVER_VERSION = '1.0.0'

async function main() {
  const server = new McpServer(
    {
      name: SERVER_NAME,
      version: SERVER_VERSION
    },
    {
      capabilities: {
        tools: {}
      }
    }
  )

  // ツール登録
  registerSearchTool(server)
  registerReadTool(server)
  registerWriteTool(server)
  registerAppendTool(server)
  registerListTool(server)

  // stdioトランスポートで起動
  const transport = new StdioServerTransport()
  await server.connect(transport)

  console.log(`[${SERVER_NAME}] MCP Server v${SERVER_VERSION} started`)
  console.log(`[${SERVER_NAME}] Vault: ${process.env['OBSIDIAN_VAULT'] ?? '/Users/das/Documents/mac-obsidian'}`)
}

main().catch(error => {
  process.stderr.write(`Fatal error: ${error}\n`)
  process.exit(1)
})
