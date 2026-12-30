import path from 'node:path'
import { defineConfig } from 'vitest/config'

// Unit tests for the admin story video (pure logic only — no DOM needed).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/lib/called-shot/**/*.test.ts', 'src/lib/player-slug.test.ts', 'src/lib/mlb-test/**/*.test.ts', 'src/lib/tto-lab/**/*.test.ts', 'src/lib/spray-lab/**/*.test.ts', 'src/lib/situational-craft/**/*.test.ts', 'src/lib/similar-pitchers/**/*.test.ts', 'src/lib/pitch-shape/league-dist.test.ts', 'src/lib/pull-air/**/*.test.ts', 'src/components/admin/story/**/*.test.ts', 'src/components/admin/stat-line/**/*.test.ts', 'src/components/admin/story-v5/**/*.test.ts', 'src/lib/graphics/**/*.test.ts', 'src/lib/sequencing-lab/**/*.test.ts', 'src/lib/stuff-lab/**/*.test.ts', 'src/lib/rotation/**/*.test.ts', 'src/lib/milb-shape/**/*.test.ts', 'src/lib/contact-shape/**/*.test.ts', 'src/lib/pitcher-pitch-log.level.test.ts', 'src/app/api/mlb/pitch-shape/**/*.test.ts',
      'src/lib/follows/**/*.test.ts',
      'src/lib/article-checks.test.ts',
      'src/lib/article-chart.test.ts', 'src/components/article/**/*.test.tsx',
      'src/lib/comments.test.ts',
      'src/lib/referral.test.ts',
      'src/lib/mlb-assets.test.ts',
      'src/lib/milb-percentiles.test.ts',
      'src/lib/log.test.ts', 'src/lib/formatters.test.ts', 'src/lib/me-workspace/**/*.test.ts',
      'src/lib/content-plan-core.test.ts',
      'src/lib/content-plan.test.ts',
      'src/lib/content-assets.test.ts',
      'src/lib/fielding-bible.test.ts',
      'src/lib/proxy-matcher.test.ts',
      'src/lib/player-trends/**/*.test.ts',
      'src/lib/team-batting.test.ts',
      'src/lib/seo/**/*.test.ts',
      'src/components/pitch-shape/**/*.test.ts',
      'src/lib/pitch-shape/**/*.test.ts',
      'src/components/me/**/*.test.tsx', 'src/lib/field-running/**/*.test.ts', 'src/lib/defense-lab/**/*.test.ts', 'src/lib/count-stories/**/*.test.ts', 'src/lib/ask-lookups.test.ts', 'src/lib/pricing.test.ts', 'src/lib/dashboard/**/*.test.ts', 'src/lib/pro-offer.test.ts', 'src/lib/stripe.test.ts', 'src/app/api/stripe/**/*.test.ts', 'src/components/graphics/**/*.test.tsx'],
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
})
