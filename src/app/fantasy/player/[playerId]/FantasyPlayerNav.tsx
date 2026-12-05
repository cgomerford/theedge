'use client'

import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import FantasySubNav from '@/components/fantasy/FantasySubNav'

type FantasyTab = 'trending' | 'prospects' | 'start-sit' | 'trade-desk' | 'yesterday'

function fromToNav(from: string | null): FantasyTab | undefined {
  switch (from) {
    case 'trending':
    case 'prospects':
    case 'start-sit':
    case 'trade-desk':
    case 'yesterday':
      return from
    default:
      return undefined
  }
}

const LINKS: Record<string, { href: string; label: string }> = {
  trending: { href: '/fantasy/trending', label: '← Back to Trending' },
  prospects: { href: '/fantasy/prospects', label: '← Back to Prospect Watch' },
  'start-sit': { href: '/fantasy/start-sit', label: '← Back to Start/Sit' },
  'trade-desk': { href: '/fantasy/trade-desk', label: '← Back to Trade Desk' },
  yesterday: { href: '/fantasy/yesterday', label: '← Back to Last Night' },
}

export default function FantasyPlayerNav() {
  const sp = useSearchParams()
  const from = sp.get('from')
  const { href, label } = LINKS[from ?? ''] ?? { href: '/fantasy', label: '← Back to Fantasy Desk' }

  return (
    <>
      <FantasySubNav active={fromToNav(from)} isPro={true} />
      <div className="max-w-4xl mx-auto px-4 md:px-6 pt-6">
        <Link
          href={href}
          className="font-mono text-[10px] uppercase tracking-widest text-stone-400 hover:text-[#FF5722] transition"
        >
          {label}
        </Link>
      </div>
    </>
  )
}
