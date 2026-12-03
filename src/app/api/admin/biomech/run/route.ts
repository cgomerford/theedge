// src/app/api/admin/biomech/run/route.ts
//
// Admin-only, local-dev-only. Starts and monitors the Biomechanics Lab pipeline (biomech/run.py, Python 3.12 venv) for a list of Savant play links.
//   POST { links: string[] }  -> starts `venv-biomech/bin/python -m biomech.run` as a background process, returns { job }
//   GET  ?job=<id|latest>     -> { status, log (tail), result (when done) }
//
// Why it only runs in local dev: the pipeline downloads copyrighted clips and writes them under data/biomech/ on this machine. That footage must never be on
// Vercel or any public route, so in production this route answers 404 and the Python never starts. Writes no Supabase table itself (the Python does, with --upsert only).
// Job files: data/biomech/jobs/<id>/{links.txt, log.txt, status.json, result.json}  (git-ignored via /data/).

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/admin-auth'
import { log } from '@/lib/log'

export const dynamic = 'force-dynamic'

const ROOT = process.cwd()
const JOBS = path.join(ROOT, 'data', 'biomech', 'jobs')
// The path is built at run time so the build does not try to follow it (the venv is a local-only folder whose symlinks point outside the project).
const PYTHON = [ROOT, ...process.argv.slice(0, 0), 'venv-biomech', 'bin', 'python'].join('/')
const MAX_LINKS = 25
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

/** A Savant play link (or a bare play id). Anything else is rejected before it can reach the Python. */
function validLink(s: string): boolean {
  if (!UUID.test(s)) return false
  if (!s.startsWith('http')) return s.trim().length === 36
  try {
    return new URL(s).hostname === 'baseballsavant.mlb.com'
  } catch {
    return false
  }
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

function latestJob(): string | null {
  try {
    return fs.readdirSync(JOBS).filter(d => /^[0-9a-z-]+$/.test(d)).sort().pop() ?? null
  } catch {
    return null
  }
}

function guard(): NextResponse | null {
  if (process.env.NODE_ENV === 'production') return NextResponse.json({ error: 'Not available' }, { status: 404 })
  return null
}

export async function POST(req: NextRequest) {
  const blocked = guard()
  if (blocked) return blocked
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Admin only' }, { status: 401 })
  if (!fs.existsSync(PYTHON)) return NextResponse.json({ error: 'venv-biomech is missing. Create it first (see docs/biomech/phase0-findings.md).' }, { status: 500 })

  let body: { links?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Send JSON: { "links": [...] }' }, { status: 400 })
  }
  const links = (Array.isArray(body.links) ? body.links : []).map(x => String(x).trim()).filter(Boolean)
  if (links.length === 0) return NextResponse.json({ error: 'Paste at least one Savant play link.' }, { status: 400 })
  if (links.length > MAX_LINKS) return NextResponse.json({ error: `At most ${MAX_LINKS} links per run.` }, { status: 400 })
  const bad = links.filter(l => !validLink(l))
  if (bad.length) return NextResponse.json({ error: `Not a Savant play link: ${bad.slice(0, 3).map(b => b.slice(0, 60)).join(' | ')}. Use the page address of a video on baseballsavant.mlb.com (…/sporty-videos?playId=…).` }, { status: 400 })

  // one run at a time: the model uses the whole CPU, and the clip host is rate-limited to 1 request per second
  const last = latestJob()
  if (last) {
    const st = readJson(path.join(JOBS, last, 'status.json')) as { status?: string; at?: string } | null
    if (st?.status === 'running' && st.at && Date.now() - new Date(st.at).getTime() < 30 * 60 * 1000) {
      return NextResponse.json({ error: 'A run is already in progress.', job: last }, { status: 409 })
    }
  }

  const job = `${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}-${Math.random().toString(36).slice(2, 6)}`
  const dir = path.join(JOBS, job)
  try {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'links.txt'), links.join('\n') + '\n')
    fs.writeFileSync(path.join(dir, 'status.json'), JSON.stringify({ status: 'running', at: new Date().toISOString() }))
    const out = fs.openSync(path.join(dir, 'log.txt'), 'a')
    const child = spawn(PYTHON, ['-m', 'biomech.run', '--links-file', path.join(dir, 'links.txt'), '--out', dir], {
      cwd: ROOT, detached: true, stdio: ['ignore', out, out], env: { ...process.env, PYTHONUNBUFFERED: '1' },
    })
    child.on('error', e => log.error('biomechRun', 'could not launch the pipeline', e.message))
    child.unref()
  } catch (e) {
    log.error('biomechRun', 'could not create the job', (e as Error).message)
    return NextResponse.json({ error: 'Could not begin the run.' }, { status: 500 })
  }
  return NextResponse.json({ job })
}

export async function GET(req: NextRequest) {
  const blocked = guard()
  if (blocked) return blocked
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Admin only' }, { status: 401 })
  let job = req.nextUrl.searchParams.get('job') ?? 'latest'
  if (job === 'latest') job = latestJob() ?? ''
  if (!/^[0-9a-z-]+$/.test(job)) return NextResponse.json({ job: null, status: 'none' })
  const dir = path.join(JOBS, job)
  if (!fs.existsSync(dir)) return NextResponse.json({ error: 'No such run.' }, { status: 404 })
  const st = (readJson(path.join(dir, 'status.json')) as { status?: string; error?: string } | null) ?? { status: 'running' }
  let tail: string[] = []
  try {
    tail = fs.readFileSync(path.join(dir, 'log.txt'), 'utf8').split('\n').filter(l => l.trim() && !/onnxruntime|Warning|warn\(/i.test(l)).slice(-30)
  } catch { /* no log yet */ }
  const result = st.status === 'done' ? readJson(path.join(dir, 'result.json')) : null
  return NextResponse.json({ job, status: st.status, error: st.error ?? null, log: tail, result })
}
