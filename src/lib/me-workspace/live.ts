// src/lib/me-workspace/live.ts
//
// Builds the REAL KPI strip and schedule module for the detected desk mode from data the /me page
// already loads. Pure: no fetching here, so it is unit-tested and never fans out in render.
//
// Honesty rules (CLAUDE.md §1, §10):
//   - cards without a real source (Trade-chip exposure, Rumor velocity, 40-man spots, Rule 5 exposure,
//     Offseason grade) are not built here: they exist only as preview fixtures
//   - the percentile card is a plain average of Savant percentiles (cockpit.gauges.rating); it is NOT
//     regressed yet, so it is labelled "Avg MLB percentile", not "Regressed"
//   - the form card counts player_form_signals (results-based), so it is "Form signals", not "Process pulse"

import { formatPercentile, plural } from '../formatters'
import { daysUntil } from './season-mode'
import type { KpiCard, ModeContent, ScheduleItem, SeasonalMode } from './types'

export type LiveInputs = {
  today: string
  isPro: boolean
  players: number
  pitchers: number
  teams: number
  freeLimits: { player: number; team: number }
  gauges: { rating: number | null; rated: number; heating: number; cooling: number }
  watchAlerts14d: number
  statFlags: number
  roster30d: number
  games: { id: string; date: string; title: string; detail: string; href: string | null }[]
  calendar: { springStart: string | null; openingDay: string | null } | null
}

export function buildLiveContent(mode: SeasonalMode, x: LiveInputs): ModeContent {
  const roster: KpiCard = {
    id: 'roster',
    label: 'Followed roster',
    value: `${plural(x.players, 'player')} · ${plural(x.teams, 'club')}`,
    brief: `${plural(x.pitchers, 'pitcher')} and ${plural(x.players - x.pitchers, 'hitter')} you follow.`,
    method: x.isPro
      ? 'Count of active follows · Pro has no follow limit'
      : `Count of active follows · Free plan holds ${plural(x.freeLimits.player, 'player')} and ${plural(x.freeLimits.team, 'club')}`,
    bar: x.isPro ? null : { pct: Math.min(100, Math.round((x.players / Math.max(1, x.freeLimits.player)) * 100)), tone: 'orange' },
    href: '#players',
  }

  const signalsTotal = x.watchAlerts14d + x.statFlags
  const signals: KpiCard = {
    id: 'signals',
    label: 'Active signals',
    value: String(signalsTotal),
    brief:
      signalsTotal === 0
        ? 'Nothing has fired for your follows in the last 14 days.'
        : `${plural(signalsTotal, 'signal')} for your follows: watch rules and stat flags.`,
    method: `${plural(x.watchAlerts14d, 'watch rule')} fired (14 days) · ${plural(x.statFlags, 'stat flag')} (form swings, results vs contact, roster moves)`,
    bar: null,
    href: '#alerts',
  }

  if (mode === 'offseason_lockout') {
    const items: ScheduleItem[] = []
    if (x.calendar?.springStart && daysUntil(x.today, x.calendar.springStart) >= 0)
      items.push({ id: 'spring', date: x.calendar.springStart, kind: 'countdown', title: 'Spring training games begin', detail: 'MLB season calendar', href: null })
    if (x.calendar?.openingDay && daysUntil(x.today, x.calendar.openingDay) >= 0)
      items.push({ id: 'opening', date: x.calendar.openingDay, kind: 'countdown', title: 'Opening Day', detail: 'MLB season calendar', href: null })
    return {
      kpis: [
        roster,
        {
          id: 'moves',
          label: '30-day roster moves',
          value: String(x.roster30d),
          brief:
            x.roster30d === 0
              ? 'No transactions for your clubs in the last 30 days.'
              : `${plural(x.roster30d, 'transaction')} touched your clubs in the last 30 days.`,
          method: 'Trades, signings, DFAs, releases and IL moves for followed clubs · MLB Stats API transactions',
          bar: null,
          href: '#alerts',
        },
        signals,
      ],
      schedule: {
        title: 'Key offseason dates',
        sub: 'Countdown to spring',
        items,
        emptyNote: 'The MLB calendar for next season is not published yet. Roster moves are listed below.',
        foot: 'Dates from the MLB Stats API season calendar.',
      },
    }
  }

  const form: KpiCard = {
    id: 'form',
    label: 'Form signals',
    value: `${x.gauges.heating} up · ${x.gauges.cooling} down`,
    brief:
      x.gauges.heating + x.gauges.cooling === 0
        ? 'No follow has a current heating or cooling signal.'
        : `${plural(x.gauges.heating, 'follow')} heating, ${plural(x.gauges.cooling, 'follow')} cooling.`,
    method: 'Latest heating/cooling signal per follow (player_form_signals, results-based) · not yet weighted by R(n)',
    bar: null,
    href: '#trends',
  }

  const rating = x.gauges.rating
  const pctile: KpiCard = {
    id: 'pctile',
    label: 'Avg MLB percentile',
    value: formatPercentile(rating),
    brief:
      rating == null
        ? x.isPro
          ? 'Needs at least one follow with four or more qualified Savant percentiles.'
          : 'Pro: the average Savant percentile across your follows.'
        : `Your follows average the ${formatPercentile(rating)} percentile on Savant's leaderboards.`,
    method: `Plain mean of Savant percentiles across ${plural(x.gauges.rated, 'qualified follow')} · not yet regressed toward league average`,
    bar: rating == null ? null : { pct: rating, tone: rating >= 67 ? 'orange' : rating >= 34 ? 'stone' : 'blue' },
    href: '/me/compare',
  }

  return {
    kpis: [roster, form, signals, pctile],
    schedule: {
      title: 'On the schedule',
      sub: mode === 'trade_deadline' ? 'Next followed games' : 'Next followed games & probables',
      items: x.games.map(g => ({ ...g, kind: 'game' as const })),
      emptyNote: 'No upcoming games on file for your follows.',
      foot: null,
    },
  }
}
