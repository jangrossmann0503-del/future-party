// Die Würfel der vier Welten, nach Jans Vorlage „Würfelatelier“ (Wuerfel-3D.html): dunkler, polierter Körper, Metallrahmen,
// eingelegte Platten, leuchtende Augen und Edelsteine an den Ecken. Dazu je Welt ein eigenes Wappen auf der Eins und eine
// eigene Gravur. Der Turbo-Würfel (1–10) hat zehn Drachenflächen mit Zahlen. Alles wird im Code gebaut, ohne Modelldateien.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const L = (r,g,b)=>new THREE.Color().setRGB(r,g,b);      // Farbwerte aus der Vorlage (linear)
/** Reihenfolge wie AREAS in board.js */
export const WUERFEL = [
  { id:'sonnengold',  name:'Sonnengold',  farbe:'#ffc94a', koerper:L(.040,.012,.014), metall:L(1,.52,.10),   hell:L(1,.69,.09),   platte:L(.26,.055,.020), auge:L(1,.90,.60) },
  { id:'traumlicht',  name:'Traumlicht',  farbe:'#ff8fdc', koerper:L(.089,.020,.175), metall:L(1,.42,.69),   hell:L(1,.23,.74),   platte:L(.165,.047,.485), auge:L(1,.96,1) },
  { id:'geisterjade', name:'Geisterjade', farbe:'#3dffbe', koerper:L(.003,.027,.032), metall:L(.12,.81,.60), hell:L(.04,1,.52),   platte:L(.004,.090,.104), auge:L(.74,1,1) },
  { id:'lavakern',    name:'Lavakern',    farbe:'#ff5a2a', koerper:L(.018,.010,.018), metall:L(1,.15,.045),  hell:L(1,.13,.012),  platte:L(.085,.014,.022), auge:L(1,.80,.28) },
];

const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const M4 = ()=>new THREE.Matrix4();

// ---------- Formen ----------
function rundQuadrat(h, r, Art=THREE.Shape){
  const s = new Art(), k = h-r;
  s.moveTo(-k,-h); s.lineTo(k,-h); s.absarc(k,-k,r,-Math.PI/2,0); s.lineTo(h,k); s.absarc(k,k,r,0,Math.PI/2);
  s.lineTo(-k,h); s.absarc(-k,k,r,Math.PI/2,Math.PI); s.lineTo(-h,-k); s.absarc(-k,-k,r,Math.PI,Math.PI*1.5); return s;
}
const vieleck = (pkt, Art=THREE.Shape)=>{ const s = new Art(); pkt.forEach(([x,y],i)=>i ? s.lineTo(x,y) : s.moveTo(x,y)); s.closePath(); return s; };
const praege = (s, tiefe, fase, stufen=2, rund=10)=>new THREE.ExtrudeGeometry(s, { depth:tiefe, bevelEnabled:fase>0, bevelSize:fase, bevelThickness:fase, bevelSegments:stufen, curveSegments:rund });

/** Wappen je Welt, ungefähr im Kreis mit Radius 0,2 */
const WAPPEN = [
  ()=>{ const p = []; for(let i=0;i<10;i++){ const a = Math.PI/2+i*Math.PI/5, r = i%2 ? .085 : .195; p.push([Math.cos(a)*r, Math.sin(a)*r]); }      // Sheriffstern
    const kugeln = [0,1,2,3,4].map(i=>{ const a = Math.PI/2+i*Math.PI*.4, s = new THREE.Shape(); s.absarc(Math.cos(a)*.2,Math.sin(a)*.2,.03,0,Math.PI*2); return s; });
    return [vieleck(p), ...kugeln]; },
  ()=>{ const s = new THREE.Shape(); s.absarc(.0,0,.19,Math.PI*.28,Math.PI*1.72); s.absarc(.085,0,.142,Math.PI*1.62,Math.PI*.38,true); s.closePath();      // Mond mit Stern
    const p = []; for(let i=0;i<10;i++){ const a = Math.PI/2+i*Math.PI/5, r = i%2 ? .03 : .068; p.push([.105+Math.cos(a)*r, Math.sin(a)*r]); }
    return [s, vieleck(p)]; },
  ()=>{ const s = new THREE.Shape(); s.moveTo(-.14,-.18); s.lineTo(-.14,.05); s.absarc(0,.05,.14,Math.PI,0,true); s.lineTo(.14,-.18);      // Gespenst
    s.lineTo(.093,-.125); s.lineTo(.047,-.18); s.lineTo(0,-.125); s.lineTo(-.047,-.18); s.lineTo(-.093,-.125); s.closePath();
    [[-.05,.05,.03],[.05,.05,.03],[0,-.03,.022]].forEach(([x,y,r])=>{ const h = new THREE.Path(); h.absarc(x,y,r,0,Math.PI*2); s.holes.push(h); }); return [s]; },
  ()=>{ const s = new THREE.Shape(); s.moveTo(0,-.19); s.bezierCurveTo(.16,-.19,.19,-.03,.12,.07); s.bezierCurveTo(.10,.03,.08,.02,.06,.01); s.bezierCurveTo(.09,.10,.02,.17,-.02,.21);      // Flamme
    s.bezierCurveTo(-.01,.10,-.08,.07,-.12,-.0); s.bezierCurveTo(-.17,-.09,-.13,-.19,0,-.19);
    const h = new THREE.Path(); h.moveTo(0,-.15); h.bezierCurveTo(.06,-.15,.07,-.08,.03,-.03); h.bezierCurveTo(.0,-.05,-.02,-.05,-.02,-.02); h.bezierCurveTo(-.07,-.07,-.06,-.15,0,-.15); s.holes.push(h); return [s]; },
];

/** Gravur und Glanz der Platten: [Farbbild, Leuchtbild] */
const gravuren = [];
function gravur(art){
  if(gravuren[art]) return gravuren[art];
  const N = 512, W = WUERFEL[art], neu = ()=>{ const c = document.createElement('canvas'); c.width = c.height = N; return [c, c.getContext('2d')]; };
  const [c,g] = neu(), [e,l] = neu();
  let saat = 7+art*31; const z = ()=>{ saat = (saat*16807)%2147483647; return saat/2147483647; };
  const satt = W.platte.clone(), rand = satt.clone().multiplyScalar(.5), mitte = satt.clone().multiplyScalar(1.7);
  const v = g.createRadialGradient(N/2,N/2,20,N/2,N/2,N*.68); v.addColorStop(0,mitte.getStyle()); v.addColorStop(.55,satt.getStyle()); v.addColorStop(1,rand.getStyle());
  g.fillStyle = v; g.fillRect(0,0,N,N); l.fillStyle = '#000'; l.fillRect(0,0,N,N);
  const farbe = W.metall.getStyle(); g.strokeStyle = g.fillStyle = farbe; g.lineCap = 'round';
  const m = N/2;
  if(art===0){      // Sonnenstrahlen und Nieten
    g.globalAlpha = .17; for(let i=0;i<48;i++){ const a = i*Math.PI/24; g.lineWidth = i%2 ? 2 : 5; g.beginPath(); g.moveTo(m+Math.cos(a)*70,m+Math.sin(a)*70); g.lineTo(m+Math.cos(a)*(i%2?230:330),m+Math.sin(a)*(i%2?230:330)); g.stroke(); }
    g.globalAlpha = .5; for(let i=0;i<4;i++) for(let k=-6;k<=6;k++){ const p = [[k*34,-232],[k*34,232],[-232,k*34],[232,k*34]][i]; g.beginPath(); g.arc(m+p[0],m+p[1],3.6,0,7); g.fill(); }
  } else if(art===1){      // Sternenhimmel mit Wolkenbögen
    g.globalAlpha = .2; g.lineWidth = 4; for(let r=0;r<5;r++) for(let k=-1;k<5;k++){ const x = k*128+(r%2)*64, y = 512-r*52+30; for(const q of [64,46,28]){ g.beginPath(); g.arc(x,y,q,Math.PI,0); g.stroke(); } }
    for(let i=0;i<70;i++){ const x = z()*N, y = z()*N*.72, r = 1.2+z()*3.2; g.globalAlpha = .35+z()*.5; g.fillStyle = '#ffe3fb'; g.beginPath(); for(let k=0;k<8;k++){ const a = k*Math.PI/4, q = k%2 ? r*.6 : r*2.1; g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q); } g.fill(); }
  } else if(art===2){      // Spinnennetz und Nebelschwaden
    g.globalAlpha = .26; g.lineWidth = 2.4; for(let i=0;i<16;i++){ const a = i*Math.PI/8; g.beginPath(); g.moveTo(m,m); g.lineTo(m+Math.cos(a)*370,m+Math.sin(a)*370); g.stroke(); }
    for(let r=60;r<380;r+=42){ g.beginPath(); for(let i=0;i<=16;i++){ const a = i*Math.PI/8, b = a-Math.PI/16; if(i) g.quadraticCurveTo(m+Math.cos(b)*r*.86,m+Math.sin(b)*r*.86,m+Math.cos(a)*r,m+Math.sin(a)*r); else g.moveTo(m+r,m); } g.stroke(); }
  } else {      // Risse, in denen Lava glüht
    const riss = (x,y,a,n,w)=>{ const p = [[x,y]]; for(let i=0;i<n;i++){ a += (z()-.5)*1.3; x += Math.cos(a)*26; y += Math.sin(a)*26; p.push([x,y]); if(w>2.4 && z()<.32) riss(x,y,a+(z()<.5?-1:1)*(.7+z()*.5),Math.ceil(n*.5),w*.6); }
      for(const [k,st,br,al] of [[g,'#090305',w*2.6,.75],[l,'#7a1500',w*2.4,.6],[l,'#ff6a12',w*.9,1]]){ k.globalAlpha = al; k.strokeStyle = st; k.lineWidth = br; k.lineJoin = 'round'; k.beginPath(); p.forEach(([u,t],i)=>i ? k.lineTo(u,t) : k.moveTo(u,t)); k.stroke(); } };
    for(let i=0;i<9;i++){ const a = i*Math.PI*2/9+z()*.4; riss(m+Math.cos(a)*300,m+Math.sin(a)*300,a+Math.PI,7,3.6); }
  }
  g.globalAlpha = 1;
  const tex = k=>{ const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return gravuren[art] = [tex(c), tex(e)];
}

const stoffe = [];
function stoffeFuer(art){
  if(stoffe[art]) return stoffe[art];
  const W = WUERFEL[art], [bild,glut] = gravur(art);
  return stoffe[art] = {
    koerper:new THREE.MeshPhysicalMaterial({ color:W.koerper, roughness:.22, metalness:.35, clearcoat:1, clearcoatRoughness:.08 }),
    metall: new THREE.MeshStandardMaterial({ color:W.metall, roughness:.24, metalness:.82, emissive:W.metall, emissiveIntensity:.2 }),
    platte: new THREE.MeshPhysicalMaterial({ map:bild, emissive:'#ffffff', emissiveMap:glut, emissiveIntensity:art===3 ? 1.5 : 0, roughness:.42, metalness:.12, clearcoat:.4, clearcoatRoughness:.34, specularIntensity:.3 }),
    stein:  new THREE.MeshPhysicalMaterial({ color:W.hell, roughness:.06, metalness:.1, clearcoat:1, emissive:W.hell, emissiveIntensity:.55, flatShading:true }),
    auge:   new THREE.MeshStandardMaterial({ color:W.auge, emissive:W.auge, emissiveIntensity:.45, roughness:.25 }),
  };
}

// ---------- Sammler: Teile je Stoff zusammenfassen, damit ein Würfel nur wenige Zeichenaufrufe braucht ----------
function sammler(){
  const t = {};
  return {
    dazu(stoff, geo, m){ let g = geo.index ? geo.toNonIndexed() : geo.clone(); if(m) g.applyMatrix4(m); for(const n of Object.keys(g.attributes)) if(!['position','normal','uv'].includes(n)) g.deleteAttribute(n); (t[stoff] ||= []).push(g); },
    fertig(){ return Object.fromEntries(Object.entries(t).map(([k,l])=>[k, mergeGeometries(l)])); },
  };
}
function uvAusXY(g, h){ const p = g.attributes.position, u = g.attributes.uv; for(let i=0;i<p.count;i++) u.setXY(i, p.getX(i)/h/2+.5, p.getY(i)/h/2+.5); return g; }

/** Würfel mit gerundeten Kanten, halbe Kantenlänge 1 */
function rundWuerfel(r){
  const g = new THREE.BoxGeometry(2,2,2,14,14,14), p = g.attributes.position, n = g.attributes.normal, a = V(), b = V();
  const um = c=>{ const s = Math.sign(c), i = Math.round(Math.abs(c)*7); return i<=1 ? s*i*(1-r) : s*(1-r + r*Math.tan((i-1)/6*Math.PI/4)); };
  for(let i=0;i<p.count;i++){ a.set(um(p.getX(i)),um(p.getY(i)),um(p.getZ(i))); b.copy(a).clampScalar(-(1-r),1-r); a.sub(b).normalize(); n.setXYZ(i,a.x,a.y,a.z); a.multiplyScalar(r).add(b); p.setXYZ(i,a.x,a.y,a.z); }
  return g;
}

const AUGEN = { 2:[[-1,1],[1,-1]], 3:[[-1,1],[0,0],[1,-1]], 4:[[-1,-1],[1,1],[-1,1],[1,-1]], 5:[[-1,-1],[1,1],[-1,1],[1,-1],[0,0]], 6:[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]] };
// Lage der Zahlen wie in der Vorlage: gegenüberliegende Seiten ergeben sieben
const SEITEN = [[0,0,1],[1,0,0],[0,1,0],[0,-1,0],[-1,0,0],[0,0,-1]].map(([x,y,z])=>({ n:V(x,y,z), auf:Math.abs(y) ? V(0,0,-y) : V(0,1,0) }));
const lage = (n, auf, d)=>{ const x = V().crossVectors(auf,n); return M4().makeBasis(x,auf,n).setPosition(n.x*d,n.y*d,n.z*d); };

function baueSechser(art){
  const S = sammler();
  S.dazu('koerper', rundWuerfel(.2));
  // Rahmen: breiter Metallring mit Fase, darin schmaler zweiter Ring, dann die Platte
  const ring = (a,ra,i,ri,t,f)=>{ const s = rundQuadrat(a,ra); s.holes.push(rundQuadrat(i,ri,THREE.Path)); return praege(s,t,f,3,8); };
  const rahmen = ring(.80,.17,.765,.145,.02,.016), innen = ring(.665,.1,.655,.095,.004,.006);
  const platte = uvAusXY(new THREE.ShapeGeometry(rundQuadrat(.78,.15),10), .78);
  const fassung = new THREE.TorusGeometry(.158,.026,8,32), linse = new THREE.SphereGeometry(.15,28,6,0,Math.PI*2,0,Math.PI/2); linse.scale(1,.28,1); linse.rotateX(Math.PI/2);
  const mulde = new THREE.CircleGeometry(.2,36);
  const steg = praege(rundQuadrat(1,.35),.4,0); steg.scale(.085,.022,.04);
  SEITEN.forEach(({ n, auf },i)=>{
    const wert = i+1, m = lage(n,auf,1), an = (stoff,g,x=0,y=0,z=0,w=0)=>S.dazu(stoff, g, M4().multiplyMatrices(m, M4().makeRotationZ(w).setPosition(x,y,z)));
    an('metall', rahmen, 0,0,-.004); an('platte', platte, 0,0,.006); an('metall', innen, 0,0,.004);
    for(let k=0;k<4;k++){ const a = k*Math.PI/2; an('stein', steg, Math.sin(a)*.715,Math.cos(a)*.715,.004,-a); }
    if(wert>1){ for(const [x,y] of AUGEN[wert]){ an('koerper',mulde,x*.4,y*.4,.009); an('metall',fassung,x*.4,y*.4,.014); an('auge',linse,x*.4,y*.4,.010); } return; }
    // Die Eins: Medaillon mit Wappen und Strahlenkranz
    an('koerper',new THREE.CircleGeometry(.345,48),0,0,.009); an('metall',new THREE.TorusGeometry(.305,.03,10,48),0,0,.016);
    const schild = new THREE.SphereGeometry(.295,48,6,0,Math.PI*2,0,Math.PI/2); schild.scale(1,.1,1); schild.rotateX(Math.PI/2); an('auge',schild,0,0,.010);
    WAPPEN[art]().forEach(s=>an('metall',praege(s,.018,.007,2,16),0,0,.034));
    for(let k=0;k<8;k++){ const a = k*Math.PI/4, lang = k%2 ? .052 : .095, raute = new THREE.OctahedronGeometry(1); raute.scale(k%2?.036:.038,lang,.03); an('stein',raute,Math.sin(a)*(k%2?.47:.485),Math.cos(a)*(k%2?.47:.485),.012,-a); }
  });
  // Ecken: Metallkralle mit Edelstein
  for(const x of [-1,1]) for(const y of [-1,1]) for(const z of [-1,1]){
    const n = V(x,y,z).normalize(), t = V(0,0,z).addScaledVector(n,-n.z*z).normalize();
    const kappe = new THREE.CylinderGeometry(.105,.185,.07,3,1); kappe.rotateX(Math.PI/2); kappe.rotateZ(Math.PI/2);
    S.dazu('metall', kappe, lage(n,t,1.555));
    const stein = new THREE.OctahedronGeometry(.085); S.dazu('stein', stein, lage(n,t,1.60));
  }
  return S.fertig();
}

// ---------- Turbo-Würfel mit zehn Flächen ----------
const C36 = Math.cos(Math.PI/5), H10 = 1.42, h10 = H10*(1-C36)/(1+C36), R10 = 1.38;
const ringPunkt = i=>V(Math.cos(i*Math.PI/5)*R10, Math.sin(i*Math.PI/5)*R10, i%2 ? h10 : -h10);
const ZEHN = (()=>{ const l = [];
  for(let v=1;v<=10;v++){ const oben = v<=5, k = oben ? (v-1)*2 : ((10-v)*2+5)%10;      // Gegenseite ergibt elf
    const pol = V(0,0,oben?H10:-H10), a = ringPunkt(k-1), b = ringPunkt(k), c = ringPunkt(k+1);
    const n = V().crossVectors(a.clone().sub(pol), c.clone().sub(pol)).normalize(); if(n.dot(b)<0) n.negate();
    const auf = pol.clone().sub(b).normalize(), d = n.dot(b), mitte = pol.clone().add(a).add(b).add(c).multiplyScalar(.25);
    l.push({ n, auf, d, oben, winkel:k*Math.PI/5, ecken:[pol,a,b,c], mitte }); }
  return l; })();

function zahlBild(){      // alle Zahlen in einem Bild, als weiße Schrift
  const c = document.createElement('canvas'); c.width = 1280; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  for(let v=1;v<=10;v++){ const x = ((v-1)%5+.5)*256, y = v>5 ? 512 : 256; g.font = `900 ${v===10?138:176}px Unbounded, Rubik, sans-serif`; g.fillText(v, x, y-64, 236);
    if(v===6||v===9){ g.fillRect(x-46,y-44,92,15); } }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
let zahlen = null;

function baueZehner(){
  const S = sammler();
  const kern = []; ZEHN.forEach(({ n, ecken:[p,a,b,c] })=>{ const dreieck = (x,y,z)=>{ if(V().crossVectors(y.clone().sub(x),z.clone().sub(x)).dot(n)<0) [y,z] = [z,y]; for(const q of [x,y,z]) kern.push(q.x*.985,q.y*.985,q.z*.985); }; dreieck(p,a,b); dreieck(p,b,c); });
  const kg = new THREE.BufferGeometry(); kg.setAttribute('position', new THREE.Float32BufferAttribute(kern,3)); kg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(kern.length/3*2),2)); kg.computeVertexNormals(); S.dazu('koerper', kg);
  ZEHN.forEach(({ n, auf, d, ecken, mitte },i)=>{
    const x = V().crossVectors(auf,n), m = M4().makeBasis(x,auf,n).setPosition(mitte.x,mitte.y,mitte.z);
    const flach = ecken.map(e=>{ const q = e.clone().sub(mitte); return V(q.dot(x),q.dot(auf)); });
    // Kanten gleichmäßig nach innen rücken
    const innen = ab=>flach.map((q,k)=>{ const vor = flach[(k+3)%4], nach = flach[(k+1)%4], u = q.clone().sub(vor).normalize(), w = nach.clone().sub(q).normalize();
      const dreh = Math.sign(u.x*w.y-u.y*w.x), s = Math.abs(u.x*w.y-u.y*w.x); return [q.x+(w.x-u.x)*ab/s, q.y+(w.y-u.y)*ab/s, dreh]; });
    const rahmen = vieleck(innen(.085)); rahmen.holes.push(vieleck(innen(.135),THREE.Path));
    S.dazu('metall', praege(rahmen,.012,.014,2), m.clone().multiply(M4().makeTranslation(0,0,-.012)));
    S.dazu('platte', uvAusXY(new THREE.ShapeGeometry(vieleck(innen(.1))), 1.15), m.clone().multiply(M4().makeTranslation(0,0,-.002)));
    const z = new THREE.PlaneGeometry(.74,.74), u = z.attributes.uv; for(let k=0;k<4;k++) u.setXY(k, (i%5+u.getX(k))/5, (i<5?.5:0)+u.getY(k)/2);
    S.dazu('zahl', z, m.clone().multiply(M4().makeTranslation(0,-.16,.012)));
    const raute = new THREE.OctahedronGeometry(1); raute.scale(.045,.10,.03); S.dazu('stein', raute, m.clone().multiply(M4().makeTranslation(0,.52,.0)));
  });
  for(const z of [-1,1]){ const g = new THREE.OctahedronGeometry(.12); S.dazu('stein', g, M4().makeTranslation(0,0,z*(H10-.02))); }
  for(let i=0;i<10;i++){ const p = ringPunkt(i), g = new THREE.OctahedronGeometry(.075); S.dazu('stein', g, M4().makeTranslation(p.x*.985,p.y*.985,p.z*.985)); }
  return S.fertig();
}

// ---------- Nach außen ----------
const ecken6 = []; for(const x of [-1,1]) for(const y of [-1,1]) for(const z of [-1,1]) ecken6.push(V(x*.86,y*.86,z*.86));
const ecken10 = [V(0,0,H10),V(0,0,-H10),...Array.from({ length:10 },(_,i)=>ringPunkt(i))].map(p=>p.multiplyScalar(.97));
/** Angaben für die Physik und zum Ausrichten; flaechen[wert-1] = { n, auf } */
export const FORMEN = {
  6:  { seiten:6,  ecken:ecken6,  eckRadius:.17, hoehe:1.03, stoss:1.32, traegheit:.68, flaechen:SEITEN },
  10: { seiten:10, ecken:ecken10, eckRadius:.03, hoehe:ZEHN[0].d+.03, stoss:1.40, traegheit:.62, flaechen:ZEHN },
};

const formen = {};
/** Neuer Würfel als Gruppe. art = Nummer in WUERFEL, seiten = 6 oder 10 */
export function baueWuerfel(art, seiten=6){
  const geo = seiten===10 ? (formen.zehn ||= baueZehner()) : (formen[art] ||= baueSechser(art)), st = stoffeFuer(art), g = new THREE.Group();
  if(seiten===10 && !st.zahl){ zahlen ||= zahlBild(); st.zahl = new THREE.MeshBasicMaterial({ map:zahlen, alphaMap:zahlen, color:WUERFEL[art].auge.clone().multiplyScalar(1.25), transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2 }); }
  if(seiten===10 && !st.platte10){ st.platte10 = st.platte.clone(); st.platte10.clearcoat = .15; st.platte10.roughness = .62; }      // große ebene Flächen würden sonst den Himmel spiegeln und blass wirken
  for(const [k,x] of Object.entries(geo)){ const m = new THREE.Mesh(x, seiten===10 && k==='platte' ? st.platte10 : st[k]); m.castShadow = m.receiveShadow = k!=='zahl'; g.add(m); }
  g.userData.stoffe = st; return g;
}
