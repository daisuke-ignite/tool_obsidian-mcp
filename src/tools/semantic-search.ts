import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { getDb, isVecEnabled } from '../db/database.js'
import { isEmbedderReady } from '../db/embedder.js'

export function registerSemanticSearchTool(server: McpServer): void {
  server.registerTool(
    'semantic_search',
    {
      title: 'Semantic Search',
      description: 'ベクトル類似検索でノートを検索。キーワードが一致しなくても意味的に関連するノートを見つけます。日本語・英語対応。初回起動時はモデルロード中のため使用不可（search_vaultを使用してください）。',
      inputSchema: z.object({
        query: z.string().describe('検索クエリ（自然言語）'),
        folder: z.string().optional().describe('フォルダで絞り込み'),
        limit: z.number().optional().describe('最大結果数（デフォルト: 10）')
      })
    },
    async ({ query, folder, limit }) => {
      if (!isVecEnabled()) {
        return {
          content: [{ type: 'text' as const, text: 'セマンティック検索は現在無効です（sqlite-vec未ロード）。search_vault（FTS検索）をお使いください。' }]
        }
      }

      // モデル未ロード時は即座にフォールバック案内（数分間ブロックしない）
      if (!isEmbedderReady()) {
        const db = getDb()
        const embCount = (db.prepare('SELECT COUNT(*) as c FROM note_embeddings').get() as { c: number }).c
        return {
          content: [{ type: 'text' as const, text: `セマンティック検索のモデルがまだロード中です（embedding済: ${embCount}件）。代わりに search_vault（FTS全文検索）をお使いください。バックグラウンドで準備が進行中です。` }]
        }
      }

      try {
        const { generateQueryEmbedding } = await import('../db/embedder.js')
        const db = getDb()
        const maxResults = limit ?? 10

        const queryEmbedding = await generateQueryEmbedding(query)
        const embeddingBuffer = Buffer.from(queryEmbedding.buffer)

        let sql = `
          SELECT n.path, n.title, n.folder, n.tags, n.word_count,
                 e.distance
          FROM note_embeddings e
          JOIN notes n ON n.id = e.note_id
        `

        if (folder) {
          sql += ` WHERE n.folder LIKE ?`
        }

        sql += ` ORDER BY e.distance ASC LIMIT ?`

        // Use vec_search for similarity
        const searchSql = `
          SELECT n.path, n.title, n.folder, n.tags, n.word_count,
                 vec_distance_cosine(e.embedding, ?) as distance
          FROM note_embeddings e
          JOIN notes n ON n.id = e.note_id
          ${folder ? 'WHERE n.folder LIKE ?' : ''}
          ORDER BY distance ASC
          LIMIT ?
        `

        const params: (Buffer | string | number)[] = [embeddingBuffer]
        if (folder) params.push(`${folder}%`)
        params.push(maxResults)

        const results = db.prepare(searchSql).all(...params) as {
          path: string; title: string; folder: string; tags: string | null
          word_count: number; distance: number
        }[]

        if (results.length === 0) {
          return { content: [{ type: 'text' as const, text: 'セマンティック検索結果はありませんでした。embeddingが未生成の可能性があります。' }] }
        }

        const text = results.map((r, i) => {
          const similarity = (1 - r.distance).toFixed(3)
          const tags = r.tags ? ` [${r.tags}]` : ''
          return `${i + 1}. **${r.title}** (類似度: ${similarity})\n   📁 ${r.path}${tags}`
        }).join('\n\n')

        return {
          content: [{ type: 'text' as const, text: `セマンティック検索結果 (${results.length}件):\n\n${text}` }]
        }
      } catch (error) {
        return {
          content: [{ type: 'text' as const, text: `セマンティック検索エラー: ${error instanceof Error ? error.message : 'Unknown error'}` }],
          isError: true
        }
      }
    }
  )
}
