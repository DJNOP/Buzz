'use strict';
// Geometrikontrol på de rigtige, transformerede trekantsnet, uden browser og uden pakker.
//   node prototypes/robot-motion/tests/geometry.cjs [mappe] [--hz=120] [--json=fil]
// Dæk: laveste hjørnepunkt i alle robotdele. Arme: tætte prøver af arm, hånd, magnet og kabel mod
// afstandsfeltet for krop og hoved (egen og modstanderens). Exit 1, hvis en grænse er overskredet.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto'), vm = require('node:vm');

// ---------- grænser i sceneenheder (en halv robotkrop = 1; sålerne er 0,08–0,11 tykke) ----------
const LIMIT = {
  floor: 0.002,   // regnefejl og facettering; under en halv pixel i 1920 × 1080
  arm: 0.012,     // afstandsfeltets og facetternes fejl plus let berøring
  joint: 0.05,    // kun overarmens rod mod egen krop, hvor den bevidst sidder i skulderskålen
  slip: 0.004     // kontaktpunkt på en plantet fod pr. 1/120 s
};

function load(dir) {
  global.window = global;
  for (const n of ['motion', 'render', 'scene']) {
    const f = path.join(dir, n + '.js');
    vm.runInThisContext(fs.readFileSync(f, 'utf8').replace('R.mesh(m))', 'R.mesh(m, n))'), { filename: f });
  }
  return { BM: global.BM, frame: global.BMS.build({ mesh: (m, name) => ({ ...m, name }) }) };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]);
const at = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
function inverse(m) {
  const u = m.slice(0, 3), v = m.slice(4, 7), w = m.slice(8, 11), p = m.slice(12, 15), d = dot(cross(u, v), w), k = a => a.map(x => x / d);
  const a = k(cross(v, w)), b = k(cross(w, u)), c = k(cross(u, v));
  return [a[0], b[0], c[0], 0, a[1], b[1], c[1], 0, a[2], b[2], c[2], 0, -dot(a, p), -dot(b, p), -dot(c, p), 1];
}

// punkt-trekant-afstand og vindingstal: eksakt afstand med fortegn til et net
function near(p, a, ab, ac) {
  const ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap), AA = dot(ab, ab), BB = dot(ac, ac), AB = dot(ab, ac), det = AA * BB - AB * AB;
  let u = 0, v = 0;
  if (det > 1e-16) { u = (BB * d1 - AB * d2) / det; v = (AA * d2 - AB * d1) / det; }
  if (det <= 1e-16 || u < 0 || v < 0 || u + v > 1) {
    const c = [[Math.min(1, Math.max(0, d1 / (AA || 1))), 0], [0, Math.min(1, Math.max(0, d2 / (BB || 1)))]], e = AA + BB - 2 * AB, s = Math.min(1, Math.max(0, (AA - AB - d1 + d2) / (e || 1)));
    c.push([1 - s, s]); let best = Infinity;
    for (const [x, y] of c) { const q = Math.hypot(ap[0] - ab[0] * x - ac[0] * y, ap[1] - ab[1] * x - ac[1] * y, ap[2] - ab[2] * x - ac[2] * y); if (q < best) best = q; }
    return best;
  }
  return Math.hypot(ap[0] - ab[0] * u - ac[0] * v, ap[1] - ab[1] * u - ac[1] * v, ap[2] - ab[2] * u - ac[2] * v);
}
// overarmen må kun nå ind i sin egen krop ved skulderen; mod ben, hoved og modstander gælder armgrænsen
const armLimit = key => / up > krop$/.test(key) ? LIMIT.joint : LIMIT.arm;
const V = (m, k) => [m.p[k * 3], m.p[k * 3 + 1], m.p[k * 3 + 2]];
const tris = m => m.tris ||= Array.from({ length: m.i.length / 3 }, (_, k) => { const a = V(m, m.i[k * 3]), b = V(m, m.i[k * 3 + 1]), c = V(m, m.i[k * 3 + 2]); const q = a.map((x, n) => (x + b[n] + c[n]) / 3); return [a, sub(b, a), sub(c, a), b, c, q, Math.max(len(sub(a, q)), len(sub(b, q)), len(sub(c, q)))]; }).filter(t => len(cross(t[1], t[2])) > 1e-12);
function signed(mesh, p) {
  let d = Infinity, w = 0; const T = tris(mesh), [px, py, pz] = p;
  for (let k = 0; k < T.length; k++) {
    const [a, , , b, c, m, r] = T[k], gap = Math.hypot(m[0] - px, m[1] - py, m[2] - pz) - r;
    if (gap < d) d = Math.min(d, near(p, a, T[k][1], T[k][2]));
    const ax = a[0] - px, ay = a[1] - py, az = a[2] - pz, bx = b[0] - px, by = b[1] - py, bz = b[2] - pz, cx = c[0] - px, cy = c[1] - py, cz = c[2] - pz;
    const la = Math.sqrt(ax * ax + ay * ay + az * az), lb = Math.sqrt(bx * bx + by * by + bz * bz), lc = Math.sqrt(cx * cx + cy * cy + cz * cz);
    w += Math.atan2(ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx), la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb);
  }
  return Math.abs(w) > Math.PI ? -d : d; // w = 2π inde i et lukket net
}
// afstandsfelt i gitter: hurtig screening; de værste fund efterregnes med signed()
function field(mesh) {
  if (mesh.field) return mesh.field;
  const lo = [9, 9, 9], hi = [-9, -9, -9]; mesh.p.forEach((x, k) => { lo[k % 3] = Math.min(lo[k % 3], x); hi[k % 3] = Math.max(hi[k % 3], x); });
  const size = Math.max(...sub(hi, lo)), h = size / (size > 0.9 ? 22 : 12), n = sub(hi, lo).map(x => Math.ceil(x / h) + 1), g = new Float32Array(n[0] * n[1] * n[2]);
  // feltet afhænger kun af nettet; gemmes i temp, så gentagne kørsler går hurtigt
  const file = path.join(os.tmpdir(), 'buzz-felt-' + crypto.createHash('sha1').update(JSON.stringify([mesh.p, mesh.i, h])).digest('hex') + '.bin');
  if (fs.existsSync(file) && fs.statSync(file).size === g.byteLength) g.set(new Float32Array(new Uint8Array(fs.readFileSync(file)).buffer));
  else { for (let z = 0, k = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) g[k++] = signed(mesh, [lo[0] + x * h, lo[1] + y * h, lo[2] + z * h]); fs.writeFileSync(file, Buffer.from(g.buffer)); }
  return mesh.field = { lo, hi, at(p) {
    const q = [0, 1, 2].map(a => (p[a] - lo[a]) / h); if (q.some((x, a) => x < 0 || x >= n[a] - 1)) return 1;
    const [i, j, k] = q.map(Math.floor), [u, v, w] = [q[0] - i, q[1] - j, q[2] - k], G = (a, b, c) => g[((k + c) * n[1] + j + b) * n[0] + i + a];
    const L = (b, c) => G(0, b, c) * (1 - u) + G(1, b, c) * u; return (L(0, 0) * (1 - v) + L(1, 0) * v) * (1 - w) + (L(0, 1) * (1 - v) + L(1, 1) * v) * w;
  } };
}
// overfladeprøver højst 0,05 fra hinanden, så også lange, glatte flader måles midt på
function samples(mesh) {
  if (mesh.samples) return mesh.samples;
  const seen = new Map();
  for (const [a, ab, ac] of tris(mesh)) {
    const n = Math.max(1, Math.ceil(Math.max(len(ab), len(ac), len(sub(ab, ac))) / 0.05));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const p = a.map((x, k) => x + ab[k] * i / n + ac[k] * j / n); seen.set(p.map(x => Math.round(x / 0.02)).join(), p); }
  }
  const pts = [...seen.values()], c = [0, 1, 2].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length);
  return mesh.samples = { pts, c, r: Math.max(...pts.map(p => len(sub(p, c)))) };
}

// Del en robots tegneliste op efter den rækkefølge, scene.js tegner i.
const HAND = 13;
function parts(items, who) {
  const name = i => items[i]?.mesh.name, o = who === 'orange', t0 = items.findIndex(x => x.mesh.name === 'oTorso'), t1 = items.findIndex(x => x.mesh.name === 'tTorso');
  let core = t1; while (items[core] && items[core].mat.k !== 8) core++;
  const own = o ? items.slice(t0, t1) : items.slice(t1, core), out = { own, torso: [], head: [], arms: {}, legs: [], magnet: [] };
  const k0 = own.findIndex(x => x.mesh.name === (o ? 'oThigh' : 'tThigh')) - 1, h0 = own.findIndex(x => x.mesh.name === (o ? 'oJaw' : 'tHead'));
  out.torso = own.slice(0, k0).filter(x => x.mesh.name !== 's0.022,1'); // bolte på 2 cm udelades
  const mag = o ? own.findIndex(x => x.mesh.name === 'mag') : own.length;
  // antennen er tynd og bøjelig og regnes ikke som skrog
  const stop = own.findIndex((x, k) => k > h0 && x.mesh.name === 'c0.022,0.022,0.1,0.004'); out.head = own.slice(h0, stop); if (o) out.magnet = own.slice(mag);
  let n = 0;
  own.forEach((x, k) => {
    if (/^[ot](Thigh|Shin|Boot)$/.test(x.mesh.name)) out.legs.push(x);
    if (x.mesh.name !== (o ? 'oUp' : 'tUp')) return;
    const q = n++ ? 'F' : 'N', el = k + (o ? 3 : 1), hand = k + (o ? 6 : q === 'N' ? 4 : 3);
    if (own[hand].mesh.name !== 'c0.1,0.1,0.1,0.03') throw new Error('Tegnerækkefølgen i scene.js er ændret');
    out.arms[q] = { up: own.slice(k, el), elbow: [own[el]], fore: own.slice(el + 1, hand), palm: own.slice(hand, hand + 2), digits: own.slice(hand + 2, hand + HAND) };
  });
  return out;
}

const SEAM = { orange: { N: 0.255, F: 0.255 }, teal: { N: 0.33, F: 0.2 } }; // skulderskålens radius: samling, ikke gennemtrængning
function hit(moving, solids, seam) {
  let worst = null;
  for (const it of moving) {
    const s = samples(it.mesh), c = at(it.m, ...s.c), grow = Math.max(len(it.m.slice(0, 3)), len(it.m.slice(4, 7)), len(it.m.slice(8, 11)));
    for (const o of solids) {
      const f = field(o.mesh), inv = o.inv ||= inverse(o.m), scale = o.scale ||= Math.min(len(o.m.slice(0, 3)), len(o.m.slice(4, 7)), len(o.m.slice(8, 11)));
      const q = at(inv, ...c), r = s.r * grow / scale; if (q.some((x, k) => x + r < f.lo[k] || x - r > f.hi[k])) continue;
      const m = [0, 4, 8, 12].flatMap(k => { const v = [it.m[k], it.m[k + 1], it.m[k + 2]]; return k === 12 ? [...at(inv, ...v), 1] : [...sub(at(inv, ...v), at(inv, 0, 0, 0)), 0]; });
      for (const p of s.pts) {
        const l = at(m, ...p), d = -f.at(l) * scale; if (d <= 0.004 || d <= (worst?.d || 0)) continue;
        const w = at(it.m, ...p), sh = seam ? len(sub(w, seam.a)) : 9; if (seam && sh < seam.r) continue;
        worst = { d, mesh: it.mesh.name, into: o.mesh.name, l, w, solid: o, scale, shoulder: sh };
      }
    }
  }
  return worst;
}

// clips: [{ name, duration, state(t) }]
function scan({ BM, frame }, clips, hz = 120) {
  const report = { hz, floor: {}, arms: {}, legs: {}, slip: {} };
  const keep = (group, key, t, v, extra) => { const r = group[key] ||= { max: 0, t: 0, frames: 0 }; r.frames++; if (v > r.max) Object.assign(r, { max: v, t, ...extra }); return r; };
  for (const c of clips) {
    let prev = {};
    for (let i = 0; i <= Math.round(c.duration * hz); i++) {
      const t = i / hz, s = c.state(t), { items } = frame(s), P = { orange: parts(items, 'orange'), teal: parts(items, 'teal') };
      for (const who of ['orange', 'teal']) {
        const me = P[who], other = P[who === 'orange' ? 'teal' : 'orange'];
        for (const it of me.own) {
          const m = it.m, p = it.mesh.p; let y = Infinity; for (let k = 0; k < p.length; k += 3) { const h = m[1] * p[k] + m[5] * p[k + 1] + m[9] * p[k + 2] + m[13]; if (h < y) y = h; }
          const key = `${c.name} ${who} ${it.mesh.name}`; if (/Sole$/.test(it.mesh.name)) { const r = report.floor[key] ||= { min: Infinity, t: 0, under: 0 }; if (y < r.min) { r.min = y; r.t = t; } if (y < -LIMIT.floor) r.under++; }
          else if (y < 0.0005) { const r = report.floor[key] ||= { min: Infinity, t: 0, under: 0 }; if (y < r.min) { r.min = y; r.t = t; } if (y < -LIMIT.floor) r.under++; }
        }
        const own = [['krop', me.torso], ['hoved', me.head], ['modstander', [...other.torso, ...other.head]]];
        for (const q of ['N', 'F']) {
          const seam = { a: s[who].arms[q].a, r: SEAM[who][q] };
          for (const [part, list] of Object.entries(me.arms[q])) {
            for (const [name, solids] of own) { const h = hit(list, solids, part === 'up' && name === 'krop' ? seam : null); if (h) keep(report.arms, `${c.name} ${who}.${q} ${part} > ${name}`, t, h.d, { h }); }
            const g = hit(list, me.legs); if (g) keep(report.legs, `${c.name} ${who}.${q} ${part} > ben`, t, g.d, { h: g });
          }
        }
        if (me.magnet.length) for (const [part, list] of [['magnet', me.magnet.slice(0, 4)], ['kabel', me.magnet.slice(4)]]) for (const [name, solids] of own) { const h = hit(list, solids); if (h) keep(report.arms, `${c.name} orange ${part} > ${name}`, t, h.d, { h }); }
        // krop, hoved og ben mod modstanderens krop, hoved og ben
        if (who === 'orange') { const h = hit([...me.torso, ...me.head, ...me.legs], [...other.torso, ...other.head, ...other.legs]); if (h) keep(report.arms, `${c.name} orange krop > modstander`, t, h.d, { h }); }
        for (const q of ['N', 'F']) {
          // laveste punkt på sålen, fulgt i fodens eget system fra billede til billede
          const f = s[who].feet[q], id = who + q, was = prev[id]; prev[id] = f;
          if (!was || !f.contact || !was.contact || f.slide || was.slide) continue;
          let y = Infinity, low = null; const sole = me.own.filter(x => /Sole$/.test(x.mesh.name))[q === 'N' ? 0 : 1], local = BM.mm(inverse(f.m), sole.m);
          for (let k = 0; k < sole.mesh.p.length; k += 3) { const w = at(sole.m, sole.mesh.p[k], sole.mesh.p[k + 1], sole.mesh.p[k + 2]); if (w[1] < y) { y = w[1]; low = at(local, sole.mesh.p[k], sole.mesh.p[k + 1], sole.mesh.p[k + 2]); } }
          const a = at(f.m, ...low), b = at(was.m, ...low); keep(report.slip, `${c.name} ${id}`, t, Math.hypot(a[0] - b[0], a[2] - b[2]));
        }
      }
    }
  }
  for (const g of [report.arms, report.legs]) for (const r of Object.values(g)) if (r.h) { const e = -signed(r.h.solid.mesh, r.h.l) * r.h.scale; Object.assign(r, { max: e, field: r.h.d, mesh: r.h.mesh, into: r.h.into, w: r.h.w, shoulder: r.h.shoulder }); delete r.h; }
  const bad = [];
  for (const [k, r] of Object.entries(report.floor)) if (r.min < -LIMIT.floor) bad.push(`under dæk: ${k} ${r.min.toFixed(4)} @${r.t.toFixed(3)} (${r.under} billeder)`);
  for (const [k, r] of [...Object.entries(report.arms), ...Object.entries(report.legs)]) if (r.max > armLimit(k)) bad.push(`arm: ${k} ${r.max.toFixed(3)} @${r.t.toFixed(3)} (${r.mesh} i ${r.into}, ${r.frames} billeder)`);
  for (const [k, r] of Object.entries(report.slip)) if (r.max > LIMIT.slip * 120 / hz) bad.push(`glider: ${k} ${r.max.toFixed(4)} @${r.t.toFixed(3)}`);
  return { ...report, limit: LIMIT, bad };
}
// Flyt et armstykkes rigtige net ind i et bennet. depth er den ønskede dybde; uden depth lægges midte i midte.
function sink(arm, leg, depth) {
  const from = at(arm.m, ...samples(arm.mesh).c), to = at(leg.m, ...samples(leg.mesh).c), move = d => { const m = [...arm.m]; for (const k of [0, 1, 2]) m[12 + k] += to[k] - from[k]; m[12] += d; return { ...arm, m }; };
  for (let d = 0; d < 1.5; d += 0.004) { const x = move(d); if (!depth) return x; const h = hit([x], [{ ...leg }]); if (h && Math.abs(-signed(h.solid.mesh, h.l) * h.scale - depth) < 0.006) return x; }
  throw new Error('Kunne ikke lægge armen i dybden ' + depth);
}
// Negativ kontrol gennem selve scanneren: hvert armstykke i eget ben og en håndflade i egen krop skal afvises, det urørte billede skal bestå.
function control({ BM, frame }) {
  const clip = [{ name: 'kontrol', duration: 0, state: () => BM.state('A', 0) }], clean = scan({ BM, frame }, clip); if (clean.bad.length) throw new Error('Det urørte billede fejler: ' + clean.bad);
  let n = 0;
  for (const who of ['orange', 'teal']) for (const q of ['N', 'F']) for (const part of ['up', 'elbow', 'fore', 'palm', 'digits']) for (const depth of part === 'up' ? [0, 0.03] : [0]) {
    const spoiled = s => { const r = frame(s), p = parts(r.items, who), it = p.arms[q][part][0], leg = p.legs.find(x => /Shin$/.test(x.mesh.name)); r.items[r.items.indexOf(it)] = sink(it, leg, depth); return r; };
    const bad = scan({ BM, frame: spoiled }, clip).bad.filter(b => b.startsWith(`arm: kontrol ${who}.${q} ${part} > ben`)); if (bad.length !== 1) throw new Error(`${who}.${q} ${part} i eget ben (${depth || 'midt i'}) blev ikke afvist`); n++;
  }
  // Håndfladen flyttet ind i egen krop tæt ved skulderen: skulderskålens undtagelse gælder kun overarmen og må ikke skjule den.
  const s = BM.state('A', 0).orange, to = at(s.chest, -0.62, 0.66, 0.04), key = 'kontrol orange.N palm > krop';
  const palmIn = x => { const r = frame(x), it = parts(r.items, 'orange').arms.N.palm[0]; r.items[r.items.indexOf(it)] = { ...it, m: [...it.m.slice(0, 12), ...to, 1] }; return r; };
  const r = scan({ BM, frame: palmIn }, clip), found = r.arms[key];
  if (r.bad.filter(b => b.startsWith(`arm: ${key} `)).length !== 1) throw new Error('orange.N palm i egen krop ved skulderen blev ikke afvist');
  if (len(sub(found.w, s.arms.N.a)) >= SEAM.orange.N) throw new Error('Kontrolpunktet ligger uden for skulderskålen og prøver ikke undtagelsen'); n++;
  return n;
}
module.exports = { load, scan, LIMIT, armLimit, parts, hit, signed, sink, control };

if (require.main === module) {
  const arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1], dir = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(__dirname, '..'));
  const lib = load(dir);
  console.log(`negativ kontrol: ${control(lib)} arm-overlap afvist, urørt billede godkendt`); if (process.argv.includes('--kontrol')) return;
  const r = scan(lib, ['A', 'B'].map(v => ({ name: v, duration: lib.BM.DURATION, state: t => lib.BM.state(v, t) })), Number(arg('hz')) || 120);
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(r, (k, x) => typeof x === 'number' ? +x.toFixed(5) : x, 1));
  for (const [k, x] of Object.entries(r.floor)) if (/Sole/.test(k)) console.log('sål', k, 'min', x.min.toFixed(5), '@', x.t.toFixed(3));
  console.log(Object.entries(r.legs).map(([k, x]) => `info: ${k} ${x.max.toFixed(3)} @${x.t.toFixed(3)} (${x.frames})`).join('\n'));
  const own = lib.BM.check(); console.log('BM.check', own.ok, own.bad.join('; '));
  console.log(r.bad.length ? 'FEJL\n' + r.bad.join('\n') : `OK: ${r.hz} Hz, ingen overskridelser`);
  process.exitCode = r.bad.length || !own.ok ? 1 : 0;
}
