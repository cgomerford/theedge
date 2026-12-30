'use client'

// src/components/admin/count-stories/exportPng.ts
//
// Exports a 1080x1350 Count Story page DOM node as a crisp 2160x2700 (2x) PNG via html-to-image.
// Waits for Inter font faces and all <img> elements inside the node before capture.

import { STORY_THEMES } from '@/lib/count-stories/theme'

async function waitForFontsAndImages(node: HTMLElement): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    const family = getComputedStyle(node).fontFamily
    await Promise.all(
      ['400 24px', '500 20px', '600 48px', '700 24px'].map(spec =>
        document.fonts.load(`${spec} ${family}`).catch(() => []),
      ),
    )
    await document.fonts.ready
  }

  const imgs = Array.from(node.querySelectorAll('img'))
  await Promise.all(
    imgs.map(async img => {
      if (!img.complete) {
        await new Promise<void>(resolve => {
          const done = () => resolve()
          img.addEventListener('load', done, { once: true })
          img.addEventListener('error', done, { once: true })
        })
      }
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => {})
      }
    }),
  )
}

export async function renderStoryPagePng(node: HTMLElement): Promise<string> {
  await waitForFontsAndImages(node)
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
  const { toPng } = await import('html-to-image')
  const theme = STORY_THEMES.clean
  return toPng(node, {
    width: theme.width,
    height: theme.height,
    pixelRatio: 2,
    backgroundColor: theme.bg,
    cacheBust: true,
  })
}

export function storyPngFileName(slug: string, pageIndex: number): string {
  const cleanSlug = slug.trim().replace(/[^a-z0-9-]+/gi, '-').replace(/^-+|-+$/g, '') || 'count-story'
  return `${cleanSlug}-${String(pageIndex + 1).padStart(2, '0')}.png`
}

export function triggerPngDownload(dataUrl: string, fileName: string): void {
  const link = document.createElement('a')
  link.href = dataUrl
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
