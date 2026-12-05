// src/app/mlb/lab/batting-lab/[playerId]/page.tsx — Batting Lab Overview
//
// The body is in OverviewView.tsx (shared with at/[level]/page.tsx). No cookies, headers or search params are read here, so the page is cached for an hour per player;
// the Follow button is a client island in the layout. ?level=<key> is rewritten to /at/<key> in next.config.ts.
import BattingLabOverviewView from './OverviewView'

export const revalidate = 86400
export async function generateStaticParams() { return [] }

export default async function BattingLabOverview({ params }: { params: Promise<{ playerId: string }> }) {
  return <BattingLabOverviewView playerId={(await params).playerId} />
}
