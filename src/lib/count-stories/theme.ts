// src/lib/count-stories/theme.ts
//
// Single source of truth for Count Stories visual themes.
// Scoped strictly to story pages so future themes can be added here without touching the editor.

export type StoryThemeKey = 'clean'

export interface StoryTheme {
  key: StoryThemeKey
  name: string
  bg: string
  ink: string
  secondary: string
  panel: string
  panelHover: string
  accent: string
  accentSoft: string
  hairline: string
  barTrack: string
  barMuted: string
  fontFamily: string
  width: number
  height: number
  marginX: number
  marginTop: number
  marginBottom: number
  minBodyFontSize: number
  defaultBodyFontSize: number
}

export const STORY_THEMES: Record<StoryThemeKey, StoryTheme> = {
  clean: {
    key: 'clean',
    name: 'Clean Light',
    bg: '#FFFFFF',
    ink: '#1D1D1F',
    secondary: '#6E6E73',
    panel: '#F5F5F7',
    panelHover: '#EBEBF0',
    accent: '#FF5722',
    accentSoft: 'rgba(255, 87, 34, 0.12)',
    hairline: 'rgba(29, 29, 31, 0.10)',
    barTrack: '#ECECEF',
    barMuted: '#D2D2D7',
    fontFamily: "var(--font-count-inter), 'Inter', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif",
    width: 1080,
    height: 1350,
    marginX: 72,
    marginTop: 64,
    marginBottom: 56,
    minBodyFontSize: 22,
    defaultBodyFontSize: 24,
  },
}

export function getStoryTheme(key?: string): StoryTheme {
  if (key && key in STORY_THEMES) return STORY_THEMES[key as StoryThemeKey]
  return STORY_THEMES.clean
}

export const STORY_EXPORT_ATTRIBUTION = '@x9LabHQ · Not affiliated with MLB'
