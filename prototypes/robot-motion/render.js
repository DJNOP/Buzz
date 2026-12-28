'use strict';
// Lille WebGL2-renderer: meshbyggere, skyggekort med blød halvskygge, malet materiale, AO og glød.
(function () {
  const { sub, mul, add, cross, norm, dot, len, mix, mm } = window.BM;

  // ---------- meshbyggere: {p, n, i} ----------
  const Mesh = {
    // kasse med afrundede kanter; kantlyset er det, der får metal til at ligne metal
    box(w, h, d, r, seg = 4) {
      const m = { p: [], n: [], i: [] }, half = [w / 2, h / 2, d / 2]; r = Math.min(r, ...half);
      const line = a => { const o = []; for (let k = 0; k <= seg; k++) o.push(-a + r - r * Math.tan((1 - k / seg) * Math.PI / 4)); return [...o, ...o.map(x => -x).reverse()]; };
      for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
        const u = (ax + 1) % 3, v = (ax + 2) % 3, U = line(half[u]), W = line(half[v]), base = m.p.length / 3;
        for (const a of U) for (const b of W) {
          const q = []; q[ax] = s * half[ax]; q[u] = a; q[v] = b;
          const inn = q.map((x, k) => Math.max(-half[k] + r, Math.min(half[k] - r, x))), n = norm(sub(q, inn));
          m.p.push(...add(inn, mul(n, r))); m.n.push(...n);
        }
        const N = W.length;
        for (let a = 0; a < U.length - 1; a++) for (let b = 0; b < N - 1; b++) {
          const k = base + a * N + b, t = s > 0 ? [k, k + N, k + 1, k + 1, k + N, k + N + 1] : [k, k + 1, k + N, k + 1, k + N + 1, k + N];
          m.i.push(...t);
        }
      }
      return m;
    },
    // afrund hjørner i en 2D-profil
    soften(pts, r, closed, seg = 5) {
      const o = [], N = pts.length;
      pts.forEach((p, k) => {
        if (!closed && (k === 0 || k === N - 1)) return o.push(p);
        const a = pts[(k + N - 1) % N], b = pts[(k + 1) % N], rr = p[2] ?? r;
        const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), ra = Math.min(rr, la * 0.48), rb = Math.min(rr, lb * 0.48);
        const A = [mix(p[0], a[0], ra / la), mix(p[1], a[1], ra / la)], B = [mix(p[0], b[0], rb / lb), mix(p[1], b[1], rb / lb)];
        for (let s = 0; s <= seg; s++) { const t = s / seg, q = 1 - t; o.push([q * q * A[0] + 2 * q * t * p[0] + t * t * B[0], q * q * A[1] + 2 * q * t * p[1] + t * t * B[1]]); }
      });
      return o;
    },
    // drejet form om y; profil fra bund til top
    lathe(prof, seg = 40) {
      const m = { p: [], n: [], i: [] }, P = prof.length;
      const nr = prof.map((_, k) => { const a = prof[Math.max(0, k - 1)], b = prof[Math.min(P - 1, k + 1)], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
      for (let s = 0; s <= seg; s++) { const a = s / seg * 2 * Math.PI, c = Math.sin(a), d = Math.cos(a); prof.forEach((q, k) => { m.p.push(q[0] * c, q[1], q[0] * d); m.n.push(nr[k][0] * c, nr[k][1], nr[k][0] * d); }); }
      for (let s = 0; s < seg; s++) for (let k = 0; k < P - 1; k++) { const a = s * P + k, b = a + P; m.i.push(a, b, a + 1, a + 1, b, b + 1); }
      return m;
    },
    cyl(r0, r1, h, b = 0.03, seg = 28) { return Mesh.lathe(Mesh.soften([[0.0001, -h / 2], [r0, -h / 2], [r1, h / 2], [0.0001, h / 2]], b), seg); },
    sphere(r, sy = 1, seg = 36) { const pr = []; for (let k = 0; k <= 20; k++) { const a = -Math.PI / 2 + k / 20 * Math.PI; pr.push([Math.max(1e-4, r * Math.cos(a)), r * sy * Math.sin(a)]); } return Mesh.lathe(pr, seg); },
    // ekstruderet, affaset polygon (mod uret, stjerneformet om midten)
    slab(poly, depth, bev, seg = 5) {
      const m = { p: [], n: [], i: [] }, N = poly.length;
      const cx = poly.reduce((a, p) => a + p[0], 0) / N, cy = poly.reduce((a, p) => a + p[1], 0) / N;
      const nn = poly.map((p, k) => { const a = poly[(k + N - 1) % N], b = poly[(k + 1) % N], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
      const rings = []; for (let k = 0; k <= seg; k++) { const a = -Math.PI / 2 + k / seg * Math.PI / 2; rings.push([a, -depth / 2 + bev]); } for (let k = 0; k <= seg; k++) rings.push([k / seg * Math.PI / 2, depth / 2 - bev]);
      for (const [a, z] of rings) poly.forEach((p, k) => { const o = bev * (Math.cos(a) - 1); m.p.push(p[0] + nn[k][0] * o, p[1] + nn[k][1] * o, z + bev * Math.sin(a)); m.n.push(nn[k][0] * Math.cos(a), nn[k][1] * Math.cos(a), Math.sin(a)); });
      for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < N; k++) { const a = r * N + k, b = r * N + (k + 1) % N; m.i.push(a, b, a + N, b, b + N, a + N); }
      for (const s of [0, 1]) { const base = m.p.length / 3, ring = s ? (rings.length - 1) * N : 0, z = s ? depth / 2 : -depth / 2; m.p.push(cx, cy, z); m.n.push(0, 0, s ? 1 : -1); for (let k = 0; k < N; k++) { m.p.push(m.p[(ring + k) * 3], m.p[(ring + k) * 3 + 1], z); m.n.push(0, 0, s ? 1 : -1); } for (let k = 0; k < N; k++) { const a = base + 1 + k, b = base + 1 + (k + 1) % N; m.i.push(...(s ? [base, a, b] : [base, b, a])); } }
      return m;
    },
    // rør langs en kurve
    tube(pts, r, closed, seg = 14) {
      const m = { p: [], n: [], i: [] }, N = pts.length; let x = null;
      const M = closed ? N + 1 : N;
      for (let k = 0; k < M; k++) {
        const p = pts[k % N], a = closed ? pts[(k + N - 1) % N] : pts[Math.max(0, k - 1)], b = closed ? pts[(k + 1) % N] : pts[Math.min(N - 1, k + 1)], y = norm(sub(b, a));
        if (!x) { x = cross(y, [0, 0, 1]); if (len(x) < 0.1) x = cross(y, [1, 0, 0]); }
        x = norm(sub(x, mul(y, dot(x, y)))); const z = cross(x, y);
        for (let s = 0; s <= seg; s++) { const q = s / seg * 2 * Math.PI, n = add(mul(x, Math.cos(q)), mul(z, Math.sin(q))); m.p.push(...add(p, mul(n, r))); m.n.push(...n); }
      }
      const S1 = seg + 1; for (let k = 0; k < M - 1; k++) for (let s = 0; s < seg; s++) { const a = k * S1 + s, b = a + S1; m.i.push(a, a + 1, b, a + 1, b + 1, b); }
      return m;
    },
    torus(R, r, seg = 40) { return Mesh.tube(Array.from({ length: seg }, (_, k) => [R * Math.cos(k / seg * 6.28318), 0, R * Math.sin(k / seg * 6.28318)]), r, true, 12); },
    // deformér med numerisk korrekte normaler
    warp(m, f) {
      const e = 1e-3;
      for (let k = 0; k < m.p.length; k += 3) {
        const p = m.p.slice(k, k + 3), n = m.n.slice(k, k + 3), q = f(p);
        const J = [0, 1, 2].map(a => { const d = p.slice(); d[a] += e; return mul(sub(f(d), q), 1 / e); });
        const c = add(add(mul(cross(J[1], J[2]), n[0]), mul(cross(J[2], J[0]), n[1])), mul(cross(J[0], J[1]), n[2]));
        for (let a = 0; a < 3; a++) { m.p[k + a] = q[a]; m.n[k + a] = norm(c)[a]; }
      }
      return m;
    }
  };

  // ---------- shadere ----------
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;\n';
  const NOISE = `
uint hs(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;return v.x;}
float h3(ivec3 p){return float(hs(uvec3(p+ivec3(32768)))>>8u)/16777215.;}
float vn(vec3 p){ivec3 i=ivec3(floor(p));vec3 f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+ivec3(1,0,0)),f.x),mix(h3(i+ivec3(0,1,0)),h3(i+ivec3(1,1,0)),f.x),f.y),
  mix(mix(h3(i+ivec3(0,0,1)),h3(i+ivec3(1,0,1)),f.x),mix(h3(i+ivec3(0,1,1)),h3(i+ivec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return .55*vn(p)+.29*vn(p*2.1+7.)+.16*vn(p*4.3+19.);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
  const VS = HEAD + `layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;uniform mat4 uM,uVP,uL;out vec3 vW,vN,vO,vON;out vec4 vS;
void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vO=aP;vON=aN;vN=transpose(inverse(mat3(uM)))*aN;vS=uL*w;gl_Position=uVP*w;}`;
  const SHVS = HEAD + `layout(location=0)in vec3 aP;uniform mat4 uM,uL;void main(){gl_Position=uL*uM*vec4(aP,1.);}`;
  const SHFS = HEAD + `void main(){}`;
  const FS = HEAD + NOISE + `
in vec3 vW,vN,vO,vON;in vec4 vS;layout(location=0)out vec4 o;
uniform vec3 uEye,uKey,uC,uC2,uCoreP;uniform float uCoreG,uT;uniform int uK;uniform vec4 uMat;/*rough,metal,emis,wear*/uniform vec4 uP;uniform vec4 uBlob[8];
uniform sampler2D uSh;
float shadow(vec3 N){
 vec3 q=vS.xyz/vS.w*.5+.5;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return 1.;
 float bias=.0012+.0035*(1.-max(dot(N,uKey),0.)),a0=ign(gl_FragCoord.xy)*6.2832,occ=0.,n=0.;
 for(int i=0;i<12;i++){float r=sqrt((float(i)+.5)/12.),a=a0+float(i)*2.39996;float d=texture(uSh,q.xy+r*.014*vec2(cos(a),sin(a))).r;if(d<q.z-bias){occ+=d;n+=1.;}}
 if(n<.5)return 1.;float w=clamp((q.z-occ/n)*.16,.0009,.013),s=0.;
 for(int i=0;i<24;i++){float r=sqrt((float(i)+.5)/24.),a=a0+float(i)*2.39996;s+=step(q.z-bias-w*.35,texture(uSh,q.xy+r*w*vec2(cos(a),sin(a))).r);}
 return s/24.;}
vec3 env(vec3 d){ // forenklet værksted: varm himmelåbning bag, blødt loftslys, mørkt dæk
 vec3 c=mix(vec3(.10,.065,.085),vec3(.20,.20,.34),smoothstep(-.3,.7,d.y));
 float w=smoothstep(.05,-.35,d.z)*smoothstep(-.15,.05,d.y)*smoothstep(.85,.55,d.y);c+=w*mix(vec3(1.5,.72,.42),vec3(.45,.42,.85),smoothstep(0.,.55,d.y));
 float s=smoothstep(.80,.93,dot(d,normalize(vec3(-.5,.75,.6))));c+=s*vec3(2.6,2.35,2.);
 c+=smoothstep(.9,.97,dot(d,normalize(vec3(.85,.35,.5))))*vec3(.7,.8,1.2);return c;}
void main(){
 vec3 N=normalize(vN),V=normalize(uEye-vW),b=uC;float rough=uMat.x,metal=uMat.y,em=uMat.z,wear=uMat.w,ao=1.;
 if(dot(N,V)<-.12)N=-N;
 float curv=length(fwidth(normalize(vON)))/max(length(fwidth(vO)),1e-5);
 if(uK==0){ // malet metal: penselstrøg, slid på kanter, snavs nedad
  float br=fbm(vec3(vO.x*3.,vO.y*9.,vO.z*3.)+uP.x),bl=fbm(vO*1.7+uP.x+4.);
  b*=.80+.26*br+.20*bl;b=mix(b,b*vec3(.86,.80,1.02),smoothstep(.45,.75,bl)*.5);
  float edge=smoothstep(4.,13.,curv)*wear;float chip=smoothstep(.60,.70,fbm(vO*11.+uP.x)+edge*.2-.06)*wear;
  b=mix(b,b*1.35+.05,edge*.55);b=mix(b,vec3(.17,.14,.15),chip*.75*step(.04,wear));rough=mix(rough,.5,chip);rough+=.14*(br-.5);
  b*=mix(1.,.72,smoothstep(.5,-.6,N.y)*.6);
 }else if(uK==1){b*=.85+.3*fbm(vO*14.);}
 else if(uK==2){float s=fbm(vec3(vO.x*30.,vO.y*3.,vO.z*30.));b*=.75+.5*s;rough+=.2*(s-.5);b=mix(b,b*1.5,smoothstep(4.,13.,curv)*.4);}
 else if(uK==4){ // dæk: brede planker med messingring, bevidst roligt
  float pw=.92,id=floor(vW.x/pw+.5),fx=abs(fract(vW.x/pw+.5)-.5)*pw,L=5.2,oz=h3(ivec3(int(id),3,1))*L,jz=floor((vW.z+oz)/L),fz=(.5-abs(fract((vW.z+oz)/L)-.5))*L;
  float tone=h3(ivec3(int(id),int(jz),7));float g=fbm(vec3(vW.x*7.+tone*30.,vW.z*.75,tone*9.)),g2=fbm(vec3(vW.x*38.,vW.z*2.2,tone*5.));
  b=mix(uC,uC2,tone*.55+.45*g);b*=.82+.28*g2;float gap=smoothstep(.46,.452,fx)*smoothstep(.008,.02,fz);
  float bev=smoothstep(.44,.40,fx);b*=mix(.62,1.,bev)*mix(.22,1.,gap);
  float nail=smoothstep(.028,.018,length(vec2(fx-.34,fz-.14)));b=mix(b,vec3(.10,.08,.09),nail);
  float d=length(vW.xz-vec2(.3,.2));float ring=smoothstep(.05,.035,abs(d-3.55));b=mix(b,vec3(.42,.27,.13),ring*.8);metal=ring*.7;
  b*=mix(1.,.72,smoothstep(.45,.75,fbm(vec3(vW.x*.5,2.,vW.z*.6))));rough=.42+.25*g-.1*ring;
  for(int i=0;i<8;i++){vec4 q=uBlob[i];vec2 e=(vW.xz-q.xy)/(q.w*(1.+q.z*.6));ao*=1.-.72*exp(-dot(e,e)*1.6)/(1.+q.z*q.z*9.+q.z*3.);}
 }else if(uK==7){ // skrogplader
  vec2 q=vec2(vW.x+vW.z,vW.y);float g=fbm(vec3(q*vec2(1.2,4.),1.)),px=abs(fract(q.x/1.9)-.5)*1.9,py=abs(fract(q.y/1.5+.2)-.5)*1.5;
  b=mix(uC,uC2,g*.8);b*=mix(.45,1.,smoothstep(.945,.925,px)*smoothstep(.745,.725,py));
  vec2 rv=vec2(abs(px-.86),abs(fract(q.y/.3)-.5)*.3);b=mix(b,b*1.9,smoothstep(.03,.018,length(rv)));b*=.75+.4*fbm(vW*2.3);
  b*=mix(.55,1.,smoothstep(-.1,1.4,vW.y));
 }
 float eyeGlow=0.;
 if(uK==5){ // øje: blik, iris og fysisk låg i samme kugle
  vec3 n=normalize(vO);vec3 G=uC2;float a=acos(clamp(dot(n,G),-1.,1.));float ps=uP.w;
  b=vec3(.93,.90,.82)*(.86+.14*smoothstep(1.3,.4,a));
  vec3 iris=uCoreP*0.+uBlob[0].xyz;float ir=smoothstep(ps+.215,ps+.185,a);b=mix(b,iris*(.6+.9*smoothstep(ps,ps+.2,a)),ir);b=mix(b,vec3(.012,.01,.02),smoothstep(ps+.02,ps-.01,a));
  vec3 hl=normalize(G+vec3(-.17,.24,0.));float c=smoothstep(.135,.105,acos(clamp(dot(n,hl),-1.,1.)));hl=normalize(G+vec3(.14,-.15,0.));c+=.5*smoothstep(.07,.05,acos(clamp(dot(n,hl),-1.,1.)));
  float top=mix(1.12,-.35,uP.x)+uP.y*n.x,bot=-1.02+.55*uP.z;float under=smoothstep(top+.0,top-.28,n.y);b*=mix(.45,1.,under);c*=step(n.y,top-.02);
  float lid=max(smoothstep(top-.012,top+.012,n.y),smoothstep(bot+.012,bot-.012,n.y));
  float crease=smoothstep(.05,.0,abs(n.y-top-.03));b=mix(b,uC*(1.-.45*crease*step(top,n.y)),lid);rough=mix(.12,.5,lid);eyeGlow=(1.-lid);b+=c*vec3(1.)*(1.-lid)*1.6;
 }
 if(uK==8){vec3 n=normalize(vO);float f=max(dot(N,V),0.),sw=fbm(n*2.6+vec3(0.,uT*.55,uT*.35));
  vec3 c=mix(vec3(.42,1.,.10),vec3(1.,.98,.55),smoothstep(.35,.7,sw))*(1.1+1.3*pow(f,1.5));c=mix(c,vec3(1.5,1.55,1.1),smoothstep(.75,1.,f));o=vec4(c*uCoreG*1.25,1.);return;}
 if(uK==3){o=vec4(b*em,.9);return;}
 vec3 L=uKey,H=normalize(L+V);float sh=shadow(N);
 float nl=dot(N,L),dif=max(nl,0.);dif=mix(dif,smoothstep(-.12,1.,nl),.35)*sh;
 vec3 kc=vec3(3.05,2.72,2.30),amb=mix(vec3(.25,.155,.14),vec3(.34,.34,.52),N.y*.5+.5);amb+=vec3(.30,.16,.10)*max(-N.z,0.);
 vec3 lit=b*(1.-metal*.85)*(kc*dif*.78+amb*ao);
 float r2=max(rough*rough,.02),nh=max(dot(N,H),0.),D=r2*r2/pow(nh*nh*(r2*r2-1.)+1.,2.)/3.14,nv=max(dot(N,V),.03);
 vec3 F0=mix(vec3(.045),b,metal),F=F0+(1.-F0)*pow(1.-nv,5.)*(1.-rough*.75);
 lit+=kc*D*F0*dif*.45*(uK==5?.4:1.);
 vec3 R=reflect(-V,N);lit+=env(R)*F*mix(1.,.38,rough)*mix(.7,1.,sh)*ao*(uK==4?.55:1.);
 // modlys fra himmelåbningen tegner silhuetten op
 vec3 RL=normalize(vec3(.35,.42,-.85));float rim=pow(1.-nv,2.4)*smoothstep(-.25,.6,dot(N,RL));lit+=vec3(1.7,.92,.58)*rim*(b*.6+.22)*(uK==4||uK==7?0.:1.15);
 vec3 fl=normalize(vec3(.85,.3,.45));lit+=b*vec3(.30,.36,.62)*max(dot(N,fl),0.)*.75*(1.-metal*.5);
 vec3 cd=uCoreP-vW;if(uK!=5){float d2=dot(cd,cd);cd/=sqrt(d2);lit+=(b*(1.-metal*.5)*max(dot(N,cd)*.8+.2,0.)+.25*pow(max(dot(N,normalize(cd+V)),0.),40.))*vec3(.62,1.,.22)*uCoreG*2.1/(1.+d2*1.5);}
 lit+=b*em;
 float fog=1.-exp(-max(length(uEye-vW)-19.,0.)*.022);lit=mix(lit,vec3(.30,.18,.34),fog);
 o=vec4(lit,uK==5?.5:0.);}`;
  const SKY = HEAD + NOISE + `
in vec2 u;out vec4 o;uniform float uT,uTan;uniform vec3 uX,uY,uZ;
// malede skylag: cirkler langs en bølget kant, lyst oppefra og bagfra
vec2 cum(float x,float s,float seed){float best=-9.,n=0.;for(int k=0;k<2;k++){float w=k==0?1.:.43,i0=floor(x/(s*w));for(int j=-1;j<=1;j++){float i=i0+float(j);float h=h3(ivec3(int(i),int(seed),k)),h2=h3(ivec3(int(i),int(seed)+9,k));
 float r=s*w*(.80+.22*h2),dx=x-(i+.5+.5*(h-.5))*s*w,y0=(h2-.5)*s*.22+(k==1?s*.34:0.);if(abs(dx)<r){float y=y0+sqrt(r*r-dx*dx)*.85;if(y>best){best=y;n=dx/r;}}}}return vec2(best,n);}
void main(){vec3 d=normalize(uZ+uX*u.x*uTan*16./9.+uY*u.y*uTan);float az=d.x/-d.z,el=d.y/-d.z;
 vec3 c=mix(vec3(.95,.46,.26),vec3(.56,.25,.34),smoothstep(-.10,.05,el));c=mix(c,vec3(.17,.14,.36),smoothstep(.0,.15,el));c=mix(c,vec3(.055,.07,.22),smoothstep(.10,.27,el));
 float sun=length(vec2(az-.16,(el+.045)*1.15));c+=vec3(1.,.55,.25)*.55*exp(-sun*sun*38.)+vec3(1.,.85,.6)*smoothstep(.052,.046,sun)*.85;
 float wi=fbm(vec3(az*5.+uT*.004,el*34.+az*3.,3.));c=mix(c,vec3(.95,.60,.55),smoothstep(.52,.74,wi)*.30*smoothstep(-.08,.08,el)*smoothstep(.36,.12,el));
 for(int i=0;i<5;i++){float f=float(i),s=mix(.045,.17,f/4.),x=az+uT*(.0011+.0011*f)+f*1.37;vec2 q=cum(x,s,f*3.+2.);float base=-.085-f*.043+.030*sin(x*4.+f*2.)+.02*sin(x*9.+f);
  float e=el-(base+q.x*.62);float m=smoothstep(.0025+.0012*f,-.0025-.0012*f,e);
  float up=smoothstep(-s*1.1,0.,e);float tex=fbm(vec3(x*26./(1.+f*.5),el*30./(1.+f*.5),f));
  float side=.5+.5*q.y*(az<.16?1.:-1.);
  vec3 lo=mix(vec3(.38,.20,.30),vec3(.10,.085,.21),f/4.),hi=mix(vec3(.80,.42,.34),vec3(.44,.25,.36),f/4.);
  vec3 cc=mix(lo,hi,up*(.35+.65*side)*(.72+.5*tex));cc+=vec3(1.,.50,.26)*.42*smoothstep(-.012,0.,e)*side;c=mix(c,cc,m);}
 o=vec4(c*.92,.75);}`;
  const FSQ = HEAD + `out vec2 u;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);u=p;gl_Position=vec4(p,1.,1.);}`;
  const GLOWV = HEAD + `uniform mat4 uVP;uniform vec3 uCoreP,uX,uY;uniform float uR;out vec2 u;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;u=p;gl_Position=uVP*vec4(uCoreP+(uX*p.x+uY*p.y)*uR,1.);}`;
  const GLOWF = HEAD + `in vec2 u;out vec4 o;uniform float uCoreG;void main(){float r=length(u);float a=exp(-r*r*5.5)*smoothstep(1.,.6,r);o=vec4(vec3(.55,1.,.18)*a*.42*uCoreG,0.);}`;
  const BRIGHT = HEAD + `in vec2 u;out vec4 o;uniform sampler2D a;uniform vec2 px;void main(){vec2 q=u*.5+.5;vec4 c=vec4(0.);for(int y=0;y<4;y++)for(int x=0;x<4;x++)c+=min(texture(a,q+(vec2(x,y)-1.5)*px),vec4(6.));c/=16.;float l=max(c.r,max(c.g,c.b));o=vec4(c.rgb*smoothstep(1.05,2.2,l),1.);}`;
  const BLUR = HEAD + `in vec2 u;out vec4 o;uniform sampler2D a;uniform vec2 px;void main(){vec2 q=u*.5+.5;vec3 c=vec3(0.);float w=0.;for(int i=-8;i<=8;i++){float k=exp(-float(i*i)/22.);c+=k*texture(a,q+px*float(i)).rgb;w+=k;}o=vec4(c/w,1.);}`;
  const AO = HEAD + NOISE + `in vec2 u;out vec4 o;uniform sampler2D a;uniform float uTan;
float Z(vec2 q){float d=texture(a,q).r;return 240./(121.-119.*(d*2.-1.));}
vec3 P(vec2 q){float z=Z(q);return vec3((q*2.-1.)*vec2(16./9.,1.)*uTan*z,-z);}
void main(){vec2 q=u*.5+.5;vec3 p=P(q);if(-p.z>40.){o=vec4(1.);return;}vec2 e=1./vec2(textureSize(a,0));
 vec3 x1=P(q+vec2(e.x,0.))-p,x2=p-P(q-vec2(e.x,0.)),y1=P(q+vec2(0.,e.y))-p,y2=p-P(q-vec2(0.,e.y));
 vec3 N=normalize(cross(abs(x1.z)<abs(x2.z)?x1:x2,abs(y1.z)<abs(y2.z)?y1:y2));float s=0.,r0=.55/(-p.z*uTan*2.),an=ign(gl_FragCoord.xy)*6.2832;
 for(int i=0;i<16;i++){float f=(float(i)+.5)/16.,t=an+float(i)*2.39996;vec3 v=P(q+vec2(cos(t)*9./16.,sin(t))*r0*sqrt(f))-p;float d=length(v);s+=max(dot(N,v)/(d+1e-4)-.12,0.)*smoothstep(.75,.15,d);}
 o=vec4(vec3(clamp(1.-s/16.*2.3,0.,1.)),1.);}`;
  const POST = HEAD + NOISE + `in vec2 u;out vec4 o;uniform sampler2D a,b1,b2,ao;
void main(){vec2 q=u*.5+.5;vec4 s=texture(a,q);vec2 e=1./vec2(textureSize(ao,0));float k=0.;for(int y=-2;y<2;y++)for(int x=-2;x<2;x++)k+=texture(ao,q+(vec2(x,y)+.5)*e).r;k/=16.;
 vec3 c=s.rgb*mix(mix(vec3(.16,.10,.20),vec3(1.),k),vec3(1.),clamp(s.a*1.35,0.,1.));
 c+=texture(b1,q).rgb*.42+texture(b2,q).rgb*.55;
 c*=1.-.42*pow(length(u*vec2(.80,.72)),3.2);c*=.80;
 c=(c*(1.9*c+.06))/(c*(1.65*c+.62)+.12);c=mix(vec3(dot(c,vec3(.25,.6,.15))),c,1.10);
 c=pow(clamp(c,0.,1.),vec3(1./2.2));o=vec4(c+(ign(gl_FragCoord.xy)-.5)/255.,1.);}`;

  // bløde, gennemsigtige strøg fra p til q: lys, damp og vand. s.over = 1 dækker, 0 lægger lys til
  const SOFTV = HEAD + `uniform mat4 uVP;uniform vec3 uA,uB,uE;uniform vec2 uR;out vec2 u;out float vL;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);vec3 d=uB-uA,m=mix(uA,uB,p.y);float l=length(d);vec3 y=l>1e-4?d/l:vec3(0.,1.,0.),x=normalize(cross(y,uE-m));float r=mix(uR.x,uR.y,p.y);
 vec3 w=m+x*(p.x*2.-1.)*r+y*(p.y*2.-1.)*r;u=p*2.-1.;vL=l/max(r,1e-4);gl_Position=uVP*vec4(w,1.);}`;
  const SOFTF = HEAD + `in vec2 u;in float vL;out vec4 o;uniform vec4 uC;uniform float uOver;void main(){float e=max(abs(u.y)*(vL*.5+1.)-vL*.5,0.);float a=uC.a*pow(max(1.-u.x*u.x-e*e,0.),1.5);o=vec4(uC.rgb*a,a*uOver);}`;

  // ---------- opsætning ----------
  // looks: { navn: { main(FS), sky } } giver en scene sit eget lys og sin egen himmel. Uden looks er alt som før.
  function create(canvas, looks = {}) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) return null;
    const hdr = !!gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('OES_texture_float_linear');
    const prog = (vs, fs) => {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
      const L = {}; return { p, l: n => n in L ? L[n] : (L[n] = gl.getUniformLocation(p, n)) };
    };
    const P = { main: prog(VS, FS), shadow: prog(SHVS, SHFS), sky: prog(FSQ, SKY), glow: prog(GLOWV, GLOWF), bright: prog(FSQ, BRIGHT), blur: prog(FSQ, BLUR), ao: prog(FSQ, AO), post: prog(FSQ, POST) };
    const LOOK = {}; for (const k in looks) LOOK[k] = { main: prog(VS, looks[k].main(FS)), sky: prog(FSQ, HEAD + NOISE + looks[k].sky) };
    const soft = Object.keys(looks).length ? prog(SOFTV, SOFTF) : null;
    const empty = gl.createVertexArray();
    const mesh = m => {
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      [m.p, m.n].forEach((d, k) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 0, 0); });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.i), gl.STATIC_DRAW); gl.bindVertexArray(null);
      return { vao, n: m.i.length };
    };
    const tex = (w, h, i, f, t, filter) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, null); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return x; };
    const color = (w, h) => hdr ? tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR) : tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    const depth = (w, h) => tex(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
    const fbo = (c, d) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (c) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); return f; };
    const SM = 2048, shT = depth(SM, SM), shF = fbo(null, shT); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    let W = 0, H = 0, R = null;
    function resize(w, h) {
      if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h;
      if (R) { R.tex.forEach(t => gl.deleteTexture(t)); R.fb.forEach(f => gl.deleteFramebuffer(f)); R.rb.forEach(r => gl.deleteRenderbuffer(r)); }
      const fmt = hdr ? gl.RGBA16F : gl.RGBA8, smp = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), rb = [gl.createRenderbuffer(), gl.createRenderbuffer()];
      const ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
      [[fmt, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([f, a], k) => { gl.bindRenderbuffer(gl.RENDERBUFFER, rb[k]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, rb[k]); });
      const c = color(w, h), d = depth(w, h), q = [w >> 2, h >> 2], e = [w >> 4, h >> 4], hf = [w >> 1, h >> 1];
      const t = [c, d, color(...q), color(...q), color(...e), color(...e), tex(hf[0], hf[1], gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR)];
      const f = [ms, fbo(c, d), ...t.slice(2).map(x => fbo(x))];
      R = { tex: t, fb: f, rb, q, e, hf };
    }
    const bind = (p, n, unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.l(n), unit); };
    const pass = (p, target, w, h, set) => { gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, w, h); set(p); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };

    // items: {mesh, m, mat:{c,c2,k,s:[rough,metal,emis,wear],p,iris}, noShadow}
    function render(items, f) {
      const { eye, at, fov } = f, look0 = LOOK[f.look], key = norm(f.key || [-0.42, 0.98, 0.62]), [sw, sh] = f.sun || [8, 7], tan = Math.tan(fov / 2), n = 1, far = 120;
      const z = norm(sub(at, eye)), x = norm(cross(z, [0, 1, 0])), y = cross(x, z);
      const look = (e, X, Y, Zf) => [X[0], Y[0], -Zf[0], 0, X[1], Y[1], -Zf[1], 0, X[2], Y[2], -Zf[2], 0, -dot(X, e), -dot(Y, e), dot(Zf, e), 1];
      const proj = [1 / (tan * 16 / 9), 0, 0, 0, 0, 1 / tan, 0, 0, 0, 0, -(far + n) / (far - n), -1, 0, 0, -2 * far * n / (far - n), 0], VP = mm(proj, look(eye, x, y, z));
      const lz = mul(key, -1), lx = norm(cross(lz, [0, 1, 0])), ly = cross(lx, lz), le = add([0, 1.6, -0.6], mul(key, 14));
      const LP = mm([1 / sw, 0, 0, 0, 0, 1 / sh, 0, 0, 0, 0, -2 / 27, 0, 0, 0, -(28 + 1) / 27, 1], look(le, lx, ly, lz));
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.depthMask(true);
      const s = P.shadow; gl.useProgram(s.p); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(s.l('uL'), false, LP);
      for (const it of items) if (!it.noShadow) { gl.uniformMatrix4fv(s.l('uM'), false, it.m); gl.bindVertexArray(it.mesh.vao); gl.drawElements(gl.TRIANGLES, it.mesh.n, gl.UNSIGNED_INT, 0); }
      const g = look0 ? look0.main : P.main; gl.useProgram(g.p); gl.bindFramebuffer(gl.FRAMEBUFFER, R.fb[0]); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      bind(g, 'uSh', 0, shT); gl.uniformMatrix4fv(g.l('uVP'), false, VP); gl.uniformMatrix4fv(g.l('uL'), false, LP); gl.uniform3fv(g.l('uEye'), eye); gl.uniform3fv(g.l('uKey'), key); gl.uniform3fv(g.l('uCoreP'), f.core); gl.uniform1f(g.l('uCoreG'), f.glow); gl.uniform1f(g.l('uT'), f.t); if (f.lamps) gl.uniform4fv(g.l('uLamp[0]'), f.lamps);
      for (const it of items) {
        const a = it.mat; gl.uniformMatrix4fv(g.l('uM'), false, it.m); gl.uniform1i(g.l('uK'), a.k || 0); gl.uniform3fv(g.l('uC'), a.c); gl.uniform3fv(g.l('uC2'), a.c2 || a.c); gl.uniform4fv(g.l('uMat'), a.s); gl.uniform4fv(g.l('uP'), a.p || [0, 0, 0, 0]);
        if (a.k === 4) gl.uniform4fv(g.l('uBlob[0]'), f.blobs); else if (a.iris) gl.uniform4fv(g.l('uBlob[0]'), [...a.iris, 0]);
        gl.bindVertexArray(it.mesh.vao); gl.drawElements(gl.TRIANGLES, it.mesh.n, gl.UNSIGNED_INT, 0);
      }
      const k = look0 ? look0.sky : P.sky; gl.useProgram(k.p); gl.uniform1f(k.l('uT'), f.t); gl.uniform1f(k.l('uTan'), tan); gl.uniform3fv(k.l('uX'), x); gl.uniform3fv(k.l('uY'), y); gl.uniform3fv(k.l('uZ'), z); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND); gl.depthMask(false);
      if (f.soft) { gl.useProgram(soft.p); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.uniformMatrix4fv(soft.l('uVP'), false, VP); gl.uniform3fv(soft.l('uE'), eye);
        for (const s of f.soft) { gl.uniform3fv(soft.l('uA'), s.p); gl.uniform3fv(soft.l('uB'), s.q); gl.uniform2f(soft.l('uR'), s.r, s.r2 ?? s.r); gl.uniform4f(soft.l('uC'), ...s.c, s.a); gl.uniform1f(soft.l('uOver'), s.over || 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
      if (!look0) { const q = P.glow; gl.useProgram(q.p); gl.blendFunc(gl.ONE, gl.ONE); gl.uniformMatrix4fv(q.l('uVP'), false, VP); gl.uniform3fv(q.l('uCoreP'), f.core); gl.uniform3fv(q.l('uX'), x); gl.uniform3fv(q.l('uY'), y); gl.uniform1f(q.l('uR'), 1.25); gl.uniform1f(q.l('uCoreG'), f.glow); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.disable(gl.BLEND); gl.depthMask(true);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.fb[0]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.fb[1]); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.disable(gl.DEPTH_TEST);
      pass(P.ao, R.fb[6], ...R.hf, p => { bind(p, 'a', 0, R.tex[1]); gl.uniform1f(p.l('uTan'), tan); });
      pass(P.bright, R.fb[2], ...R.q, p => { bind(p, 'a', 0, R.tex[0]); gl.uniform2f(p.l('px'), 1 / W, 1 / H); });
      const blur = (src, dst, sz, dx, dy) => pass(P.blur, R.fb[dst], ...sz, p => { bind(p, 'a', 0, R.tex[src]); gl.uniform2f(p.l('px'), dx / sz[0], dy / sz[1]); });
      blur(2, 3, R.q, 1, 0); blur(3, 2, R.q, 0, 1); blur(2, 5, R.e, 1, 0); blur(5, 4, R.e, 0, 1);
      pass(P.post, null, W, H, p => { bind(p, 'a', 0, R.tex[0]); bind(p, 'b1', 1, R.tex[2]); bind(p, 'b2', 2, R.tex[4]); bind(p, 'ao', 3, R.tex[6]); });
    }
    return { mesh, resize, render };
  }
  window.BMR = { Mesh, create };
})();
