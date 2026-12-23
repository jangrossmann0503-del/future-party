// Kulisse von „Sniper Run“: Hafenfest bei Nacht. Himmel, Skyline am Wasser, Riesenrad, Rieseneule im Schwimmring,
// Heißluftballons, Feuerwerk, dazu Bausteine für die Strecke (Lichterketten, Lauflicht-Pfeile, Zielscheibe, Kräne).
//   const n = buildNacht(scene);  n.update(t, dt);  n.fest = 0…1 (wie viel Feuerwerk);  n.rakete(x, y, z, farbe)
// Die Modelle (Kran, Riesenrad, Eule) kommen aus sniper-glb.js und erscheinen, sobald ladeModelle() fertig ist.
import * as THREE from 'three';
import { ladeModelle, modell } from './sniper-modelle.js';

export const WASSER_Y = -5.6;
export const BUNT = ['#ff4f8b','#ffc23a','#35d6ff','#7dff8a','#b07cff','#ff7a3d'];
const V = (x,y,z)=>new THREE.Vector3(x,y,z), add = { transparent:true, depthWrite:false, blending:THREE.AdditiveBlending };
const farbe = (c,k=1)=>new THREE.Color(c).multiplyScalar(k);
function zufall(a){ return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const ruhig = ()=>{ try{ return matchMedia('(prefers-reduced-motion:reduce)').matches; }catch(e){ return false; } };

const HIMMEL = `
vec3 himmel(vec3 d){ float h=d.y; vec3 c=mix(vec3(.25,.075,.26),vec3(.050,.050,.185),smoothstep(-.02,.22,h)); c=mix(c,vec3(.012,.022,.085),smoothstep(.16,.75,h));
  float az=atan(d.x,-d.z); c+=vec3(.42,.12,.16)*exp(-max(h,0.)*13.)*(.55+.45*cos(az)); c+=vec3(.0,.13,.20)*exp(-max(h,0.)*9.)*(.5-.5*cos(az)); return c; }`;

// ---------- Himmel ----------
function himmel(){
  const mat = new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false, fog:false, uniforms:{ t:{ value:0 } },
    vertexShader:'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader:`varying vec3 d; uniform float t; ${HIMMEL}
      float h1(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
      void main(){ vec3 n=normalize(d); vec3 c=himmel(n); float az=atan(n.z,n.x);
        vec2 q=vec2(az*70.,n.y*90.), g=floor(q), f=fract(q)-.5; float r=h1(g); vec2 o=vec2(h1(g+3.)-.5,h1(g+7.)-.5)*.6;
        c+=step(.90,r)*smoothstep(.13,.0,length(f-o))*smoothstep(.08,.35,n.y)*(.55+.45*sin(t*1.7+r*400.))*vec3(.85,.92,1.2);
        float b=n.y-.34-.07*sin(az*2.+t*.05)-.03*sin(az*7.-t*.12); float v=smoothstep(-.02,.02,b)*exp(-max(b,0.)*7.)*(.55+.45*sin(az*26.+sin(az*9.+t*.25)*2.));
        c+=mix(vec3(.05,.42,.36),vec3(.36,.14,.55),clamp(b*4.,0.,1.))*v*.34*(.5+.5*sin(az*1.5+1.));
        vec3 m=normalize(vec3(.52,.44,-.73)); float s=dot(n,m); c+=vec3(1.5,1.42,1.2)*smoothstep(.99905,.99925,s)*(.86+.14*sin(n.x*210.)*sin(n.y*170.)); c+=vec3(.30,.26,.36)*pow(max(s,0.),190.);
        gl_FragColor=vec4(c,1.); }` });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1700,48,24), mat); m.renderOrder = -10; m.frustumCulled = false; return m;
}

// ---------- Skyline ----------
function skyline(rng){
  const N = 250, geo = new THREE.BoxGeometry(1,1,1).translate(0,.5,0), mat = new THREE.ShaderMaterial({
    vertexShader:'varying vec3 w,n,s; varying vec2 q; varying float seed; varying float dist; void main(){ vec4 p=modelMatrix*instanceMatrix*vec4(position,1.); s=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); n=normal; w=position*s; seed=fract(sin(dot(instanceMatrix[3].xz,vec2(12.98,78.23)))*43758.5); q=vec2(abs(normal.x)>.5?w.z:w.x,w.y); vec4 v=viewMatrix*p; dist=-v.z; gl_Position=projectionMatrix*v; }',
    fragmentShader:`varying vec3 w,n,s; varying vec2 q; varying float seed; varying float dist;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      vec3 neon(float k){ return k<.25?vec3(.15,1.1,1.4):k<.5?vec3(1.5,.25,.75):k<.75?vec3(1.5,.75,.18):vec3(.7,.4,1.6); }
      void main(){ float side=1.-step(.5,abs(n.y)); vec3 c=mix(vec3(.030,.036,.11),vec3(.075,.05,.17),seed)*(.75+.5*max(n.x*.6+n.z*.4,0.)); c+=vec3(.20,.07,.18)*exp(-w.y*.035);
        vec2 z=vec2(q.x/2.7,q.y/3.6), id=floor(z), f=fract(z), fw=fwidth(z); float win=smoothstep(.14,.22,f.x)*smoothstep(.86,.78,f.x)*smoothstep(.24,.32,f.y)*smoothstep(.76,.68,f.y); win=mix(win,.30,smoothstep(.3,.8,max(fw.x,fw.y)));
        float r=h(id+seed*91.); float an=step(.73,r); an=mix(an,.27,smoothstep(.5,1.2,max(fw.x,fw.y))); vec3 wc=mix(vec3(1.15,.72,.36),vec3(.35,.8,1.15),step(.72,h(id*1.7+seed)));
        c+=side*win*an*wc*.52;
        float k=fract(seed*17.3); float band=smoothstep(1.1,.2,abs(s.y-2.2-w.y))+step(.5,k)*smoothstep(.7,.1,abs(s.y*.62-w.y)); c+=side*band*step(.42,seed)*neon(k)*.95;
        float half_=(abs(n.x)>.5?s.z:s.x)*.5; c+=side*step(.80,seed)*smoothstep(.7,.15,abs(abs(q.x)-half_+.5))*neon(fract(seed*41.))*.8;
        c=mix(c,vec3(.105,.050,.165),1.-exp(-dist*.0010)); gl_FragColor=vec4(c,1.); }` });
  const im = new THREE.InstancedMesh(geo, mat, N), d = new THREE.Object3D(); im.frustumCulled = false;
  for(let i=0;i<N;i++){ const a = (i+rng()*.8)/N*Math.PI*2*3, r = 175+Math.pow(rng(),1.3)*330, fern = (r-175)/330, b = 11+rng()*15+fern*10; d.position.set(Math.sin(a)*r, WASSER_Y-1, -Math.cos(a)*r); d.rotation.y = a+(rng()-.5)*.7; d.scale.set(b, 12+rng()*24+fern*46+(rng()<.09 ? 44 : 0), b*(.7+rng()*.6)); d.updateMatrix(); im.setMatrixAt(i,d.matrix); }
  return im;
}

// ---------- Wasser: spiegelt Himmel, Skyline und die Lichter des Festes ----------
const LICHTER = [[-44,24,-44,1.5,.5,.9,26],[38,4,8,1.6,.75,.2,14],[0,14,-6,1.4,.3,.25,8],[-19,18,30,.3,.9,1.4,8],[19,18,50,1.4,.6,.2,8],[0,2,95,.4,.9,1.3,12]];
function wasser(){
  const mat = new THREE.ShaderMaterial({ uniforms:{ t:{ value:0 }, L:{ value:LICHTER.map(l=>new THREE.Vector4(l[0],l[1],l[2],l[6])) }, C:{ value:LICHTER.map(l=>V(l[3],l[4],l[5])) } },
    vertexShader:'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader:`varying vec3 w; uniform float t; uniform vec4 L[${LICHTER.length}]; uniform vec3 C[${LICHTER.length}]; ${HIMMEL}
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float nz(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 v=cameraPosition-w; float dist=length(v); v/=dist; float nah=1./(1.+dist*.03); vec2 p=w.xz;
        vec2 a=vec2(nz(p*.55+t*.5)-nz(p*.55+vec2(9.,3.)-t*.42),nz(p*.6+vec2(5.,1.)+t*.45)-nz(p*.6-t*.4)), b=vec2(nz(p*.13+t*.16)-.5,nz(p*.13+7.-t*.13)-.5);
        vec3 n=normalize(vec3((a*.20+b*.26)*(.10+.90*nah),1.).xzy); vec3 r=reflect(-v,n); r.y=abs(r.y); float fr=.08+.92*pow(1.-max(dot(n,v),0.),4.);
        vec3 c=vec3(.004,.030,.062)+himmel(r)*fr*.62*vec3(.7,1.,1.15); float az=atan(r.x,-r.z);
        float s=floor(az*60.); float k=h(vec2(s,3.)); vec3 ck=k<.33?vec3(1.2,.62,.28):k<.66?vec3(.25,.85,1.2):vec3(1.2,.28,.7); c+=ck*fr*.55*step(.35,h(vec2(s,8.)))*smoothstep(.30*k+.06,.0,r.y);
        for(int i=0;i<${LICHTER.length};i++){ vec3 q=L[i].xyz-w; float l=length(q); vec3 e=q/l; vec2 u=vec2(dot(normalize(r.xz),normalize(e.xz)),r.y-e.y); float br=L[i].w/l; c+=C[i]*exp(-(1.-u.x)*2./(br*br*.55+.0006))*exp(-u.y*u.y*7.)*.55; }
        c=mix(c,vec3(.075,.045,.145),1.-exp(-dist*.0014)); gl_FragColor=vec4(c,1.); }` });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1700,1700), mat); m.rotation.x = -Math.PI/2; m.position.y = WASSER_Y; return m;
}

// ---------- Leuchttafeln über der Stadt ----------
function tafel(text, a, b, br){
  const c = document.createElement('canvas'); c.width = 1024; c.height = 200; const g = c.getContext('2d'); const gr = g.createLinearGradient(0,0,1024,0); gr.addColorStop(0,a); gr.addColorStop(1,b);
  g.font = '900 112px Unbounded, Rubik, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.shadowColor = a; g.shadowBlur = 34; g.strokeStyle = gr; g.lineWidth = 7; g.strokeText(text,512,104,960); g.shadowBlur = 0; g.globalAlpha = .35; g.fillStyle = gr; g.fillText(text,512,104,960);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(br, br*200/1024), new THREE.MeshBasicMaterial({ map:t, ...add, fog:false, color:new THREE.Color(1.7,1.7,1.7) }));
}

// ---------- Heißluftballons ----------
function ballons(rng){
  const prof = [[.02,-1.25],[.34,-1.2],[.52,-.92],[.86,-.35],[1,.15],[.93,.58],[.66,.92],[.3,1.08],[.001,1.12]].map(p=>new THREE.Vector2(...p)), glatt = new THREE.SplineCurve(prof).getPoints(22); glatt.forEach(p=>p.x = Math.max(.001,p.x));
  const geo = new THREE.LatheGeometry(glatt, 32), N = 11, korb = new THREE.CylinderGeometry(.17,.14,.24,12).translate(0,-1.72,0);
  const mat = new THREE.ShaderMaterial({ side:THREE.DoubleSide, uniforms:{ t:{ value:0 } }, vertexShader:'varying vec3 p,c; varying float ph; void main(){ p=position; c=instanceColor; ph=instanceMatrix[3].x; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
    fragmentShader:'varying vec3 p,c; varying float ph; uniform float t; void main(){ float a=atan(p.z,p.x); float s=smoothstep(-.12,.12,sin(a*8.)); vec3 k=mix(c,vec3(1.,.93,.82),s*.82); float g=.24+.95*exp(-(p.y+1.2)*1.15)*(.86+.14*sin(t*5.+ph)+.35*smoothstep(.93,1.,sin(t*.7+ph))); k*=g*(.88+.12*cos(a*16.)); gl_FragColor=vec4(k,1.); }' });
  const g = new THREE.Group(), im = new THREE.InstancedMesh(geo,mat,N), ik = new THREE.InstancedMesh(korb,new THREE.MeshBasicMaterial({ color:'#5a3423' }),N), D = []; im.frustumCulled = ik.frustumCulled = false; g.add(im,ik);
  for(let i=0;i<N;i++){ const a = (i+.35+rng()*.3)/N*Math.PI*2, r = 85+rng()*70; D.push({ x:Math.sin(a)*r, y:30+rng()*34, z:30-Math.cos(a)*r, s:5.5+rng()*3.5, p:rng()*9 }); im.setColorAt(i, farbe(BUNT[i%6])); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  g.userData.update = t=>{ mat.uniforms.t.value = t; D.forEach((d,i)=>{ m.compose(V(d.x+Math.sin(t*.07+d.p)*5, d.y+Math.sin(t*.35+d.p)*1.6, d.z+Math.cos(t*.06+d.p)*5), q.setFromEuler(e.set(Math.sin(t*.4+d.p)*.03,t*.05+d.p,0)), V(d.s,d.s,d.s)); im.setMatrixAt(i,m); ik.setMatrixAt(i,m); }); im.instanceMatrix.needsUpdate = ik.instanceMatrix.needsUpdate = true; };
  return g;
}

// ---------- Feuerwerk: 8 Schüsse mit je 260 Funken in einem Zeichenaufruf ----------
function feuerwerk(){
  const B = 8, N = 260, d = new Float32Array(B*N*3), b = new Float32Array(B*N*2), rng = zufall(5);
  for(let k=0;k<B;k++) for(let i=0;i<N;i++){ const j = k*N+i, u = rng()*2-1, a = rng()*6.283, s = Math.sqrt(1-u*u), r = k%3===1 ? (i%2 ? 1 : .55) : .72+rng()*.38; d.set([Math.cos(a)*s*r,u*r,Math.sin(a)*s*r], j*3); b.set([k,rng()], j*2); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(d,3)); geo.setAttribute('b', new THREE.BufferAttribute(b,2));
  const O = [...Array(B)].map(()=>new THREE.Vector4(0,-999,0,99)), C = [...Array(B)].map(()=>V(1,1,1));
  const mat = new THREE.ShaderMaterial({ ...add, uniforms:{ O:{ value:O }, C:{ value:C }, px:{ value:900 } },
    vertexShader:`attribute vec2 b; uniform vec4 O[${B}]; uniform vec3 C[${B}]; uniform float px; varying vec3 c; void main(){ vec4 o=O[int(b.x+.5)]; float u=o.w/2.3; float w=(1.-exp(-o.w*2.6))*24.; vec3 p=o.xyz+position*w*(1.-.16*floor(b.y*4.)/4.*step(u,.8)); p.y-=o.w*o.w*1.5; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v;
      float an=step(u,1.)*step(0.,u); float f=(1.-u)*(1.-u)*(u>.45?.55+.45*sin(o.w*38.+b.y*90.):1.); c=mix(C[int(b.x+.5)],vec3(1.6,1.4,1.1),smoothstep(.12,.0,u)+step(.86,b.y)*.6)*f*5.5*an; gl_PointSize=an*clamp(px*1.5/-v.z,4.,26.); }`,
    fragmentShader:'varying vec3 c; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(c*exp(-r*r*4.5)*step(r,1.),1.); }' });
  const m = new THREE.Points(geo, mat); m.frustumCulled = false; let n = 0;
  m.userData = { schuss(x,y,z,c){ const i = n++%B; O[i].set(x,y,z,0); const k = farbe(c); C[i].set(k.r,k.g,k.b); }, update(dt){ mat.uniforms.px.value = innerHeight; for(const o of O) o.w += dt; m.visible = O.some(o=>o.w<2.4); } };
  return m;
}

// ---------- Suchscheinwerfer am Himmel ----------
function strahlen(){
  const geo = new THREE.CylinderGeometry(9,.6,190,24,1,true).translate(0,95,0), g = new THREE.Group(), O = [[-70,-70,'#35d6ff'],[64,-78,'#ff4f8b'],[-92,110,'#b07cff'],[88,128,'#ffc23a']];
  O.forEach(([x,z,c],i)=>{ const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...add, side:THREE.DoubleSide, uniforms:{ c:{ value:farbe(c) } }, vertexShader:'varying vec2 u; varying vec3 n,v; void main(){ u=uv; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }', fragmentShader:'varying vec2 u; varying vec3 n,v; uniform vec3 c; void main(){ float r=pow(abs(dot(normalize(n),normalize(v))),1.6); gl_FragColor=vec4(c*r*pow(1.-u.y,1.7)*.26,1.); }' })); m.position.set(x,WASSER_Y,z); m.userData.i = i; g.add(m); });
  g.userData.update = t=>g.children.forEach(m=>{ const i = m.userData.i; m.rotation.set(Math.sin(t*.21+i*2)*.42,0,Math.cos(t*.17+i*1.3)*.42); }); return g;
}

export function buildNacht(scene){
  const rng = zufall(11), H = himmel(), S = skyline(rng), W = wasser(), B = ballons(rng), F = feuerwerk(), L = strahlen(), welt = new THREE.Group(); scene.add(H,S,W,B,F,L,welt);
  const t1 = tafel('HAFENFEST','#ff4f8b','#ffc23a',105); t1.position.set(66,58,-165); t1.rotation.y = -.3; welt.add(t1);
  const t2 = tafel('LAUFT! LAUFT!','#35d6ff','#7dff8a',130); t2.position.set(4,58,235); t2.rotation.y = Math.PI; welt.add(t2);
  let rad = null, gondeln = [], eule = null, wart = .5, lichtrad = null;
  ladeModelle().then(()=>{
    // Riesenrad auf eigener Mole, Lichtmuster per Shader
    rad = new THREE.Group(); rad.position.set(-46,26.5,-46); rad.rotation.y = .42; rad.scale.setScalar(1.32); const m = modell('riesenrad', { lack:'#ff4f8b', licht:'#ffe08a', schatten:false }); m.userData.teile.gondel?.removeFromParent(); rad.add(m); rad.userData.rad = m.userData.teile.rad;
    lichtrad = new THREE.Mesh(new THREE.RingGeometry(1.6,18.1,128,1), new THREE.ShaderMaterial({ ...add, side:THREE.DoubleSide, uniforms:{ t:{ value:0 } }, vertexShader:'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:`varying vec2 p; uniform float t; void main(){ float r=length(p), a=atan(p.y,p.x)/6.28318; vec3 re=.55+.55*cos(6.28318*(a*2.+vec3(0.,.33,.67))-t*1.1+r*.16);
        vec2 s=vec2((fract(a*16.)-.5)*6.28318*r/16.,(fract(r/.9)-.5)*.9); float lauf=.35+.65*smoothstep(.2,1.,sin(r*.55-t*3.)); float d1=smoothstep(.26,.06,length(s))*lauf;
        float d2=smoothstep(.34,.08,length(vec2((fract(a*96.)-.5)*6.28318*r/96.,r-17.9)))*(.4+.6*step(.5,fract(floor(a*96.)*.25-t*1.5))); float d3=smoothstep(.3,.08,length(vec2((fract(a*64.)-.5)*6.28318*r/64.,r-12.1)));
        gl_FragColor=vec4(re*(d1*2.+d2*3.+d3*1.8+.035),1.); }` })); lichtrad.position.z = 1.85; rad.userData.rad.add(lichtrad);
    for(let i=0;i<16;i++){ const k = modell('riesenrad', { lack:BUNT[i%6], licht:'#fff0c0', schatten:false }).userData.teile.gondel; rad.add(k); gondeln.push(k); }
    const mole = new THREE.Mesh(new THREE.CylinderGeometry(22,23,2.4,48), new THREE.MeshStandardMaterial({ color:'#343b66', roughness:.6 })); mole.position.set(-46,WASSER_Y+.4,-46); const rand = new THREE.Mesh(new THREE.TorusGeometry(22,.16,8,96), new THREE.MeshBasicMaterial({ color:farbe('#ffc23a',2) })); rand.rotation.x = Math.PI/2; rand.position.set(-46,WASSER_Y+1.6,-46); welt.add(rad,mole,rand);
    // Die Eule treibt neben der Strecke, von innen leicht beleuchtet
    const glanz = (c,e)=>new THREE.MeshPhysicalMaterial({ color:c, emissive:c, emissiveIntensity:e, roughness:.28, clearcoat:1, clearcoatRoughness:.15, vertexColors:true });
    eule = modell('eule', { licht:'#ffffff', schatten:false, materialien:{ Lack:glanz('#ff8a2b',.26), Weiss:glanz('#fff0dc',.24), Warn:glanz('#ff4f6b',.3) } }); eule.scale.setScalar(2.6); welt.add(eule);
  }).catch(e=>console.warn('Sniper Run: Kulisse ohne Modelle', e));
  const n = { group:welt, fest:.35, rakete:(x,y,z,c)=>F.userData.schuss(x,y,z,c||BUNT[(Math.random()*6)|0]),
    update(t, dt){
      H.material.uniforms.t.value = W.material.uniforms.t.value = t; B.userData.update(t); L.userData.update(t); F.userData.update(dt);
      if(rad){ const a = t*.10; rad.userData.rad.rotation.z = a; lichtrad.material.uniforms.t.value = t; gondeln.forEach((k,i)=>{ const w = a+i*Math.PI/8; k.position.set(Math.cos(w)*18,Math.sin(w)*18,0); k.rotation.z = Math.sin(t*.9+i)*.06; }); }
      if(eule){ eule.position.set(41+Math.sin(t*.2)*1.2, WASSER_Y+.3+Math.sin(t*.8)*.45, 12+Math.cos(t*.17)*1.5); eule.rotation.set(Math.sin(t*.7)*.035, -.72+Math.sin(t*.3)*.16, Math.sin(t*.9+1)*.05); }
      if((wart -= dt)<0){ wart = (ruhig() ? 4 : 1)*(.5+Math.random())*(n.fest>.8 ? .55 : 1/Math.max(.05,n.fest)); const vorn = Math.random()<.5; n.rakete((Math.random()-.5)*150, 48+Math.random()*30, vorn ? -95-Math.random()*50 : 165+Math.random()*40); }
    } };
  return n;
}

// ==================== Bausteine für die Strecke ====================
/** Bunte Lichterketten: liste [[von, nach, durchhang], …] */
export function lichterketten(liste, keep){
  const P = [], K = []; for(const [a,b,h] of liste){ const n = Math.max(6,Math.round(a.distanceTo(b)/1.05)); let v = null; for(let i=0;i<=n;i++){ const u = i/n, p = a.clone().lerp(b,u); p.y -= h*4*u*(1-u); if(v) K.push(v,p); v = p; if(i&&i<n) P.push(p); } }
  const g = new THREE.Group(), im = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(.125,12,9)), keep(new THREE.ShaderMaterial({ uniforms:{ t:{ value:0 } }, vertexShader:'varying vec3 c; uniform float t; void main(){ vec3 o=instanceMatrix[3].xyz; c=instanceColor*(1.35+.75*sin(t*2.6+o.x*1.1+o.z*.7)); gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader:'varying vec3 c; void main(){ gl_FragColor=vec4(c,1.); }' })), P.length), m = new THREE.Matrix4();
  P.forEach((p,i)=>{ im.setMatrixAt(i,m.makeTranslation(p.x,p.y-.14,p.z)); im.setColorAt(i,farbe(BUNT[i%6])); }); im.frustumCulled = false;
  g.add(im, new THREE.LineSegments(keep(new THREE.BufferGeometry().setFromPoints(K)), keep(new THREE.LineBasicMaterial({ color:'#1b2044' })))); g.userData = { update:t=>{ im.material.uniforms.t.value = t; }, weg:()=>im.dispose() }; return g;
}
/** Leuchtende Pfeile auf dem Boden, das Licht läuft zum Tor. orte: [[x,z], …] */
export function laufpfeile(orte, keep){
  const s = new THREE.Shape(); [[-1.05,-.45],[0,.45],[1.05,-.45],[1.05,-.02],[0,.88],[-1.05,-.02]].forEach(([x,y],i)=>i ? s.lineTo(x,y) : s.moveTo(x,y));
  const im = new THREE.InstancedMesh(keep(new THREE.ShapeGeometry(s).rotateX(-Math.PI/2)), keep(new THREE.ShaderMaterial({ ...add, uniforms:{ t:{ value:0 } }, vertexShader:'varying float a; uniform float t; void main(){ float z=instanceMatrix[3].z; a=.16+.95*pow(fract(z*.075+t*.55),5.); gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader:'varying float a; void main(){ gl_FragColor=vec4(vec3(.02,1.5,.42)*a,1.); }' })), orte.length), m = new THREE.Matrix4();
  orte.forEach(([x,z],i)=>im.setMatrixAt(i,m.makeTranslation(x,.025,z))); im.frustumCulled = false; im.userData = { update:t=>{ im.material.uniforms.t.value = t; }, weg:()=>im.dispose() }; return im;
}
/** Große Neon-Zielscheibe über dem Turm. zustand: 'scharf' rot, 'laden' grün (rennen!), 'leer' grau */
export function zielscheibe(keep){
  const F = { scharf:farbe('#ff2f45',1.5), laden:farbe('#35ff86',1.6), leer:farbe('#5a6699',.6) }, ist = F.scharf.clone(), g = new THREE.Group(), dunkel = keep(new THREE.MeshStandardMaterial({ color:'#1d2246', roughness:.5, metalness:.3 }));
  const rueck = new THREE.Mesh(keep(new THREE.CylinderGeometry(3.25,3.25,.3,64).rotateX(Math.PI/2)), dunkel); g.add(rueck); for(const s of [-1,1]){ const p = new THREE.Mesh(keep(new THREE.CylinderGeometry(.13,.13,3.4,10)), dunkel); p.position.set(s*1.3,-3.4,-.05); g.add(p); }
  const mat = keep(new THREE.ShaderMaterial({ uniforms:{ t:{ value:0 }, c:{ value:ist }, puls:{ value:0 } }, vertexShader:'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`varying vec2 p; uniform float t,puls; uniform vec3 c; void main(){ float r=length(p)/3.05, a=atan(p.y,p.x)/6.28318; float w=fwidth(r)*1.2; float ring=smoothstep(w,-w,abs(fract(r*2.5+.25)-.5)-.24); vec3 k=mix(vec3(.05,.055,.14),c*(.55+.45*sin(r*9.-t*4.)*.5+.25),ring*step(r,.93));
      k=mix(k,vec3(1.8,1.7,1.5),smoothstep(.15+w,.15-w,r)); k+=c*puls*.8*exp(-pow((r-fract(t*.9))*9.,2.)); float z=fract(a*28.)-.5; float d=length(vec2(z*6.28318*.965*3.05/28.,(r-.965)*3.05)); k+=vec3(1.7,1.25,.6)*smoothstep(.13,.05,d)*(.35+.9*step(.5,fract(floor(a*28.)*.5+floor(t*3.)*.5))); gl_FragColor=vec4(k,1.); }` }));
  const v = new THREE.Mesh(keep(new THREE.CircleGeometry(3.2,72)), mat); v.position.z = .16; g.add(v);
  g.userData.update = (t,dt,z)=>{ mat.uniforms.t.value = t; ist.lerp(F[z]||F.scharf, Math.min(1,dt*9)); mat.uniforms.puls.value += ((z==='laden' ? 1 : 0)-mat.uniforms.puls.value)*Math.min(1,dt*6); }; return g;
}
/** Hafenkran, der einen Container hoch über der Strecke hin und her fährt (nur Kulisse, hängt über der Sichtlinie des Schützen) */
export function kran(x, z, seite, lack, ladung, keep){
  const g = modell('kran', { lack, licht:'#bff4ff' }), T = g.userData.teile, last = new THREE.Group(), seil = new THREE.Group(), sm = keep(new THREE.MeshBasicMaterial({ color:'#10142e' })), sg = keep(new THREE.CylinderGeometry(.035,.035,1,5).translate(0,-.5,0));
  g.position.set(x,-.35,z); g.rotation.y = seite<0 ? 0 : Math.PI; T.greifer.removeFromParent(); for(const a of [-1.6,1.6]) for(const b of [-.7,.7]){ const s = new THREE.Mesh(sg,sm); s.position.set(a*.55,0,b); s.rotation.z = -a*.02; seil.add(s); }
  const c = modell('container', { lack:ladung, licht:'#aef0ff' }); c.position.y = -2.9; last.add(T.greifer, c); const haken = new THREE.Group(); haken.add(seil,last); g.add(haken); const ph = z*.37;
  return { group:g, update(t){ const u = Math.sin(t*.17+ph), x0 = 14.5+u*7.5, l = 3.1+1.1*Math.sin(t*.23+ph*2); T.katze.position.x = x0; haken.position.set(x0,19.1,0); haken.rotation.set(Math.sin(t*.83+ph)*.045,0,-Math.cos(t*.17+ph)*.05+Math.sin(t*1.05)*.035); seil.scale.y = l-.4; last.position.y = -l; last.rotation.y = Math.sin(t*.3+ph)*.22; } };
}
