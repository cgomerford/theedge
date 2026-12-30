// src/components/lab-profile/ShapeSection.tsx  (server component)
//
// The Pitching Lab's Shape view with its own ProGate (feature 'pitch_shape', shared with Pitch Shape Lab).
// Renders the full Pitch Shape Lab Pitcher Dossier (ShapeDossier + DashMap + Mechanics Map + Lineup Matchups +
// Situations & Leverage + Ballparks + Trends & Levels + Compare) embedded cleanly under Pitching Lab's ProfileHeader.
// Falls back to PitchShapeContent if ?ui=classic is requested or the pitcher is under the 100-pitch board minimum.

import ProGate from '@/components/pro/ProGate'
import DemoFrame from '@/components/pro/DemoFrame'
import LockedTab from '@/components/pro/LockedTab'
import { Card, Empty } from '@/components/team/ui'
import PitchShapeContent, { type SP } from '@/components/pitch-shape/PitchShapeContent'
import ShapeLab from '@/components/pitch-shape/ShapeLab'
import DashMap from '@/components/pitch-shape/dash/DashMap'
import { finderPack } from '@/components/pitch-shape/dash/dashCharts'
import { STATS } from '@/components/pitch-shape/dash/leadersData'
import { MEASURE_INFO, MEASURE_LIST, WINDOWS, buildMap, centreOf, dotsOf, parseFind, parseMeasure, readAt, type Measure, type Win } from '@/components/pitch-shape/dash/mapData'
import ShapeDossier from '@/components/pitch-shape/dossier/ShapeDossier'
import { demoSnapshot } from '@/lib/lab-demo-server'
import { LEVELS, parseLevel, type Level } from '@/lib/milb-shape/levels'
import { getMlbPerson } from '@/lib/mlb-person.server-fetch-allowed'
import { getBinsFor, seasonFor } from '@/lib/pitch-shape/cells-for'
import { getAvailablePitchTypes, getLocationWindow, getPitcherRepertoire, getShapeLabData } from '@/lib/pitch-shape/data'
import { warmWhy } from '@/lib/pitch-shape/diagnosis'
import { buildShapeDossier } from '@/lib/pitch-shape/dossier'
import { FREE_SANDBOX_TYPES, PITCH_NAMES } from '@/lib/pitch-shape/model'
import { getMilbBoard, getShapeBoard, levelGrid } from '@/lib/pitch-shape/results'
import { latestMlbSeason, pitcherThrows } from '@/lib/pitch-shape/season'
import { isProViewer } from '@/lib/require-pro'
import { isSignedIn } from '@/lib/require-signup'

export type ShapeSectionSP = SP & {
  hb?: string
  ivb?: string
  w?: string
  m?: string
  find?: string
}

const inches = (s?: string) => {
  const n = s != null && s !== '' ? Number(s) : NaN
  return Number.isFinite(n) ? n : null
}

async function sampleShape() {
  const data = demoSnapshot<Awaited<ReturnType<typeof getShapeLabData>>>('shape')
  return data ? <ShapeLab data={data} isPro /> : <Card title="Pitch Shape"><Empty>No example available right now.</Empty></Card>
}

/** `base` is the canonical address of the Pitching Lab Shape tab so pitch pickers stay inside Pitching Lab. */
export default async function ShapeSection({ playerId, sp, base }: { playerId: string; sp: ShapeSectionSP; base: string }) {
  const id = Number(playerId)
  const person = await getMlbPerson(id)
  const name = person?.fullName ?? 'this player'
  if (!(await isSignedIn())) return <LockedTab name={name} />

  return (
    <div style={{ margin: '0 auto' }}>
      <ProGate
        feature="pitch_shape"
        entityId={playerId}
        source="pitch_shape"
        claim
        who={{ lab: 'pitching', name }}
        shell={async () => <DemoFrame lab="pitching" realName={name}>{await sampleShape()}</DemoFrame>}
        full={async () => {
          const isPro = await isProViewer()
          let level: Level = parseLevel(sp.level)
          if (!sp.level) {
            for (const l of LEVELS) {
              const r = await getPitcherRepertoire(id, await seasonFor(l), isPro, l)
              if (r && r.rows.length + r.lockedTypes > 0) {
                level = l
                break
              }
            }
          }

          if (sp.ui === 'classic') {
            return <PitchShapeContent sp={{ ...sp, pitcher: playerId, level }} base={base} />
          }

          const milb = level !== 'mlb'
          const season = milb ? await seasonFor(level) : await latestMlbSeason()
          const free = FREE_SANDBOX_TYPES as readonly string[]
          const locked = (t: string) => !isPro && !free.includes(t)

          const [handGuess, rep, types] = await Promise.all([
            pitcherThrows(id),
            getPitcherRepertoire(id, season, isPro, level),
            getAvailablePitchTypes(level, season),
          ])
          const hand: 'L' | 'R' = sp.hand === 'L' || sp.hand === 'R' ? sp.hand : rep?.hand ?? handGuess ?? 'R'
          const repTypes = (rep?.rows ?? []).map(r => r.pitchType).filter(t => !locked(t))
          const type =
            sp.type && !locked(sp.type) && (repTypes.includes(sp.type) || types.includes(sp.type))
              ? sp.type
              : repTypes[0] ?? types.find(t => !locked(t)) ?? 'FF'

          const w: Win = (WINDOWS as readonly number[]).includes(Number(sp.w)) ? (Number(sp.w) as Win) : 1
          const NO_DATA: Partial<Record<Level, readonly Measure[]>> = { afl: ['runs', 'woba', 'xwoba'], st: ['woba', 'xwoba'] }
          const measureList = MEASURE_LIST.filter(k => !(NO_DATA[level] ?? []).includes(k))
          const asked = parseMeasure(sp.m)
          const measure: Measure = measureList.includes(asked) ? asked : 'whiff'
          const findMode = parseFind(sp.find)

          if (!milb && isPro && !locked(type)) warmWhy(id, type)
          const [board, gridHit, bins] = await Promise.all([
            milb ? getMilbBoard(level, season, type, hand) : getShapeBoard(type, hand),
            levelGrid(type, hand, level, season),
            getBinsFor(type, hand, level),
          ])

          const pick = board?.rows.find(r => r.pitcherId === id) ?? null
          if (!pick || !board) {
            return <PitchShapeContent sp={{ ...sp, pitcher: playerId, level, type }} base={base} />
          }

          const centre = gridHit ? centreOf(gridHit.grid) : { hb: 0, ivb: 0 }
          const hb = inches(sp.hb) ?? Math.round((pick.hb ?? centre.hb) * 10) / 10
          const ivb = inches(sp.ivb) ?? Math.round((pick.ivb ?? centre.ivb) * 10) / 10
          const locPayload = milb ? null : await getLocationWindow(type, hand, hb, ivb, w)

          const dossierData = await buildShapeDossier({
            pick,
            board,
            gridHit,
            bins,
            locPayload,
            level,
            season,
            type,
            hand,
            measure,
            w,
            isPro,
          })

          const map = gridHit ? buildMap(gridHit.grid, gridHit.league, measure, w) : null
          const dots = dotsOf(board, measure, STATS[measure].M)
          const exactRead = gridHit ? readAt(gridHit.grid, gridHit.league, hb, ivb, w) : null
          const finder = finderPack(bins)
          const handText = hand === 'L' ? 'left-handers' : 'right-handers'
          const lc = (PITCH_NAMES[type] ?? type).toLowerCase()

          const labShapeBase = '/mlb/lab/pitch-shape'
          const labHref = (extra: Record<string, string | undefined>) => {
            const q = new URLSearchParams()
            if (level !== 'mlb') q.set('level', level)
            q.set('type', type)
            if (hand === 'L') q.set('hand', 'L')
            for (const [k, v] of Object.entries(extra)) {
              if (v === undefined) q.delete(k)
              else q.set(k, v)
            }
            const qs = q.toString()
            return qs ? `${labShapeBase}?${qs}` : labShapeBase
          }

          const pitchHrefTemplate = `${base}?type=__T__${level !== 'mlb' ? `&level=${level}` : ''}`
          const pitcherHrefTemplate = `/mlb/lab/pitching-lab/__ID__/shape?type=${type}${level !== 'mlb' ? `&level=${level}` : ''}`
          const mlbPitcherHrefTemplate = `/mlb/lab/pitching-lab/__ID__/shape?type=${type}`
          const shapeHrefTemplate = labHref({ hb: '__HB__', ivb: '__IVB__' })
          const mapHref = labHref({})
          const classicHref = `${base}?ui=classic&type=${type}${level !== 'mlb' ? `&level=${level}` : ''}`

          return (
            <ShapeDossier
              data={dossierData}
              isPro={isPro}
              measure={measure}
              mapScale={map?.scale ?? null}
              mapSlot={
                map && exactRead ? (
                  <DashMap
                    data={map}
                    dots={dots}
                    sel={{ hb, ivb }}
                    base={mapHref}
                    focusId={pick.pitcherId}
                    exactRead={exactRead}
                    pitchLabel={`${handText}' ${lc}s`}
                    finder={finder.rows.length ? finder : null}
                    gapRule={{ M: STATS[measure].M, level: STATS[measure].level }}
                    findInit={findMode}
                    finderDefaults={{
                      slot: pick.slot != null ? Math.floor(pick.slot / 10) * 10 : null,
                      velo: pick.velo != null ? Math.floor(pick.velo / 2) * 2 : null,
                    }}
                    label={`League ${MEASURE_INFO[measure].label} for ${handText}' ${lc}s by ride and run, ±${w} in`}
                  />
                ) : null
              }
              followSlot={null}
              actionsSlot={null}
              pitchHrefTemplate={pitchHrefTemplate}
              pitcherHrefTemplate={pitcherHrefTemplate}
              mlbPitcherHrefTemplate={mlbPitcherHrefTemplate}
              shapeHrefTemplate={shapeHrefTemplate}
              mapHref={mapHref}
              classicHref={classicHref}
              embedded
            />
          )
        }}
      />
    </div>
  )
}
