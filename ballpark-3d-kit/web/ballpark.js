// ballpark.js — builds a ballpark and draws ball flights with Three.js (r147).
// Field space is feet with home plate at 0,0 (x right field, y centre field). Three space is x, up, -y.
(function (root) {
  THREE.ColorManagement.legacyMode = false; // read hex colours as sRGB
  const T = THREE, V = (x, y, z) => new T.Vector3(x, z, -y), RAD = Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;

  // The edge of the playing field as evenly spaced stations: fence from left to right, then round behind home.
  function ring(park) {
    const raw = park.wall.map((r, i) => { const d = i - 45; return { x: r * Math.sin(d * RAD), y: r * Math.cos(d * RAD), deg: d, fair: 1 }; });
    park.foul.forEach(p => raw.push({ x: p[0], y: p[1], deg: 0, fair: 0 }));
    raw.push({ ...raw[0], fair: 0 });
    const out = [], step = 7; let carry = 0;
    for (let i = 1; i < raw.length; i++) {
      const a = raw[i - 1], b = raw[i], L = Math.hypot(b.x - a.x, b.y - a.y); let s = carry;
      for (; s < L; s += step) { const t = s / L; out.push({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), deg: mix(a.deg, b.deg, t), fair: a.fair && b.fair }); }
      carry = s - L;
    }
    const n = out.length, at = i => out[(i + n) % n];
    const blur = (get, w) => out.map((_, i) => { let s = 0; for (let j = -w; j <= w; j++) s += get(at(i + j)); return s / (2 * w + 1); });
    const sx = blur(p => p.x, 5), sy = blur(p => p.y, 5);
    out.forEach((p, i) => { const a = (i + 1) % n, b = (i - 1 + n) % n, tx = sx[a] - sx[b], ty = sy[a] - sy[b], l = Math.hypot(tx, ty) || 1; p.nx = -ty / l; p.ny = tx / l; });
    const nx = blur(p => p.nx, 4), ny = blur(p => p.ny, 4);
    out.forEach((p, i) => { const l = Math.hypot(nx[i], ny[i]); p.nx = nx[i] / l; p.ny = ny[i] / l; });
    out.forEach(p => { p.h = p.fair ? Flight.fenceHeight(park, p.deg) : 4;
      const u = clamp((p.deg + 32) / 32, 0, 2), k = Math.min(1, Math.floor(u)); p.size = p.fair ? mix(park.of[k], park.of[k + 1], u - k) : park.decks; });
    const sz = blur(p => p.size, 7); out.forEach((p, i) => p.size = sz[i]);
    return out;
  }

  function field(park, R) {
    const S = 2048, W = 760, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), k = S / W, X = x => (x + W / 2) * k, Y = y => S - (y + 200) * k;
    const poly = (pts, col) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.closePath(); if (col) { g.fillStyle = col; g.fill(); } };
    const disc = (x, y, r, col) => { g.beginPath(); g.arc(X(x), Y(y), r * k, 0, 7); g.fillStyle = col; g.fill(); };
    const clay = '#a5613c', turf = '#3f7d3a', turf2 = '#4a8c43';
    g.fillStyle = clay; g.fillRect(0, 0, S, S);
    g.save(); poly(R.map(p => [p.x - p.nx * (p.fair ? 15 : 11), p.y - p.ny * (p.fair ? 15 : 11)])); g.clip();
    g.fillStyle = turf; g.fillRect(0, 0, S, S);
    g.translate(X(0), Y(0)); g.rotate(Math.PI / 4); g.fillStyle = turf2;
    for (let i = -30; i < 30; i += 2) g.fillRect(i * 20 * k, -900 * k, 20 * k, 1800 * k);
    g.globalAlpha = .45; for (let i = -30; i < 30; i += 2) g.fillRect(-900 * k, i * 20 * k, 1800 * k, 20 * k); g.restore();
    g.save(); poly([[0, -8], [130, 122], [130, 260], [-130, 260], [-130, 122]]); g.clip(); disc(0, 60.5, 95, clay); g.restore();
    const b = 63.64, i = 5;
    poly([[0, 6 + i], [b - i - 3, b], [0, 2 * b - i - 3], [-b + i + 3, b]], turf);
    disc(0, 0, 13, clay); [[b, b], [0, 2 * b], [-b, b]].forEach(p => { g.save(); poly([[0, 0], [b + 3, b + 3], [0, 2 * b + 6], [-b - 3, b + 3]]); g.clip(); disc(p[0], p[1], 13, clay); g.restore(); });
    disc(0, 60.5, 9, clay); g.fillStyle = '#fff'; g.fillRect(X(-1), Y(61), 2 * k, .6 * k);
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.6, .5 * k);
    [[-1, park.wall[0]], [1, park.wall[90]]].forEach(([s, d]) => { g.beginPath(); g.moveTo(X(s * 1.5), Y(1.5)); g.lineTo(X(s * d * Math.SQRT1_2), Y(d * Math.SQRT1_2)); g.stroke(); });
    g.lineWidth = .35 * k; [-6.7, 2.7].forEach(x => g.strokeRect(X(x), Y(3), 4 * k, 6 * k));
    [[b, b], [0, 2 * b], [-b, b]].forEach(p => { g.save(); g.translate(X(p[0]), Y(p[1])); g.rotate(Math.PI / 4); g.fillStyle = '#fff'; g.fillRect(-k, -k, 2 * k, 2 * k); g.restore(); });
    poly([[-.7, .7], [.7, .7], [.7, 0], [0, -.7], [-.7, 0]], '#fff');
    const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8;
    const geo = new T.ShapeGeometry(new T.Shape(R.map(p => new T.Vector2(p.x, p.y)))), P = geo.attributes.position, uv = geo.attributes.uv;
    for (let n = 0; n < P.count; n++) uv.setXY(n, (P.getX(n) + W / 2) / W, (P.getY(n) + 200) / W);
    geo.rotateX(-Math.PI / 2);
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ map: tex, roughness: 1 })); m.receiveShadow = true; m.position.y = .15; return m;
  }

  // Seating profile for one station, as [distance back, height, kind]. Always the same point count, so stations join up.
  const ROWS = [[13, 5.4, 1.9], [9, 5, 2.6], [13, 4.7, 3.1]];
  function profile(p) {
    const q = [[p.fair ? 2 : 0, 0, 'front'], [p.fair ? 2 : 0, p.h, 'front']]; let o = q[1][0], h = p.h;
    ROWS.forEach(([n, d, r], i) => {
      const f = clamp(p.size - i, 0, 1);
      if (i) { h += 11 * f; q.push([o, h, 'gap']); o -= 9 * f; q.push([o, h, 'under']); h += 4 * f; q.push([o, h, 'band']); }
      for (let j = 0; j < n; j++) { o += d * f; q.push([o, h, 'seat']); h += r * f; q.push([o, h, 'riser']); }
    });
    const f = clamp(p.size, 0, 1); o += 12 * f; q.push([o, h, 'walk']); h += 7 * f; q.push([o, h, 'back']); o += 2; q.push([o, h, 'back']); [.8, .74, .5, .44, .2].forEach((k, i) => q.push([o, h * k, i % 2 ? 'gap' : 'shell'])); q.push([o, 0, 'shell']);
    return q;
  }
  function stands(park, R) {
    const team = new T.Color(park.color), col = { front: '#4b5057', gap: '#3a3e45', under: '#33373d', seat: '#c9cac8', riser: '#8f9294', walk: '#8d9091', back: '#cfcdc7', shell: '#a9a59d' };
    Object.keys(col).forEach(k => col[k] = new T.Color(col[k])); col.band = team;
    const pos = [], color = [], prof = R.map(profile), n = R.length, tint = new T.Color();
    const pt = (i, j) => { const p = R[i], q = prof[i][j]; return [p.x + p.nx * q[0], q[1], -(p.y + p.ny * q[0])]; };
    for (let i = 0; i < n; i++) { const e = (i + 1) % n;
      for (let j = 1; j < prof[0].length; j++) {
        const a = prof[i][j - 1], b = prof[i][j]; if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < .02 && Math.abs(prof[e][j][0] - prof[e][j - 1][0]) < .02) continue;
        const A = pt(i, j - 1), B = pt(i, j), C = pt(e, j), D = pt(e, j - 1); pos.push(...A, ...C, ...B, ...A, ...D, ...C);
        tint.copy(col[b[2]]); if (i % 7 === 0 && (b[2] === 'seat' || b[2] === 'riser')) tint.multiplyScalar(.62); if (j > prof[0].length - 7 && i % 4 === 0) tint.copy(col.shell).multiplyScalar(.8);
        for (let v = 0; v < 6; v++) color.push(tint.r, tint.g, tint.b);
      } }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(color, 3)); geo.computeVertexNormals();
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: .92, side: T.DoubleSide, flatShading: true })); m.castShadow = m.receiveShadow = true; return m;
  }
  // Stands measured from a laser scan (web/stands/<ID>.json). Plain numbers, no Three.js, so Node can check it.
  // Parts with the same id at neighbouring stations are joined up; where a chain ends it stops with a flat end.
  const KINDS = ['seat', 'riser', 'walk', 'roof', 'block', 'wall', 'under', 'seatAisle'];
  function measured(data) {
    const S = data.stations, n = S.length, pos = [], kind = [], aisle = data.aisle_every.stations;
    const at = (s, o, h) => [s.x + s.nx * o, h, -(s.y + s.ny * o)];
    const quad = (a, b, c, d, k) => { pos.push(...a, ...c, ...b, ...a, ...d, ...c); kind.push(KINDS.indexOf(k), KINDS.indexOf(k)); };
    // one part's side view as [o, h, what the face leading to this point is]
    const side = (p, rows) => {
      if (p.kind !== 'seats') return [[p.o0, p.h0], [p.o1, p.h1, p.kind]];
      const d = (p.o1 - p.o0) / rows, r = (p.h1 - p.h0) / rows, q = [[p.o0, p.h0]];
      for (let j = 0; j < rows; j++) q.push([p.o0 + j * d, p.h0 + (j + .5) * r, 'riser'], [p.o0 + (j + 1) * d, p.h0 + (j + .5) * r, 'seat']);
      q.push([p.o1, p.h1, 'riser']);
      return q;
    };
    const join = (a, p, b, q, tint) => {
      const rows = Math.max(1, Math.round((p.o1 - p.o0 + q.o1 - q.o0) / 2 / 2.8)), u = side(p, rows), v = side(q, rows);
      for (let j = 1; j < u.length; j++) {
        const k = u[j][2] === 'seat' && tint ? 'seatAisle' : u[j][2];
        quad(at(a, u[j - 1][0], u[j - 1][1]), at(a, u[j][0], u[j][1]), at(b, v[j][0], v[j][1]), at(b, v[j - 1][0], v[j - 1][1]), k);
        if (p.kind === 'roof') quad(at(a, u[j - 1][0], u[j - 1][1] - 2.5), at(a, u[j][0], u[j][1] - 2.5), at(b, v[j][0], v[j][1] - 2.5), at(b, v[j - 1][0], v[j - 1][1] - 2.5), 'under');
      }
      if (!p.under && Math.abs(p.h0 - p.from) > .3) { // the step up or down from whatever is in front
        const roof = p.kind === 'roof', lo = x => roof ? x.h0 - 2.5 : x.from;
        quad(at(a, p.o0, lo(p)), at(a, p.o0, p.h0), at(b, q.o0, q.h0), at(b, q.o0, lo(q)), 'wall');
      }
      if (p.last) quad(at(a, p.o1, p.h1), at(a, p.o1, 0), at(b, q.o1, 0), at(b, q.o1, q.h1), 'wall');
    };
    // close the end of a chain down to a little under its lowest edge
    const cap = (s, p) => { const u = side(p, Math.max(1, Math.round((p.o1 - p.o0) / 2.8))), base = p.kind === 'roof' || p.under ? Math.min(p.h0, p.h1) - 2.5 : Math.max(0, Math.min(p.h0, p.from) - 2);
      for (let j = 1; j < u.length; j++) if (u[j][0] > u[j - 1][0]) quad(at(s, u[j - 1][0], base), at(s, u[j - 1][0], u[j - 1][1]), at(s, u[j][0], u[j][1]), at(s, u[j][0], base), 'wall'); };
    for (let i = 0; i < n; i++) {
      const a = S[i], b = S[(i + 1) % n], z = S[(i - 1 + n) % n];
      const mid = c => { const nx = a.nx + c.nx, ny = a.ny + c.ny, l = Math.hypot(nx, ny) || 1; return { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2, nx: nx / l, ny: ny / l }; };
      a.parts.forEach(p => {
        const tint = i % aisle === 0, q = b.parts.find(x => x.id === p.id), before = z.parts.some(x => x.id === p.id);
        if (q) join(a, p, b, q, tint);
        else { const m = mid(b); join(a, p, m, p, tint); cap(m, p); }
        if (!before) { const m = mid(z); join(m, p, a, p, tint); cap(m, p); }
      });
    }
    return { pos, kind, kinds: KINDS };
  }
  function measuredMesh(data) {
    const m = measured(data), colours = { seat: '#c9cac8', riser: '#83878b', walk: '#8d9091', roof: '#6b7078', block: '#a9a59d', wall: '#b9b4aa', under: '#4b5057', seatAisle: '#9a9c9c' };
    const list = m.kinds.map(k => new T.Color(colours[k])), color = [];
    m.kind.forEach(k => { for (let v = 0; v < 3; v++) color.push(list[k].r, list[k].g, list[k].b); });
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(m.pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(color, 3)); geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: .92, side: T.DoubleSide, flatShading: true })); mesh.castShadow = mesh.receiveShadow = true; return mesh;
  }
  function fenceMesh(R) {
    const F = R.filter(p => p.fair), pos = [], cap = [];
    for (let i = 1; i < F.length; i++) { const a = F[i - 1], b = F[i], q = (o, lo, hi) => o.push(a.x, lo(a), -a.y, b.x, hi(b), -b.y, a.x, hi(a), -a.y, a.x, lo(a), -a.y, b.x, lo(b), -b.y, b.x, hi(b), -b.y);
      q(pos, () => 0, p => p.h); q(cap, p => p.h, p => p.h + .9); }
    const make = (arr, c, e) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); return new T.Mesh(g, new T.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: .7, side: T.DoubleSide, roughness: .9 })); };
    const g = new T.Group(); g.add(make(pos, '#1f4a34', '#000'), make(cap, '#FDE047', '#FDE047'));
    [F[0], F[F.length - 1]].forEach(p => { const m = new T.Mesh(new T.CylinderGeometry(.5, .5, 45, 8), new T.MeshBasicMaterial({ color: '#FDE047' })); m.position.copy(V(p.x, p.y, 22)); g.add(m); });
    return g;
  }
  function fixtures(R, board) {
    const g = new T.Group(), steel = new T.MeshStandardMaterial({ color: '#7d8286', roughness: .7 }), lamp = new T.MeshBasicMaterial({ color: '#fff3d6' });
    const back = p => { const q = profile(p); return q[q.length - 1][0]; }, face = (m, p) => m.lookAt(V(0, 150, m.position.y));
    const n = R.length, fair = R.filter(p => p.fair).length;
    [fair * .12, fair * .88, fair + (n - fair) * .12, fair + (n - fair) * .34, fair + (n - fair) * .66, fair + (n - fair) * .88].forEach(i => {
      const p = R[Math.floor(i)], o = back(p) + 6, H = 165, t = new T.Group(); t.position.copy(V(p.x + p.nx * o, p.y + p.ny * o, 0));
      const pole = new T.Mesh(new T.CylinderGeometry(1.2, 2.2, H, 8), steel); pole.position.y = H / 2; const rack = new T.Mesh(new T.BoxGeometry(34, 15, 2), steel); rack.position.y = H; rack.add(new T.Mesh(new T.PlaneGeometry(31, 12), lamp)); rack.children[0].position.z = 1.2;
      t.add(pole, rack); g.add(t); rack.lookAt(V(0, 150, 20)); });
    const c = R.reduce((a, p) => p.fair && Math.abs(p.deg + 6) < Math.abs(a.deg + 6) ? p : a, R[0]), o = back(c) + 14, b = new T.Mesh(new T.BoxGeometry(104, 42, 5), steel);
    b.position.copy(V(c.x + c.nx * o, c.y + c.ny * o, 58)); face(b, c); const s = new T.Mesh(new T.PlaneGeometry(100, 38), new T.MeshBasicMaterial({ map: board, toneMapped: false })); s.position.z = 2.7; b.add(s); g.add(b);
    [-38, 38].forEach(x => { const m = new T.Mesh(new T.BoxGeometry(3, 58, 3), steel); m.position.set(x, -29, 0); b.add(m); });
    b.castShadow = true; return g;
  }

  root.Ballpark = function (el, opts = {}) {
    const calm = opts.calm, r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = .82; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; el.appendChild(r.domElement);
    const scene = new T.Scene(), BG = new T.Color(opts.background || '#141210'); scene.background = BG; scene.fog = new T.Fog(BG, 1150, 2500);
    const cam = new T.PerspectiveCamera(38, 1, 2, 6000), ctl = new T.OrbitControls(cam, r.domElement); ctl.enableDamping = true; ctl.maxPolarAngle = 1.52; ctl.minDistance = 40; ctl.maxDistance = 1900; ctl.enablePan = false; ctl.enableZoom = !opts.pageScroll; if (opts.pageScroll) r.domElement.style.touchAction = 'pan-y';
    scene.add(new T.HemisphereLight('#dfe8ff', '#4a3a30', .75)); const sun = new T.DirectionalLight('#fff0d8', 1.9); sun.position.set(-520, 620, 330); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = 1.2;
    Object.assign(sun.shadow.camera, { left: -560, right: 560, top: 560, bottom: -560, near: 50, far: 1800 }); sun.target.position.set(0, 0, -170); scene.add(sun, sun.target);
    const floor = new T.Mesh(new T.CircleGeometry(3200, 64).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#201d1a', roughness: 1 })); floor.position.y = -.6; floor.receiveShadow = true; scene.add(floor);
    const bc = document.createElement('canvas'); bc.width = 1024; bc.height = 390; const board = new T.CanvasTexture(bc); board.encoding = T.sRGBEncoding;
    let park = null, body = null, grow = 1, flight = null, tween = null, chase = false, last = 0, token = 0, quiet = false;
    const paths = new T.Group(); scene.add(paths);
    const free = g => g.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) { if (m.material.map && m.material.map !== board) m.material.map.dispose(); m.material.dispose(); } });
    const VIEWS = { park: [[-300, -560, 760], [0, 150, 0]], above: [[0, 140, 1150], [0, 170, 0]], batter: [[-16, -34, 13], [6, 240, 46]], seats: [[-190, 40, 92], [30, 225, 8]], home: [[0, -420, 300], [0, 190, 0]], outside: [[-820, -520, 330], [0, 130, 30]] };
    function view(name, snap) {
      chase = name === 'ball'; if (chase) return; const [a, b] = VIEWS[name], k = name === 'park' || name === 'above' ? Math.max(1, 1.3 / cam.aspect) : 1;
      const to = V(b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k, b[2] + (a[2] - b[2]) * k), tgt = V(...b);
      if (snap || calm) { cam.position.copy(to); ctl.target.copy(tgt); tween = null; } else tween = { p: cam.position.clone(), q: ctl.target.clone(), to, tgt, t: 0 };
    }
    function sign(big, small) { const g = bc.getContext('2d'); g.fillStyle = '#0c0b0a'; g.fillRect(0, 0, 1024, 390); g.textAlign = 'center'; g.fillStyle = '#FDE047'; g.font = '230px "Bebas Neue", Impact, sans-serif'; g.fillText(big, 512, 225, 980); g.fillStyle = '#FAF8F3'; g.font = '84px "Bebas Neue", Impact, sans-serif'; g.fillText(small, 512, 335, 960); board.needsUpdate = true; }
    function load(p) {
      if (body) { scene.remove(body); free(body); } park = p; const R = ring(p), my = ++token; body = new T.Group();
      const raw = opts.raw || /[?&]raw\b/.test(root.location ? root.location.search : ''), scan = raw && p.model && T.GLTFLoader, real = !scan && p.stands;
      const rise = new T.Group(); let s = new T.Group(), wire = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: p.color, transparent: true, opacity: 0 }));
      if (!scan && !real) { s = stands(p, R); wire.geometry = new T.WireframeGeometry(s.geometry); rise.add(s, fixtures(R, board), wire); }
      body.add(field(p, R), fenceMesh(R), rise); body.userData = { rise, s, wire }; scene.add(body); grow = calm ? 1 : 0;
      // Stands that arrive from a file take the place of the drawn ones. The field and fence stay as measured.
      const arrive = mesh => { rise.clear(); rise.add(mesh); body.userData.s = mesh; if (flight) flight.stopAt(); };
      const drawn = e => { console.error('stands', p.id, e); if (my === token) arrive(stands(p, R)); };
      if (scan) new T.GLTFLoader().load(p.model, g => { if (my !== token) return; g.scene.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; const shaded = !!m.geometry.attributes.color; m.material = new T.MeshStandardMaterial({ color: shaded ? '#ffffff' : '#dcdad4', vertexColors: shaded, roughness: .95, side: T.DoubleSide, flatShading: true }); } }); let found = null; g.scene.traverse(m => { if (m.isMesh) found = m; }); arrive(found); }, undefined, drawn);
      if (real) fetch(p.stands).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).then(d => { if (my === token) arrive(measuredMesh(d)); }).catch(drawn);
    }
    const pts = (res, i0 = 0) => { const a = res.deg * RAD, s = Math.sin(a), c = Math.cos(a), o = []; for (let i = i0; i < res.path.length; i += 6) o.push(V(res.path[i][1] * s, res.path[i][1] * c, res.path[i][2])); const e = res.path[res.path.length - 1]; o.push(V(e[1] * s, e[1] * c, e[2])); return o; };
    function show(res, others = []) {
      while (paths.children.length) { const m = paths.children.pop(); m.geometry.dispose(); m.material.dispose(); }
      others.forEach(o => paths.add(new T.Line(new T.BufferGeometry().setFromPoints(pts(o)), new T.LineBasicMaterial({ color: '#FAF8F3', transparent: true, opacity: .3 }))));
      const P = pts(res), curve = new T.CatmullRomCurve3(P), seg = P.length * 2, tube = new T.Mesh(new T.TubeGeometry(curve, seg, .8, 7), new T.MeshBasicMaterial({ color: '#FF5722', toneMapped: false }));
      const proj = new T.Line(new T.BufferGeometry().setFromPoints(P), new T.LineDashedMaterial({ color: '#FF5722', dashSize: 7, gapSize: 6, transparent: true, opacity: .75, depthTest: false, toneMapped: false })); proj.computeLineDistances(); proj.visible = false;
      const ball = new T.Mesh(new T.SphereGeometry(1.8, 20, 14), new T.MeshBasicMaterial({ color: '#fff', toneMapped: false }));
      const mark = new T.Mesh(new T.RingGeometry(7, 9, 40), new T.MeshBasicMaterial({ color: '#FF5722', side: T.DoubleSide, transparent: true, opacity: 0, depthTest: false, toneMapped: false })); mark.rotation.x = -Math.PI / 2; mark.position.copy(P[P.length - 1]).y = 1;
      paths.add(tube, proj, ball, mark);
      const len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i - 1] + P[i].distanceTo(P[i - 1]));
      flight = { res, P, len, tube, seg, ball, mark, proj, t: calm ? 99 : -.35, n: tube.geometry.index.count, done: false };
      // Where does it reach the seats? Walk the path against the seating mesh.
      flight.stopAt = () => {
        let stop = P.length - 1; const s = body.userData.s, ray = new T.Raycaster(), d = new T.Vector3();
        const far = P.findIndex(p => Math.hypot(p.x, p.z) > res.fence + 1);
        if (far > 0 && !res.home && res.z <= res.wall) stop = far; // off the wall
        else if (far > 0) { const y = body.userData.rise.scale.y; body.userData.rise.scale.y = 1; body.updateMatrixWorld(true);
          for (let i = far; i < P.length - 1; i++) { d.subVectors(P[i + 1], P[i]); const L = d.length(); ray.set(P[i], d.normalize()); ray.far = L; if (ray.intersectObject(s, true).length) { stop = i + 1; break; } } body.userData.rise.scale.y = y; }
        flight.stop = stop; flight.T = res.hang * stop / (P.length - 1);
      };
      flight.stopAt();
    }
    function step(now) {
      const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
      if (body && grow < 1) grow = Math.min(1, grow + dt / 1.1);
      if (body) { const e = 1 - Math.pow(1 - grow, 3), u = body.userData; u.rise.scale.y = Math.max(.001, e); u.wire.material.opacity = grow < 1 ? Math.sin(grow * Math.PI) * .8 : 0; u.wire.visible = grow < 1; }
      if (flight && grow >= 1) { const f = flight; f.t += dt; const u = clamp(f.t / f.T, 0, 1), i = u * f.stop, k = Math.min(f.P.length - 2, Math.floor(i));
        f.ball.position.lerpVectors(f.P[k], f.P[k + 1], i - k); f.tube.geometry.setDrawRange(0, Math.round(mix(f.len[k], f.len[k + 1], i - k) / f.len[f.len.length - 1] * f.seg) * 42);
        if (u >= 1) { if (!f.done) { f.done = true; f.proj.visible = f.stop < f.P.length - 1; opts.onland && opts.onland(f.res); } f.mark.material.opacity = Math.min(.9, f.mark.material.opacity + dt * 2); }
        if (chase) { const a = f.res.deg * RAD, b = f.ball.position, w = new T.Vector3(b.x - Math.sin(a) * 95 - Math.cos(a) * 48, Math.max(12, b.y + 34), b.z + Math.cos(a) * 95 - Math.sin(a) * 48); cam.position.lerp(w, calm ? 1 : 1 - Math.pow(.02, dt)); ctl.target.lerp(b, calm ? 1 : 1 - Math.pow(.002, dt)); } }
      else if (flight) { flight.tube.geometry.setDrawRange(0, 0); flight.ball.position.copy(flight.P[0]); }
      if (tween) { tween.t = Math.min(1, tween.t + dt / 1.2); const e = tween.t * tween.t * (3 - 2 * tween.t); cam.position.lerpVectors(tween.p, tween.to, e); ctl.target.lerpVectors(tween.q, tween.tgt, e); if (tween.t >= 1) tween = null; }
      ctl.update(); const D = Math.max(900, cam.position.distanceTo(ctl.target)); scene.fog.near = D * 1.15; scene.fog.far = D * 2.5; if (!quiet) r.render(scene, cam);
    }
    ctl.addEventListener('start', () => { tween = null; if (chase) { chase = false; opts.ongrab && opts.ongrab(); } });
    const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; const ro = new ResizeObserver(size); ro.observe(el); size();
    if (!opts.manual) r.setAnimationLoop(step);
    const zoom = f => { tween = null; chase = false; const d = cam.position.clone().sub(ctl.target); cam.position.copy(ctl.target).add(d.setLength(clamp(d.length() * f, 60, 1800))); };
    return { load, show, view, zoom, sign, step, quiet: v => { quiet = v; }, replay() { if (flight) { flight.t = 0; flight.done = false; flight.proj.visible = false; flight.mark.material.opacity = 0; } } };
  };
  root.Ballpark.ring = ring; root.Ballpark.profile = profile; root.Ballpark.measured = measured;
})(window);
