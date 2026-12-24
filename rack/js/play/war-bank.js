/* The army sound bank: names and order (pure). The first nine play once, the others run until pressed again. */
export const WAR = [
  { id: 'blast', n: 'CANNON BLAST' }, { id: 'mortar', n: 'MORTAR LAUNCH' }, { id: 'whistle', n: 'ARTILLERY WHISTLE' }, { id: 'incoming', n: 'WHISTLE + IMPACT' },
  { id: 'rifle', n: 'RIFLE SHOT' }, { id: 'mg', n: 'MACHINE GUN' }, { id: 'rockets', n: 'ROCKET SALVO' }, { id: 'jet', n: 'JET FLYBY' }, { id: 'rubble', n: 'COLLAPSE / RUBBLE' },
  { id: 'chains', n: 'TANK CHAINS', loop: 1 }, { id: 'engine', n: 'TANK ENGINE', loop: 1 }, { id: 'heli', n: 'HELICOPTER', loop: 1 }, { id: 'uav', n: 'DRONE BUZZ', loop: 1 },
  { id: 'boots', n: 'MARCHING BOOTS', loop: 1 }, { id: 'siren', n: 'AIR-RAID SIREN', loop: 1 }, { id: 'shelling', n: 'DISTANT SHELLING', loop: 1 },
];
/* distance 0..1 -> low-pass (Hz), level, extra reverb: far away is dull, quiet and all room */
export const far = d => ({ lp: 15000 * Math.pow(2, -d * 5.6), g: 1 - 0.62 * d, wet: 0.12 + 0.75 * d });
/* size 0..1 -> pitch factor and length factor (0.5 = neutral): bigger is lower and longer */
export const sizeOf = s => ({ f: Math.pow(2, (0.5 - s) * 1.8), l: 0.6 + 0.8 * s });
