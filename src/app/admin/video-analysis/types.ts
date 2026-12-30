// src/app/admin/video-analysis/types.ts: plain types shared by the video-analysis page, its server actions and the workspace (a 'use server' file may only export async functions).
export type PitcherHit = { id: number; name: string; pos: string | null }
export type PitchRow = {
  game_pk: number; at_bat_number: number; pitch_number: number; inning: number | null; batter_id: number | null
  pitch_type: string | null; release_speed: number | null; release_spin_rate: number | null
  ivb: number | null; hb: number | null; extension: number | null; arm_angle: number | null
  release_pos_x: number | null; release_pos_y: number | null; release_pos_z: number | null
  vx0: number | null; vy0: number | null; vz0: number | null; ax: number | null; ay: number | null; az: number | null
  plate_x: number | null; plate_z: number | null; sz_top: number | null; sz_bot: number | null; zone: number | null
  balls: number | null; strikes: number | null; description: string | null; stand: string | null; p_throws: string | null; play_id: string | null
}
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string }

// The numbers behind the recording's left-hand panel for one pitch type: where he throws it, how often he uses it in each count, and how the chosen game compares with his season to date.
export type PitchContext = {
  pitchType: string; season: number; date: string; nType: number; nAll: number
  loc: { L: { x: number; z: number }[]; R: { x: number; z: number }[] }; nHand: { L: number; R: number }; sz: { top: number; bot: number }
  counts: { balls: number; strikes: number; n: number; pct: number | null }[]
  game: { nGame: number; rows: { label: string; game: number | null; season: number | null; unit: string; dp: number }[] } | null
}
