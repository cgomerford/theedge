// Citizens Bank Park, built from clean parts at sizes measured in the City of Philadelphia's 2022 laser scan.
// Field space, in feet: home plate 0,0,0; x toward first base side, y toward centre, z up. Street level is about z = 22.
(function (root) {
  const T = THREE, Q = Math.SQRT1_2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
  // The bowl is a chain of straight sides. Each is n.p = c along the front rail of the club deck; u is feet behind it.
  const L = { NW: [-Q, Q, 393.5], W: [-1, 0, 260], SW: [-Q, -Q, 132.9], S: [0, -1, 120.8], SE: [Q, -Q, 128], E: [1, 0, 253], NE: [Q, Q, 362.4] };
  const END = { lf: [-Q, -Q, -18.4], lfcf: [.27, .963, 364.8], w: [-Q, Q, 367.7], se: [Q, Q, 215.7], e: [0, -1, -90], club: [0, -1, -66], ne: [0, 1, 411], pen: [-Q, Q, 208.6] };
  const FIELD = [[216, 214], [180, 172], [178, 150], [154, 84], [58, -5], [34, -38], [22, -47], [-22, -47], [-38, -38], [-58, -5], [-156, 84], [-178, 150], [-181, 172], [-216, 214]];
  const meet = (a, b) => { const d = a[0] * b[1] - a[1] * b[0]; return [(a[2] * b[1] - a[1] * b[2]) / d, (a[0] * b[2] - a[2] * b[0]) / d]; };
  const push = (l, u) => [l[0], l[1], l[2] + u];
  // Corner points of a chain of sides, u feet back from the rail.
  const chain = (names, from, to, u) => { const S = names.map(n => push(L[n], u)), P = [meet(END[from], S[0])]; for (let i = 1; i < S.length; i++) P.push(meet(S[i - 1], S[i])); P.push(meet(S[S.length - 1], END[to])); return P; };

  function texture(draw, w, h, fw, fh) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / fw, 1 / fh); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; }
  const brickTex = win => texture((g, w, h) => {
    g.fillStyle = '#7b3a2b'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) for (let x = (y / 4 % 2) * 6; x < w; x += 12) { g.fillStyle = `rgba(${x * 7 % 3 ? '40,10,5' : '255,190,150'},${.05 + (x * 13 + y * 7) % 10 / 110})`; g.fillRect(x, y, 11, 3); }
    if (win) { g.fillStyle = '#c9b79f'; g.fillRect(0, h * .93, w, h * .035); g.fillRect(w * .2, h * .2, w * .6, h * .03); g.fillStyle = '#22303a'; g.fillRect(w * .22, h * .23, w * .56, h * .5); g.strokeStyle = '#d8d2c4'; g.lineWidth = 3; g.strokeRect(w * .22, h * .23, w * .56, h * .5); g.beginPath(); g.moveTo(w * .5, h * .23); g.lineTo(w * .5, h * .73); g.moveTo(w * .22, h * .42); g.lineTo(w * .78, h * .42); g.stroke(); }
  }, 256, 256, win ? 17 : 24, win ? 19.6 : 24);
  const glassTex = () => texture((g, w, h) => { g.fillStyle = '#2b3b45'; g.fillRect(0, 0, w, h); g.fillStyle = '#3d525e'; g.fillRect(8, 8, w / 2 - 12, h / 2 - 12); g.fillRect(w / 2 + 6, h / 2 + 6, w / 2 - 14, h / 2 - 14); g.strokeStyle = '#8c9a9d'; g.lineWidth = 5; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); }, 128, 128, 14, 14);
  const roofTex = () => texture((g, w, h) => { g.fillStyle = '#9cc6b4'; g.fillRect(0, 0, w, h); g.fillStyle = '#86b2a0'; g.fillRect(0, 0, 5, h); g.fillStyle = '#b1d6c6'; g.fillRect(5, 0, 4, h); }, 64, 16, 4, 16);
  const louvreTex = () => texture((g, w, h) => { g.fillStyle = '#a9a398'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2826'; g.fillRect(0, h * .3, w, h * .55); g.fillStyle = '#6d3a30'; g.fillRect(0, 0, 8, h); }, 64, 64, 14, 11);

  root.ParkModels = root.ParkModels || {};
  root.ParkModels.PHI = function (park, R, board) {
    const B = {}, V = (x, y, z) => [x, z, -y];
    const add = (m, a, b, c, d, ua, ub, uc, ud) => { const o = B[m] || (B[m] = { p: [], t: [] }); o.p.push(...V(...a), ...V(...b), ...V(...c), ...V(...a), ...V(...c), ...V(...d)); const z = [0, 0]; o.t.push(...(ua || z), ...(ub || z), ...(uc || z), ...(ua || z), ...(uc || z), ...(ud || z)); };
    const wall = (m, a, b, z0, z1, z2 = z1) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); add(m, [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z2], [a[0], a[1], z1], [0, z0 - 22], [l, z0 - 22], [l, z2 - 22], [0, z1 - 22]); };
    const flat = (m, P, z) => { const s = T.ShapeUtils.triangulateShape(P.map(p => new T.Vector2(p[0], p[1])), []); const o = B[m] || (B[m] = { p: [], t: [] }); s.forEach(f => f.forEach(i => { o.p.push(...V(P[i][0], P[i][1], z)); o.t.push(P[i][0], P[i][1]); })); };
    const prism = (m, P, z0, z1, top) => { P.forEach((p, i) => wall(m, p, P[(i + 1) % P.length], z0, z1)); flat(top || m, P, z1); };
    const rect = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const spun = (x, y, hw, hd, a) => { const c = Math.cos(a), s = Math.sin(a); return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(p => [x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c]); };
    const box = (m, x, y, hw, hd, a, z0, z1, top) => prism(m, spun(x, y, hw, hd, a), z0, z1, top);
    // a straight steel member between two points
    const beam = (a, b, w, m = 'steel') => { const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), up = Math.abs(d.z) > .9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, 1), s = new T.Vector3().crossVectors(d, up).normalize().multiplyScalar(w / 2), t = new T.Vector3().crossVectors(d, s).normalize().multiplyScalar(w / 2);
      const k = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [i * s.x + j * t.x, i * s.y + j * t.y, i * s.z + j * t.z]); for (let i = 0; i < 4; i++) { const e = k[i], f = k[(i + 1) % 4]; add(m, a.map((v, n) => v + e[n]), a.map((v, n) => v + f[n]), b.map((v, n) => v + f[n]), b.map((v, n) => v + e[n])); } };

    const edge = R.map(p => [p.x, p.y]);
    const onField = (x, y) => { let c = false; for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) { const [a, b] = edge[i], [d, e] = edge[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };

    // ---- seating: every row is a tread, a riser and a line of seats, split by aisles
    function deck(names, from, to, u0, u1, z0, z1, o = {}) {
      const n = Math.round((u1 - u0) / (o.tread || 2.75)), du = (u1 - u0) / n, dz = (z1 - z0) / n, gap = o.gap || 31;
      for (let r = 0; r < n; r++) {
        const u = u0 + r * du, z = z0 + r * dz, P = chain(names, from, to, u), N = chain(names, from, to, u + du);
        names.forEach((nm, i) => {
          const [nx, ny] = L[nm], tx = -ny, ty = nx, v = p => p[0] * tx + p[1] * ty, c = L[nm][2] + u, at = (w, k) => [nx * (c + k) + tx * w, ny * (c + k) + ty * w];
          let a = [v(P[i]), v(N[i])], b = [v(P[i + 1]), v(N[i + 1])]; const f = a[0] < b[0] ? 1 : -1, lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]); if (hi - lo < 1) return;
          const end = (w, k) => f > 0 ? mix(w <= lo ? a[0] : b[0], w <= lo ? a[1] : b[1], k) : mix(w <= lo ? b[0] : a[0], w <= lo ? b[1] : a[1], k);
          const strip = (s, e, aisle) => {
            const X = (w, k) => at(w <= lo || w >= hi ? end(w, k) : w, k * du), q = (m, k0, k1, h0, h1) => { const A = X(s, k0), C = X(e, k0), D = X(e, k1), E = X(s, k1); add(m, [...A, z + h0], [...C, z + h0], [...D, z + h1], [...E, z + h1]); };
            q(aisle ? 'aisle' : 'tread', 0, 1, 0, 0); q(aisle ? 'aisle' : 'riser', 1, 1.0001, 0, dz);
            if (!aisle) { q('seat', .5, .88, 1.25, 1.35); q('seat', .88, 1, 1.35, 2.75); } else q('aisle', .5, .5001, 0, dz / 2), q('aisle', .5, 1, dz / 2, dz / 2);
          };
          const cut = (s, e, aisle) => { if (e - s < .3) return; if (!o.clip) return strip(s, e, aisle); const t = w => { const p = at(w, du * .3); return !onField(...p); }; const A = t(s), M = t((s + e) / 2), C = t(e); if (A && M && C) return strip(s, e, aisle); if (e - s < 3) { if (M) strip(s, e, aisle); return; } if (!A && !M && !C && e - s < 16) return; cut(s, (s + e) / 2, aisle); cut((s + e) / 2, e, aisle); };
          let w = lo; for (let k = Math.ceil((lo + 6) / gap); k * gap < hi - 6; k++) { cut(w, k * gap - 1.7); cut(k * gap - 1.7, k * gap + 1.7, 1); w = k * gap + 1.7; } cut(w, hi);
        });
      }
      if (o.clip) return;
      // front rail, sloping underside and closed ends
      const F = chain(names, from, to, u0 - .8), K = chain(names, from, to, u1), t = o.thick || 3;
      for (let i = 0; i < names.length; i++) { wall(o.face || 'fascia', F[i], F[i + 1], z0 - t, z0 + 2.6); add('under', [...F[i], z0 - t], [...F[i + 1], z0 - t], [...K[i + 1], z1 - t], [...K[i], z1 - t]); wall('conc', K[i], K[i + 1], z1 - t, z1 + 3.4); }
      [0, names.length].forEach(i => add('conc', [...F[i], z0 - t], [...K[i], z1 - t], [...K[i], z1 + 1], [...F[i], z0 + 1]));
    }
    const slab = (names, from, to, u0, u1, z, m = 'conc', t = 1.6) => { const A = chain(names, from, to, u0), C = chain(names, from, to, u1); for (let i = 0; i < names.length; i++) { [z, z - t].forEach(h => add(h === z ? m : 'under', [...A[i], h], [...A[i + 1], h], [...C[i + 1], h], [...C[i], h])); wall(m, A[i], A[i + 1], z - t, z); wall(m, C[i], C[i + 1], z - t, z); } [0, names.length].forEach(i => wall(m, A[i], C[i], z - t, z)); };
    const curtain = (names, from, to, u, z0, z1, m) => { const A = chain(names, from, to, u); for (let i = 0; i < names.length; i++) wall(m, A[i], A[i + 1], z0, z1); };
    const ALL = ['NW', 'W', 'SW', 'S', 'SE', 'E', 'NE'], MAIN = ['W', 'SW', 'S', 'SE'], EAST = ['E', 'NE'];

    deck(ALL, 'lfcf', 'pen', -75.5, 5, .7, 18.2, { clip: 1 });                     // lower bowl
    slab(ALL.slice(1), 'w', 'ne', 5, 58, 22.6);                                    // main concourse
    curtain(ALL.slice(1), 'w', 'ne', 9, 18, 34, 'under');
    slab(ALL.slice(1), 'w', 'ne', -.5, 40, 35.4); curtain(ALL.slice(1), 'w', 'ne', 5.5, 35.4, 43.6, 'glass'); // suites
    deck(MAIN, 'w', 'club', 1, 17.5, 45, 51); deck(EAST, 'club', 'ne', 1, 27, 45, 55.3);                       // club deck
    deck(MAIN, 'w', 'se', 11.5, 33, 70, 81); slab(MAIN, 'w', 'se', 33, 80, 81);                                // terrace
    curtain(MAIN, 'w', 'se', 36.2, 81, 90, 'conc'); deck(MAIN, 'w', 'se', 37, 67.5, 90, 107.6);                 // upper deck
    deck(EAST, 'e', 'ne', 22.5, 66, 69.6, 92.3); slab(EAST, 'e', 'ne', 27, 60, 60.6);                          // right-field upper deck
    slab(MAIN, 'w', 'se', 17, 70, 60.6); curtain(MAIN, 'w', 'se', 40, 22, 81, 'inner'); curtain(EAST, 'e', 'ne', 50, 22, 88, 'inner'); curtain(MAIN, 'w', 'se', 17.6, 51, 60, 'glass'); curtain(EAST, 'club', 'ne', 27.2, 55, 61, 'glass');

    // ---- canopy roof on its steel frame
    function canopy(names, from, to, z0, z1, floor) {
      const u0 = 57.6, u1 = 91, A = chain(names, from, to, u0), C = chain(names, from, to, u1), n = names.length;
      for (let i = 0; i < n; i++) { const l = Math.hypot(A[i + 1][0] - A[i][0], A[i + 1][1] - A[i][1]), l2 = Math.hypot(C[i + 1][0] - C[i][0], C[i + 1][1] - C[i][1]), o = (l2 - l) / 2;
        add('roof', [...A[i], z0], [...A[i + 1], z0], [...C[i + 1], z1], [...C[i], z1], [0, 0], [l, 0], [l + o, 34], [-o, 34]); add('steel', [...A[i], z0 - 1.6], [...A[i + 1], z0 - 1.6], [...C[i + 1], z1 - 1.6], [...C[i], z1 - 1.6]); wall('cream', A[i], A[i + 1], z0 - 1.6, z0 + .2); wall('cream', C[i], C[i + 1], z1 - 1.8, z1 + .2);
        const [nx, ny, c] = L[names[i]], tx = -ny, ty = nx, v = p => p[0] * tx + p[1] * ty, at = (w, u, z) => [nx * (c + u) + tx * w, ny * (c + u) + ty * w, z], r = [v(A[i]), v(A[i + 1])].sort((a, b) => a - b), m = Math.max(1, Math.round((r[1] - r[0]) / 34));
        for (let k = 0; k <= m; k++) { const w = mix(r[0] + 2, r[1] - 2, k / m), zr = u => mix(z0, z1, (u - u0) / (u1 - u0)) - 2.4;
          beam(at(w, 59, zr(59)), at(w, 89, zr(89)), 1.8); beam(at(w, 87, 22), at(w, 87, zr(87)), 2.6); beam(at(w, 69, floor), at(w, 69, zr(69)), 1.8); beam(at(w, 87, floor + 14), at(w, 69, zr(69) - 8), 1.3); beam(at(w, 69, zr(69) - 13), at(w, 59.5, zr(59.5)), 1.2); beam(at(w, 87, floor), at(w, 60, floor), 1.8); }
        [[87, floor], [87, floor + 26], [87, z1 - 4], [69, z0 - 5]].forEach(([u, z]) => { const a = chain(names, from, to, u); beam([...a[i], z], [...a[i + 1], z], 1.7); });
      }
    }
    canopy(MAIN, 'w', 'se', 133.4, 130.4, 81); canopy(EAST, 'e', 'ne', 117.2, 114.6, 60.6);

    // ---- light towers: two lattice legs carrying a rack of lamps
    function tower(x, y, nx, ny, base, top, lamps) {
      const tx = -ny, ty = nx, P = (v, u, z) => [x + tx * v + nx * u, y + ty * v + ny * u, z];
      [-1, 1].forEach(s => { [[17.5, -3], [25, -3], [17.5, 4], [25, 4]].forEach(([v, u]) => beam(P(s * v, u, base), P(s * v, u, top - 10), 1.1)); for (let z = base; z < top - 14; z += 9.2) { beam(P(s * 17.5, -3, z), P(s * 25, -3, z + 9.2), .7); beam(P(s * 25, 4, z), P(s * 17.5, 4, z + 9.2), .7); [-3, 4].forEach(u => beam(P(s * 17.5, u, z), P(s * 25, u, z), .8)); } });
      for (let z = lamps; z <= top - 9; z += 9) [-3, 4].forEach(u => beam(P(-25, u, z), P(25, u, z), 1)); for (let v = -18; v < 18; v += 9) beam(P(v, -3, lamps), P(v + 9, -3, lamps + 9), .7);
      for (let r = 0; r < 6; r++) { const z = lamps + 1.5 + r * 4.7; beam(P(-17.5, -6, z - 1.6), P(17.5, -6, z - 1.6), .6); for (let c = 0; c < 9; c++) { const v = -16 + c * 4; add('lamp', P(v - 1.5, -6.6, z - 1.4), P(v + 1.5, -6.6, z - 1.4), P(v + 1.5, -6, z + 1.6), P(v - 1.5, -6, z + 1.6)); } }
    }
    [[190, -102, Q, -Q], [281, -12, Q, -Q], [-199, -101, -Q, -Q], [-289, -11.5, -Q, -Q]].forEach(a => tower(...a, 129, 187, 159)); tower(233.5, 389.5, Q, Q, 113, 187, 159);

    // ---- brick buildings around the bowl
    function arch(x0, x1, y0, y1, along, zb, z0, z1) { // barrel roof; along = axis the ridge follows
      prism('brick', rect(x0 + 2, x1 - 2, y0 + 2, y1 - 2), zb, z0 + .5, 'conc'); const n = 12, a = along === 'x', P = k => { const t = k / n, z = z0 + (z1 - z0) * (1 - (2 * t - 1) ** 2); return a ? [mix(y0, y1, t), z] : [mix(x0, x1, t), z]; };
      for (let k = 0; k < n; k++) { const [p, z] = P(k), [q, w] = P(k + 1), G = (e, s, h) => a ? [e, s, h] : [s, e, h], e0 = a ? x0 : y0, e1 = a ? x1 : y1; add('roof', G(e0, p, z), G(e1, p, z), G(e1, q, w), G(e0, q, w), [e0, 0], [e1, 0], [e1, 6], [e0, 6]); [e0, e1].forEach(e => { add('cream', G(e, p, z - 1.4), G(e, q, w - 1.4), G(e, q, w), G(e, p, z)); const f = e === e0 ? e + 2 : e - 2; add('brick', G(f, p, z0), G(f, q, z0), G(f, q, w - .5), G(f, p, z - .5)); }); }
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, l = (a ? x1 - x0 : y1 - y0) * .34; prism('roofdark', a ? rect(cx - l, cx + l, cy - 4.5, cy + 4.5) : rect(cx - 4.5, cx + 4.5, cy - l, cy + l), z1 - 4, z1 + .4, 'dark');
    }
    const parapet = (P, z, m = 'brick') => P.forEach((p, i) => { const q = P[(i + 1) % P.length]; wall(m, p, q, z, z + 4); });
    const S1 = rect(-179, 171, -278, -205); prism('window', S1, 21, 81, 'conc'); parapet(S1, 81);
    [[-161, -102], [-89, -30], [22, 81], [94, 153]].forEach(([a, b]) => arch(a, b, -269, -208, 'x', 81, 94.5, 102.3));
    prism('glass', rect(-30, 21, -271, -217), 21, 110.4, 'dark'); parapet(rect(-30, 21, -271, -217), 108, 'steel'); prism('glass', rect(-17, 9, -287, -271), 21, 33, 'steel');
    [[-241, -170, -213, -168], [160, 233, 160, 205]].forEach(([a, b, c, d]) => { prism('window', rect(a, b, -272, -184), 21, 57, 'pale'); parapet(rect(a, b, -272, -184), 56.4, 'cream'); prism('window', rect(c + 2, d - 2, -242, -192), 57, 81, 'conc'); arch(c, d, -244, -191, 'y', 81, 94.5, 102.3); });
    prism('window', rect(-424, -352, -12, 180), 21, 81, 'conc'); parapet(rect(-424, -352, -12, 180), 81); arch(-417, -356, 62, 107, 'y', 81, 94.5, 102.3); arch(-417, -356, 7, 51, 'y', 81, 94.5, 102.3);
    prism('glass', rect(-418, -371, 107, 158), 21, 110.4, 'dark'); parapet(rect(-418, -371, 107, 158), 108, 'steel'); prism('brick', rect(-420, -364, -58, -12), 21, 57, 'pale'); prism('brick', rect(-393, -377, 173, 208), 21, 97, 'dark');
    prism('conc', [[-345, 180], [-300, 180], [-300, 221], [-345, 221]], 61, 81);
    const ramp = (x0, x1, y0, y1, za, zb) => { add('conc', [x0, y0, za], [x1, y0, za], [x1, y1, zb], [x0, y1, zb]); add('under', [x0, y0, za - 2], [x1, y0, za - 2], [x1, y1, zb - 2], [x0, y1, zb - 2]); [x0, x1].forEach(x => { wall('fascia', [x, y0], [x, y1], za - 2, za + 3.6, zb + 3.6); add('fascia', [x, y0, za - 2], [x, y1, zb - 2], [x, y1, zb + 3.6], [x, y0, za + 3.6]); for (let y = y0 + 6; y < y1; y += 28) beam([x, y, 21], [x, y, mix(za, zb, (y - y0) / (y1 - y0)) - 2], 2); }); };
    ramp(-424, -406, 180, 360, 81, 71); ramp(-405, -390, 208, 360, 58, 70); ramp(-424, -406, 180, 360, 50, 60); ramp(-405, -390, 208, 360, 36, 49);
    ramp(389, 407, -158, 50, 74, 60.6); ramp(371, 387, -158, 10, 74, 52); ramp(389, 407, -158, 50, 36, 48); ramp(371, 387, -158, 10, 36, 28);
    prism('window', rect(346, 443, 50, 322), 21, 60.6, 'pale'); parapet(rect(346, 443, 50, 322), 59, 'cream'); prism('window', rect(322, 428, 322, 397), 21, 60.6, 'pale'); prism('conc', [[265, 78], [346, 78], [346, 20], [322, 20]], 58, 60.6);
    [[344, 90, 163], [344, 186, 268], [335, 336, 397]].forEach(([x, a, b]) => arch(x, 397, a, b, 'y', 60.6, 74.5, 82.3)); prism('brick', rect(341, 381, 291, 322), 21, 92.5, 'dark'); prism('glass', rect(397, 443, 47, 96), 21, 88, 'dark'); prism('brick', [[266, 373], [290, 397], [322, 397], [322, 338], [310, 330]], 21, 75.3, 'dark');
    prism('conc', rect(314, 425, 397, 510), 21, 37.5, 'yard'); [[312, 397, 312, 512], [312, 512, 428, 512], [428, 512, 428, 397]].forEach(([a, b, c, d]) => { beam([a, b, 60], [c, d, 60], 2.4); for (let k = 0; k <= 4; k++) beam([mix(a, c, k / 4), mix(b, d, k / 4), 21], [mix(a, c, k / 4), mix(b, d, k / 4), 60], 2.2); }); prism('conc', rect(330, 345, 440, 463), 37, 57, 'pale'); prism('conc', rect(354, 380, 440, 463), 37, 57, 'pale');
    // stair and lift towers standing against the back of the bowl
    [[-185, -157, 16.3, 108], [176, -157, 16.3, 108], [-340, 0, 16.5, 112], [331, 15, 17.5, 95.3]].forEach(([x, y, w, z]) => box('brick', x, y, w, w, Math.PI / 4, 21, z, 'dark'));
    [[-226, -129, 13.5, 92], [219, -130, 13.5, 92], [-318, -38, 14, 92], [-150, -172, 14.5, 92]].forEach(([x, y, w, z]) => box('louvre', x, y, w, w, Math.PI / 4, 21, z, 'dark'));
    [[-308, -16]].forEach(([x, y]) => box('conc', x, y, 9, 9, Math.PI / 4, 55, 60.6)); // bridges
    { const a = [283, -17], b = [380, -106], d = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / d * 10, ny = (b[0] - a[0]) / d * 10, P = [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]; prism('conc', P, 75, 78.5); wall('fascia', P[0], P[1], 78, 82); wall('fascia', P[3], P[2], 78, 82); for (let k = .2; k < 1; k += .25) beam([mix(a[0], b[0], k), mix(a[1], b[1], k), 21], [mix(a[0], b[0], k), mix(a[1], b[1], k), 75], 3); }

    // ---- left field: upper seating, scoreboard and its light tower
    deck(['NW'], 'lfcf', 'lf', 0, 39, 37, 50, { thick: 4 }); slab(['NW'], 'lfcf', 'lf', 39, 57, 50.4); curtain(['NW'], 'lfcf', 'lf', 4, 22, 37, 'inner'); curtain(['NW'], 'lfcf', 'lf', 57, 22, 54, 'brick');
    { const O = [-262, 384], P = (v, u) => [O[0] + Q * v - Q * u, O[1] + Q * v + Q * u], r = (v0, v1, u0, u1) => [P(v0, u0), P(v1, u0), P(v1, u1), P(v0, u1)];
      prism('brick', r(-72, 66, -8, 45), 21, 54, 'conc'); prism('brick', r(-55, 62, 5, 45), 54, 68, 'pale'); prism('steel', r(-66, 30, -6, 8), 54, 80); prism('board', r(-67, 31, -7, 9), 80, 157.5); 
      const f = [P(-65, -7.3), P(29, -7.3)], g = new T.PlaneGeometry(94, 73), m = new T.Mesh(g, new T.MeshBasicMaterial({ map: board, toneMapped: false })), c = P(-18, -7.4); m.position.set(c[0], 118.7, -c[1]); m.lookAt(c[0] + Q * 100, 118.7, -(c[1] - Q * 100)); B.sign = m;
      for (let v = -64; v < 30; v += 12) beam([...P(v, 2), 157], [...P(v + 6, 2), 164], .8), beam([...P(v + 6, 2), 164], [...P(v + 12, 2), 157], .8); beam([...P(-66, 2), 164], [...P(32, 2), 164], 1);
      const w = P(46.5, 2); [[-14, -5], [-5, -5], [-14, 6], [-5, 6], [5, -5], [14, -5], [5, 6], [14, 6]].forEach(([v, u]) => { const p = P(46.5 + v, u); beam([...p, 54], [...p, 224], 1.3); }); for (let z = 64; z < 220; z += 11) [[-14, -5], [5, 14]].forEach(([a, b]) => [-5, 6].forEach(u => { beam([...P(46.5 + a, u), z], [...P(46.5 + b, u), z + 11], .8); beam([...P(46.5 + a, u), z], [...P(46.5 + b, u), z], .9); })); [[140, 0], [181, 0], [198, 0], [207, 0], [216, 0], [224, 0]].forEach(([z]) => [-5, 6].forEach(u => beam([...P(32, u), z], [...P(61, u), z], 1.1)));
      for (let k = 0; k < 6; k++) for (let i = 0; i < 8; i++) { const v = 32 + i * 4, z = 206 + k * 4.7, a = P(v, -7), b = P(v + 3, -7); add('lamp', [...a, z], [...b, z], [...b, z + 3], [...a, z + 3]); }
      void f; void w; }

    // ---- centre field: ivy batter's eye, stacked bullpens, Ashburn Alley and the bell
    prism('conc', [[-42, 409], [46, 403], [46, 436], [-42, 436]], -.5, 4); for (let k = 0; k < 7; k++) prism('ivy', [[-40, 411 + k * 3], [42, 407 + k * 3.6], [42, 436], [-40, 436]], 4, 6.5 + k * 3); prism('brick', rect(-42, 44, 433, 437), 4, 27);
    prism('pen', [[46, 402], [104, 399], [131, 427], [46, 428]], .5, 2.4); prism('pen', [[46, 428], [134, 426], [135, 450], [47, 461]], 2.4, 13); wall('fence', [46, 428], [131, 427], 13, 17); wall('brick', [47, 461], [135, 450], 13, 25); prism('conc', [[-150, 388], [-108, 384], [-88, 387], [-60, 398], [-42, 409], [-42, 424], [-150, 424]], 3, 13, 'planter');
    prism('brick', [[-180, 484], [-60, 500], [20, 501], [183, 477], [183, 521], [-140, 526], [-180, 520]], 21, 39.7, 'conc'); [[-179, -136, 489, 512, 52], [-111, -79, 516, 526, 62], [-70, 3, 515, 526, 53], [57, 85, 516, 526, 52]].forEach(a => prism('brick', rect(...a.slice(0, 4)), 39.7, a[4], 'roofdark')); prism('brick', rect(-215, -180, 488, 511), 21, 34, 'conc');
    prism('brick', rect(183, 216, 477, 527), 21, 72, 'dark'); prism('glass', rect(216, 231, 489, 503), 21, 81, 'dark'); prism('conc', rect(197, 214, 412, 477), 56, 60.7); [430, 455].forEach(y => beam([205, y, 21], [205, y, 56], 3));
    [[86, 519], [116, 519], [86, 530], [116, 530]].forEach(p => beam([...p, 39], [...p, 88], 1.6)); beam([84, 524, 124], [118, 524, 124], 3); beam([86, 524, 39], [86, 524, 124], 1.6); beam([116, 524, 39], [116, 524, 124], 1.6);
    const bell = new T.Mesh(new T.LatheGeometry([[0, 121], [5, 120.5], [8.5, 117], [10, 110], [11, 101], [13.5, 93], [17.5, 87], [18, 85], [0, 85]].map(p => new T.Vector2(...p)), 28), new T.MeshStandardMaterial({ color: '#8a6a3c', roughness: .55, metalness: .35 })); bell.scale.z = .4; bell.position.set(101, 0, -524);

    box('conc', 287, 43, 20, 12, -Math.PI / 4, 58, 78, 'pale'); box('louvre', 300, 34, 9, 9, -Math.PI / 4, 58, 86, 'dark');
    // padded wall round the foul side, up to the first row of seats
    const back = (x, y) => Math.max(...ALL.map(n => x * L[n][0] + y * L[n][1] - L[n][2])); R.forEach((p, i) => { const q = R[(i + 1) % R.length]; if (p.fair && q.fair) return; const h = e => clamp(18.2 + .218 * (back(e.x, e.y) - 5) + 1.4, 3.2, 14), a = h(p), b = h(q); add('pad', [p.x, p.y, 0], [q.x, q.y, 0], [q.x, q.y, b], [p.x, p.y, a]); const e = 3.4; add('conc', [p.x, p.y, a - 1.2], [q.x, q.y, b - 1.2], [q.x + q.nx * e, q.y + q.ny * e, b - 1.2], [p.x + p.nx * e, p.y + p.ny * e, a - 1.2]); });
    // ---- dugouts, street level, trees
    [[1, 0], [-1, 0]].forEach(([s]) => { const a = [s * 66, 0], b = [s * 118, 52], o = [s * 8, -8], P = [a, b, [b[0] + o[0], b[1] + o[1]], [a[0] + o[0], a[1] + o[1]]]; prism('under', P, -2, 3.4, 'fascia'); });
    const N6 = chain(ALL, 'lfcf', 'ne', 4), hole = [...N6, [135, 412], [135, 450], [47, 461], [44, 437], [-42, 437], [-42, 424], [-130, 424]];
    const sh = new T.Shape(); sh.absarc(0, 120, 3000, 0, 7); sh.holes.push(new T.Path(hole.map(p => new T.Vector2(...p)))); const ground = new T.Mesh(new T.ShapeGeometry(sh, 60).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#2b2723', roughness: 1 })); ground.position.y = 21.6; ground.receiveShadow = true;
    flat('paving', [[-190, 467], [-130, 424], [-42, 424], [-42, 437], [44, 437], [47, 461], [135, 450], [135, 412], [197, 412], [197, 478], [20, 501], [-60, 500], [-180, 484]], 22.7);
    for (let i = 0; i < hole.length; i++) wall('conc', hole[i], hole[(i + 1) % hole.length], 12, 21.6);
    const trees = [[-362, -75], [-385, -100], [-405, -92], [-410, -130], [-312, -90], [-325, -108], [-283, -65], [-290, -130], [-262, -105], [-270, -138], [245, -93], [255, -105], [275, -62], [285, -75], [305, -95], [320, -80], [328, -92], [313, -107], [327, -118], [343, -103], [245, -135], [262, -130], [256, -158], [275, -125], [283, -140], [420, -12], [470, -12], [-275, 520], [-238, 513]]; for (let x = -320; x < 232; x += 21) trees.push([x, -297 - (x * 7 % 5)]); for (let y = 215; y < 352; y += 17) trees.push([-434, y]);
    const leaf = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({ color: '#3f5731', roughness: 1, flatShading: true }), trees.length * 2), M = new T.Matrix4(), tint = new T.Color(); trees.forEach(([x, y], i) => { const r = 9.5 + (i * 37 % 10) / 3; [[0, 0, 0, 1], [3, 2, 7, .72]].forEach(([a, b, c, k], j) => { M.makeScale(r * k, r * k * 1.15, r * k); M.setPosition(x + a, 21.6 + r * 1.35 + c, -(y + b)); leaf.setMatrixAt(i * 2 + j, M); leaf.setColorAt(i * 2 + j, tint.set('#ffffff').multiplyScalar(.8 + (i * 13 % 9) / 20)); }); }); leaf.castShadow = leaf.receiveShadow = true;

    // ---- one mesh per material
    const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .9, side: T.DoubleSide, ...o });
    const MAT = { seat: std('#3b5480', { roughness: .7 }), pad: std('#24503a'), tread: std('#8f8c86'), riser: std('#77746f'), aisle: std('#bdb8ae'), fascia: std('#3a4757'), conc: std('#a8a297'), under: std('#5b5752'), inner: std('#2a2725'), glass: std('#ffffff', { map: glassTex(), roughness: .35, metalness: .2 }), roof: std('#ffffff', { map: roofTex(), roughness: .6 }), roofdark: std('#5f8577'), steel: std('#5a2f28', { roughness: .7 }), cream: std('#d6cdb9'), brick: std('#ffffff', { map: brickTex(false) }), window: std('#ffffff', { map: brickTex(true) }), louvre: std('#ffffff', { map: louvreTex() }), dark: std('#3b3a39'), pale: std('#c9c4b8'), chain: std('#6b6862'), yard: std('#57534d'), board: std('#15171a'), lamp: new T.MeshBasicMaterial({ color: '#fff6df', side: T.DoubleSide }), ivy: std('#3c5c2c'), planter: std('#46653a'), pen: std('#4a8c43'), fence: std('#1f4a34'), paving: std('#8c5a48') };
    const group = new T.Group(), hit = []; group.add(bell, ground, leaf, B.sign); bell.castShadow = true; let tris = 0;
    Object.keys(B).forEach(k => { if (k === 'sign') return; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(B[k].p, 3)); if (MAT[k].map) g.setAttribute('uv', new T.Float32BufferAttribute(B[k].t, 2)); g.computeVertexNormals(); const m = new T.Mesh(g, MAT[k]); m.castShadow = k !== 'paving' && k !== 'lamp'; m.receiveShadow = true; group.add(m); tris += B[k].p.length / 9; if (['tread', 'seat', 'aisle', 'conc', 'paving', 'roof', 'pale', 'board', 'brick', 'planter', 'ivy', 'pen'].includes(k)) hit.push(m); if (k === 'roof') group.userData.wire = g; });
    group.userData.hit = hit; group.userData.tris = tris; return group;
  };
  root.ParkModels.PHI.field = FIELD;
})(window);
