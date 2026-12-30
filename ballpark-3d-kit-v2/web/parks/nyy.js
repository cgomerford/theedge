// Yankee Stadium. Sizes read from the USGS New York City laser scan; heights are feet above the grass.
// Estimated: rows hidden under the decks and roof, the frieze pattern, all colours, windows and columns.
(function (root) {
  const FIELD = [[229, 210], [180, 150], [142, 82], [90, 22], [45, -37], [15, -54], [-15, -54], [-45, -37], [-82, 15], [-127, 82], [-157, 150], [-221, 225]];
  root.ParkModels = root.ParkModels || {};
  root.ParkModels.NYY = function (park, R, board) {
    const K = ParkKit(board), { deck, slab, curtain, arc, offset, prism, wall, beam, scoreboard, tower } = K;
    // Everything above the lower bowl follows this line. Past the foul poles it runs straight into the outfield.
    const bowl = [[171, 326], [178, 150], ...FIELD.slice(2, 10), [-170, 160], [-190, 326]];
    curtain(FIELD, .3, 0, 4, 'pad');
    deck(FIELD, 2, 63, 1, 13, { solid: false, tread: 3 });                       // lower bowl
    curtain(bowl, 66, 0, 28, 'under');
    deck(bowl, 66, 92, 29, 37, { thick: 4 }); slab(bowl, 92, 100, 37, 'conc');   // main level
    curtain(bowl, 96, 38, 72, 'glass'); slab(bowl, 93, 97, 57, 'conc');          // suites
    deck(bowl, 97, 128, 71, 95, { thick: 4 }); slab(bowl, 128, 146, 97, 'conc');   // upper deck
    // ---- the roof and its frieze
    slab(bowl, 128, 163, 133, 'roof', 3);
    curtain(bowl, 128, 130, 136, 'frieze');
    const F = offset(bowl, 127.8);
    for (let i = 0; i < F.length - 1; i++) { const a = F[i], b = F[i + 1], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9); for (let k = 0; k < n; k++) { const x = K.mix(a[0], b[0], (k + .5) / n), y = K.mix(a[1], b[1], (k + .5) / n); beam([x, y, 123], [x, y, 130], 2.2, 'frieze'); } }
    offset(bowl, 148).forEach(p => beam([...p, 99], [...p, 131], 2));
    // ---- the concourses behind and the stone outside wall
    slab(bowl, 146, 190, 99, 'stoneflat', 2); curtain(bowl, 190, 82, 101, 'stone'); curtain(bowl, 190, 101, 104, 'frieze');
    slab(bowl, 190, 212, 83, 'roofdark', 2); curtain(bowl, 212, 0, 84, 'stone');
    [0, bowl.length - 1].forEach(i => { const c = offset(bowl, 66)[i], d = offset(bowl, 212)[i]; wall('stone', c, d, 0, 72); });

    // ---- bleachers: [from, to (degrees across the field), front, back, height at front, height at back]
    for (const [d0, d1, u0, u1, z0, z1] of [[-44, -30, 3, 29, 8, 13], [-30, -18, 3, 62, 9, 33], [-18, -9, 17, 70, 17, 33], [9, 30, 29, 80, 17, 35], [30, 44, 3, 12, 6, 8]]) {
      const line = arc(park, d0, d1, 1);
      deck(line, u0, u1, z0, z1, { seat: 'bench', thick: z0, face: 'pad', lip: 1 });
    }
    curtain(arc(park, -44, -30, 1), 30, 0, 30, 'under'); deck(arc(park, -44, -30, 1), 31, 60, 29, 37, { seat: 'bench', thick: 4 });
    curtain(arc(park, 30, 44, 1), 13, 0, 29, 'under'); deck(arc(park, 30, 44, 1), 14, 34, 29, 36, { seat: 'bench', thick: 4 });
    // the tall band behind the bleachers, and the lower roofs behind that
    for (const [d0, d1, u0, u1] of [[-30, -9, 70, 90], [9, 30, 82, 99]]) { const line = arc(park, d0, d1); slab(line, u0, u1, 92, 'roofdark', 3); curtain(line, u0, 33, 92, 'stone'); curtain(line, u1, 0, 92, 'stone'); }
    slab(arc(park, -18, -9), 91, 106, 37, 'roofdark'); slab(arc(park, -18, -9), 107, 130, 49, 'conc'); slab(arc(park, 9, 30), 100, 117, 37, 'roofdark');
    // ---- centre field: Monument Park, the dark backdrop, then the scoreboard
    prism('paving', [...arc(park, -9, 9, 2), ...arc(park, -9, 9, 16).reverse()], 0, 3);
    prism('eye', [...arc(park, -8, 8, 19), ...arc(park, -8, 8, 41).reverse()], 3, 37);
    prism('conc', [[-66, 453], [62, 453], [62, 487], [-66, 487]], 0, 48, 'roofdark');
    scoreboard(-4, 494, 78, 108, 58);
    slab(arc(park, -9, 9), 98, 112, 37, 'roofdark'); slab(arc(park, -9, 9), 120, 150, 49, 'conc');
    offset(bowl, 130).forEach((p, i) => { if (i % 2) tower(p[0], p[1], 133, 160); });
    tower(-205, 432, 92, 132); tower(192, 432, 92, 132);
    // ---- the stone buildings that close the outfield corners, flat-topped at the heights the scan shows
    for (const [P, h] of [
      [[[-285, 298], [-388, 312], [-300, 430], [-250, 470], [-180, 482], [-174, 452], [-245, 442], [-302, 355]], 99],
      [[[-332, 40], [-362, 40], [-443, 180], [-434, 300], [-390, 306], [-346, 170]], 83],
      [[[242, 244], [318, 244], [302, 350], [232, 418], [200, 402], [234, 332]], 100],
      [[[370, 108], [450, 228], [372, 290], [366, 200]], 89],
      [[[60, 455], [114, 450], [106, 498], [60, 500]], 49],
      [[[-90, 450], [-68, 450], [-68, 514], [-90, 510]], 78],
    ]) prism('stone', P, 0, h, 'stoneflat');

    park.views = { park: [[-380, -640, 690], [0, 150, 0]], seats: [[-175, 30, 60], [50, 270, 14]] };
    return K.finish({
      seat: K.std('#27406b', { roughness: .7 }), bench: K.std('#7d8388', { roughness: .7 }), pad: K.std('#1c2f52'), eye: K.std('#14181f'),
      fascia: K.std('#1c2f52'), roof: K.std('#8f9499'), roofdark: K.std('#4a4f55'), frieze: K.std('#e9e6dc'), paving: K.std('#8c5a48'),
      stone: K.stone(), stoneflat: K.std('#cfc6b1'), glass: K.glass(), steel: K.std('#9aa0a5', { roughness: .6 }),
    }, ['tread', 'seat', 'bench', 'aisle', 'conc', 'roof', 'roofdark', 'stone', 'stoneflat', 'board', 'eye', 'pad', 'glass', 'frieze']);
  };
  root.ParkModels.NYY.field = FIELD;
})(window);
