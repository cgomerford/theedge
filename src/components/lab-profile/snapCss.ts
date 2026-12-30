// src/components/lab-profile/snapCss.ts
//
// Styles for the Snapshot (layout D, chosen by George 2026-12-22): white panels on the cream page. Plain CSS, breakpoints 1240 and 900.
import { C, SANS } from '@/components/team/ui'

export const SNAP_CSS = `
  .sn{font-family:${SANS};font-variant-numeric:tabular-nums;color:${C.ink};font-size:14px;line-height:1.4;min-width:0}
  .sn *{box-sizing:border-box}
  .sn button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-align:left}
  .sn button:focus-visible,.sn a:focus-visible{outline:2px solid ${C.orange};outline-offset:1px}
  .sn h2,.sn h3,.sn p{margin:0}.sn h2{font-size:20px;font-weight:800;letter-spacing:-.01em;line-height:1.2}.sn h3{font-size:14px;font-weight:800;line-height:1.3}
  .sn svg{display:block}.sn svg text{font-family:inherit;font-variant-numeric:tabular-nums}
  .sn .sub{font-size:12px;color:${C.mute};line-height:1.5}
  .sn .src{font-size:11px;color:${C.mute};line-height:1.5;max-width:1000px;margin-top:8px}
  .sn .hd{display:flex;align-items:center;justify-content:space-between;gap:4px 12px;min-height:44px;flex-wrap:wrap}
  .sn .bot{display:flex;justify-content:space-between;align-items:center;gap:0 16px;flex-wrap:wrap}
  .sn .link{color:${C.orangeText};font-weight:700;font-size:13px;min-height:44px;display:inline-flex;align-items:center;text-decoration:none}
  .sn .col{display:flex;flex-direction:column;min-width:0}
  .sn .el{position:relative;min-height:0;min-width:0;overflow:hidden}.sn .el>svg{position:absolute;inset:0}
  .sn .thin{color:${C.mute}}
  .sn .tag{font-size:10px;font-weight:700;color:${C.mute};border:1px solid ${C.lineStrong};border-radius:4px;padding:0 4px;margin-left:6px}
  .sn .key{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:${C.body}}
  .sn .key span{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}.sn .key i{width:10px;height:10px;border-radius:3px;flex:none}.sn .key i.o{border-radius:50%}
  .sn .none{font-size:13px;color:${C.mute};padding:24px 0;line-height:1.5}

  .sn .wc{background:${C.card};border:1px solid ${C.line};border-radius:6px;padding:4px 16px 16px;margin-top:16px;min-width:0}.sn .d1.wc{margin-top:0;padding-bottom:12px}
  .sn .d1{display:grid;grid-template-columns:minmax(0,6fr) minmax(0,8fr);grid-template-rows:auto auto auto 1fr;gap:0 32px}
  .sn .d1>*{grid-column:1;min-width:0}.sn .d1>.lead2{grid-column:2;grid-row:1/5;border-left:1px solid ${C.line};padding-left:24px;margin-left:-8px}.sn .d1>.rest{grid-column:1/-1}
  .sn .d1.solo{display:block}.sn .solo .six{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 32px}.sn .solo .lead2{margin:12px 0 20px;border:0;padding:0}
  .sn .rest{display:grid;gap:0 32px;border-bottom:1px solid ${C.lineStrong};padding-bottom:8px;margin-top:8px}
  .sn .foot{border-top:1px solid ${C.lineStrong}}

  .sn .pr{display:grid;grid-template-columns:112px minmax(0,1fr) 84px;gap:0 10px;align-items:center;width:100%;border-top:1px solid ${C.line};min-height:44px}
  .sn .pr:hover{background:${C.soft}}.sn .pr.on{background:${C.orangeTint}}
  .sn .pr .n{font-size:13px;font-weight:700;line-height:1.2}.sn .pr .v{font-size:15px;font-weight:800;text-align:right;white-space:nowrap}
  .sn .pr .el{height:30px}.sn .pr.tall{min-height:54px}.sn .pr.tall .el{height:42px}.sn .pr.tall .n{font-size:16px;font-weight:800}.sn .pr.tall .v{font-size:21px}
  .sn .slot{font-size:12px;color:${C.body};line-height:1.45;height:56px;display:flex;flex-direction:column;justify-content:center;overflow:hidden}.sn .slot b{color:${C.ink}}
  .sn .inl{display:none}

  .sn .lead{padding:0 0 12px;flex:1;display:flex;flex-direction:column;min-height:0}
  .sn .in{display:grid;grid-template-columns:minmax(0,1fr) 332px;gap:0 16px;flex:1;min-height:440px}
  .sn .in.h{grid-template-columns:minmax(0,1fr) 292px}
  .sn .box{border-top:2px solid ${C.lineStrong};margin-top:8px;padding-top:8px;flex:1;display:flex;flex-direction:column;min-height:0}
  .sn .box h3{padding-top:8px}.sn .box .el{flex:1;min-height:84px}
  .sn .plr{display:grid;grid-template-columns:14px minmax(0,1fr) 46px 44px 48px;gap:0 8px;align-items:center;width:100%;min-height:36px;border-top:1px solid ${C.line};font-size:13px;padding:0 6px}
  .sn .pn .plr{grid-template-columns:14px minmax(0,1fr) 28px 34px 40px 46px;gap:0 4px;padding:0 4px}
  .sn .plr span,.sn .plr b{text-align:right;white-space:nowrap}.sn .plr .nm{text-align:left;font-weight:700;overflow:hidden;text-overflow:ellipsis}
  .sn .plr i{width:12px;height:12px;border-radius:6px;border:1px solid ${C.lineStrong}}
  .sn .plr.hdr{min-height:22px;font-size:11px;font-weight:600;color:${C.mute};border:0}.sn .plr.hdr .nm{font-weight:600}
  .sn button.plr:hover{background:${C.soft}}.sn button.plr.on{background:${C.orangeTint}}
  .sn .dt{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
  .sn .strip .dt{grid-template-columns:repeat(6,minmax(0,1fr));gap:0 16px;border-top:1px solid ${C.lineStrong};padding-top:10px}
  .sn .dt .l{font-size:11px;font-weight:600;color:${C.mute};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sn .dt .v{font-size:15px;font-weight:800;line-height:1.25;white-space:nowrap}.sn .dt .m{font-size:11px;color:${C.body};line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sn .vw{display:flex;gap:4px;margin-bottom:4px}
  .sn .vw button{min-height:44px;padding:0 10px;border:1px solid ${C.lineStrong};border-radius:6px;font-size:12px;font-weight:700;color:${C.mute}}
  .sn .vw button[aria-pressed=true]{background:${C.orangeTint};border-color:${C.orangeBorder};color:${C.orangeText}}

  .sn .exp{padding-top:8px}
  .sn .ex2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 40px}
  .sn .ex2 .r{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:0 10px;align-items:center}
  .sn .ex2 .p{font-size:15px;font-weight:700;line-height:1.35}.sn .ex2 .p em{font-style:normal;color:${C.orangeText}}.sn .ex2 .g{font-size:20px;font-weight:800;text-align:right;min-width:52px}
  .sn .ex2 .el{height:26px}

  .sn .d2{display:grid;grid-template-columns:minmax(0,6fr) minmax(0,8fr);gap:0 16px}.sn .d2>.wc{margin-top:16px}
  .sn .d2 .el{flex:1;min-height:220px}
    .sn .d4{display:grid;grid-template-columns:minmax(0,8fr) minmax(0,5fr);gap:0 32px}
  .sn .d4 .map{flex:1;min-height:400px;cursor:pointer}
  .sn .one{grid-template-columns:minmax(0,1fr)}

  .sn .tw{overflow-x:auto;-webkit-overflow-scrolling:touch}
  .sn table{border-collapse:collapse;width:100%;font-size:13px}
  .sn th{font-size:11px;font-weight:700;color:${C.mute};text-align:right;padding:6px 8px;white-space:nowrap;vertical-align:bottom}
  .sn td{text-align:right;padding:0 8px;height:36px;border-top:1px solid ${C.line};white-space:nowrap}
  .sn th:first-child,.sn td:first-child{text-align:left;padding-left:0;font-weight:700}
  .sn th.lft,.sn td.lft{text-align:left}
  .sn .car th:first-child,.sn .car td:first-child{position:sticky;left:0;background:${C.card};z-index:1;padding-right:12px}
  .sn .car th.x,.sn .car td.x{color:${C.orangeText}}.sn .car td.k{font-weight:800}
  .sn .car tr.now td{font-weight:800;font-size:16px;height:46px;border-top:2px solid ${C.ink};border-bottom:1px solid ${C.lineStrong}}
  .sn .car tr.sh td{color:${C.mute}}.sn .car tr.tot td{font-weight:700;border-top:2px solid ${C.lineStrong};height:40px}
  .sn .car tr.sp td{height:34px;font-size:11px;color:${C.mute};font-weight:600}.sn .car td svg{display:inline-block;max-width:100%}
  .sn .phb{display:none}
  .sn .bar{display:flex;gap:2px;height:28px;border-radius:6px;overflow:hidden;margin-bottom:8px}
  .sn .bar span{display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;min-width:3px;overflow:hidden;flex-basis:0}

  @media (max-width:1239px){
    .sn .car th,.sn .car td{padding-left:4px;padding-right:4px}
    .sn .d1{display:block}.sn .six{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 32px}
    .sn .d1>.lead2{margin:20px 0;border:0;padding:0}.sn .in,.sn .in.h{height:540px}
    .sn .d2,.sn .d4{grid-template-columns:minmax(0,1fr)}.sn .d4{gap:28px 0}
  }
  @media (max-width:899px){
    .sn .six,.sn .rest{grid-template-columns:minmax(0,1fr) !important}
    .sn .pr,.sn .pr.tall{grid-template-columns:minmax(0,1fr) auto;min-height:66px;padding:6px 0}
    .sn .pr .el{grid-column:1/-1;grid-row:2}.sn .pr.tall .el{height:32px}
    .sn .pr .n,.sn .pr.tall .n{font-size:14px;font-weight:800}.sn .pr .v,.sn .pr.tall .v{font-size:16px}
    .sn .slot{height:auto;min-height:44px;padding:4px 0}.sn .slot.pick{display:none}
    .sn .inl{display:block;font-size:12px;color:${C.body};padding:4px 0 12px;line-height:1.5}
    .sn .wc{padding-left:12px;padding-right:12px}.sn .in,.sn .in.h{display:block;height:auto;min-height:0}
    .sn .plot{height:360px;margin-bottom:8px}.sn .h .plot{height:300px}.sn .box .el{height:150px;flex:none}
    .sn .plr{min-height:44px}.sn .pn .plr{grid-template-columns:14px minmax(0,1fr) 34px 42px 46px 50px}
    .sn .strip .dt{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
    .sn .ex2{grid-template-columns:minmax(0,1fr);gap:14px}
    .sn .d2 .el.two{min-height:340px}
    .sn td{height:44px}.sn .car th,.sn .car td{padding:0 6px}
    .sn .phb{display:inline-flex}.sn .key4{display:none}.sn .car.few .m{display:none}
  }
`
