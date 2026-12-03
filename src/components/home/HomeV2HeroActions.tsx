'use client'

import Link from 'next/link'
import { useAccount } from '@/components/header/useAccount'
import { signupHref } from '@/lib/site'

export default function HomeV2HeroActions({
  reportHref,
  reportLabel,
  source = 'home_v2_hero',
}: {
  reportHref: string
  reportLabel: string
  source?: string
}) {
  const acct = useAccount()
  const signedIn = acct.state === 'free' || acct.state === 'pro'

  return (
    <div className="hv2-actions">
      {signedIn ? (
        <Link href="/me" className="hv2-btn hv2-btn-primary">
          Open My x9Lab →
        </Link>
      ) : (
        <Link href={signupHref(source)} className="hv2-btn hv2-btn-primary">
          Create free account →
        </Link>
      )}
      <Link href={reportHref} className="hv2-btn hv2-btn-secondary">
        {reportLabel}
      </Link>
      <Link href="/mlb/lab/pitch-shape" className="hv2-btn hv2-btn-ghost">
        Explore Pitch Shape →
      </Link>
    </div>
  )
}
