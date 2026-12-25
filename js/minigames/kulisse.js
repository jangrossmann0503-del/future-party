// Gemeinsame Kulisse der neuen Minispiele: Himmel, Neonstadt, Verkehr, Scheinwerfer, Zuschauer, schwebende Plattformen, Anzeigetafeln.
// Jedes Spiel stellt sich daraus mit eigenen Farben seine Welt zusammen. Bewegung läuft fast nur in Shadern, das hält die Spiele flüssig.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mische } from './netz.js';
import { FANS, FANS_KLEIN } from './fans-daten.js';

export const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const rnd = (a,b)=>a + Math.random()*(b-a);
export const pick = a=>a[(Math.random()*a.length)|0];
export const TAU = Math.PI*2;
const vec = c=>{ const k = c instanceof THREE.Color ? c : new THREE.Color(c); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };
const f = x=>Number(x).toFixed(4);
/** Leuchtendes Material: Farbe × Stärke (über 1 strahlt es) */
export const neon = (farbe, k=2, o={})=>new THREE.MeshBasicMaterial({ color:new THREE.Color(farbe).multiplyScalar(k), ...o });
export const stoff = (farbe, o={})=>new THREE.MeshStandardMaterial({ color:farbe, roughness:0.38, metalness:0.35, ...o });
export function leinwand(w, h, male){ const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); male(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData = { g, c }; return t; }
export const mat4 = (x,y,z, rx=0,ry=0,rz=0, sx=1,sy=sx,sz=sx)=>new THREE.Matrix4().compose(V(x,y,z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)), V(sx,sy,sz));
/** Geometrie mit Vertexfarbe zum Zusammenfügen */
export function teil(geo, farbe, m, hell=1){
  const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); if(m) g.applyMatrix4(m);
  const c = new THREE.Color(farbe).multiplyScalar(hell), n = g.attributes.position.count, a = new Float32Array(n*3); for(let i=0;i<n;i++){ a[i*3] = c.r; a[i*3+1] = c.g; a[i*3+2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a,3)); return g;
}
export const fuege = l=>mergeGeometries(l);
/** Abgerundeter Quader, Mitte unten auf y=0 */
export function klotz(w, h, d, r=0.2, fase=0.05, seg=4){
  r = Math.min(r, w/2-fase-0.001, d/2-fase-0.001); const x = w/2-fase, y = d/2-fase, s = new THREE.Shape();
  s.moveTo(-x+r,-y); s.lineTo(x-r,-y); s.quadraticCurveTo(x,-y,x,-y+r); s.lineTo(x,y-r); s.quadraticCurveTo(x,y,x-r,y); s.lineTo(-x+r,y); s.quadraticCurveTo(-x,y,-x,y-r); s.lineTo(-x,-y+r); s.quadraticCurveTo(-x,-y,-x+r,-y);
  const g = new THREE.ExtrudeGeometry(s, { depth:h-fase*2, bevelEnabled:true, bevelSize:fase, bevelThickness:fase, bevelSegments:2, curveSegments:seg }); g.rotateX(-Math.PI/2); g.translate(0,fase,0); return g;
}

const RAUSCHEN = `float nh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float nn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(nh(i),nh(i+vec2(1,0)),f.x),mix(nh(i+vec2(0,1)),nh(i+vec2(1,1)),f.x),f.y); }`;

/**
 * Himmelskugel. o: { oben, mitte, glut, unten, sterne 0…1, wolken:Farbe|null, sonne:{ d:[x,y,z], r, farbe, streifen }, nordlicht:Farbe|null }
 * Hängt nicht in der Welt, damit sie beim Erzeugen der Spiegelungen sichtbar bleibt.
 */
export function himmel(o){
  const s = o.sonne, d = s ? V(...s.d).normalize() : V(0,1,0);
  const m = new THREE.Mesh(new THREE.SphereGeometry(900,40,28), new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false, fog:false, uniforms:{ uT:{ value:0 }, uBlitz:{ value:new THREE.Color(0,0,0) } },
    vertexShader:'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`varying vec3 vD; uniform float uT; uniform vec3 uBlitz; ${RAUSCHEN}
      void main(){ vec3 d=normalize(vD); float h=d.y; vec3 c=mix(${vec(o.mitte)},${vec(o.oben)},smoothstep(.04,.62,h)); c=mix(c,${vec(o.glut)},exp(-max(h,0.)*${f(o.glutH ?? 7)})*.85); c=mix(c,${vec(o.unten || o.mitte)},smoothstep(.02,-.30,h));
        vec2 k=d.xz/(abs(h)+.22);
        ${o.wolken ? `{ float w=nn(k*1.6+uT*.012)*.55+nn(k*3.7-uT*.02)*.3+nn(k*8.1)*.15; c+=${vec(o.wolken)}*smoothstep(.46,.86,w)*smoothstep(.02,.22,h)*smoothstep(.9,.3,h)*.55; }` : ''}
        ${o.nordlicht ? `{ vec2 q=normalize(d.xz+1e-5); for(int i=0;i<3;i++){ float z=float(i), b=.16+z*.10+.10*(nn(q*1.6+uT*.05+z*9.)-.5)+.02*sin(q.x*8.+uT*.4+z), e=h-b; c+=mix(${vec(o.nordlicht)},${vec(o.oben)},smoothstep(0.,.3,e))*smoothstep(-.012,.02,e)*exp(-max(e,0.)*8.)*(.35+.65*nn(q*19.+uT*.3+z*5.))*smoothstep(.3,.6,nn(q*1.3-uT*.03+z*21.)); } }` : ''}
        ${(o.sterne ?? 1)>0 ? `{ vec3 a=abs(d); vec2 q=a.y>max(a.x,a.z) ? d.xz/a.y : a.x>a.z ? d.yz/a.x+7. : d.xy/a.z+13.; q*=44.; vec2 i=floor(q); float z=nh(i); vec2 p=vec2(nh(i+3.),nh(i+8.))*.7+.15; c+=mix(vec3(.7,.85,1.),vec3(1.,.8,.95),nh(i+5.))*smoothstep(.10+.06*z,0.,length(fract(q)-p))*step(.80,z)*(.55+.45*sin(uT*(1.+z*3.)+z*90.))*smoothstep(.04,.3,h)*${f(1.4*(o.sterne ?? 1))}; }` : ''}
        ${s ? `{ vec3 m=vec3(${f(d.x)},${f(d.y)},${f(d.z)}), u=normalize(cross(vec3(0,1,0),m)), w=cross(m,u); vec2 p=vec2(dot(d,u),dot(d,w))/${f(s.r)}; float l=length(p), an=step(0.,dot(d,m)); c+=${vec(s.farbe)}*exp(-l*1.15)*an*.55;
          float st=${s.streifen ? 'mix(1.,smoothstep(.0,.10,abs(fract(p.y*3.6+.5)-.5)-.13*clamp(.35-p.y,0.,1.)),step(p.y,.30))' : '1.'}; ${s.mond ? 'st*=.70+.30*smoothstep(.3,.7,nn(p*2.6+4.)*.6+nn(p*6.)*.4);' : ''} c=mix(c,mix(${vec(s.farbe2 || s.farbe)},${vec(s.farbe)},smoothstep(-1.,.8,p.y))*1.15,smoothstep(1.02,.98,l)*st*an); }` : ''}
        gl_FragColor=vec4(c+uBlitz*(.25+.75*max(h,0.)),1.); }` }));
  m.renderOrder = -10; m.frustumCulled = false; return m;
}

/** Neonstadt ringsum als ein Instanz-Netz, Fenster macht der Shader. o: { n, innen, aussen, fuss, hoch, farben:[3], dunst, haus:[2] } */
export function neonstadt(o={}){
  const { n=230, innen=95, aussen=300, fuss=-150, tief=-40, hoch=105 } = o, F = o.farben || ['#27e0ff','#ff4fd0','#ffb04a'], H = o.haus || ['#0c1030','#1a1038'];
  const g = new THREE.BoxGeometry(1,1,1); g.translate(0,0.5,0);
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms:{ uT:{ value:0 }, uHell:{ value:o.hell ?? 1 } },
    vertexShader:`varying vec3 vP,vN,vG; varying float vH,vE; void main(){ vec3 g=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vG=g; vP=position*g; vN=normal; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vH=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*43758.5); vec4 mv=viewMatrix*w; vE=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader:`varying vec3 vP,vN,vG; varying float vH,vE; uniform float uT,uHell; float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){ vec3 c=mix(${vec(H[0])},${vec(H[1])},vH)*(.75+.4*abs(vN.x)); vec3 neon=vH<.40 ? ${vec(F[0])} : vH<.72 ? ${vec(F[1])} : ${vec(F[2])}; float oben=vG.y-vP.y;
        if(abs(vN.y)<.5){ float x=(abs(vN.x)>.5 ? vP.z : vP.x)+50.; vec2 q=vec2(x/2.3,vP.y/3.1), i=floor(q), f=fract(q); float z=h2(i+vH*77.), breit=step(.5,h2(vec2(i.y,vH*31.)));
          float w=step(.16,f.x)*step(f.x,.84)*step(.30,f.y)*step(f.y,.72); w=mix(w,step(.42,f.y)*step(f.y,.60),breit); float an=step(.52,z)*(.85+.15*sin(uT*.6+z*40.)); vec3 fc=mix(neon*.55+.12,mix(vec3(1.,.72,.42),neon,step(.8,z)),step(.68,z)); float fern=smoothstep(.25,.7,max(fwidth(q.x),fwidth(q.y))); c+=fc*mix(w*an,.20,fern)*.62;
          float kante=(abs(vN.x)>.5 ? vG.z : vG.x)*.5-abs(abs(vN.x)>.5 ? vP.z : vP.x); c+=neon*smoothstep(.55,.25,kante)*.6*step(.55,fract(vH*7.));
          float band=step(.82,fract(vH*13.))*smoothstep(1.6,1.2,abs(oben-9.)); c+=neon*band*(.5+.5*step(.5,fract(x*.18-uT*.5)))*1.1; }
        c+=neon*smoothstep(1.2,.7,oben); float n=1.-exp(-vE*${f(o.dichte ?? 0.0036)}); gl_FragColor=vec4(mix(c,${vec(o.dunst || '#2a1a55')},n*.88)*uHell,1.); }` }), n);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), hoch1 = V(0,1,0);
  for(let i=0;i<n;i++){ const a = i*2.39996, u = i/n; let r = innen+Math.pow(u,0.8)*(aussen-innen); const b = rnd(10,21); let top = tief+Math.pow(Math.random(),1.5)*hoch+u*24; const x = Math.cos(a)*r, z = Math.sin(a)*r;
    if(o.frei && o.frei(x,z)) top = fuss+0.1; q.setFromAxisAngle(hoch1, -a+rnd(-0.2,0.2)); m.setMatrixAt(i, M.compose(V(x,fuss,z), q, V(b,Math.max(0.1,top-fuss),b*rnd(0.8,1.2)))); }
  m.frustumCulled = false; return m;
}

/** Lichterketten fliegender Autos in der Ferne: Ringbahnen, bewegt im Shader */
export function verkehr({ n=150, r=[60,120], y=[-22,26], farben=['#ff5a4a','#ffe9c0','#5ff0ff'] }={}){
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(1,1,1); g.index = b.index; g.setAttribute('position', b.attributes.position); const A = new Float32Array(n*4), C = new Float32Array(n*3), c = new THREE.Color(), bahnen = 9;
  for(let i=0;i<n;i++){ const k = i%bahnen, s = k%2 ? 1 : -1, u = k/(bahnen-1); A.set([rnd(0,TAU), r[0]+(r[1]-r[0])*((k*0.618)%1), y[0]+(y[1]-y[0])*u, s*(9+k)/60], i*4); c.set(farben[k%farben.length]).multiplyScalar(1.7).toArray(C, i*3); }
  g.setAttribute('a', new THREE.InstancedBufferAttribute(A,4)); g.setAttribute('f', new THREE.InstancedBufferAttribute(C,3)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms:{ uT:{ value:0 } }, vertexShader:'attribute vec4 a; attribute vec3 f; varying vec3 vF; uniform float uT; void main(){ vF=f; float w=a.x+uT*a.w, c=cos(w), s=sin(w); vec3 p=position*vec3(.35,.28,2.6); vec3 q=vec3(c*(a.y+p.x)-s*p.z,a.z+p.y+sin(uT*.7+a.x*9.)*.5,s*(a.y+p.x)+c*p.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.); }', fragmentShader:'varying vec3 vF; void main(){ gl_FragColor=vec4(vF,1.); }' }));
  m.frustumCulled = false; return m;
}

/** Suchscheinwerfer: liste [[winkel, farbe]] im Kreis r, schwenken in tick */
export function scheinwerfer(liste, { r=90, y=-30, lang=170, breit=13, stark=0.2 }={}){
  const g = new THREE.CylinderGeometry(breit,0.8,lang,24,1,true); g.translate(0,lang/2,0); const grp = new THREE.Group();
  const l = liste.map(([a,fa],i)=>{ const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, uniforms:{ uF:{ value:new THREE.Color(fa) }, uK:{ value:stark } },
    vertexShader:'varying float vY; varying vec3 vN,vV; void main(){ vY=uv.y; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader:'varying float vY; varying vec3 vN,vV; uniform vec3 uF; uniform float uK; void main(){ float k=pow(abs(dot(normalize(vN),normalize(vV))),2.); gl_FragColor=vec4(uF*k*pow(1.-vY,1.6)*uK,1.); }' }));
    m.position.set(Math.cos(a)*r, y, Math.sin(a)*r); m.frustumCulled = false; grp.add(m); return m; });
  grp.userData.tick = t=>l.forEach((m,i)=>m.rotation.set(Math.sin(t*0.32+i*1.7)*0.42, 0, Math.cos(t*0.27+i*2.3)*0.42)); return grp;
}

/** Zuschauer: die echten Skins aus dem Spiel als einfache Fassungen (fans-daten.js), ein InstancedMesh je Skin. Sie wippen, und beim Jubel reißen sie die Arme hoch.
 *  orte: [{ x, y, z, a, s? }], a = Blickrichtung. klein: noch einfachere Figuren für große Stadien. Gibt eine Gruppe zurück, userData.jubel(k) und userData.tick(t,dt) */
export function zuschauer(orte, { klein=false }={}){
  const u = { uT:{ value:0 }, uJ:{ value:0 } }, grp = new THREE.Group(), ids = Object.keys(FANS), M = new THREE.Matrix4(), q = new THREE.Quaternion(), O = V(0,1,0), je = ids.map(()=>[]);
  // Reihum aus einem gemischten Stapel, damit nicht zwei gleiche nebeneinander sitzen
  let st = []; for(const o of orte){ if(!st.length) st = mische(ids.map((_,i)=>i)); je[st.pop()].push(o); }
  je.forEach((l,k)=>{ if(!l.length) return; const m = new THREE.InstancedMesh(fanGeo(ids[k],klein), fanStoff(u), l.length); l.forEach((o,i)=>{ const s = (o.s || rnd(0.9,1.1))*0.98; m.setMatrixAt(i, M.compose(V(o.x,o.y,o.z), q.setFromAxisAngle(O, o.a), V(s,s,s))); }); m.frustumCulled = false; grp.add(m); });
  grp.userData = { u, j:0, ziel:0, jubel(k=1){ this.ziel = Math.max(this.ziel, k); }, tick(t, dt){ this.ziel = Math.max(0, this.ziel-dt*0.5); this.j += (Math.min(1,this.ziel)-this.j)*Math.min(1,dt*4); u.uJ.value = this.j; this.takt = (this.takt||0)+dt; u.uT.value = this.takt; } };
  return grp;
}
const FAN_GEO = new Map();
function fanGeo(id, klein){
  const key = id+(klein ? '-k' : ''), alt = FAN_GEO.get(key); if(alt) return alt.clone(); const b = Uint8Array.from(atob((klein ? FANS_KLEIN : FANS)[id]), c=>c.charCodeAt(0)), d = new DataView(b.buffer), n = d.getUint16(0,true), z = d.getUint16(2,true), F = k=>new Float32Array(n*k), P = F(3), J = F(3), N = F(3), C = F(3), I = new Uint16Array(z);
  for(let i=0;i<n;i++){ const a = 4+i*18; for(let k=0;k<3;k++){ P[i*3+k] = d.getInt16(a+k*2,true)/8000; J[i*3+k] = d.getInt16(a+6+k*2,true)/8000; N[i*3+k] = d.getInt8(a+12+k)/127; C[i*3+k] = (d.getUint8(a+15+k)/255)**2; } } for(let i=0;i<z;i++) I[i] = d.getUint16(4+n*18+i*2,true);
  const g = new THREE.BufferGeometry(); for(const [k,v] of [['position',P],['aJubel',J],['normal',N],['color',C]]) g.setAttribute(k,new THREE.BufferAttribute(v,3)); g.setIndex(new THREE.BufferAttribute(I,1)); FAN_GEO.set(key,g); return g.clone();
}
function fanStoff(u){
  const m = new THREE.MeshLambertMaterial({ vertexColors:true, side:THREE.DoubleSide });
  m.onBeforeCompile = s=>{ Object.assign(s.uniforms, u); s.vertexShader = 'uniform float uT,uJ; attribute vec3 aJubel;\n'+s.vertexShader.replace('#include <begin_vertex>', `
    float zz=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*437.5), arm=smoothstep(.15,.75,uJ*1.5-zz*.5)+(1.-uJ)*smoothstep(.93,.99,sin(uT*(.5+zz*.4)+zz*40.)); arm=min(1.,arm)*(.86+.14*sin(uT*11.+zz*30.));
    vec3 transformed=mix(position,aJubel,arm); transformed.y+=abs(sin(uT*(2.6+zz*2.2+uJ*3.)+zz*20.))*(.05+uJ*.5); transformed.x+=sin(uT*(1.6+zz)+zz*9.)*.06*position.y;
    if(distance(cameraPosition,(modelMatrix*instanceMatrix[3]).xyz+vec3(0.,1.,0.))<2.6) transformed*=0.;`); };
  m.customProgramCacheKey = ()=>'kl-fans'; return m;
}
/** Tribünenring mit Stufen: gibt { netz, orte } zurück. bogen: Liste von [von, bis] in Radiant */
export function tribuene({ r=26, stufen=3, tiefe=1.7, hoehe=0.95, y=0, bogen=[[0,TAU]], farbe='#2b2560', licht='#ff4fd0', dichte=1.25 }={}){
  const T = [], orte = [], L = [];
  for(const [a0,a1] of bogen) for(let s=0;s<stufen;s++){ const ri = r+s*tiefe, h = y+s*hoehe, seg = Math.max(6, Math.ceil((a1-a0)*ri/2.4)), sh = new THREE.Shape(); sh.absarc(0,0,ri+tiefe,a0,a1,false); sh.absarc(0,0,ri,a1,a0,true);
    const g = new THREE.ExtrudeGeometry(sh, { depth:hoehe+1.2, bevelEnabled:false, curveSegments:seg }); g.rotateX(Math.PI/2); g.translate(0,h,0); T.push(teil(g, new THREE.Color(farbe).multiplyScalar(0.8+s*0.12)));
    const lk = new THREE.TorusGeometry(ri+0.03,0.05,5,seg*2,a1-a0); lk.rotateZ(a0); lk.rotateX(Math.PI/2); lk.translate(0,h+0.02,0); L.push(lk);
    const n = Math.floor((a1-a0)*(ri+tiefe*0.5)/dichte); for(let i=0;i<n;i++) if(Math.random()<0.86){ const a = a0+(i+0.5+rnd(-0.18,0.18))/n*(a1-a0), rr = ri+tiefe*0.55; orte.push({ x:Math.cos(a)*rr, y:h, z:Math.sin(a)*rr, a:Math.atan2(-Math.cos(a),-Math.sin(a)) }); } }
  const grp = new THREE.Group(); grp.add(new THREE.Mesh(fuege(T), stoff('#ffffff', { vertexColors:true, side:THREE.DoubleSide })), new THREE.Mesh(fuege(L), neon(licht,1.8))); return { netz:grp, orte };
}

/** Runde schwebende Plattform (Oberkante y=0) mit Leuchtrand und Triebwerken. o: { farbe, rand, licht, karte:Texture, dick } */
export function plattformRund(R, o={}){
  const g = new THREE.Group(), d = o.dick ?? 1.6, P = [[0.01,-d-1.1],[R*0.45,-d-1.0],[R*0.74,-d-0.35],[R*0.94,-d*0.62],[R+0.42,-d*0.42],[R+0.5,-0.24],[R+0.42,-0.06],[R+0.25,0]].map(p=>new THREE.Vector2(...p));
  const leib = new THREE.Mesh(new THREE.LatheGeometry(P,72), stoff(o.rand || '#33398a', { metalness:0.5, roughness:0.34 })); leib.castShadow = leib.receiveShadow = true; g.add(leib);
  const top = new THREE.Mesh(new THREE.CircleGeometry(R+0.26,72), new THREE.MeshStandardMaterial({ color:o.farbe || '#ffffff', map:o.karte || null, roughness:0.42, metalness:0.2, emissive:'#ffffff', emissiveMap:o.karte || null, emissiveIntensity:o.karte ? (o.glut ?? 0.32) : 0 })); top.rotation.x = -Math.PI/2; top.receiveShadow = true; g.add(top);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R+0.36,0.1,8,120), neon(o.licht || '#4fe3ff',2.2)); ring.rotation.x = Math.PI/2; ring.position.y = 0.02; g.add(ring);
  const unten = new THREE.Mesh(new THREE.TorusGeometry(R*0.76,0.14,8,90), neon(o.licht2 || '#ff4fd0',1.9)); unten.rotation.x = Math.PI/2; unten.position.y = -d-0.45; g.add(unten);
  g.userData = { top, ring, unten, leib }; return g;
}
/** Bodenkarte für Plattformen: Paneele, Ringe, Pfeile. male(g,W) malt darüber */
export function bodenkarte(o={}){
  const { grund='#2c2f72', grund2='#24275f', linie='rgba(150,170,255,.35)', akzent='#4fe3ff', px=1024 } = o;
  return leinwand(px, px, (g,W)=>{
    const c = W/2, v = g.createRadialGradient(c,c,0,c,c,c); v.addColorStop(0,grund); v.addColorStop(1,grund2); g.fillStyle = v; g.fillRect(0,0,W,W);
    if(o.hex!==false){ const s = W/22; g.lineWidth = W/500; g.strokeStyle = linie; for(let y=-1;y<30;y++) for(let x=-1;x<16;x++){ const cx = x*s*1.732+(y%2 ? s*0.866 : 0), cy = y*s*1.5; if(Math.random()<0.16){ g.fillStyle = `rgba(255,255,255,${rnd(0.02,0.07)})`; hex(g,cx,cy,s*0.94); g.fill(); } hex(g,cx,cy,s*0.97); g.stroke(); } }
    g.strokeStyle = akzent; for(const [r,b,al] of [[0.97,8,0.95],[0.66,4,0.8],[0.3,4,0.8]]){ g.globalAlpha = al; g.lineWidth = b*W/1024; g.beginPath(); g.arc(c,c,c*r,0,TAU); g.stroke(); }
    g.globalAlpha = 0.6; g.lineWidth = 14*W/1024; g.setLineDash([W/26,W/26]); g.beginPath(); g.arc(c,c,c*0.9,0,TAU); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; o.male?.(g,W);
  });
}
function hex(g,x,y,r){ g.beginPath(); for(let i=0;i<6;i++){ const a = Math.PI/6+i*Math.PI/3; g[i ? 'lineTo' : 'moveTo'](x+Math.cos(a)*r, y+Math.sin(a)*r); } g.closePath(); }
export const SCHRIFT = 'Unbounded, Rubik, sans-serif';

/** Holo-Schild mit Text. set(text, farbe) ändert ihn. */
export function schild(w, h, text='', farbe='#4fe3ff', o={}){
  const px = 512, ph = Math.round(px*h/w), t = leinwand(px, ph, ()=>{}), g = t.userData.g; let alt = null;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshBasicMaterial({ map:t, transparent:true, side:THREE.DoubleSide, depthWrite:false, toneMapped:true })); m.material.color.setScalar(o.hell ?? 1.5);
  m.userData.set = (tx, fa=farbe, klein='')=>{ const k = tx+'|'+fa+'|'+klein; if(k===alt) return; alt = k; g.clearRect(0,0,px,ph); g.fillStyle = 'rgba(9,10,38,.82)'; rr(g,6,6,px-12,ph-12,ph*0.18); g.fill(); g.lineWidth = 7; g.strokeStyle = fa; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; let s = klein ? ph*0.46 : ph*0.6; do{ g.font = `900 ${s}px ${SCHRIFT}`; s -= 4; } while(s>16 && g.measureText(tx).width>px-56); g.fillStyle = '#fff'; g.shadowColor = fa; g.shadowBlur = 18; g.fillText(tx, px/2, klein ? ph*0.4 : ph*0.53); g.shadowBlur = 0; if(klein){ g.font = `700 ${ph*0.18}px Rubik, sans-serif`; g.fillStyle = fa; g.fillText(klein, px/2, ph*0.76); } t.needsUpdate = true; };
  m.userData.set(text, farbe, o.klein); return m;
}
export function rr(g,x,y,w,h,r){ g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r); g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath(); }

/** Grundlicht: Himmel, Sonne mit Schatten, zwei farbige Gegenlichter */
export function licht(scene, o={}){
  const hemi = new THREE.HemisphereLight(o.oben || '#d9d4ff', o.unten || '#5b3fae', o.hemi ?? 1.5); scene.add(hemi);
  const s = new THREE.DirectionalLight(o.sonne || '#fff0e0', o.stark ?? 2.5), b = o.bereich ?? 20; s.position.set(...(o.von || [-14,28,12])); s.castShadow = true; s.shadow.mapSize.set(2048,2048);
  Object.assign(s.shadow.camera, { left:-b, right:b, top:b, bottom:-b, near:2, far:90 }); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.04; scene.add(s, s.target);
  const a = new THREE.DirectionalLight(o.gegen1 || '#ff6fd0', o.g1 ?? 1.0); a.position.set(20,9,-14); const c = new THREE.DirectionalLight(o.gegen2 || '#4fe0ff', o.g2 ?? 0.9); c.position.set(-18,7,-16); scene.add(a, c);
  return { hemi, sonne:s, a, c };
}

/** Feuerwerk in der Ferne, ganz im Shader: n Raketen, jede platzt immer wieder an einer neuen Stelle im Ring r, Höhe y */
export function feuerwerk({ n=14, r=[70,130], y=[18,62], farben=['#ff5fa2','#ffd23f','#4fe3ff','#7cff9b','#b98bff','#ff8a4a'], gross=15, punkte=110 }={}){
  const N = n*punkte, D = new Float32Array(N*4), S = new Float32Array(N*2), g = new THREE.BufferGeometry();
  for(let i=0;i<N;i++){ const h = 1-2*((i%punkte)+0.5)/punkte, w = i*2.39996, q = Math.sqrt(1-h*h), k = rnd(0.86,1.04); D.set([Math.cos(w)*q*k,h*k,Math.sin(w)*q*k,Math.random()], i*4); S.set([(i/punkte)|0, rnd(0.7,1.3)], i*2); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N*3),3)); g.setAttribute('d', new THREE.BufferAttribute(D,4)); g.setAttribute('s', new THREE.BufferAttribute(S,2));
  const F = farben.map(c=>new THREE.Color(c)), m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:{ uT:{ value:0 }, uK:{ value:1 }, uF:{ value:F } },
    vertexShader:`attribute vec4 d; attribute vec2 s; uniform float uT,uK; uniform vec3 uF[${F.length}]; varying vec4 vF; float h(float x){ return fract(sin(x*91.7)*4375.85); }
      void main(){ float P=2.6+h(s.x)*2.4, z=uT/P+h(s.x+3.)*7., k=floor(z), u=fract(z), id=s.x*17.+k*3.7; float a=h(id)*6.2832, r=mix(${f(r[0])},${f(r[1])},h(id+1.)), y=mix(${f(y[0])},${f(y[1])},h(id+2.));
        vec3 c=vec3(cos(a)*r,y,sin(a)*r); float st=.22; vec3 p; float al; if(u<st){ float q=u/st; p=c-vec3(0.,(1.-q)*(1.-q)*46.+d.w*3.,0.); al=step(.93,d.w)*.9; } else { float q=(u-st)/(1.-st); p=c+d.xyz*${f(gross)}*(1.-exp(-4.2*q))*(.75+.5*h(id+4.))-vec3(0.,q*q*13.,0.); al=pow(1.-q,1.5)*(.65+.35*sin(uT*30.+d.w*90.)); }
        int fi=int(floor(h(id+5.)*${f(F.length-0.01)})); vec3 col=uF[0]; ${F.map((_,i)=>`if(fi==${i}) col=uF[${i}];`).join(' ')} vF=vec4(mix(col,vec3(1.),d.w>.85 ? .7 : .1)*1.5,al*uK); vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(620.*s.y/-mv.z,1.5,9.); }`,
    fragmentShader:'varying vec4 vF; void main(){ float l=length(gl_PointCoord*2.-1.); gl_FragColor=vec4(vF.rgb*vF.a*smoothstep(1.,.2,l),1.); }' }));
  m.frustumCulled = false; return m;
}
