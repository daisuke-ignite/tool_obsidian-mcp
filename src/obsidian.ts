import { execFile } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)

const OBS = '/Applications/Obsidian.app/Contents/MacOS/Obsidian'
export const VAULT = process.env['OBSIDIAN_VAULT'] ?? '/Users/das/Documents/mac-obsidian'

export interface SearchResult {
  file: string
  matches: string[]
}

export async function obsidianSearch(query: string, limit = 20): Promise<SearchResult[]> {
  try {
    const { stdout } = await execFileAsync(OBS, [
      `vault=${getVaultName()}`,
      'search',
      `query=${query}`,
      `limit=${limit}`
    ], { timeout: 10000 })
    return parseSearchResults(stdout)
  } catch (error) {
    // Obsidianが起動していない場合や検索結果なしの場合
    const stderr = (error as NodeJS.ErrnoException & { stderr?: string }).stderr ?? ''
    if (stderr.includes('No matches') || (error as NodeJS.ErrnoException).code === 1) {
      return []
    }
    throw error
  }
}

export async function obsidianListFiles(folder: string): Promise<string[]> {
  try {
    const { stdout } = await execFileAsync(OBS, [
      `vault=${getVaultName()}`,
      'files',
      `folder=${folder}`
    ], { timeout: 10000 })
    return stdout.trim().split('\n').filter(Boolean)
  } catch {
    return []
  }
}

function getVaultName(): string {
  // vaultパスの末尾ディレクトリ名がvault名
  const parts = VAULT.split('/')
  return parts[parts.length - 1] ?? 'mac-obsidian'
}

function parseSearchResults(stdout: string): SearchResult[] {
  if (!stdout.trim()) return []
  const lines = stdout.trim().split('\n')
  const results: SearchResult[] = []
  let current: SearchResult | null = null

  for (const line of lines) {
    // ファイルパス行（インデントなし）
    if (!line.startsWith(' ') && !line.startsWith('\t') && line.trim()) {
      if (current) results.push(current)
      current = { file: line.trim(), matches: [] }
    } else if (current && line.trim()) {
      current.matches.push(line.trim())
    }
  }
  if (current) results.push(current)
  return results
}
