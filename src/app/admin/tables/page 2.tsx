// src/app/admin/tables/page.tsx
//
// Admin: browse the Cloud SQL tables (George, 2026-12-11). Left: every table with its row estimate and size, filtered by the box. Right: the chosen table's columns and 50 rows at a time, sortable.
// Read-only (see lib/admin-tables.ts). State lives in the address: ?t=schema.table&p=page&s=column&d=asc|desc&q=filter. Auth: src/proxy.ts guards /admin.
import Link from 'next/link'
import { listTables, readTable, PAGE_SIZE, type TableInfo } from '@/lib/admin-tables'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Tables - x9Lab', robots: { index: false, follow: false } }

type SP = { t?: string; p?: string; s?: string; d?: string; q?: string }
const INK = '#231F1B', BODY = '#5B5347', MUTE = '#7B7266', LINE = '#ECE8E0', CARD = '#FFFFFF', ORANGE = '#FF5722', ORANGE_T = '#C83B0E', TINT = '#FFF4EF', SAND = '#F5F2EB'
const n0 = (v: number) => v.toLocaleString('en-US')
const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`)
const cell = (v: unknown): string => {
  if (v === null || v === undefined) return '∅'
  const s = v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v)
  return s.length > 140 ? `${s.slice(0, 140)}…` : s
}

export default async function AdminTables({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const tables = await listTables()
  const filter = (sp.q ?? '').trim().toLowerCase()
  const shownTables = (tables ?? []).filter((t: TableInfo) => !filter || `${t.schema}.${t.name}`.toLowerCase().includes(filter))
  const [schema, name] = (sp.t ?? '').split('.')
  const known = tables?.find(t => t.schema === schema && t.name === name) ?? null
  const page = Math.max(0, Number(sp.p) || 0), dir = sp.d === 'desc' ? 'desc' : 'asc'
  const data = known ? await readTable(known.schema, known.name, page, sp.s ?? null, dir) : null
  const link = (o: Partial<SP>) => {
    const v = { t: sp.t, p: sp.p, s: sp.s, d: sp.d, q: sp.q, ...o }
    const qs = new URLSearchParams(Object.entries(v).filter(([, x]) => x != null && x !== '') as [string, string][]).toString()
    return `/admin/tables${qs ? `?${qs}` : ''}`
  }
  const last = data?.total != null ? Math.max(0, Math.ceil(data.total / PAGE_SIZE) - 1) : null
  return (
    <div style={{ maxWidth: 1800, margin: '0 auto', padding: '24px 32px 64px', fontFamily: 'var(--font-redhat), system-ui, sans-serif', color: INK }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h1 style={{ fontSize: 30, fontWeight: 800, margin: 0 }}>Tables</h1>
        <span style={{ color: MUTE, fontSize: 13 }}>Cloud SQL, read only{tables ? ` · ${n0(tables.length)} tables` : ''}</span>
        <Link href="/admin" style={{ marginLeft: 'auto', color: ORANGE_T, fontWeight: 700, fontSize: 13 }}>Admin home</Link>
      </div>
      {tables === null ? (
        <p style={{ marginTop: 16, color: BODY }}>Could not reach Cloud SQL. Check that the Auth Proxy is running on port 5433 and that a database URL is set. Nothing is shown in its place.</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px,340px) minmax(0,1fr)', gap: 16, marginTop: 16, alignItems: 'start' }}>
          <aside style={{ background: CARD, border: `1px solid ${LINE}`, borderRadius: 6, position: 'sticky', top: 12, maxHeight: 'calc(100vh - 24px)', display: 'flex', flexDirection: 'column' }}>
            <form action="/admin/tables" method="get" style={{ padding: 12, borderBottom: `1px solid ${LINE}`, display: 'flex', gap: 8 }}>
              {sp.t && <input type="hidden" name="t" value={sp.t} />}
              <input name="q" defaultValue={sp.q ?? ''} placeholder="Find a table" aria-label="Find a table" style={{ flex: 1, minWidth: 0, minHeight: 44, boxSizing: 'border-box', border: `1px solid ${LINE}`, borderRadius: 6, padding: '0 10px', font: 'inherit', fontSize: 14 }} />
              <button type="submit" style={{ minHeight: 44, padding: '0 14px', border: `1px solid ${ORANGE}`, borderRadius: 6, background: ORANGE, color: '#fff', font: 'inherit', fontWeight: 800, cursor: 'pointer' }}>Find</button>
            </form>
            <div style={{ overflowY: 'auto' }}>
              {shownTables.length === 0 && <p style={{ padding: 12, margin: 0, color: MUTE, fontSize: 13 }}>No table matches.</p>}
              {shownTables.map(t => {
                const on = known?.schema === t.schema && known?.name === t.name
                return (
                  <Link key={`${t.schema}.${t.name}`} href={link({ t: `${t.schema}.${t.name}`, p: undefined, s: undefined, d: undefined })}
                    style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '10px 12px', minHeight: 44, boxSizing: 'border-box', alignItems: 'center', borderBottom: `1px solid ${LINE}`, background: on ? TINT : 'transparent', borderLeft: `3px solid ${on ? ORANGE : 'transparent'}`, textDecoration: 'none', color: INK }}>
                    <span style={{ fontSize: 13, fontWeight: on ? 800 : 600, overflowWrap: 'anywhere' }}>{t.schema === 'public' ? t.name : `${t.schema}.${t.name}`}</span>
                    <span style={{ fontSize: 11, color: MUTE, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{t.rows > 0 ? `~${n0(t.rows)}` : '0'} · {size(t.bytes)}</span>
                  </Link>
                )
              })}
            </div>
          </aside>
          <main style={{ minWidth: 0 }}>
            {!known ? (
              <div style={{ background: CARD, border: `1px solid ${LINE}`, borderRadius: 6, padding: 24, color: BODY, fontSize: 14 }}>Choose a table on the left to see its columns and rows. Row counts are the database’s estimates; the exact number is not counted so this stays quick.</div>
            ) : !data ? (
              <div style={{ background: CARD, border: `1px solid ${LINE}`, borderRadius: 6, padding: 24, color: BODY, fontSize: 14 }}>Could not read {known.schema}.{known.name} (it may have timed out after 5 seconds). Nothing is shown in its place.</div>
            ) : (
              <section style={{ background: CARD, border: `1px solid ${LINE}`, borderRadius: 6, overflow: 'hidden' }}>
                <div style={{ padding: '14px 16px', borderBottom: `1px solid ${LINE}`, display: 'flex', gap: 12, alignItems: 'baseline', flexWrap: 'wrap' }}>
                  <b style={{ fontSize: 18 }}>{known.schema}.{known.name}</b>
                  <span style={{ color: MUTE, fontSize: 12 }}>{data.columns.length} columns · {data.total != null ? `about ${n0(data.total)} rows` : ''} · {size(known.bytes)} · rows {n0(page * PAGE_SIZE + 1)}–{n0(page * PAGE_SIZE + data.rows.length)}</span>
                  {data.masked.length > 0 && <span style={{ color: ORANGE_T, fontSize: 12, fontWeight: 700 }}>Hidden (looks like a secret): {data.masked.join(', ')}</span>}
                </div>
                <div style={{ overflow: 'auto', maxHeight: 'calc(100vh - 220px)' }}>
                  <table style={{ borderCollapse: 'collapse', fontSize: 12, width: '100%' }}>
                    <thead>
                      <tr>
                        {data.columns.filter(c => !data.masked.includes(c.name)).map(c => {
                          const active = sp.s === c.name
                          return (
                            <th key={c.name} style={{ position: 'sticky', top: 0, background: SAND, textAlign: 'left', padding: '8px 12px', borderBottom: `1px solid ${LINE}`, whiteSpace: 'nowrap', zIndex: 1 }}>
                              <Link href={link({ s: c.name, d: active && dir === 'asc' ? 'desc' : 'asc', p: undefined })} style={{ color: active ? ORANGE_T : INK, fontWeight: 800, textDecoration: 'none' }}>{c.name}{active ? (dir === 'asc' ? ' ↑' : ' ↓') : ''}</Link>
                              <div style={{ color: MUTE, fontWeight: 500, fontSize: 10 }}>{c.type}{c.nullable ? '' : ' · required'}</div>
                            </th>
                          )
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.length === 0 && <tr><td style={{ padding: 16, color: MUTE }}>This table has no rows.</td></tr>}
                      {data.rows.map((r, i) => (
                        <tr key={i} style={{ background: i % 2 ? '#FBFAF6' : CARD }}>
                          {data.columns.filter(c => !data.masked.includes(c.name)).map(c => (
                            <td key={c.name} style={{ padding: '6px 12px', borderBottom: `1px solid ${LINE}`, maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: r[c.name] == null ? MUTE : INK }} title={cell(r[c.name])}>{cell(r[c.name])}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ padding: '10px 16px', borderTop: `1px solid ${LINE}`, display: 'flex', gap: 12, alignItems: 'center' }}>
                  {page > 0 ? <Link href={link({ p: String(page - 1) })} style={{ color: ORANGE_T, fontWeight: 700, fontSize: 13 }}>← Previous 50</Link> : <span style={{ color: MUTE, fontSize: 13 }}>← Previous 50</span>}
                  <span style={{ color: MUTE, fontSize: 12 }}>Page {page + 1}{last != null ? ` of about ${last + 1}` : ''}</span>
                  {data.rows.length === PAGE_SIZE && (last == null || page < last) ? <Link href={link({ p: String(page + 1) })} style={{ color: ORANGE_T, fontWeight: 700, fontSize: 13 }}>Next 50 →</Link> : <span style={{ color: MUTE, fontSize: 13 }}>Next 50 →</span>}
                </div>
              </section>
            )}
          </main>
        </div>
      )}
    </div>
  )
}
