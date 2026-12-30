// src/components/pitch-shape/dossier/dossierCss.ts
//
// Scoped styles for the Pitch Shape Lab Pitcher Dossier.
// Lives natively inside .psd-main > .psd-body at full 100% width of Pitch Shape Lab:
//   - Zero max-width squeeze, zero duplicate left sidebar
//   - Club top border + ballpark wash + ProfileHeader underline tabs
//   - Full dark-mode variable support matching Pitch Shape Lab's ThemeToggle
//   - Uniform 1px hairlines, tabular numerals, zero pill-badge clutter, zero thick left card stripes
import { C, SANS } from '@/components/team/ui'

export const DOSSIER_CSS = `
.sd-wrap{
  --sd-card:${C.card};--sd-soft:${C.soft};--sd-sand:${C.sand};--sd-cream:${C.cream};
  --sd-line:${C.line};--sd-lineS:${C.lineStrong};--sd-ink:${C.ink};--sd-body:${C.body};
  --sd-mute:${C.mute};--sd-faint:${C.faint};--sd-wash1:rgba(250,248,243,.95);--sd-wash2:rgba(250,248,243,.86);
  width:100%;font-family:${SANS};font-variant-numeric:tabular-nums;color:var(--sd-ink)
}
html[data-psd-theme="dark"] .sd-wrap{
  --sd-card:#18243B;--sd-soft:#1D2C47;--sd-sand:#233554;--sd-cream:#121C2E;
  --sd-line:#2B3E5E;--sd-lineS:#3A5076;--sd-ink:#F2F5FA;--sd-body:#D0D9E8;
  --sd-mute:#9FB0CC;--sd-faint:#7F93B3;--sd-wash1:rgba(24,36,59,.95);--sd-wash2:rgba(24,36,59,.88)
}
.sd-wrap *{box-sizing:border-box}
.sd-toprow{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px}
.sd-crumbs{display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;color:var(--sd-mute)}
.sd-crumbs a{color:${C.orangeText};text-decoration:none;font-weight:700;min-height:36px;display:inline-flex;align-items:center}
.sd-crumbs a:hover{text-decoration:underline}

/* ProfileHeader stage */
.sd-stage{position:relative;overflow:hidden;border:1px solid var(--sd-line);border-top:5px solid var(--club,${C.orange});border-radius:6px;background:var(--sd-card)}
.sd-park{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 48%;pointer-events:none;opacity:.65}
.sd-wash{position:absolute;inset:0;pointer-events:none;background:linear-gradient(95deg,var(--sd-wash1) 0%,var(--sd-wash2) 55%,var(--sd-wash2) 100%)}
.sd-hero{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px 24px;align-items:center;padding:18px 20px}
.sd-who{display:flex;align-items:center;gap:16px;min-width:0}
.sd-who h1{margin:0;font-size:30px;font-weight:800;letter-spacing:-.02em;line-height:1.05;color:var(--sd-ink)}
.sd-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-top:5px;font-size:13px;color:var(--sd-body);font-weight:600}
.sd-meta .sep{color:var(--sd-lineS)}
.sd-lv{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.orangeText}}
.sd-line{display:flex;gap:14px;flex-wrap:wrap;margin-top:6px;font-size:12px;color:var(--sd-mute)}
.sd-line b{color:var(--sd-ink);font-weight:800}

/* Header actions */
.sd-acts{display:flex;flex-wrap:wrap;align-items:center;gap:8px;justify-content:flex-end}
.sd-btn{min-height:42px;padding:0 14px;border-radius:6px;border:1px solid var(--sd-lineS);background:var(--sd-card);font:inherit;font-size:13px;font-weight:700;color:var(--sd-ink);cursor:pointer;display:inline-flex;align-items:center;gap:6px;text-decoration:none;white-space:nowrap}
.sd-btn:hover{background:var(--sd-sand)}
.sd-btn[aria-pressed=true]{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText}}
.sd-btn:focus-visible,.sd-pitchtabs a:focus-visible,.sd-sectabs button:focus-visible{outline:2px solid ${C.orange};outline-offset:-2px}
.sd-cnt{font-size:11px;font-weight:800;color:${C.orangeText}}

/* Export / Research utility row right inside header */
.sd-toolsrow{position:relative;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:8px 20px;background:var(--sd-soft);border-top:1px solid var(--sd-line)}
.sd-toolsrow .psd-acts{margin:0}

/* Pitch-type underline bar + Section underline bar */
.sd-pitchbar{position:relative;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:0 20px;background:var(--sd-card);border-top:1px solid var(--sd-line);overflow-x:auto;scrollbar-width:none}
.sd-pitchbar::-webkit-scrollbar{display:none}
.sd-pitchtabs{display:flex;gap:20px;align-items:center;min-width:0}
.sd-pitchtabs a,.sd-pitchtabs span.locked{min-height:44px;display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:600;color:var(--sd-mute);text-decoration:none;white-space:nowrap;border-bottom:3px solid transparent}
.sd-pitchtabs a:hover{color:var(--sd-ink)}
.sd-pitchtabs a[aria-current=page]{color:var(--sd-ink);font-weight:800;border-bottom-color:var(--pc,${C.orange})}
.sd-pitchtabs span.locked{opacity:.45;cursor:default}
.sd-swatch{width:10px;height:10px;border-radius:2px;flex:none;display:inline-block}
.sd-pitchtabs small{font-size:11px;font-weight:600;color:var(--sd-faint)}

/* Section underline navigation bar (flush inside .sd-stage, pixel-aligned with pitch tabs & photo) */
.sd-secbar{position:relative;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:0 20px;background:var(--sd-card);border-top:1px solid var(--sd-line);overflow-x:auto;scrollbar-width:none}
.sd-secbar::-webkit-scrollbar{display:none}
.sd-sectabs{display:flex;gap:22px;align-items:stretch;min-width:0}
.sd-sectabs button{min-height:46px;padding:0 2px;margin-bottom:-1px;border:0;border-bottom:3px solid transparent;background:transparent;font:inherit;font-size:13.5px;font-weight:600;color:var(--sd-mute);cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.sd-sectabs button:hover{color:var(--sd-ink)}
.sd-sectabs button[aria-current=page]{color:var(--sd-ink);font-weight:800;border-bottom-color:${C.orange}}
.sd-sectabs .n{font-size:11px;font-weight:800;color:${C.orangeText}}

/* Baseline segmented control (Level vs MLB for MiLB) */
.sd-seg{display:inline-flex;gap:2px;padding:3px;background:var(--sd-sand);border-radius:6px;flex:none}
.sd-seg button{min-height:34px;padding:0 12px;border:0;border-radius:4px;background:transparent;font:inherit;font-size:12px;font-weight:700;color:var(--sd-body);cursor:pointer;white-space:nowrap}
.sd-seg button[aria-pressed=true]{background:var(--sd-card);color:var(--sd-ink);outline:1px solid var(--sd-lineS)}

/* 2-group KPI Strip */
.sd-strip{position:relative;display:grid;grid-template-columns:minmax(0,6fr) minmax(0,4fr);background:var(--sd-card);border-top:1px solid var(--sd-lineS)}
.sd-strip .g1{border-left:1px solid var(--sd-lineS)}
.sd-strip .gh{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.orangeText};padding:10px 16px 0}
.sd-strip .cells{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}
.sd-strip .cell{padding:8px 6px 12px;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0;text-align:center}
.sd-strip .cell.thin{opacity:.55}
.sd-strip .l{font-size:11px;font-weight:700;color:var(--sd-mute);white-space:nowrap}
.sd-strip .v{font-size:23px;font-weight:800;line-height:1.05;letter-spacing:-.02em;color:var(--sd-ink);white-space:nowrap}
.sd-strip .u{font-size:11px;font-weight:600;color:var(--sd-mute);margin-left:2px}
.sd-strip .p{font-size:11px;font-weight:800;padding:1px 6px;border-radius:4px;line-height:16px}
.sd-strip .m{font-size:10px;color:var(--sd-faint);white-space:nowrap}

/* Main full-width workspace */
.sd-main{margin-top:16px;min-width:0;display:flex;flex-direction:column;gap:16px}

/* Cards & Grids */
.sd-card{background:var(--sd-card);border:1px solid var(--sd-line);border-radius:6px;padding:16px;min-width:0;display:flex;flex-direction:column;gap:12px}
.sd-card.flush{padding:0;gap:0}
.sd-ch{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap}
.sd-ch.pad{padding:13px 16px 11px;border-bottom:1px solid var(--sd-line)}
.sd-ch h3{margin:0;font-size:15px;font-weight:800;color:var(--sd-ink);letter-spacing:-.01em}
.sd-ch .sub{font-size:11.5px;font-weight:600;color:var(--sd-mute)}
.sd-hero-grid{display:grid;grid-template-columns:minmax(480px,1.15fr) minmax(0,1fr);gap:16px;align-items:start}
.sd-nearby-grid{display:grid;grid-template-columns:minmax(380px,0.92fr) minmax(0,1.25fr);gap:16px;align-items:start}
.sd-grid2{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);gap:16px;align-items:start}
.sd-grid2.eq{grid-template-columns:repeat(2,minmax(0,1fr))}
.sd-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-items:start}
.sd-stack{display:flex;flex-direction:column;gap:16px;min-width:0}

/* Release geometry inner grid */
.sd-relgrid{display:grid;grid-template-columns:236px minmax(0,1fr);gap:14px;align-items:center}
.sd-relbox{background:var(--sd-cream);border:1px solid var(--sd-line);border-radius:6px;padding:6px 8px 4px;display:flex;justify-content:center}
.sd-specgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.sd-spec{padding:8px 10px;border:1px solid var(--sd-line);border-radius:4px;background:var(--sd-soft)}
.sd-spec .k{font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:var(--sd-mute)}
.sd-spec .v{font-size:17px;font-weight:800;color:var(--sd-ink);margin-top:2px;line-height:1.1}
.sd-spec .s{font-size:10.5px;font-weight:600;color:var(--sd-faint);margin-top:2px}

/* Hairline Tables */
.sd-scroll{overflow-x:auto;min-width:0}
.sd-tbl{border-collapse:collapse;width:100%;font-size:12.5px}
.sd-tbl th{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--sd-mute);text-align:right;padding:8px 8px;border-bottom:1px solid var(--sd-lineS);white-space:nowrap}
.sd-tbl td{padding:7.5px 8px;text-align:right;border-top:1px solid var(--sd-line);white-space:nowrap;color:var(--sd-ink)}
.sd-tbl th:first-child,.sd-tbl td:first-child{text-align:left;position:sticky;left:0;background:var(--sd-card);z-index:1;padding-left:12px}
.sd-tbl th:last-child,.sd-tbl td:last-child{padding-right:12px}
.sd-tbl tbody tr:nth-child(even)>td{background:var(--sd-soft)}
.sd-tbl tbody tr:hover>td{background:var(--sd-sand)}
.sd-tbl tr.thin td{opacity:.52}
.sd-tbl tr.active td{background:${C.orangeTint}!important}
.sd-tbl .grp td{background:var(--sd-sand)!important;text-align:left;font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${C.orangeText};padding:6px 12px}
.sd-tbl a{color:var(--sd-ink);text-decoration:none;font-weight:700}
.sd-tbl a:hover{color:${C.orangeText};text-decoration:underline}
.sd-tbl .best{font-weight:800;box-shadow:inset 0 -2px 0 ${C.orange}}

/* Semantic numeric tones */
.sd-pos{color:${C.goodText};font-weight:800}
.sd-neg{color:${C.badText};font-weight:800}
.sd-neu{color:var(--sd-mute);font-weight:600}
.sd-num-sm{display:block;font-size:10.5px;font-weight:500;color:var(--sd-faint)}

/* Inline bar / Dumbbell */
.sd-barwrap{display:flex;align-items:center;gap:8px;min-width:110px}
.sd-bartrk{position:relative;flex:1;height:6px;background:var(--sd-sand);border-radius:3px}
.sd-bartrk .mid{position:absolute;left:50%;top:-3px;bottom:-3px;width:1px;background:${C.stone}}
.sd-bartrk .fill{position:absolute;top:0;bottom:0;border-radius:3px}

/* Upgraded 5x5 Compass Matrix */
.sd-compass{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}
.sd-tile{min-height:66px;border:1px solid var(--sd-line);border-radius:4px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:5px 4px;text-align:center;cursor:pointer;background:var(--sd-soft);color:var(--sd-ink);font:inherit;transition:outline .15s}
.sd-tile.mid{outline:2px solid var(--sd-ink);outline-offset:-1px}
.sd-tile.sel{outline:2px solid ${C.orange};outline-offset:-1px}
.sd-tile b{font-size:13.5px;font-weight:800;line-height:1.1}
.sd-tile .td{font-size:10.5px;font-weight:700;line-height:1.15;margin-top:2px}
.sd-tile small{font-size:9.5px;opacity:.82;line-height:1.1;margin-top:1px}
.sd-tile.thin{opacity:.4}
.sd-axis{display:flex;justify-content:space-between;font-size:11px;font-weight:600;color:var(--sd-mute);margin-top:2px}

/* Person cell with ESPN headshot */
.sd-person{display:inline-flex;align-items:center;gap:8px;min-width:0}
.sd-person b{font-size:13px;font-weight:700;color:var(--sd-ink)}
.sd-person small{display:block;font-size:11px;font-weight:500;color:var(--sd-mute)}

/* Compact action button in tables */
.sd-cmpbtn{min-height:36px;padding:0 10px;border:1px solid var(--sd-lineS);border-radius:4px;background:var(--sd-card);font:inherit;font-size:11.5px;font-weight:700;color:var(--sd-ink);cursor:pointer;white-space:nowrap}
.sd-cmpbtn:hover{background:var(--sd-sand)}
.sd-cmpbtn[aria-pressed=true]{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText}}

/* Outing Strip */
.sd-stripcells{display:flex;gap:3px;flex-wrap:wrap;align-items:stretch}
.sd-ocell{width:20px;height:32px;border-radius:3px;border:1px solid rgba(0,0,0,.06);cursor:pointer;padding:0}
.sd-ocell.on{outline:2px solid var(--sd-ink);outline-offset:1px}
.sd-readout{display:flex;flex-wrap:wrap;gap:10px 18px;padding:10px 12px;background:var(--sd-soft);border:1px solid var(--sd-line);border-radius:4px;font-size:12px}
.sd-readout b{color:var(--sd-ink);font-weight:800}

/* Translation Banner (MiLB pin) */
.sd-tr-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.sd-tr-box{padding:11px 12px;border:1px solid var(--sd-line);border-radius:4px;background:var(--sd-soft)}
.sd-tr-box .k{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--sd-mute)}
.sd-tr-box .v{font-size:21px;font-weight:800;color:var(--sd-ink);margin-top:2px;line-height:1.1}
.sd-tr-box .d{font-size:11.5px;font-weight:700;margin-top:3px}

/* Metric Tabs inside cards */
.sd-mtabs{display:flex;gap:4px;flex-wrap:wrap}
.sd-mtabs button{min-height:36px;padding:0 10px;border:1px solid var(--sd-lineS);border-radius:4px;background:var(--sd-card);font:inherit;font-size:12px;font-weight:700;color:var(--sd-body);cursor:pointer}
.sd-mtabs button[aria-pressed=true]{background:var(--sd-ink);border-color:var(--sd-ink);color:var(--sd-card)}

/* Compare Search */
.sd-search{position:relative;max-width:440px;width:100%}
.sd-search input{width:100%;min-height:44px;padding:0 12px;border:1px solid var(--sd-lineS);border-radius:6px;background:var(--sd-card);font:inherit;font-size:13.5px;color:var(--sd-ink)}
.sd-search-list{position:absolute;top:48px;left:0;right:0;z-index:20;background:var(--sd-card);border:1px solid var(--sd-lineS);border-radius:6px;max-height:280px;overflow:auto}
.sd-search-list button{width:100%;min-height:44px;padding:8px 12px;border:0;border-bottom:1px solid var(--sd-line);background:var(--sd-card);font:inherit;font-size:13px;text-align:left;cursor:pointer;display:flex;justify-content:space-between;align-items:center;color:var(--sd-ink)}
.sd-search-list button:hover{background:var(--sd-sand)}

/* Sparkline mini strip */
.sd-sparks{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.sd-spark{padding:10px 12px;border:1px solid var(--sd-line);border-radius:4px;background:var(--sd-soft);display:flex;flex-direction:column;gap:4px}
.sd-spark .h{display:flex;justify-content:space-between;align-items:baseline;font-size:11px;font-weight:700;color:var(--sd-mute)}
.sd-spark .h b{font-size:13px;color:var(--sd-ink)}

/* 5-Second Visual Story Verdict Strip */
.sd-verdict-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.sd-vcard{padding:12px 14px;border:1px solid var(--sd-line);border-radius:6px;background:var(--sd-card);display:flex;flex-direction:column;gap:4px;text-align:left;font:inherit;color:var(--sd-ink)}
button.sd-vcard{cursor:pointer;transition:background .15s,border-color .15s}
button.sd-vcard:hover{background:var(--sd-soft);border-color:var(--sd-lineS)}
.sd-vcard .k{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--sd-mute)}
.sd-vcard .v{font-size:22px;font-weight:800;line-height:1.1;letter-spacing:-.02em;color:var(--sd-ink)}
.sd-vcard .u{font-size:12px;font-weight:600;color:var(--sd-mute)}
.sd-vcard .s{font-size:11px;font-weight:600;color:var(--sd-mute);line-height:1.3}
.sd-gauge{position:relative;height:6px;background:var(--sd-sand);border-radius:3px;overflow:hidden;margin:3px 0}
.sd-gauge .fill{height:100%;border-radius:3px}

/* Biomech Envelope Filter Bar */
.sd-envbar{display:flex;flex-wrap:wrap;gap:12px 18px;align-items:flex-end;padding-bottom:10px;border-bottom:1px solid var(--sd-line)}
.sd-envgrp{display:flex;flex-direction:column;gap:4px}
.sd-envgrp label{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--sd-mute)}

/* Situational Diverging Lollipop Chart */
.sd-lollilist{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 24px}
.sd-lolli{display:grid;grid-template-columns:138px minmax(0,1fr) 92px;gap:10px;align-items:center;min-height:36px;border-top:1px solid var(--sd-line);padding:4px 0}
.sd-lolli.thin{opacity:.5}
.sd-lolli .lbl b{display:block;font-size:12px;font-weight:700;color:var(--sd-ink);line-height:1.15}
.sd-lolli .lbl small{display:block;font-size:10px;color:var(--sd-faint)}
.sd-lolli .trk{position:relative;height:18px}
.sd-lolli .mid{position:absolute;left:50%;top:0;bottom:0;width:1px;background:${C.stone}}
.sd-lolli .bar{position:absolute;top:7px;height:4px;border-radius:2px;opacity:.7}
.sd-lolli .dot{position:absolute;top:4px;width:10px;height:10px;border-radius:50%;transform:translateX(-50%);border:1.5px solid var(--sd-card)}
.sd-lolli .val{text-align:right}
.sd-lolli .val b{display:block;font-size:12.5px;font-weight:800;color:var(--sd-ink);line-height:1.1}
.sd-lolli .val small{display:block;font-size:10.5px;font-weight:700}

/* Visual Dumbbell Grid (Summary) */
.sd-dbgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
.sd-db{display:flex;flex-direction:column;gap:6px;padding:12px;border:1px solid var(--sd-line);border-radius:6px;background:var(--sd-soft)}
.sd-db-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.sd-db-head b{font-size:13px;font-weight:800;color:var(--sd-ink)}
.sd-db-head span{font-size:11px;font-weight:800}
.sd-db-nums{display:flex;justify-content:space-between;font-size:11.5px;color:var(--sd-mute)}
.sd-db-nums b{color:var(--sd-ink)}

/* Reusable InfoTip (i) Popover */
.sd-info-wrap{position:relative;display:inline-flex;align-items:center;vertical-align:middle}
.sd-info-btn{width:24px;height:24px;min-width:24px;border-radius:50%;border:1px solid var(--sd-lineS);background:var(--sd-soft);color:var(--sd-mute);font:inherit;font-size:12px;font-weight:800;font-style:italic;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;margin-left:6px}
.sd-info-btn:hover,.sd-info-btn[aria-expanded=true]{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText}}
.sd-info-pop{position:absolute;top:calc(100% + 6px);right:0;z-index:60;width:min(330px,86vw);padding:12px 14px;border:1px solid var(--sd-lineS);border-radius:6px;background:var(--sd-card);color:var(--sd-ink);box-shadow:0 10px 28px rgba(15,23,42,.22);text-align:left;font-weight:500;text-transform:none;letter-spacing:0}
.sd-info-pop.left{right:auto;left:0}
.sd-vcard .kh{display:flex;align-items:center;justify-content:space-between;gap:6px}
.sd-vcard .pair{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding-top:5px;margin-top:4px;border-top:1px solid var(--sd-line);font-size:11.5px;color:var(--sd-body)}
.sd-vcard .pair b{color:var(--sd-ink);font-weight:800}
.sd-lolli .ring{position:absolute;top:3px;width:12px;height:12px;border-radius:50%;transform:translateX(-50%);background:var(--sd-card);border:2px solid var(--sd-ink)}
.sd-attackbox{padding:10px 12px;border:1px solid var(--sd-line);border-radius:6px;background:var(--sd-soft);display:flex;flex-direction:column;gap:6px}
.sd-attackbox .ah{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.orangeText}}
.sd-attackbox .am{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:11.5px;color:var(--sd-body)}
.sd-attackbox .am b{color:var(--sd-ink);font-weight:800}
.sd-attackbox .ap{font-size:12px;line-height:1.45;color:var(--sd-ink);font-weight:600}
.sd-info-head{display:flex;justify-content:space-between;align-items:center;gap:8px;padding-bottom:6px;margin-bottom:8px;border-bottom:1px solid var(--sd-line)}
.sd-info-head b{font-size:13px;font-weight:800;color:var(--sd-ink)}
.sd-info-head button{border:0;background:none;color:var(--sd-mute);font-size:18px;font-weight:700;cursor:pointer;padding:0 4px;line-height:1}
.sd-info-row{display:flex;flex-direction:column;gap:2px;margin-bottom:8px}
.sd-info-row:last-child{margin-bottom:0}
.sd-info-row .k{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--sd-mute)}
.sd-info-row p{margin:0;font-size:12px;line-height:1.45;color:var(--sd-body)}

/* Full 17-Zone Catcher's View Grid (5x5: 9 inner + 8 outer ring) */
.sd-z17{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));grid-template-rows:repeat(5,minmax(0,1fr));gap:3px;max-width:340px;width:100%;margin:0 auto}
.sd-z17-cell{min-height:52px;border:1px solid var(--sd-line);border-radius:4px;background:var(--sd-soft);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:3px;text-align:center;position:relative}
.sd-z17-cell.inner{border-color:var(--sd-lineS)}
.sd-z17-cell.target{outline:2px dashed ${C.orange};outline-offset:-2px}
.sd-z17-cell b{font-size:12.5px;font-weight:800;line-height:1.1}
.sd-z17-cell small{font-size:9px;opacity:.82;margin-top:1px}
.sd-z17-cell .zl{font-size:8.5px;font-weight:700;opacity:.75;text-transform:uppercase}

/* Statcast Reality Strip */
.sd-sc-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
.sd-sc-cell{padding:9px 10px;border:1px solid var(--sd-line);border-radius:4px;background:var(--sd-soft)}
.sd-sc-cell .k{font-size:9.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--sd-mute)}
.sd-sc-cell .v{font-size:17px;font-weight:800;color:var(--sd-ink);margin-top:2px;line-height:1.1}
.sd-sc-cell .s{font-size:10px;font-weight:600;color:var(--sd-faint);margin-top:2px}

/* 3D Pitch Flight & Rawlings Spin Studio */
.sd-studio-grid{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,0.95fr);gap:16px;align-items:start}

/* 30-Team Lineup Dial-In & Batter 9-Zone Map */
.sd-teamstrip{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}
.sd-teamstrip::-webkit-scrollbar{display:none}
.sd-tbtn{min-height:38px;padding:0 9px;border:1px solid var(--sd-line);border-radius:5px;background:var(--sd-card);font:inherit;font-size:11.5px;font-weight:700;color:var(--sd-ink);cursor:pointer;display:inline-flex;align-items:center;gap:5px;flex:none;white-space:nowrap}
.sd-tbtn:hover{background:var(--sd-sand)}
.sd-tbtn[aria-pressed=true]{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText};font-weight:800}
.sd-zone3x3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;max-width:260px;margin:0 auto;width:100%}
.sd-zcell{min-height:58px;border:1px solid var(--sd-line);border-radius:4px;background:var(--sd-soft);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px;text-align:center}
.sd-zcell.chase{min-height:48px}
.sd-zcell b{font-size:14px;font-weight:800;line-height:1.1}
.sd-zcell small{font-size:9.5px;opacity:.8;margin-top:2px}

/* Responsive Breakpoints (Android 360px ready) */
@media (max-width:1320px){
  .sd-hero-grid,.sd-nearby-grid,.sd-lollilist{grid-template-columns:minmax(0,1fr)}
  .sd-sparks,.sd-verdict-grid,.sd-dbgrid{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media (max-width:1120px){
  .sd-grid2,.sd-grid2.eq,.sd-grid3,.sd-studio-grid{grid-template-columns:minmax(0,1fr)}
  .sd-sc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
  .sd-strip{grid-template-columns:minmax(0,1fr)}
  .sd-strip .g1{border-left:0;border-top:1px solid var(--sd-line)}
  .sd-tr-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media (max-width:900px){
  .sd-hero{grid-template-columns:minmax(0,1fr);padding:14px}
  .sd-acts{justify-content:flex-start}
  .sd-who h1{font-size:24px}
  .sd-pitchbar,.sd-toolsrow,.sd-secbar{padding-left:12px;padding-right:12px}
  .sd-relgrid{grid-template-columns:minmax(0,1fr)}
}
@media (max-width:599px){
  .sd-strip .cells{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}
  .sd-strip .v{font-size:19px}
  .sd-tr-grid,.sd-specgrid,.sd-sparks,.sd-verdict-grid,.sd-dbgrid{grid-template-columns:minmax(0,1fr)}
  .sd-sc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .sd-tile{min-height:56px}
}
`
