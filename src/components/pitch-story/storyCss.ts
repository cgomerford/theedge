// src/components/pitch-story/storyCss.ts
//
// Styles for the tabbed pitch story (tab bar, pitch chips, Next button, the "When he throws it" tab). Tokens from C only; hairline borders, 6px corners, no shadows,
// tap targets 44px, plain CSS @media for layout (Tailwind responsive classes are unreliable under Turbopack, CLAUDE.md §4).
import { C } from '@/components/team/ui'

export const PITCH_STORY_CSS = `
.pt-tabs{display:flex;gap:0;border-bottom:1px solid ${C.line};margin:16px 0 12px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch}
.pt-tabs a{min-height:44px;display:inline-flex;align-items:center;padding:0 14px;font-size:14px;font-weight:700;color:${C.body};text-decoration:none;border-bottom:2px solid transparent;margin-bottom:-1px;white-space:nowrap;scroll-snap-align:start}
.pt-tabs a:hover{color:${C.ink}}
.pt-tabs a[aria-current]{color:${C.orangeText};border-bottom-color:${C.orange}}
.pt-chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 4px;align-items:center}
.pt-chips .pt-lab{font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${C.mute};margin-right:4px}
.pt-chip{min-height:44px;display:inline-flex;align-items:center;gap:8px;padding:0 12px;border:1px solid ${C.lineStrong};border-radius:6px;background:${C.card};font-size:13px;font-weight:700;color:${C.body};text-decoration:none;white-space:nowrap}
.pt-chip i{width:9px;height:9px;border-radius:3px;display:inline-block}
.pt-chip small{font-size:11px;font-weight:600;color:${C.mute}}
.pt-chip[aria-current]{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText}}
.pt-chip.thin{color:${C.faint}}
.pt-next{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 20px;margin:24px 0 8px;padding:16px;border:1px solid ${C.line};border-radius:6px;background:${C.card}}
.pt-next p{margin:0;font-size:14px;line-height:1.5;color:${C.body};max-width:760px;flex:1 1 320px}
.pt-next a{min-height:48px;display:inline-flex;align-items:center;padding:0 20px;border-radius:6px;background:${C.orange};color:#fff;font-size:14px;font-weight:800;text-decoration:none}
.pw-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;max-width:560px}
.pw-cell{border:1px solid ${C.line};border-radius:6px;padding:8px 6px;text-align:center;background:${C.card};min-height:76px}
.pw-cell b{display:block;font-size:20px;font-weight:800;color:${C.ink};line-height:1.1}
.pw-cell span{display:block;font-size:11px;font-weight:600;color:${C.body};margin-top:3px}
.pw-cell small{display:block;font-size:10px;color:${C.mute};margin-top:2px}
.pw-cell.thin b,.pw-cell.thin span{color:${C.faint}}
.pw-hdr{font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${C.mute};text-align:center;padding:2px 0}
.pw-row{display:grid;grid-template-columns:minmax(120px,1.1fr) minmax(0,1.4fr) 52px 76px 64px;gap:10px;align-items:center;padding:8px 0;border-top:1px solid ${C.line};font-size:13px}
.pw-row:first-of-type{border-top:0}
.pw-row .bar{height:8px;border-radius:4px;background:${C.sand};position:relative;overflow:hidden}
.pw-row .bar i{position:absolute;left:0;top:0;bottom:0;background:${C.orange};border-radius:4px}
.pw-row b{font-weight:800;color:${C.ink};text-align:right}
.pw-row .w{text-align:right;color:${C.ink};font-weight:700}
.pw-row .n{text-align:right;color:${C.mute};font-size:11px}
.pw-row.thin .w,.pw-row.thin b{color:${C.faint}}
.pw-head{display:grid;grid-template-columns:minmax(120px,1.1fr) minmax(0,1.4fr) 52px 76px 64px;gap:10px;font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:${C.mute};padding-bottom:4px}
.pw-head span:nth-child(n+3){text-align:right}
.pw-tag{display:inline-block;margin-left:5px;font-size:10px;font-weight:700;color:${C.faint}}
@media (max-width:640px){
  .pw-row,.pw-head{grid-template-columns:minmax(96px,1fr) 44px 64px 54px}
  .pw-row .bar,.pw-head span:nth-child(2){display:none}
  .pt-next a{width:100%;justify-content:center}
}
`
