'use client'
// src/app/admin/biomech/BiomechLab.tsx
//
// Biomechanics Lab, client side. Paste a Savant play link and the run starts at once: the overlay video (skeleton, shoulder and hip lines, joint angles, phase label)
// sits on the left, and the report for that pitch sits on the right. Page shape follows DESIGN_SYSTEM.md section 9: a sticky left column, content on the right.
// All numbers come from the local pipeline (biomech/run.py). A measure that could not be taken is shown as an empty state, never filled in.
// Every measure is 2D and camera-relative; the report says so.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { C, SANS } from '@/components/team/ui'

type Ev = { frame: number; t_ms: number; method: string }
type Pitch = {
  key: { pitcher_id: number; game_pk: number; at_bat_number: number; pitch_number: number }
  title: string; filename: string
  statcast: { pitch_type?: string; pitch_name?: string; release_speed?: number; balls?: number; strikes?: number; inning?: number; arm_angle?: number; release_pos_z?: number; delivery?: string; p_throws?: string }
  clip: { fps: number; width: number; height: number; n: number }
  quality: { flag: string; detail: string | null }
  events: Record<string, Ev>; timing_ms: Record<string, number>
  measures: Record<string, number | null>; flags: Record<string, string>
  chain: { peak_speed_pelvis_ms?: number | null; peak_speed_trunk_ms?: number | null; peak_speed_arm_ms?: number | null; kinetic_order_ok: boolean | null }
  overlay: string | null; freeze: Record<string, string>
}
type Failure = { link: string; reason: string; filename?: string; title?: string; page?: string }
type Result = {
  run: { n_links: number; n_clips: number; n_clean: number; n_usable?: number }
  pitches: Pitch[]; failures: Failure[]
  gates: Record<string, { status: string; n_fastball?: number; n_other?: number; n_clean?: number; min_per_side?: number; min?: number; min_per_group?: number }>
  limits: string
}
type Job = { job: string; status: string; error: string | null; log: string[]; result: Result | null }

const EVENTS: [string, string][] = [['set', 'Set'], ['first_move', 'First move'], ['leg_lift', 'Leg lift'], ['hand_break', 'Hand break'], ['foot_strike', 'Foot strike'], ['max_layback', 'Max layback'], ['release', 'Release'], ['finish', 'Finish']]
const REJECTED = ['wrong_shot', 'camera_cut', 'low_fps']

// key, label, unit, what it means in plain words. The last flag is true where this camera angle can only estimate it.
type Row = [string, string, string, string, boolean?]
const PHASES: { title: string; q: string; rows: Row[] }[] = [
  { title: 'Set', q: 'How is he standing before he moves?', rows: [
    ['set_hand_height_pct', 'Hands height', '% of body', 'How high the hands are held, as a share of his height from the ground.'],
    ['set_glove_x_pct', 'Glove, side to side', '%', 'Where the glove is across the chest. Positive is toward the right of the picture.'],
    ['set_glove_y_pct', 'Glove height', '%', 'How far above (+) or below (-) the chest the glove sits.'],
    ['set_head_x_pct', 'Head, side to side', '%', 'Head position left or right of the hips.'],
    ['set_head_y_pct', 'Head height', '%', 'Head height above the hips.'],
    ['t_set_to_first_move_ms', 'Set to first move', 'ms', 'How long he holds still before he begins to move.'],
  ] },
  { title: 'Leg lift', q: 'How high and how fast does the front knee go up?', rows: [
    ['lift_knee_height_pct', 'Knee height at the top', '% of body', 'How high the lead knee gets, as a share of his height.'],
    ['lift_time_to_peak_ms', 'First move to the top', 'ms', 'Time from the first move to the highest knee.'],
  ] },
  { title: 'Foot strike', q: 'Where does the front foot land, and where are the arms and shoulders?', rows: [
    ['fs_stride_len_pct', 'Stride length', '% of body', 'Distance between the feet when the front foot lands, as a share of his height.', true],
    ['fs_stride_dir_deg', 'Stride direction', '°', 'Positive means the front foot lands open (toward the glove side), negative closed.', true],
    ['fs_hip_shoulder_sep_deg', 'Hip-shoulder separation', '°', 'How far the hips have turned ahead of the shoulders. The coil that is released into the throw.', true],
    ['fs_elbow_height_pct', 'Elbow height', '%', 'Throwing elbow above (+) or below (-) the shoulder.'],
    ['fs_glove_x_pct', 'Glove, side to side', '%', 'Glove across the chest at foot strike.'],
    ['fs_glove_y_pct', 'Glove height', '%', 'Glove above (+) or below (-) the chest at foot strike.'],
    ['fs_trunk_lean_deg', 'Trunk angle from vertical', '°', 'How far the upper body is angled sideways at foot strike.'],
    ['t_lift_to_foot_strike_ms', 'Top of the lift to foot strike', 'ms', 'Time from the highest knee to the front foot landing.'],
  ] },
  { title: 'Release', q: 'Where does the ball leave his hand, and what is the body doing?', rows: [
    ['rel_arm_slot_deg', 'Arm slot', '°', '0 is level with the shoulder, 90 is straight overhead. Compare with Statcast arm angle.'],
    ['rel_height_ft_est', 'Release height', 'ft', 'Estimated from his listed height. Compare with Statcast release height.'],
    ['rel_height_pct', 'Release height', '% of body', 'Hand height above the ground as a share of his height.'],
    ['rel_side_pct', 'Release side', '%', 'Hand position relative to the hips; positive is toward the throwing-arm side.'],
    ['rel_trunk_fwd_deg', 'Trunk forward angle', '°', 'How far the trunk is bent toward the plate.', true],
    ['rel_trunk_lat_deg', 'Trunk side angle', '°', 'How far the trunk is angled sideways at release.'],
    ['rel_lead_knee_deg', 'Front-knee angle', '°', 'Bend of the front knee. 180 is a straight leg.'],
    ['rel_head_x_pct', 'Head, side to side', '%', 'Head position left or right of the hips at release.'],
    ['rel_head_y_pct', 'Head height', '%', 'Head height above the hips at release.'],
    ['t_foot_strike_to_release_ms', 'Foot strike to release', 'ms', 'Time from the front foot landing to the ball leaving his hand.'],
  ] },
  { title: 'Finish', q: 'Does he finish balanced over the front leg?', rows: [
    ['fin_trunk_flexion_deg', 'Trunk flexion', '°', 'How far the trunk folds forward at the end.', true],
    ['fin_balance_pct', 'Balance over the front foot', '%', 'Body centre relative to the front foot. Near 0 is stacked over it.'],
    ['fin_arm_past_lead_leg_pct', 'Throwing hand past the front knee', '%', 'How far below the front knee the throwing hand finishes.'],
  ] },
]
const fmt = (v: number | null | undefined, d = 1) => (v == null ? '—' : v.toFixed(d))
const url = (name: string) => `/api/admin/biomech/file?name=${encodeURIComponent(name)}`
const hasMeasures = (p: Pitch) => Object.values(p.measures).some(v => v != null)

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 6, padding: 18, ...style }}>{children}</div>
}
function Kicker({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', fontWeight: 700, color: C.orange }}>{children}</div>
}

export default function BiomechLab() {
  const box = useRef<HTMLTextAreaElement>(null)
  const [job, setJob] = useState<Job | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  const poll = useCallback(async (id: string) => {
    try {
      const r = await fetch(`/api/admin/biomech/run?job=${encodeURIComponent(id)}`, { credentials: 'same-origin' })
      const d = await r.json()
      if (!r.ok) { setError(d.error || 'Could not read the run.'); return 'failed' }
      setJob(d)
      return d.status as string
    } catch {
      setError('Could not reach the lab. Is the dev server running?')
      return 'failed'
    }
  }, [])

  useEffect(() => { poll('latest').then(s => { if (s === 'running') setBusy(true) }) }, [poll])  // show the most recent run on load
  useEffect(() => {
    if (!busy || !job?.job) return
    timer.current = setInterval(async () => {
      const s = await poll(job.job)
      if (s !== 'running') { setBusy(false); if (timer.current) clearInterval(timer.current) }
    }, 2000)
    return () => { if (timer.current) clearInterval(timer.current) }
  }, [busy, job?.job, poll])

  async function start(fallback?: string[]) {
    setError(null)
    const typed = (box.current?.value ?? '').split('\n').map(s => s.trim()).filter(Boolean)
    const links = typed.length ? typed : (fallback ?? [])
    if (links.length === 0) { setError('Paste a Savant play link first.'); return }
    setBusy(true)
    try {
      const r = await fetch('/api/admin/biomech/run', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ links }) })
      const d = await r.json()
      if (!r.ok) { setError(d.error || 'Could not begin the run.'); setBusy(!!d.job); if (d.job) poll(d.job); return }
      setJob({ job: d.job, status: 'running', error: null, log: [], result: null })
    } catch {
      setError('Could not reach the lab. Is the dev server running?')
      setBusy(false)
    }
  }

  const res = job?.result ?? null
  const running = busy || job?.status === 'running'
  return (
    <div>
      <Card style={{ borderTop: `4px solid ${C.orange}`, padding: '14px 18px' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <textarea ref={box} rows={2} spellCheck={false} disabled={running}
            placeholder="Paste a Savant play link here (one per line for several pitches). It begins as soon as you paste."
            onPaste={() => setTimeout(() => { if (/baseballsavant\.mlb\.com|[0-9a-f]{8}-[0-9a-f]{4}-/i.test(box.current?.value ?? '')) start() }, 60)}
            style={{ flex: '1 1 560px', border: `1px solid ${C.line}`, borderRadius: 6, padding: '10px 12px', background: C.cream, fontSize: 14, fontFamily: SANS, resize: 'vertical' }} />
          <button onClick={() => start()} disabled={running} type="button"
            style={{ background: C.orange, color: '#fff', border: 0, borderRadius: 6, padding: '12px 22px', fontWeight: 800, fontFamily: SANS, cursor: running ? 'not-allowed' : 'pointer', opacity: running ? .55 : 1 }}>
            {running ? 'Analysing…' : 'Analyse'}
          </button>
        </div>
        {error && <div style={{ marginTop: 10, color: C.bad, fontSize: 13 }}>{error}</div>}
      </Card>

      {running && <Progress job={job} />}
      {job?.status === 'failed' && !running && <Card style={{ marginTop: 14, borderColor: C.bad, color: C.bad, fontSize: 14 }}>The run failed: {job.error || 'see the notes below'}.{job.log.length > 0 && <div style={{ marginTop: 6, fontSize: 12, color: C.mute }}>{job.log.slice(-4).map((l, i) => <div key={i}>{l}</div>)}</div>}</Card>}
      {res && !running && <Workspace key={job?.job} res={res} onRetry={() => start(res.failures.map(f => f.link))} busy={running} />}
      {!job && !error && !running && (
        <Card style={{ marginTop: 14, borderStyle: 'dashed', color: C.mute }}>
          Nothing yet. Paste a Savant play link above: the video with the body drawn on it will appear on the left and the report on the right.
        </Card>
      )}
    </div>
  )
}

function Progress({ job }: { job: Job | null }) {
  const lines = job?.log.length ? job.log.slice(-5) : ['Starting…']
  const m = [...(job?.log ?? [])].reverse().map(l => /frame (\d+)\/(\d+)/.exec(l)).find(Boolean)
  const pct = m ? Math.round((Number(m[1]) / Number(m[2])) * 100) : null
  return (
    <Card style={{ marginTop: 14 }}>
      <Kicker>Working</Kicker>
      <div style={{ height: 8, background: C.soft, borderRadius: 4, margin: '10px 0', overflow: 'hidden' }}><div style={{ height: '100%', width: `${pct ?? 5}%`, background: C.orange, transition: 'width .3s' }} /></div>
      <div style={{ fontSize: 13, color: '#5b5347', lineHeight: 1.6 }}>{lines.map((l, i) => <div key={i}>{l}</div>)}</div>
    </Card>
  )
}

function Workspace({ res, onRetry, busy }: { res: Result; onRetry: () => void; busy: boolean }) {
  const shown = res.pitches.filter(p => !REJECTED.includes(p.quality.flag) || p.overlay)
  const [sel, setSel] = useState<string | null>(null)
  const cur = shown.find(p => p.filename === sel) ?? shown.find(hasMeasures) ?? shown[0] ?? null
  const needClips = res.failures.filter(f => f.filename)
  const otherFailures = res.failures.filter(f => !f.filename)
  return (
    <div style={{ marginTop: 16 }}>
      {(needClips.length > 0 || otherFailures.length > 0) && (
        <Card style={{ marginBottom: 14 }}>
          {otherFailures.map((f, i) => <div key={i} style={{ fontSize: 13, color: '#5b5347' }}>Not analysed: {f.reason}</div>)}
          <NeedClips items={needClips} onRetry={onRetry} busy={busy} />
        </Card>
      )}
      {shown.length > 1 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          {shown.map(p => (
            <button key={p.filename} type="button" onClick={() => setSel(p.filename)}
              style={{ border: `2px solid ${cur?.filename === p.filename ? C.orange : C.line}`, background: cur?.filename === p.filename ? '#fff' : C.cream, borderRadius: 6, padding: '6px 12px', fontWeight: 700, fontSize: 13, fontFamily: SANS, cursor: 'pointer' }}>
              {p.statcast.pitch_type ?? '?'} {p.statcast.release_speed ? `${p.statcast.release_speed} mph` : ''} <span style={{ color: C.faint, fontWeight: 600 }}>· {p.key.at_bat_number}-{p.key.pitch_number}</span>
            </button>
          ))}
        </div>
      )}
      {cur ? (
        <div className="bm-grid">
          <style>{`.bm-grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:20px;align-items:start}.bm-left{position:sticky;top:16px}@media(max-width:1000px){.bm-grid{grid-template-columns:1fr}.bm-left{position:static}}`}</style>
          <div className="bm-left"><Player p={cur} /></div>
          <Report p={cur} all={shown} res={res} />
        </div>
      ) : <Card style={{ borderStyle: 'dashed', color: C.mute }}>{needClips.length > 0 ? 'Waiting for the video file above. Once you choose it and press Analyse again, the overlay and the report will appear here.' : 'No clip could be analysed yet.'}</Card>}
    </div>
  )
}

function Player({ p }: { p: Pitch }) {
  const v = useRef<HTMLVideoElement>(null)
  return (
    <div>
      <div style={{ background: '#000', borderRadius: 6, overflow: 'hidden', border: `1px solid ${C.line}` }}>
        {p.overlay
          ? <video key={p.overlay} ref={v} src={url(p.overlay)} controls muted loop autoPlay playsInline style={{ width: '100%', display: 'block' }} />
          : <div style={{ color: '#aaa', padding: 40, textAlign: 'center', fontSize: 14 }}>No overlay video could be made for this clip.</div>}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
        {EVENTS.filter(([k]) => p.events[k]).map(([k, label]) => (
          <button key={k} type="button" title={p.events[k].method} onClick={() => { if (v.current) { v.current.pause(); v.current.currentTime = p.events[k].t_ms / 1000 } }}
            style={{ border: `1px solid ${C.line}`, background: '#fff', borderRadius: 6, padding: '5px 11px', fontSize: 12, fontWeight: 700, fontFamily: SANS, cursor: 'pointer' }}>
            {label} <span style={{ color: C.faint, fontWeight: 600 }}>{(p.events[k].t_ms / 1000).toFixed(2)}s</span>
          </button>
        ))}
      </div>
      {Object.keys(p.freeze).length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 12 }}>
          {['foot_strike', 'release', 'finish'].filter(k => p.freeze[k]).map(k => (
            <div key={k}>
              <img src={url(p.freeze[k])} alt={`${k.replace('_', ' ')} frame`} style={{ width: '100%', borderRadius: 6, display: 'block' }} />
              <div style={{ fontSize: 10, letterSpacing: '.12em', textTransform: 'uppercase', fontWeight: 700, color: C.orange, marginTop: 4 }}>{k.replace('_', ' ')}</div>
            </div>
          ))}
        </div>
      )}
      <div style={{ fontSize: 11, color: C.faint, marginTop: 10, lineHeight: 1.5 }}>
        Orange is the skeleton, and the yellow arm is the throwing arm. The yellow line across the shoulders and the blue line across the hips show the hip-shoulder separation. Angles are on the throwing elbow and the front knee.
      </div>
    </div>
  )
}

// plain-language lines at the top of the report, built only from numbers that exist
function glance(p: Pitch): string[] {
  const m = p.measures, sc = p.statcast, out: string[] = []
  const ms = (a: string, b: string) => (p.events[a] && p.events[b] ? Math.round(p.events[b].t_ms - p.events[a].t_ms) : null)
  if (m.rel_arm_slot_deg != null) out.push(`Arm slot at release is ${fmt(m.rel_arm_slot_deg, 0)}°${sc.arm_angle != null ? `; Statcast has ${fmt(sc.arm_angle, 0)}°` : ''}.`)
  if (m.rel_height_ft_est != null) out.push(`Release height is about ${fmt(m.rel_height_ft_est)} ft${sc.release_pos_z != null ? `; Statcast has ${fmt(sc.release_pos_z)} ft` : ''}.`)
  if (m.fs_stride_len_pct != null) out.push(`Stride is about ${fmt(m.fs_stride_len_pct, 0)}% of his height (approximate from this camera angle).`)
  if (m.fs_hip_shoulder_sep_deg != null) out.push(`Hips are about ${fmt(Math.abs(m.fs_hip_shoulder_sep_deg), 0)}° ahead of the shoulders at foot strike (approximate).`)
  const fm = ms('first_move', 'foot_strike'), fr = ms('foot_strike', 'release')
  if (fm != null) out.push(`${fm} ms from first move to foot strike${fr != null ? `, then ${fr} ms to release` : ''}.`)
  // when the video disagrees with Statcast by a lot, say so first: the video number is the one that is wrong more often (wrong frame, camera angle)
  if (m.rel_arm_slot_deg != null && sc.arm_angle != null && Math.abs(m.rel_arm_slot_deg - sc.arm_angle) > 15) out.unshift(`Check this clip: the video arm slot is ${Math.abs(m.rel_arm_slot_deg - sc.arm_angle).toFixed(0)}° away from Statcast, so the release frame or the tracking is probably off. Look at the release frame before trusting the other numbers.`)
  if (m.rel_height_ft_est != null && sc.release_pos_z != null && Math.abs(m.rel_height_ft_est - sc.release_pos_z) > 1) out.unshift(`Check this clip: the video release height is ${Math.abs(m.rel_height_ft_est - sc.release_pos_z).toFixed(1)} ft away from Statcast.`)
  if (p.chain.kinetic_order_ok != null) out.push(p.chain.kinetic_order_ok ? 'The hips, trunk and arm reach peak speed in that order.' : 'The hips, trunk and arm do not reach peak speed in the usual order (2D estimate).')
  return out
}

function Report({ p, all, res }: { p: Pitch; all: Pitch[]; res: Result }) {
  const sc = p.statcast, ok = p.quality.flag === 'ok', bullets = glance(p)
  const others = all.filter(o => o.filename !== p.filename && hasMeasures(o))
  const evs = EVENTS.filter(([k]) => p.events[k])
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'baseline' }}>
          <div style={{ fontWeight: 800, fontSize: 24, letterSpacing: '-.01em', lineHeight: 1.1 }}>{p.title || p.filename}</div>
          <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 6, background: ok ? C.soft : C.yellow, border: `1px solid ${ok ? C.line : C.yellow}` }}>
            {ok ? 'Passed every check' : hasMeasures(p) ? 'Partial' : `Excluded: ${p.quality.flag.replace(/_/g, ' ')}`}
          </span>
        </div>
        <div style={{ fontSize: 12.5, color: C.mute, margin: '4px 0 12px' }}>
          {sc.pitch_name || sc.pitch_type || 'Pitch'}{sc.release_speed ? ` · ${sc.release_speed} mph` : ''} · count {sc.balls ?? '?'}-{sc.strikes ?? '?'} · inning {sc.inning ?? '?'} · {sc.delivery ?? '?'} · clip {p.clip.width}×{p.clip.height} at {p.clip.fps.toFixed(0)} fps
        </div>
        <Kicker>The delivery at a glance</Kicker>
        {bullets.length ? <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 14, lineHeight: 1.6, color: '#3d372e' }}>{bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>
          : <div style={{ marginTop: 8, color: C.mute, fontSize: 13 }}>No measures could be taken from this clip.</div>}
        {!ok && p.quality.detail && <div style={{ marginTop: 10, fontSize: 12.5, color: C.mute }}>Why it is partial: {p.quality.detail}.</div>}
      </Card>

      {evs.length > 0 && (
        <Card>
          <Kicker>The tempo</Kicker>
          <p style={{ margin: '4px 0 8px', color: '#5b5347', fontSize: 13 }}>The question: how long does each part of the delivery take?</p>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead><tr><th style={th('left')}>Event</th><th style={th('right')}>Time</th><th style={th('right')}>Since the one before</th></tr></thead>
            <tbody>{evs.map(([k, label], i) => (
              <tr key={k}><td style={td('left')} title={p.events[k].method}>{label}</td><td style={td('right')}>{(p.events[k].t_ms / 1000).toFixed(2)} s</td>
                <td style={{ ...td('right'), color: C.mute }}>{i === 0 ? '—' : `${Math.round(p.events[k].t_ms - p.events[evs[i - 1][0]].t_ms)} ms`}</td></tr>))}
            </tbody>
          </table>
          <div style={{ fontSize: 11, color: C.faint, marginTop: 6 }}>Hover an event name to see the rule that found it. Missing events could not be found in this clip.</div>
        </Card>
      )}

      {PHASES.map(ph => (
        <Card key={ph.title}>
          <Kicker>{ph.title}</Kicker>
          <p style={{ margin: '4px 0 8px', color: '#5b5347', fontSize: 13 }}>The question: {ph.q.charAt(0).toLowerCase() + ph.q.slice(1)}</p>
          {ph.rows.map(([k, label, unit, desc, approx]) => {
            const v = p.measures[k]
            return (
              <div key={k} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 12, padding: '7px 0', borderBottom: `1px solid ${C.soft}` }}>
                <div><div style={{ fontWeight: 700, fontSize: 13.5 }}>{label}{approx ? <span style={{ color: C.faint, fontWeight: 600 }}> (approx)</span> : ''}</div>
                  <div style={{ fontSize: 11.5, color: C.faint }}>{v == null && p.flags[k] ? p.flags[k] : desc}</div></div>
                <div style={{ textAlign: 'right', fontWeight: 800, fontSize: 18, fontVariantNumeric: 'tabular-nums', color: v == null ? C.faint : C.ink }}>{fmt(v, unit === 'ms' ? 0 : 1)}<span style={{ fontSize: 11, fontWeight: 600, color: C.mute, marginLeft: 4 }}>{v == null ? '' : unit}</span></div>
              </div>
            )
          })}
        </Card>
      ))}

      <Card>
        <Kicker>Against Statcast</Kicker>
        <p style={{ margin: '4px 0 8px', color: '#5b5347', fontSize: 13 }}>The question: does what we measured from the video agree with what Statcast recorded for this pitch?</p>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead><tr><th style={th('left')}>Measure</th><th style={th('right')}>Video</th><th style={th('right')}>Statcast</th><th style={th('right')}>Difference</th></tr></thead>
          <tbody>
            {([['Arm slot (°)', p.measures.rel_arm_slot_deg, sc.arm_angle], ['Release height (ft)', p.measures.rel_height_ft_est, sc.release_pos_z]] as [string, number | null | undefined, number | undefined][]).map(([label, a, b]) => (
              <tr key={label}><td style={td('left')}>{label}</td><td style={td('right')}>{fmt(a)}</td><td style={td('right')}>{fmt(b)}</td><td style={{ ...td('right'), fontWeight: 700 }}>{a == null || b == null ? '—' : `${a - b > 0 ? '+' : ''}${fmt(a - b)}`}</td></tr>))}
          </tbody>
        </table>
        <div style={{ fontSize: 11, color: C.faint, marginTop: 6 }}>One pitch shows the gap only. Whether the video arm slot tracks Statcast needs many pitches (r needs at least 3, and is only meaningful with far more).</div>
      </Card>

      {p.chain.kinetic_order_ok != null && (
        <Card>
          <Kicker>Order of the whip</Kicker>
          <p style={{ margin: '4px 0 8px', color: '#5b5347', fontSize: 13 }}>The question: do the hips, then the trunk, then the arm reach their top speed in turn?</p>
          <div style={{ display: 'flex', gap: 26, flexWrap: 'wrap' }}>
            {([['Hips', p.chain.peak_speed_pelvis_ms], ['Trunk', p.chain.peak_speed_trunk_ms], ['Arm', p.chain.peak_speed_arm_ms]] as [string, number | null | undefined][]).map(([l, v]) => (
              <div key={l}><div style={{ fontWeight: 800, fontSize: 22 }}>{v == null ? '—' : `${(v / 1000).toFixed(2)} s`}</div><div style={{ fontSize: 11.5, color: C.mute }}>{l} peak speed</div></div>
            ))}
          </div>
          <div style={{ fontSize: 12.5, marginTop: 8, color: '#5b5347' }}>{p.chain.kinetic_order_ok ? 'In that order.' : 'Not in that order, from the 2D movement in this clip.'}</div>
        </Card>
      )}

      {others.length > 0 && (
        <Card style={{ overflowX: 'auto' }}>
          <Kicker>Against the other pitches in this run</Kicker>
          <p style={{ margin: '4px 0 8px', color: '#5b5347', fontSize: 13 }}>The question: how does this delivery differ from the others? The last column of each pair is this pitch minus the other.</p>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead><tr><th style={th('left')}>Measure</th><th style={th('right')}>This pitch</th>{others.map(o => <th key={o.filename} style={th('right')} colSpan={2}>{o.statcast.pitch_type} {o.key.at_bat_number}-{o.key.pitch_number}</th>)}</tr></thead>
            <tbody>
              {([['rel_arm_slot_deg', 'Arm slot °'], ['rel_height_ft_est', 'Release height ft'], ['fs_stride_len_pct', 'Stride %'], ['fs_hip_shoulder_sep_deg', 'Hip-shoulder °'], ['t_set_to_first_move_ms', 'Set to first move ms'], ['t_foot_strike_to_release_ms', 'Foot strike to release ms']] as [string, string][]).map(([k, label]) => (
                <tr key={k}><td style={td('left')}>{label}</td><td style={td('right')}>{fmt(p.measures[k])}</td>
                  {others.map(o => { const a = p.measures[k], b = o.measures[k]; return [<td key={o.filename + 'v'} style={{ ...td('right'), color: C.mute }}>{fmt(b)}</td>, <td key={o.filename + 'd'} style={{ ...td('right'), fontWeight: 700 }}>{a == null || b == null ? '—' : `${a - b > 0 ? '+' : ''}${fmt(a - b)}`}</td>] })}</tr>))}
            </tbody>
          </table>
          <div style={{ fontSize: 11, color: C.faint, marginTop: 6 }}>Averages and standard deviations by pitch type need at least 3 pitches of each type.</div>
        </Card>
      )}

      <Card style={{ background: C.soft }}>
        <Kicker>What this can and cannot tell you</Kicker>
        <div style={{ fontSize: 12.5, color: '#5b5347', lineHeight: 1.6, marginTop: 6 }}>
          {res.limits} Treat a change in a mechanic as something to look at, not a diagnosis. Whether the body gives away the pitch type, what moves with velocity, and how the delivery shifts by count each compare many pitches:
          <div style={{ marginTop: 6 }}>{(['tipping', 'velocity', 'splits'] as const).map(k => {
            const g = res.gates[k]; const need = k === 'tipping' ? `${g?.min_per_side} clean clips each of fastballs and other pitches` : k === 'velocity' ? `${g?.min} clean fastballs` : `${g?.min_per_group} clean clips per group`
            return <div key={k}><b>{k === 'tipping' ? 'Tipping' : k === 'velocity' ? 'Velocity' : 'Count splits'}:</b> {g?.status === 'ok_to_run' ? 'enough pitches, analysis not built yet' : `too few pitches (needs ${need}).`}</div>
          })}</div>
        </div>
      </Card>
    </div>
  )
}
const th = (a: 'left' | 'right'): React.CSSProperties => ({ textAlign: a, fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: C.mute, fontWeight: 700, padding: '6px 8px', borderBottom: `1px solid ${C.line}` })
const td = (a: 'left' | 'right'): React.CSSProperties => ({ textAlign: a, padding: '7px 8px', borderBottom: `1px solid ${C.soft}`, fontVariantNumeric: 'tabular-nums' })

// Clips the downloader could not fetch: save each from its Savant page, choose the file here (kept on this computer), then analyse again.
function NeedClips({ items, onRetry, busy }: { items: Failure[]; onRetry: () => void; busy: boolean }) {
  const [saved, setSaved] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const n = useMemo(() => Object.keys(saved).length, [saved])
  if (items.length === 0) return null
  async function upload(name: string, file: File | undefined) {
    if (!file) return
    setErr(null)
    try {
      const r = await fetch(`/api/admin/biomech/clip-upload?name=${encodeURIComponent(name)}`, { method: 'PUT', credentials: 'same-origin', body: file })
      const d = await r.json()
      if (!r.ok) { setErr(d.error || 'Could not save that file.'); return }
      setSaved(x => ({ ...x, [name]: file.name }))
    } catch { setErr('Could not reach the lab.') }
  }
  return (
    <div>
      <Kicker>These clips need the video file</Kicker>
      <div style={{ fontSize: 13, color: '#5b5347', margin: '6px 0 10px', maxWidth: 900 }}>Savant's clip host would not hand these over automatically. Open each pitch on Savant, save the video, then choose that file here. It is saved only on this computer. Then press Analyse again.</div>
      <div style={{ display: 'grid', gap: 8 }}>
        {items.map(f => (
          <div key={f.filename} style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', background: C.cream, border: `1px solid ${C.line}`, borderRadius: 6, padding: '8px 12px' }}>
            <div style={{ fontWeight: 700, minWidth: 240 }}>{f.title || f.filename}</div>
            {f.page && <a href={f.page} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: C.orange, fontWeight: 700 }}>Open on Savant</a>}
            <label style={{ fontSize: 12, fontWeight: 700, border: `1px dashed ${C.faint}`, borderRadius: 6, padding: '5px 12px', cursor: 'pointer', background: saved[f.filename!] ? C.yellow : '#fff' }}>
              {saved[f.filename!] ? `Saved: ${saved[f.filename!]}` : 'Choose the clip file'}
              <input type="file" accept="video/mp4,video/*" hidden onChange={e => upload(f.filename!, e.target.files?.[0])} />
            </label>
            <span style={{ fontSize: 11, color: C.faint }}>{f.filename}</span>
          </div>
        ))}
      </div>
      {err && <div style={{ color: C.bad, fontSize: 13, marginTop: 8 }}>{err}</div>}
      <button type="button" onClick={onRetry} disabled={busy || n === 0}
        style={{ marginTop: 12, background: C.orange, color: '#fff', border: 0, borderRadius: 6, padding: '10px 20px', fontWeight: 800, fontFamily: SANS, cursor: busy || n === 0 ? 'not-allowed' : 'pointer', opacity: busy || n === 0 ? .5 : 1 }}>
        Analyse again{n ? ` (${n} clip${n === 1 ? '' : 's'} saved)` : ''}
      </button>
    </div>
  )
}
