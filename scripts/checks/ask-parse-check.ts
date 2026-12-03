// scripts/checks/ask-parse-check.ts
//
// Reliability check for the "Ask the stats" phrase parser (src/lib/ask/parse.ts). Runs each phrase RUNS times against the real model and compares the fields
// that matter with what the phrase should produce, so a prompt or model change can be judged by numbers. It spends a few cents; it is NOT part of the build.
//   node --env-file=.env.local node_modules/.bin/tsx scripts/checks/ask-parse-check.ts [runs]
import { parseQuestion } from '../../src/lib/ask/parse'
import type { AskSpec } from '../../src/lib/ask/spec'

type Check = (s: AskSpec) => string | null   // null = ok, else what was wrong
const has = (v: string | null, w: string) => !!v && v.toLowerCase().includes(w.toLowerCase())
const eq = <T,>(name: string, got: T, want: T): string | null => (got === want ? null : `${name}=${JSON.stringify(got)} want ${JSON.stringify(want)}`)
const CASES: { q: string; checks: Check[] }[] = [
  { q: 'Bryce harper record at Nationals Park', checks: [s => (has(s.player, 'harper') ? null : `player=${s.player}`), s => (has(s.place, 'nationals park') ? null : `place=${s.place}`), s => eq('relation', s.relation, 'at')] },
  { q: 'Bryce Harper vs Washington', checks: [s => (has(s.place, 'washington') ? null : `place=${s.place}`), s => eq('relation', s.relation, 'vs')] },
  { q: 'what is bryce harpers stats in washington', checks: [s => (has(s.place, 'washington') ? null : `place=${s.place}`), s => eq('relation', s.relation, 'in')] },
  { q: 'Aaron Judge HR in a World Series since 2022', checks: [s => eq('game_type', s.game_type, 'world_series'), s => eq('from', s.from_season, 2022), s => eq('to', s.to_season, null), s => (s.stats.includes('hr') ? null : `stats=${s.stats}`)] },
  { q: 'Gerrite coles numbers with RISP then', checks: [s => (has(s.player, 'cole') ? null : `player=${s.player}`), s => eq('situation', s.situation, 'risp'), s => eq('place', s.place, null)] },
  { q: 'Gerrit Cole with RISP in the postseason since 2022', checks: [s => eq('situation', s.situation, 'risp'), s => eq('game_type', s.game_type, 'postseason'), s => eq('from', s.from_season, 2022), s => eq('place', s.place, null)] },
  { q: 'Judge OPS with two outs in the 9th against the Red Sox', checks: [s => (has(s.place, 'red sox') ? null : `place=${s.place}`), s => eq('relation', s.relation, 'vs'), s => (s.situation ? null : 'no situation'), s => (s.unsupported.length ? null : 'second situation not flagged')] },
  { q: 'Ohtani home runs at Dodger Stadium in 2024', checks: [s => (has(s.place, 'dodger') ? null : `place=${s.place}`), s => eq('relation', s.relation, 'at'), s => eq('from', s.from_season, 2024), s => eq('to', s.to_season, 2024)] },
  { q: 'Mookie Betts average vs lefties last season', checks: [s => eq('situation', s.situation, 'vl'), s => eq('from', s.from_season, 2025), s => eq('to', s.to_season, 2025), s => eq('place', s.place, null)] },
  { q: 'Skubal ERA with the Tigers', checks: [s => (has(s.place, 'tigers') ? null : `place=${s.place}`), s => eq('relation', s.relation, 'with'), s => (s.stats.includes('era') ? null : `stats=${s.stats}`)] },
  { q: 'Juan Soto OBP in July', checks: [s => eq('situation', s.situation, '7'), s => eq('place', s.place, null)] },
  { q: 'Freddie Freeman full count OPS career', checks: [s => eq('situation', s.situation, 'fc'), s => eq('from', s.from_season, null)] },
  { q: 'Paul Skenes strikeouts in the 2025 NLDS', checks: [s => eq('game_type', s.game_type, 'division_series'), s => eq('from', s.from_season, 2025)] },
  { q: 'Cal Raleigh home runs on the road', checks: [s => eq('situation', s.situation, 'a')] },
]

async function main() {
  const runs = Number(process.argv[2] ?? 4)
  let ok = 0, total = 0
  for (const c of CASES) {
    const results = await Promise.all(Array.from({ length: runs }, () => parseQuestion(c.q, '2026-11-14')))
    const problems = results.map(s => (s ? c.checks.map(f => f(s)).filter(Boolean).join('; ') : 'parse failed'))
    const pass = problems.filter(p => !p).length
    ok += pass; total += runs
    console.log(`${pass === runs ? 'PASS' : 'FAIL'} ${pass}/${runs}  ${c.q}`)
    for (const p of new Set(problems.filter(Boolean))) console.log(`       ${p}`)
  }
  console.log(`\n${ok}/${total} runs correct (${Math.round((ok / total) * 100)}%)`)
}
main()
