// src/lib/count-stories/markdown.ts
//
// Minimal safe tokenizer for Count Stories body text: paragraphs, **bold**, and *italic* only.

export type InlineToken =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; text: string }
  | { kind: 'italic'; text: string }

export function parseStoryParagraphs(raw: string): InlineToken[][] {
  const paragraphs = raw
    .split(/\n\s*\n/)
    .map(p => p.trim())
    .filter(Boolean)

  return paragraphs.map(parseInlineTokens)
}

export function parseInlineTokens(paragraph: string): InlineToken[] {
  const tokens: InlineToken[] = []
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = re.exec(paragraph)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ kind: 'text', text: paragraph.slice(lastIndex, match.index) })
    }
    const raw = match[0]
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ kind: 'bold', text: raw.slice(2, -2) })
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push({ kind: 'italic', text: raw.slice(1, -1) })
    }
    lastIndex = re.lastIndex
  }

  if (lastIndex < paragraph.length) {
    tokens.push({ kind: 'text', text: paragraph.slice(lastIndex) })
  }

  return tokens.length > 0 ? tokens : [{ kind: 'text', text: paragraph }]
}
