'use strict';
// Figurer og værksted. Læser kun tilstanden fra motion.js og laver tegnelister af den.
(function () {
  const { add, sub, mul, cross, len, norm, mix, mix3, clamp, ss, chain, mm, T, S, RX, RY, RZ, td, tp, alongY } = window.BM;
  const { Mesh } = window.BMR;
  const hex = h => [16, 8, 0].map(s => Math.pow((parseInt(h, 16) >> s & 255) / 255, 2.2));
  const paint = (h, seed = 0, rough = 0.42, wear = 1) => ({ k: 0, c: hex(h), s: [rough, 0.08, 0, wear], p: [seed, 0, 0, 0] });
  const rubber = h => ({ k: 1, c: hex(h), s: [0.78, 0, 0, 0] });
  const metal = (h, r = 0.34) => ({ k: 2, c: hex(h), s: [r, 0.9, 0, 0] });
  const lamp = (h, e) => ({ k: 3, c: hex(h), s: [1, 0, e, 0] });
  const superE = (cx, cy, a, b, n, N = 72, from = 0, to = 1) => Array.from({ length: N }, (_, k) => { const t = mix(from, to, k / (to - from === 1 ? N : N - 1)) * 6.28318, c = Math.cos(t), s = Math.sin(t); return [cx + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), cy + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n)]; });
  const P3 = (pts, z) => pts.map(p => [p[0], p[1], z]);

  function build(R) {
    const M = {}, mk = (n, m) => (M[n] = R.mesh(m)), soft = Mesh.soften;
    const box = (w, h, d, r) => { const k = `b${w},${h},${d},${r}`; return M[k] || mk(k, Mesh.box(w, h, d, r)); };
    const cyl = (a, b, h, r = 0.03) => { const k = `c${a},${b},${h},${r}`; return M[k] || mk(k, Mesh.cyl(a, b, h, r)); };
    const sph = (r, y = 1) => { const k = `s${r},${y}`; return M[k] || mk(k, Mesh.sphere(r, y)); };
    const tor = (a, b) => { const k = `t${a},${b}`; return M[k] || mk(k, Mesh.torus(a, b)); };

    // ---------- materialer ----------
    const O = { main: paint('ea6a1c', 1), deep: paint('b8431a', 2), cream: paint('f1dfba', 3, 0.5), dark: rubber('2b2230'), steel: metal('b9aeb0'), brass: metal('d9a552', 0.3), mag: paint('b3203c', 5, 0.3), mouth: rubber('3a0f1c') };
    const L = { main: paint('127a86', 11, 0.36), deep: paint('0d4f66', 12), mint: paint('93dcc4', 13, 0.45), dark: rubber('1c2140'), steel: metal('a9b6c4'), brass: metal('e0b25c', 0.28) };

    // ---------- orange krop ----------
    mk('oTorso', Mesh.lathe(soft([[0.001, -0.24], [0.40, -0.24], [0.76, 0.08], [0.82, 0.46], [0.68, 0.86], [0.46, 1.02], [0.001, 1.02]], 0.2, false, 8), 56));
    mk('oBand', Mesh.lathe(soft([[0.70, 0.14], [0.825, 0.14], [0.862, 0.40], [0.70, 0.40]], 0.04, false), 56));
    mk('oBumper', Mesh.lathe(soft([[0.40, -0.20], [0.60, -0.20], [0.74, -0.04], [0.70, 0.06], [0.5, 0.06]], 0.06, false), 48));
    mk('oJaw', Mesh.lathe(soft([[0.001, -0.10], [0.36, -0.10], [0.60, 0.10], [0.62, 0.235], [0.54, 0.235], [0.50, 0.12], [0.001, 0.08]], 0.05, false), 48));
    mk('oDome', Mesh.lathe(soft([[0.001, 0.26], [0.62, 0.26], [0.65, 0.46], [0.52, 0.80], [0.26, 0.92], [0.001, 0.93]], 0.12, false, 8), 56));
    mk('oStripe', Mesh.warp(Mesh.box(0.2, 0.05, 0.96, 0.025, 4), p => p));
    const boot = (w, h, l, r, t) => Mesh.warp(Mesh.box(w, h, l, r, 5), p => { const u = clamp(p[2] / l + 0.5, 0, 1); return [p[0] * mix(0.80, 1.08, u), (p[1] + h / 2) * mix(1.18, t, u * u) - h / 2, p[2]]; });
    mk('oBoot', boot(0.46, 0.30, 0.66, 0.12, 0.72)); mk('oSole', boot(0.50, 0.09, 0.70, 0.04, 1)); mk('oToe', boot(0.485, 0.20, 0.25, 0.09, 0.8));
    mk('oThigh', Mesh.cyl(0.15, 0.19, 0.43, 0.06)); mk('oShin', Mesh.cyl(0.085, 0.085, 0.43, 0.02)); mk('oCuff', Mesh.cyl(0.21, 0.165, 0.2, 0.05));
    mk('oUp', Mesh.cyl(0.115, 0.13, 0.42, 0.04)); mk('oFore', Mesh.cyl(0.235, 0.15, 0.40, 0.07));
    // hesteskomagnet, åbning mod +y, polerne slutter i y = 0
    { const a = [[-0.2, -0.13, 0], [-0.2, -0.24, 0]]; for (let k = 0; k <= 18; k++) { const q = Math.PI * (1 + k / 18); a.push([0.2 * Math.cos(q), -0.28 + 0.2 * Math.sin(q), 0]); } a.push([0.2, -0.24, 0], [0.2, -0.13, 0]); mk('mag', Mesh.tube(a, 0.085, false, 18)); }

    // ---------- petroleumsblå krop ----------
    const tri = soft([[-0.16, -0.16], [0.24, -0.16], [0.86, 0.88], [0.74, 1.20], [-0.52, 1.46], [-0.66, 1.18]], 0.16, true, 7);
    mk('tTorso', Mesh.slab(tri, 0.66, 0.17, 7));
    mk('tPlate', Mesh.slab(soft([[-0.03, 0.18], [0.13, 0.18], [0.58, 0.90], [0.50, 1.03], [-0.36, 1.21], [-0.42, 1.10]], 0.08, true), 0.1, 0.04));
    mk('tHead', Mesh.slab(soft([[-0.46, 0.16], [0.36, 0.10], [0.60, 0.32], [0.54, 0.90], [0.10, 1.02], [-0.48, 0.80]], 0.17, true, 7), 0.68, 0.18, 7));
    mk('tVisor', Mesh.slab(soft([[-0.40, 0.33], [0.36, 0.30], [0.50, 0.42], [0.46, 0.82], [0.08, 0.90], [-0.41, 0.72]], 0.13, true), 0.08, 0.035));
    mk('tBoot', boot(0.32, 0.26, 0.74, 0.09, 0.5)); mk('tSole', boot(0.35, 0.07, 0.78, 0.03, 1));
    mk('tThigh', Mesh.cyl(0.095, 0.15, 0.75, 0.05)); mk('tShin', Mesh.cyl(0.155, 0.095, 0.62, 0.05));
    mk('tUp', Mesh.cyl(0.085, 0.11, 0.70, 0.04)); mk('tForeN', Mesh.cyl(0.19, 0.115, 0.62, 0.06)); mk('tForeF', Mesh.cyl(0.125, 0.09, 0.62, 0.05));

    // ---------- statisk scene ----------
    const still = [], put = (mesh, m, mat, noShadow) => still.push({ mesh, m, mat, noShadow });
    const wood = paint('6b4650', 21, 0.62, 0.5), hull = { k: 7, c: hex('2c2138'), c2: hex('443049'), s: [0.6, 0.1, 0, 0] }, iron = metal('5b4c5c', 0.5), ribM = paint('412c44', 22, 0.5, 0.25), brass = metal('b98645', 0.36);
    put(box(26, 0.3, 13.4, 0.04), T(0, -0.15, 0.9), { k: 4, c: hex('46353f'), c2: hex('6f5450'), s: [0.5, 0, 0, 0] });
    { // bagvæg med stor afrundet åbning
      const inner = superE(0.1, 2.95, 5.75, 2.35, 3.4, 96), m = { p: [], n: [], i: [] };
      inner.forEach((p, k) => { const a = k / 96 * 6.28318, o = [0.1 + 15 * Math.cos(a) * 1.2, 2.95 + 15 * Math.sin(a)]; for (const [q, z, n] of [[p, -5.0, [0, 0, 1]], [o, -5.0, [0, 0, 1]], [p, -5.5, [(0.1 - p[0]) / 6, (2.95 - p[1]) / 3, 0.2]], [p, -5.0, [(0.1 - p[0]) / 6, (2.95 - p[1]) / 3, 0.2]]]) { m.p.push(q[0], q[1], z); m.n.push(...norm(n)); } });
      for (let k = 0; k < 96; k++) { const a = k * 4, b = (k + 1) % 96 * 4; m.i.push(a, a + 1, b, b, a + 1, b + 1, a + 2, a + 3, b + 2, b + 2, a + 3, b + 3); }
      put(R.mesh(m), T(0, 0, 0), hull);
      put(R.mesh(Mesh.tube(P3(inner, -4.95), 0.15, true, 12)), T(0, 0, 0), ribM); put(R.mesh(Mesh.tube(P3(superE(0.1, 2.95, 5.53, 2.13, 3.4, 96), -5.02), 0.05, true, 8)), T(0, 0, 0), brass);
    }
    const arch = (a, b, z, r, mat, n = 2.7) => put(R.mesh(Mesh.tube(P3(superE(0, -0.2, a, b, n, 60, 0, 0.5), z), r, false, 12)), T(0, 0, 0), mat, true);
    arch(7.0, 6.15, -2.9, 0.2, ribM); arch(6.72, 5.87, -2.9, 0.06, brass); arch(7.6, 6.9, -4.2, 0.22, ribM);
    // forgrundsramme: mørk spant, der former billedet
    put(R.mesh(Mesh.tube(P3(superE(0.05, 2.66, 4.08, 2.5, 3.6, 96), 4.2), 0.17, true, 14)), T(0, 0, 0), paint('1f1626', 25, 0.6, 0), true);
    for (const s of [-1, 1]) put(box(0.4, 10, 14, 0.05), T(s * 8.6, 4, 0), hull, true);
    // rækværk
    for (const [y, r] of [[1.12, 0.055], [0.72, 0.03]]) put(cyl(r, r, 11.4, 0.01), chain(T(0.1, y, -4.7), RZ(Math.PI / 2)), y > 1 ? brass : iron);
    for (let k = -4; k <= 4; k++) put(cyl(0.04, 0.035, 1.12, 0.01), T(0.1 + k * 1.35, 0.56, -4.7), iron);
    // arbejdsbord til venstre
    put(box(2.3, 0.14, 0.95, 0.04), T(-6.2, 1.12, -3.5), wood); for (const x of [-7.2, -5.2]) put(box(0.16, 1.05, 0.75, 0.04), T(x, 0.53, -3.5), wood);
    put(box(1.5, 0.42, 0.7, 0.05), T(-6.2, 0.80, -3.5), paint('4d5a6e', 31, 0.5)); for (const x of [-6.55, -5.85]) put(cyl(0.05, 0.05, 0.06, 0.015), chain(T(x, 0.80, -3.12), RX(1.57)), brass);
    put(box(0.6, 0.34, 0.36, 0.05), T(-6.55, 1.36, -3.55), paint('8c3b3a', 32)); put(tor(0.12, 0.022), chain(T(-6.55, 1.54, -3.55), RX(1.57)), iron);
    put(cyl(0.13, 0.13, 0.32, 0.04), T(-5.8, 1.35, -3.6), metal('8a9aa2', 0.2)); put(cyl(0.10, 0.10, 0.22, 0.03), T(-5.5, 1.30, -3.4), brass);
    // tandhjul på væggen
    { const gear = (r, n) => { const p = []; for (let k = 0; k < n; k++) for (const [da, rr] of [[0, r], [0.28, r], [0.36, r * 1.14], [0.64, r * 1.14]]) { const a = (k + da) / n * 6.28318; p.push([rr * Math.cos(a), rr * Math.sin(a)]); } return Mesh.slab(p, 0.14, 0.02, 2); };
      put(R.mesh(gear(0.62, 14)), chain(T(-6.75, 3.0, -4.8), RZ(0.1)), brass); put(R.mesh(gear(0.36, 9)), T(-7.1, 4.0, -4.8), iron); for (const [x, y, r] of [[-6.75, 3.0, 0.2], [-7.1, 4.0, 0.12]]) put(cyl(r, r, 0.3, 0.04), chain(T(x, y, -4.75), RX(1.57)), ribM); }
    // kedel til højre
    const tank = paint('5b6076', 41, 0.45, 0.9), BX = 6.45, BZ = -3.3;
    put(R.mesh(Mesh.lathe(soft([[0.001, 0.2], [0.72, 0.2], [0.80, 0.5], [0.80, 2.3], [0.62, 2.75], [0.2, 2.95], [0.001, 2.95]], 0.18, false, 7), 48)), T(BX, 0, BZ), tank);
    for (const y of [0.62, 1.42, 2.22]) put(tor(0.81, 0.045), T(BX, y, BZ), brass); put(cyl(0.62, 0.7, 0.3, 0.05), T(BX, 0.12, BZ), iron);
    put(cyl(0.24, 0.24, 0.12, 0.03), chain(T(BX - 0.3, 1.82, BZ + 0.76), RY(-0.35), RX(1.57)), brass); put(cyl(0.19, 0.19, 0.02, 0.005), chain(T(BX - 0.32, 1.82, BZ + 0.83), RY(-0.35), RX(1.57)), lamp('ffd9a0', 0.75)); put(box(0.02, 0.15, 0.02, 0.005), chain(T(BX - 0.32, 1.86, BZ + 0.86), RZ(-0.6)), iron);
    put(R.mesh(Mesh.tube([[BX, 2.9, BZ], [BX, 3.6, BZ], [BX - 0.05, 3.95, BZ], [BX - 0.3, 4.15, BZ], [BX - 0.6, 4.2, BZ - 0.3], [BX - 0.7, 4.2, -5]].flatMap((p, k, a) => k < a.length - 1 ? [p, mix3(p, a[k + 1], 0.5)] : [p]), 0.13, false, 14)), T(0, 0, 0), brass);
    put(tor(0.26, 0.04), chain(T(BX - 0.45, 1.02, BZ + 0.86), RY(-0.4), RX(1.57)), paint('a8392f', 42)); for (const a of [0, 1.05, 2.1]) put(cyl(0.02, 0.02, 0.5, 0.005), chain(T(BX - 0.45, 1.02, BZ + 0.86), RY(-0.4), RZ(a)), iron);
    // kasser og rebrulle, uden for spillepladsen
    put(box(0.85, 0.72, 0.8, 0.05), chain(T(-5.55, 0.36, -2.3), RY(0.3)), paint('7c5a50', 51, 0.7, 0.4)); put(box(0.9, 0.1, 0.84, 0.03), chain(T(-5.55, 0.70, -2.3), RY(0.3)), wood); put(box(0.55, 0.42, 0.5, 0.04), chain(T(-5.6, 0.96, -2.35), RY(-0.2)), paint('55707a', 52, 0.6));
    for (let k = 0; k < 4; k++) put(tor(0.36 - 0.015 * k, 0.065), T(5.15, 0.07 + k * 0.115, -2.6), rubber('9a7a5c'));
    // løbekat med kæde og krog
    put(box(13, 0.16, 0.22, 0.04), T(0, 5.62, -2.2), iron, true); put(box(0.6, 0.32, 0.42, 0.06), T(-4.75, 5.42, -2.2), paint('c98a35', 61)); for (let k = 0; k < 9; k++) put(tor(0.05, 0.016), chain(T(-4.75, 5.2 - k * 0.095, -2.2), RY(k % 2 * 1.57), RX(1.57)), iron);
    put(R.mesh(Mesh.tube(Array.from({ length: 16 }, (_, k) => { const a = 1.57 - k / 15 * 4.3; return [0.13 * Math.cos(a), -0.13 + 0.13 * Math.sin(a), 0]; }), 0.035, false, 10)), T(-4.75, 4.36, -2.2), brass);
    // lamper
    for (const [x, y] of [[-2.7, 4.98], [2.05, 5.05], [5.0, 4.7]]) { put(cyl(0.012, 0.012, 1.2, 0.003), T(x, y + 0.8, -2.6), iron, true); put(R.mesh(Mesh.lathe(soft([[0.05, 0.28], [0.09, 0.22], [0.30, 0.02], [0.32, 0], [0.28, 0.01], [0.05, 0.2]], 0.02, false), 32)), T(x, y, -2.6), paint('3f6a68', 71)); put(sph(0.1), T(x, y + 0.03, -2.6), lamp('ffc27a', 3.2), true); }
    // fjerne luftskibe
    for (const [x, y, z, s, h] of [[-13, 8.2, -44, 1.5, 'a8566a'], [8.5, 9.6, -70, 1.4, '6d5f8e']]) { const b = chain(T(x, y, z), RY(0.35), S(s, s, s)); put(sph(2.2, 0.42), chain(b, S(1.35, 1, 0.55)), paint(h, 81, 0.6, 0), true); put(box(1.3, 0.35, 0.5, 0.14), chain(b, T(0, -1.25, 0)), paint('5a4048', 82, 0.6, 0), true); put(box(0.9, 1.3, 0.08, 0.03), chain(b, T(-2.7, 0.1, 0)), paint(h, 83, 0.6, 0), true); }

    // ---------- pr. frame ----------
    const items = []; const D = (mesh, m, mat, noShadow) => items.push({ mesh: typeof mesh === 'string' ? M[mesh] : mesh, m, mat, noShadow });
    // cylinder centreret om 0 lægges mellem to punkter; u0..u1 er brøkdele af længden
    const limb = (mesh, h, a, b, ref, mat, u0 = 0, u1 = 1) => { const d = sub(b, a); D(mesh, mm(alongY(add(a, mul(d, (u0 + u1) / 2)), d, ref), S(1, len(d) * (u1 - u0) / h, 1)), mat); };
    const eye = (m, r, b, mat, tilt, pupil, iris) => D(sph(r), m, { k: 5, c: mat.c, c2: b.gaze, s: [0.12, 0, 0, 0], p: [b.lid, tilt, Math.max(0, b.mouth) * 0.0 + Math.max(0, -b.brow) * 0.35, pupil], iris: hex(iris) });

    function hand(arm, sgn, mat, joint, k, thin) {
      const h = chain(arm.hand, S(k, k, k)), g = arm.grip;
      D(cyl(0.1, 0.1, 0.1, 0.03), chain(h, T(0, -0.02, 0)), joint); D(box(0.31, 0.24, 0.17, 0.07), chain(h, T(0, 0.12, 0)), mat);
      const w = thin ? 0.075 : 0.092, l = thin ? 0.17 : 0.145;
      for (const [x, sp] of [[-0.105, -0.14], [0, 0], [0.105, 0.14]]) {
        const f = chain(h, T(x, 0.23, 0.015), RZ(-sp * (1 - clamp(g, 0, 1))), RX(-0.12 + 1.15 * g)); D(box(w, l + 0.03, w * 1.1, 0.035), chain(f, T(0, l / 2, 0)), mat);
        const f2 = chain(f, T(0, l, 0), RX(0.1 + 1.25 * g)); D(sph(w * 0.5), f2, joint); D(box(w * 0.95, l, w, 0.035), chain(f2, T(0, l / 2, 0)), mat);
      }
      const th = chain(h, T(-sgn * 0.15, 0.08, 0.05), RZ(sgn * (1.0 - 0.45 * g)), RX(0.35 + 0.8 * g)); D(box(w * 1.1, l + 0.04, w * 1.1, 0.04), chain(th, T(0, l / 2, 0)), mat); D(box(w, l * 0.8, w, 0.035), chain(th, T(0, l, 0), RX(0.3 + 0.7 * g), T(0, l * 0.4, 0)), mat);
    }

    function orange(s) {
      const b = s.orange, C = b.chest, fwd = td(RY(b.yaw), [0, 0, 1]);
      D('oTorso', C, O.main); D('oBand', C, O.cream); D('oBumper', C, O.dark);
      const f = chain(C, T(0, 0.52, 0.76), RX(1.5)); D(cyl(0.27, 0.27, 0.16, 0.04), f, O.steel); D(cyl(0.2, 0.2, 0.19, 0.03), f, O.deep); D(cyl(0.1, 0.1, 0.23, 0.04), f, lamp('ffb648', 1.1 + 0.7 * ss(0, 1, s.t) * (0.5 + 0.5 * Math.sin(s.t * 5))));
      for (let k = 0; k < 6; k++) { const a = k * 1.0472; D(sph(0.022), chain(f, T(0.235 * Math.cos(a), 0.09, 0.235 * Math.sin(a))), O.dark); }
      D(box(0.74, 0.62, 0.34, 0.1), chain(C, T(0, 0.48, -0.82)), O.deep); for (const x of [-0.2, 0.2]) { D(cyl(0.075, 0.075, 0.5, 0.02), chain(C, T(x, 0.93, -0.86), RX(-0.18)), O.steel); D(cyl(0.1, 0.1, 0.08, 0.02), chain(C, T(x, 1.16, -0.90), RX(-0.18)), O.dark); }
      D(tor(0.47, 0.075), chain(C, T(0, 1.02, 0.02)), O.dark);
      for (const q of ['N', 'F']) {
        const sgn = q === 'N' ? -1 : 1, l = b.legs[q], a = b.arms[q], out = td(b.rot, [sgn, 0, 0]);
        // ben med synlig fjeder i skinnebenet
        D(sph(0.17), T(...l.a), O.dark); limb('oThigh', 0.43, l.mid, l.a, fwd, O.main, 0.05, 0.95); D(sph(0.145), T(...l.mid), O.steel); D(cyl(0.1, 0.1, 0.33, 0.03), mm(alongY(l.mid, cross(fwd, [0, 1, 0]), fwd), S(1, 1, 1)), O.brass);
        limb('oShin', 0.43, l.end, l.mid, fwd, O.steel); const sd = sub(l.mid, l.end); for (let k = 0; k < 5; k++) D(tor(0.135, 0.03), alongY(add(l.end, mul(sd, 0.22 + k * 0.128 * (1 + (b.squash - 1) * 0.8))), sd, fwd), O.dark);
        const ft = b.feet[q].m; limb('oCuff', 0.2, l.end, add(l.end, mul(norm(add(norm(sd), td(ft, [0, 1, 0]))), 0.19)), fwd, O.cream, -0.25, 0.8); D('oBoot', chain(ft, T(0, 0, 0.1)), O.main); D('oSole', chain(ft, T(0, -0.125, 0.1)), O.dark); D('oToe', chain(ft, T(0, -0.035, 0.33)), O.cream);
        // arme
        D(sph(0.21), T(...a.a), O.dark); D(sph(0.255, 0.82), chain(T(...add(a.a, mul(out, 0.03))), b.rot, RZ(-sgn * 0.5), T(0, 0.05, 0)), O.main);
        limb('oUp', 0.42, a.mid, a.a, fwd, O.steel, 0, 0.9); D(tor(0.125, 0.035), alongY(mix3(a.mid, a.a, 0.38), sub(a.a, a.mid), fwd), O.dark); D(tor(0.125, 0.035), alongY(mix3(a.mid, a.a, 0.55), sub(a.a, a.mid), fwd), O.dark);
        D(sph(0.15), T(...a.mid), O.brass); limb('oFore', 0.40, a.end, a.mid, fwd, O.main, 0.06, 0.82); limb(cyl(0.245, 0.245, 0.09), 0.09, a.end, a.mid, fwd, O.cream, 0.1, 0.27);
        hand(a, sgn, O.cream, O.dark, 1.12);
      }
      // hoved: kæbeskål og hængslet kuppel
      const H = b.head, top = chain(H, T(0, 0.24, -0.46), RX(-Math.max(0, b.mouth) * 0.52), T(0, -0.24, 0.46));
      D('oJaw', H, O.cream); D(cyl(0.5, 0.5, 0.05, 0.02), chain(H, T(0, 0.16, 0)), O.mouth); D(sph(0.22, 0.3), chain(H, T(0, 0.17, 0.2)), paint('c8485a', 6, 0.35, 0)); D('oDome', top, O.main); D(cyl(0.56, 0.56, 0.03, 0.01), chain(top, T(0, 0.25, 0)), O.mouth);
      for (const x of [-1, 1]) {
        const e = chain(top, T(x * 0.265, 0.60, 0.43)); D(tor(0.24, 0.05), chain(e, T(0, 0, 0.015), RX(1.57)), O.dark); eye(e, 0.25, b, O.deep, x * b.brow * 0.25, 0.27 - 0.1 * Math.max(0, b.brow), 'e8932a');
        D(box(0.42, 0.11, 0.2, 0.05), chain(top, T(x * 0.28, 0.90 + 0.08 * b.brow, 0.44), RX(-0.35), RZ(x * (0.06 - 0.36 * b.brow) * -1)), O.dark);
        D(cyl(0.2, 0.2, 0.14, 0.04), chain(top, T(x * 0.65, 0.50, -0.05), RZ(1.57)), O.cream); D(cyl(0.12, 0.12, 0.2, 0.03), chain(top, T(x * 0.66, 0.50, -0.05), RZ(1.57)), O.steel);
      }
      antenna(chain(top, T(0.0, 0.92, -0.12)), b, 0.42, 5, O.steel, lamp('ff7a2a', 1.7), 0.085);
      magnet(s, b);
    }
    // antennen bøjer efter kroppens fart
    function antenna(m, b, L, n, mat, bulb, r) {
      const base = tp(m, [0, 0, 0]), up = norm(td(m, [0, 1, 0])), l = b.lag, k = Math.min(1, 0.55 / (len(l) + 1e-4)); let p = base;
      for (let i = 1; i <= n; i++) { const u = i / n, q = add(add(base, mul(up, L * u)), mul(l, k * 0.9 * u * u)); limb(cyl(0.022, 0.022, 0.1, 0.004), 0.1, p, q, [0, 0, 1], mat); p = q; }
      D(sph(r), T(...p), bulb);
    }
    function magnet(s, b) {
      const g = s.magnet, a = b.arms.N, dir = g.dir, m = alongY(g.pos, dir, mix3(td(a.hand, [0, 0, 1]), [0.25, 0.1, 1], g.out)); // dokket ligger den fladt på håndryggen
      D(box(0.24, 0.13, 0.24, 0.04), chain(a.hand, T(0, -0.14, -0.2)), O.steel); // holder på underarmen
      D('mag', m, O.mag); for (const x of [-0.2, 0.2]) D(cyl(0.092, 0.092, 0.14, 0.02), chain(m, T(x, -0.07, 0)), O.steel); D(cyl(0.11, 0.13, 0.12, 0.03), chain(m, T(0, -0.55, 0)), O.brass);
      if (g.out < 0.03) return;
      const p0 = tp(a.hand, [0, -0.14, -0.2]), p3 = tp(m, [0, -0.6, 0]), d = len(sub(p3, p0)), ad = norm(sub(a.end, a.mid)), slack = Math.max(0, 1.15 - d) * g.out;
      const wob = s.t > 3.84 ? Math.exp(-(s.t - 3.84) * 4) * 0.16 * Math.sin(s.t * 46) : 0, taut = g.attached && s.t > 4.4 ? 0.022 * Math.sin(s.t * 70) : 0;
      const p1 = add(add(p0, mul(ad, 0.35 * d + 0.1 * g.out)), [0, -slack * 0.7 + wob + taut, 0]), p2 = add(sub(p3, mul(dir, 0.35 * d)), [0, -slack * 0.7 - wob - taut, slack * 0.3]);
      const at = u => { const q = 1 - u; const c = add(add(mul(p0, q * q * q), mul(p1, 3 * q * q * u)), add(mul(p2, 3 * q * u * u), mul(p3, u * u * u))); return [c[0], Math.max(0.118, c[1]), c[2]]; }; // slapt kabel ligger på dækket
      const N = 30, thin = clamp(1.12 - d * 0.10, 0.6, 1.1);
      for (let i = 0; i < N; i++) { const p = at(i / N), q = at((i + 1) / N), v = sub(q, p); D(cyl(0.05, 0.05, 0.1, 0.004), mm(alongY(mul(add(p, q), 0.5), v, [0, 0, 1]), S(thin, len(v) / 0.1 * 1.15, thin)), O.dark); D(cyl(0.105, 0.105, 0.055, 0.02), mm(alongY(mul(add(p, q), 0.5), v, [0, 0, 1]), S(thin, 1, thin)), i % 5 === 2 ? O.cream : O.steel); }
    }

    function teal(s) {
      const b = s.teal, C = b.chest, fwd = td(RY(b.yaw), [0, 0, 1]);
      D('tTorso', C, L.main); D('tPlate', chain(C, T(0.02, 0, 0.33)), L.mint); D(cyl(0.12, 0.12, 0.1, 0.03), chain(C, T(0.13, 0.80, 0.40), RX(1.57)), L.brass); D(cyl(0.075, 0.075, 0.13, 0.03), chain(C, T(0.13, 0.80, 0.40), RX(1.57)), lamp('8fffe0', 0.9));
      for (const y of [0.42, 0.52]) D(box(0.2, 0.04, 0.05, 0.015), chain(C, T(0.07, y, 0.39)), L.dark);
      D(box(0.2, 1.0, 0.16, 0.06), chain(C, T(0.03, 0.72, -0.36)), L.deep); D(sph(0.2), T(...tp(C, [0.04, -0.16, 0])), L.dark); D(box(0.56, 0.2, 0.36, 0.08), chain(b.hips, T(0, -0.02, 0)), L.deep);
      for (const q of ['N', 'F']) {
        const sgn = q === 'N' ? 1 : -1, l = b.legs[q], a = b.arms[q], out = td(b.rot, [sgn, 0, 0]), near = q === 'N';
        D(sph(0.14), T(...l.a), L.dark); limb('tThigh', 0.75, l.mid, l.a, fwd, L.main, 0.03, 0.97); limb('tShin', 0.62, l.end, l.mid, fwd, L.deep, 0.04, 0.94);
        D(cyl(0.135, 0.135, 0.24, 0.04), alongY(l.mid, cross(fwd, [0, 1, 0]), fwd), L.dark); D(cyl(0.085, 0.085, 0.28, 0.02), alongY(l.mid, cross(fwd, [0, 1, 0]), fwd), L.brass);
        limb(tor(0.145, 0.026), 0.05, l.end, l.mid, fwd, L.mint, 0.26, 0.33);
        const ft = b.feet[q].m; D(sph(0.12), T(...l.end), L.dark); D('tBoot', chain(ft, T(0, -0.02, 0.13)), L.main); D('tSole', chain(ft, T(0, -0.125, 0.13)), L.dark); D(box(0.2, 0.05, 0.2, 0.02), chain(ft, T(0, 0.0, 0.32), RX(0.24)), L.mint);
        D(sph(near ? 0.21 : 0.16), T(...a.a), L.dark); D(sph(near ? 0.33 : 0.2, 0.72), chain(T(...add(a.a, mul(out, 0.02))), b.rot, RZ(-sgn * 0.55), T(0, near ? 0.09 : 0.05, 0)), near ? L.mint : L.main);
        limb('tUp', 0.70, a.mid, a.a, fwd, L.main, 0, 0.92); D(sph(0.125), T(...a.mid), L.brass); limb(near ? 'tForeN' : 'tForeF', 0.62, a.end, a.mid, fwd, near ? L.deep : L.main, 0.05, 0.9); if (near) limb(cyl(0.2, 0.2, 0.09), 0.09, a.end, a.mid, fwd, L.brass, 0.12, 0.23);
        hand(a, sgn, near ? L.mint : L.steel, L.dark, 1.08, true);
      }
      const H = b.head; for (let k = 0; k < 4; k++) D(tor(0.12, 0.035), chain(C, T(-0.1, 1.36 + k * 0.06, 0.03)), L.dark);
      D('tHead', H, L.main); D('tVisor', chain(H, T(0, 0, 0.335)), L.deep);
      for (const [x, y, r, i] of [[0.215, 0.60, 0.265, 0], [-0.245, 0.55, 0.18, 1]]) {
        const e = chain(H, T(x, y, 0.33)); D(tor(r * 0.97, 0.042), chain(e, T(0, 0, 0.02), RX(1.57)), i ? L.dark : L.brass); eye(e, r, b, L.mint, (i ? -1 : 1) * b.brow * 0.1, 0.25 - 0.06 * Math.max(0, b.brow), '1f9f9a');
      }
      D(box(0.60, 0.085, 0.16, 0.035), chain(H, T(0.22, 0.93 + 0.055 * b.brow, 0.40), RZ(-0.10 - 0.12 * b.brow)), L.dark); D(box(0.38, 0.07, 0.14, 0.03), chain(H, T(-0.27, 0.80 + 0.03 * b.brow, 0.40), RZ(0.12 + 0.14 * b.brow)), L.dark);
      // mund: en bøjelig gummiliste
      { const o = Math.max(0, -b.mouth), pt = u => [0.02 + (u - 0.5) * (0.42 - 0.24 * o), 0.225 + (b.mouth > 0 ? b.mouth : b.mouth * 0.1) * 0.16 * (Math.pow(2 * u - 1, 2) - 0.45) + (u - 0.5) * 0.06 * Math.max(0, b.mouth), 0.355];
        for (let i = 0; i < 9; i++) limb(cyl(0.024, 0.024, 0.06, 0.008), 0.06, tp(H, pt(i / 9)), tp(H, pt((i + 1) / 9)), fwd, L.mint, -0.15, 1.15);
        if (o > 0.1) D(sph(0.09), chain(H, T(0.02, 0.20, 0.33), S(1, o * 0.95, 0.6)), O.mouth); }
      D(cyl(0.13, 0.13, 0.1, 0.03), chain(H, T(0.60, 0.58, 0), RZ(1.57)), L.brass);
      antenna(chain(H, T(-0.30, 0.84, -0.08), RZ(0.12)), b, 0.62, 7, L.steel, lamp('7dffe0', 1.5), 0.06);
    }

    const ringM = metal('efe2c0', 0.22);
    function frame(s) {
      items.length = 0; for (const i of still) items.push(i);
      orange(s); teal(s);
      const c = s.core; D(sph(c.r), T(...c.pos), { k: 8, c: [1, 1, 1], s: [1, 0, 1, 0] }, false);
      if (c.holder !== 'teal') { D(tor(0.345, 0.024), chain(T(...c.pos), RY(c.spin), RX(1.1 + 0.4 * Math.sin(c.spin * 0.7))), ringM); D(tor(0.40, 0.018), chain(T(...c.pos), RX(c.spin * 0.8), RZ(1.2)), ringM); }
      else { const u = ss(0, 0.25, s.t - (s.variant === 'A' ? 8.2 : 8.05)); D(tor(mixR(u, 0), 0.024), chain(T(...c.pos), RX(1.57)), ringM); }
      for (const p of s.puffs) D(sph(1, 0.8), chain(T(p[0], p[1], p[2]), S(p[3], p[3], p[3])), { k: 1, c: hex('cbb3aa'), s: [1, 0, 0, 0] }, true);
      for (const [a, b] of s.scuffs) { const d = [b[0] - a[0], 0, b[1] - a[1]], l = len(d); if (l > 0.03) D(box(0.15, 0.004, 1, 0.002), chain(T((a[0] + b[0]) / 2, 0.003, (a[1] + b[1]) / 2 + 0.05), RY(Math.atan2(d[0], d[2])), S(1, 1, l)), rubber('3a2b36'), true); }
      const blobs = []; for (const b of [s.orange, s.teal]) { for (const q of ['N', 'F']) { const f = b.feet[q].m, p = tp(f, [0, 0, 0.1]); blobs.push(p[0], p[2], Math.max(0, b.feet[q].height), 0.44); } blobs.push(b.p[0], b.p[2], Math.max(0, b.p[1] - 0.25) * 0.8, b.who === 'orange' ? 0.95 : 0.8); } while (blobs.length < 32) blobs.push(99, 99, 0, 1);
      return { items, view: { eye: [0.15, 3.05, 12.9], at: [0.15, 2.16, 0], fov: 0.505, core: c.pos, glow: c.glow, t: s.t, blobs } };
    }
    const mixR = () => 0.29;
    // robotterne alene, til andre scener med samme renderer
    frame.kit = { items, M, mk, D, box, cyl, sph, tor, limb, eye, hand, antenna, orange, teal, paint, rubber, metal, lamp, hex, superE };
    return frame;
  }
  window.BMS = { build };
})();
