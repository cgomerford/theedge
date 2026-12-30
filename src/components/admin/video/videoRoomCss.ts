// src/components/admin/video/videoRoomCss.ts
// Calibrated dark MLB Video Room theme for /admin/video-analysis.
// Deep slate surround eliminates glare so white baseball pixels and release mechanics pop cleanly.

export const VIDEO_ROOM_CSS = `
.vr-root{
  --vr-bg:#090D16;--vr-panel:#111827;--vr-card:#162033;--vr-soft:#1C283E;
  --vr-line:#24324B;--vr-lineS:#334668;--vr-ink:#F8FAFC;--vr-body:#CBD5E1;
  --vr-mute:#8B9BB4;--vr-orange:#FF5722;--vr-orangeBg:rgba(255,87,34,.16);
  --vr-good:#34D399;--vr-warn:#FACC15;--vr-bad:#F87171;
  min-height:100vh;background:var(--vr-bg);color:var(--vr-ink);
  font-family:var(--font-redhat,'Red Hat Display',system-ui,sans-serif);
  font-variant-numeric:tabular-nums;display:flex;flex-direction:column;
}
.vr-root *{box-sizing:border-box}

/* Top Studio Command Bar */
.vr-topbar{
  display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;
  padding:8px 16px;background:var(--vr-panel);border-bottom:1px solid var(--vr-line);
}
.vr-brand{display:flex;align-items:center;gap:10px;font-size:13px;font-weight:800;letter-spacing:.08em}
.vr-brand a{color:var(--vr-mute);text-decoration:none;font-weight:700;font-size:12px;letter-spacing:0}
.vr-brand a:hover{color:var(--vr-ink)}
.vr-brand .accent{color:var(--vr-orange)}
.vr-topgroup{display:flex;align-items:center;gap:6px;flex-wrap:wrap}

/* Segmented controls & Buttons */
.vr-seg{display:inline-flex;gap:2px;padding:2px;background:var(--vr-bg);border:1px solid var(--vr-line);border-radius:6px}
.vr-seg button{
  min-height:30px;padding:0 10px;border:0;border-radius:4px;background:transparent;
  color:var(--vr-mute);font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap
}
.vr-seg button:hover{color:var(--vr-ink)}
.vr-seg button[aria-pressed=true]{background:var(--vr-soft);color:var(--vr-ink);outline:1px solid var(--vr-lineS)}

.vr-btn{
  min-height:32px;padding:0 10px;border:1px solid var(--vr-lineS);border-radius:5px;
  background:var(--vr-card);color:var(--vr-ink);font:inherit;font-size:11.5px;font-weight:700;
  cursor:pointer;display:inline-flex;align-items:center;gap:5px;white-space:nowrap;text-decoration:none
}
.vr-btn:hover{background:var(--vr-soft)}
.vr-btn:disabled{opacity:.42;cursor:not-allowed}
.vr-btn.on{background:var(--vr-orangeBg);border-color:var(--vr-orange);color:#FF8A65}
.vr-btn.primary{background:var(--vr-orange);border-color:var(--vr-orange);color:#fff}
.vr-btn.primary:hover{filter:brightness(1.08)}
.vr-btn.danger{background:#B91C1C;border-color:#DC2626;color:#fff}

/* Main 2-column Cinema Workspace */
.vr-body{
  display:grid;grid-template-columns:minmax(0,1fr) 390px;gap:0;flex:1;min-height:0;
}
.vr-center{
  display:flex;flex-direction:column;gap:10px;padding:12px 14px;min-width:0;
}
.vr-side{
  background:var(--vr-panel);border-left:1px solid var(--vr-line);
  display:flex;flex-direction:column;min-width:0;max-height:calc(100vh - 50px);
}

/* Stage Cinema Container */
.vr-stage{
  position:relative;width:100%;aspect-ratio:16 / 9;background:#04060A;
  border:1px solid var(--vr-line);border-radius:6px;overflow:hidden;touch-action:none;
}
.vr-stage-hud{
  position:absolute;top:10px;left:10px;display:flex;gap:6px;align-items:center;pointer-events:none;z-index:5
}
.vr-tag{
  padding:4px 9px;border-radius:4px;background:rgba(9,13,22,.86);border:1px solid var(--vr-lineS);
  color:#fff;font-size:11px;font-weight:800;letter-spacing:.04em
}
.vr-tag.orange{background:var(--vr-orange);border-color:var(--vr-orange)}

/* Multi-Track Visual Timeline */
.vr-timeline{
  background:var(--vr-panel);border:1px solid var(--vr-line);border-radius:6px;padding:10px 12px;
  display:flex;flex-direction:column;gap:8px;
}
.vr-rail{
  position:relative;height:30px;background:var(--vr-bg);border:1px solid var(--vr-line);
  border-radius:4px;cursor:pointer;overflow:hidden;
}
.vr-rail-fill{position:absolute;top:0;bottom:0;left:0;background:rgba(255,87,34,.18);pointer-events:none}
.vr-rail-head{position:absolute;top:0;bottom:0;width:2px;background:#fff;pointer-events:none;z-index:4}
.vr-pin{position:absolute;top:0;bottom:0;width:2px;pointer-events:none;z-index:3}
.vr-pin span{
  position:absolute;top:2px;left:4px;font-size:9px;font-weight:800;letter-spacing:.04em;
  text-transform:uppercase;white-space:nowrap;text-shadow:0 1px 2px #000
}
.vr-kdot{
  position:absolute;bottom:4px;width:7px;height:7px;transform:translateX(-50%) rotate(45deg);
  border:1px solid #fff;pointer-events:none;z-index:3
}

/* Transport Controls Row */
.vr-deck{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.vr-timecode{font-size:13px;font-weight:800;letter-spacing:.02em;color:var(--vr-ink)}
.vr-sub{font-size:11px;font-weight:600;color:var(--vr-mute)}

/* Loaded Clip Strip under stage */
.vr-clips{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px}
.vr-clip{
  background:var(--vr-panel);border:1px solid var(--vr-line);border-radius:6px;padding:8px 10px;
  display:flex;flex-direction:column;gap:6px;
}
.vr-clip.active{border-color:var(--vr-orange)}
.vr-clip.solo{background:#1D1A18;border-color:var(--vr-orange)}
.vr-clip-top{display:flex;align-items:center;gap:6px}
.vr-swatch{width:10px;height:10px;border-radius:2px;flex:none;display:inline-block}
.vr-input{
  background:var(--vr-bg);border:1px solid var(--vr-lineS);border-radius:4px;
  color:var(--vr-ink);font:inherit;font-size:12px;font-weight:700;padding:4px 8px;min-width:0
}
.vr-input:focus{outline:1px solid var(--vr-orange);border-color:var(--vr-orange)}

/* Right Tabbed Inspector */
.vr-tabs{
  display:grid;grid-template-columns:repeat(4,minmax(0,1fr));
  border-bottom:1px solid var(--vr-line);background:var(--vr-bg);flex:none
}
.vr-tabs button{
  min-height:40px;border:0;border-bottom:2px solid transparent;background:transparent;
  color:var(--vr-mute);font:inherit;font-size:11.5px;font-weight:800;cursor:pointer;padding:0 4px
}
.vr-tabs button:hover{color:var(--vr-ink)}
.vr-tabs button[aria-selected=true]{color:var(--vr-ink);border-bottom-color:var(--vr-orange);background:var(--vr-panel)}
.vr-pane{
  flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:12px
}
.vr-sec{
  background:var(--vr-card);border:1px solid var(--vr-line);border-radius:6px;padding:10px 11px;
  display:flex;flex-direction:column;gap:8px
}
.vr-sech{
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  font-size:10.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--vr-mute)
}
.vr-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.vr-list{display:flex;flex-direction:column;max-height:280px;overflow-y:auto;border-top:1px solid var(--vr-line)}
.vr-prow{
  display:grid;grid-template-columns:26px 32px minmax(0,1fr) auto;gap:6px;align-items:center;
  width:100%;text-align:left;padding:6px 4px;border:0;border-bottom:1px solid var(--vr-line);
  background:transparent;color:var(--vr-ink);font:inherit;font-size:11.5px;cursor:pointer
}
.vr-prow:hover{background:var(--vr-soft)}
.vr-prow.on{background:var(--vr-orangeBg)}
.vr-kpi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.vr-kpi div{background:var(--vr-bg);border:1px solid var(--vr-line);border-radius:4px;padding:5px 7px}
.vr-kpi span{display:block;font-size:9.5px;font-weight:700;text-transform:uppercase;color:var(--vr-mute)}
.vr-kpi b{font-size:13px;font-weight:800;color:var(--vr-ink)}
.vr-msg{
  padding:7px 10px;border-radius:5px;background:rgba(255,87,34,.14);border:1px solid rgba(255,87,34,.4);
  color:#FFAB91;font-size:12px;font-weight:600
}
.vr-range{accent-color:var(--vr-orange);vertical-align:middle}

@media (max-width:1180px){
  .vr-body{grid-template-columns:minmax(0,1fr)}
  .vr-side{border-left:0;border-top:1px solid var(--vr-line);max-height:none}
}
`
