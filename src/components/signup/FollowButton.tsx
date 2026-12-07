'use client'

import { useState } from 'react'
import { openSignup } from './openSignup'
import { FOLLOW_LIMIT_MESSAGE } from './copy'
import FollowRulesDialog from './FollowRulesDialog'

type Props = {
  kind: 'player' | 'team'
  refId: string
  name: string
  signedIn: boolean
  following: boolean
  atLimit: boolean
  /** Required, never defaulted: decides which rules the post-follow dialog lets you tick. */
  isPro: boolean
}

// Signed out: opens the signup pop-up (source "follow"). Signed in: toggles the follow. At the limit, shows only the limit message.
export default function FollowButton({ kind, refId, name, signedIn, following: initial, atLimit: initialAtLimit, isPro }: Props) {
  const [following, setFollowing] = useState(initial)
  const [limited, setLimited] = useState(false)
  const [busy, setBusy] = useState(false)
  const [askRules, setAskRules] = useState(false)

  async function onClick() {
    if (!signedIn) {
      openSignup('follow')
      return
    }
    if (!following && initialAtLimit) {
      setLimited(true)
      return
    }
    setBusy(true)
    try {
      const res = await fetch('/api/follow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, ref: refId, name }),
      })
      const json = (await res.json()) as { ok: boolean; following?: boolean; error?: string }
      if (json.ok) {
        setFollowing(Boolean(json.following))
        if (json.following && kind === 'player') setAskRules(true)   // offer to set up rules for him, right after the follow
        setLimited(false)
      } else if (json.error === 'limit') {
        setLimited(true)
      }
    } catch {
      /* leave the button as it was */
    } finally {
      setBusy(false)
    }
  }

  if (limited) return <span style={{ fontSize: 14, fontWeight: 700 }}>{FOLLOW_LIMIT_MESSAGE}</span>

  return (
    <>
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-pressed={signedIn ? following : undefined}
      style={{
        padding: '9px 16px',
        minHeight: 40,
        fontSize: 14,
        fontWeight: 800,
        borderRadius: 6,
        cursor: 'pointer',
        border: following ? '1px solid #FF5722' : '1px solid #FF5722',
        background: following ? '#FFF2EC' : '#FF5722',
        color: following ? '#C83B0E' : '#FFFFFF',
      }}
    >
      <span>{following ? 'Following' : '+ Follow'}</span>
    </button>
    {askRules && <FollowRulesDialog playerId={Number(refId)} playerName={name} isPro={isPro} onClose={() => setAskRules(false)} />}
    </>
  )
}
