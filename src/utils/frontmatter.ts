import matter from 'gray-matter'

export interface NoteMeta {
  title: string
  tags: string[]
  client?: string
  project?: string
  status?: string
  frontmatterRaw: string | null
}

export function parseFrontmatter(content: string, filePath: string): NoteMeta {
  const fileName = filePath.split('/').pop()?.replace(/\.md$/, '') ?? ''

  try {
    const { data } = matter(content)
    const tags = extractTags(data, content)
    return {
      title: toStringOrDefault(data['title'], fileName),
      tags,
      client: toStringOrUndefined(data['client']),
      project: toStringOrUndefined(data['project']),
      status: toStringOrUndefined(data['status']),
      frontmatterRaw: Object.keys(data).length > 0 ? JSON.stringify(data) : null
    }
  } catch {
    return {
      title: fileName,
      tags: extractInlineTags(content),
      frontmatterRaw: null
    }
  }
}

function toStringOrDefault(val: unknown, fallback: string): string {
  if (val == null) return fallback
  if (typeof val === 'string') return val
  if (Array.isArray(val)) return val.map(String).join(', ')
  return String(val)
}

function toStringOrUndefined(val: unknown): string | undefined {
  if (val == null) return undefined
  if (typeof val === 'string') return val
  if (Array.isArray(val)) return val.map(String).join(', ')
  return String(val)
}

function extractTags(data: Record<string, unknown>, content: string): string[] {
  const tags = new Set<string>()

  // frontmatter tags
  const fmTags = data['tags']
  if (Array.isArray(fmTags)) {
    fmTags.forEach(t => tags.add(String(t)))
  } else if (typeof fmTags === 'string') {
    fmTags.split(',').map(t => t.trim()).filter(Boolean).forEach(t => tags.add(t))
  }

  // inline #tags
  for (const tag of extractInlineTags(content)) {
    tags.add(tag)
  }

  return [...tags]
}

function extractInlineTags(content: string): string[] {
  const tagRegex = /(?:^|\s)#([a-zA-Z\u3040-\u9FFF][\w\u3040-\u9FFF/]*)/g
  const tags: string[] = []
  let match
  while ((match = tagRegex.exec(content)) !== null) {
    tags.push(match[1]!)
  }
  return tags
}
