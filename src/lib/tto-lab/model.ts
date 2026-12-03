// src/lib/tto-lab/model.ts
//
// The Three True Outcomes Lab's vocabulary: one stored row per hitter-season (tto_lab_hitters, counts only), the measures the lab compares, and how each is worked out from the counts.
// Pure functions, no I/O, so client and server share them and tests can pin them. A measure is null when its sample is empty (never zero, never a stand-in).

export type LabRow = {
  season: number; batter_id: number; name: string | null; team: string | null
  pa: number; k: number; bb: number; hr: number; gb: number; ld: number; fb: number; pu: number
  n_bbe: number; barrel: number; air: number; pull_air: number; gb_bbe: number
  woba_num: number; woba_den: number; ev_sum: number; ev_n: number; hh_n: number
}

export type MetricKey = 'woba' | 'tto' | 'k' | 'bb' | 'hr' | 'brl' | 'ev' | 'hh' | 'ap' | 'gb'

export type Metric = {
  key: MetricKey
  label: string
  /** one line saying what it counts, shown under the picker */
  what: string
  /** which count the sample is, for "n = ..." beside a number */
  sampleOf: 'PA' | 'batted balls'
  format: (v: number) => string
  from: (r: LabRow) => number | null
}

const frac = (a: number, b: number): number | null => (b > 0 ? a / b : null)
const pct = (d: number) => (v: number) => `${(v * 100).toFixed(d)}%`

export const METRICS: Metric[] = [
  { key: 'woba', label: 'wOBA', what: 'Production: every way a plate appearance can end, weighted by what it is worth.', sampleOf: 'PA', format: v => v.toFixed(3).replace(/^0/, ''), from: r => frac(r.woba_num, r.woba_den) },
  { key: 'tto', label: 'TTO share', what: 'The share of plate appearances that end in a strikeout, walk or home run.', sampleOf: 'PA', format: pct(1), from: r => frac(r.k + r.bb + r.hr, r.pa) },
  { key: 'k', label: 'Strikeout rate', what: 'Strikeouts per plate appearance.', sampleOf: 'PA', format: pct(1), from: r => frac(r.k, r.pa) },
  { key: 'bb', label: 'Walk rate', what: 'Walks per plate appearance.', sampleOf: 'PA', format: pct(1), from: r => frac(r.bb, r.pa) },
  { key: 'hr', label: 'Home run rate', what: 'Home runs per plate appearance.', sampleOf: 'PA', format: pct(1), from: r => frac(r.hr, r.pa) },
  { key: 'brl', label: 'Barrel rate', what: 'Batted balls hit at the speed and angle that most often become extra bases.', sampleOf: 'batted balls', format: pct(1), from: r => frac(r.barrel, r.n_bbe) },
  { key: 'ev', label: 'Exit velocity', what: 'Average speed off the bat on tracked batted balls.', sampleOf: 'batted balls', format: v => `${v.toFixed(1)} mph`, from: r => frac(r.ev_sum, r.ev_n) },
  { key: 'hh', label: 'Hard-hit share', what: 'Batted balls hit 95 mph or harder.', sampleOf: 'batted balls', format: pct(1), from: r => frac(r.hh_n, r.ev_n) },
  { key: 'ap', label: 'Air pull rate', what: 'Pulled fly balls, line drives and popups as a share of all batted balls.', sampleOf: 'batted balls', format: pct(1), from: r => frac(r.pull_air, r.n_bbe) },
  { key: 'gb', label: 'Ground-ball share', what: 'Ground balls as a share of all batted balls.', sampleOf: 'batted balls', format: pct(0), from: r => frac(r.gb_bbe, r.n_bbe) },
]
export const METRIC = Object.fromEntries(METRICS.map(m => [m.key, m])) as Record<MetricKey, Metric>

/** a hitter ready to plot: where he sits between K, BB and HR (shares of the three, summing to 1) and every measure */
export type Dot = { id: number; name: string; team: string | null; season: number; pa: number; bbe: number; shares: [number, number, number]; v: Record<MetricKey, number | null> }

export function toDot(r: LabRow): Dot | null {
  const t = r.k + r.bb + r.hr
  if (!t || !r.pa) return null
  const v = Object.fromEntries(METRICS.map(m => [m.key, m.from(r)])) as Record<MetricKey, number | null>
  return { id: r.batter_id, name: r.name ?? `Player ${r.batter_id}`, team: r.team, season: r.season, pa: r.pa, bbe: r.n_bbe, shares: [r.k / t, r.bb / t, r.hr / t], v }
}

/** hitters with a full set of measures: the lab's comparisons need every measure for the same hitter, so a hitter missing one is left out of them (and the page says how many that is) */
export const isComplete = (d: Dot): boolean => METRICS.every(m => d.v[m.key] != null)

export const MIN_PA_CHOICES = [150, 300, 450] as const
export const DEFAULT_MIN_PA = 300

/** what the lab calls each comparison group; the keys are what stats.ts fits */
export const GROUPS: { label: string; keys: MetricKey[] }[] = [
  { label: 'TTO share as one number', keys: ['tto'] },
  { label: 'Strikeouts, walks and home runs as three rates', keys: ['k', 'bb', 'hr'] },
  { label: 'Contact quality (exit velocity, hard-hit, barrel)', keys: ['ev', 'hh', 'brl'] },
  { label: 'Ground-ball share and air pull', keys: ['gb', 'ap'] },
]
export const ALL_PREDICTORS: MetricKey[] = ['k', 'bb', 'hr', 'ev', 'hh', 'brl', 'gb', 'ap']

/** One plain sentence per measure on why it leans where it does on the triangle: baseball mechanics, not a forecast. Shown beside the sentence the page works out from the hitters themselves. */
export const WHY: Record<MetricKey, string> = {
  woba: 'wOBA counts what each plate appearance produced, so it rises with home runs and walks and falls with strikeouts.',
  tto: 'TTO share is how often a plate appearance ends without the ball being put in play. The triangle shows only the mix of the three, so a hitter can land anywhere on it with a high or a low share.',
  k: 'The strikeout corner is where strikeouts make up most of a hitter’s three outcomes, so strikeout rate is highest there by construction.',
  bb: 'The walk corner is where walks make up most of a hitter’s three outcomes, so walk rate is highest there by construction.',
  hr: 'The home-run corner is where home runs make up most of a hitter’s three outcomes, so home-run rate is highest there by construction.',
  brl: 'A barrel is a ball hit hard at the angle that most often carries. Those are the balls that leave the park, so barrel rate rises toward the home-run corner.',
  ev: 'Exit velocity is how hard the ball comes off the bat. Hitters who hit it harder have more home runs, so it rises toward the home-run corner.',
  hh: 'Hard-hit share counts balls hit 95 mph or harder, the speeds home runs need, so it rises toward the home-run corner.',
  ap: 'Pulled balls in the air are the batted balls most often hit for home runs, so air-pull rate rises toward the home-run side.',
  gb: 'A ground ball cannot leave the park, so hitters who hit many of them have few home runs. They land on the strikeout and walk side, away from the home-run corner.',
}
