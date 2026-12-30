// src/lib/called-shot/name.ts
//
// The name shown on the leaderboards. Checked in the browser as a hint and again on the server before it is saved.

export const NAME_MIN = 2, NAME_MAX = 16
const RESERVED = ['thedata', 'data', 'x9lab', 'xlab9', 'admin', 'administrator', 'moderator', 'mod', 'support', 'official', 'calledshot', 'mlb', 'you', 'null', 'undefined']
// Words that never belong on a public board. Matched after look-alike digits are turned back into letters.
const ANYWHERE = ['fuck', 'shit', 'cunt', 'nigg', 'faggot', 'whore', 'slut', 'bitch', 'wanker', 'penis', 'vagina', 'pussy', 'asshole', 'arsehole', 'bastard', 'retard', 'nazi', 'hitler', 'rapist', 'porn', 'jizz', 'dildo', 'tranny', 'wetback', 'twat', 'bollock', 'dickhead', 'cocksuck', 'motherf', 'pedo', 'paedo', 'killyourself', 'kkk']
const WHOLE = ['ass', 'cock', 'dick', 'cum', 'tit', 'tits', 'fag', 'spic', 'coon', 'dyke', 'rape', 'anal', 'anus', 'hoe', 'sex', 'kys', 'isis', 'homo', 'prick', 'piss', 'wank', 'chink', 'kike', 'paki', 'gook']
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b' }

/** Doubled letters down to one, so "shiiit" is still caught. Only used for words that stay longer than three letters, or ordinary names get caught too. */
const squash = (s: string) => s.replace(/(.)\1+/g, '$1')
export const nameKey = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
export function checkName(input: unknown): { ok: true; name: string; key: string } | { ok: false; error: string } {
  const name = String(input ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()
  if (name.length < NAME_MIN || name.length > NAME_MAX) return { ok: false, error: `Use ${NAME_MIN} to ${NAME_MAX} characters.` }
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._'’-]*$/u.test(name)) return { ok: false, error: 'Use letters, numbers, spaces, dots and dashes.' }
  const key = nameKey(name)
  if (key.length < NAME_MIN) return { ok: false, error: 'Use at least two plain letters or numbers.' }
  if (RESERVED.includes(key)) return { ok: false, error: 'That name is taken. Try another.' }
  const plain = [...key].map(c => LEET[c] ?? c).join(''), flat = squash(plain), words = name.toLowerCase().split(/[^\p{L}\p{N}]+/u).map(w => [...nameKey(w)].map(c => LEET[c] ?? c).join(''))
  const rude = ANYWHERE.some(w => plain.includes(w) || (squash(w).length > 3 && flat.includes(squash(w)))) || WHOLE.some(w => words.includes(w) || plain === w)
  if (rude) return { ok: false, error: 'Choose a different name. This one shows on a public board.' }
  return { ok: true, name, key }
}
