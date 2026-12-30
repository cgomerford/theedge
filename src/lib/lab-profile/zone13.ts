// Savant's 13 zones as stored in statcast_pitches.zone: 1-9 inside the strike zone (rows from the top, catcher's view), then the four
// quarters around it: 11 top left, 12 top right, 13 bottom left, 14 bottom right. Pure data; safe in client code.
import { zoneName, type Zone17 } from '@/lib/pitching-lab/zones17'

export const ZONES13 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '11', '12', '13', '14'] as const
export type Zone13 = (typeof ZONES13)[number]

const AS_17: Record<Zone13, Zone17> = { '1': 'z1', '2': 'z2', '3': 'z3', '4': 'z4', '5': 'z5', '6': 'z6', '7': 'z7', '8': 'z8', '9': 'z9', '11': 'ut', '12': 'uf', '13': 'dt', '14': 'df' }
export const zone13Name = (z: Zone13, throws: 'L' | 'R') => zoneName(AS_17[z], throws, null)
