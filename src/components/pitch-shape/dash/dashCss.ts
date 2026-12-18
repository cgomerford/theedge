// src/components/pitch-shape/dash/dashCss.ts
//
// Styles for the Pitch Shape Lab dashboard (v4). Plain CSS with @media (Tailwind responsive classes are unreliable under Turbopack); classes are
// prefixed psd- so they cannot collide with Tailwind utilities. Colours are the C tokens only; corners 6px; no shadows; tabular numbers.
import { C, SANS } from '@/components/team/ui'

export const DASH_CSS = `
.psd{display:flex;align-items:stretch;min-height:100vh;background:${C.cream};font-family:${SANS};color:${C.ink};font-variant-numeric:tabular-nums}
.psd-side{flex:0 0 248px;background:${C.card};border-right:1px solid ${C.line}}
.psd-menu{position:sticky;top:0;max-height:100vh;overflow:auto}
.psd-toggle{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}
.psd-brand{min-height:56px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;border-bottom:1px solid ${C.line};font-size:16px}
.psd-burger{display:none;min-height:44px;align-items:center;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;font-size:14px;font-weight:700;color:${C.ink};cursor:pointer}
.psd-toggle:focus-visible + .psd-brand .psd-burger{outline:2px solid ${C.orange};outline-offset:2px}
.psd-side nav{padding:8px 12px 24px;display:flex;flex-direction:column;gap:2px}
.psd-head{font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:${C.mute};padding:16px 8px 6px}
.psd-item{min-height:40px;display:flex;align-items:center;gap:8px;padding:0 10px;border-radius:6px;font-size:14px;font-weight:600;color:${C.ink};text-decoration:none}
.psd-item i{width:8px;height:8px;border-radius:50%;border:2px solid ${C.lineStrong};flex:none}
.psd-ball{display:inline-flex;flex:none;width:20px;height:20px}
.psd-locked .psd-ball{opacity:.45;filter:grayscale(.4)}
.psd-item em{margin-left:auto;font-style:normal;font-size:11px;font-weight:800;padding:1px 6px;border-radius:4px;background:${C.sand};color:${C.body}}
.psd-item em.pro{background:${C.orangeTint};color:${C.orangeText}}
.psd-item:hover{background:${C.soft}}
.psd-item.on{background:${C.orangeTint};color:${C.orangeText};font-weight:800}
.psd-item.on i{border-color:${C.orange}}
.psd-item:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.psd-sub{padding-left:24px}.psd-sub2{padding-left:40px;font-size:13px}
.psd-locked{color:${C.body};cursor:default}.psd-locked:hover{background:transparent}
.psd-main{flex:1;min-width:0;display:flex;flex-direction:column}
.psd-bar{min-height:56px;background:${C.card};border-bottom:1px solid ${C.line};display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 24px}
.psd-seg{display:inline-flex;border:1px solid ${C.lineStrong};border-radius:6px;overflow:hidden}
.psd-seg a{min-height:40px;display:flex;align-items:center;padding:0 12px;font-size:13px;font-weight:700;color:${C.ink};text-decoration:none;background:${C.card}}
.psd-seg a + a{border-left:1px solid ${C.lineStrong}}
.psd-seg a[aria-current="true"]{background:${C.orangeTint};color:${C.orangeText}}
.psd-chip{min-height:40px;display:inline-flex;align-items:center;padding:0 12px;border:1px solid ${C.line};border-radius:6px;background:${C.sand};font-size:13px;font-weight:700;color:${C.body}}
.psd-body{flex:1;padding:24px;box-sizing:border-box}
.psd-title{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px}
.psd-title h1{margin:0;font-size:26px;font-weight:800;letter-spacing:-.01em}
.psd-title h1 span{font-size:15px;font-weight:500;color:${C.body};margin-left:6px}
.psd-crumbs{font-size:13px;color:${C.body}} .psd-crumbs a{color:${C.orangeText}}
.psd-lede{margin:4px 0 16px;font-size:13px;color:${C.body};max-width:900px}
.psd-backlink{display:inline-flex;align-items:center;min-height:44px;font-size:13px;font-weight:700;color:${C.orangeText};text-decoration:none}
.psd-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
.psd-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;display:flex;flex-direction:column;gap:12px;min-width:0}
.psd-card.psd-flush{padding:0;gap:0}
.psd-span2{grid-column:span 2}
.psd-stack{display:flex;flex-direction:column;gap:16px;min-width:0}
.psd-map{width:100%;max-width:560px;margin:0 auto}
.psd-ch{display:flex;justify-content:space-between;align-items:center;gap:8px}
.psd-ch b{font-size:15px} .psd-ch a{font-size:13px;font-weight:700;color:${C.orangeText}} .psd-ch span{font-size:12px;color:${C.mute}}
.psd-ch.pad{padding:12px 16px;border-bottom:1px solid ${C.line}}
.pad{padding-left:16px;padding-right:16px}
.psd-kpi{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.psd-kpi strong{display:block;font-size:22px;font-weight:800}
.psd-kpi span{display:block;font-size:12px;font-weight:600;color:${C.body}}
.psd-kpi .r{text-align:right} .psd-kpi .r strong{font-size:14px}
.psd-key{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:12px;color:${C.body}}
.psd-key .ramp{display:inline-block;width:110px;height:10px;border-radius:2px;background:linear-gradient(90deg,${C.blueText},${C.blue},${C.stone},${C.orange},${C.orangeText})}
.psd-dial{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;border-top:1px solid ${C.line};padding-top:12px}
.psd-dial label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:${C.body}}
.psd-dial input{width:110px;min-height:44px;box-sizing:border-box;border:1px solid ${C.lineStrong};border-radius:6px;padding:0 10px;font:inherit;font-size:15px;font-weight:800;color:${C.ink}}
.psd-dial button{min-height:44px;padding:0 14px;border:1px solid ${C.orange};border-radius:6px;background:${C.orange};font:inherit;font-size:13px;font-weight:800;color:${C.ink};cursor:pointer}
.psd-dial input:focus-visible,.psd-dial button:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.psd-gaprow{display:grid;grid-template-columns:150px minmax(0,1fr) 64px;gap:12px;align-items:center;min-height:48px;border-top:1px solid ${C.line};text-decoration:none;color:${C.ink};padding:0 4px}
.psd-gaprow:hover{background:${C.soft}}
.psd-gaprow b{display:block;font-size:13px} .psd-gaprow small{display:block;font-size:11px;color:${C.mute}}
.psd-delta{text-align:right;font-size:13px;font-weight:800}
.psd-db{position:relative;display:block;height:18px}
.psd-db .track{position:absolute;left:0;right:0;top:8px;height:2px;background:${C.sand}}
.psd-db .link{position:absolute;top:8px;height:2px;background:${C.lineStrong}}
.psd-db .shape{position:absolute;top:3px;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:${C.stone}}
.psd-db .own{position:absolute;top:2px;width:14px;height:14px;margin-left:-7px;border-radius:50%;border:2px solid ${C.card};box-sizing:border-box}
.psd-db.big{height:28px} .psd-db.big .track,.psd-db.big .link{top:13px} .psd-db.big .shape{top:7px;width:14px;height:14px;margin-left:-7px} .psd-db.big .own{top:5px;width:18px;height:18px;margin-left:-9px}
.psd-legend{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:12px;font-size:12px;color:${C.body}}
.psd-legend i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px;vertical-align:-1px}
.psd-math summary{cursor:pointer;font-size:13px;font-weight:700;color:${C.orangeText};min-height:32px;display:flex;align-items:center}
.psd-math p{margin:4px 0 0;background:${C.sand};border:1px solid ${C.line};border-radius:6px;padding:10px 12px;font-size:12px;line-height:1.6;color:${C.body}}
.psd-scroll{overflow-x:auto}
.psd-table{width:100%;border-collapse:collapse;font-size:13px}
.psd-table th{text-align:right;padding:8px;font-size:12px;font-weight:700;color:${C.body};background:${C.sand}}
.psd-table td{text-align:right;padding:9px 8px;border-top:1px solid ${C.line}}
.psd-table th:first-child,.psd-table td:first-child{text-align:left;padding-left:16px;position:sticky;left:0;background:inherit}
.psd-table th:last-child,.psd-table td:last-child{padding-right:16px}
.psd-table td:first-child{background:${C.card}}
.psd-table a{font-weight:700;color:${C.ink};text-decoration:none} .psd-table a:hover{color:${C.orangeText}}
.psd-table small{color:${C.mute};font-weight:500}
.psd-table tr.thin td{color:${C.faint}} .psd-table tr.thin a{color:${C.body}}
.psd-note{margin:0;font-size:12px;color:${C.mute};line-height:1.5}
.psd-card.psd-flush .psd-note.pad{padding-top:8px;padding-bottom:12px}
.psd-ov{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-top:1px solid ${C.line}}
.psd-ch.pad + .psd-ov{border-top:0}
.psd-ov strong{display:block;font-size:22px;font-weight:800} .psd-ov small{display:block;font-size:12px;color:${C.mute}}
.psd-ov .r{text-align:right} .psd-ov .r b{display:block;font-size:14px} .psd-ov .r span{display:block;font-size:12px;font-weight:700;color:${C.body}}
.psd-strip{flex-direction:row;flex-wrap:wrap;padding:0;gap:0}
.psd-strip > div{flex:1 1 160px;padding:12px 16px;border-right:1px solid ${C.line}}
.psd-strip strong{display:block;font-size:22px;font-weight:800} .psd-strip span{display:block;font-size:12px;font-weight:700;color:${C.body}}
.psd-foot{border-top:1px solid ${C.line};background:${C.card};padding:12px 24px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12px;color:${C.mute}}
.psd-pdot{display:inline-block;width:14px;height:14px;border-radius:50%;margin-right:10px;vertical-align:1px;box-shadow:inset 0 0 0 2px rgba(255,255,255,.5)}
.psd-crumbs-top{margin-bottom:8px}
.psd-q{margin:-4px 0 0;font-size:13px;color:${C.body}}
.psd-who{display:inline-flex;align-items:center;gap:8px;min-width:0}
.psd-who img{flex:none}
.psd-who b{display:block;font-size:13px;color:${C.ink}} .psd-who small{display:flex;align-items:center;gap:4px;font-size:11px;color:${C.mute};font-weight:500}
.psd-gaprow{grid-template-columns:190px minmax(0,1fr) 64px}
.psd-acts{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:12px 0 4px}
.psd-acts button,.psd-acts a{min-height:40px;display:inline-flex;align-items:center;gap:6px;padding:0 14px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:13px;font-weight:700;color:${C.ink};cursor:pointer;text-decoration:none}
.psd-acts button:first-child{background:${C.orange};border-color:${C.orange};color:${C.onOrange}}
.psd-acts button:hover,.psd-acts a:hover{border-color:${C.orange}}
.psd-acts button:focus-visible,.psd-acts a:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.psd-acts em{font-style:normal;font-size:11px;font-weight:800;padding:1px 6px;border-radius:4px;background:${C.orangeTint};color:${C.orangeText}}
.psd-act-msg{font-size:13px;font-weight:700;color:${C.goodText}}
.psd-dialwrap summary{cursor:pointer;min-height:40px;display:flex;align-items:center;font-size:13px;font-weight:700;color:${C.orangeText};border-top:1px solid ${C.line}}
.psd-dialwrap .psd-dial{border-top:0;padding-top:4px}
.psd-legend .tick{display:inline-block;width:3px;height:12px;border-radius:1px;background:${C.ink};margin-right:4px;vertical-align:-1px}
.psd-legend{justify-content:flex-start}
.psd-bands{display:flex;flex-direction:column}
.psd-band{display:grid;grid-template-columns:96px minmax(0,1fr) 96px;gap:10px;align-items:center;min-height:34px;border-top:1px solid ${C.line};font-size:13px}
.psd-band.head{min-height:24px;border-top:0;font-size:11px;font-weight:700;color:${C.mute}}
.psd-band > span:last-child{text-align:right;color:${C.body};font-size:12px}
.psd-band em{display:inline-block;margin-left:6px;font-style:normal;font-size:10px;font-weight:800;padding:1px 5px;border-radius:4px;background:${C.ink};color:${C.card}}
.psd-band.his{background:${C.orangeTint}}
.psd-band.thin{color:${C.faint}} .psd-band.thin .fill{background:${C.lineStrong}}
.psd-bar2{position:relative;display:block;height:20px}
.psd-bar2 .track{position:absolute;left:0;right:48px;top:6px;height:8px;border-radius:2px;background:${C.sand}}
.psd-bar2 .fill{position:absolute;left:0;top:6px;height:8px;border-radius:0 4px 4px 0;background:${C.orange};max-width:calc(100% - 48px)}
.psd-bar2 .lg{position:absolute;top:2px;width:3px;height:16px;margin-left:-1px;border-radius:1px;background:${C.ink}}
.psd-bar2 b{position:absolute;right:0;top:1px;font-size:13px}
.psd-bar2 .fill,.psd-bar2 .lg{transform-origin:left}
.psd-ct{padding:10px 0;border-top:1px solid ${C.line}}
.psd-ct-top{display:flex;align-items:baseline;gap:8px;font-size:13px}
.psd-ct-top span{flex:1;color:${C.body};font-weight:600} .psd-ct-top b{font-size:16px} .psd-ct-top em{font-style:normal;font-weight:800;font-size:13px;min-width:72px;text-align:right}
.psd-ct-bar{position:relative;height:8px;border-radius:2px;background:${C.sand};margin:6px 0 4px}
.psd-ct-bar .fill{position:absolute;left:0;top:0;bottom:0;border-radius:0 4px 4px 0;background:${C.orange}}
.psd-ct-bar .lg{position:absolute;top:-4px;width:3px;height:16px;margin-left:-1px;border-radius:1px;background:${C.ink}}
.psd-ct small{font-size:11px;color:${C.mute}}
.psd-compass{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.psd-tile{min-height:72px;border-radius:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-decoration:none;border:2px solid transparent}
.psd-tile b{font-size:17px;font-weight:800} .psd-tile small{font-size:11px;font-weight:700;opacity:.85}
.psd-tile.mid{border-color:${C.ink}}
.psd-tile.heat{background:var(--hl);color:var(--tl)}
html[data-psd-theme="dark"] .psd-tile.heat{background:var(--hd);color:var(--td)}
.psd-tile:hover{border-color:${C.orange}} .psd-tile:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.psd-loc{display:grid;grid-template-columns:minmax(0,220px) minmax(0,1fr);gap:16px;align-items:start}
.psd-locstats{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin-bottom:12px}
.psd-locstats div{border-radius:6px;padding:10px 12px}
.psd-locstats strong{display:block;font-size:24px;font-weight:800;font-variant-numeric:tabular-nums} .psd-locstats span{font-size:11px;font-weight:700;color:${C.body}}
.psd-oramp{display:inline-block;width:90px;height:10px;border-radius:2px;background:linear-gradient(90deg,${C.cream},${C.orangeTint},${C.orange},${C.orangeText});border:1px solid ${C.line}}
.lg-box{position:relative;border:1px solid ${C.line};border-radius:6px;overflow:hidden;touch-action:none;background:${C.card}}
.lg-canvas{display:block;width:100%;height:auto}
.lg-zline{margin:8px 0 0;font-size:12px;color:${C.body};font-variant-numeric:tabular-nums}
.lg-zline b{color:${C.ink}}
.lg-key{display:flex;align-items:center;gap:8px;margin-top:4px;font-size:10px;color:${C.faint}}
.lg-key i{flex:0 0 120px;height:8px;border-radius:2px}
.lg-zone{position:absolute;border:2px solid ${C.ink};pointer-events:none}
.lg-mid{position:absolute;border-top:1px dashed ${C.ink};opacity:.6;pointer-events:none}
.lg-tip small{display:block;font-weight:500;opacity:.85}
.lg-tip{position:absolute;background:${C.ink};color:${C.card};font-size:11px;font-weight:700;padding:3px 6px;border-radius:4px;white-space:nowrap;pointer-events:none}
.lg-axis{display:flex;justify-content:space-between;font-size:11px;color:${C.mute};margin-top:4px}
.dm{display:flex;flex-direction:column;gap:8px}
.dm-frame{display:grid;grid-template-columns:20px minmax(0,1fr);gap:4px;max-width:620px;width:100%;margin:0 auto}
.dm-ylab{writing-mode:vertical-rl;transform:rotate(180deg);text-align:center;font-size:12px;font-weight:700;color:${C.body}}
.dm-plot{position:relative;padding:0 0 40px 28px}
.dm-box{position:relative;border:1px solid ${C.line};border-radius:6px;overflow:hidden;touch-action:manipulation;outline:none}
.dm-box:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.dm-canvas{display:block;width:100%;aspect-ratio:1/1;image-rendering:pixelated}
.dm-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.dm-dot{position:absolute;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;border:1.5px solid ${C.card};pointer-events:none;transition:transform .12s ease-out}
.dm-dot.hot{transform:scale(1.6);z-index:2}
.dm-dot.on{width:16px;height:16px;margin:-8px 0 0 -8px;border:3px solid ${C.ink};z-index:3}
.dm-dot.out{opacity:.18}
/* ---- finder labels + right-hand list (2026-12-10) ---- */
.dm-lab{position:absolute;z-index:4;transform:translate(8px,-50%);display:inline-flex;align-items:center;gap:4px;padding:1px 6px 1px 2px;border-radius:6px;background:${C.card};border:1px solid ${C.lineStrong};font-size:10px;font-weight:700;color:${C.ink};white-space:nowrap;pointer-events:none}
.dm-lab.left{transform:translate(calc(-100% - 8px),-50%)}
.dm-lab.only{transform:translate(-50%,-50%);padding:0;border:0;background:transparent;z-index:3}
.dm-lab b,.psd-rank{display:inline-grid;place-items:center;min-width:16px;height:16px;border-radius:4px;font-size:10px;font-weight:800;font-style:normal;color:${C.card}}
.dm-lab.behind b,.psd-findcard.behind .psd-rank{background:${C.bad}}
.dm-lab.ahead b,.psd-findcard.ahead .psd-rank{background:${C.good}}
.psd-findcard{border-top:3px solid ${C.orange}}
.psd-findlist{list-style:none;margin:0;padding:0}
.psd-findlist a{display:grid;grid-template-columns:20px minmax(0,1fr) auto auto;align-items:center;gap:8px;padding:8px 16px;border-top:1px solid ${C.line};text-decoration:none;color:inherit;min-height:44px}
.psd-findlist a:hover{background:${C.soft}}
.psd-findlist li.thin a{opacity:.6}
.psd-findnum{text-align:right;font-variant-numeric:tabular-nums;font-size:13px}
.psd-findnum small,.psd-findlist .psd-delta small{display:block;font-size:10px;color:${C.mute};font-weight:500}
.psd-findlist .psd-delta{text-align:right;font-weight:800;font-size:13px;font-variant-numeric:tabular-nums;min-width:64px}
/* ---- classic panels inside the dashboard (2026-12-10) ---- */
.psd-pvnav{display:flex;flex-wrap:wrap;gap:0;border-bottom:1px solid ${C.line};margin:16px 0;overflow-x:auto;scroll-snap-type:x mandatory}
.psd-pvnav a{min-height:44px;display:inline-flex;align-items:center;padding:0 12px;font-size:13px;font-weight:600;color:${C.body};text-decoration:none;border-bottom:2px solid transparent;margin-bottom:-1px;white-space:nowrap;scroll-snap-align:start}
.psd-pvnav a[aria-current]{color:${C.orangeText};border-bottom-color:${C.orange}}
.psd-classic{padding:16px;overflow-x:auto;-webkit-overflow-scrolling:touch}
.psd-classic table th:first-child,.psd-classic table td:first-child{position:sticky;left:0;z-index:1;background:${C.card};white-space:nowrap;box-shadow:1px 0 0 ${C.line}}
.psd-classic table thead th:first-child{z-index:2}
.psd-classic table tr:hover td:first-child{background:${C.soft}}
.psd-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;margin-top:12px}
.psd-ctile{border:1px solid ${C.line};border-radius:6px;padding:12px;background:${C.card};min-width:0}
.psd-ctile-h{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:8px;font-size:14px}
.psd-ctile-h a{white-space:nowrap;font-size:12px;font-weight:700;color:${C.orangeText}}
.psd-legendwrap{margin:8px 0}
@media (max-width:640px){ .psd-pvnav{flex-wrap:nowrap} .psd-tiles{grid-template-columns:minmax(0,1fr)} }
.dm-dot.found{width:13px;height:13px;margin:-6.5px 0 0 -6.5px;border:2px solid ${C.ink};z-index:2}
.dm-plot .ab.float{position:absolute;z-index:6;width:46%;min-width:300px;max-height:calc(100% - 48px)}
/* ---- show filter + area box (2026-12-10) ---- */
.dm-find{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 12px;font-size:12px;color:${C.mute};font-weight:600}
.dm-find button{min-height:40px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font-size:12px;font-weight:600;color:${C.body};cursor:pointer}
.dm-find button.on{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText}}
.ab{display:flex;flex-direction:column;background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px;padding:12px;margin:12px 0 0;font-variant-numeric:tabular-nums}
.ab-head{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}
.ab-head b{display:block;font-size:14px;color:${C.ink}}
.ab-head span{display:block;font-size:11px;line-height:1.45;color:${C.body};margin-top:2px}
.ab-x{flex:0 0 32px;height:32px;border:1px solid ${C.line};border-radius:6px;background:${C.card};font-size:18px;line-height:1;color:${C.body};cursor:pointer}
.ab-ctl{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
.ab-seg{display:flex;border:1px solid ${C.lineStrong};border-radius:6px;overflow:hidden}
.ab-seg button{min-height:32px;padding:0 8px;border:0;border-right:1px solid ${C.line};background:${C.card};font-size:11px;font-weight:600;color:${C.body};cursor:pointer}
.ab-seg button:last-child{border-right:0}
.ab-seg button.on{background:${C.orangeTint};color:${C.orangeText}}
.ab-scroll{overflow:auto;min-height:0;flex:1 1 auto;max-height:420px;border-top:1px solid ${C.line}}
.ab-t{width:100%;border-collapse:collapse;font-size:12px}
.ab-t th{position:sticky;top:0;background:${C.sand};text-align:right;font-weight:600;color:${C.mute};font-size:10px;padding:4px 6px;white-space:nowrap}
.ab-t th:first-child,.ab-t td:first-child{text-align:left;position:sticky;left:0;background:${C.card}}
.ab-t th:first-child{background:${C.sand}}
.ab-t td{padding:6px;border-top:1px solid ${C.line};text-align:right;white-space:nowrap;color:${C.ink};vertical-align:top}
.ab-t td small{display:block;font-size:10px;color:${C.mute}}
.ab-t tr{cursor:pointer}
.ab-t tbody tr:hover td{background:${C.soft}}
.ab-t tr.thin td{color:${C.faint}}
.ab-t td.up{color:${C.goodText}} .ab-t td.down{color:${C.badText}}
.ab-t tr.thin td.up,.ab-t tr.thin td.down{color:${C.faint}}
.ab-who{display:flex;align-items:center;gap:8px}
.ab-who b{display:block;font-size:12px}
.ab-empty{font-size:12px;color:${C.body};margin:8px 0}
.dm-find .dm-draw{margin-left:auto}
.dm-draw.on{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText}}
.dm-box.drawing{touch-action:none;cursor:crosshair}
.ar{font-variant-numeric:tabular-nums}
.ar-clear{min-height:32px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font-size:12px;font-weight:600;color:${C.body};cursor:pointer}
.ar-sub{margin:0 0 8px}
.ar-split{display:flex;gap:2px;height:6px;margin:0 16px 4px}
.ar-seg{display:block;border-radius:2px;flex-basis:0;min-width:4px}
.ar-seg.ahead{background:${C.good}} .ar-seg.line{background:${C.stone}} .ar-seg.behind{background:${C.bad}}
.ar-b{border-top:1px solid ${C.line};padding:12px 0 4px}
.ar-bh{display:flex;justify-content:space-between;align-items:baseline;padding:0 16px;font-size:13px;color:${C.ink}}
.ar-bh span{font-size:18px;font-weight:800}
.ar-b.ahead .ar-bh span{color:${C.goodText}} .ar-b.behind .ar-bh span{color:${C.badText}}
.ar-bn{margin:2px 16px 6px;font-size:11px;color:${C.mute}}
.ar-none{margin:0 16px 8px;font-size:12px;color:${C.faint}}
.ar-list{list-style:none;margin:0;padding:0;max-height:300px;overflow:auto}
.ar-list li{border-top:1px solid ${C.line}}
.ar-list button{display:grid;grid-template-columns:24px minmax(0,1.3fr) minmax(0,1fr) auto;align-items:center;gap:8px;width:100%;min-height:44px;padding:6px 16px;border:0;background:transparent;text-align:left;font:inherit;cursor:pointer}
.ar-list button:hover{background:${C.soft}}
.ar-who b,.ar-num b{display:block;font-size:12px;color:${C.ink}}
.ar-who small,.ar-num small,.ar-gap small{display:block;font-size:10px;color:${C.mute}}
.ar-num{text-align:right}
.ar-gap{text-align:right;font-size:12px;font-weight:700;color:${C.body}}
.ar-gap.up{color:${C.goodText}} .ar-gap.down{color:${C.badText}}
.ar-list li.thin *{color:${C.faint} !important}
@media (max-width:900px){.ar-list button{grid-template-columns:24px minmax(0,1fr) auto}.ar-num{display:none}}
.sf{padding:0 12px 12px;font-variant-numeric:tabular-nums}
.sf-presets{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 12px;font-size:12px;font-weight:600;color:${C.mute}}
.sf-presets button,.sf-add{min-height:40px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font-size:12px;font-weight:600;color:${C.body};cursor:pointer}
.sf-presets button:hover,.sf-add:hover{background:${C.soft}}
.sf-row{display:grid;grid-template-columns:minmax(120px,170px) minmax(0,1fr) 44px;gap:12px;align-items:end;padding:8px 0;border-top:1px solid ${C.line}}
.sf-m,.sf-s{display:flex;flex-direction:column;gap:4px;font-size:12px;color:${C.mute};font-weight:600;min-width:0}
.sf-m select{min-height:40px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:13px;color:${C.ink};padding:0 8px}
.sf-s b{color:${C.ink}}
.sf-s input{width:100%;min-height:32px;accent-color:${C.orange}}
.sf-s small{font-size:10px;font-weight:400;color:${C.faint}}
.sf-x{width:44px;height:40px;border:1px solid ${C.line};border-radius:6px;background:${C.card};font-size:18px;color:${C.body};cursor:pointer}
.sf-foot{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 0}
.sf-mid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 8px}
.sf-mid b{display:block;font-size:15px;color:${C.ink}}
.sf-mid span{display:block;font-size:10px;color:${C.mute}}
@media (max-width:900px){.sf-row{grid-template-columns:minmax(0,1fr) 44px}.sf-m{grid-column:1/2}.sf-s{grid-column:1/2}.sf-x{grid-row:1;grid-column:2}.sf-mid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.sl{position:relative}
.ar-list{position:relative}
.sl-more{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);min-height:36px;padding:0 12px;border:1px solid ${C.orangeBorder};border-radius:6px;background:${C.orangeTint};font:inherit;font-size:12px;font-weight:700;color:${C.orangeText};cursor:pointer;white-space:nowrap}
.mb-wrap{position:sticky;bottom:16px;height:0;z-index:20;display:flex;justify-content:center;pointer-events:none}
.mb-wrap[hidden]{display:none}
.mb-pill{pointer-events:auto;transform:translateY(-100%);min-height:44px;padding:0 20px;border:1px solid ${C.orange};border-radius:6px;background:${C.orange};font:inherit;font-size:14px;font-weight:800;color:#fff;cursor:pointer;display:inline-flex;align-items:center;gap:8px}
.mb-arrow{display:inline-block;animation:mb-bob 1.4s ease-in-out infinite}
@keyframes mb-bob{0%,100%{transform:translateY(-2px)}50%{transform:translateY(3px)}}
@media (prefers-reduced-motion:reduce){.mb-arrow{animation:none}}
.psd-jump{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 12px;font-size:13px;font-weight:700;color:${C.body}}
.psd-jump a{min-height:36px;display:inline-flex;align-items:center;padding:0 12px;border:1px solid ${C.line};border-radius:6px;background:${C.card};color:${C.ink};text-decoration:none}
.psd-jump a:hover{border-color:${C.orange};color:${C.orangeText}}
@media (max-width:900px){.psd-jump a{min-height:44px}}
@media (max-width:900px){.sl-more,.mb-pill{min-height:44px}}
.ab-foot{font-size:10px;line-height:1.45;color:${C.faint};margin:8px 0 0}
@media (max-width:900px){
  .dm-plot .ab.float{position:static;width:auto;min-width:0;max-height:none}
  .ab-scroll{max-height:60vh}
  .dm-find button,.ab-seg button{min-height:44px}
  .ab-x{flex-basis:44px;height:44px}
}
/* ---- arm angle + speed dial (2026-12-10) ---- */
.sd-wrap{border:1px solid ${C.line};border-radius:6px;background:${C.card};margin:0 0 12px}
.sd-wrap>summary{cursor:pointer;list-style:none;min-height:44px;display:flex;align-items:center;gap:8px;padding:0 12px;font-weight:700;font-size:14px;color:${C.orangeText}}
.sd-wrap>summary::-webkit-details-marker{display:none}
.sd-wrap>summary::before{content:'+';font-weight:800;width:12px}
.sd-wrap[open]>summary::before{content:'−'}
.sd-wrap>summary span{font-weight:500;font-size:12px;color:${C.mute}}
.sd{padding:0 12px 12px}
.sd-dims{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.sd-dim{min-width:0}
.sd-head{display:flex;justify-content:space-between;align-items:baseline;font-size:12px;color:${C.mute};font-weight:600}
.sd-head b{font-size:14px;color:${C.ink};font-variant-numeric:tabular-nums}
.sd-bars{display:flex;align-items:flex-end;gap:2px;height:40px;margin-top:8px}
.sd-bars button{flex:1;min-width:0;border:0;padding:0;border-radius:2px 2px 0 0;cursor:pointer}
.sd-ends{display:flex;justify-content:space-between;font-size:10px;color:${C.faint};font-variant-numeric:tabular-nums;margin-top:4px}
.sd-range{display:flex;align-items:center;gap:8px;font-size:11px;color:${C.mute};min-height:32px}
.sd-range span{width:48px}
.sd-range input{flex:1;min-height:32px;-webkit-appearance:none;appearance:none;background:transparent;cursor:pointer}
.sd-range input::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:${C.lineStrong}}
.sd-range input::-moz-range-track{height:4px;border-radius:2px;background:${C.lineStrong}}
.sd-range input::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;margin-top:-8px;border-radius:50%;background:${C.orange};border:2px solid ${C.card}}
.sd-range input::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:${C.orange};border:2px solid ${C.card}}
.sd-range input:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.sd-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;align-items:center}
.sd-seg{display:flex;flex-wrap:wrap;border:1px solid ${C.lineStrong};border-radius:6px;overflow:hidden}
.sd-seg button{min-height:40px;padding:0 12px;border:0;border-right:1px solid ${C.line};background:${C.card};font-size:12px;font-weight:600;color:${C.body};cursor:pointer}
.sd-seg button:last-child{border-right:0}
.sd-seg button.on{background:${C.orangeTint};color:${C.orangeText}}
.sd-link{min-height:40px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font-size:12px;font-weight:600;color:${C.orangeText};cursor:pointer}
.sd-sum{margin:0;padding:0 12px 12px;font-size:13px;line-height:1.5;color:${C.body};font-variant-numeric:tabular-nums}
.sd-sum b{color:${C.ink}}
.sd-read{margin:12px 0 0;font-size:13px;line-height:1.5;color:${C.body};font-variant-numeric:tabular-nums}
.sd-read p{margin:0 0 4px}
.sd-read b{color:${C.ink}}
.sd-read small{color:${C.mute}}
.sd-kick{display:block;font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText};margin-bottom:4px}
@media (max-width:640px){
  .sd-dims{grid-template-columns:minmax(0,1fr)}
  .sd-seg{width:100%}
  .sd-seg button{flex:1 1 auto;min-height:44px}
  .sd-link{min-height:44px;width:100%}
  .sd-range input{min-height:44px}
}
.dm-cross{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;pointer-events:none;z-index:4;background:linear-gradient(${C.ink},${C.ink}) center/2px 100% no-repeat,linear-gradient(${C.ink},${C.ink}) center/100% 2px no-repeat;border-radius:50%;box-shadow:0 0 0 2px rgba(255,255,255,.8) inset}
.dm-tip{position:fixed;z-index:1000;width:220px;font-family:${SANS};font-variant-numeric:tabular-nums;background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px;padding:8px 10px;font-size:12px;line-height:1.45;color:${C.ink};pointer-events:none}
.dm-tip b{font-size:14px} .dm-tip small{color:${C.body}}
.dm-xt{position:absolute;left:28px;right:0;bottom:22px;height:16px}
.dm-xt span{position:absolute;transform:translateX(-50%);font-size:11px;color:${C.mute}}
.dm-yt{position:absolute;left:0;top:0;width:24px;bottom:40px}
.dm-yt span{position:absolute;right:0;transform:translateY(-50%);font-size:11px;color:${C.mute}}
.dm-xlab{position:absolute;left:28px;right:0;bottom:0;display:flex;justify-content:space-between;font-size:12px;font-weight:700;color:${C.body}}
.dm-read{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 12px;font-size:13px;color:${C.body};background:${C.sand};border-radius:6px;padding:8px 12px}
.dm-read b{color:${C.ink}}
.dm-key{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;font-size:12px;color:${C.body}}
.dm-ramp{display:inline-block;width:150px;height:10px;border-radius:2px}
.dm-ticks{display:inline-flex;justify-content:space-between;width:150px;margin-left:-162px;margin-top:26px;font-size:10px;color:${C.mute}}
.dm-ticks i{font-style:normal}
.dm-dots{display:inline-flex;align-items:center;gap:6px}
.dm-dots i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-left:6px}
@keyframes psdIn{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
@keyframes psdBack{from{opacity:0;transform:translateX(-24px)}to{opacity:1;transform:none}}
.psd-in{animation:psdIn .28s cubic-bezier(.16,1,.3,1) both}.psd-back{animation:psdBack .28s cubic-bezier(.16,1,.3,1) both}
@media (prefers-reduced-motion:reduce){.psd-in,.psd-back{animation:none}}
@media (max-width:1100px){.psd-grid{grid-template-columns:minmax(0,1fr)}.psd-span2{grid-column:auto}}
@media (max-width:900px){
  .psd{flex-direction:column}
  .psd-side{flex:none;border-right:0;border-bottom:1px solid ${C.line}}
  .psd-menu{position:static;max-height:none}
  .psd-burger{display:inline-flex}
  .psd-side nav{display:none}
  .psd-toggle:checked ~ nav{display:flex}
  .psd-bar{flex-wrap:nowrap;overflow-x:auto;padding:8px 16px}
  .psd-bar > *{flex-shrink:0}
  .psd-body{padding:16px}
  .psd-gaprow{grid-template-columns:150px minmax(0,1fr) 52px;gap:8px}
  .psd-loc{grid-template-columns:minmax(0,1fr)}
  .psd-band{grid-template-columns:78px minmax(0,1fr) 80px;gap:6px}
  .psd-acts button,.psd-acts a{min-height:44px}
  .psd-tile{min-height:64px}
  .psd-seg a,.psd-chip,.psd-item{min-height:44px}
  .psd-ch a,.psd-crumbs a,.psd-table td:first-child a{display:inline-flex;align-items:center;min-height:44px}
  .psd-title h1 span{display:block;margin:4px 0 0}
}

/* ---- shape visuals (2026-12-09): diverging dot rows, band dot plots, map readout, shape finder, labelled plate zone, 5 x 5 compass ---- */
.psd-dv{display:flex;flex-direction:column}
.psd-dv-row{display:grid;grid-template-columns:110px minmax(0,1fr) 150px;gap:12px;align-items:center;min-height:40px;border-top:1px solid ${C.line}}
.psd-dv-row .lab{font-size:13px;font-weight:600;color:${C.body}}
.psd-dv-row .trk{position:relative;height:20px}
.psd-dv-row .trk::before{content:'';position:absolute;left:0;right:0;top:9px;height:2px;background:${C.sand}}
.psd-dv-row .mid{position:absolute;left:50%;top:0;bottom:0;width:2px;margin-left:-1px;background:${C.ink};opacity:.55}
.psd-dv-row .lnk{position:absolute;top:9px;height:2px}
.psd-dv-row .dot{position:absolute;top:10px;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;border:2px solid ${C.card};box-sizing:content-box}
.psd-dv-row .dot.cap{border-radius:2px}
.psd-dv-row .num{text-align:right;line-height:1.25}
.psd-dv-row .num b{display:block;font-size:15px;font-weight:800;color:${C.ink}}
.psd-dv-row .num small{display:block;font-size:11px;color:${C.mute}}
.psd-dv-row.thin .lab,.psd-dv-row.thin .num b{color:${C.faint}}
.psd-dv-axis,.psd-dv-ticks{display:grid;grid-template-columns:110px minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) 150px;gap:12px;font-size:11px;color:${C.mute}}
.psd-dv-axis{border-top:1px solid ${C.line};padding-top:4px}
.psd-dv-ticks{color:${C.faint}}
.psd-dv-axis span,.psd-dv-ticks span{white-space:nowrap}
.psd-dv-axis span:nth-child(1){grid-column:2;text-align:left}.psd-dv-axis span:nth-child(2){grid-column:3;text-align:center;font-weight:700;color:${C.body}}.psd-dv-axis span:nth-child(3){grid-column:4;text-align:right}
.psd-dv-ticks span:nth-child(1){grid-column:2;text-align:left}.psd-dv-ticks span:nth-child(2){grid-column:3;text-align:center}.psd-dv-ticks span:nth-child(3){grid-column:4;text-align:right}
.psd-dv.compact .psd-dv-row{min-height:34px;grid-template-columns:64px minmax(0,1fr) 140px}
.psd-dv.compact .psd-dv-axis,.psd-dv.compact .psd-dv-ticks{grid-template-columns:64px minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) 140px}
.sp-row{align-items:center}
.sp-status{font-size:12px;font-weight:600;color:${C.mute};display:inline-flex;align-items:center;gap:8px;min-height:44px}
.sp-spin{width:16px;height:16px;border-radius:50%;border:2px solid ${C.line};border-top-color:${C.orange};animation:sp-turn .7s linear infinite}
@keyframes sp-turn{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.sp-spin{animation-duration:2s}}
html[data-shape-pending] .psd-fill .psd-card:not(.psd-pickcard),html[data-shape-pending] .psd-grid .psd-card{opacity:.45;transition:opacity .15s}
html[data-shape-pending] body::after{content:'Updating the charts…';position:fixed;top:76px;right:24px;z-index:60;padding:10px 14px 10px 40px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font-size:13px;font-weight:700;color:${C.ink}}
html[data-shape-pending] body::before{content:'';position:fixed;top:87px;right:178px;z-index:61;width:16px;height:16px;border-radius:50%;border:2px solid ${C.line};border-top-color:${C.orange};animation:sp-turn .7s linear infinite}
.psd-fill .psd-card{transition:opacity .15s}
.psd-fill{align-items:stretch}.psd-fill>.psd-stack>.psd-card:last-child{flex:1}
.psd-ctiles{align-items:stretch;grid-template-columns:minmax(0,1fr)}
.psd-ctiles>.psd-card{background:linear-gradient(var(--tt),var(--tt) 74px,${C.card} 74px)}
.psd-t1{--tc:${C.orange};--tt:${C.orangeTint}} .psd-t2{--tc:${C.blue};--tt:${C.blueTint}} .psd-t3{--tc:${C.good};--tt:${C.goodTint}} .psd-t4{--tc:${C.bad};--tt:${C.badTint}}
.psd-ttl{display:flex;align-items:center;gap:8px;position:relative}
.psd-info{position:relative} .psd-info summary{list-style:none;cursor:pointer;width:22px;height:22px;border-radius:50%;border:1.5px solid ${C.mute};color:${C.body};font-size:12px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;background:${C.card}}
.psd-info summary::-webkit-details-marker{display:none} .psd-info[open] summary{background:${C.ink};color:${C.card};border-color:${C.ink}}
.psd-info p{position:absolute;z-index:5;left:0;top:30px;width:300px;max-width:70vw;margin:0;padding:12px;background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px;font-size:13px;font-weight:500;line-height:1.45;color:${C.body}}
@media (max-width:900px){.psd-info summary{width:32px;height:32px}}
.psd-tilehead{align-items:flex-start;min-height:50px}
.psd-tilehead>b{font-size:16px;padding-top:2px}
.psd-hv{text-align:right;line-height:1.1;display:flex;flex-direction:column;align-items:flex-end}
.psd-hv strong{font-size:28px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums}
.psd-hv small{font-size:11px;font-weight:600;color:${C.body};margin-top:2px}
.psd-t2 .psd-bd-row .dot{background:${C.blue}} .psd-t2 .psd-bd-row .lab em{background:${C.blueTint};color:${C.blueText}}
.psd-t2 .psd-bd-row.thin .dot{background:${C.stone}}
.psd-bd{display:flex;flex-direction:column}
.psd-bd-row{display:grid;grid-template-columns:84px minmax(0,1fr) 168px;gap:12px;align-items:center;min-height:36px;border-top:1px solid ${C.line}}
.psd-bd-row.head{min-height:24px;border-top:0;font-size:11px;font-weight:700;color:${C.mute}}
.psd-bd-row.head span:last-child{text-align:right}
.psd-bd-row .lab{font-size:13px;font-weight:600;color:${C.ink}}
.psd-bd-row .lab em{display:inline-block;margin-left:6px;font-style:normal;font-size:10px;font-weight:800;padding:1px 5px;border-radius:4px;background:${C.orangeTint};color:${C.orangeText}}
.psd-bd-row.his{background:${C.soft}}
.psd-bd-row .trk{position:relative;height:24px}
.psd-bd-row .trk::before{content:'';position:absolute;left:0;right:0;top:12px;height:1px;background:${C.line}}
.psd-bd-row .ref{position:absolute;top:0;bottom:0;width:0;border-left:1px dashed ${C.mute}}
.psd-bd-row .lnk{position:absolute;top:11px;height:2px;background:${C.lineStrong}}
.psd-bd-row .ring{position:absolute;top:12px;width:10px;height:10px;margin:-7px 0 0 -7px;border-radius:50%;border:2px solid ${C.ink};background:transparent;box-sizing:content-box;z-index:1}
.psd-bd-row .dot{position:absolute;top:12px;border-radius:50%;background:${C.orange};border:2px solid ${C.card};box-sizing:border-box}
.psd-bd-row.thin .dot{background:${C.stone}} .psd-bd-row.thin .lab,.psd-bd-row.thin .num b{color:${C.faint}}
.psd-bd-row .num{text-align:right;line-height:1.25}
.psd-bd-row .num b{display:block;font-size:14px;font-weight:800}
.psd-bd-row .num small{display:block;font-size:11px;color:${C.mute}}
.psd-bd-row.axis{border-top:0;min-height:20px}
.psd-bd-row.reflab{border-top:0;min-height:20px}.psd-bd-row.reflab .trk{height:18px}.psd-bd-row.reflab .trk::before{display:none}
.psd-bd-row.reflab i{position:absolute;top:0;transform:translateX(-50%);white-space:nowrap;font-style:normal;font-size:11px;font-weight:700;color:${C.ink}}
.psd-bd-row.axis .trk{height:16px}.psd-bd-row.axis .trk::before{display:none}
.psd-bd-row.axis i{position:absolute;top:0;transform:translateX(-50%);font-style:normal;font-size:11px;color:${C.mute}}
.psd-legend .ring{display:inline-block;width:8px;height:8px;border-radius:50%;border:2px solid ${C.ink};margin-right:4px;vertical-align:-1px}
.psd-legend .ref{display:inline-block;width:0;height:12px;border-left:1px dashed ${C.mute};margin-right:4px;vertical-align:-2px}
.psd-take{margin:0;font-size:13px;color:${C.ink};font-weight:600}
.psd-rd{display:flex;flex-direction:column;gap:8px;background:${C.sand};border-radius:6px;padding:12px;min-height:220px}
.psd-rd-s{margin:0;font-size:13px;line-height:1.55;color:${C.body}}
.psd-rd-s b{color:${C.ink};font-weight:800}
.psd-rd-tag{display:inline-block;font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:${C.orangeText};margin-right:4px}
.psd-rd .psd-dv-row{border-top-color:${C.lineStrong}}
.psd-rd .psd-dv-row .trk::before{background:${C.card}}
.psd-rd-who{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;color:${C.body}}
.psd-rd-who .h{flex-basis:100%}
.psd-rd-who button{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 10px 0 4px;border:1px solid ${C.line};border-radius:6px;background:${C.card};font:inherit;font-size:12px;font-weight:700;color:${C.ink};cursor:pointer}
.psd-rd-who button:hover{border-color:${C.orange}} .psd-rd-who button:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.psd-rd-who .more{font-weight:700}
.dm-rank{position:absolute;z-index:3;transform:translate(2px,2px);min-width:16px;height:16px;padding:0 3px;box-sizing:border-box;border-radius:4px;background:${C.ink};color:${C.card};font-size:11px;font-weight:800;line-height:16px;text-align:center;pointer-events:none}
.psd-sfwrap summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:13px;font-weight:800;color:${C.orangeText};border-top:1px solid ${C.line}}
.psd-sf{display:flex;flex-direction:column;gap:8px}
.psd-sf-ctl{display:flex;flex-wrap:wrap;gap:8px}
.psd-sf-ctl label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:${C.body}}
.psd-sf-ctl select{min-height:44px;border:1px solid ${C.lineStrong};border-radius:6px;padding:0 8px;background:${C.card};font:inherit;font-size:13px;font-weight:700;color:${C.ink}}
.psd-sf-ctl select:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.psd-sf-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.psd-sf-list button{width:100%;display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:10px;align-items:center;min-height:48px;padding:4px 4px;border:0;border-top:1px solid ${C.line};background:transparent;font:inherit;text-align:left;color:${C.ink};cursor:pointer}
.psd-sf-list button:hover{background:${C.soft}} .psd-sf-list button:focus-visible{outline:2px solid ${C.orange};outline-offset:-2px}
.psd-sf-list .rk{width:22px;height:22px;border-radius:4px;background:${C.ink};color:${C.card};font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center}
.psd-sf-list b{display:block;font-size:14px;font-weight:800} .psd-sf-list small{display:block;font-size:11px;color:${C.mute}}
.psd-sf-list .vl{text-align:right}
.lg-third{position:absolute;pointer-events:none;opacity:.35}
.lg-third.v{border-left:1px solid ${C.ink}} .lg-third.h{border-top:1px solid ${C.ink}}
.lg-lab{position:absolute;transform:translate(-50%,-50%);display:inline-flex;align-items:baseline;gap:3px;padding:1px 5px;border-radius:4px;background:${C.card};border:1px solid ${C.line};font-size:11px;font-weight:600;color:${C.body};white-space:nowrap;pointer-events:none}
.lg-lab b{font-size:12px;font-weight:800;color:${C.ink}}
.lg-lab.col{flex-direction:column;align-items:center;gap:0;padding:2px 3px;font-size:10px}
.lg-lab.in{background:${C.card}}
.psd-loc2{display:grid;grid-template-columns:minmax(0,440px) minmax(0,1fr);gap:20px;align-items:start}
.psd-loc2 .psd-take{margin-bottom:8px}
.psd-compass.c5{grid-template-columns:repeat(5,minmax(0,1fr));gap:3px}
.psd-compass.c5 .psd-tile{min-height:54px;border-width:2px}
.psd-compass.c5 .psd-tile b{font-size:13px} .psd-compass.c5 .psd-tile small{font-size:10px}
.psd-tile.thin{background:${C.sand};color:${C.faint}}
.psd-compass-ax{display:flex;justify-content:space-between;font-size:11px;color:${C.mute}}
@media (max-width:900px){
  .psd-dv-row,.psd-dv.compact .psd-dv-row{grid-template-columns:56px minmax(0,1fr) 112px;gap:8px}
  .psd-dv-axis,.psd-dv-ticks,.psd-dv.compact .psd-dv-axis,.psd-dv.compact .psd-dv-ticks{grid-template-columns:56px minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) 112px;gap:8px}
  .psd-dv-row .lab{font-size:12px}
  .psd-bd-row{grid-template-columns:64px minmax(0,1fr) 112px;gap:8px}
  .psd-bd-row .num small{font-size:10px}
  .psd-loc2{grid-template-columns:minmax(0,1fr)}
  .psd-sf-ctl label{flex:1 1 140px} .psd-sf-ctl select{width:100%}
  .psd-rd-who button{min-height:44px}
  .psd-compass.c5 .psd-tile{min-height:52px}
}
`

// ---- Leaders view and pitcher story (LeadersView.tsx, PitcherStory.tsx, storyKit.tsx) ----------------------------------------------------------------------------------------
// Its own block (st- prefix) so it never collides with the dashboard's psd- rules; rendered by those components in their own <style>. Same rules: C tokens only, 6px corners,
// no shadows, tabular numbers, plain @media, tap targets of 44px or more on touch layouts.
export const STORY_CSS = `
.st-head{margin:32px 0 12px}
.st-head h2{margin:2px 0 0;font-size:22px;font-weight:800;letter-spacing:-.01em;color:${C.ink}}
.st-kick{display:block;font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText}}
.st-q,.st-lede{margin:4px 0 0;font-size:14px;line-height:1.5;color:${C.body};max-width:1000px}
.st-lede{margin:0 0 12px}
.st-question{margin-top:16px;gap:12px}
.st-big{margin:0;font-size:20px;font-weight:800;line-height:1.3;color:${C.ink};max-width:1000px}
.st-kpis{display:flex;flex-direction:row;flex-wrap:wrap;border:1px solid ${C.line};border-radius:6px;overflow:hidden}
.st-kpis > div:last-child{border-right:0}
@media (max-width:520px){.st-kpis{display:grid;grid-template-columns:1fr 1fr}.st-kpis > div{border-right:0;border-bottom:1px solid ${C.line}}.st-kpis > div:nth-child(odd){border-right:1px solid ${C.line}}}
.st-verdict{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px 12px}
.st-verdict b{font-size:18px;font-weight:800} .st-verdict span{font-size:13px;color:${C.body}}
.st-dbwrap{max-width:640px}
.st-dblab{display:flex;justify-content:space-between;font-size:11px;color:${C.mute}}
.st-face{display:inline-flex;align-items:center;gap:8px;min-width:0}
.st-face img{flex:none}
.st-face > span{min-width:0}
.st-face b{display:block;font-size:13px;color:${C.ink};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st-face small{display:flex;align-items:center;gap:4px;font-size:11px;color:${C.mute};font-weight:500}
.st-db{position:relative;display:block;height:18px;min-width:0}
.st-db .track{position:absolute;left:0;right:0;top:8px;height:2px;background:${C.sand}}
.st-db .link{position:absolute;top:8px;height:2px;background:${C.lineStrong}}
.st-db .shape{position:absolute;top:3px;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:${C.card};border:2px solid ${C.stone};box-sizing:border-box}
.st-db .own{position:absolute;top:2px;width:14px;height:14px;margin-left:-7px;border-radius:50%;border:2px solid ${C.card};box-sizing:border-box}
.st-db.big{height:32px} .st-db.big .track,.st-db.big .link{top:15px} .st-db.big .shape{top:8px;width:16px;height:16px;margin-left:-8px} .st-db.big .own{top:6px;width:20px;height:20px;margin-left:-10px}
.st-axis{position:relative;display:block;height:14px;font-size:10px;font-weight:600;color:${C.mute}}
.st-axis span{position:absolute;top:0;transform:translateX(-50%);white-space:nowrap}
.st-axis span:first-child{transform:none} .st-axis span:last-child{transform:translateX(-100%)}
.st-div{position:relative;display:block;height:14px;min-width:0}
.st-div .mid{position:absolute;left:50%;top:0;bottom:0;width:1px;background:${C.mute}}
.st-div .fill{position:absolute;top:3px;height:8px}
.st-list{display:flex;flex-direction:column}
.st-row{display:grid;grid-template-columns:auto minmax(130px,1.3fr) minmax(0,1fr) 132px;gap:12px;align-items:center;min-height:48px;padding:4px 4px;border-top:1px solid ${C.line};text-decoration:none;color:${C.ink}}
a.st-row:hover{background:${C.soft}}
a.st-row:focus-visible{outline:2px solid ${C.orange};outline-offset:-2px}
.st-row.head{min-height:24px;border-top:0;font-size:11px;font-weight:700;color:${C.mute}}
.st-row.thin{color:${C.faint}} .st-row.thin .st-face b,.st-row.thin .st-name b{color:${C.body}}
.st-name{min-width:0} .st-name b{display:block;font-size:13px} .st-name small{display:block;font-size:11px;color:${C.mute}}
.st-num{text-align:right} .st-num b{display:block;font-size:14px;font-weight:800} .st-num small{display:block;font-size:11px;color:${C.mute};white-space:nowrap}
.st-badge{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:6px;font-size:12px;font-weight:800}
.st-badge.up{background:${C.orange};color:${C.ink}} .st-badge.down{background:${C.blue};color:${C.card}}
.st-band{font-size:12px;font-weight:700;color:${C.body};min-width:64px}
.st-h3{margin:8px 0 0;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:${C.mute}}
.st-loc{margin:0} .st-loc svg{display:block;width:100%;max-width:560px;margin:0 auto}
.st-measures{align-self:flex-start;max-width:100%;overflow-x:auto;margin:0 0 12px}
@media (max-width:900px){.st-measures a{min-height:44px;white-space:nowrap}}
.st-stick{align-self:start;position:sticky;top:72px}
.st-fill{align-items:stretch}
.st-cap{margin-top:8px;font-size:12px;color:${C.mute};text-align:center}
.st-math{margin-top:4px}
.st-mathbody{margin-top:4px;background:${C.sand};border:1px solid ${C.line};border-radius:6px;padding:12px;font-size:12px;line-height:1.6;color:${C.body}}
.st-mathbody p{margin:0 0 8px;background:none;border:0;padding:0}
.st-mathbody b{color:${C.ink}}
.st-mathbody dl{margin:0 0 8px;display:grid;gap:4px}
.st-mathbody dl div{display:grid;grid-template-columns:minmax(120px,max-content) minmax(0,1fr);gap:8px}
.st-mathbody dt{font-weight:800;color:${C.ink}} .st-mathbody dd{margin:0}
.st-mathbody ol{margin:0 0 8px;padding-left:20px}
.st-mtable{background:${C.card};border:1px solid ${C.line};border-radius:6px;margin-bottom:8px}
.st-src{color:${C.mute}}
.st-mrow{padding:12px 0;border-top:1px solid ${C.line};display:flex;flex-direction:column;gap:6px}
.st-mrow small,.st-stripwrap small{font-size:11px;color:${C.mute}}
.st-mrow.thin .st-mtop span{color:${C.body}}
.st-mtop{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:13px}
.st-mtop span{font-weight:600;color:${C.body}} .st-mtop b{font-size:15px;font-weight:800}
.st-stripwrap{padding:8px 0;border-top:1px solid ${C.line}}
.st-strip{display:block;width:100%;height:auto;max-height:44px}
.st-months{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
.st-months > div{display:flex;flex-direction:column;gap:4px;min-width:0}
.st-months b{font-size:12px;font-weight:700;color:${C.body}}
.st-month{display:block;width:100%;height:auto}
.psd-legend .st-dash{width:16px;height:0;border-radius:0;border-top:2px dashed ${C.stone};vertical-align:3px}
.st-faces{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px}
.st-facecard{display:flex;flex-direction:column;gap:8px;min-height:48px;padding:12px;border:1px solid ${C.line};border-radius:6px;text-decoration:none;color:${C.ink};background:${C.card}}
.st-facecard:hover{border-color:${C.orange}} .st-facecard:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
.st-facecard.thin{background:${C.cream}}
.st-chips{display:flex;flex-wrap:wrap;gap:4px}
.st-chips span{font-size:12px;font-weight:700;padding:2px 8px;border-radius:6px;background:${C.sand};color:${C.body}}
.st-facegap{font-size:12px;color:${C.body}} .st-facegap b{font-size:13px;font-weight:800}
@media (max-width:1100px){.st-months{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:900px){.psd-math summary{min-height:44px}}
@media (max-width:600px){
  .st-row{grid-template-columns:auto minmax(0,1fr) 120px;gap:8px}
  .st-row > :nth-child(3){grid-column:1 / -1;order:4}
  .st-row.head{display:none}
  .st-big{font-size:18px}
  .st-head h2{font-size:20px}
  .st-months{grid-template-columns:minmax(0,1fr)}
  .st-faces{grid-template-columns:minmax(0,1fr)}
  .st-mathbody dl div{grid-template-columns:minmax(0,1fr)}
}
`

/** Dark mode (George, 2026-12-10: "navy with no orange", reference: a slate-navy transit app with raised cards and a light selected pill). Off by
 *  default, switched by ThemeToggle, covering the whole page while the lab is open (site header and footer included; leaving the lab turns it off). It works by giving <html>
 *  new values for the --x9-* variables that every C token reads (components/team/ui.tsx), so inline styles, CSS strings and SVG fills all
 *  follow. The site header, footer and notification bell read --x9-dk-* for their few off-token colours (light fallbacks unchanged). The orange tokens become ice white (accent) and raised navy (selected fill), so no orange shows. Red, blue and green keep their data
 *  meaning, lifted for contrast on navy. Canvas heat maps draw with C_HEX and keep their light-theme colours. */
export const DARK_CSS = `
html[data-psd-theme="dark"]{color-scheme:dark;
  --x9-cream:#0E1626;--x9-card:#152036;--x9-sand:#1B2943;--x9-soft:#1F2E4B;--x9-line:#24334F;--x9-line-strong:#31425F;
  --x9-ink:#FFFFFF;--x9-body:#EAF0F8;--x9-mute:#C9D3E2;--x9-faint:#A9B6CA;
  --x9-orange:#DCE7F7;--x9-orange-text:#FFFFFF;--x9-orange-tint:#2A3B5E;--x9-orange-border:#4A5F86;--x9-on-orange:#0E1626;
  --x9-blue:#6FA3E6;--x9-blue-tint:#172A49;--x9-blue-text:#A9C9F2;--x9-stone:#5D6B82;
  --x9-good:#34C495;--x9-good-tint:#11302A;--x9-good-text:#6FDDB5;--x9-bad:#E5534B;--x9-bad-tint:#3A1E25;--x9-bad-text:#FF8F8F;
  --x9-dk-ink2:#FFFFFF;--x9-dk-ink3:#FFFFFF;--x9-dk-link:#EAF0F8;--x9-dk-mute2:#C9D3E2;--x9-dk-faint2:#A9B6CA;--x9-dk-line2:#24334F;--x9-dk-hdr-line:#24334F;
  --x9-dk-input:#1B2943;--x9-dk-input-line:#31425F;--x9-dk-soft2:#1F2E4B;--x9-dk-orange-hover:#FFFFFF;--x9-dk-orange-border2:#4A5F86;--x9-dk-orange-tint2:#2A3B5E;
  --x9-dk-veil:rgba(14,22,38,.7);
  /* lab components' off-token colours (named by their light hex) */
  --x9-dk-3A352C:#FFFFFF;--x9-dk-A8391F:#FF8F8F;--x9-dk-13694F:#6FDDB5;--x9-dk-6B6355:#C9D3E2;--x9-dk-B83A0E:#FFFFFF;--x9-dk-3D382F:#EAF0F8;--x9-dk-F1EEE6:#1F2E4B;--x9-dk-8A8275:#C9D3E2;--x9-dk-FBE6E1:#3A1E1E;--x9-dk-E3F3EC:#11302A;--x9-dk-FFF4CC:#33301A;--x9-dk-FFF1EA:#2A3B5E;--x9-dk-EDE8DC:#24334F;--x9-dk-E7E2D8:#24334F;--x9-dk-FFE4D6:#2A3B5E;--x9-dk-7A5B00:#F2D27A;--x9-dk-2F6DB5:#6FA3E6;--x9-dk-E3EAF2:#172A49;--x9-dk-5E7A99:#A9C9F2;--x9-dk-F3DCCF:#4A5F86;--x9-dk-E6F3EC:#11302A;--x9-dk-7A5800:#F2D27A;--x9-dk-3F5F86:#A9C9F2;--x9-dk-FFF3EE:#2A3B5E;--x9-dk-FBE9E5:#3A1E1E;--x9-dk-A89E8C:#A9B6CA;--x9-dk-FFF3EA:#2A3B5E;--x9-dk-FFF7F3:#2A3B5E;--x9-dk-FFF3EC:#2A3B5E;--x9-dk-D8D2C4:#31425F;--x9-dk-F4EEE3:#1B2943;
  --x9-heat-grad:linear-gradient(to right, #4A93DE, #3B7BC2, #2F639F, #264874, #1C2A45, #5C2C3C, #933445, #C9473F, #F2604A);
  --x9-heat-grad-rev:linear-gradient(to left, #4A93DE, #3B7BC2, #2F639F, #264874, #1C2A45, #5C2C3C, #933445, #C9473F, #F2604A);
  --background:#0E1626;--foreground:#FFFFFF;background:#0E1626;color:#FFFFFF}
html[data-psd-theme="dark"] body{background:#0E1626;color:#FFFFFF}
/* the site cookie banner (components/CookieConsent, Tailwind classes) joins the navy theme while the lab is dark */
html[data-psd-theme="dark"] .x9-cookie{background:#152036 !important;border-top-color:#31425F !important;color:#FFFFFF !important}
html[data-psd-theme="dark"] .x9-cookie .text-yellow-300{color:#C9D3E2 !important}
html[data-psd-theme="dark"] .x9-cookie .border-stone-600{border-color:#4A5F86 !important}
html[data-psd-theme="dark"] .x9-cookie .bg-yellow-300{background:#DCE7F7 !important;color:#0E1626 !important}
.psd-theme{min-height:40px;display:inline-flex;align-items:center;gap:6px;margin-left:auto;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:13px;font-weight:700;color:${C.ink};cursor:pointer}
.psd-theme:hover{background:${C.soft}}
.psd-theme:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
@media (max-width:640px){.psd-theme{min-height:44px;margin-left:0}}

.st-shape{border-top:1px solid ${C.line}} .st-shape>summary{list-style:none;cursor:pointer;display:grid;grid-template-columns:28px minmax(0,1.2fr) minmax(60px,1fr) 88px 18px;gap:12px;align-items:center;min-height:52px}
.st-shape>summary::-webkit-details-marker{display:none}
.st-chev{color:${C.mute};transition:transform .15s} .st-shape[open] .st-chev{transform:rotate(180deg)}
.st-shape[open]>summary{background:${C.soft}}
.st-hold{padding:8px 0 12px 40px;display:flex;flex-direction:column;gap:2px}
.st-holdcap{margin:0 0 4px;font-size:12px;font-weight:700;color:${C.mute}}
.st-hold .st-row{grid-template-columns:24px minmax(0,1fr) 150px}
.st-rank{font-size:12px;font-weight:800;color:${C.mute};text-align:center}
.st-open{margin-top:6px;font-size:13px;font-weight:700;color:${C.orangeText};text-decoration:none;min-height:36px;display:inline-flex;align-items:center}
@media (max-width:900px){.st-shape>summary{grid-template-columns:24px minmax(0,1fr) 72px 16px}.st-shape>summary .st-div{display:none}.st-hold{padding-left:8px}.st-hold .st-row{grid-template-columns:20px minmax(0,1fr) 110px}.st-open{min-height:44px}.st-shape>summary{min-height:44px}}

.dl-pick{display:flex;gap:8px;flex-wrap:wrap} .dl-pick input{flex:1;min-width:200px;min-height:44px;box-sizing:border-box;border:1px solid ${C.lineStrong};border-radius:6px;padding:0 12px;font:inherit;font-size:15px;font-weight:700;color:${C.ink};background:${C.card}}
.dl-pick button,.dl-reset{min-height:44px;padding:0 14px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:13px;font-weight:700;color:${C.ink};cursor:pointer}
.dl-reset{align-self:flex-start;border-color:${C.orange};color:${C.orangeText};background:${C.orangeTint}}
.dl-sliders{display:flex;flex-direction:column;gap:14px}
.dl-sl{position:relative;display:flex;flex-direction:column;gap:6px;font-size:13px}
.dl-sl-h{display:flex;justify-content:space-between;gap:8px;align-items:baseline} .dl-sl-h b{font-size:14px} .dl-sl-h em{font-style:normal;font-weight:800;font-size:15px;font-variant-numeric:tabular-nums} .dl-sl-h small{font-size:11px;font-weight:600;color:${C.mute}}
.dl-sl input[type=range]{width:100%;min-height:32px;accent-color:${C.orange}}
.dl-tick{position:absolute;bottom:9px;width:3px;height:16px;margin-left:-1px;border-radius:1px;background:${C.ink};pointer-events:none;opacity:.7}
.dl-plane{width:100%;max-width:480px;margin:0 auto;display:block;touch-action:none;background:${C.card}}
.dl-fig{display:flex;justify-content:center}
.dl-res td,.dl-res th{white-space:nowrap} .dl-res small{color:${C.mute};font-size:11px;font-weight:500}
.dl-warn{margin:0;padding:10px 12px;border-radius:6px;background:${C.orangeTint};border:1px solid ${C.orangeBorder};font-size:13px;font-weight:600;color:${C.orangeText}}
.dl-list{display:flex;flex-direction:column}
.dl-row{display:grid;grid-template-columns:minmax(0,1.3fr) 110px minmax(0,1fr);gap:12px;align-items:center;min-height:52px;padding:6px 4px;border-top:1px solid ${C.line};text-decoration:none;color:${C.ink}}
.dl-row:hover{background:${C.soft}}
.dl-who b,.dl-res b{display:block;font-size:14px} .dl-who small,.dl-res small{display:block;font-size:11px;color:${C.mute}} .dl-res{text-align:right} .dl-oth{font-size:12px;font-weight:600;color:${C.body}}
.dl-mix{display:flex;flex-direction:column}
.dl-mix-row{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) 84px;gap:12px;align-items:center;min-height:48px;border-top:1px solid ${C.line}}
.dl-mix-l b{display:block;font-size:13px} .dl-mix-l small{display:block;font-size:11px;color:${C.mute}}
.dl-mix-b{display:flex;flex-direction:column;gap:3px} .dl-mix-b i{display:block;height:8px;border-radius:0 4px 4px 0;min-width:0} .dl-mix-b .a{background:${C.orange}} .dl-mix-b .b{background:${C.blue}}
.dl-mix-n{text-align:right} .dl-mix-n b{display:block;font-size:14px} .dl-mix-n small{font-size:11px;color:${C.mute}}
@media (max-width:900px){.dl-row{grid-template-columns:minmax(0,1fr) 84px}.dl-oth{grid-column:1 / -1}.dl-mix-row{grid-template-columns:minmax(0,1fr) 72px}.dl-mix-b{grid-column:1 / -1;order:3}.dl-sl input[type=range]{min-height:44px}}

.ct-bar{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:12px}
.ct-val{font-size:22px;font-weight:800;letter-spacing:-.01em;font-variant-numeric:tabular-nums;color:${C.orangeText}}
.psd-ctile{display:flex;flex-direction:column} .psd-ctile .psd-ctile-h{align-items:center}
.ct-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto;padding-top:8px;font-size:12px;color:${C.mute}} .ct-foot a{font-weight:700;color:${C.orangeText};min-height:44px;display:inline-flex;align-items:center}
.ct-stats{margin:auto 0 0;padding-top:8px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.ct-stats dt{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:${C.faint}} .ct-stats dd{margin:2px 0 0;font-size:14px;font-weight:700;font-variant-numeric:tabular-nums} .ct-stats small{display:block;font-size:11px;font-weight:600;color:${C.mute}}

.ct-own{display:flex;flex-direction:column;gap:4px;max-width:380px;font-size:12px;color:${C.body}} .ct-own b{color:${C.ink}} .ct-own small{font-size:11px;color:${C.mute}}
.ct-own-bar{height:14px;border:1px solid ${C.line};background:linear-gradient(90deg,#2166AC,#F7F7F7,#B2182B)}
.ct-own-l{display:flex;justify-content:space-between;font-weight:800;font-size:11px} .ct-own-l span:first-child{color:#2166AC} .ct-own-l span:last-child{color:#B2182B}

.ct-thin{font-style:normal;font-weight:800;color:${C.orangeText}}
/* The x9 mark is a PNG with an opaque cream backdrop and a black X. On navy: invert (cream -> near-black, black X -> white), turn the hue back so the orange 9 stays orange, then "lighten" so the near-black backdrop drops out over any navy surface (!important beats XMark's inline multiply). */
html[data-psd-theme="dark"] img[src$="x9labs-mark.png"]{filter:invert(1) hue-rotate(180deg);mix-blend-mode:lighten !important}
`
