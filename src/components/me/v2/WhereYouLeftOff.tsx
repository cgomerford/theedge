'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { JumpBackItem } from '@/lib/mlb-hub/types'
import { clearLocalRecent, mergeRecent, readLocalRecent, type RecentVisit } from '@/lib/recent-local'
import { C, SANS } from '../ui'

const D = { line: '#e7e2d8', soft: '#f4f1ea', text: '#1A1A1A', mute: '#8a8275', faint: '#a89e8c' }

const KIND_LABEL: Record<RecentVisit['kind'], string> = {
  player: 'Player',
  lab: 'Lab',
  game: 'Game',
  ask: 'Ask',
  saved_view: 'Saved view',
  farm_board: 'Farm board',
  team: 'Club',
  article: 'Article',
  scout: 'Scout report',
}

const LABS: [string, string, string][] = [
  ['Pitch Shape Lab', '/mlb/lab/pitch-shape', '5 pro levels on one scale'],
  ['Pitching Lab', '/mlb/lab/pitching-lab', 'Arsenal, zones & sequencing'],
  ['Batting Lab', '/mlb/lab/batting-lab', 'Contact, splits & hot zones'],
  ['Spray Lab', '/mlb/lab/spray', 'Pulled air & wall effects'],
  ['Situational Craft', '/mlb/lab/situational-craft', 'Runners-on xSit+ v2'],
  ['Ask the stats', '/mlb/ask', 'Plain-English Statcast'],
]

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(diff) || diff < 0) return 'Recent'
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days === 1) return 'Yesterday'
  return `${days}d ago`
}

export default function WhereYouLeftOff({
  serverItems,
  variant = 'panel',
  bare = false,
}: {
  serverItems: JumpBackItem[]
  variant?: 'bar' | 'panel'
  /** 'bar' only: no card chrome, for the v3 Nerve Center header. */
  bare?: boolean
}) {
  const [items, setItems] = useState<RecentVisit[]>(() => mergeRecent(serverItems, [], 6))

  useEffect(() => {
    setItems(mergeRecent(serverItems, readLocalRecent(), 6))
  }, [serverItems])

  if (variant === 'bar') {
    if (items.length === 0) return null
    const latest = items[0]
    const more = items.slice(1, 4)
    return (
      <section
        id="jump"
        aria-label="Where you were last"
        style={{
          scrollMarginTop: 84,
          background: bare ? 'transparent' : '#FFFFFF',
          border: bare ? 'none' : `1px solid ${D.line}`,
          borderRadius: 6,
          padding: bare ? 0 : '14px 18px',
          fontFamily: SANS,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', minWidth: 0 }}>
            <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: D.mute, whiteSpace: 'nowrap' }}>
              Where you were last
            </span>
            <Link
              href={latest.href}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 12px',
                borderRadius: 6,
                background: D.soft,
                color: D.text,
                textDecoration: 'none',
                fontSize: 13.5,
                fontWeight: 800,
              }}
            >
              <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.orange }}>
                {KIND_LABEL[latest.kind]}
              </span>
              <span>{latest.label}</span>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: D.mute }}>{timeAgo(latest.viewedAt)}</span>
              <span style={{ color: C.orange }}>→</span>
            </Link>
          </div>

          {more.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {more.map(item => (
                <Link
                  key={item.href}
                  href={item.href}
                  style={{
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: '#4A4339',
                    textDecoration: 'none',
                    padding: '5px 10px',
                    borderRadius: 6,
                    border: `1px solid ${D.line}`,
                    background: '#FFFFFF',
                  }}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    )
  }

  return (
    <div>
      {items.length > 0 ? (
        <div style={{ marginBottom: 14 }}>
          {items.map((j, idx) => (
            <Link
              key={j.href}
              href={j.href}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '9px 0',
                borderTop: idx === 0 ? 'none' : `1px solid ${D.line}`,
                textDecoration: 'none',
                color: D.text,
              }}
            >
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'inline-block', fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: idx === 0 ? C.orange : D.mute, marginRight: 7 }}>
                  {KIND_LABEL[j.kind]}
                </span>
                <b style={{ fontSize: 13.5, color: D.text }}>{j.label}</b>
              </span>
              <span style={{ fontSize: 11.5, color: D.faint, whiteSpace: 'nowrap', flexShrink: 0 }}>
                {timeAgo(j.viewedAt)} →
              </span>
            </Link>
          ))}
          <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => { clearLocalRecent(); setItems(mergeRecent(serverItems, [], 6)) }}
              style={{ background: 'none', border: 0, padding: 0, fontSize: 11.5, fontWeight: 700, color: D.faint, cursor: 'pointer', fontFamily: SANS }}
            >
              Clear recent history
            </button>
          </div>
        </div>
      ) : (
        <p style={{ margin: '0 0 12px', fontSize: 13.5, color: D.mute, lineHeight: 1.5 }}>
          Players, labs, scout reports, clubs, and articles you open appear here automatically so you can jump right back in.
        </p>
      )}
      <div className="x2-labs">
        {LABS.map(([t, h, b]) => (
          <Link key={t} href={h} className="x2-lab">
            <b style={{ display: 'block', fontSize: 13.5 }}>{t}</b>
            <span style={{ fontSize: 11.5, color: D.mute }}>{b}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
