// Wording shared by /signup and account prompts. Every line matches real features shipped in code.
import { FREE_FOLLOW_LIMITS } from '@/lib/pricing'

export const SIGNUP_KICKER = 'CREATE YOUR ACCOUNT'
export const SIGNUP_HEADLINE = 'Your own MLB desk, free in ten seconds.'
export const SIGNUP_SUBHEAD = 'No password and no card. Just your email for a one-click sign-in link.'
export const SIGNUP_BENEFITS = [
  `Follow up to ${FREE_FOLLOW_LIMITS.players} players and ${FREE_FOLLOW_LIMITS.teams} clubs on your My x9Lab board.`,
  'Free post-game Watch Rules for velocity dips, new pitch usage, and roster moves.',
  'Pitching Lab, Batting Lab, Sequencing, Three True Outcomes, Situational Craft, and 5-level Pitch Shape (Four-seam & Sweeper).',
  'Pre-game scout report summaries, bullpen availability, and postgame recaps for every game.',
  '10 Ask the Stats questions a day in plain English, plus downloadable Statcast graphs.',
]
export const SIGNUP_NOTE = 'Free account. We send your sign-in link and occasional product updates — unsubscribe anytime.'
export const SIGNUP_BUTTON = 'Create free account'
export const SIGNUP_SENT = 'Check your email for your sign-in link.'
export const INLINE_ASK_LINE = 'Follow your players, set free watch rules, and get 10 Ask the Stats lookups a day. Free.'
export const FOLLOW_LIMIT_MESSAGE = `You're following the most a free account can: ${FREE_FOLLOW_LIMITS.players} players and ${FREE_FOLLOW_LIMITS.teams} teams. Unfollow one to track another, or upgrade to Pro for unlimited follows.`
