'use client'

// src/components/me/nerve/MeCardVault.tsx
//
// Baseball Card PC & Collector Portfolio Vault inside My x9Lab V2:
// Persists Bowman 1st, Topps Chrome RC, Autos, and graded slabs to Cloud SQL (/api/me/cards),
// pairing every card holding directly with that player's live MLB/MiLB level, Statcast skill
// percentile, heating/cooling signal, and catalyst watch.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Headshot } from '@/components/home/Logo'
import { C, SANS } from '@/components/team/ui'
import { labPath, playerPath } from '@/lib/player-slug'
import { createCardHolding, removeCardHolding } from '@/lib/me-cards-api.server-fetch-allowed'
import type { CardHolding } from '@/lib/me-cards'
import type { FollowedPlayer } from '@/lib/follows/me-data'
import type { SquadMember } from '@/lib/gm/cockpit'

const CARD_SETS = ['Bowman 1st Chrome', 'Bowman Chrome Auto', 'Topps Chrome RC', 'Topps Series 1/2 RC', 'Bowman Sapphire', 'Custom']
const GRADES = ['Raw', 'PSA 10', 'PSA 9', 'BGS 9.5', 'SGC 10', 'Refractor /499', 'Color /50 or less']
const CATALYSTS = ['MLB Call-Up', 'Pitch-Shape Breakout', 'All-Star / Award Run', 'Season Stat Surge', 'Long-Term PC']

export default function MeCardVault({
  initialCards,
  players,
  members,
}: {
  initialCards: CardHolding[]
  players: FollowedPlayer[]
  members: SquadMember[]
}) {
  const [cards, setCards] = useState<CardHolding[]>(initialCards)
  const [playerId, setPlayerId] = useState<string>(players[0] ? String(players[0].id) : '')
  const [cardSet, setCardSet] = useState<string>(CARD_SETS[0])
  const [grade, setGrade] = useState<string>(GRADES[1])
  const [qty, setQty] = useState<string>('1')
  const [costBasis, setCostBasis] = useState<string>('')
  const [catalyst, setCatalyst] = useState<string>(CATALYSTS[0])
  const [notes, setNotes] = useState<string>('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const playerById = useMemo(() => new Map(players.map(p => [p.id, p])), [players])
  const memberById = useMemo(() => new Map(members.map(m => [m.id, m])), [members])

  const totals = useMemo(() => {
    let totalQty = 0
    let totalCost = 0
    let heatingHoldings = 0
    let milbHoldings = 0
    const uniquePlayers = new Set<number>()
    for (const c of cards) {
      totalQty += c.qty
      if (c.costBasis != null) totalCost += c.costBasis * c.qty
      uniquePlayers.add(c.playerId)
      const m = memberById.get(c.playerId)
      const p = playerById.get(c.playerId)
      if (m?.signal?.signal === 'heating') heatingHoldings += 1
      if ((p?.level ?? 'MLB') !== 'MLB') milbHoldings += 1
    }
    return { totalQty, totalCost, uniqueCount: uniquePlayers.size, heatingHoldings, milbHoldings }
  }, [cards, memberById, playerById])

  const logCard = async (e: React.FormEvent) => {
    e.preventDefault()
    const pl = players.find(p => String(p.id) === playerId)
    if (!pl) {
      setMsg('Follow at least one player first so you can link cards to live stats.')
      return
    }
    setSaving(true)
    setMsg(null)
    const parsedCost = costBasis.trim() === '' ? null : Number(costBasis)
    const res = await createCardHolding({
      playerId: pl.id,
      playerName: pl.name,
      cardSet,
      grade,
      qty: Math.max(1, Math.round(Number(qty) || 1)),
      costBasis: parsedCost != null && Number.isFinite(parsedCost) ? parsedCost : null,
      catalyst,
      notes: notes.trim(),
    })
    if (res.card) {
      setCards(prev => [res.card!, ...prev])
      setCostBasis('')
      setNotes('')
      setMsg('Logged to your Cloud SQL Card Vault.')
    } else {
      setMsg(res.error ?? 'Could not save card holding.')
    }
    setSaving(false)
  }

  const removeCard = async (id: string) => {
    const ok = await removeCardHolding(id)
    if (ok) setCards(prev => prev.filter(c => c.id !== id))
  }

  return (
    <section id="card-vault" className="mn-card" aria-label="Baseball Card PC Vault">
      <div className="mn-card-head">
        <div>
          <p className="mn-kick">Card PC &amp; prospect vault</p>
          <h2>Track your baseball card holdings beside live Statcast skill</h2>
          <p className="mn-subtext">
            Log Bowman 1st, Chrome RC, autos, and graded slabs privately in Cloud SQL so every holding stays anchored to live MLB and MiLB performance.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12.5 }}>
          <span>
            <b style={{ color: C.ink }}>{totals.totalQty}</b> <span style={{ color: C.mute }}>cards</span>
          </span>
          <span>
            <b style={{ color: C.ink }}>{totals.uniqueCount}</b> <span style={{ color: C.mute }}>players</span>
          </span>
          {totals.totalCost > 0 && (
            <span>
              <b style={{ color: C.ink }}>${totals.totalCost.toLocaleString('en-US', { maximumFractionDigits: 0 })}</b>{' '}
              <span style={{ color: C.mute }}>basis</span>
            </span>
          )}
          <span>
            <b style={{ color: C.goodText }}>{totals.heatingHoldings}</b> <span style={{ color: C.mute }}>heating</span>
          </span>
        </div>
      </div>

      <div className="mn-note-split">
        {/* Card Logger Form */}
        <form
          onSubmit={logCard}
          style={{
            border: `1px solid ${C.line}`,
            borderRadius: 6,
            background: C.cream,
            padding: 14,
            display: 'grid',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.orangeText }}>
            Log a card holding
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 8 }}>
            <select
              value={playerId}
              onChange={e => setPlayerId(e.target.value)}
              aria-label="Choose player"
              style={{ minHeight: 40, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: C.card, color: C.ink, fontFamily: SANS, fontSize: 13, fontWeight: 700 }}
            >
              {players.length === 0 && <option value="">Follow a player first</option>}
              {players.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.teamAbbrev ?? p.level ?? 'MLB'})
                </option>
              ))}
            </select>

            <select
              value={cardSet}
              onChange={e => setCardSet(e.target.value)}
              aria-label="Card set"
              style={{ minHeight: 40, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: C.card, color: C.ink, fontFamily: SANS, fontSize: 13 }}
            >
              {CARD_SETS.map(s => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 70px 105px', gap: 8 }}>
            <select
              value={grade}
              onChange={e => setGrade(e.target.value)}
              aria-label="Grade or parallel"
              style={{ minHeight: 40, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: C.card, color: C.ink, fontFamily: SANS, fontSize: 13 }}
            >
              {GRADES.map(g => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            <input
              type="number"
              min={1}
              max={999}
              value={qty}
              onChange={e => setQty(e.target.value)}
              placeholder="Qty"
              aria-label="Quantity"
              style={{ minHeight: 40, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: C.card, color: C.ink, fontFamily: SANS, fontSize: 13 }}
            />

            <input
              type="number"
              min={0}
              step="0.01"
              value={costBasis}
              onChange={e => setCostBasis(e.target.value)}
              placeholder="Cost ($)"
              aria-label="Optional cost basis"
              style={{ minHeight: 40, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: C.card, color: C.ink, fontFamily: SANS, fontSize: 13 }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 8 }}>
            <select
              value={catalyst}
              onChange={e => setCatalyst(e.target.value)}
              aria-label="Catalyst watch"
              style={{ minHeight: 40, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: C.card, color: C.ink, fontFamily: SANS, fontSize: 13 }}
            >
              {CATALYSTS.map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Optional note (e.g. /99 green auto)"
              aria-label="Card note"
              style={{ minHeight: 40, padding: '0 10px', borderRadius: 6, border: `1px solid ${C.lineStrong}`, background: C.card, color: C.ink, fontFamily: SANS, fontSize: 13 }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: msg?.includes('Logged') ? C.goodText : C.mute }}>
              {msg ?? 'Private vault stored in your x9Lab account.'}
            </span>
            <button type="submit" disabled={saving || players.length === 0} className="mn-btn pri">
              {saving ? 'Logging…' : 'Log card'}
            </button>
          </div>
        </form>

        {/* Holdings Ledger */}
        <div style={{ minWidth: 0 }}>
          {cards.length === 0 ? (
            <div style={{ border: `1px dashed ${C.lineStrong}`, borderRadius: 6, padding: 18, background: C.card }}>
              <b style={{ fontSize: 14.5, color: C.ink }}>Your Card Vault is empty</b>
              <p className="mn-subtext" style={{ marginTop: 6 }}>
                Log your Bowman 1st, Chrome RC, or graded slabs on the left. Each entry links automatically to live MLB/MiLB box scores, Statcast skill percentiles, and pitch-shape alerts.
              </p>
            </div>
          ) : (
            <div className="mn-tw">
              <table className="mn-tbl">
                <thead>
                  <tr>
                    <th>Player &amp; Card</th>
                    <th style={{ textAlign: 'left' }}>Grade / Qty</th>
                    <th style={{ textAlign: 'left' }}>Catalyst</th>
                    <th style={{ textAlign: 'left' }}>Live signal</th>
                    <th>Basis</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {cards.map(c => {
                    const p = playerById.get(c.playerId)
                    const m = memberById.get(c.playerId)
                    const sig = m?.signal
                    return (
                      <tr key={c.id}>
                        <td>
                          <Link
                            href={p?.isPitcher ? labPath('pitching', c.playerId, c.playerName) : playerPath(c.playerId, c.playerName)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: C.ink, textDecoration: 'none', minHeight: 36 }}
                          >
                            <Headshot id={c.playerId} name={c.playerName} size={28} />
                            <span>
                              <b style={{ display: 'block', fontSize: 13 }}>{c.playerName}</b>
                              <span style={{ fontSize: 11.5, color: C.mute }}>
                                {c.cardSet}
                                {c.notes ? ` · ${c.notes}` : ''}
                              </span>
                            </span>
                          </Link>
                        </td>
                        <td style={{ textAlign: 'left', fontSize: 12.5 }}>
                          <b>{c.grade}</b> <span style={{ color: C.mute }}>×{c.qty}</span>
                        </td>
                        <td style={{ textAlign: 'left', fontSize: 12, color: C.body }}>{c.catalyst}</td>
                        <td style={{ textAlign: 'left', fontSize: 12 }}>
                          {sig ? (
                            <b style={{ color: sig.signal === 'heating' ? C.goodText : C.blueText }}>
                              {sig.signal === 'heating' ? 'Heating' : 'Cooling'} ({sig.metric.toUpperCase()})
                            </b>
                          ) : m?.rating != null ? (
                            <span style={{ color: C.ink, fontWeight: 700 }}>{m.rating}th OVR</span>
                          ) : (
                            <span style={{ color: C.mute }}>{p?.level ?? 'MLB'}</span>
                          )}
                        </td>
                        <td style={{ fontSize: 12.5, color: C.body }}>
                          {c.costBasis != null ? `$${(c.costBasis * c.qty).toFixed(0)}` : '–'}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => removeCard(c.id)}
                            style={{ background: 'none', border: 0, color: C.mute, fontSize: 12, fontWeight: 700, cursor: 'pointer', minHeight: 34, padding: '0 6px' }}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
