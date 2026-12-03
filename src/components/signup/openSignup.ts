// Routes any client-side signup prompt directly to the dedicated /signup page (preserving source and return_to).
// OPEN_SIGNUP_EVENT stays exported for compatibility with any listeners still mounted.
export const OPEN_SIGNUP_EVENT = 'x9-open-signup'

export function openSignup(source: string) {
  if (typeof window === 'undefined') return
  const params = new URLSearchParams()
  if (source) params.set('source', source)
  const current = window.location.pathname + window.location.search
  if (current && current !== '/signup' && current !== '/login') {
    params.set('return_to', current)
  }
  const qs = params.toString()
  window.location.assign(qs ? `/signup?${qs}` : '/signup')
}
