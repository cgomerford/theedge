'use client'

// Shared client state for player follows across the Stats Podium and Leaderboard Table.
// Backed by the real POST /api/follow endpoint (persisted to player_follows and synced to /me dashboard).

import { useEffect, useState } from 'react'
import { openSignup } from '@/components/signup/openSignup'

type Listener = (ids: Set<number>) => void

let sharedIds = new Set<number>()
let hydrated = false
const listeners = new Set<Listener>()

function broadcast(next: Set<number>) {
  sharedIds = next
  for (const fn of listeners) fn(new Set(next))
}

export function usePlayerFollows(initialIds: number[], signedIn: boolean, signupSource: string) {
  const [followed, setFollowed] = useState<Set<number>>(() => {
    if (!hydrated) {
      sharedIds = new Set(initialIds)
      hydrated = true
    }
    return new Set(sharedIds)
  })
  const [busyId, setBusyId] = useState<number | null>(null)
  const [limitHit, setLimitHit] = useState(false)

  // Keep synced when server-provided initialIds change (e.g. tab/account switch)
  const key = initialIds.join(',')
  useEffect(() => {
    broadcast(new Set(initialIds))
    // Clean up legacy local-only key so fake local follows never linger
    try {
      window.localStorage.removeItem('x9lab_followed_players')
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    const fn: Listener = next => setFollowed(next)
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  }, [])

  async function toggleFollow(playerId: number, playerName: string, e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (!signedIn) {
      openSignup(signupSource)
      return
    }
    if (busyId === playerId) return

    const wasFollowing = sharedIds.has(playerId)
    const optimistic = new Set(sharedIds)
    if (wasFollowing) optimistic.delete(playerId)
    else optimistic.add(playerId)
    broadcast(optimistic)
    setBusyId(playerId)
    setLimitHit(false)

    try {
      const res = await fetch('/api/follow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'player', ref: String(playerId), name: playerName }),
      })
      const json = (await res.json()) as { ok: boolean; following?: boolean; error?: string }
      if (json.ok) {
        const confirmed = new Set(sharedIds)
        if (json.following) confirmed.add(playerId)
        else confirmed.delete(playerId)
        broadcast(confirmed)
      } else {
        // Revert optimistic update
        const reverted = new Set(sharedIds)
        if (wasFollowing) reverted.add(playerId)
        else reverted.delete(playerId)
        broadcast(reverted)
        if (json.error === 'limit') setLimitHit(true)
        if (json.error === 'signin') openSignup(signupSource)
      }
    } catch {
      const reverted = new Set(sharedIds)
      if (wasFollowing) reverted.add(playerId)
      else reverted.delete(playerId)
      broadcast(reverted)
    } finally {
      setBusyId(null)
    }
  }

  return { followed, busyId, limitHit, toggleFollow }
}
