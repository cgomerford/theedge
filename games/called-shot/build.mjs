// node games/called-shot/build.mjs
//
// Packs the Called Shot game into public/called-shot/assets and writes the list of file names the site uses (src/lib/called-shot/assets.json).
// Run it after changing anything in games/called-shot/src, src/lib/called-shot/rules.ts, batting.ts or the Citizens Bank Park kit.
// Each file name carries a fingerprint of what is in it, so browsers can keep a file for a year and still get a new one the moment it changes.
// The ballpark kit (ballpark-3d-kit-v2/web) is read as it is and never changed.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildSync, transformSync } from 'esbuild'

const root = fileURLToPath(new URL('../../', import.meta.url)), src = root + 'games/called-shot/src/', kit = root + 'ballpark-3d-kit-v2/web/', out = root + 'public/called-shot/assets/'
const text = f => readFileSync(f, 'utf8')
export function files() {
  const made = {}, put = (name, ext, body) => { const b = Buffer.from(body), file = `${name}.${createHash('sha256').update(b).digest('hex').slice(0, 10)}.${ext}`; made[file] = b; return '/called-shot/assets/' + file }
  const phi = text(kit + 'parks.json'), park = Object.values(JSON.parse(phi)).flat().find(p => p && p.id === 'PHI')
  const trace = text(root + 'src/components/pitching-lab/dashboard/pitcherTrace.ts').split('export const PITCHER_TRACE = ')[1].replace('as const', '').trim().replace(/;$/, '')
  const rules = transformSync(text(root + 'src/lib/called-shot/rules.ts'), { loader: 'ts', format: 'iife', globalName: 'Rules' }).code
  const stage = '/* ---------- stage ---------- */', game = text(src + 'game.js'); if (!game.includes(stage)) throw Error('stage marker missing from game.js')
  const engineParts = [text(kit + 'flight.js'), text(kit + 'parks/phi.js'), text(kit + 'ballpark.js'), '{', 'const CS=window.__CS,D=CS.pack;',
    `const PARK=${JSON.stringify({ name: park.name, elev: park.elev, wall: park.wall, height: park.height, foul: park.foul })},PARK3=${JSON.stringify(park)},TRACE=${trace};`,
    text(src + 'park.js'), text(src + 'park3d.js'), text(src + 'fig3d.js')]
  const engine = [rules, ...engineParts, game.replace(stage, () => text(src + 'sound.js') + text(src + 'pitchcom.js') + text(src + 'learn.js') + text(src + 'card.js') + stage), '}'].join('\n')
  // batting: the same ballpark, players, sound and helpers as the catcher's game, with its own play and screens (src/bat.js)
  const cut = (a, b) => { const i = game.indexOf(a), j = game.indexOf(b, i + 1); if (i < 0 || j < 0) throw Error(`"${i < 0 ? a : b}" is missing from game.js, and batting needs what is between them`); return game.slice(i, j) }
  const batRules = buildSync({ stdin: { contents: "export * from './rules'\nexport * from './batting'", resolveDir: root + 'src/lib/called-shot', loader: 'ts' }, bundle: true, write: false, format: 'iife', globalName: 'Rules' }).outputFiles[0].text
  const batting = [batRules, ...engineParts, cut('const NAME=', stage), text(src + 'sound.js'), cut(stage, 'function draw(now){'), cut('let epoch=0,lastF=0;', 'function throwIt('), text(src + 'bat.js'), '}'].join('\n')
  const font = put('redhat', 'woff2', readFileSync(src + 'redhat.woff2'))
  const list = {
    three: put('three', 'js', readFileSync(src + 'three.min.js')), engine: put('game', 'js', transformSync(engine, { minify: true, target: 'es2021', legalComments: 'none' }).code),
    css: put('game', 'css', transformSync(text(src + 'game.css').replace('url(FONT)', `url(${font})`), { loader: 'css', minify: true }).code), font, figure: put('figure', 'bin', readFileSync(src + 'figure.bin')),
    bat: put('bat', 'js', transformSync(batting, { minify: true, target: 'es2021', legalComments: 'none' }).code), batcss: put('bat', 'css', transformSync(text(src + 'bat.css').replace('url(FONT)', `url(${font})`), { loader: 'css', minify: true }).code),
    sound: Object.fromEntries(readdirSync(src + 'sound').filter(f => f.endsWith('.mp3')).sort().map(f => [f.slice(0, -4), put(f.slice(0, -4), 'mp3', readFileSync(src + 'sound/' + f))])),
  }
  return { made, list: JSON.stringify(list, null, 2) + '\n' }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { made, list } = files(); mkdirSync(out, { recursive: true })
  for (const f of readdirSync(out)) if (!made[f]) rmSync(out + f)
  for (const [f, b] of Object.entries(made)) writeFileSync(out + f, b)
  writeFileSync(root + 'src/lib/called-shot/assets.json', list)
  console.log(Object.entries(made).map(([f, b]) => `${f}  ${Math.round(b.length / 1024)} KB`).join('\n'))
}
