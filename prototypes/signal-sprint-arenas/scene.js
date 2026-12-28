'use strict';
// To baner og to nye robotter, tegnet med den eksisterende renderer og værkstedets tegneredskaber.
(function () {
  const { add, sub, mul, cross, len, norm, mix, mix3, clamp, ss, chain, T, S, RX, RY, RZ, td, tp, alongY } = window.BM, { Mesh } = window.BMR, { ring } = window.BM.rig, TAU = 6.28318;

  // ---------- lys, underlag og himmel pr. bane ----------
  const swap = (s, pairs) => pairs.reduce((a, [from, to]) => { const b = a.replace(from, () => to); if (b === a) throw new Error('Rendererens shader er ændret: ' + from); return b; }, s);
  const BLOBS = 'for(int i=0;i<16;i++){vec4 q=uBlob[i];vec2 e=(vW.xz-q.xy)/(q.w*(1.+q.z*.6));ao*=1.-.66*exp(-dot(e,e)*1.6)/(1.+q.z*q.z*9.+q.z*3.);}\n }else if(uK==7){';
  const look = L => fs => swap(fs, [
    ['uniform vec4 uBlob[8];', 'uniform vec4 uBlob[16];uniform vec4 uLamp[4];'],
    [/vec3 env\(vec3 d\)\{[\s\S]*?return c;\}/, `vec3 env(vec3 d){${L.env}return c;}`],
    [/else if\(uK==4\)\{[\s\S]*?\}else if\(uK==7\)\{/, `else if(uK==4){${L.floor}${BLOBS}`],
    ['vec3 kc=vec3(3.05,2.72,2.30),amb=mix(vec3(.25,.155,.14),vec3(.34,.34,.52),N.y*.5+.5);amb+=vec3(.30,.16,.10)*max(-N.z,0.);', `vec3 kc=vec3(${L.key}),amb=mix(vec3(${L.low}),vec3(${L.high}),N.y*.5+.5);`],
    ['lit+=vec3(1.7,.92,.58)*rim', `lit+=vec3(${L.rim})*rim`], ['lit+=b*vec3(.30,.36,.62)*max(dot(N,fl),0.)', `lit+=b*vec3(${L.fill})*max(dot(N,fl),0.)`],
    [/vec3 cd=uCoreP-vW;if\(uK!=5\)\{[^\n]*\}/, `if(uK!=5)for(int i=0;i<4;i++){vec3 cd=uLamp[i].xyz-vW;float d2=dot(cd,cd);cd/=sqrt(d2);lit+=(b*(1.-metal*.5)*max(dot(N,cd)*.8+.2,0.)+.2*pow(max(dot(N,normalize(cd+V)),0.),30.))*vec3(${L.lamp})*uLamp[i].w/(.35+d2*1.6);}`],
    [/float fog=[^\n]*fog\);/, `float fog=1.-exp(-max(length(uEye-vW)-21.,0.)*.03);lit=mix(lit,vec3(${L.fog}),fog);`]
  ]);
  const LOOKS = {
    A: { // blæst og gråvejr: koldt lys fra venstre, våd sten, grønligt hav
      sky: `in vec2 u;out vec4 o;uniform float uT,uTan;uniform vec3 uX,uY,uZ;
void main(){vec3 d=normalize(uZ+uX*u.x*uTan*16./9.+uY*u.y*uTan);float az=d.x/-d.z,el=d.y/-d.z+.035;
 vec3 c=mix(vec3(.74,.80,.70),vec3(.30,.42,.46),smoothstep(0.,.17,el));c=mix(c,vec3(.10,.17,.22),smoothstep(.12,.42,el));
 vec2 q=vec2(az*2.1-uT*.055,el*7.+az*1.1);float n=fbm(vec3(q*1.6,uT*.012)),m=fbm(vec3(q*3.7+4.,uT*.02+3.));
 float cl=smoothstep(.36,.68,n*.72+m*.34);c=mix(c,mix(vec3(.13,.19,.23),vec3(.52,.60,.59),smoothstep(.40,.74,m+.22*(1.-el*2.))),cl*smoothstep(-.01,.09,el)*.92);
 float rain=smoothstep(.62,.8,fbm(vec3((az+el*.75)*16.-uT*.5,el*1.3,2.)));c=mix(c,vec3(.36,.45,.46),rain*.32*smoothstep(.3,.02,el));
 if(el<0.){float r=1./(-el+.012);vec2 w=vec2(az*r*1.3+uT*.55,r*1.1+uT*.35);float h=fbm(vec3(w*.42,uT*.22)),h2=fbm(vec3(w*vec2(1.7,2.9),uT*.4));
  vec3 s=mix(vec3(.045,.14,.155),vec3(.22,.38,.36),smoothstep(.3,.72,h*.7+h2*.35));s=mix(s,vec3(.80,.86,.80),smoothstep(.62,.72,h*.55+h2*.5)*.8);c=mix(s,vec3(.55,.64,.60),exp(el*26.)*.75);}
 o=vec4(c*.92,.75);}`,
      env: 'vec3 c=mix(vec3(.07,.10,.11),vec3(.30,.38,.41),smoothstep(-.3,.7,d.y));c+=smoothstep(-.1,.08,d.y)*smoothstep(.42,.1,d.y)*vec3(.55,.62,.55);c+=smoothstep(.72,.95,dot(d,normalize(vec3(-.6,.7,.45))))*vec3(1.9,2.1,2.15);',
      floor: `float row=floor(vW.z/.95),off=mod(row,2.)*.9;vec2 g=vec2((vW.x+off)/1.8,vW.z/.95),f=abs(fract(g)-.5)*vec2(1.8,.95);float id=h3(ivec3(int(floor(g.x)),int(row),3)),n=fbm(vec3(vW.x*2.3,id*9.,vW.z*2.3)),n2=fbm(vec3(vW.x*11.,1.,vW.z*11.));
  b=mix(uC,uC2,id*.45+n*.55)*(.8+.35*n2);float gap=smoothstep(.895,.872,f.x)*smoothstep(.47,.447,f.y);b*=mix(.34,1.,gap);
  float wet=smoothstep(.44,.62,fbm(vec3(vW.x*.55+3.,0.,vW.z*.9)));b*=mix(1.,.55,wet);rough=mix(.62,.10,wet*gap);b=mix(b,b*vec3(.75,1.05,.85),smoothstep(.55,.75,fbm(vec3(vW.x*.8,7.,vW.z*.8)))*.6);`,
      key: '2.35,2.62,2.70', low: '.15,.17,.17', high: '.37,.47,.50', rim: '.95,1.25,1.22', fill: '.62,.42,.22', lamp: '1.5,.78,.30', fog: '.42,.50,.48', dir: [-0.62, 0.95, 0.62]
    },
    B: { // højt terrassedæk i sidste sollys: varm lav sol bag kameraet, mørkeblå himmel
      sky: `in vec2 u;out vec4 o;uniform float uT,uTan;uniform vec3 uX,uY,uZ;
void main(){vec3 d=normalize(uZ+uX*u.x*uTan*16./9.+uY*u.y*uTan);float az=d.x/-d.z,el=d.y/-d.z+.05;
 vec3 c=mix(vec3(.98,.52,.34),vec3(.50,.26,.42),smoothstep(-.02,.09,el));c=mix(c,vec3(.10,.13,.36),smoothstep(.05,.22,el));c=mix(c,vec3(.018,.035,.13),smoothstep(.18,.42,el));
 vec2 g=vec2(az,el)*46.;vec2 i=floor(g);float h=h3(ivec3(int(i.x)+400,int(i.y)+400,5));if(h>.80){vec2 p=i+.5+.6*(vec2(h3(ivec3(int(i.x)+400,int(i.y)+400,6)),h3(ivec3(int(i.x)+400,int(i.y)+400,7)))-.5);c+=vec3(1.,.95,.82)*smoothstep(.10*(h-.7)*4.,0.,length(g-p))*smoothstep(.12,.3,el)*(.7+.3*sin(uT*1.3+h*90.));}
 float mil=fbm(vec3((az*.8-el)*5.,(az+el*1.4)*2.,1.));c+=vec3(.16,.13,.26)*smoothstep(.46,.74,mil)*smoothstep(.12,.3,el);
 for(int k=0;k<4;k++){float f=float(k),x=az*(2.6-f*.45)+f*3.1;float r=-.012-f*.026+.085*(1.-f*.17)*(abs(fract(x*.9+.2*fbm(vec3(x*2.,f,0.)))-.5)*1.4+.35*fbm(vec3(x*5.,f,2.))-.42);float m=smoothstep(.0022,-.0022,el-r);
  vec3 cc=mix(vec3(.47,.25,.38),vec3(.075,.06,.17),f/3.);cc=mix(vec3(.86,.48,.40),cc,smoothstep(0.,.05+.02*f,r-el+.012));c=mix(c,cc,m);}
 o=vec4(c*.95,.75);}`,
      env: 'vec3 c=mix(vec3(.20,.13,.12),vec3(.06,.09,.26),smoothstep(-.25,.6,d.y));c+=smoothstep(.1,-.2,d.z)*smoothstep(-.12,.02,d.y)*smoothstep(.3,.05,d.y)*vec3(1.1,.5,.34);c+=smoothstep(.62,.93,dot(d,normalize(vec3(-.4,.45,.8))))*vec3(2.9,2.1,1.2);',
      floor: `vec2 g=vec2(vW.x/2.27,(vW.z+.6)/1.7),f=abs(fract(g)-.5)*vec2(2.27,1.7);float id=h3(ivec3(int(floor(g.x))+9,int(floor(g.y))+9,3)),n=fbm(vec3(vW.x*1.4,id*5.,vW.z*1.4)),n2=fbm(vec3(vW.x*19.,2.,vW.z*19.));
  b=mix(uC,uC2,id*.35+n*.6)*(.86+.24*n2);float gap=smoothstep(1.128,1.108,f.x)*smoothstep(.843,.823,f.y);b*=mix(.5,1.,gap);rough=.48+.2*n;
  float R=length(vec2(vW.x*.62,vW.z+9.)),br=max(smoothstep(.045,.03,abs(R-10.4)),smoothstep(.03,.018,abs(R-10.62)));float A=atan(vW.x*.62,vW.z+9.)*60.;br=max(br,smoothstep(.12,.06,abs(fract(A)-.5))*step(abs(R-10.51),.09));b=mix(b,vec3(.55,.35,.13),br);metal=br*.8;rough=mix(rough,.3,br);`,
      key: '3.25,2.55,1.62', low: '.24,.17,.20', high: '.20,.25,.52', rim: '1.25,.62,.62', fill: '.24,.30,.66', lamp: '1.7,1.12,.42', fog: '.20,.15,.32', dir: [-0.42, 0.72, 0.86]
    }
  };
  const looks = {}; for (const k in LOOKS) looks[k] = { main: look(LOOKS[k]), sky: LOOKS[k].sky };

  function build(R) {
    const kit = window.BMS.build(R).kit, { items, M, mk, D, box, cyl, sph, tor, limb, eye, hand, antenna, orange, teal, paint, rubber, metal, lamp, hex } = kit, soften = Mesh.soften;
    let tag = ''; const part = (name, f) => { const from = items.length, was = tag; tag = name; f(); for (let i = from; i < items.length; i++) items[i].tag ||= name; tag = was; };
    const once = (name, make) => M[name] || mk(name, make());

    // ---------- bulder: oliven og creme ----------
    const U = { main: paint('6d7a32', 101, 0.5, 0.8), deep: paint('48522a', 102, 0.55), cream: paint('eadfbe', 103, 0.5, 0.55), dark: rubber('26261f'), tread: rubber('35322c'), steel: metal('a7a396', 0.42), brass: metal('b98a3e', 0.36), mouth: rubber('2a2018') };
    mk('uHull', Mesh.warp(Mesh.box(1.36, 0.86, 1.1, 0.17, 6), p => [p[0] * mix(0.9, 1.02, clamp(p[1] / 0.86 + 0.5, 0, 1)), p[1] + 0.43, p[2] * mix(1, 0.86, clamp(p[1] / 0.86 + 0.5, 0, 1))]));
    mk('uHead', Mesh.warp(Mesh.box(1.02, 0.46, 0.76, 0.13, 6), p => [p[0] * mix(1, 0.84, clamp(p[1] / 0.46 + 0.5, 0, 1)), p[1] + 0.25, p[2] * mix(1, 0.8, clamp(p[1] / 0.46 + 0.5, 0, 1))]));
    mk('uJaw', Mesh.warp(Mesh.box(1.12, 0.32, 0.3, 0.09, 5), p => [p[0], p[1], p[2] - 0.35 * p[0] * p[0] * 0.5]));
    const { TR, LUG, LOOP: loop, treadAt } = window.BA; // larvefodens løkke ligger hos bevægelsen, som sætter den på dækket
    { const pr = []; for (let k = 0; k <= 12; k++) { const a = -Math.PI / 2 + k / 12 * Math.PI; pr.push([TR.L / 2 + TR.r * Math.cos(a), TR.r * Math.sin(a)]); } for (let k = 0; k <= 12; k++) { const a = Math.PI / 2 + k / 12 * Math.PI; pr.push([-TR.L / 2 + TR.r * Math.cos(a), TR.r * Math.sin(a)]); }
      mk('uBelt', Mesh.slab(pr, 0.36, 0.03, 3)); mk('uSkirt', Mesh.slab(pr.map(p => [p[0] * 0.98, p[1] * 0.72]), 0.06, 0.02, 3)); }
    mk('uLug', Mesh.box(0.1, LUG, 0.38, 0.012, 2)); mk('uPalm', Mesh.box(0.34, 0.2, 0.2, 0.06, 4));
    function claw(arm, k) { // bred klo: to fingre over og en tommel under
      const h = chain(arm.hand, S(k, k, k)), g = arm.grip; D(cyl(0.13, 0.13, 0.12, 0.03), chain(h, T(0, -0.02, 0)), U.dark); D('uPalm', chain(h, T(0, 0.1, 0)), U.cream);
      for (const x of [-0.09, 0.09]) { const f = chain(h, T(x, 0.2, 0.02), RX(-0.1 + 1.1 * g)); D(box(0.13, 0.17, 0.11, 0.04), chain(f, T(0, 0.075, 0)), U.main); const f2 = chain(f, T(0, 0.15, 0), RX(0.15 + 1.2 * g)); D(sph(0.055), f2, U.dark); D(box(0.12, 0.15, 0.1, 0.035), chain(f2, T(0, 0.07, 0)), U.cream); }
      const th = chain(h, T(0, 0.06, 0.09), RX(1.35 - 0.7 * g)); D(box(0.15, 0.17, 0.09, 0.035), chain(th, T(0, 0.075, 0)), U.main);
    }
    function bulder(b) {
      const C = b.chest, B = b.base, fwd = td(b.rot, [0, 0, 1]);
      part('tread', () => { for (const x of [-0.47, 0.47]) {
        const W = chain(B, T(x, TR.h + LUG, 0), RY(-Math.PI / 2)); D('uBelt', W, U.tread); D('uSkirt', chain(W, T(0, 0.02, x < 0 ? 0.2 : -0.2)), U.deep); D('uSkirt', chain(W, T(0, 0.02, x < 0 ? -0.2 : 0.2)), U.deep);
        for (let i = 0; i < 18; i++) { const [px, py, a] = treadAt(i / 18 * loop + b.roll), n = [-Math.sin(a), Math.cos(a)]; D('uLug', chain(W, T(px + n[0] * LUG * 0.4, py + n[1] * LUG * 0.4, 0), RZ(a)), U.tread); }
        for (const z of [-0.5, 0, 0.5]) D(cyl(z ? 0.17 : 0.12, z ? 0.17 : 0.12, 0.44, 0.03), chain(W, T(z * 1.02, z ? 0 : -0.08, 0), RX(1.5708)), z ? U.cream : U.steel);
      } });
      part('waist', () => { D(box(0.62, 0.22, 0.8, 0.06), chain(B, T(0, 0.42, 0)), U.dark); D(cyl(0.4, 0.44, 0.2, 0.04), chain(C, T(0, -0.05, 0)), U.steel); });
      part('torso', () => {
        D('uHull', C, U.main); D('uJaw', chain(C, T(0, 0.2, 0.56)), U.cream); for (const x of [-0.4, 0.4]) D(cyl(0.045, 0.045, 0.06, 0.015), chain(C, T(x, 0.2, 0.7), RX(1.5708)), U.steel);
        D(box(0.62, 0.05, 0.05, 0.015), chain(C, T(0, 0.52, 0.535), RX(-0.09)), U.dark); D(box(0.62, 0.05, 0.05, 0.015), chain(C, T(0, 0.61, 0.525), RX(-0.09)), U.dark);
        D(box(0.86, 0.5, 0.22, 0.07), chain(C, T(0, 0.46, -0.6)), U.deep); for (const x of [-0.27, 0.27]) { D(cyl(0.085, 0.085, 0.62, 0.02), chain(C, T(x, 0.86, -0.62)), U.steel); D(cyl(0.11, 0.11, 0.1, 0.02), chain(C, T(x, 1.17, -0.62)), U.dark); }
        D(cyl(0.3, 0.34, 0.16, 0.03), chain(C, T(0, 0.9, 0.06)), U.dark);
      });
      for (const q of ['N', 'F']) { const sgn = q === 'N' ? -1 : 1, a = b.arms[q], out = td(b.rot, [sgn, 0, 0]);
        part('up' + q, () => { D(cyl(0.24, 0.24, 0.24, 0.05), alongY(add(a.a, mul(out, 0.02)), out, fwd), U.cream); D(cyl(0.1, 0.1, 0.3, 0.02), alongY(add(a.a, mul(out, 0.02)), out, fwd), U.steel);
          for (const e of [-0.085, 0.085]) { const o = mul(out, e); limb(box(0.075, 0.5, 0.2, 0.03), 0.5, add(a.mid, o), add(a.a, o), fwd, U.main, -0.04, 1); } limb(cyl(0.05, 0.05, 0.4, 0.01), 0.4, a.mid, a.a, fwd, U.steel, 0.1, 0.8); });
        part('elbow' + q, () => D(cyl(0.12, 0.12, 0.32, 0.03), alongY(a.mid, out, fwd), U.brass));
        part('fore' + q, () => { limb(box(0.3, 0.42, 0.28, 0.08), 0.42, a.end, a.mid, a.pn, U.main, 0.12, 0.84); limb(box(0.35, 0.1, 0.33, 0.04), 0.1, a.end, a.mid, a.pn, U.cream, 0.16, 0.34); });
        part('hand' + q, () => claw(a, 1.12)); }
      part('head', () => { const H = b.head; D('uHead', H, U.main); D(box(0.8, 0.27, 0.06, 0.05), chain(H, T(0, 0.255, 0.35)), U.dark);
        for (const x of [-0.2, 0.2]) { const e = chain(H, T(x, 0.27, 0.3)); eye(e, 0.155, b, U.deep, x * b.brow * 0.5, 0.29, 'd9a13a'); }
        D(box(0.88, 0.12, 0.2, 0.045), chain(H, T(0, 0.43 + 0.06 * b.brow, 0.37), RX(-0.12)), U.cream); D(cyl(0.05, 0.05, 0.16, 0.02), chain(H, T(0.33, 0.52, -0.1)), U.steel); D(sph(0.075), chain(H, T(0.33, 0.63, -0.1)), lamp('ffcf6a', 1.2));
        for (const x of [-1, 1]) D(cyl(0.11, 0.11, 0.1, 0.03), chain(H, T(x * 0.5, 0.22, -0.05), RZ(1.5708)), U.steel); });
    }

    // ---------- fjeder: violet og lakserød ----------
    const V = { main: paint('7a4bb0', 111, 0.36, 0.8), deep: paint('4a2f78', 112, 0.4, 0.8), pink: paint('f0a08c', 113, 0.42, 0.7), dark: rubber('231a33'), steel: metal('b7b2c6', 0.3), brass: metal('d8a45a', 0.3), pad: rubber('2d2438') };
    mk('fBody', Mesh.lathe(soften([[0.001, -0.08], [0.2, -0.08], [0.3, 0.18], [0.325, 0.5], [0.22, 0.8], [0.001, 0.86]], 0.12, false, 7), 40)); mk('fBelt', Mesh.lathe(soften([[0.24, 0.24], [0.335, 0.26], [0.345, 0.4], [0.25, 0.42]], 0.03, false), 40));
    mk('fHead', Mesh.lathe(soften([[0.001, 0], [0.2, 0.01], [0.36, 0.3], [0.345, 0.62], [0.19, 0.9], [0.001, 0.98]], 0.16, false, 8), 44)); mk('fPad', Mesh.lathe(soften([[0.001, 0], [0.17, 0], [0.15, 0.075], [0.05, 0.12], [0.001, 0.12]], 0.025, false), 28));
    const hose = (a, b, r0, r1, mat) => { const m = alongY(mul(add(a, b), 0.5), sub(b, a), [0, 0, 1]); D(once('cone' + r0 + r1, () => Mesh.cyl(r0, r1, 0.2, 0.01, 18)), mul4(m, len(sub(b, a)) / 0.2 * 1.06), mat); }, mul4 = (m, k) => { const o = m.slice(); for (const i of [4, 5, 6]) o[i] *= k; return o; };
    function fjeder(b) {
      const C = b.chest, fwd = td(b.rot, [0, 0, 1]);
      part('legs', () => { D(cyl(0.2, 0.24, 0.16, 0.05), T(...b.hub), V.deep); D(cyl(0.25, 0.25, 0.05, 0.02), T(...add(b.hub, [0, 0.08, 0])), V.brass);
        b.tri.forEach((l, i) => { const thick = i === 0 ? 1.25 : 1; D(sph(0.085), T(...l.a), V.dark); limb(cyl(0.05, 0.075, 0.5, 0.02), 0.5, l.mid, l.a, [0, 0, 1], i ? V.main : V.pink, 0, 1); D(sph(0.08 * thick), T(...l.mid), V.brass); limb(cyl(0.036, 0.05, 0.5, 0.015), 0.5, l.end, l.mid, [0, 0, 1], V.steel, 0, 1); D(sph(0.06), T(...l.end), V.dark); D('fPad', T(...sub(l.end, [0, 0.09, 0])), V.pad); }); });
      part('spring', () => { const a = add(b.hub, [0, 0.12, 0]), e = tp(C, [0, -0.06, 0]), up = td(C, [0, 1, 0]), mid = add(a, [0, len(sub(e, a)) * 0.5, 0]), at = u => { const q = 1 - u; return add(add(mul(a, q * q), mul(mid, 2 * q * u)), mul(e, u * u)); };
        for (let i = 0; i <= 6; i++) { const u = i / 6; D(tor(0.17, 0.03), alongY(at(u), mix3([0, 1, 0], up, u), [0, 0, 1]), i % 2 ? V.steel : V.brass); } for (let i = 0; i < 5; i++) limb(cyl(0.05, 0.05, 0.1, 0.005), 0.1, at(i / 5), at((i + 1) / 5), [0, 0, 1], V.dark, -0.05, 1.05); });
      part('torso', () => { D('fBody', C, V.main); D('fBelt', C, V.pink); D(cyl(0.085, 0.085, 0.08, 0.02), chain(C, T(0.08, 0.56, 0.3), RX(1.45)), V.brass); D(cyl(0.05, 0.05, 0.1, 0.02), chain(C, T(0.08, 0.56, 0.31), RX(1.45)), lamp('ffb0a0', 1)); });
      for (const q of ['N', 'F']) { const sgn = q === 'N' ? -1 : 1, a = b.arms[q], long = q === 'F', out = td(b.rot, [sgn, 0, 0]);
        part('up' + q, () => { D(sph(long ? 0.15 : 0.11), T(...a.a), V.dark); if (long) D(sph(0.24, 0.6), chain(T(...add(a.a, mul(out, 0.03))), b.rot, RZ(-0.7), T(0, 0.07, 0)), V.pink); limb(cyl(0.05, 0.07, 0.5, 0.02), 0.5, a.mid, a.a, fwd, long ? V.main : V.steel, 0, 1); });
        part('elbow' + q, () => D(sph(0.09), T(...a.mid), V.brass)); part('fore' + q, () => { limb(long ? cyl(0.1, 0.06, 0.5, 0.03) : cyl(0.07, 0.05, 0.5, 0.02), 0.5, a.end, a.mid, fwd, long ? V.deep : V.main, 0.05, 0.95); });
        part('hand' + q, () => hand(a, sgn, long ? V.pink : V.steel, V.dark, long ? 1.08 : 0.86, true)); }
      part('neck', () => { for (let k = 0; k < 2; k++) D(tor(0.12, 0.03), chain(C, T(0, 0.84 + k * 0.05, 0.02)), V.dark); });
      part('head', () => { const H = b.head; D('fHead', H, V.main); // ét stort og ét lille øje, forskudt i højden
        for (const [x, y, z, r, i] of [[0.05, 0.56, 0.2, 0.265, 0], [-0.13, 0.22, 0.24, 0.145, 1]]) { const e = chain(H, T(x, y, z)); D(tor(r * 0.97, 0.034), chain(e, T(0, 0, 0.02), RX(1.5708)), i ? V.dark : V.pink); eye(e, r, b, V.pink, 0, i ? 0.3 : 0.24, 'c9487a'); }
        D(box(0.44, 0.06, 0.12, 0.025), chain(H, T(0.05, 0.86 + 0.06 * b.brow, 0.24), RZ(-0.16)), V.dark); });
      part('tail', () => { const H = b.head, lag = b.lag, k = Math.min(1, 0.5 / (len(lag) + 1e-4)), pts = Array.from({ length: 8 }, (_, i) => { const u = i / 7; return add(tp(H, [0.02 - 0.2 * u * u, 0.7 + 0.62 * u - 0.42 * u * u, -0.08 - 0.25 * u - 0.72 * u * u]), mul(lag, k * u * u)); }), r = [0.25, 0.215, 0.17, 0.13, 0.095, 0.066, 0.044, 0.03];
        for (let i = 0; i < 7; i++) hose(pts[i], pts[i + 1], r[i], r[i + 1], i > 4 ? V.pink : V.main); D(sph(0.075), T(...pts[7]), lamp('ff8f7a', 1.5)); });
    }

    // ---------- faste dele pr. bane ----------
    const still = { A: [], B: [] }; let into = still.A; const put = (mesh, m, mat, o = {}) => into.push({ mesh: typeof mesh === 'string' ? M[mesh] : mesh, m, mat, tag: 'stage', ...o });
    const { COL, SPOT, STOP, GRIP, spotAt } = window.BA, HUE = { orange: 'c9581c', teal: '1b7f8a', bulder: '7c8a3a', fjeder: '7e52b4' }, EDGE = [-6.8, -3.4, 0, 3.4, 6.8];
    const steelA = metal('5f6d70', 0.5), rust = paint('7a4a33', 201, 0.6, 1.2), stone = { k: 1, c: hex('8d938b'), s: [0.8, 0, 0, 0] }, stoneD = { k: 1, c: hex('565f5f'), s: [0.75, 0, 0, 0] }, yel = paint('d8a93a', 203, 0.5, 1.2), ironA = paint('34474b', 204, 0.5, 0.8);
    { // A · Stormslusen
      put(box(34, 0.3, 17, 0.02), T(0, -0.15, 4.2), { k: 4, c: hex('5d6866'), c2: hex('86918a'), s: [0.5, 0, 0, 0] });
      put(box(34, 0.42, 0.7, 0.06), T(0, 0.21, -2.55), stoneD); for (const x of EDGE) { put(box(0.52, 5.5, 0.62, 0.08), T(x, 2.75, -2.3), stone); put(box(0.66, 0.5, 0.78, 0.07), T(x, 0.25, -2.25), stoneD); put(box(0.66, 0.24, 0.76, 0.06), T(x, 5.42, -2.3), stoneD); for (const y of [1.2, 3.9]) put(box(0.56, 0.1, 0.66, 0.03), T(x, y, -2.3), rust); }
      put(box(14.4, 0.3, 0.44, 0.05), T(0, 5.02, -2.3), ironA); for (const x of COL) { for (const s of [-1, 1]) put(box(0.09, 4.5, 0.2, 0.02), T(x + s * 1.38, 2.62, -2.1), steelA); put(cyl(0.035, 0.03, 1.1, 0.01), T(x + 1.0, 5.65, -2.3), steelA); }
      for (const s of [-1, 1]) { put(box(12, 1.15, 0.7, 0.08), T(s * 13, 0.57, -2.4), stone); put(cyl(0.24, 0.3, 0.62, 0.08), T(s * 7.55, 0.31, -0.7), ironA); put(cyl(0.34, 0.34, 0.12, 0.05), T(s * 7.55, 0.64, -0.7), ironA); }
      for (let k = 0; k < 4; k++) put(tor(0.4 - 0.02 * k, 0.07), T(-7.5, 0.07 + k * 0.12, 1.2), rubber('a98a5c'));
      for (const s of [-1, 1]) line([s * 7.55, 0.5, -0.7], [s * 6.86, 1.55, -1.95], 0.32, 0.035, rubber('a98a5c')); // fortøjning fra pullert til pille
      put(cyl(0.04, 0.05, 3.6, 0.01), T(7.35, 1.8, -2.5), steelA); put(cyl(0.03, 0.03, 0.95, 0.008), chain(T(7.8, 3.4, -2.5), RZ(1.5708)), steelA); // galge til sejldugen
    }
    // slapt reb i seks stykker
    function line(a, b, sag, r, mat) { const at = u => add(mix3(a, b, u), [0, -sag * 4 * u * (1 - u), 0]); for (let i = 0; i < 6; i++) { const p = at(i / 6), q = at((i + 1) / 6), l = len(sub(q, p)); put(once('line' + r + l.toFixed(2), () => Mesh.cyl(r, r, l + r, 0.005, 10)), alongY(mul(add(p, q), 0.5), sub(q, p), [0, 0, 1]), mat); } }
    into = still.B; const pale = { k: 1, c: hex('d8c3a4'), s: [0.7, 0, 0, 0] }, paleD = { k: 1, c: hex('a98f7c'), s: [0.75, 0, 0, 0] }, brassB = metal('cf9a48', 0.28), dome = paint('3b4a7a', 211, 0.4, 0.5), ironB = metal('4a4a63', 0.45);
    { // B · Spejltaget
      put(box(34, 0.3, 17, 0.02), T(0, -0.15, 4.2), { k: 4, c: hex('b59c86'), c2: hex('dcc7a6'), s: [0.5, 0, 0, 0] });
      put(box(34, 0.16, 0.5, 0.05), T(0, 0.08, -3.3), paleD); put(box(34, 0.16, 0.56, 0.06), T(0, 0.98, -3.3), pale);
      mk('bal', Mesh.lathe(soften([[0.001, 0], [0.11, 0], [0.07, 0.12], [0.13, 0.34], [0.06, 0.6], [0.1, 0.74], [0.001, 0.74]], 0.05, false), 20)); for (let k = -21; k <= 21; k++) put('bal', T(k * 0.52, 0.16, -3.3), pale);
      const DX = 10.6; put(once('drum', () => Mesh.lathe(soften([[0.001, 0], [2.7, 0], [2.7, 1.9], [2.9, 2.0], [2.9, 2.25], [0.001, 2.25]], 0.05, false), 56)), T(-DX + 1, 0, -6), pale); put(once('dome', () => Mesh.sphere(2.72, 1, 56)), T(-DX + 1, 2.2, -6), dome); for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) put(tor(2.74, 0.045), chain(T(-DX + 1, 2.2, -6), RY(a), RX(1.5708)), brassB);
      put(cyl(0.34, 0.42, 2.5, 0.06), chain(T(-DX + 2.3, 4.4, -4.7), RZ(-0.6), RX(0.5)), brassB);
      for (const x of COL) { put(cyl(0.34, 0.42, 0.24, 0.05), T(x + 0.75, 0.12, -1.75), paleD); put(cyl(0.075, 0.1, 4.2, 0.02), T(x + 0.75, 2.1, -1.8), ironB); put(cyl(0.13, 0.13, 0.12, 0.03), T(x + 0.75, 3.1, -1.8), brassB); }
      for (const s of [-1, 1]) { put(box(0.9, 1.5, 0.9, 0.06), T(s * 7.6, 0.75, -2.2), pale); put(box(1.05, 0.14, 1.05, 0.04), T(s * 7.6, 1.55, -2.2), paleD); }
      put(once('orb', () => Mesh.sphere(0.4, 1, 30)), T(7.6, 2.05, -2.2), dome); for (const a of [0.3, 1.4]) put(tor(0.52, 0.03), chain(T(7.6, 2.05, -2.2), RZ(a), RX(1.57)), brassB);
      put(tor(0.42, 0.05), chain(T(-7.6, 2.12, -2.2), RY(0.5), RX(1.5708)), brassB); put(once('lens', () => Mesh.sphere(0.4, 0.22, 30)), chain(T(-7.6, 2.12, -2.2), RY(0.5), RX(1.5708)), { k: 2, c: hex('cfe0ea'), s: [0.08, 0.9, 0, 0] }); // linse i messingring
      for (const x of [-6.1, -2.7, 0.7, 4.1]) { put(cyl(0.11, 0.13, 0.07, 0.02), T(x, 1.1, -3.3), brassB); put(sph(0.11), T(x, 1.25, -3.3), lamp('ffc070', 1.6)); put(cyl(0.05, 0.12, 0.08, 0.02), T(x, 1.4, -3.3), brassB); } // tændte lygter på rækværket
      line([-6.75, 1.5, -2.2], [-5.6, 1.0, -3.2], 0.3, 0.025, rubber('a98a5c'));
    }

    mk('blade', Mesh.box(2.62, 0.31, 0.05, 0.02, 2)); mk('bladeRod', Mesh.cyl(0.03, 0.03, 2.72, 0.006, 12)); mk('flag', Mesh.box(0.17, 1, 0.016, 0.006, 1));
    { const N = 15, p = []; for (let k = 0; k < N; k++) { const a = k / N * TAU, b = (k + 0.86) / N * TAU; p.push([0.31 * Math.cos(a), 0.31 * Math.sin(a)], [0.4 * Math.cos(b), 0.4 * Math.sin(b)], [0.4 * Math.cos(b + 0.03), 0.4 * Math.sin(b + 0.03)]); } mk('ratchet', Mesh.slab(p, 0.13, 0.015, 2)); }
    mk('pawl', Mesh.slab(soften([[-0.05, -0.05], [0.3, -0.1], [0.32, -0.05], [0.05, 0.06], [-0.05, 0.05]], 0.02, true, 3), 0.1, 0.012, 2));
    mk('mirror', Mesh.lathe(soften([[0.001, -0.05], [0.6, -0.02], [0.62, 0.03], [0.001, 0.0]], 0.01, false), 52)); mk('mirrorRim', Mesh.torus(0.62, 0.045, 44));
    mk('petal', Mesh.slab(soften([[-0.045, 0.3], [0.045, 0.3], [0.135, 0.72], [0.0, 0.84], [-0.135, 0.72]], 0.03, true, 3), 0.05, 0.015, 2));
    const ironD = metal('6c7478', 0.4), drumMat = metal('c08f45', 0.34), glass = { k: 2, c: hex('f2e6cf'), s: [0.06, 0.96, 0, 0] }, off = paint('39405f', 221, 0.5, 0.4), gold = { k: 0, c: hex('ffc64a'), s: [0.3, 0.2, 0.75, 0], p: [3, 0, 0, 0] }, housing = paint('3e4f55', 222, 0.5, 1), stand = paint('50565e', 223, 0.5, 0.7);

    // Stjernevælgeren: fem låse om en midte. Kun den lås, der er spillerens næste mål, lyser, i den farve knappen har på telefonen. Lilla er lagt dybere, fordi scenens lys bleger den til telefonens #7768ee.
    const KEY = { primary: '5a48ee', secondary1: 'e93850', secondary2: '287de8', secondary3: 'f6c834', secondary4: '24af6c' }, LIT = {}, DIM = {}; for (const k in KEY) { LIT[k] = lamp(KEY[k], 1.1); DIM[k] = paint(KEY[k], 250, 0.5, 0.3); }
    const spotW = (r, k, out, z = 0) => { const [x, y] = spotAt(r.dev, k, out); return tp(r.st.m, [x, y, r.dev.D + z]); };
    function star(r, mat, stand) {
      const { dev, st } = r, P = chain(st.m, T(dev.x, dev.H, dev.D)), Rr = dev.r + 0.2, w = dev.hs ? dev.hs + 0.2 : 0.2, open = r.hit < 0.6 ? ss(0.05, 0.1, r.hit) * (1 - ss(0.26, 0.42, r.hit)) : 0, jolt = r.miss < 0.5 ? Math.abs(ring(r.miss, 0.07, 1, 8, 9)) : 0;
      part('device', () => {
        D(tor(Rr, 0.035), chain(P, RX(1.5708)), stand); D(cyl(0.06, 0.08, dev.H - Rr, 0.02), chain(st.m, T(dev.x, (dev.H - Rr) / 2, dev.D)), stand); D(cyl(0.26, 0.32, 0.1, 0.03), chain(st.m, T(dev.x, 0.05, dev.D)), stand); D(cyl(0.07, 0.07, 0.1, 0.02), chain(P, T(0, 0, 0.03), RX(1.5708)), drumMat);
        for (const k in SPOT) { const [x, y] = SPOT[k], a = Math.atan2(y, x), mine = r.act === k, out = mine ? 0.12 * open : 0, shake = mine ? 0.05 * jolt : 0, next = r.ready && r.target === k, m = chain(P, RZ(a));
          D(box(Rr, 0.035, 0.03, 0.01), chain(m, T(Rr / 2, 0, 0)), stand); // sporet, knoppen følger
          D(box(0.13, 0.17, 0.12, 0.03), chain(m, T(dev.r + 0.15 + out, shake, 0)), next ? LIT[k] : mine && r.hit < 0.1 ? DIM[k] : ironD); // den ramte lås slipper farven ved kontakten; ledige låse er mørkt stål, så gul ikke ligner messing; de skydes ud ved rigtigt og ryster ved forkert
        }
      });
      r.cue = r.ready ? { p: spotW(r, r.target, 0.15), c: LIT[r.target].c } : null;
      const head = tp(P, [dev.r * r.knob[0], dev.r * r.knob[1], 0.03]), bar = chain(P, T(dev.r * r.knob[0], dev.r * r.knob[1], -GRIP));
      part('lever', () => { limb(cyl(0.055, 0.055, 0.3, 0.01), 0.3, tp(P, [0, 0, 0.05]), head, td(P, [0, 0, 1]), mat, 0, 1); D(sph(0.1), T(...head), HUEM[r.who]); D(cyl(0.035, 0.035, GRIP, 0.01), chain(bar, T(0, 0, GRIP / 2), RX(1.5708)), mat); });
      part('bar', () => { D(once('bar' + w, () => Mesh.cyl(0.05, 0.05, 2 * w, 0.015, 18)), chain(bar, RZ(1.5708)), rubber('2a2a2e')); for (const x of [-w, w]) D(sph(0.062), chain(bar, T(x, 0, 0)), drumMat); });
    }
    function flag(p, wave, gust, n, m1, m2, wide = 0.36, drop = 0.05) { const str = 0.75 + 0.25 * gust; for (let i = 0; i < n; i++) { const w = wave - i * 0.95, q = add(p, [0.155 * str, -drop * (1.4 - gust) + 0.055 * Math.sin(w) * (0.4 + i * 0.16), 0.05 * Math.cos(w * 0.8)]), d = sub(q, p), m = alongY(mul(add(p, q), 0.5), cross(d, [0, 0, 1]), [0, 0, 1]); D('flag', mul4(m, -(wide - i * wide / 8)), i % 2 ? m2 : m1, true); p = q; } }
    // sejldug på galge: hænger i toppen og slår ud med vinden
    const CLOTH = paint('d9cfb4', 260, 0.7, 0.9), CLOTH2 = paint('b9573c', 261, 0.7, 0.9);
    function sail(t, gust) { for (let c = 0; c < 5; c++) { let p = [7.42 + c * 0.18, 3.38, -2.5]; for (let i = 0; i < 6; i++) { const w = t * 4.2 - i * 0.8 - c * 0.5, q = add(p, [0.05 * gust + 0.012 * Math.sin(w) * i, -0.25, (0.06 + 0.05 * Math.sin(w)) * gust * (0.4 + i * 0.25)]), m = alongY(mul(add(p, q), 0.5), sub(q, p), [0, 0, 1]); D(once('sail', () => Mesh.box(0.185, 0.27, 0.014, 0.004, 1)), m, c === 3 ? CLOTH2 : CLOTH); p = q; } } }
    function mechA(r, t, still_) {
      const { dev, st } = r, H = 0.5, P = chain(st.m, T(dev.x, 0, dev.D + 0.72)), kick = r.miss < 0.6 ? Math.abs(ring(r.miss, 0.08, 1, 5, 7)) : 0;
      star(r, yel, housing); const turn = r.value / 15 * TAU + 0.055 * (r.miss < 0.6 ? ring(r.miss, 0.08, 1, 6, 9) : 0);
      part('ratchet', () => { D(box(0.1, H + 0.1, 0.2, 0.04), chain(P, T(-0.17, H / 2, 0)), housing); D(box(0.4, 0.08, 0.5, 0.03), chain(P, T(-0.08, 0.04, 0)), ironA); limb(cyl(0.035, 0.035, 0.5, 0.008), 0.5, tp(P, [-0.17, 0.12, 0]), tp(st.m, [dev.x, 0.12, dev.D]), [0, 1, 0], steelA);
        D('ratchet', chain(P, T(0, H, 0), RY(1.5708), RZ(turn)), drumMat); D(cyl(0.17, 0.17, 0.2, 0.03), chain(P, T(0.02, H, 0), RZ(1.5708)), HUEM[r.who]); });
      // palen løftes af tanden og falder i hak; ved fejl hopper den uden at fange
      const lift = r.hit < 0.4 ? 0.34 * Math.sin(Math.PI * clamp((r.hit - 0.06) / 0.1, 0, 1)) : 0;
      part('ratchet', () => { D('pawl', chain(P, T(0, H + 0.47, 0.24), RY(1.5708), RZ(-0.28 + lift + kick * 0.95)), yel); D(box(0.06, 0.56, 0.08, 0.02), chain(P, T(-0.12, H + 0.22, 0.25)), housing); });
      const x = COL[r.n - 1], gust = r.gust; // slusen: femten lameller, øverst først
      part('gate', () => { for (let k = 0; k < 15; k++) { const y = 4.72 - k * 0.298, shut = clamp(r.value - k, 0, 1), next = Math.floor(r.value) === k, e = next && r.miss < 0.7 ? 0.5 * kick : 0, bounce = shut > 0 && shut >= 1 && r.score - 1 === k ? 0.12 * ring(r.hit, 0.13, 1, 7, 12) : 0; const a = mix(1.36, 0.1, shut) - e + bounce + (still_ ? 0 : (1 - shut) * 0.05 * Math.sin(t * 7 + k * 0.9 + r.n) * gust); D('blade', chain(T(x, y, -2.16), RX(a)), k % 5 === 4 ? BANDM[r.who] : HUEM[r.who]); D('bladeRod', chain(T(x, y, -2.16), RZ(1.5708)), steelA); }
        D(box(0.09, 0.34, 0.09, 0.02), T(x + 1.26, 4.72 - r.value * 0.298, -1.98), yel); });
      part('gate', () => limb(cyl(0.035, 0.035, 0.5, 0.008), 0.5, tp(P, [-0.1, 0.08, 0]), [x + 1.26, 0.08, -1.98], [0, 1, 0], steelA)); part('gate', () => D(cyl(0.03, 0.03, 4.6, 0.006), T(x + 1.26, 2.38, -1.98), steelA));
      part('gate', () => flag([x + 1.0, 6.02, -2.3], (still_ ? 0.4 : t) * 9 + r.n, gust, 6, HUEM[r.who], BANDM[r.who]));
    }
    function mechB(r, t, still_) {
      const { dev, st } = r, P = chain(st.m, T(dev.x, 0, dev.D + 0.78)), H = 0.82, k = 0.62, c = tp(P, [0, H, 0]), sun = LOOKS.B.dir;
      star(r, brassB, stand); // rigtigt: spejlet retter sig ind efter sol og modtager. Forkert: det vippes mod den lås, der blev ramt, og lyset går forbi
      const aim = norm(add(norm(sub(r.goal, c)), norm(sun))), rest = norm(add(aim, [0.3, -0.5, 0.45])), good = r.hit < 0.7 ? ss(0.03, 0.09, r.hit) * (1 - ss(0.34, 0.6, r.hit)) : 0, bad = r.miss < 0.6 ? ss(0.03, 0.09, r.miss) * (1 - ss(0.36, 0.56, r.miss)) : 0, way = SPOT[r.act] || [0, 0];
      const n = norm(add(mix3(rest, aim, Math.max(good, bad)), [0.55 * way[0] * bad, 0.45 * way[1] * bad, 0])), face = chain(alongY(c, n, [0, 0, 1]), S(k, k, k)); r.face = { c: add(c, mul(n, 0.04)), n };
      part('mirror', () => { D('mirror', face, glass); D('mirrorRim', face, HUEM[r.who]); });
      part('device', () => { D(cyl(0.26, 0.32, 0.1, 0.03), chain(P, T(0, 0.05, 0)), stand); D(cyl(0.05, 0.07, H - 0.12, 0.02), chain(P, T(0, (H - 0.12) / 2, 0)), stand); D(sph(0.09), T(...sub(c, mul(n, 0.07))), brassB); limb(cyl(0.03, 0.03, 0.5, 0.008), 0.5, tp(P, [0, H - 0.2, 0]), tp(st.m, [dev.x, dev.H - dev.r - 0.2, dev.D]), [0, 1, 0], brassB); });
      part('receiver', () => flag([COL[r.n - 1] + 0.83, 3.1, -1.8], (still_ ? 0.4 : t) * 5 + r.n * 1.7, 0.45 + 0.2 * r.gust, 4, HUEM[r.who], BANDM[r.who], 0.2, 0.07));
      const G = r.goal, over = ring(r.hit, 0.14, 0.12, 3.2, 6), turn = -r.value / 15 * TAU - (r.hit < 1.4 ? over : 0);
      part('receiver', () => { const W = chain(T(...G), RX(0.12)); D(cyl(0.2, 0.2, 0.2, 0.04), chain(W, RX(1.5708)), brassB); D(cyl(0.12, 0.12, 0.26, 0.04), chain(W, RX(1.5708)), HUEM[r.who]); D(tor(0.3, 0.03), chain(W, RX(1.5708)), ironB);
        for (let i = 0; i < 15; i++) { const lit = clamp(r.value - i, 0, 1); D('petal', chain(W, RZ(turn + (i + 0.5) / 15 * TAU), T(0, 0, 0.02), RX(0.55 * (1 - lit) - 0.05)), lit > 0.5 ? gold : off); }
        D(box(0.09, 0.2, 0.09, 0.02), chain(W, T(0, -0.98, 0.02)), yel); });
    }
    const HUEM = {}, BANDM = {}; for (const w in HUE) { HUEM[w] = paint(HUE[w], 230 + HUE[w].length, 0.5, 1.2); BANDM[w] = paint('e6dcc4', 240, 0.5, 1.2); }

    const rnd = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
    function softA(s, out) { // vind, støvregn og et lokalt vandslag ved fejl
      const t = s.still ? 0 : s.t;
      if (!s.still) for (let i = 0; i < 56; i++) { const n = i % 4, open = 1 - Math.min(1, s.list[n].value / 15), life = 0.9 + 0.5 * rnd(i, 1), u = (t / life + rnd(i, 2)) % 1, id = Math.floor(t / life + rnd(i, 2)); if (rnd(i, id) > 0.35 + 0.65 * open * s.list[n].gust) continue;
        const x = COL[n] - 1.5 + 2.6 * rnd(i + 9, id) + u * 3.0, y = 0.9 + 3.7 * rnd(i + 5, id) - u * 1.15, z = -1.95 + u * 2.4, d = [0.52, -0.2, 0.36]; out.push({ p: [x, y, z], q: add([x, y, z], mul(d, 0.7)), r: 0.012, c: [0.75, 0.88, 0.88], a: 0.34 * Math.sin(Math.PI * u) }); }
      if (!s.still) for (const side of [-1, 1]) { const u = (t / 3.4 + (side > 0 ? 0.45 : 0)) % 1, n = Math.floor(t / 3.4 + (side > 0 ? 0.45 : 0)), a = u * 3.4; if (a < 1.1) for (let i = 0; i < 16; i++) { const vx = -0.4 + 1.1 * rnd(i, n), vy = 1.6 + 1.7 * rnd(i + 3, n), at = q => [side * 7.7 + (rnd(i, 7) - 0.5) * 1.0 + vx * q, 1.1 + vy * q - 3.2 * q * q, -2.35 + 0.7 * q], p = at(a), q = at(a + 0.05); if (p[1] > 0.05) out.push({ p, q, r: 0.035 + 0.03 * rnd(i, 5), c: [0.82, 0.92, 0.9], a: 0.7 * (1 - ss(0.6, 1.1, a)), over: 0.7 }); } }
      for (const r of s.list) { const a = r.miss - 0.06; if (!r.present || a < 0 || a > 0.55) continue; const o = spotW(r, r.act || 'primary', 0.13), to = tp(r.st.m, [0.05, 1.15, 0.5]), dir = sub(to, o);
        for (let i = 0; i < 20; i++) { const v = 1.5 + 1.6 * rnd(i, r.n), sp = [(rnd(i, 3) - 0.5) * 1.5, 0.5 + 1.9 * rnd(i, 4), (rnd(i, 5) - 0.3) * 1.3], at = q => add(add(o, mul(dir, v * q)), [sp[0] * q, sp[1] * q - 5.2 * q * q, sp[2] * q]), p = at(a), q = at(a + 0.035); if (p[1] < 0.03) continue; out.push({ p, q, r: 0.03 + 0.03 * rnd(i, 6), c: [0.86, 0.97, 0.95], a: 0.9 * (1 - ss(0.3, 0.55, a)), over: 0.75 }); }
        for (let i = 0; i < 4; i++) { const c = add(o, mul(dir, 0.35 + 0.28 * i)); out.push({ p: c, q: add(c, [0.02, 0.02, 0]), r: 0.22 + 1.1 * a + 0.07 * i, c: [0.72, 0.85, 0.85], a: 0.34 * ss(0, 0.05, a) * (1 - ss(0.14, 0.42, a)), over: 0.5 }); } }
    }
    function softB(s, out) { // ét lysbånd: når frem ved rigtigt, dør på dækket ved forkert. Smalt ved spejlet, for det kraftige lys får et skær i billedet, som ellers bleger den næste lås ved siden af
      for (const r of s.list) { if (!r.present) continue; const c = r.face.c;
        const on = r.hit < 0.5 ? ss(0.05, 0.09, r.hit) * (1 - ss(0.28, 0.46, r.hit)) : 0;
        if (on > 0) { const g = ss(0.05, 0.12, r.hit), e = mix3(c, add(r.goal, [0, 0, 0.12]), g); out.push({ p: c, q: e, r: 0.05, r2: 0.3, c: [1.5, 1.02, 0.45], a: 0.18 * on }, { p: c, q: e, r: 0.025, r2: 0.1, c: [1.7, 1.4, 0.85], a: 0.75 * on }, { p: c, q: add(c, [0, 0.01, 0]), r: 0.2, c: [1.6, 1.15, 0.55], a: 0.4 * on }); if (g > 0.9) out.push({ p: r.goal, q: add(r.goal, [0, 0.01, 0.01]), r: 1.15, c: [1.5, 1.0, 0.4], a: 0.26 * on }); }
        const no = r.miss < 0.45 ? ss(0.04, 0.08, r.miss) * (1 - ss(0.2, 0.42, r.miss)) : 0;
        if (no > 0) { const [wx, wy] = SPOT[r.act] || [0, 0], e = [c[0] + 0.35 + 0.75 * wx, Math.max(0.1, c[1] + 0.3 + 0.95 * wy), c[2] + 0.5]; out.push({ p: c, q: e, r: 0.1, r2: 0.26, c: [1.4, 0.55, 0.32], a: 0.75 * no }, { p: add(e, [-0.2, 0, 0]), q: add(e, [0.2, 0, 0.05]), r: 0.13, c: [1.5, 0.6, 0.36], a: 0.8 * no }); } }
    }

    const CAM = { A: { eye: [0.1, 3.5, 17.4], at: [0.1, 2.7, 0], fov: 0.476 }, B: { eye: [0.15, 3.1, 17.4], at: [0.15, 2.5, 0], fov: 0.488 } };
    function view(s) { // rolig indkøring i nedtællingen; ingen ved nedsat bevægelse
      const c = CAM[s.arena], u = s.still || s.round < 0 ? 0 : 1 - ss(0, 2.6, s.t - s.round), side = s.arena === 'A' ? -1 : 1;
      return { ...c, eye: add(c.eye, [side * 2.2 * u, 0.5 * u, -1.2 * u]), at: add(c.at, [side * 0.35 * u, 0, 0]) };
    }
    function frame(s) {
      items.length = 0; for (const i of still[s.arena]) items.push(i);
      const blobs = [], lamps = [], soft = [], gustAt = x => s.still ? 0.7 : 0.62 + 0.38 * Math.sin(s.t * 0.9 - x * 0.22) * Math.sin(s.t * 0.37 + 1);
      for (const r of s.list) {
        r.gust = gustAt(COL[r.n - 1]) * (r.miss < 1 && r.present ? 1 + 0.7 * (1 - r.miss) : 1);
        part('m' + r.n, () => (s.arena === 'A' ? mechA : mechB)(r, s.t, s.still));
        if (r.present) {
          const b = r.b; if (r.who === 'orange') part('orange', () => orange({ orange: b, t: s.still ? 9 : s.t, magnet: r.magnet })); else if (r.who === 'teal') part('teal', () => teal({ teal: b })); else { const from = items.length; (r.who === 'bulder' ? bulder : fjeder)(b); for (let i = from; i < items.length; i++) items[i].robot = r.who; }
          if (b.feet) for (const q of ['N', 'F']) { const p = tp(b.feet[q].m, [0, 0, 0.1]); blobs.push(p[0], p[2], Math.max(0, b.feet[q].height), 0.44); } else if (b.tri) { for (const l of b.tri.slice(0, 2)) blobs.push(l.foot[0], l.foot[2], l.up, 0.24); } else for (const x of [-0.47, 0.47]) { const p = tp(b.base, [x, 0, 0]); blobs.push(p[0], p[2], 0, 0.62); }
          const c = b.tri ? b.tri[2].foot : b.p; blobs.push(c[0], c[2], b.tri ? b.tri[2].up : Math.max(0, b.p[1] - 0.25) * 0.8, b.tri ? 0.24 : 0.9);
        } else blobs.push(99, 99, 0, 1, 99, 99, 0, 1, 99, 99, 0, 1);
        blobs.push(r.pivot[0], r.pivot[2], 0, 0.5);
        const pop = r.present && r.hit < 0.6 ? ss(0.06, 0.1, r.hit) * Math.exp(-Math.max(0, r.hit - 0.1) * 6) : 0;
        if (s.arena === 'A') lamps.push(...add(r.pivot, [0.1, 0.55, 0.55]), 0.16 + 0.7 * pop); else lamps.push(...add(r.goal, [0, -0.2, 0.9]), 0.05 + 1.0 * pop);
      }
      if (s.arena === 'A') part('stage', () => sail(s.still ? 0.4 : s.t, s.list[3].gust));
      (s.arena === 'A' ? softA : softB)(s, soft);
      for (const { cue } of s.list) if (cue) { const p = add(cue.p, mul(norm(sub(cue.p, CAM[s.arena].eye)), 0.14)); soft.push({ p, q: add(p, [0, 0.01, 0]), r: 0.3, c: cue.c, a: 0.6, over: 0.6 }); } // målets skær lige bag låsen, så låsen selv står skarpt
      return { items, view: { ...view(s), look: s.arena, key: LOOKS[s.arena].dir, sun: [9.6, 7], core: [0, -50, 0], glow: 0, lamps, t: s.still ? 4 : s.t, blobs, soft } };
    }
    // verdenspunkt -> andel af billedet
    const project = (p, v) => { const z = norm(sub(v.at, v.eye)), x = norm(cross(z, [0, 1, 0])), y = cross(x, z), d = sub(p, v.eye), w = d[0] * z[0] + d[1] * z[1] + d[2] * z[2], k = Math.tan(v.fov / 2) * w, f = a => d[0] * a[0] + d[1] * a[1] + d[2] * a[2]; return [0.5 + f(x) / k / 2 * 9 / 16, 0.5 - f(y) / k / 2, w]; };
    return { frame, project, still };
  }
  window.BAS = { build, looks };
})();
