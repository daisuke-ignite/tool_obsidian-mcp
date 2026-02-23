# tool_obsidian-mcp

ObsidianをAIエージェントの長期記憶として使うMCPサーバー。

## ツール一覧

| ツール名 | 説明 |
|---------|------|
| `search_notes` | Obsidian CLIで全文検索 |
| `read_note` | ノートの内容を返す |
| `write_note` | ノートを作成・上書き |
| `append_to_note` | ノートに追記 |
| `list_notes` | フォルダ内のノート一覧 |

## セットアップ

```bash
npm install
npm run build
```

## Claude Codeへの登録

`~/.claude/settings.json` に以下を追加：

```json
{
  "mcpServers": {
    "obsidian-memory": {
      "command": "node",
      "args": ["/Users/das/Documents/dev/tool_obsidian-mcp/dist/index.js"],
      "env": {
        "OBSIDIAN_VAULT": "/Users/das/Documents/mac-obsidian"
      }
    }
  }
}
```

## 環境変数

| 変数名 | デフォルト値 | 説明 |
|--------|------------|------|
| `OBSIDIAN_VAULT` | `/Users/das/Documents/mac-obsidian` | ObsidianのVaultパス |
