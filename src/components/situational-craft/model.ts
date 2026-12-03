// src/components/situational-craft/model.ts
//
// One row shape for clubs and hitters on the Situational Craft page, built from the v2 tables (src/lib/situational-craft/data-v2.ts) with the v1 conversions beside it.
// Plain data and pure functions only (no React), so every section and the profile drawer read the same numbers.

import type { PlayerV2, TeamV2 } from '@/lib/situational-craft/data-v2'
import type { Conv } from '@/lib/situational-craft/data'

export type Row = {
  key: string; isTeam: boolean; id: number | null; name: string; team: string
  pa: number | null; paRob: number; xwoba: number | null; inPool: boolean; thin: boolean
  raw: number | null; xre: number | null; xrePark: number | null; speed: number | null; arm: number | null; oaa: number | null; park: number | null; total: number | null
  sva: number | null; spray: number | null; oppo: number | null; ld: number | null; kPct: number | null; twoK: number | null; sl2k: number | null
  gidp: number | null; gidpRate: number | null; gidpAvoid: number | null; sf: number | null; sh: number | null; bunt: number | null; buntN: number | null; xsf: number | null; prodOut: number | null
  parkFactor: number | null; oaaFaced: number | null; xsitServer: number | null; xsitParkServer: number | null
  pillars: TeamV2['pillars']; shift: TeamV2['shift']; conv: Conv | null
}

export const QUALIFIED_PA = 502   // 3.1 plate appearances per team game over 162 games

export function teamRows(t: TeamV2[], conv: Map<string, Conv | null>): Row[] {
  return t.map(r => ({
    key: r.team, isTeam: true, id: null, name: r.team, team: r.team, pa: r.pa, paRob: r.paRob, xwoba: r.xwoba, inPool: true, thin: false,
    raw: r.raw, xre: r.xre, xrePark: r.xrePark, speed: r.speed, arm: r.arm, oaa: r.oaa, park: r.park, total: r.total,
    sva: r.sva, spray: r.spray, oppo: r.oppo, ld: r.ld, kPct: null, twoK: r.twoK, sl2k: null, gidp: r.gidp, gidpRate: r.gidpPct != null ? r.gidpPct * 100 : null, gidpAvoid: r.gidpAvoid,
    sf: null, sh: null, bunt: r.bunt, buntN: null, xsf: r.xsf, prodOut: r.prodOut, parkFactor: r.parkFactor, oaaFaced: r.oaaFaced, xsitServer: r.xsit, xsitParkServer: r.xsitPark,
    pillars: r.pillars, shift: r.shift, conv: conv.get(r.team) ?? null,
  }))
}

export function playerRows(p: PlayerV2[], poolPa: number, conv: Map<string, Conv | null>): Row[] {
  return p.map(r => ({
    key: String(r.id), isTeam: false, id: r.id, name: r.name ?? `Player ${r.id}`, team: r.team ?? '', pa: r.pa, paRob: r.paRob, xwoba: r.xwoba, inPool: r.paRob >= poolPa, thin: r.thin,
    raw: r.raw, xre: r.xre, xrePark: r.xrePark, speed: r.speed, arm: r.arm, oaa: r.oaa, park: r.park, total: r.total,
    sva: r.sva, spray: r.spray, oppo: r.oppo, ld: r.ld, kPct: r.kPct, twoK: r.twoK, sl2k: r.sl2k, gidp: r.gidp, gidpRate: r.gidp100, gidpAvoid: r.gidpAvoid,
    sf: r.sf, sh: r.sh, bunt: r.bunt, buntN: r.buntN, xsf: r.xsf, prodOut: null, parkFactor: null, oaaFaced: null, xsitServer: r.xsit, xsitParkServer: r.xsitPark,
    pillars: r.pillars, shift: r.shift, conv: conv.get(String(r.id)) ?? null,
  }))
}

export const sgn = (v: number | null | undefined, d = 1) => (v == null ? '—' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`)
export const pct = (v: number | null | undefined, d = 1) => (v == null ? '—' : `${(v * 100).toFixed(d)}%`)
export const f3 = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(3).replace(/^0/, '').replace(/^-0/, '-'))
