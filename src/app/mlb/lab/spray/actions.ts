'use server'

// src/app/mlb/lab/spray/actions.ts
//
// One hitter's balls in play for the Spray Lab's Pro spray chart. Pro only: a free reader gets null and no data. Reads mlb_batted_balls, never Savant.

import { isProViewer } from '@/lib/require-pro'
import { loadSprayBalls, type SprayBall } from '@/lib/spray-lab/data'

export async function sprayBallsFor(batterId: number, season: number): Promise<SprayBall[] | null> {
  if (!(await isProViewer())) return null
  if (!Number.isInteger(batterId) || !Number.isInteger(season) || batterId <= 0 || season < 2023 || season > 2100) return null
  return loadSprayBalls(batterId, season)
}
