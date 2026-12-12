// src/components/pitching-lab/dashboard/dashStyles.ts
//
// The lab dashboard look (cards, chips, right rail / bottom sheet, tables, tips), shared by the Pitching Lab Overview and Arsenal tabs so a
// change to one changes both. Plain CSS in a <style> block: Tailwind responsive classes are unreliable under Turbopack (CLAUDE.md §4).

import { C, SANS } from '@/components/team/ui'

export const DASH_CSS = `
    .pd{font-family:${SANS};font-variant-numeric:tabular-nums;color:${C.ink}}
    .pd-desk{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;align-items:start}
    .pd-main{display:grid;gap:16px;min-width:0}
    .pd-cards{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
    .pd-card{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:16px;min-width:0}
    .pd-card h2{margin:0;font-size:18px;font-weight:800;letter-spacing:-.01em}
    .pd-q{font-size:13px;color:${C.body};margin:4px 0 12px;line-height:1.5}
    .pd-tip{font-size:12px;color:${C.mute};margin-top:8px;line-height:1.5}
    .pd-src{font-size:10px;color:${C.faint};margin-top:8px;line-height:1.5}
    .pd-read{margin-top:8px;border-top:1px solid ${C.line}}
    .pd-read summary{cursor:pointer;font-size:12px;font-weight:800;color:${C.orangeText};min-height:44px;display:flex;align-items:center}
    .pd-read ul{margin:0 0 4px;padding-left:16px;font-size:12px;color:${C.body};line-height:1.6}
    .pd.notips .pd-q,.pd.notips .pd-tip,.pd.notips .pd-read{display:none}
    .pd-grades{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .pd-grade{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;align-items:center;text-align:center;gap:2px;border:2px solid ${C.line};border-radius:6px;padding:12px 8px;min-height:44px;min-width:0;position:relative;overflow:hidden}
    .pd-grade:focus-visible{outline:2px solid ${C.orange};outline-offset:2px}
    .pd-grade .l{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute}}
    .pd-grade .g{font-size:40px;font-weight:800;line-height:1.05;margin-top:2px}
    .pd-grade .w{font-size:12px;font-weight:800}
    .pd-grade .s{font-size:11px;color:${C.faint};margin-top:4px}
    .pd-grade .more{font-size:10px;font-weight:800;color:${C.orangeText};margin-top:4px}
    .pd-detail-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin-top:12px}
    .pd-mini-h{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute};margin-bottom:4px}
    .pd-nb{list-style:none;margin:0;padding:0;font-size:12px}
    .pd-nb li{display:grid;grid-template-columns:40px minmax(0,1fr) 60px;gap:8px;padding:4px 8px;border-radius:4px;color:${C.body}}
    .pd-nb li .r{color:${C.faint}} .pd-nb li .v{text-align:right}
    .pd-nb li .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .pd-nb li.me{background:${C.orangeTint};color:${C.orangeText};font-weight:800} .pd-nb li.me .r{color:${C.orangeText}}
    .pd-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .pd-kpi{border:1px solid ${C.line};border-radius:6px;padding:8px 12px;background:${C.card};min-width:0}
    .pd-kpi .l{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute};display:flex;align-items:center;gap:4px}
    .pd-kpi .v{font-size:24px;font-weight:800;margin-top:2px;display:flex;align-items:baseline;gap:8px}
    .pd-kpi .s{font-size:11px;color:${C.faint}}
    .pd-pill{font-size:11px;font-weight:800;border-radius:6px;padding:1px 6px}
    .pd table{width:100%;border-collapse:collapse;font-size:12px}
    .pd th{font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:${C.mute};font-weight:700;text-align:right;padding:0 8px;background:${C.sand};white-space:nowrap}
    .pd th .pd-sort{all:unset;cursor:pointer;min-height:36px;display:inline-flex;align-items:center;gap:4px}
    .pd th:first-child,.pd td:first-child{text-align:left;position:sticky;left:0;background:inherit;z-index:1}
    .pd td{padding:8px;border-top:1px solid ${C.line};text-align:right;color:${C.body};white-space:nowrap}
    .pd tbody tr{background:${C.card};cursor:pointer}
    .pd tbody tr.on{background:${C.orangeTint}}
    .pd tbody tr.thin td{color:${C.faint}}
    .pd-scroll{overflow-x:auto}
    .pd-dot{display:inline-block;width:10px;height:10px;border-radius:5px;margin-right:6px;vertical-align:-1px}
    .pd-tag{font-size:9px;font-weight:800;color:${C.faint};border:1px solid ${C.line};border-radius:4px;padding:0 4px;margin-left:4px}
    .pd-side{display:grid;gap:16px;min-width:0;align-content:start}
    .pd-rail,.pd-more{display:grid;gap:16px;min-width:0}
    .pd-fp{display:grid;gap:0;font-size:12px}
    .pd-fp-row{display:grid;grid-template-columns:minmax(96px,1.1fr) repeat(3,minmax(0,1fr));gap:12px;align-items:center;padding:8px 0;border-top:1px solid ${C.line};cursor:pointer}
    .pd-fp-h{cursor:default;border-top:0;padding-top:0;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute}}
    .pd-fp-axis{cursor:default;font-size:9px;color:${C.faint};padding-top:4px}
    .pd-fp-row .nm{font-weight:800;color:${C.ink};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .pd-fp-cell{display:grid;grid-template-columns:minmax(0,1fr) 22px;gap:6px;align-items:center;min-height:28px}
    .pd-fp-cell b{text-align:right;color:${C.ink}}
    .pd-fp-track{position:relative;height:4px;background:${C.sand};border-radius:2px}
    .pd-fp-track .mid{position:absolute;left:50%;top:-4px;width:1px;height:12px;background:${C.lineStrong}}
    .pd-fp-track .dot{position:absolute;top:50%;width:10px;height:10px;border-radius:5px;transform:translate(-50%,-50%);box-sizing:border-box;border:2px solid ${C.card}}
    .pd-ct{display:grid;grid-template-columns:60px repeat(4,minmax(0,1fr));gap:4px;align-items:stretch}
    .pd-ct .ax.corner{display:flex;flex-direction:column;white-space:nowrap}
    .pd-ct .ax{font-size:10px;font-weight:800;letter-spacing:.04em;color:${C.mute};align-self:end;padding:0 4px 2px;line-height:1.3}
    .pd-ct .ax.side{align-self:center;text-align:center;font-size:12px}
    .pd-ctc{border:1px solid ${C.line};border-radius:6px;padding:8px;min-width:0;background:${C.card}}
    .pd-ctc.hl{border-color:${C.orange};background:${C.orangeTint}}
    .pd-ctc.thin{opacity:.55}
    .pd-ctc.empty{color:${C.faint};font-size:11px;display:flex;align-items:center;justify-content:center}
    .pd-ctc .h{display:flex;gap:4px;align-items:baseline;font-size:12px;color:${C.ink}}
    .pd-ctc .h span{font-size:10px;color:${C.faint}}
    .pd-ctc .bar{display:flex;gap:2px;margin-top:4px;height:8px}
    .pd-ctc .bar span{flex-basis:0;min-width:2px;border-radius:2px}
    .pd-ctc .top{font-size:10px;color:${C.mute};margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .pd-mix{display:flex;gap:2px;height:10px;margin:4px 0 8px}
    .pd-mix span{flex-basis:0;min-width:2px;border-radius:2px}
    .pd-rail h3,.pd-more h3{margin:0 0 8px;font-size:14px;font-weight:800}
    .pd-chips{display:flex;flex-wrap:wrap;gap:8px}
    .pd-chip{min-height:44px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font:inherit;font-size:12px;font-weight:700;color:${C.body};cursor:pointer}
    .pd-chip[aria-pressed="true"]{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText}}
    .pd-plist{list-style:none;margin:0;padding:0;display:grid;gap:4px}
    .pd-plist li{display:flex;align-items:center;gap:4px;border:1px solid ${C.line};border-radius:6px;padding:4px 4px 4px 8px;font-size:12px}
    .pd-plist li.pd-fixed{background:${C.sand};color:${C.mute};min-height:46px}
    .pd-plist label{flex:1;display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer}
    .pd-mv{all:unset;cursor:pointer;width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;border-radius:6px;color:${C.mute}}
    .pd-mv:disabled{opacity:.3;cursor:default}
    .pd-link{all:unset;cursor:pointer;font-size:12px;font-weight:800;color:${C.orangeText};min-height:44px;display:inline-flex;align-items:center}
    .pd-switch{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;font-weight:700;min-height:44px}
    .pd-switch input{width:20px;height:20px;accent-color:${C.orange}}
    .pd-sheetbtn{display:none}
    .pd-mvw{container-type:inline-size}
    .pd-mvgrid{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
    @container (min-width:640px){.pd-mvgrid{grid-template-columns:minmax(0,1fr) 240px}}
    .pd-mvlist{list-style:none;margin:0;padding:0;display:grid;gap:4px}
    .pd-mvlist button{all:unset;box-sizing:border-box;cursor:pointer;width:100%;min-height:44px;display:flex;align-items:center;gap:8px;padding:4px 8px;border:1px solid ${C.line};border-radius:6px;font-size:13px}
    .pd-mvlist button:hover{background:${C.soft}} .pd-mvlist button:focus-visible{outline:2px solid ${C.orange}}
    .pd-mvlist button.thin{color:${C.faint}}
    .pd-mvlist .nm{flex:1;font-weight:700;min-width:0} .pd-mvlist .u{color:${C.mute};font-size:12px}
    .pd-mvrow{display:grid;grid-template-columns:48px auto;column-gap:8px;padding:8px 0;border-top:1px solid ${C.line};font-size:13px}
    .pd-mvrow .l{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:${C.mute};padding-top:2px}
    .pd-mvrow .d{grid-column:2;font-size:11px;color:${C.body}}
    .pd-empty{font-size:12px;color:${C.faint};padding:24px;text-align:center;border:1px dashed ${C.lineStrong};border-radius:6px}
    @media (min-width:640px){.pd-kpis,.pd-grades{grid-template-columns:repeat(3,minmax(0,1fr))}.pd-detail-grid{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
    @media (min-width:1024px){.pd-kpis,.pd-grades{grid-template-columns:repeat(6,minmax(0,1fr))}.pd-cards{grid-template-columns:repeat(2,minmax(0,1fr))}.pd-tall{grid-row:span 2}.pd-wide{grid-column:1/-1}}
    @media (min-width:1180px){.pd-desk{grid-template-columns:minmax(0,1fr) 330px}/* not sticky: a sticky column with its own scroll cut its last cards off (George, 2026-12-08) */
      .pd-side .pd-rail{display:contents}
      .pd-side .pd-story{order:0}
      .pd-side .pd-rail>:nth-child(1){order:1} .pd-side .pd-rail>:nth-child(2){order:2} .pd-side .pd-more{order:3} .pd-side .pd-rail>:nth-child(n+3){order:4}}
    @media (max-width:1179px){
      .pd-rail{position:fixed;left:0;right:0;bottom:0;z-index:60;max-height:80vh;overflow:auto;background:${C.cream};border-top:1px solid ${C.lineStrong};border-radius:12px 12px 0 0;padding:12px 16px 24px;transform:translateY(105%);transition:transform .22s}
      .pd-rail.open{transform:none}
      .pd-sheetbtn{display:flex;position:fixed;right:16px;bottom:16px;z-index:55;min-height:48px;padding:0 16px;align-items:center;background:${C.orange};color:${C.card};border:0;border-radius:6px;font:inherit;font-weight:800;font-size:14px;cursor:pointer}
    }`
