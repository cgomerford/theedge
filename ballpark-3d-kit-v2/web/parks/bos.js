// Fenway Park. Sizes read from the USGS 2021 laser scan; heights are feet above the grass.
// Estimated (not visible from above): the grandstand rows under the roof, all colours, windows, columns and the wall's back.
(function (root) {
  // the wall round foul ground, from the right-field corner behind home to the left-field corner
  const FIELD = [[212, 216], [180, 180], [142, 139], [109, 60], [75, 0], [45, -37], [15, -52], [-15, -52], [-45, -37], [-75, -7], [-116, 71], [-120, 139], [-165, 165], [-217, 217]];
  root.ParkModels = root.ParkModels || {};
  root.ParkModels.BOS = function (park, R, board) {
    const K = ParkKit(board), { deck, slab, curtain, arc, offset, prism, box, wall, beam, scoreboard, tower } = K;
    // how deep the low box seats run at each corner of FIELD, before the grandstand roof starts
    const DEPTH = [62, 70, 78, 72, 60, 58, 56, 56, 58, 60, 66, 86, 40, 14];
    const rail = offset(FIELD, DEPTH), part = (i, j) => rail.slice(i, j + 1);
    curtain(FIELD, .3, 0, 3.6, 'pad');
    deck(FIELD, 2, 0, 1, 10, { seat: 'box', solid: false, tread: 3, to: rail });   // field boxes, a very gentle rake
    deck(rail, 2, 20, 14, 32, { thick: 14 });                                    // grandstand under the roof (rows estimated)
    for (const p of offset(rail, 8)) beam([...p, 12], [...p, 54], 1.3);
    const step = (path, u0, u1, z0, z1, m) => { const A = offset(path, u0), C = offset(path, u1); K.sweep(m, A, C, z0, z1); K.sweep('under', A, C, z0 - 1.6, z1 - 1.6); curtain(path, u0, z0 - 1.6, z0, 'fascia'); };
    step(rail, 6, 26, 54, 62, 'roof');                                           // the sloping grandstand roof
    // the boxes and roof on top, right field round to left field
    const upper = part(1, 11); curtain(upper, 26, 62, 80, 'glass'); slab(upper, 25, 57, 82, 'roofdark', 2); curtain(upper, 57, 56, 82, 'brick');
    slab(upper, 57, 67, 56, 'conc');
    deck(upper, 12, 24, 63, 72, { thick: 2, lip: 2 });
    // past the right-field pole and in the left-field corner the roof stays low
    slab(part(0, 1), 20, 58, 56, 'roof'); slab(part(0, 1), 58, 70, 44, 'roofdark');
    slab(part(11, 13), 6, 60, 60, 'roof'); curtain(part(11, 13), 6, 32, 60, 'glass'); slab(part(11, 13), 60, 100, 56, 'roofdark');
    // press box behind home plate
    curtain(part(5, 8), 6, 62, 90, 'glass'); slab(part(5, 8), 5, 88, 90, 'roofdark', 2); curtain(part(5, 8), 88, 56, 90, 'brick');
    // outer buildings along the two streets
    slab(part(3, 7), 66, 96, 29, 'roofdark'); curtain(part(3, 7), 96, 0, 29, 'window');
    slab(part(7, 11), 66, 96, 44, 'roofdark'); curtain(part(7, 11), 96, 0, 44, 'window');
    curtain(part(0, 3), 70, 0, 56, 'window');

    // ---- the wall in left field: the viewer draws its face; here are its thickness and the seats on top
    const monster = arc(park, -45, -11.5, 1);
    curtain(monster, 4, 0, 37.3, 'pad'); slab(monster, -.2, 4.5, 37.6, 'pad', 1);
    deck(monster, 3, 21, 38, 45, { seat: 'box', thick: 3, lip: 1.5, face: 'pad', tread: 3.6, gap: 40 });
    curtain(monster, 22, 0, 46, 'brick');

    // ---- bleachers: shallow banks in centre and right-centre, the bullpens in front of them
    const bank = (d0, d1, u0, u1, z0, z1) => deck(arc(park, d0, d1, 1), u0, u1, z0, z1, { seat: 'bench', thick: z0 + 1, face: 'pad', lip: 1 });
    curtain(arc(park, -10, 12, 1), 0, 0, park.height[2], 'pad');
    deck([[-14, 398], [96, 414]], 2, 63, 14, 35, { seat: 'bench', thick: 15, face: 'pad', lip: 1 });   // straight front: it runs behind the point of the triangle
    deck([[96, 432], arc(park, 22, 22, 25)[0]], 0, 110, 3, 36, { seat: 'bench', thick: 4, face: 'pad', lip: 1 });
    bank(22, 34, 36, 118, 3, 28);
    prism('eye', [...arc(park, -10, -2, 12), ...arc(park, -10, -2, 30).reverse()], 0, 43);
    prism('pen', [...arc(park, 11, 34, 2), ...arc(park, 11, 34, 23).reverse()], 0, .6);
    curtain(arc(park, 11, 34, 23), 0, 0, 5, 'pad');
    curtain(arc(park, -2, 11, 66), 0, 0, 37, 'brick'); slab(arc(park, 22, 34, 1), 119, 136, 42, 'roofdark'); curtain(arc(park, 11, 34, 1), 137, 0, 42, 'brick');
    slab(arc(park, 34, 43, 1), 80, 142, 55, 'roofdark'); curtain(arc(park, 34, 43, 1), 80, 0, 55, 'brick');
    scoreboard(56, 493, 74, 92, 38);

    // ---- corner buildings and the street side
    prism('brick', [[-268, 232], [-236, 250], [-214, 226], [-246, 204]], 0, 46, 'roofdark');
    // buildings behind right and centre field, as flat-topped blocks at the heights the scan shows
    for (const [P, h] of [
      [[[290, 234], [350, 242], [368, 300], [350, 396], [300, 396]], 55],
      [[[238, 150], [285, 100], [350, 244], [290, 238], [256, 212]], 44],
      [[[-36, 456], [184, 456], [184, 486], [-36, 486]], 32],
      [[[108, 492], [184, 492], [184, 524], [108, 524]], 60],
      [[[185, 488], [335, 480], [335, 562], [185, 582]], 70],
      [[[186, 456], [372, 456], [372, 482], [186, 482]], 48],
      [[[-55, 495], [2, 495], [2, 575], [-55, 575]], 56],
      [[[-196, 60], [-232, 70], [-268, 185], [-232, 190], [-204, 120]], 82],
      [[[55, -125], [100, -212], [158, -172], [105, -118]], 71],
      [[[220, -14], [272, 55], [250, 74], [212, 20]], 80],
    ]) prism('brick', P, 0, h, 'roofdark');
    [[-175, 255], [-228, 120], [-143, -65], [145, -65], [255, 110]].forEach(([x, y]) => tower(x, y, 54, 134));
    tower(275, 368, 40, 120); tower(-72, 410, 44, 130);

    park.views = { park: [[-420, -520, 620], [0, 150, 0]], seats: [[-170, 20, 44], [60, 260, 14]] };
    return K.finish({
      seat: K.std('#2f5d46', { roughness: .7 }), box: K.std('#86342c', { roughness: .7 }), bench: K.std('#3c6b50', { roughness: .7 }),
      pad: K.std('#1f4a34'), pen: K.std('#4a8c43'), eye: K.std('#14201a'), roof: K.std('#8d8a80'), roofdark: K.std('#4a4f4c'),
      fascia: K.std('#24503a'), brick: K.brick(false), window: K.brick(true), glass: K.glass(),
    }, ['tread', 'seat', 'box', 'bench', 'aisle', 'conc', 'roof', 'roofdark', 'board', 'brick', 'window', 'pad', 'eye', 'glass']);
  };
  root.ParkModels.BOS.field = FIELD;
})(window);
