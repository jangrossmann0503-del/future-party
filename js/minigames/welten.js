// Ferne Welten als Gegenstück zur Neonstadt: orbit (Raumstation über einem Planeten), mars (Kolonie, mit anderen Farben auch ein Eismond), inseln (fliegende Inseln über den Wolken), strand (Ozean mit Hotelinseln).
// Aufruf über weltBau(this, { welt:'orbit', weltFarben:{…} }). Alles ist reine Kulisse in g.ferne: nichts davon darf ins Spiel hineinwirken.
//   welt(name, o) gibt { gruppe, stoffe, tick(t) } zurück; stoffe tragen uT.
import * as THREE from 'three';
import { V, rnd, TAU, stoff, teil, fuege, mat4, klotz } from './kulisse.js';

const col = c=>{ const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };
const RAUSCH = `float nh(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
  float nn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(nh(i),nh(i+vec2(1,0)),f.x),mix(nh(i+vec2(0,1)),nh(i+vec2(1,1)),f.x),f.y); }
  float fb(vec2 p){ return nn(p)*.5+nn(p*2.03+7.)*.27+nn(p*4.1+3.)*.15+nn(p*8.3)*.08; }`;
const shader = (v, f, o={})=>new THREE.ShaderMaterial({ uniforms:{ uT:{ value:0 } }, vertexShader:v, fragmentShader:f, ...o });
const matt = l=>{ const m = new THREE.Mesh(fuege(l), stoff('#ffffff',{ vertexColors:true, roughness:0.62, metalness:0.08, side:THREE.DoubleSide })); m.frustumCulled = false; return m; };
const hell = l=>{ const m = new THREE.Mesh(fuege(l), new THREE.MeshBasicMaterial({ vertexColors:true, fog:false })); m.frustumCulled = false; return m; };
/** Plätze ringsum: gleichmäßig verteilt, mit etwas Unordnung */
const ringsum = (n, innen, aussen)=>Array.from({ length:n },(_,i)=>{ const a = i*2.39996+0.4, r = innen+Math.pow((i+0.5)/n,0.8)*(aussen-innen); return [Math.cos(a)*r, Math.sin(a)*r, a]; });

/** Modernes Hochhaus aus hellen Scheiben mit Leuchtfugen */
function turm(M, L, x, y, z, w, h, wand, licht){ const n = Math.max(2,Math.round(h/3.2)), e = h/n; for(let i=0;i<n;i++){ const k = 1-0.28*i/n; M.push(teil(klotz(w*k,e*0.72,w*k,w*0.24,0.05,3), wand, mat4(x,y+i*e,z,0,i*0.09,0))); L.push(teil(new THREE.CylinderGeometry(w*k*0.46,w*k*0.46,e*0.3,12), licht, mat4(x,y+i*e+e*0.86,z), 1.25)); } }
function palme(M, x, y, z, s){ const n = 5; for(let i=0;i<n;i++) M.push(teil(new THREE.CylinderGeometry(0.16*s,0.2*s,1.15*s,6), '#b98a5a', mat4(x+0.1*i*i*s*0.5,y+(i+0.5)*s,z,0,0,-0.09*i))); const kx = x+0.8*s*1.5, ky = y+n*s; for(let i=0;i<7;i++){ const a = i/7*TAU; M.push(teil(new THREE.ConeGeometry(0.5*s,3*s,4), i%2 ? '#2fae6a' : '#46c878', mat4(kx+Math.cos(a)*1.25*s,ky-0.1*s,z+Math.sin(a)*1.25*s,Math.sin(a)*1.95,0,-Math.cos(a)*1.95,1,1,0.4))); } }

function orbit(o){
  const g = new THREE.Group(), S = [], M = [], L = [], F = o.farben;
  // Sterne auch unter dem Spielfeld, die Himmelskugel hat nur oben welche
  const n = 1500, P = new Float32Array(n*3), C = new Float32Array(n*3), c = new THREE.Color(); for(let i=0;i<n;i++){ const y = rnd(-1,1), a = rnd(0,TAU), r = Math.sqrt(1-y*y)*620; P.set([Math.cos(a)*r,y*620,Math.sin(a)*r],i*3); c.set(['#ffffff','#bcd8ff','#ffe2c0'][i%3]).multiplyScalar(rnd(0.5,1.7)).toArray(C,i*3); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position',new THREE.BufferAttribute(P,3)); pg.setAttribute('color',new THREE.BufferAttribute(C,3)); const st = new THREE.Points(pg, new THREE.PointsMaterial({ size:2.1, sizeAttenuation:false, vertexColors:true, fog:false, depthWrite:false })); st.frustumCulled = false; g.add(st);
  // Der Planet: Meer, Land, Wolken und die Lichter der Nachtseite
  const pl = shader('varying vec3 vN,vP,vV; void main(){ vP=normalize(position); vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
    `varying vec3 vN,vP,vV; uniform float uT; ${RAUSCH} float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 a=i.xy+i.z*vec2(37.,17.), b=a+vec2(37.,17.); return mix(mix(mix(nh(a),nh(a+vec2(1,0)),f.x),mix(nh(a+vec2(0,1)),nh(a+vec2(1,1)),f.x),f.y),mix(mix(nh(b),nh(b+vec2(1,0)),f.x),mix(nh(b+vec2(0,1)),nh(b+vec2(1,1)),f.x),f.y),f.z); } float f3(vec3 p){ return n3(p)*.46+n3(p*2.1+5.)*.26+n3(p*4.3+9.)*.15+n3(p*8.9)*.08+n3(p*18.)*.05; }
    void main(){ vec3 p=vP*6.+20.; float l=smoothstep(.50,.53,f3(p)), d=f3(p*3.1+4.); vec3 wi=vec3(f3(p*1.3+3.),0.,f3(p*1.3+8.))*1.6; float w=smoothstep(.52,.70,f3(p*vec3(1.6,2.6,1.6)+wi+vec3(uT*.012,0.,uT*.008)));
      vec3 c=mix(mix(${col(o.meer)},${col(o.meer2)},d),mix(${col(o.land)},${col(o.land2)},d),l); float s=dot(vN,normalize(vec3(-.55,.62,.35))), tag=smoothstep(-.12,.42,s); float stadt=step(.66,nh(floor(p*34.).xy+floor(p.z*34.)))*l*smoothstep(.5,.62,d);
      c=mix(c,vec3(.95,.97,1.),w*.85)*(.08+1.05*tag)+${col('#ffbe6a')}*stadt*(1.-tag)*(1.-w)*1.4; float r=pow(1.-max(dot(vN,vV),0.),2.6); c+=${col(o.luft)}*r*(.35+1.1*tag); gl_FragColor=vec4(c,1.); }`);
  const kugel = new THREE.Mesh(new THREE.SphereGeometry(210,72,48), pl); kugel.position.set(...o.planet); kugel.rotation.set(0.4,1.1,0.2); g.add(kugel); S.push(pl);
  const mo = new THREE.Mesh(new THREE.IcosahedronGeometry(26,4), stoff('#c9c4dc',{ roughness:0.95, metalness:0, fog:false })); mo.position.set(-190,110,-330); g.add(mo);
  // Ringstation mit Speichen, Modulen und Sonnensegeln
  const st2 = [[120,34,-150,0.5],[-150,-20,-120,0.42],[90,-62,120,0.36]].map(([x,y,z,s],k)=>{ const A = [], B = []; A.push(teil(new THREE.TorusGeometry(40,4.2,12,64),'#dfe4f6',mat4(0,0,0))); B.push(teil(new THREE.TorusGeometry(40,0.7,6,80),F[k%3],mat4(0,0,4.1),1.8),teil(new THREE.TorusGeometry(44.3,0.5,6,80),'#fff0c8',mat4(0,0,0),1.3));
    for(let i=0;i<6;i++){ const a = i/6*TAU; A.push(teil(new THREE.CylinderGeometry(1.3,1.3,36,8),'#a9b2d6',mat4(Math.cos(a)*20,Math.sin(a)*20,0,0,0,a+Math.PI/2)), teil(klotz(11,8,9,2,0.2,3),i%2 ? '#8f9ad0' : '#f4f6ff',mat4(Math.cos(a)*40,Math.sin(a)*40,-4,Math.PI/2,a,0))); }
    A.push(teil(new THREE.CylinderGeometry(7,7,24,20),'#eef1ff',mat4(0,0,0,Math.PI/2))); for(const v of [-1,1]) for(let i=0;i<3;i++) A.push(teil(new THREE.BoxGeometry(26,9,0.4),'#2b48b8',mat4(v*(66+i*0),(i-1)*11,-9))); A.push(teil(new THREE.BoxGeometry(120,1.2,1.2),'#9aa4cc',mat4(0,0,-9)));
    const r = new THREE.Group(); r.add(matt(A),hell(B)); r.position.set(x,y,z); r.scale.setScalar(s); r.rotation.set(0.5+k*0.7,k*1.3+0.6,0.2); g.add(r); return r; });
  // Asteroiden mit Leuchtadern und kleine Fähren
  for(const [x,z] of ringsum(34,75,230)){ const s = rnd(1.4,6.5), y = rnd(-75,55); M.push(teil(new THREE.DodecahedronGeometry(s,1).scale(1,rnd(0.6,0.9),rnd(0.7,1.1)),['#6a6490','#59588a','#7d6f98'][M.length%3],mat4(x,y,z,rnd(0,3),rnd(0,3),0))); }
  g.add(matt(M)); const sh = Array.from({ length:7 },(_,i)=>{ const m = new THREE.Group(); m.add(matt([teil(new THREE.ConeGeometry(1.1,5,10),'#f2f4ff',mat4(0,0,0,Math.PI/2)),teil(new THREE.BoxGeometry(5.4,0.25,1.7),F[i%3],mat4(0,0,-1.4))]),hell([teil(new THREE.SphereGeometry(0.75,10,8),'#8fe8ff',mat4(0,0,-2.7),2.6)])); g.add(m); return { m, r:62+i*13, y:-34+i*11, v:(i%2 ? -1 : 1)*(0.07+i*0.008), a:i*2.1 }; });
  return { g, S, tick(t){ kugel.rotation.y = 1.1+t*0.006; st2.forEach((r,i)=>r.children.forEach(c=>c.rotation.z = t*(i%2 ? -0.05 : 0.06))); for(const s of sh){ const a = s.a+t*s.v; s.m.position.set(Math.cos(a)*s.r,s.y+Math.sin(t*0.4+s.a)*4,Math.sin(a)*s.r); s.m.rotation.y = -a+(s.v>0 ? 0 : Math.PI); } } };
}

function mars(o){
  const g = new THREE.Group(), S = [], M = [], L = [], F = o.farben, tief = o.tief ?? -24;
  const hv = `${RAUSCH} float hoehe(vec2 p){ float r=length(p), w=smoothstep(110.,230.,r); float h=fb(p*.03)*7.-3.5+pow(nn(p*.012+4.),3.)*85.*w; vec2 q=p*.021, i=floor(q); for(int a=-1;a<2;a++) for(int b=-1;b<2;b++){ vec2 k=i+vec2(a,b); vec2 m=k+vec2(nh(k+2.),nh(k+9.)); float R=.16+.26*nh(k+5.), l=length(q-m)/R; h+=(smoothstep(0.,.92,l)-1.)*R*18.*step(l,1.)+smoothstep(.72,1.,l)*smoothstep(1.45,1.,l)*R*10.; } return h; }`;
  const bg = new THREE.RingGeometry(1,430,120,70).rotateX(-Math.PI/2); const bm = shader(`varying vec3 vW; varying float vE; ${hv} void main(){ vec4 w=modelMatrix*vec4(position,1.); w.y+=hoehe(w.xz); vW=w.xyz; vec4 v=viewMatrix*w; vE=-v.z; gl_Position=projectionMatrix*v; }`,
    `varying vec3 vW; varying float vE; ${hv} void main(){ vec2 p=vW.xz; float e=1.2, h=hoehe(p); vec3 n=normalize(vec3(h-hoehe(p+vec2(e,0.)),e,h-hoehe(p+vec2(0.,e)))); float s=max(dot(n,normalize(vec3(-.6,.55,.4))),0.), k=fb(p*.11); vec3 c=mix(${col(o.boden)},${col(o.boden2)},smoothstep(.3,.75,k*.6+n.y*.35)); c*=.30+1.05*s; c+=${col(o.glanz)}*pow(s,5.)*.22; float r=nn(vec2(p.x*.05+sin(p.y*.06),p.y*.5)); c*=.93+.12*r; gl_FragColor=vec4(mix(c,${col(o.dunst)},(1.-exp(-max(vE-30.,0.)*${(o.dichte ?? 0.0042).toFixed(4)}))*.94),1.); }`);
  const b = new THREE.Mesh(bg,bm); b.position.y = tief; b.frustumCulled = false; g.add(b); S.push(bm);
  // Wohnkuppeln, Gewächshäuser, Raketen, Sonnenfelder
  const glas = []; ringsum(15,o.innen ?? 46,170).forEach(([x,z,a],i)=>{ const s = rnd(6,12), y = tief+rnd(-1,3); M.push(teil(new THREE.CylinderGeometry(s*1.12,s*1.3,14,28),'#e9e4f2',mat4(x,y-5,z))); L.push(teil(new THREE.TorusGeometry(s*1.13,0.22,6,40),F[i%3],mat4(x,y+2.1,z,Math.PI/2),1.9)); glas.push(teil(new THREE.SphereGeometry(s,28,12,0,TAU,0,Math.PI/2),F[i%3],mat4(x,y+2,z)));
      for(let k=0;k<4;k++){ const q = k*1.6+i, r = s*0.45; if(i%2) turm(M,L,x+Math.cos(q)*r,y+2,z+Math.sin(q)*r,s*0.24,s*(0.3+0.1*k),'#ffffff',F[(i+k)%3]); else { M.push(teil(new THREE.IcosahedronGeometry(s*0.22,1),k%2 ? '#3fc07a' : '#7ad85a',mat4(x+Math.cos(q)*r,y+3.2+s*0.1,z+Math.sin(q)*r))); } }
      M.push(teil(new THREE.CylinderGeometry(1.5,1.5,26,10),'#cfc8de',mat4(x+Math.cos(a+1.9)*(s+12),y+0.8,z+Math.sin(a+1.9)*(s+12),0,-a-1.9,Math.PI/2))); });
  ringsum(5,62,130).forEach(([x,z],i)=>{ const X = -z*0.9, Z = x*0.9, y = tief+2; M.push(teil(new THREE.CylinderGeometry(5,6,3,24),'#8d87a8',mat4(X,y,Z)),teil(new THREE.CylinderGeometry(1.9,2.2,15,20),'#ffffff',mat4(X,y+10,Z)),teil(new THREE.ConeGeometry(1.9,5,20),F[i%3],mat4(X,y+20,Z)));
    for(let k=0;k<3;k++) M.push(teil(new THREE.BoxGeometry(0.35,5,3.4),F[i%3],mat4(X+Math.cos(k*2.09)*2.6,y+4,Z+Math.sin(k*2.09)*2.6,0,-k*2.09+Math.PI/2,0))); L.push(teil(new THREE.TorusGeometry(2.05,0.16,6,24),'#ffffff',mat4(X,y+13,Z,Math.PI/2),1.6)); });
  for(let i=0;i<24;i++){ const x = -70+(i%6)*9, z = 62+Math.floor(i/6)*9; M.push(teil(new THREE.BoxGeometry(7.4,0.3,5),'#2a49b4',mat4(x,tief+6,z,-0.5)),teil(new THREE.CylinderGeometry(0.25,0.25,9,6),'#d8d4e6',mat4(x,tief+1.5,z))); }
  g.add(matt(M),hell(L)); const gm = new THREE.Mesh(fuege(glas),new THREE.MeshStandardMaterial({ vertexColors:true, transparent:true, opacity:0.24, roughness:0.08, metalness:0.2, depthWrite:false, side:THREE.DoubleSide })); gm.frustumCulled = false; gm.renderOrder = 2; g.add(gm);
  const dr = Array.from({ length:8 },(_,i)=>{ const m = hell([teil(new THREE.BoxGeometry(2.6,0.4,1),'#ffffff',mat4(0,0,0),1.1),teil(new THREE.SphereGeometry(0.42,8,6),F[i%3],mat4(1.2,0,0),2.6),teil(new THREE.SphereGeometry(0.42,8,6),F[i%3],mat4(-1.2,0,0),2.6)]); g.add(m); return m; });
  return { g, S, tick(t){ dr.forEach((m,i)=>{ const a = i*0.9+t*(i%2 ? -0.09 : 0.08), r = 48+i*9; m.position.set(Math.cos(a)*r,-9+i*3+Math.sin(t*0.7+i)*1.5,Math.sin(a)*r); m.rotation.y = -a+Math.PI/2; }); } };
}

function inseln(o){
  const g = new THREE.Group(), S = [], F = o.farben;
  const wm = shader('varying vec3 vW; varying float vE; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 v=viewMatrix*w; vE=-v.z; gl_Position=projectionMatrix*v; }',
    `varying vec3 vW; varying float vE; uniform float uT; ${RAUSCH} float wo(vec2 p){ return fb(p*.016+vec2(uT*.02,0.))*.75+fb(p*.05-vec2(0.,uT*.03))*.25; } void main(){ vec2 p=vW.xz; float a=wo(p), b=wo(p+vec2(-7.,5.)), d=clamp((a-b)*7.+.55,0.,1.), k=smoothstep(.34,.62,a); vec3 c=mix(${col(o.tief)},mix(${col(o.schatten)},${col(o.wolke)},d),k); gl_FragColor=vec4(mix(c*1.16,${col(o.dunst)}*1.08,smoothstep(90.,430.,vE)),1.); }`);
  const w = new THREE.Mesh(new THREE.CircleGeometry(620,64).rotateX(-Math.PI/2),wm); w.position.y = o.y ?? -46; w.frustumCulled = false; g.add(w); S.push(wm);
  // Zwei Gruppen Inseln, die gegeneinander leicht auf und ab schweben
  const G = [0,1].map(()=>({ M:[], L:[] })); ringsum(o.n ?? 18,o.innen ?? 62,o.aussen ?? 210).forEach(([x,z],i)=>{ if(o.frei?.(x,z)) return; const { M, L } = G[i%2], s = rnd(6,11)+Math.hypot(x,z)*0.045, y = rnd(-30,-6)+Math.hypot(x,z)*0.1;
    const fg = new THREE.ConeGeometry(s,s*1.7,11,4), p = fg.attributes.position; for(let k=0;k<p.count;k++){ const f = 0.82+0.3*Math.abs(Math.sin(k*12.9898+i)); if(p.getY(k)<s*0.8) p.setXYZ(k,p.getX(k)*f,p.getY(k),p.getZ(k)*f); } fg.computeVertexNormals(); M.push(teil(fg,o.fels,mat4(x,y-s*0.87,z,Math.PI,i,0)),teil(new THREE.CylinderGeometry(s*1.02,s*0.96,s*0.16,22),o.gras,mat4(x,y,z)),teil(new THREE.CylinderGeometry(s*0.6,s*0.62,0.5,22),'#fff4dc',mat4(x,y+s*0.08,z)));
    L.push(teil(new THREE.TorusGeometry(s*0.61,0.14,6,40),F[i%3],mat4(x,y+s*0.08+0.3,z,Math.PI/2),1.6)); const h = i%3===0 ? 2 : 1; for(let k=0;k<h;k++) turm(M,L,x+(k ? s*0.3 : -s*0.1),y+s*0.08,z+(k ? -s*0.22 : 0),s*0.26,s*(0.9+0.5*((i+k)%3)),['#ffffff','#f0f4ff','#ffeedd'][i%3],F[(i+k)%3]);
    for(let k=0;k<7;k++){ const a = k/7*TAU+i, r = s*0.8, b = rnd(0.7,1.2)*s*0.11; M.push(teil(new THREE.CylinderGeometry(b*0.22,b*0.3,b*1.6,6),'#8a6248',mat4(x+Math.cos(a)*r,y+s*0.08+b*0.7,z+Math.sin(a)*r)),teil(new THREE.IcosahedronGeometry(b,1),o.baum[k%o.baum.length],mat4(x+Math.cos(a)*r,y+s*0.08+b*2,z+Math.sin(a)*r))); }
    if(i%2===0){ const a = i; L.push(teil(new THREE.CylinderGeometry(s*0.09,s*0.14,s*2.6,8,1,true),'#c8f2ff',mat4(x+Math.cos(a)*s,y-s*1.3,z+Math.sin(a)*s),1.0)); } });
  const gr = G.filter(e=>e.M.length).map(e=>{ const k = new THREE.Group(); k.add(matt(e.M),hell(e.L)); g.add(k); return k; });
  const zep = Array.from({ length:5 },(_,i)=>{ const m = matt([teil(new THREE.SphereGeometry(4,24,16).scale(2.1,1,1),F[i%3],mat4(0,0,0)),teil(new THREE.SphereGeometry(4.05,24,16).scale(2.1,0.3,1.005),'#ffffff',mat4(0,0,0)),teil(klotz(5,1.6,2,0.6,0.1),'#ffffff',mat4(0,-5.6,0)),teil(new THREE.BoxGeometry(2.6,5.4,0.3),'#ffffff',mat4(-7.6,0,0)),teil(new THREE.BoxGeometry(2.6,0.3,5.4),'#ffffff',mat4(-7.6,0,0))]); g.add(m); return m; });
  return { g, S, tick(t){ gr.forEach((k,i)=>k.position.y = Math.sin(t*0.45+i*2.6)*1.3); zep.forEach((m,i)=>{ const a = i*1.35+t*0.022*(i%2 ? -1 : 1), r = 74+i*17; m.position.set(Math.cos(a)*r,4+i*6+Math.sin(t*0.5+i)*1.2,Math.sin(a)*r); m.rotation.y = -a-Math.PI/2*(i%2 ? -1 : 1); }); } };
}

function strand(o){
  const g = new THREE.Group(), S = [], M = [], L = [], F = o.farben, y0 = o.y ?? -17;
  const wm = shader('varying vec3 vW; varying float vE; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 v=viewMatrix*w; vE=-v.z; gl_Position=projectionMatrix*v; }',
    `varying vec3 vW; varying float vE; uniform float uT; ${RAUSCH} float we(vec2 p){ return nn(p*.16+vec2(uT*.35,uT*.12))*.6+nn(p*.37-vec2(uT*.3,-uT*.22))*.4; }
    void main(){ vec2 p=vW.xz; float h=we(p); float e=.7; float nah=smoothstep(170.,30.,vE); vec3 n=normalize(vec3((h-we(p+vec2(e,0.)))*1.5*nah,1.,(h-we(p+vec2(0.,e)))*1.5*nah)); vec3 v=normalize(cameraPosition-vW); float fr=pow(1.-max(dot(n,v),0.),3.); float t=fb(p*.018); vec3 c=mix(${col(o.wasser)},${col(o.wasser2)},smoothstep(.35,.62,t)); c=mix(c,${col(o.spiegel)},fr*.75);
      float ca=smoothstep(.055,.0,abs(nn(p*.23+uT*.12)-nn(p*.27-uT*.1+5.)))*nah; c+=vec3(.75,1.,.95)*ca*.22; vec3 r=reflect(-v,n); c+=${col(o.sonne)}*pow(max(dot(r,normalize(vec3(${o.licht.join('.,')}.))),0.),90.)*1.5; gl_FragColor=vec4(mix(c,${col(o.dunst)},smoothstep(130.,470.,vE)),1.); }`);
  const w = new THREE.Mesh(new THREE.CircleGeometry(620,64).rotateX(-Math.PI/2),wm); w.position.y = y0; w.frustumCulled = false; g.add(w); S.push(wm);
  ringsum(o.n ?? 13,o.innen ?? 58,o.aussen ?? 200).forEach(([x,z],i)=>{ const s = rnd(9,15)+i*0.5; M.push(teil(new THREE.CylinderGeometry(s,s*1.35,3.4,30),'#ffe6b0',mat4(x,y0+0.4,z)),teil(new THREE.CylinderGeometry(s*0.66,s*0.8,1.6,26),'#58c878',mat4(x,y0+2.7,z))); L.push(teil(new THREE.RingGeometry(s*1.27,s*1.36,48),'#e8fffb',mat4(x,y0+0.14,z,-Math.PI/2),1.0));
    const y = y0+3.4; for(let k=0;k<(i%3 ? 1 : 3);k++) turm(M,L,x+[0,-0.32,0.34][k]*s,y,z+[0,0.25,0.2][k]*s,s*(k ? 0.2 : 0.3),s*(k ? 0.8 : 1.3+0.4*(i%3)),'#ffffff',F[(i+k)%3]); for(let k=0;k<5;k++){ const a = k/5*TAU+i*1.3; palme(M,x+Math.cos(a)*s*0.8,y0+1.8,z+Math.sin(a)*s*0.8,rnd(0.8,1.15)); }
    for(let k=0;k<4;k++){ const a = k*1.5+i*0.8+0.4; M.push(teil(new THREE.ConeGeometry(1.3,0.8,10),F[k%3],mat4(x+Math.cos(a)*s*0.98,y0+4.1,z+Math.sin(a)*s*0.98)),teil(new THREE.CylinderGeometry(0.07,0.07,2.2,6),'#ffffff',mat4(x+Math.cos(a)*s*0.98,y0+2.8,z+Math.sin(a)*s*0.98))); } });
  g.add(matt(M),hell(L)); const bo = Array.from({ length:8 },(_,i)=>{ const m = matt([teil(klotz(2.6,1.3,8,1.2,0.15),'#ffffff',mat4(0,-0.3,0)),teil(klotz(1.8,1,3,0.6,0.1),F[i%3],mat4(0,0.9,-0.6)),...(i%2 ? [teil(new THREE.CylinderGeometry(0.1,0.1,9,6),'#e8e8f4',mat4(0,5,0.6)),teil(new THREE.ConeGeometry(3,8,3).scale(0.08,1,1),F[(i+1)%3],mat4(0,5.6,-1.2))] : [])]); g.add(m); return m; });
  return { g, S, tick(t){ bo.forEach((m,i)=>{ const s = i%2 ? -1 : 1, a = i*0.8+t*s*(i%2 ? 0.018 : 0.045), r = 40+i*9; m.position.set(Math.cos(a)*r,y0+0.35+Math.sin(t*1.3+i)*0.18,Math.sin(a)*r); m.rotation.set(Math.sin(t+i)*0.04,-a+(s>0 ? 0 : Math.PI),Math.sin(t*0.9+i)*0.06); }); } };
}

const ART = {
  orbit:[orbit,{ farben:['#4fe3ff','#ff5fa8','#ffd23f'], planet:[-40,-262,-70], meer:'#0a3a8a', meer2:'#1a78c8', land:'#2a8a5a', land2:'#c8a868', luft:'#5ab8ff' }],
  mars:[mars,{ farben:['#5fe8ff','#ffb03a','#ff6a9a'], boden:'#8a3420', boden2:'#e88a50', glanz:'#ffd0a0', dunst:'#e89a78' }],
  inseln:[inseln,{ farben:['#4fd8ff','#ff8ac0','#ffd23f'], tief:'#6ab0f0', schatten:'#b8cff4', wolke:'#ffffff', dunst:'#d4e6ff', fels:'#8a7a9c', gras:'#6ad07a', baum:['#3fae6a','#6cc85a','#ff9ac0'] }],
  strand:[strand,{ farben:['#ff8a5a','#4fe0d8','#ffd23f'], wasser:'#0f8fb8', wasser2:'#3fd8cc', spiegel:'#a8e4ff', sonne:'#fff0c8', licht:[-2,1,-4], dunst:'#bfeaff' }],
};
export function welt(name, o={}){ const [f,v] = ART[name], w = f({ ...v, ...o }); return { gruppe:w.g, stoffe:w.S, tick:w.tick }; }
