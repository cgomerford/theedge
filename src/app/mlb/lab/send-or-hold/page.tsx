// src/app/mlb/lab/send-or-hold/page.tsx
//
// Localhost calibration workbench for "Send or Hold" (V10).
// Explicitly flagged DO NOT SHIP until >= 8 of 10 real timed clips land within 0.30 seconds.

import SiteHeader from '@/components/SiteHeader'
import OvernightHighlight from '@/components/dev/OvernightHighlight'
import SendOrHoldClient from '@/components/field-running/SendOrHoldClient'
import { loadFieldRunningData } from '@/lib/field-running/data'
import { SANS } from '@/components/team/ui'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Send or Hold (Calibration Model) · x9Lab' }

export default async function SendOrHoldPage() {
  const data = await loadFieldRunningData(2026)
  return (
    <main style={{ minHeight: '100vh', background: '#FFFFFF', fontFamily: SANS }}>
      <SiteHeader variant="page" />
      <div style={{ width: '100%', boxSizing: 'border-box', padding: '24px 24px 80px' }}>
        <OvernightHighlight
          tone="calibration"
          title="Send or Hold (V10) — Awaiting 10-Clip Calibration With George"
          summary="All 11 timing assumptions are listed with live tuners + a 10-clip gate checker (>= 8/10 within 0.30s required before shipping). Credit: Windmill by Jacob Gearity."
        >
          <SendOrHoldClient runners={data.runners} outfields={data.outfields} />
        </OvernightHighlight>
      </div>
    </main>
  )
}
