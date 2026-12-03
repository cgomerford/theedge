// src/components/mlb-hub/FeatureLabCard.tsx
//
// The hub's feature card: "Where he does damage", the home-run leader's 3x3 hot zone with his xwOBA there and the plate appearances behind it. The card itself is BatterLabPreview
// (src/components/home/LabPreviews.tsx), used here as it is; this file only gives it the snapshot's slice (HubSnapshot.featured.labSpotlight) and the empty state.
// Server component. It reads one stored row (batter_hot_zones) when the page is built; nothing about the viewer.
import { BatterLabPreview } from '@/components/home/LabPreviews'
import type { HubFeatured } from '@/lib/mlb-hub/types'

export default async function FeatureLabCard({ spotlight }: { spotlight: NonNullable<HubFeatured>['labSpotlight'] | null }) {
  if (!spotlight) return null
  return <BatterLabPreview batter={{ id: spotlight.batterId, name: spotlight.name, team: spotlight.team }} year={spotlight.year} />
}
