// src/lib/mlb-hub/types.ts
//
// Plain types for the /mlb hub (no imports from server code, so client components can use them). Two shapes:
//   HubSnapshot  one row of mlb_hub_snapshot: the modules everyone sees, written nightly by scripts/sync_mlb_hub_snapshot.py.
//   HubViewer    the private answer of /api/me/hub for one person, built per request from stored rows (no live fan-out).
// Rules that apply to every field here: a missing fact is null or [] (never invented); every number that reaches the page carries its sample; no Edge Score, no lean, no prediction.

export type SeasonPhase = 'spring' | 'regular' | 'postseason' | 'offseason'   // getSeasonState's 'preseason' is stored as 'spring'

// ───────────────────────── the shared snapshot ─────────────────────────

export type HubTeamRef = { id: number; abbr: string }
export type HubProbable = { id: number; name: string }

export type HubGame = {
  gamePk: number
  slug: string
  away: HubTeamRef
  home: HubTeamRef
  firstPitch: string                         // ISO 8601, UTC
  timeLabel: string                          // preformatted by the job: "6:45 PM ET · 3:45 PM PT"
  probables: { away: HubProbable | null; home: HubProbable | null }   // null until the club posts one
  /** One plain sentence built only from facts already stored for the scout report or game page (pitch mix against the lineup's handedness, shape matchups). null when none exist. Never a score, lean or prediction. */
  matchup_line: string | null
  /** set on a finished game: the hub shows a few of these from the season just played when there is nothing on tonight, so a visitor always has a game to open */
  final?: { awayScore: number; homeScore: number; date: string; note: string | null }
}

export type HubLeaderRow = { id: number; name: string; team: string; teamId: number | null; value: string; games: number | null }   // games = the sample behind a postseason number
export type HubLeaderGroup = { label: string; unit: string | null; rows: HubLeaderRow[] }
export type HubLeaders = {
  board: 'regular' | 'postseason'            // postseason only while it is on and for 7 days after its last game
  season: number
  groups: HubLeaderGroup[]
} | null

export type HubArticle = { slug: string; title: string; published_at: string | null; hero_image: string | null }

export type HubFarmHitter = { playerId: number; name: string; team: string; teamId: number | null; ops: number; level: 'AAA' | 'AA' }
/** Minor-league pitches graded against MLB. Empty until that pipeline exists; the shape below is a placeholder to be fixed with it. */
export type HubFarmPitch = { playerId: number; name: string; level: 'AAA' | 'AA' | 'A+' | 'A'; pitchType: string; n: number; line: string }   // n = pitches behind the line; line = the plain description with its number
export type HubFarm = { aaa: HubFarmHitter[]; aa: HubFarmHitter[]; pitches: HubFarmPitch[] }

export type HubKeyDate = { date: string; label: string; note?: string; star?: boolean }

export type HubNews = { title: string; source: string; url: string; published_at: string | null }   // null when the source has no time

/**
 * One pitch type of one pitcher on the Pitch Shape Lab's league heat map (src/lib/mlb-hub/snapshot.ts builds it from pitch_shape_pitcher and pitch_shape_cells). hb is arm-side positive (left-handers are
 * flipped to match) and ivb is induced vertical break, both in inches. `map.src` is a small PNG (data: URI) of the league's whiffs per swing for that pitch type and hand, blue to red on the lab's scale and
 * transparent where the league has too few swings; it covers `span` inches square from (hb0, ivb0) at the bottom left, and the browser smooths it when drawn large.
 */
export type HubShapeSpotlight = {
  pitcherId: number; name: string; team: string; teamId: number | null; season: number; hand: 'R' | 'L'
  pitchType: string; pitchName: string
  n: number; velo: number; ivb: number; hb: number
  swings: number; whiffs: number              // his own, this pitch type this season
  veloPctile: number | null                   // share of the pitchers who threw it 100+ times who throw it slower, 0 to 100
  ridePctile: number | null                   // the same for induced vertical break
  nLeague: number                              // those pitchers
  leagueAvg: { hb: number; ivb: number }       // where the average pitch of this type and hand sits
  others: { name: string; hb: number; ivb: number }[]   // a few other pitchers' averages (last names), to show the spread
  map: { src: string; hb0: number; ivb0: number; span: number; leagueSwings: number }
}

export type HubFeatured = {
  statOfTheDay: {
    date: string; n: number; games: number
    hardest: { mph: number; feet: number | null; batter: string; batterId: number; team: string; event: string } | null
    longestHr: { feet: number; mph: number | null; batter: string; batterId: number; team: string } | null
  } | null
  shapeSpotlight: HubShapeSpotlight | null
  labSpotlight: { batterId: number; name: string; team: string; year: number } | null   // the home-run leader the batter-lab preview is drawn for
} | null

export type HubSnapshot = {
  snapshot_date: string                      // YYYY-MM-DD, ET
  season_phase: SeasonPhase
  built_at: string                           // ISO
  games: HubGame[]
  leaders: HubLeaders
  articles: HubArticle[]
  farm: HubFarm
  key_dates: HubKeyDate[]
  news: HubNews[]
  featured: HubFeatured
}

// ───────────────────────── the personal answer ─────────────────────────

export type FollowCard = {
  kind: 'player' | 'team'
  id: number                                 // MLB person id or team id
  name: string
  chip: string                               // initials, or the club abbreviation for a team
  img: string
  href: string
  team: string | null                        // club abbreviation, or the level (AAA, AA, A+, A) for a minor leaguer
  pos: string | null
  level: 'AAA' | 'AA' | 'A+' | 'A' | null    // set only for a minor leaguer
  gameHref: string | null                    // the game that line is about (tonight's pre-game read, or the post-game report of his last game)
  today: string                              // what he does today: "Pitches tonight · 6:45 PM ET v ATL", or his last game line, or ''
  form: 'heating' | 'cooling' | null         // the latest form signal (player_form_signals), the same one My x9Lab reads
}

export type TeamSnapshot = {                 // the same fields /me reads (FollowedTeam in src/lib/follows/me-data.ts)
  slug: string; name: string; abbrev: string; id: number; record: string | null
  last: { slug: string; date: string; label: string; final: boolean; result: string | null } | null
  next: { slug: string; date: string; label: string; final: boolean; result: string | null } | null
}

export type HubUpdateType = 'roster' | 'form' | 'shape' | 'location' | 'mix' | 'prospect' | 'tracked'
export type HubUpdate = {
  id: string                                 // stable, so "seen" state survives a reload
  type: HubUpdateType
  proOnly: boolean
  date: string                               // YYYY-MM-DD the change was found
  text: string                              // plain description, with its numbers
  sample: string | null                     // "61 pitches this month vs 1,240 this season"; null only when the update carries no number
  subject: { kind: 'player' | 'team'; id: number; name: string; teamId?: number | null } | null   // who it is about, and his club, so the row can show a headshot and a club logo
  href: string
}

export type JumpBackKind = 'player' | 'lab' | 'game' | 'ask' | 'saved_view' | 'farm_board'
export type JumpBackItem = { kind: JumpBackKind; refId: string; label: string; href: string; viewedAt: string }

export type PitcherWatch = {                 // a followed pitcher who is tonight's probable starter (Pro)
  id: number; name: string; img: string; href: string
  gamePk: number; slug: string
  opponent: string                           // "v ATL" or "at NYM"
  timeLabel: string                          // "6:45 PM ET"
  watch: string | null                       // one line from his latest stored signal; null when there is none (the card then shows only the time and the link)
}

export type ProspectCard = {                 // a followed minor leaguer (Pro)
  id: number; name: string; img: string; href: string
  level: 'AAA' | 'AA' | 'A+' | 'A'; team: string
  tracked: boolean                           // true when his pitches are in our shape tables for that level
  line: string                               // tracked: his most-thrown pitches with speed; otherwise his box-score line
  sample: string | null                      // the pitches behind the tracked line
  note: string | null                        // e.g. "Shapes appear when he pitches somewhere tracked."
}

export type RulesSummary = { count: number; email: 'off' | 'daily' | 'weekly' | null; items: string[] }   // email null = no email setting stored yet

type HubViewerBase = {
  followsTotal: number
  follows: FollowCard[]                      // every follow, players first then teams (the island shows six)
  team: TeamSnapshot | null                  // the first followed team
  updates: HubUpdate[]
  jumpBack: JumpBackItem[]
}

export type HubViewerOut = { tier: 'out' }   // sent with HTTP 401, before any other work

export type HubViewerFree = HubViewerBase & {
  tier: 'free'
  updates: (HubUpdate & { proOnly: false })[]   // proOnly updates are removed on the server
  hasProUpdates: boolean                     // true when at least one hidden update exists; nothing else about it is sent
  pitchersTonight: []
  prospects: []
  rules: null
}

export type HubViewerPro = HubViewerBase & {
  tier: 'pro'
  pitchersTonight: PitcherWatch[]
  prospects: ProspectCard[]
  rules: RulesSummary                        // count of active watch rules; email is null until a setting exists
  farmPitches: HubFarmPitch[]                // the snapshot's minor-league pitches graded against MLB (Pro only; [] until that pipeline exists)
}

export type HubViewer = HubViewerOut | HubViewerFree | HubViewerPro
