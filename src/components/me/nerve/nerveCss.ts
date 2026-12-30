// src/components/me/nerve/nerveCss.ts
//
// Full-width Apple-white Lab styles for the My x9Lab Dashboard:
// - Pure #FFFFFF canvas, 2px top club/orange accent rule, subtle dual orange/blue header wash
// - Paired orange/blue interactive KPI strip (tap for definition)
// - 176px-208px left grouped navigation rail (mobile bottom tab bar + pull-up sheet)
// - Rich club-colored tracked player cards with club logos and ESPN headshots
// - Zero rounded pills, zero decorative status dots, zero thick left-border stripes, 44px touch targets
import { C, SANS } from '@/components/team/ui'

export const NERVE_CSS = `
  .mn-wrap{width:100%;box-sizing:border-box;margin:0 auto;padding:20px 16px 88px;font-family:${SANS};font-variant-numeric:tabular-nums;color:${C.ink};background:#FFFFFF}
  .mn-wrap *{box-sizing:border-box}
  @media(min-width:640px){.mn-wrap{padding:24px 24px 90px}}
  @media(min-width:1024px){.mn-wrap{padding:24px 32px 96px}}

  /* Top Command Header Stage (matches rebuilt Lab & Team full-width Apple-white chrome) */
  .mn-ph{position:relative;margin-bottom:20px}
  .mn-stage{position:relative;overflow:visible;border:1px solid ${C.line};border-top:2px solid var(--club,${C.orange});border-radius:8px;background:#FFFFFF;box-shadow:0 1px 2px rgba(29,29,31,.03)}
  .mn-stage-bg{position:absolute;inset:0;overflow:hidden;border-radius:6px;pointer-events:none}
  .mn-park{position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:cover;object-position:center 48%;pointer-events:none;opacity:.14}
  .mn-wash{position:absolute;inset:0;pointer-events:none;background:linear-gradient(98deg,color-mix(in srgb,#E8622C 5.5%,#FFFFFF) 0%,rgba(255,255,255,.94) 48%,color-mix(in srgb,#2B6CB0 5.5%,#FFFFFF) 100%)}
  .mn-top{position:relative;z-index:2;display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,460px);gap:16px 32px;align-items:center;padding:20px 24px}
  .mn-who{display:flex;align-items:center;gap:16px;min-width:0}
  .mn-mark{width:50px;height:50px;border-radius:8px;background:var(--club,${C.orange});color:#fff;font-size:19px;font-weight:800;display:grid;place-items:center;flex-shrink:0;letter-spacing:-0.02em}
  .mn-top h1{margin:0;font-size:30px;font-weight:800;letter-spacing:-.025em;line-height:1.06;color:${C.ink}}
  .mn-sub{font-size:13px;color:${C.body};margin-top:5px;line-height:1.45;display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}
  .mn-sub a{color:${C.ink};font-weight:700;text-decoration:none}
  .mn-sub a:hover{color:${C.orangeText}}
  .mn-sub img{width:18px;height:18px;object-fit:contain;vertical-align:-3px;margin-right:4px}

  /* Quick Track Search in Header */
  .mn-qtrack{position:relative;width:100%}
  .mn-qtrack-box{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:8px;background:#FFFFFF;transition:border-color .15s,box-shadow .15s}
  .mn-qtrack-box:focus-within{border-color:${C.orange};box-shadow:0 0 0 3px color-mix(in srgb,#E8622C 12%,transparent)}
  .mn-qtrack-in{flex:1;min-width:0;border:0;outline:0;background:transparent;font:inherit;font-size:13.5px;font-weight:600;color:${C.ink};height:42px}
  .mn-qtrack-in::placeholder{color:${C.mute};font-weight:500}
  .mn-qtrack-dd{position:absolute;top:calc(100% + 6px);left:0;right:0;z-index:45;background:#FFFFFF;border:1px solid ${C.lineStrong};border-radius:8px;box-shadow:0 12px 28px rgba(29,29,31,.12);overflow:hidden}
  .mn-qtrack-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;border-top:1px solid ${C.line};min-height:48px}
  .mn-qtrack-row:first-child{border-top:0}
  .mn-qtrack-row:hover{background:${C.soft}}

  /* Two-group interactive KPI strip: warm orange left, cool blue right */
  .mn-strip{position:relative;z-index:1;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);background:#FFFFFF;border-top:1px solid ${C.lineStrong};border-radius:0 0 8px 8px;overflow:hidden}
  .mn-strip .g0{background:linear-gradient(180deg,color-mix(in srgb,#E8622C 3%,#FFFFFF) 0%,#FFFFFF 100%)}
  .mn-strip .g1{border-left:1px solid ${C.lineStrong};background:linear-gradient(180deg,color-mix(in srgb,#2B6CB0 3.5%,#FFFFFF) 0%,#FFFFFF 100%)}
  .mn-strip .gh{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText};padding:11px 16px 0}
  .mn-strip .g1 .gh{color:${C.blueText}}
  .mn-strip .cells{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}
  .mn-strip button{font:inherit;background:none;border:0;padding:8px 6px 12px;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;color:${C.ink};min-width:0;min-height:48px;transition:background-color .12s}
  .mn-strip .g0 button:hover,.mn-strip .g0 button[aria-expanded=true]{background:color-mix(in srgb,#E8622C 8%,#FFFFFF)}
  .mn-strip .g1 button:hover,.mn-strip .g1 button[aria-expanded=true]{background:color-mix(in srgb,#2B6CB0 8%,#FFFFFF)}
  .mn-strip button:focus-visible{outline:2px solid ${C.orange};outline-offset:-2px}
  .mn-strip .l{font-size:12px;font-weight:700;color:${C.body};white-space:nowrap}
  .mn-strip .v{font-size:25px;font-weight:800;line-height:1;letter-spacing:-.02em;white-space:nowrap}
  .mn-strip .m{font-size:10.5px;color:${C.mute};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
  .mn-strip .def{grid-column:1/-1;margin:0;padding:8px 16px;font-size:12px;color:${C.body};background:#FFFFFF;border-top:1px solid ${C.line};line-height:1.45}

  /* Action row beneath stage */
  .mn-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;padding:10px 0 0}
  .mn-acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-left:auto}
  .mn-btn{min-height:44px;padding:0 14px;border-radius:8px;border:1px solid ${C.lineStrong};background:#FFFFFF;font:inherit;font-weight:700;font-size:13px;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;color:${C.ink};text-decoration:none;cursor:pointer;transition:background-color .12s,border-color .12s,transform .1s}
  .mn-btn:hover{background:${C.soft};border-color:${C.stone}}
  .mn-btn:active{transform:scale(.985)}
  .mn-btn.pri{background:${C.orange};border-color:${C.orange};color:#fff}
  .mn-btn.pri:hover{opacity:.94}
  .mn-btn.blu{background:color-mix(in srgb,#2B6CB0 9%,#FFFFFF);border-color:color-mix(in srgb,#2B6CB0 28%,#FFFFFF);color:${C.blueText}}
  .mn-btn.blu:hover{background:color-mix(in srgb,#2B6CB0 14%,#FFFFFF)}
  .mn-btn:focus-visible,.mn-rail a:focus-visible,.mn-seg button:focus-visible{outline:2px solid ${C.orange};outline-offset:1px}

  /* Two-column workspace */
  .mn-grid{display:grid;grid-template-columns:196px minmax(0,1fr);gap:16px;align-items:start}
  .mn-rail{position:sticky;top:76px;background:#FFFFFF;border:1px solid ${C.line};border-radius:8px;padding:8px;min-width:0;box-shadow:0 1px 2px rgba(29,29,31,.03)}
  .mn-rail h2{margin:12px 8px 4px;font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText}}
  .mn-rail > div:first-child h2{margin-top:4px}
  .mn-rail a,.mn-rail button{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:38px;padding:0 8px;border:0;border-radius:6px;background:none;font:inherit;font-size:13px;font-weight:600;color:${C.ink};text-decoration:none;white-space:nowrap;cursor:pointer;text-align:left}
  .mn-rail a:hover,.mn-rail button:hover{background:${C.sand}}
  .mn-rail a[aria-current=page],.mn-rail button[aria-current=true]{background:${C.orangeTint};color:${C.orangeText};font-weight:800}
  .mn-rail .pro{font-size:9.5px;font-weight:800;letter-spacing:.08em;color:${C.mute};text-transform:uppercase}

  /* Main content cards */
  .mn-main{min-width:0;display:grid;gap:16px}
  .mn-card{background:#FFFFFF;border:1px solid ${C.line};border-radius:8px;padding:18px;min-width:0;scroll-margin-top:84px;box-shadow:0 1px 2px rgba(29,29,31,.03)}
  .mn-card-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px 14px;flex-wrap:wrap;margin-bottom:14px}
  .mn-card h2,.mn-card h3{margin:0;font-size:19px;font-weight:800;letter-spacing:-.015em;color:${C.ink};line-height:1.2}
  .mn-kick{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText};margin:0 0 4px}
  .mn-kick.blu{color:${C.blueText}}
  .mn-subtext{font-size:13px;color:${C.mute};line-height:1.45;margin:0}
  .mn-src{font-size:11.5px;color:${C.faint};margin:12px 0 0;line-height:1.5}
  .mn-link{color:${C.orangeText};font-weight:700;font-size:13px;min-height:44px;display:inline-flex;align-items:center;text-decoration:none}
  .mn-link:hover{text-decoration:underline;text-underline-offset:3px}

  /* Segmented controls */
  .mn-seg{display:inline-flex;flex-wrap:wrap;gap:3px;padding:3px;background:${C.sand};border:1px solid ${C.line};border-radius:8px}
  .mn-seg button{min-height:40px;padding:0 12px;border:0;border-radius:6px;background:transparent;font:inherit;font-size:12.5px;font-weight:700;color:${C.body};cursor:pointer;white-space:nowrap;transition:background-color .12s,color .12s}
  .mn-seg button[aria-pressed=true]{background:#FFFFFF;color:${C.ink};outline:1px solid ${C.lineStrong}}

  /* Rich club-colored tracked player cards */
  .mn-roster-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:14px}
  .mn-pcard{position:relative;overflow:hidden;border-radius:8px;border:1px solid color-mix(in srgb,var(--club,${C.lineStrong}) 34%,#E8E8ED);border-top:3px solid var(--club,${C.orange});background:linear-gradient(150deg,color-mix(in srgb,var(--club,${C.orange}) 14%,#FFFFFF) 0%,color-mix(in srgb,var(--club,${C.orange}) 5%,#FFFFFF) 58%,#FFFFFF 100%);padding:14px 16px;display:flex;flex-direction:column;gap:10px;min-width:0;box-shadow:0 1px 2px rgba(29,29,31,.03);transition:border-color .15s,box-shadow .15s}
  .mn-pcard:hover{box-shadow:0 4px 14px rgba(29,29,31,.06)}
  .mn-pcard-wm{position:absolute;right:-8px;bottom:-10px;width:92px;height:92px;object-fit:contain;opacity:.09;pointer-events:none;user-select:none}
  .mn-pcard-top{position:relative;z-index:1;display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
  .mn-pcard-who{display:flex;align-items:center;gap:10px;min-width:0}
  .mn-pcard-stats{position:relative;z-index:1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;padding:8px 0;border-top:1px solid color-mix(in srgb,var(--club,${C.line}) 20%,#E8E8ED);border-bottom:1px solid color-mix(in srgb,var(--club,${C.line}) 20%,#E8E8ED)}
  .mn-pcard-acts{position:relative;z-index:1;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:auto}

  /* Appearance Diff & Fantasy Import Grids */
  .mn-diff-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:14px}
  .mn-fant-import{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
  .mn-rule-form{display:grid;grid-template-columns:repeat(5,minmax(0,1fr)) auto;gap:10px;align-items:end}

  /* Multi-column splits */
  .mn-two{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:16px;align-items:start}
  .mn-two-eq{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
  .mn-clubs{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}

  /* Hairline tables with sticky first column */
  .mn-tw{overflow-x:auto;-webkit-overflow-scrolling:touch;min-width:0}
  .mn-tbl{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
  .mn-tbl th{font-size:11px;font-weight:700;color:${C.mute};text-align:right;padding:8px;border-bottom:1px solid ${C.lineStrong};white-space:nowrap}
  .mn-tbl td{padding:9px 8px;text-align:right;border-top:1px solid ${C.line};white-space:nowrap;vertical-align:middle}
  .mn-tbl th:first-child,.mn-tbl td:first-child{text-align:left;position:sticky;left:0;background:#FFFFFF;z-index:1;padding-left:4px;padding-right:12px}
  .mn-tbl tbody tr:nth-child(even) td{background:${C.soft}}
  .mn-tbl tbody tr:nth-child(even) td:first-child{background:${C.soft}}
  .mn-tbl tbody tr:hover td{background:${C.sand}}
  .mn-tbl tbody tr:hover td:first-child{background:${C.sand}}

  /* Geo map & division grid */
  .mn-geo-split{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(260px,1fr);gap:16px;align-items:stretch}
  .mn-div-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}

  /* Pitch shape split */
  .mn-shape-split{display:grid;grid-template-columns:minmax(260px,360px) minmax(0,1fr);gap:16px;align-items:start}

  /* Notebook split */
  .mn-note-split{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:16px;align-items:start}

  /* Responsive breakpoints */
  @media(max-width:1200px){
    .mn-top{grid-template-columns:minmax(0,1fr);gap:12px}
    .mn-strip{grid-template-columns:minmax(0,1fr)}
    .mn-strip .g1{border-left:0;border-top:1px solid ${C.line}}
    .mn-two,.mn-two-eq,.mn-geo-split,.mn-shape-split,.mn-note-split,.mn-fant-import{grid-template-columns:minmax(0,1fr)}
    .mn-rule-form{grid-template-columns:repeat(2,minmax(0,1fr))}
    .mn-div-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  }
  @media(max-width:899px){
    .mn-grid{grid-template-columns:minmax(0,1fr)}
    .mn-rail{position:static;display:flex;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;gap:4px;padding:6px;scroll-snap-type:x proximity}
    .mn-rail::-webkit-scrollbar{display:none}
    .mn-rail > div{display:flex;gap:4px;flex-shrink:0}
    .mn-rail h2{display:none}
    .mn-rail a,.mn-rail button{min-height:44px;width:auto;padding:0 12px;scroll-snap-align:start;border:1px solid ${C.line}}
    .mn-top{padding:16px}
    .mn-top h1{font-size:25px}
    .mn-strip .v{font-size:20px}
    .mn-div-grid,.mn-diff-grid,.mn-roster-grid{grid-template-columns:minmax(0,1fr)}
  }
  @media(max-width:599px){
    .mn-strip .cells{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}
    .mn-rule-form{grid-template-columns:minmax(0,1fr)}
    .mn-card{padding:14px 12px}
  }
  @media(prefers-reduced-motion:reduce){.mn-btn,.mn-pcard{transition-duration:.01ms!important}}
`
