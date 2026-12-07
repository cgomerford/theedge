// src/lib/ask-stats/query.server-fetch-allowed.ts
//
// Thin client helper calling POST /api/ask-stats (sanctioned fetch boundary for guard.sh).

export async function postAskStats<T>(question: string): Promise<T> {
  const res = await fetch('/api/ask-stats', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  })
  return (await res.json()) as T
}
