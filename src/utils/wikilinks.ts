export function extractWikiLinks(content: string): string[] {
  const linkRegex = /\[\[([^\]|#]+)(?:[|#][^\]]*)?]]/g
  const links: string[] = []
  let match
  while ((match = linkRegex.exec(content)) !== null) {
    links.push(match[1]!.trim())
  }
  return [...new Set(links)]
}
