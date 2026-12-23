// Was um das Brett herum steht: Himmel, Promenade und Glaskuppel. Die Stadt steht in stadt.js.
import * as THREE from 'three';
import { uhr } from './stoffe.js';
import { KUPPEL_R, PLATZ } from './mass.js';

/** Kuppel im Rampenlicht: da 0…1 = wie deutlich das Glas von außen spiegelt (nur im Anflug), welle 0…1 = Lichtring, der am Glas hochläuft */
export const glas = { da:{ value:0 }, welle:{ value:-1 } };

export const SONNE = new THREE.Vector3(-0.52, 0.72, 0.46).normalize();
export const KUPPEL_SY = 0.72;
export const nebel = ()=>new THREE.FogExp2(new THREE.Color('#D9A3B4'), 0.0008);

export function himmel(){
  const mat = new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false, fog:false, uniforms:{ uZeit:uhr, uSonne:{ value:SONNE } },
    vertexShader:`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader:`varying vec3 vD; uniform float uZeit; uniform vec3 uSonne;
      float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*n(p); p=p*2.03+7.1; a*=.5; } return r; }
      void main(){ vec3 d=normalize(vD); float y=d.y;
        vec3 c=mix(vec3(1.,.66,.44),vec3(.93,.46,.50),smoothstep(-.02,.13,y));
        c=mix(c,vec3(.44,.34,.68),smoothstep(.08,.36,y)); c=mix(c,vec3(.12,.17,.46),smoothstep(.30,.95,y));
        c=mix(c,vec3(.55,.36,.48),smoothstep(0.,-.25,y));
        if(y>.015){ vec2 q=d.xz/(y+.16); float w=fb(q*1.15+uZeit*.006); float m=smoothstep(.50,.78,w)*smoothstep(.015,.14,y)*smoothstep(1.,.45,y);
          c=mix(c,mix(vec3(1.,.70,.60),vec3(.80,.62,.86),smoothstep(.1,.5,y)),m*.62); }
        gl_FragColor=vec4(c,1.); }` });
  const h = new THREE.Mesh(new THREE.SphereGeometry(1800,48,24), mat); h.renderOrder = -10; h.frustumCulled = false; return h;
}

/** Promenade zwischen goldenem Ring und Kuppel, mit Pflanzbeeten und Bäumen */
export function promenade(farbstoffe, baeume){
  const g = new THREE.Group(), D = PLATZ;                 // D: Verschiebung nach außen
  const tex = leinwand(2048,256,(c,w,h)=>{          // u = Winkel (11 Wiederholungen), v = innen→außen
    c.fillStyle='#B9A6C8'; c.fillRect(0,0,w,h);
    const reihen=[0,34,62,98,136,174,212,256];
    for(let r=0;r<reihen.length-1;r++){ const y0=reihen[r], y1=reihen[r+1], n=[32,16,16,16,16,16,32][r];
      for(let i=-1;i<=n;i++){ const x=(i+(r%2)*.5)/n*w; const t=((i*37+r*91)%17+17)%17/17;
        c.fillStyle = r===0||r===6 ? `hsl(230,42%,${27+t*7}%)` : (i+r)%4===0 && r%2===1 ? `hsl(${338+t*10},62%,${74+t*5}%)` : `hsl(${26+t*14},${62+t*20}%,${83+t*8}%)`; c.fillRect(x+1.5,y0+1.5,w/n-3,y1-y0-3); } }
    c.fillStyle='#F6C24A'; c.fillRect(0,31,w,7); c.fillRect(0,208,w,7);
  });
  tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(11,1); tex.anisotropy = 8;
  const ring = ringband(63.4+D, 79.4+D, 320, 5); const pl = new THREE.Mesh(ring, new THREE.MeshStandardMaterial({ map:tex, roughness:.7 }));
  pl.position.y = .5; pl.receiveShadow = true; g.add(pl);
  const rand = new THREE.Mesh(new THREE.CylinderGeometry(63.4+D,63.4+D,3.5,260,1,true), new THREE.MeshStandardMaterial({ color:'#3A4478', roughness:.6, side:THREE.BackSide })); rand.position.y = -1.25; g.add(rand);
  // Beete als Bogenstücke
  const beet = new THREE.MeshStandardMaterial({ color:'#5FB77E', roughness:.95 }), kante = new THREE.MeshStandardMaterial({ color:'#F7F1FA', roughness:.5 });
  const nB = 32, baum = [], busch = [];
  const bogen = (r0,r1,a0,a1,y0,y1)=>{ const s=new THREE.Shape(); s.absarc(0,0,r1,a0,a1,false); s.absarc(0,0,r0,a1,a0,true); const e=new THREE.ExtrudeGeometry(s,{ depth:y1-y0, bevelEnabled:false, curveSegments:10 }); e.rotateX(-Math.PI/2); e.translate(0,y0,0); return e; };
  const K=[], E=[];
  for(let i=0;i<nB;i++){ const m=(i+.5)/nB*Math.PI*2, b=Math.PI/nB*.62;
    K.push(bogen(70.4+D,74.4+D,m-b,m+b,.5,.95)); E.push(bogen(70.75+D,74.05+D,m-b+.005,m+b-.005,.5,1.08));
    for(const k of [-.6,0,.6]) baum.push([72.4+D, m+b*k, .85+((i*7+k*10)%5+5)%5*.07, i]);
    for(const k of [-.82,-.3,.3,.82]) busch.push([72.4+D+((i+k*10)%3-1)*.5, m+b*k, .5+((i*3+k*10)%4+4)%4*.08]);
  }
  const kM = new THREE.Mesh(vereine(K), kante), eM = new THREE.Mesh(vereine(E), beet); kM.castShadow = kM.receiveShadow = eM.receiveShadow = true; g.add(kM, eM);
  const o = new THREE.Object3D();
  baeume.forEach((netz,bi)=>{ const l = baum.filter((b,i)=>i%baeume.length===bi); const im = new THREE.InstancedMesh(netz, farbstoffe, l.length);
    l.forEach(([r,a,s],i)=>{ o.position.set(Math.cos(a)*r,1.0,-Math.sin(a)*r); o.rotation.set(0,a*7,0); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i,o.matrix); }); im.castShadow = im.receiveShadow = true; g.add(im); });
  const bu = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,2), new THREE.MeshStandardMaterial({ roughness:.9 }), busch.length), F=['#3E9A6B','#58B27A','#7CC98A','#F08FB6'].map(c=>new THREE.Color(c));
  busch.forEach(([r,a,s],i)=>{ o.position.set(Math.cos(a)*r,1.15,-Math.sin(a)*r); o.rotation.set(0,a*5,0); o.scale.set(s*1.25,s*.85,s*1.1); o.updateMatrix(); bu.setMatrixAt(i,o.matrix); bu.setColorAt(i,F[(i*7)%4]); }); bu.castShadow = true; g.add(bu);
  // Laternen am Wasser und Fahnen in den vier Weltfarben
  const nL = 64, mast = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09,.13,3.2,8), new THREE.MeshStandardMaterial({ color:'#2B3463', roughness:.5 }), nL), glas = new THREE.InstancedMesh(new THREE.SphereGeometry(.34,14,10), new THREE.MeshBasicMaterial({ color:'#FFE7B8' }), nL);
  const fM = new THREE.InstancedMesh(new THREE.CylinderGeometry(.12,.16,7.5,8), new THREE.MeshStandardMaterial({ color:'#F3EEFF', roughness:.4 }), nB), tG = new THREE.PlaneGeometry(1.5,4.2,4,8); tG.translate(.85,0,0);
  const tuch = new THREE.InstancedMesh(tG, new THREE.MeshStandardMaterial({ side:THREE.DoubleSide, roughness:.8 }), nB), W=['#FF5B3D','#4FC98A','#B58CFF','#FF9A3C'].map(c=>new THREE.Color(c));
  o.scale.setScalar(1);
  for(let i=0;i<nL;i++){ const a=(i+.5)/nL*Math.PI*2, x=Math.cos(a)*(64.6+D), z=-Math.sin(a)*(64.6+D); o.rotation.set(0,0,0); o.position.set(x,2.1,z); o.updateMatrix(); mast.setMatrixAt(i,o.matrix); o.position.y=3.9; o.updateMatrix(); glas.setMatrixAt(i,o.matrix); }
  for(let i=0;i<nB;i++){ const a=i/nB*Math.PI*2; o.position.set(Math.cos(a)*(72.4+D),4.2,-Math.sin(a)*(72.4+D)); o.rotation.set(0,a+Math.PI/2,0); o.updateMatrix(); fM.setMatrixAt(i,o.matrix); o.position.y=5.6; o.updateMatrix(); tuch.setMatrixAt(i,o.matrix); tuch.setColorAt(i,W[Math.floor(((a+1e-3)/(Math.PI/2))%4)]); }
  mast.castShadow = fM.castShadow = tuch.castShadow = true; g.add(mast, glas, fM, tuch);
  return g;
}
export function leinwand(w,h,male){ const c=document.createElement('canvas'); c.width=w; c.height=h; male(c.getContext('2d'),w,h); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t; }
function ringband(r0,r1,n,m){
  const P=[],U=[],I=[]; for(let i=0;i<=n;i++) for(let j=0;j<=m;j++){ const a=i/n*Math.PI*2, r=r0+(r1-r0)*j/m; P.push(Math.cos(a)*r,0,Math.sin(a)*r); U.push(i/n,1-j/m); }
  for(let i=0;i<n;i++) for(let j=0;j<m;j++){ const a=i*(m+1)+j; I.push(a,a+m+1,a+1, a+1,a+m+1,a+m+2); }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function vereine(L){
  let n=0; const g=new THREE.BufferGeometry(), P=[], N=[]; L.forEach(x=>{ const y=x.index?x.toNonIndexed():x; P.push(y.attributes.position.array); N.push(y.attributes.normal.array); n+=y.attributes.position.array.length; });
  const p=new Float32Array(n), q=new Float32Array(n); let o=0; P.forEach((a,i)=>{ p.set(a,o); q.set(N[i],o); o+=a.length; }); g.setAttribute('position',new THREE.BufferAttribute(p,3)); g.setAttribute('normal',new THREE.BufferAttribute(q,3)); return g;
}

/** Glaskuppel: von außen verschwindet die vordere Hälfte fast, damit das Brett immer zu sehen ist */
export function kuppel(){
  const g = new THREE.Group(), T0=.13, R=KUPPEL_R;
  const mat = new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, uniforms:{ uZeit:uhr, uDa:glas.da, uWelle:glas.welle, uSonne:{ value:SONNE } },
    vertexShader:`varying vec2 vUv; varying vec3 vW, vN; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(position); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:`varying vec2 vUv; varying vec3 vW, vN; uniform float uZeit, uDa, uWelle; uniform vec3 uSonne;
      float linie(float x,float b){ float w=fwidth(x); float d=abs(fract(x-.5)-.5); return smoothstep(b+w,b,d)*min(1.,b*2./max(w,1e-4)+.35); }
      float h(vec3 p){ return fract(sin(dot(p,vec3(41.3,289.1,97.7)))*43758.5); }
      void main(){ vec3 v=normalize(vW-cameraPosition), N=normalize(vN); float fr=1.-abs(dot(v,N)); float fr1=fr; fr=fr*fr*fr;
        float r=vUv.y*12., s=vUv.x*64.; float l=max(linie(r,.012), max(linie(s+r*.5,.014), linie(s-r*.5,.014)));
        float blitz=smoothstep(.985,1.,sin(vUv.y*5.-uZeit*.35+vUv.x*12.566))*.25;
        vec3 c=mix(vec3(.62,.80,1.),vec3(1.,.93,.96),l); float a=.012+fr*.20+l*(.12+blitz); if(gl_FrontFacing) a*=.38;
        if(uDa>.01){      // jede Scheibe ein wenig anders geneigt, dazu Himmel und Sonne als Spiegelung
          vec3 id=vec3(floor(r),floor(s+r*.5),floor(s-r*.5)); float z=h(id); vec3 n=normalize(N+(vec3(z,h(id+3.),h(id+7.))-.5)*.09); if(!gl_FrontFacing) n=-n;
          vec3 R=reflect(v,n); vec3 hi=mix(vec3(1.,.70,.50),vec3(.78,.56,.78),smoothstep(.0,.25,R.y)); hi=mix(hi,vec3(.36,.46,.86),smoothstep(.2,.8,R.y)); float so=pow(max(dot(R,uSonne),0.),90.);
          vec3 c2=mix(hi,vec3(1.,.97,.95),l*.75)+vec3(1.,.86,.62)*so*.9; float a2=.07+.05*z+.62*fr1*fr1*fr1+l*.42+so*.6; if(!gl_FrontFacing) a2*=.30;
          float w=vN.y-uWelle; float ring=exp(-w*w*900.)+.45*exp(-max(-w,0.)*14.)*step(w,0.)*l; c2=mix(c2,vec3(1.,.86,.55),clamp(ring,0.,1.)); a2+=ring*(.30+.55*l)*step(0.,uWelle);
          c=mix(c,c2,uDa); a=mix(a,min(a2,.92),uDa); }
        a*=smoothstep(4.,30.,distance(vW,cameraPosition)); gl_FragColor=vec4(c,a); }` });
  const d = new THREE.Mesh(new THREE.SphereGeometry(R,128,48,0,Math.PI*2,T0,Math.PI/2-T0), mat); d.scale.y = KUPPEL_SY; d.renderOrder = 2; g.add(d);
  const metall = new THREE.MeshStandardMaterial({ color:'#EDEBFA', roughness:.35, metalness:.35 }), gold = new THREE.MeshStandardMaterial({ color:'#FFC247', roughness:.3, metalness:.75 });
  // Von außen gesehen verschwinden die vorderen Rippen, damit nichts vor dem Brett steht
  const rippenstoff = metall.clone();
  rippenstoff.onBeforeCompile = s=>{ s.uniforms.uDa = glas.da;
    s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vK;').replace('#include <project_vertex>','#include <project_vertex>\n vK=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vK; uniform float uDa;').replace('void main() {',`void main() {
      vec3 q = vec3(1.,1./${KUPPEL_SY},1.); if(uDa<.5 && length(cameraPosition*q)>${(R-3).toFixed(1)} && dot(vK*q, (cameraPosition-vK)*q)>0.) discard;`); };
  const rippe = []; for(let k=0;k<=24;k++){ const th=T0+(Math.PI/2-T0)*k/24; rippe.push(new THREE.Vector3(Math.sin(th)*R,Math.cos(th)*R*KUPPEL_SY,0)); }
  const rG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rippe),40,.26,8), rI = new THREE.InstancedMesh(rG, rippenstoff, 16), o = new THREE.Object3D();
  for(let i=0;i<16;i++){ o.rotation.set(0,(i+.5)/16*Math.PI*2,0); o.updateMatrix(); rI.setMatrixAt(i,o.matrix); } g.add(rI);
  // Strebepfeiler rund um den Fuß, die vier Zufahrten bleiben offen
  { const f=new THREE.Shape([[79.6,-.3],[93,-.3],[92.6,.35],[86.5,2.0],[82.6,5.2],[80.6,10.2],[79.4,10.2]].map(p=>new THREE.Vector2(p[0]+PLATZ,p[1]))), e=new THREE.ExtrudeGeometry(f,{ depth:.9, bevelEnabled:true, bevelSize:.14, bevelThickness:.14, bevelSegments:2 }); e.translate(0,0,-.45);
    const w=[]; for(let i=0;i<64;i++){ const a=(i+.5)/64*Math.PI*2, q=((a+2.42)%(Math.PI/2)+Math.PI/2)%(Math.PI/2); if(Math.min(q,Math.PI/2-q)>.085) w.push(a); }
    const im=new THREE.InstancedMesh(e,metall,w.length); w.forEach((a,i)=>{ o.rotation.set(0,-a,0); o.updateMatrix(); im.setMatrixAt(i,o.matrix); }); g.add(im); }
  const reif = (r,y,d,m,n=220)=>{ const t=new THREE.Mesh(new THREE.TorusGeometry(r,d,12,n),m); t.rotation.x=Math.PI/2; t.position.y=y; g.add(t); };
  reif(R,.6,1.15,metall); reif(R,1.85,.22,gold); reif(Math.sin(T0)*R, Math.cos(T0)*R*KUPPEL_SY, .6, metall, 64); reif(Math.sin(T0)*R, Math.cos(T0)*R*KUPPEL_SY+.62, .2, gold, 64);
  return g;
}
