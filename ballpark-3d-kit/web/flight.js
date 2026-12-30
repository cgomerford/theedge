// flight.js — batted-ball physics. No DOM, no Three.js, so it runs in the browser, a cron or a test.
// Units: feet, seconds. Axes: x = toward right field, y = toward centre field, z = up. Home plate = 0,0.
(function (root) {
  const G = 32.174, DT = 1 / 240, LIFT = 0.18;
  const K0 = 0.005383;                       // rho*A/(2m) for a baseball in sea-level air, per foot
  const air = elev => Math.exp(-elev / 27500); // air density relative to sea level

  // Statcast hc_x / hc_y -> spray angle in degrees. -45 = left-field line, +45 = right-field line.
  // The coordinates are only good to a few degrees and can put a fair ball past the pole, so stay inside it.
  const spray = (hcx, hcy) => Math.max(-44.5, Math.min(44.5, Math.atan2(hcx - 125.42, 198.27 - hcy) * 180 / Math.PI));

  // Path in the vertical plane of the hit: [t, distance, height] down to field level.
  function path(ev, la, z0, cd, elev) {
    const v = ev * 1.46667, a = la * Math.PI / 180, k = K0 * air(elev);
    let s = 0, z = z0, vs = v * Math.cos(a), vz = v * Math.sin(a), t = 0;
    const out = [[0, 0, z0]];
    while (z > 0 && t < 12) {
      const sp = Math.hypot(vs, vz);
      const ds = k * sp * (-cd * vs - LIFT * vz), dz = k * sp * (-cd * vz + LIFT * vs) - G;
      const ms = vs + ds * DT / 2, mz = vz + dz * DT / 2, m = Math.hypot(ms, mz);
      vs += k * m * (-cd * ms - LIFT * mz) * DT;
      vz += (k * m * (-cd * mz + LIFT * ms) - G) * DT;
      s += ms * DT; z += mz * DT; t += DT;
      out.push([t, s, z]);
    }
    const p = out[out.length - 2], q = out[out.length - 1], f = p[2] / (p[2] - q[2]);
    out[out.length - 1] = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, 0];
    return out;
  }
  const carry = p => p[p.length - 1][1];

  // Statcast's CSV has no path, only exit speed, launch angle and projected distance.
  // Solve for the drag that makes the modelled ball land exactly at that distance.
  function fitDrag(h, elev) {
    let lo = 0.05, hi = 1.2;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      carry(path(h.ev, h.la, h.z0, mid, elev)) > h.dist ? lo = mid : hi = mid;
    }
    return (lo + hi) / 2;
  }

  const lerp = (a, b, t) => a + (b - a) * t;
  // Fence distance at a spray angle (wall = 91 values, one per degree).
  function fence(park, deg) {
    const x = Math.max(0, Math.min(90, deg + 45)), i = Math.min(89, Math.floor(x));
    return lerp(park.wall[i], park.wall[i + 1], x - i);
  }
  // Fence height: Savant gives five measured points, so each covers its zone with a short step between.
  function fenceHeight(park, deg) {
    const x = Math.max(0, Math.min(4, (deg + 45) / 22.5)), i = Math.min(3, Math.floor(x)), f = x - i;
    return lerp(park.height[i], park.height[i + 1], Math.max(0, Math.min(1, (f - 0.45) / 0.1)));
  }
  // Does this hit leave this park? Same drag, that park's air and fence.
  function test(h, park, cd) {
    const deg = spray(h.hcx, h.hcy), p = path(h.ev, h.la, h.z0, cd, park.elev), d = fence(park, deg), wall = fenceHeight(park, deg);
    let z = null;
    for (let i = 1; i < p.length; i++) if (p[i][1] >= d) {
      z = lerp(p[i - 1][2], p[i][2], (d - p[i - 1][1]) / (p[i][1] - p[i - 1][1])); break;
    }
    return { path: p, deg, fence: d, wall, z, carry: carry(p), out: z !== null && z > wall,
      apex: Math.max(...p.map(q => q[2])), hang: p[p.length - 1][0] };
  }
  root.Flight = { spray, path, fitDrag, fence, fenceHeight, test, air };
})(typeof window === 'undefined' ? globalThis : window);
