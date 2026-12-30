// src/components/me/nerve/overviewCss.ts
//
// Styles for the My x9Lab Overview, its side menu and its phone tab bar (George, 2026-12-27: "what changed" first, Apple-style motion).
// Everything is prefixed mo- so nothing here can touch the banner (MeNerveHeader, .mn-*). 4px spacing grid, whole-pixel type, hairlines only.
// Motion: one critically damped spring curve, feedback on the press itself, and nothing that cannot be reversed midway.
import { C, SANS } from '@/components/team/ui'

const SPRING = 'linear(0,.1116,.3144,.5083,.663,.776,.8543,.9068,.9412,.9633,.9773,.986,.9915,.9948,.9969,.9981,1)'

export const OVERVIEW_CSS = `
  .mo-press{transition:transform .25s ${SPRING},background-color .12s}
  .mo-press:active{transform:scale(.97);transition-duration:.08s,.12s}
  .mo :focus-visible,.mo-rail :focus-visible,.mo-tabs :focus-visible,.mo-sheet :focus-visible,.mo-scope :focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
  .mo{font-family:${SANS};font-size:14px;font-weight:500;line-height:1.5;color:${C.ink};display:grid;gap:16px;min-width:0}
  .mo h2,.mo h3,.mo p,.mo dl,.mo dd{margin:0}
  .mo button,.mo-rail button,.mo-tabs button,.mo-sheet button,.mo-scope button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-align:left}
  .mo a{color:inherit;text-decoration:none}
  .mo svg,.mo-rail svg,.mo-tabs svg,.mo-sheet svg{display:block;flex:none}

  /* sliding switch */
  .mo-seg{position:relative;display:inline-flex;flex-wrap:wrap;background:${C.sand};border:1px solid ${C.line};border-radius:6px;padding:3px;max-width:100%}
  .mo .mo-seg button,.mo-scope .mo-seg button{position:relative;min-height:40px;padding:0 14px;font-family:${SANS};font-weight:700;font-size:13px;color:${C.mute};white-space:nowrap;transition:color .2s}
  .mo .mo-seg button[aria-pressed=true],.mo-scope .mo-seg button[aria-pressed=true]{color:${C.ink}}
  .mo-seg .thumb{position:absolute;inset:0;background:${C.card};border-radius:4px;outline:1px solid ${C.lineStrong}}
  .mo-seg .t{position:relative}.mo-seg .t i{font-style:normal;font-weight:600;color:${C.mute};margin-left:4px}

  .mo-scope{display:flex;align-items:center;justify-content:space-between;gap:8px 16px;flex-wrap:wrap;margin-bottom:16px;font-family:${SANS}}
  .mo .mo-link,.mo-scope .mo-link{min-height:44px;font-weight:700;font-size:14px;color:${C.orangeText}!important;display:inline-flex;align-items:center;gap:6px;font-family:${SANS}}
  .mo-link:hover{text-decoration:underline!important;text-underline-offset:3px}
  .mo-link .turn{transition:transform .4s ${SPRING}}.mo-link[aria-expanded=true] .turn{transform:rotate(180deg)}
  .mo .mo-btn{min-height:44px;padding:0 16px;border:1px solid ${C.lineStrong}!important;border-radius:6px;background:${C.card}!important;font-weight:700!important;display:inline-flex;align-items:center;white-space:nowrap}
  .mo-btn:hover{background:${C.soft}!important}

  /* side menu */
  .mo-grid{display:grid;grid-template-columns:196px minmax(0,1fr);gap:16px;align-items:start;transition:grid-template-columns .55s ${SPRING};scroll-margin-top:76px}
  .mo-grid.slim{grid-template-columns:62px minmax(0,1fr)}
  .mo-navcol{align-self:stretch;min-width:0}
  .mo-rail{position:sticky;top:76px;background:#FFFFFF;border:1px solid ${C.line};border-radius:8px;padding:8px;overflow:hidden;font-family:${SANS};font-size:13.5px;box-shadow:0 1px 2px rgba(29,29,31,.03)}
  .mo-rail h2{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText};padding:12px 10px 4px;margin:0;white-space:nowrap;transition:opacity .2s}
  .mo-rail h2:first-child{padding-top:4px}
  .mo-rail h2.blu{color:${C.blueText}}
  .mo-rail button,.mo-rail a{display:flex;align-items:center;gap:10px;width:100%;height:40px;padding:0 10px;border-radius:6px;font-weight:600;color:${C.body};white-space:nowrap;text-decoration:none}
  .mo-rail button:hover,.mo-rail a:hover{background:${C.soft}}
  .mo-rail [aria-current]{background:${C.orangeTint}!important;color:${C.orangeText};font-weight:800}
  .mo-rail em,.mo-sheet em{margin-left:auto;font-style:normal;font-size:11.5px;color:${C.mute};font-weight:700;font-variant-numeric:tabular-nums}
  .mo-rail span,.mo-rail em{transition:opacity .2s}.slim .mo-rail h2,.slim .mo-rail span,.slim .mo-rail em{opacity:0}

  .mo-card{background:#FFFFFF;border:1px solid ${C.line};border-radius:8px;min-width:0;box-shadow:0 1px 2px rgba(29,29,31,.03)}
  .mo-h{font-size:18px;font-weight:800;letter-spacing:-.01em;line-height:1.25}
  .mo-sub{font-size:13px;color:${C.mute};font-weight:500}
  .mo-num{font-variant-numeric:tabular-nums}

  /* what changed */
  .mo-top{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:0 16px}.mo-top>.mo-lead,.mo-top>.mo-also{grid-row:1}.mo-top>.mo-fold{grid-row:2;grid-column:1/-1}
  .mo-top.solo{grid-template-columns:minmax(0,1fr)}
  .mo-lead{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(340px,.9fr)}
  .mo-story{padding:24px;display:flex;flex-direction:column;justify-content:space-between;gap:16px;min-width:0}
  .mo-by{display:flex;align-items:center;gap:12px;margin-bottom:16px}.mo-by b{display:block;font-weight:800;line-height:1.3}
  .mo-story h2{font-size:clamp(26px,2.1vw,36px);font-weight:800;letter-spacing:-.02em;line-height:1.12;text-wrap:balance;max-width:26ch;min-height:2.24em}
  .mo-say{font-size:15px;color:${C.body};margin-top:8px!important;max-width:58ch;min-height:3em}
  .mo-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0 12px}
  .mo-stats dt{font-size:12px;font-weight:600;color:${C.mute};white-space:nowrap}
  .mo-stats .v{font-size:28px;font-weight:800;letter-spacing:-.02em;line-height:1.3;font-variant-numeric:tabular-nums;white-space:nowrap}.mo-stats .v small{font-size:13px;font-weight:700;letter-spacing:0;margin-left:2px}
  .mo-stats .d{font-size:12px;color:${C.body};font-variant-numeric:tabular-nums}.mo-stats .flag .d b{color:${C.orangeText}}
  .mo-foot{display:flex;flex-wrap:wrap;gap:0 20px;align-items:center}
  .mo-plot{border-left:1px solid ${C.line};padding:20px 16px 16px;display:flex;flex-direction:column;gap:8px;min-width:0}
  .mo-plot .bar{display:flex;align-items:center;justify-content:space-between;gap:8px 12px;flex-wrap:wrap}
  .mo-plot .box{flex:1;min-height:300px;position:relative}.mo-plot .box svg{position:absolute;inset:0;width:100%;height:100%;touch-action:manipulation}
  .mo-plot g.p{cursor:pointer}
  .mo-math{margin-top:16px;padding:16px 24px 20px;overflow-x:auto}
  .mo-math table{border-collapse:collapse;font-size:13px;width:100%;font-variant-numeric:tabular-nums}
  .mo-math th{text-align:right;color:${C.mute};font-weight:600;padding:6px 12px 6px 0;white-space:nowrap}.mo-math td{text-align:right;padding:6px 12px 6px 0;border-top:1px solid ${C.line};white-space:nowrap}
  .mo-math th:first-child,.mo-math td:first-child{text-align:left}

  .mo-also{display:flex;flex-direction:column;justify-content:space-between;gap:16px;padding:20px 8px 8px}.mo-also .mo-h{padding:0 12px 8px}
  .mo-also .it{display:grid!important;grid-template-columns:minmax(0,1fr) auto;gap:0 12px;align-items:center;width:100%;min-height:56px;padding:8px 12px!important;border-radius:4px}
  .mo-also .it:hover{background:${C.soft}}.mo-also .it b{font-weight:700;line-height:1.35;display:block}.mo-also .it svg{color:${C.stone}}
  .mo-also .back{border-top:1px solid ${C.line};padding-top:16px}.mo-also .back .row{display:flex;align-items:baseline;justify-content:space-between;padding-right:12px}

  /* your players */
  .mo-hd{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:20px 24px 16px;flex-wrap:wrap}
  .mo .mo-clear{font-size:13px;color:${C.mute};min-height:44px;margin:-12px 0}
  .mo-r,.mo-cols{display:grid!important;grid-template-columns:minmax(180px,1fr) minmax(170px,.95fr) minmax(270px,1.25fr) minmax(300px,1.7fr) 24px;gap:24px;align-items:center;width:100%;padding:0 24px!important}
  .mo-cols{font-size:12px;font-weight:600;color:${C.mute};padding-bottom:8px!important}
  .mo .mo-r{min-height:84px;padding-top:12px!important;padding-bottom:12px!important;border-top:1px solid ${C.line}!important}.mo-r:hover{background:${C.cream}!important}
  .mo-nm{display:flex;gap:12px;align-items:center;min-width:0}.mo-nm b{display:block;font-weight:800;font-size:15px;line-height:1.3}
  .mo-r .chev{color:${C.stone};transition:transform .45s ${SPRING}}.mo-r[aria-expanded=true] .chev{transform:rotate(180deg)}
  .mo-res{display:grid;grid-template-columns:112px minmax(0,1fr);gap:16px;align-items:center}.mo-res b{font-size:17px;font-weight:800}
  .mo-ends{display:flex;justify-content:space-between;gap:12px;font-size:12px;color:${C.body};margin-top:4px}.mo-ends b{font-weight:800;color:${C.ink}}
  .mo-det{padding:4px 24px 24px 72px}
  .mo-bars{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:4px 32px}
  .mo-bars div{display:grid;grid-template-columns:132px 1fr 28px;gap:12px;align-items:center;font-size:13px;min-height:28px}.mo-bars i{height:6px;border-radius:3px;background:${C.soft};position:relative;display:block;overflow:hidden}.mo-bars i::after{content:"";position:absolute;inset:0;width:var(--w);background:var(--c)}.mo-bars b{text-align:right;font-weight:800;font-variant-numeric:tabular-nums}
  .mo-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
  .mo-none{padding:32px 24px;border-top:1px solid ${C.line};color:${C.body}}.mo-none b{display:block;color:${C.ink};font-size:16px;font-weight:800}
  .mo-src{font-size:12px;color:${C.mute};padding:12px 24px 16px;border-top:1px solid ${C.line}}

  .mo-tabs{display:none}
  @media(max-width:1500px){.mo-top{grid-template-columns:minmax(0,1fr) 300px}.mo-lead{grid-template-columns:minmax(0,1.1fr) minmax(300px,.9fr)}.mo-story{padding:20px}.mo-stats .v{font-size:22px}.mo-stats .v small{font-size:12px}.mo-r,.mo-cols{grid-template-columns:minmax(160px,1fr) minmax(150px,.9fr) minmax(230px,1.2fr) minmax(220px,1.3fr) 24px;gap:16px}}
  @media(max-width:1340px){.mo-top{grid-template-columns:minmax(0,1fr)}.mo-top:not(.solo)>.mo-also{grid-row:3;margin-top:16px}.mo-also{display:grid;grid-template-columns:1fr 1fr;gap:0 24px;padding:20px 12px 12px}.mo-also .back{border:0;padding:0}}
  .mo-top.solo .mo-also{display:grid;grid-template-columns:1fr 1fr;gap:0 24px;padding:20px 12px 12px}.mo-top.solo .mo-also .back{border:0;padding:0}
  @media(max-width:1100px){.mo-lead{grid-template-columns:minmax(0,1fr)}.mo-plot{border-left:0;border-top:1px solid ${C.line}}.mo-story h2,.mo-say{min-height:0}.mo-cols{display:none!important}.mo-r{grid-template-columns:minmax(0,1fr) 24px;gap:12px}.mo-r>*{grid-column:1}.mo-r .chev{grid-column:2;grid-row:1}.mo-det{padding-left:24px}}
  @media(max-width:899px){
    .mo-page{padding-bottom:120px!important}
    .mo-grid,.mo-grid.slim{grid-template-columns:minmax(0,1fr)}.mo-rail{display:none}.mo-navcol{display:contents}
    .mo-scope .mo-seg{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.mo-scope .mo-seg::-webkit-scrollbar{display:none}
    .mo .mo-seg button,.mo-scope .mo-seg button{min-height:44px;padding:0 12px}
    .mo-also,.mo-top.solo .mo-also{grid-template-columns:minmax(0,1fr)}.mo-also .back,.mo-top.solo .mo-also .back{margin-top:16px}
    .mo-story{padding:20px 16px 12px}.mo-stats{grid-template-columns:1fr 1fr;gap:12px}.mo-math{padding:12px 16px}
    .mo-hd,.mo-src{padding-left:16px;padding-right:16px}.mo-r{padding-left:16px!important;padding-right:16px!important}.mo-det{padding:0 16px 20px}
    .mo-tabs{display:grid;grid-template-columns:repeat(5,1fr);position:fixed;left:0;right:0;bottom:0;background:${C.card};border-top:1px solid ${C.lineStrong};padding:4px 4px calc(4px + env(safe-area-inset-bottom));z-index:40;font-family:${SANS}}
    .mo-tabs button{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:11px;font-weight:700;color:${C.mute};min-height:52px;justify-content:center}.mo-tabs button[aria-current]{color:${C.orangeText}}
  }
  .mo-scrim{position:fixed;inset:0;background:rgba(29,29,31,.28);backdrop-filter:blur(2px);z-index:60}
  .mo-sheet{position:fixed;left:0;right:0;bottom:-48px;background:${C.card};border:1px solid ${C.lineStrong};border-radius:6px 6px 0 0;z-index:61;padding:0 8px calc(60px + env(safe-area-inset-bottom));touch-action:none;font-family:${SANS}}
  .mo-sheet .grab{height:28px;display:grid;place-items:center}.mo-sheet .grab::after{content:"";width:36px;height:5px;border-radius:3px;background:${C.lineStrong}}
  .mo-sheet button,.mo-sheet a{display:flex;align-items:center;gap:14px;width:100%;min-height:48px;padding:0 16px;font-weight:700;font-size:16px;border-radius:6px;color:${C.ink};text-decoration:none}.mo-sheet em{font-size:14px}
  @media(prefers-reduced-motion:reduce){.mo-press,.mo-grid,.mo-link .turn,.mo-r .chev{transition-duration:.01ms!important}}
`
