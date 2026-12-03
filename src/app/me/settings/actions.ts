'use server'

import { revalidatePath } from 'next/cache'
import { getCurrentSubscriber } from '@/lib/auth'
import { toggleFollow } from '@/lib/follows'
import { setEmailFrequency } from '@/lib/watch-rules'
import type { EmailFrequency } from '@/lib/watch-catalog'
import { findTeamBySlug } from '@/lib/teams'
import { createAdminClient } from '@/lib/supabase'
import { log } from '@/lib/log'

export async function updateEmailCadenceAction(freq: EmailFrequency): Promise<{ ok: boolean; error?: string }> {
  const sub = await getCurrentSubscriber()
  if (!sub) return { ok: false, error: 'Sign in required' }
  if (freq !== 'off' && freq !== 'daily' && freq !== 'weekly') return { ok: false, error: 'Invalid option' }
  const ok = await setEmailFrequency(sub.id, freq)
  if (!ok) return { ok: false, error: 'Could not save email setting' }
  revalidatePath('/me/settings')
  revalidatePath('/me')
  return { ok: true }
}

export async function togglePlayerFollowAction(playerId: number, playerName: string): Promise<{ ok: boolean; error?: string }> {
  const sub = await getCurrentSubscriber()
  if (!sub) return { ok: false, error: 'Sign in required' }
  const res = await toggleFollow(sub, 'player', String(playerId), playerName)
  if (!res.ok) return { ok: false, error: res.error === 'limit' ? 'Free follow cap reached' : 'Could not update follow' }
  revalidatePath('/me/settings')
  revalidatePath('/me')
  return { ok: true }
}

export async function toggleClubFollowAction(slug: string): Promise<{ ok: boolean; error?: string }> {
  const sub = await getCurrentSubscriber()
  if (!sub) return { ok: false, error: 'Sign in required' }
  const team = findTeamBySlug(slug)
  if (!team) return { ok: false, error: 'Unknown club' }
  const res = await toggleFollow(sub, 'team', team.slug, team.name)
  if (!res.ok) return { ok: false, error: res.error === 'limit' ? 'Free club cap reached (3 clubs). Upgrade to Pro for unlimited clubs.' : 'Could not update club' }
  revalidatePath('/me/settings')
  revalidatePath('/me')
  return { ok: true }
}

export async function setPrimaryClubAction(slug: string): Promise<{ ok: boolean; error?: string }> {
  const sub = await getCurrentSubscriber()
  if (!sub) return { ok: false, error: 'Sign in required' }
  if (!sub.teams.includes(slug)) return { ok: false, error: 'Follow the club first' }
  const { error } = await createAdminClient()
    .from('subscribers')
    .update({ primary_team: slug })
    .eq('id', sub.id)
  if (error) {
    log.error('settings:primaryClub', 'update failed', error.message)
    return { ok: false, error: 'Could not save primary club' }
  }
  revalidatePath('/me/settings')
  revalidatePath('/me')
  return { ok: true }
}
