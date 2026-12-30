// Building blocks shared by hand-built parks (BOS, NYY). Same ideas as phi.js, but a seating deck follows any
// line of points, so curved bowls work. Field space, feet: home plate 0,0,0; x to right field, y to centre, z up.
(function (root) {
  root.ParkKit = function (board) {
    const T = THREE, B = {}, V = (x, y, z) => [x, z, -y], extra = [];
    const mix = (a, b, t) => a + (b - a) * t, RAD = Math.PI / 180;
    const add = (m, a, b, c, d, ua, ub, uc, ud) => { const o = B[m] || (B[m] = { p: [], t: [] }); o.p.push(...V(...a), ...V(...b), ...V(...c), ...V(...a), ...V(...c), ...V(...d)); const z = [0, 0]; o.t.push(...(ua || z), ...(ub || z), ...(uc || z), ...(ua || z), ...(uc || z), ...(ud || z)); };
    const wall = (m, a, b, z0, z1, z2 = z1) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); add(m, [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z2], [a[0], a[1], z1], [0, z0], [l, z0], [l, z2], [0, z1]); };
    const flat = (m, P, z) => { const s = T.ShapeUtils.triangulateShape(P.map(p => new T.Vector2(p[0], p[1])), []); const o = B[m] || (B[m] = { p: [], t: [] }); s.forEach(f => f.forEach(i => { o.p.push(...V(P[i][0], P[i][1], z)); o.t.push(P[i][0], P[i][1]); })); };
    const prism = (m, P, z0, z1, top) => { P.forEach((p, i) => wall(m, p, P[(i + 1) % P.length], z0, z1)); flat(top || m, P, z1); };
    const spun = (x, y, hw, hd, a) => { const c = Math.cos(a), s = Math.sin(a); return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(p => [x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c]); };
    const box = (m, x, y, hw, hd, a, z0, z1, top) => prism(m, spun(x, y, hw, hd, a), z0, z1, top);
    const beam = (a, b, w, m = 'steel') => { const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), up = Math.abs(d.z) > .9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, 1), s = new T.Vector3().crossVectors(d, up).normalize().multiplyScalar(w / 2), t = new T.Vector3().crossVectors(d, s).normalize().multiplyScalar(w / 2);
      const k = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [i * s.x + j * t.x, i * s.y + j * t.y, i * s.z + j * t.z]); for (let i = 0; i < 4; i++) { const e = k[i], f = k[(i + 1) % 4]; add(m, a.map((v, n) => v + e[n]), a.map((v, n) => v + f[n]), b.map((v, n) => v + f[n]), b.map((v, n) => v + e[n])); } };

    // Points along the fence between two spray angles, `out` feet behind it. Runs left field to right field.
    const arc = (park, d0, d1, out = 0, step = 4) => { const P = [], n = Math.max(1, Math.ceil((d1 - d0) / step)); for (let i = 0; i <= n; i++) { const d = d0 + (d1 - d0) * i / n, r = Flight.fence(park, d) + out; P.push([r * Math.sin(d * RAD), r * Math.cos(d * RAD)]); } return P; };
    // The same line moved u feet away from the field (to the left of the direction of travel). u may be one number per point.
    const offset = (path, u) => path.map((p, i) => {
      const nrm = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [-y / l, x / l]; };
      const n1 = i > 0 ? nrm(path[i - 1], p) : nrm(p, path[i + 1]), n2 = i < path.length - 1 ? nrm(p, path[i + 1]) : n1;
      let mx = n1[0] + n2[0], my = n1[1] + n2[1]; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l;
      const k = (Array.isArray(u) ? u[i] : u) / Math.max(.5, mx * n2[0] + my * n2[1]); return [p[0] + mx * k, p[1] + my * k];
    });
    const at = (a, b, t, z) => [mix(a[0], b[0], t), mix(a[1], b[1], t), z];
    const sweep = (m, A, C, za, zc) => { for (let i = 0; i < A.length - 1; i++) add(m, [...A[i], za], [...A[i + 1], za], [...C[i + 1], zc], [...C[i], zc]); };
    const curtain = (path, u, z0, z1, m) => { const A = offset(path, u); for (let i = 0; i < A.length - 1; i++) wall(m, A[i], A[i + 1], z0, z1); };
    const slab = (path, u0, u1, z, m = 'conc', t = 1.6) => { const A = offset(path, u0), C = offset(path, u1); sweep(m, A, C, z, z); sweep('under', A, C, z - t, z - t); curtain(path, u0, z - t, z, m); curtain(path, u1, z - t, z, m); [0, A.length - 1].forEach(i => wall(m, A[i], C[i], z - t, z)); };

    // Seating: every row is a tread, a riser and a line of seats, split by aisles every `gap` feet.
    function deck(path, u0, u1, z0, z1, o = {}) {
      const span = o.to ? Math.max(...o.to.map((q, i) => Math.hypot(q[0] - path[i][0], q[1] - path[i][1]))) - u0 : u1 - u0;
      const n = Math.max(1, Math.round(span / (o.tread || 2.75))), du = o.to ? 0 : (u1 - u0) / n, dz = (z1 - z0) / n, gap = o.gap || 34, seat = o.seat || 'seat';
      // o.to = a second line: the rows then fan out from `path` to it, for stands whose depth changes along the side
      const first = o.to ? offset(path, u0) : null, row = r => o.to ? first.map((p, i) => [mix(p[0], o.to[i][0], r / n), mix(p[1], o.to[i][1], r / n)]) : offset(path, u0 + r * du);
      const mid = row(n / 2);
      for (let r = 0; r < n; r++) {
        const z = z0 + r * dz, P = row(r), N = row(r + 1);
        for (let i = 0; i < path.length - 1; i++) {
          const L = Math.hypot(mid[i + 1][0] - mid[i][0], mid[i + 1][1] - mid[i][1]); if (L < 1) continue;
          const quad = (m, t0, t1, k0, k1, h0, h1) => { const p = k => [at(P[i], N[i], k, 0), at(P[i + 1], N[i + 1], k, 0)], A = p(k0), C = p(k1); add(m, at(A[0], A[1], t0, z + h0), at(A[0], A[1], t1, z + h0), at(C[0], C[1], t1, z + h1), at(C[0], C[1], t0, z + h1)); };
          const strip = (t0, t1, aisle) => { if (t1 - t0 < .002) return; quad(aisle ? 'aisle' : 'tread', t0, t1, 0, 1, 0, 0); quad(aisle ? 'aisle' : 'riser', t0, t1, 1, 1.001, 0, dz);
            if (!aisle) { quad(seat, t0, t1, .5, .88, 1.25, 1.35); quad(seat, t0, t1, .88, 1, 1.35, 2.75); } else quad('aisle', t0, t1, .5, 1, dz / 2, dz / 2); };
          const k = Math.round(L / gap), h = 1.7 / L; let t = 0;
          for (let j = 1; j < k; j++) { strip(t, j / k - h); strip(j / k - h, j / k + h, 1); t = j / k + h; }
          strip(t, 1);
        }
      }
      if (o.solid === false) return;
      const F = offset(path, u0 - .8), K = row(n), t = o.thick || 3, last = F.length - 1;
      curtain(path, u0 - .8, Math.max(0, z0 - t), z0 + (o.lip === undefined ? 2.4 : o.lip), o.face || 'fascia');
      sweep('under', F, K, Math.max(0, z0 - t), z1 - t); curtain(K, 0, Math.max(0, z1 - t), z1 + 2.5, 'conc');
      [0, last].forEach(i => add('conc', [...F[i], Math.max(0, z0 - t)], [...K[i], Math.max(0, z1 - t)], [...K[i], z1 + 1], [...F[i], z0 + 1]));
    }

    function texture(draw, w, h, fw, fh) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / fw, 1 / fh); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; }
    const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .9, side: T.DoubleSide, ...o });
    const brick = win => std('#ffffff', { map: texture((g, w, h) => {
      g.fillStyle = '#7b3a2b'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) for (let x = (y / 4 % 2) * 6; x < w; x += 12) { g.fillStyle = `rgba(${x * 7 % 3 ? '40,10,5' : '255,190,150'},${.05 + (x * 13 + y * 7) % 10 / 110})`; g.fillRect(x, y, 11, 3); }
      if (win) { g.fillStyle = '#c9b79f'; g.fillRect(0, h * .93, w, h * .035); g.fillStyle = '#22303a'; g.fillRect(w * .22, h * .23, w * .56, h * .5); g.strokeStyle = '#d8d2c4'; g.lineWidth = 3; g.strokeRect(w * .22, h * .23, w * .56, h * .5); }
    }, 256, 256, win ? 17 : 24, win ? 19.6 : 24) });
    // tall arched openings in pale stone
    const stone = () => std('#ffffff', { map: texture((g, w, h) => {
      g.fillStyle = '#d9cfb9'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,80,60,.25)'; for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      g.fillStyle = '#35393d'; g.beginPath(); g.moveTo(w * .26, h * .86); g.lineTo(w * .26, h * .3); g.arc(w * .5, h * .3, w * .24, Math.PI, 0); g.lineTo(w * .74, h * .86); g.fill();
    }, 128, 256, 26, 50) });
    const glass = () => std('#ffffff', { roughness: .35, metalness: .2, map: texture((g, w, h) => { g.fillStyle = '#2b3b45'; g.fillRect(0, 0, w, h); g.fillStyle = '#3d525e'; g.fillRect(8, 8, w / 2 - 12, h / 2 - 12); g.strokeStyle = '#8c9a9d'; g.lineWidth = 5; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); }, 128, 128, 14, 14) });

    // the flat picture on the scoreboard that the viewer writes the hit distance on
    function scoreboard(x, y, z, w, h) {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: board, toneMapped: false }));
      const l = Math.hypot(x, y) || 1, nx = -x / l, ny = -y / l;      // facing home plate
      m.position.set(x, z, -y); m.lookAt(x + nx * 100, z, -(y + ny * 100)); extra.push(m);
      box('board', x - nx * 3, y - ny * 3, w / 2 + 3, 2.6, Math.atan2(ny, nx) - Math.PI / 2, z - h / 2 - 4, z + h / 2 + 4);
      [-.3, .3].forEach(k => beam([x - nx * 6 - ny * w * k, y - ny * 6 + nx * w * k, 0], [x - nx * 6 - ny * w * k, y - ny * 6 + nx * w * k, z - h / 2], 3));
    }
    // a light bank on two legs, facing home plate
    function tower(x, y, base, top) {
      const l = Math.hypot(x, y) || 1, nx = -x / l, ny = -y / l, P = (v, u, z) => [x - ny * v + nx * u, y + nx * v + ny * u, z];
      [-9, 9].forEach(v => beam(P(v, 0, base), P(v, 0, top), 1.4));
      for (let z = top - 26; z <= top; z += 6.5) beam(P(-17, 0, z), P(17, 0, z), 1);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) { const v = -15 + c * 4.2, z = top - 24.5 + r * 6.5; add('lamp', P(v - 1.5, .8, z), P(v + 1.5, .8, z), P(v + 1.5, .8, z + 3.6), P(v - 1.5, .8, z + 3.6)); }
    }
    function trees(list, ground) {
      const leaf = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), std('#3f5731', { flatShading: true, roughness: 1 }), list.length), M = new T.Matrix4();
      list.forEach(([x, y], i) => { const r = 9 + (i * 37 % 10) / 3; M.makeScale(r, r * 1.15, r); M.setPosition(x, ground + r * 1.3, -y); leaf.setMatrixAt(i, M); });
      leaf.castShadow = leaf.receiveShadow = true; extra.push(leaf);
    }

    function finish(colours, hits) {
      const MAT = { tread: std('#8f8c86'), riser: std('#77746f'), aisle: std('#bdb8ae'), conc: std('#a8a297'), under: std('#4f4b47'), steel: std('#2f4a3d', { roughness: .7 }), board: std('#15171a'), lamp: new T.MeshBasicMaterial({ color: '#fff6df', side: T.DoubleSide }), ...colours };
      const group = new T.Group(), hit = []; let tris = 0;
      Object.keys(B).forEach(k => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(B[k].p, 3)); if (MAT[k].map) g.setAttribute('uv', new T.Float32BufferAttribute(B[k].t, 2)); g.computeVertexNormals(); const m = new T.Mesh(g, MAT[k]); m.name = k; m.castShadow = k !== 'lamp'; m.receiveShadow = true; group.add(m); tris += B[k].p.length / 9; if (hits.includes(k)) hit.push(m); });
      extra.forEach(m => group.add(m));
      group.userData = { hit, tris, wire: hit[0].geometry }; return group;
    }
    return { add, wall, flat, prism, box, spun, beam, arc, offset, sweep, curtain, slab, deck, scoreboard, tower, trees, finish, std, brick, stone, glass, mix };
  };
})(window);
