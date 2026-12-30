// Temporary preview of the shared Swing and Contact chart pieces with Bryce Harper's stored rows (build brief 2026-12-30, Prompt 3).
// Not linked anywhere, not indexed. Delete once both tabs are approved.
import { getHitterVisual } from '@/lib/lab-profile/hitter-visual'
import { noindex } from '@/lib/seo'
import Client from './Client'

export const metadata = { ...noindex() }
export const dynamic = 'force-dynamic'
export default async function Page() {
  const [swing, contact] = await Promise.all([getHitterVisual(547180, 'swing'), getHitterVisual(547180, 'contact')])
  return <Client swing={swing} contact={contact} />
}
