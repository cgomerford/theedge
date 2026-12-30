import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase'
import { MLB_TEAMS, findTeamBySlug } from '@/lib/teams'
import { notFound } from 'next/navigation'
import AnalyticsTrigger from '@/components/AnalyticsTrigger'
import SiteHeader from '@/components/SiteHeader'
import { noindex } from '@/lib/seo'

type Props = {
  params: Promise<{ token: string }>
  searchParams: Promise<{ saved?: string; welcome?: string; primary?: string }>
}

export const metadata = { title: 'Email preferences', ...noindex() }

export default async function PreferencesPage({ params, searchParams }: Props) {
  const { token } = await params
  const sp = await searchParams
  const isWelcome = sp.welcome === '1'
  const isSaved = sp.saved === '1'
  const isPrimarySaved = sp.primary === '1'

  const supa = createAdminClient()
  const { data: subscriber } = await supa
    .from('subscribers')
    .select('*')
    .eq('preferences_token', token)
    .single()

  if (!subscriber) notFound()

  const followedTeams: string[] = subscriber.teams ?? []
  const primaryTeam: string | null = subscriber.primary_team ?? null
  const showPrimaryPicker = followedTeams.length > 0
  const followedTeamObjects = followedTeams
    .map(slug => findTeamBySlug(slug))
    .filter((t): t is NonNullable<typeof t> => t !== undefined)

  return (
    <main style={{ minHeight: '100vh', background: 'var(--x9-cream, #FFFFFF)', color: '#231F1B' }}>
      <style>{`
        .pref-wrap { max-width: 1040px; margin: 0 auto; padding: 36px 24px 80px; }
        .pref-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
        .pref-card { display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 12px 14px; background: #FFFFFF; border: 1px solid #ECE8E0; border-radius: 6px; cursor: pointer; box-sizing: border-box; }
        .pref-card-on { background: #FFF4EF; border-color: #FF5722; }
        .pref-sticky { position: sticky; bottom: 16px; z-index: 10; margin-top: 32px; background: #FFFFFF; border: 1px solid #E2DDD3; border-radius: 6px; padding: 16px 20px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
        @media (max-width: 900px) {
          .pref-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
        @media (max-width: 600px) {
          .pref-wrap { padding: 24px 16px 64px; }
          .pref-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .pref-sticky { padding: 14px 16px; }
        }
      `}</style>
      <SiteHeader variant="page" />

      <div className="pref-wrap">
        <Link href="/me" style={{ fontSize: 12, fontWeight: 700, color: '#C83B0E', textDecoration: 'none' }}>
          ← Open My x9Lab
        </Link>

        {isWelcome && (
          <>
            <AnalyticsTrigger event="signup_verified" />
            <div style={{ marginTop: 20, padding: 20, background: '#FFF4EF', border: '1px solid #F2D8CC', borderRadius: 6 }}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#C83B0E', marginBottom: 4 }}>
                Account verified
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#231F1B', marginBottom: 4 }}>
                Welcome to x9Lab.
              </div>
              <p style={{ margin: 0, fontSize: 14, color: '#5B5347', lineHeight: 1.5 }}>
                Choose the MLB clubs you follow below so your board and briefings only show the teams you care about.
              </p>
            </div>
          </>
        )}

        {isSaved && (
          <>
            <AnalyticsTrigger event="preferences_teams_saved" data={{ team_count: followedTeams.length }} />
            <div style={{ marginTop: 20, padding: 16, background: '#E3F4EC', border: '1px solid #B7E4D0', borderRadius: 6 }}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#137959', marginBottom: 4 }}>
                Clubs saved
              </div>
              <p style={{ margin: 0, fontSize: 14, color: '#231F1B', lineHeight: 1.5 }}>
                {showPrimaryPicker
                  ? 'Your club selections are saved. Choose a primary club below to personalize your board.'
                  : 'Your preferences are updated.'}
              </p>
            </div>
          </>
        )}

        {isPrimarySaved && primaryTeam && (
          <>
            <AnalyticsTrigger event="preferences_primary_saved" data={{ team: primaryTeam }} />
            <div style={{ marginTop: 20, padding: 16, background: '#E3F4EC', border: '1px solid #B7E4D0', borderRadius: 6 }}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#137959', marginBottom: 4 }}>
                Primary club saved
              </div>
              <p style={{ margin: 0, fontSize: 14, color: '#231F1B', lineHeight: 1.5 }}>
                Your board now highlights <strong>{findTeamBySlug(primaryTeam)?.short ?? 'your primary club'}</strong>.
              </p>
            </div>
          </>
        )}

        <div style={{ marginTop: 28, marginBottom: 24 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#FF5722', marginBottom: 8 }}>
            Your preferences
          </div>
          <h1 style={{ margin: '0 0 8px', fontSize: 'clamp(30px, 4.4vw, 42px)', fontWeight: 800, lineHeight: 1.06, letterSpacing: '-0.02em', color: '#231F1B' }}>
            Choose your MLB clubs.
          </h1>
          <p style={{ margin: '0 0 12px', fontSize: 15, color: '#5B5347', lineHeight: 1.5, maxWidth: 620 }}>
            We only send briefs for games featuring clubs you follow.
            {subscriber.is_pro ? ' Follow as many clubs as you like.' : ' Free accounts can follow up to 3 clubs.'}
          </p>
          <div style={{ fontSize: 12, color: '#7B7266' }}>
            Signed up as <strong style={{ color: '#231F1B' }}>{subscriber.email}</strong>
          </div>
        </div>

        <form action="/api/preferences" method="POST">
          <input type="hidden" name="token" value={token} />

          {(['AL', 'NL'] as const).map(league => (
            <section key={league} style={{ marginTop: 32 }}>
              <h2 style={{ margin: '0 0 20px', paddingBottom: 10, borderBottom: '1px solid #ECE8E0', fontSize: 22, fontWeight: 800, color: '#231F1B' }}>
                {league === 'AL' ? 'American League' : 'National League'}
              </h2>

              {(['East', 'Central', 'West'] as const).map(division => (
                <div key={division} style={{ marginBottom: 24 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#7B7266', marginBottom: 10 }}>
                    {league} {division}
                  </div>
                  <div className="pref-grid">
                    {MLB_TEAMS
                      .filter(t => t.league === league && t.division === division)
                      .map(team => {
                        const isChecked = followedTeams.includes(team.slug)
                        return (
                          <label key={team.slug} className={`pref-card ${isChecked ? 'pref-card-on' : ''}`}>
                            <input
                              type="checkbox"
                              name="teams"
                              value={team.slug}
                              defaultChecked={isChecked}
                              style={{ width: 16, height: 16, accentColor: '#FF5722', flexShrink: 0 }}
                            />
                            <div>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#7B7266', letterSpacing: '0.06em' }}>{team.abbrev}</div>
                              <div style={{ fontSize: 14, fontWeight: 700, color: '#231F1B' }}>{team.short}</div>
                            </div>
                          </label>
                        )
                      })}
                  </div>
                </div>
              ))}
            </section>
          ))}

          <div className="pref-sticky">
            <div>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#FF5722', marginBottom: 2 }}>
                Step 1 · Save your clubs
              </div>
              <div style={{ fontSize: 13, color: '#5B5347' }}>
                {showPrimaryPicker
                  ? 'Update your club selections, then choose a primary club below.'
                  : 'Click save to apply your club selections.'}
                {!subscriber.is_pro && (
                  <span style={{ display: 'block', marginTop: 2, fontSize: 12, fontWeight: 700, color: '#C83B0E' }}>
                    {followedTeams.length >= 3
                      ? '3-club free limit reached · upgrade to Pro for unlimited'
                      : `Free plan: ${followedTeams.length}/3 clubs selected`}
                  </span>
                )}
              </div>
            </div>
            <button
              type="submit"
              style={{
                minHeight: 44,
                padding: '10px 22px',
                background: '#FF5722',
                color: '#FFFFFF',
                border: 0,
                borderRadius: 6,
                fontSize: 14,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Save clubs →
            </button>
          </div>
        </form>

        {showPrimaryPicker && (
          <section style={{ marginTop: 48, paddingTop: 32, borderTop: '1px solid #ECE8E0' }}>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#FF5722', marginBottom: 8 }}>
              Step 2 · Primary club
            </div>
            <h2 style={{ margin: '0 0 8px', fontSize: 28, fontWeight: 800, letterSpacing: '-0.015em', color: '#231F1B' }}>
              Which club is your main team?
            </h2>
            <p style={{ margin: '0 0 20px', fontSize: 14, color: '#5B5347', lineHeight: 1.5, maxWidth: 560 }}>
              Your My x9Lab board puts this club front and center every day.
            </p>

            <form action="/api/preferences/primary" method="POST">
              <input type="hidden" name="token" value={token} />

              <div className="pref-grid">
                {followedTeamObjects.map(team => {
                  const isPrimary = primaryTeam === team.slug
                  return (
                    <label
                      key={team.slug}
                      className={`pref-card ${isPrimary ? 'pref-card-on' : ''}`}
                    >
                      <input
                        type="radio"
                        name="primary_team"
                        value={team.slug}
                        defaultChecked={isPrimary}
                        style={{ width: 16, height: 16, accentColor: '#FF5722', flexShrink: 0 }}
                      />
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#7B7266', letterSpacing: '0.06em' }}>{team.abbrev}</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#231F1B' }}>{team.short}</div>
                      </div>
                    </label>
                  )
                })}
              </div>

              <div style={{ marginTop: 20, padding: '16px 20px', background: '#FFFFFF', border: '1px solid #ECE8E0', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#7B7266', marginBottom: 2 }}>
                    Step 2 · Save primary club
                  </div>
                  <div style={{ fontSize: 13, color: '#5B5347' }}>
                    Featured first on your personal board.
                  </div>
                </div>
                <button
                  type="submit"
                  style={{
                    minHeight: 44,
                    padding: '10px 22px',
                    background: '#FF5722',
                    color: '#FFFFFF',
                    border: 0,
                    borderRadius: 6,
                    fontSize: 14,
                    fontWeight: 800,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Save primary club →
                </button>
              </div>
            </form>
          </section>
        )}
      </div>
    </main>
  )
}
