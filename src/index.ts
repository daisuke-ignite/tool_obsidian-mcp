import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

import { registerSearchTool } from './tools/search.js'
import { registerReadTool } from './tools/read.js'
import { registerWriteTool } from './tools/write.js'
import { registerAppendTool } from './tools/append.js'
import { registerListTool } from './tools/list.js'
import { registerSearchVaultTool } from './tools/search-vault.js'
import { registerFindNotesTool } from './tools/find-notes.js'
import { registerVaultStatsTool } from './tools/vault-stats.js'
import { registerSemanticSearchTool } from './tools/semantic-search.js'

import { getDb, closeDb } from './db/database.js'
import { indexAll, updateBacklinkCounts, processEmbeddingQueue } from './db/indexer.js'
import { startWatcher, stopWatcher } from './db/watcher.js'
import { VAULT } from './obsidian.js'

// stdioトランスポートはstdoutをプロトコル通信に使うため、
// console.logがstdoutに出るとMCPクライアントが壊れる
console.log = (...args) => {
  process.stderr.write(args.map(a => String(a)).join(' ') + '\n')
}

const SERVER_NAME = 'obsidian-memory'
const SERVER_VERSION = '2.0.0'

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

  // 既存ツール登録
  registerSearchTool(server)
  registerReadTool(server)
  registerWriteTool(server)
  registerAppendTool(server)
  registerListTool(server)

  // 新ツール登録
  registerSearchVaultTool(server)
  registerFindNotesTool(server)
  registerVaultStatsTool(server)
  registerSemanticSearchTool(server)

  // stdioトランスポートで起動（ハンドシェイクを最優先）
  const transport = new StdioServerTransport()
  await server.connect(transport)

  console.log(`[${SERVER_NAME}] MCP Server v${SERVER_VERSION} started`)
  console.log(`[${SERVER_NAME}] Vault: ${VAULT}`)

  // DB初期化 + バックグラウンドインデックス（ハンドシェイク完了後に実行）
  try {
    getDb()
    console.log(`[${SERVER_NAME}] Database initialized`)

    // MCPハンドシェイク完了を待ってからインデックス構築
    setTimeout(() => {
      try {
        const { indexed, skipped } = indexAll(VAULT)
        console.log(`[${SERVER_NAME}] Indexed: ${indexed} files, Skipped: ${skipped} (unchanged)`)

        updateBacklinkCounts(VAULT)
        console.log(`[${SERVER_NAME}] Backlink counts updated`)

        // バックグラウンドでembedding生成
        processEmbeddingQueue().catch(err => {
          console.log(`[${SERVER_NAME}] Embedding queue error: ${err}`)
        })
      } catch (err) {
        console.log(`[${SERVER_NAME}] Indexing error: ${err}`)
      }
    }, 3000)

    // ファイル監視開始
    startWatcher(VAULT)
  } catch (err) {
    console.log(`[${SERVER_NAME}] DB init error (non-fatal): ${err}`)
  }

  // Graceful shutdown
  process.on('SIGTERM', () => {
    stopWatcher()
    closeDb()
    process.exit(0)
  })
  process.on('SIGINT', () => {
    stopWatcher()
    closeDb()
    process.exit(0)
  })
}

main().catch(error => {
  process.stderr.write(`Fatal error: ${error}\n`)
  process.exit(1)
})
