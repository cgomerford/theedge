// src/lib/watch-catalog.ts
//
// What a watchlist rule can say, in one place: the signals, who they can be about, which need Pro, and how a rule reads as a sentence. Pure data and string helpers (no server imports), so the rules
// form (client), the API (server) and the nightly job's docs all agree. The same list is in supabase/migrations/20261124100000_watch_rules_alerts.sql and 20261124130000_watch_rules_hitters.sql; change all together.
// Every signal has a ROLE: pitcher rules are about pitches, hitter rules are about batted balls, and only roster moves (and first tracked outing) apply to both. A rule about one named player must match his role (checked on the server).
// Describes what changed, never what will happen (CLAUDE.md content rules).

export type WatchScope = 'any_follow' | 'prospects' | 'everyone' | 'player'
export type WatchSignal = 'start_summary' | 'shape_drift' | 'location' | 'new_pitch' | 'speed_drop' | 'shape_grade' | 'first_tracked' | 'roster_move' | 'spray_shift' | 'contact_change'
export type WatchRole = 'pitcher' | 'hitter' | 'both'
export type WatchDelivery = 'bell' | 'bell_email'
export type EmailFrequency = 'off' | 'daily' | 'weekly'

export type SignalDef = {
  id: WatchSignal
  label: string                      // the "Does what" dropdown
  role: WatchRole                    // who it makes sense for: a pitcher, a hitter, or either
  pro: boolean                       // saving a Pro signal needs a Pro account (enforced in watch-rules.ts)
  scopes: WatchScope[]               // who it can be about
  pitchable: boolean                 // the Pitch dropdown applies
  param: null | { label: string; unit: string; def: number; min: number; max: number; step: number }  // the "By" number; null = "past his own noise line"
  by: string                         // text for the By column when there is no number
  sentence: (p: { pitch: string; param: number | null }) => string   // "a pitch drifts off its shape, past his noise line"
  blurb: string                      // starter-rule / Follow-dialog description
}

const pitchPhrase = (pitch: string, fallback: string) => (pitch ? `his ${pitch}` : fallback)

export const SIGNALS: SignalDef[] = [
  { id: 'start_summary', role: 'pitcher', label: 'Every outing, summed up', pro: true, scopes: ['any_follow', 'player'], pitchable: false, param: null, by: 'After each outing',
    sentence: () => 'a line after each outing, with shape and location next to the season', blurb: 'His line, shape and location next to his season, after each outing.' },
  { id: 'shape_drift', role: 'pitcher', label: 'Drifts off its shape', pro: false, scopes: ['any_follow', 'player'], pitchable: true, param: null, by: 'Past his avg line',
    sentence: ({ pitch }) => `${pitchPhrase(pitch, 'a pitch')} drifts off its shape, past his avg line`, blurb: 'Past his season avg line, on 15 or more of that pitch.' },
  { id: 'location', role: 'pitcher', label: 'Location goes looser or tighter', pro: false, scopes: ['any_follow', 'player'], pitchable: true, param: null, by: 'Past his usual range',
    sentence: ({ pitch }) => `${pitchPhrase(pitch, 'a pitch')} is located looser or tighter, past his usual range`, blurb: 'Typical miss moves past his usual range in an outing.' },
  { id: 'new_pitch', role: 'pitcher', label: 'A new pitch, or a pitch dropped', pro: false, scopes: ['any_follow', 'player'], pitchable: false, param: null, by: 'Above 5% or below 2% of his mix',
    sentence: () => 'a pitch type goes above 5% or below 2% of his mix', blurb: 'A pitch type goes above 5% or below 2% of his mix.' },
  { id: 'speed_drop', role: 'pitcher', label: 'Fastball speed drops', pro: false, scopes: ['any_follow', 'player'], pitchable: false,
    param: { label: 'mph', unit: 'mph', def: 1.5, min: 0.5, max: 5, step: 0.5 }, by: 'mph or more in an outing',
    sentence: ({ param }) => `fastball speed drops, ${param ?? 1.5} mph or more in an outing`, blurb: 'On his main fastball, over an outing.' },
  { id: 'shape_grade', role: 'pitcher', label: 'Grades against MLB', pro: true, scopes: ['prospects'], pitchable: true,
    param: { label: 'Shape Score', unit: '', def: 75, min: 50, max: 99, step: 1 }, by: 'Shape Score or higher',
    sentence: ({ pitch, param }) => `${pitchPhrase(pitch, 'a pitch')} grades against MLB, Shape Score ${param ?? 75} or higher`, blurb: 'Any prospect you follow whose pitch grades 75 or higher against MLB pitches of the type.' },
  { id: 'first_tracked', role: 'both', label: 'First tracked outing', pro: false, scopes: ['prospects'], pitchable: false, param: null, by: 'Any level with Statcast',
    sentence: () => 'first tracked outing, any level with Statcast', blurb: 'His first outing in a Statcast park, so his pitch shapes are on file.' },
  { id: 'spray_shift', role: 'hitter', label: 'Spray moves', pro: true, scopes: ['any_follow', 'player'], pitchable: false, param: null, by: 'Past his avg line',
    sentence: () => 'his spray moves, pull rate and angle past his avg line', blurb: 'Where he hits the ball moves past his season avg line, on enough batted balls.' },
  { id: 'contact_change', role: 'hitter', label: 'Contact quality moves', pro: true, scopes: ['any_follow', 'player'], pitchable: false, param: null, by: 'Past his avg line',
    sentence: () => 'his contact quality moves, hard-hit and barrel rate past his avg line', blurb: 'How hard he hits the ball moves past his season avg line, on enough batted balls.' },
  { id: 'roster_move', role: 'both', label: 'Roster move', pro: false, scopes: ['everyone', 'any_follow', 'prospects', 'player'], pitchable: false, param: null, by: 'Injured list, call-up, option, trade',
    sentence: () => 'roster move, injured list, call-up, option, trade', blurb: 'Injured list, call-up, option, trade.' },
]

export const SIGNAL_BY_ID: Record<WatchSignal, SignalDef> = Object.fromEntries(SIGNALS.map(s => [s.id, s])) as Record<WatchSignal, SignalDef>
export const SCOPE_LABEL: Record<Exclude<WatchScope, 'player'>, string> = { any_follow: 'Any follow', prospects: 'Prospects', everyone: 'Everyone' }

/** Pitch types a rule can name: Savant codes with the names the site shows. */
export const PITCH_OPTIONS: { code: string; name: string }[] = [
  { code: 'FF', name: 'Four-seam' }, { code: 'SI', name: 'Sinker' }, { code: 'FC', name: 'Cutter' }, { code: 'SL', name: 'Slider' }, { code: 'ST', name: 'Sweeper' },
  { code: 'CU', name: 'Curveball' }, { code: 'CH', name: 'Changeup' }, { code: 'FS', name: 'Splitter' },
]
export const pitchName = (code: string | null): string => PITCH_OPTIONS.find(p => p.code === code)?.name ?? ''

export type WatchRuleInput = { scope: WatchScope; signal: WatchSignal; pitchType: string | null; param: number | null; delivery: WatchDelivery; playerId?: number | null; playerName?: string | null }

/** The rule as one sentence, "Any follow: a pitch drifts off its shape, past his noise line". Returns the bold lead and the rest so the table can set the lead in bold. */
export function ruleSentence(r: { scope: WatchScope; playerName?: string | null; signal: WatchSignal; pitchType: string | null; param: number | null }): { who: string; what: string } {
  const def = SIGNAL_BY_ID[r.signal]
  const who = r.scope === 'player' ? (r.playerName ?? 'One player') : SCOPE_LABEL[r.scope]
  return { who, what: def.sentence({ pitch: pitchName(r.pitchType).toLowerCase(), param: r.param }) }
}

/** The "Reads as" line under the new-rule form. */
export function readsAs(r: { scope: WatchScope; signal: WatchSignal; pitchType: string | null; param: number | null; delivery: WatchDelivery }): string {
  const { who, what } = ruleSentence(r)
  const subject = r.scope === 'any_follow' ? 'any follow’s' : r.scope === 'prospects' ? 'a prospect’s' : r.scope === 'everyone' ? 'anyone’s' : `${who}’s`
  return `Tell me when ${subject} ${what}, ${r.delivery === 'bell' ? 'in my bell' : 'in my bell and email'}.`
}

/** Starter rules shown under "Your rules" and created by the Follow dialog. */
export const STARTER_RULES: { id: string; title: string; blurb: string; rule: WatchRuleInput }[] = [
  { id: 'summary', title: 'Every outing, summed up', blurb: 'For your starters: a line after each outing, with shape and location next to the season.', rule: { scope: 'any_follow', signal: 'start_summary', pitchType: null, param: null, delivery: 'bell_email' } },
  { id: 'grade', title: 'Shape-ready prospects', blurb: 'Any prospect you follow whose pitch grades 75 or higher against MLB pitches of the type.', rule: { scope: 'prospects', signal: 'shape_grade', pitchType: null, param: 75, delivery: 'bell_email' } },
  { id: 'moves', title: 'Called up', blurb: 'When anyone you follow is promoted a level or added to the 26-man roster.', rule: { scope: 'everyone', signal: 'roster_move', pitchType: null, param: null, delivery: 'bell' } },
  { id: 'newpitch', title: 'New pitch', blurb: 'When a follow throws a pitch type above 5% of his mix that he did not throw before.', rule: { scope: 'any_follow', signal: 'new_pitch', pitchType: null, param: null, delivery: 'bell' } },
]

/** Role from an MLB position: pitchers (P, SP, RP, code '1'), two-way players (TWP, code 'Y') get both kinds of rule, everyone else is a hitter. null = no position known (only roster moves are offered). */
export function roleOfPosition(p: { abbreviation?: string | null; code?: string | null } | null | undefined): 'pitcher' | 'hitter' | 'two-way' | null {
  const a = (p?.abbreviation ?? '').toUpperCase()
  const c = p?.code ?? ''
  if (!a && !c) return null
  if (a === 'TWP' || c === 'Y') return 'two-way'
  if (a === 'P' || a === 'SP' || a === 'RP' || c === '1') return 'pitcher'
  return 'hitter'
}

/** Signals a player of this role can have rules on. Unknown role -> roster moves only. */
export function signalsForRole(role: 'pitcher' | 'hitter' | 'two-way' | null): SignalDef[] {
  return SIGNALS.filter(s => s.role === 'both' ? true : role === 'two-way' ? true : s.role === role)
}
