// Die zwei Läden auf dem Brett: Gemischtwarenladen im Goldgräber-Canyon und Hexenladen im Gruselwald, gebaut aus einfachen Formen.
// Was man dort kauft und was die Items können, steht in js/items.js, der Einkauf selbst in js/laeden.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCharacter } from '../characters.js';

/** feld: Nummer des Ladenfelds, ort: Mitte des Ladens [x, z] (freier, ebener Platz hinter der Figur), skin: Verkäufer. blick: von welcher Seite die Kamera beim Einkaufen schaut. frei: Umkreis, in dem Bewuchs wegfällt */
export const LAEDEN = [
  { id:'canyon', name:'Gemischtwarenladen', welt:0, feld:25,  ort:[20.86,26.14],  skin:'kaktus', blick:-.65, frei:3.1, farbe:'#ffb347' },
  { id:'hexe',   name:'Hexenladen',         welt:2, feld:104, ort:[-23.75,-38.3], skin:'geist',  blick:.25, frei:3.1, farbe:'#b46bff' },
];
export const ladenVon = feld=>LAEDEN.find(l=>l.feld===feld);

/** Bewuchs ohne die Pflanzen, die im Laden stehen würden. a: je fünf Zahlen (x, y, z, Drehung, Größe) */
export function raeume(a){
  const l = []; for(let i=0;i<a.length;i+=5) if(!LAEDEN.some(L=>Math.hypot(a[i]-L.ort[0],a[i+2]-L.ort[1])<L.frei)) l.push(a[i],a[i+1],a[i+2],a[i+3],a[i+4]);
  return l;
}

const PI = Math.PI, { sin, cos } = Math;
/** Sammelt Teile und macht daraus zwei Netze: matt und leuchtend */
class Bau {
  constructor(){ this.matt = []; this.hell = []; this.o = new THREE.Object3D(); this.zahl = 0; }
  /** g: Form, f: Farbe, [x,y,z] Ort, [a,b,c] Drehung, s: Größe (Zahl oder [x,y,z]) */
  setze(g, f, ort=[0,0,0], dreh=[0,0,0], s=1, hell=false){
    g = g.index ? g.toNonIndexed() : g.clone(); for(const n of Object.keys(g.attributes)) if(n!=='position' && n!=='normal') g.deleteAttribute(n);
    const o = this.o; o.position.set(...ort); o.rotation.set(...dreh); Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); o.updateMatrix(); g.applyMatrix4(o.matrix);
    const c = new THREE.Color(f), n = g.attributes.position.count, C = new Float32Array(n*3); if(!hell) c.offsetHSL(0,0,sin(++this.zahl*12.9)*.018);      // jedes Teil ein wenig anders
    for(let i=0;i<n;i++) c.toArray(C,i*3); g.setAttribute('color', new THREE.BufferAttribute(C,3)); (hell ? this.hell : this.matt).push(g); return this;
  }
  netze(){
    const g = new THREE.Group(), a = new THREE.Mesh(mergeGeometries(this.matt), new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.62, metalness:.04 }));
    a.castShadow = a.receiveShadow = true; g.add(a); if(this.hell.length) g.add(new THREE.Mesh(mergeGeometries(this.hell), new THREE.MeshBasicMaterial({ vertexColors:true }))); return g;
  }
}
/** Brett mit gebrochenen Kanten */
const brett = (b,h,t,r=.035)=>{ const s = new THREE.Shape(), x = b/2-r, y = h/2-r; s.moveTo(-x,-y).lineTo(x,-y).lineTo(x,y).lineTo(-x,y); const g = new THREE.ExtrudeGeometry(s,{ depth:Math.max(.001,t-2*r), bevelEnabled:true, bevelSize:r, bevelThickness:r, bevelSegments:2 }); g.translate(0,0,-(t-2*r)/2); return g; };
const rohr = (a,b,h,n=18)=>new THREE.CylinderGeometry(a,b,h,n);
const kugel = (r,n=20)=>new THREE.SphereGeometry(r,n,Math.ceil(n*.7));
const dreh = (p,n=40)=>new THREE.LatheGeometry(p.map(([x,y])=>new THREE.Vector2(x,y)),n);

/** Gestreifte Markise mit runden Zacken */
function markise(B, breit, farben, y, z, n=9){
  const w = breit/n, tief = 1.35, fall = .62;
  for(let i=0;i<n;i++){
    const x = (i-(n-1)/2)*w, P = [], I = [], S = 8;
    for(let j=0;j<=S;j++){ const k = j/S, h = y-fall*k-sin(k*PI)*.10, t = z+tief*k; for(const s of [-1,1]) P.push(x+s*w/2,h,t); }
    for(let j=0;j<S;j++){ const a = j*2; I.push(a,a+2,a+1, a+1,a+2,a+3, a,a+1,a+2, a+1,a+3,a+2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setIndex(I);
    const flach = g.toNonIndexed(); flach.computeVertexNormals(); B.setze(flach, farben[i%2]);
    const s = new THREE.Shape(); s.moveTo(-w/2,.03).lineTo(-w/2,-.14).absarc(0,-.14,w/2,PI,2*PI,false).lineTo(w/2,.03);
    B.setze(new THREE.ExtrudeGeometry(s,{ depth:.04, bevelEnabled:false, curveSegments:12 }), farben[i%2], [x,y-fall,z+tief-.02]);
  }
}
/** Schild mit Schrift, eigenes Netz wegen der Textur */
function schild(b, h, male){
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024*h/b); male(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(b,h), new THREE.MeshStandardMaterial({ map:t, roughness:.6, emissive:'#fff', emissiveMap:t, emissiveIntensity:.22 }));
}
const schrift = (x, text, px, X, Y, f, rand, breit)=>{ x.font = `900 ${px}px Unbounded, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = rand[1]; x.strokeStyle = rand[0]; x.strokeText(text,X,Y,breit); x.fillStyle = f; x.fillText(text,X,Y,breit); };

/** Würfel mit Augen */
function wuerfel(B, ort, s, dy, f='#fff6df', auge='#1b1f45'){
  B.setze(brett(1,1,1,.12), f, ort, [0,dy,0], s); const o = new THREE.Object3D(); o.position.set(...ort); o.rotation.y = dy; o.scale.setScalar(s); o.updateMatrix(); const v = new THREE.Vector3();
  const p = (x,y,z,r)=>{ v.set(x,y,z).applyMatrix4(o.matrix); B.setze(rohr(.11,.11,.03,14), auge, v.toArray(), r, s); };
  for(const [a,b] of [[-.25,-.25],[.25,.25],[0,0]]) p(a,b,.51,[PI/2,0,-dy]); for(const [a,b] of [[-.25,-.25],[.25,.25],[-.25,.25],[.25,-.25]]) p(a,.51,b,[0,0,0]);
}
const FLASCHE = [[.001,0],[.14,.01],[.17,.08],[.17,.2],[.11,.31],[.05,.36],[.05,.46],[.07,.47],[.07,.5],[.001,.5]];

function canyon(){
  const B = new Bau(), H = ['#a8683a','#94582e','#b87644','#8a4f28'];
  // Boden, Rückwand, Pfosten
  for(let i=0;i<8;i++) B.setze(brett(.54,.16,3), H[i%4], [(i-3.5)*.55,.2,0]);
  B.setze(brett(4.3,1,2.8), '#6e3d1e', [0,-.38,0]);
  for(let i=0;i<8;i++) B.setze(brett(.5,2.6+(i%3)*.05,.1), H[(i*3+1)%4], [(i-3.5)*.51,1.55,-1.2]);
  for(const x of [-1.95,1.95]){ for(const [z,h] of [[1.1,2.5],[-1.12,3]]){ B.setze(rohr(.09,.11,h,14), '#7a4524', [x,.25+h/2,z]); B.setze(rohr(.13,.13,.1,14), '#5d3218', [x,.33,z]); } B.setze(brett(.12,.12,2.3), '#7a4524', [x,2.72,0]); }
  // Regale mit Vorräten
  for(const y of [1.35,2.0]){ B.setze(brett(3.5,.08,.42), '#6e3d1e', [0,y,-.95]); }
  const dosen = ['#d8402c','#2f8fd0','#f0b429','#3fa35a','#e8dcc0']; for(let i=0;i<13;i++){ const x = -1.55+i*.26, y = i%2 ? 1.39 : 2.04; if(i%4===3) B.setze(dreh(FLASCHE,18), ['#7fd0a0','#d98a3a'][i%2], [x,y,-.95],[0,0,0],.72); else { B.setze(rohr(.1,.1,.26,18), dosen[i%5], [x,y+.13,-.95]); B.setze(rohr(.104,.104,.09,18), '#fff3d6', [x,y+.13,-.95]); } }
  // Theke
  for(let i=0;i<7;i++) B.setze(brett(.49,.86,.12), H[(i+1)%4], [(i-3)*.5,.72,1.18]);
  B.setze(brett(3.75,.12,.72), '#c98a50', [0,1.2,1.05]); B.setze(brett(3.5,.09,.05), '#5d3218', [0,.42,1.26]); B.setze(brett(3.5,.09,.05), '#5d3218', [0,1.0,1.26]);
  // Auf der Theke: Würfel, Stiefel, Lasso, Rakete
  wuerfel(B,[-1.45,1.49,1.08],.42,.5,'#ffd23f'); wuerfel(B,[-1.0,1.4,1.2],.26,-.3);
  for(const [x,d] of [[.72,.25],[1.0,-.05]]){ const c = cos(d), s = sin(d); B.setze(rohr(.1,.09,.34,16), '#d8402c', [x,1.5,1.05]); B.setze(rohr(.115,.115,.07,16), '#ffd98a', [x,1.66,1.05]); B.setze(kugel(.1,16), '#d8402c', [x+s*.09,1.33,1.05+c*.09], [0,d,0], [1,.75,1.6]); B.setze(brett(.17,.04,.34,.015), '#4a2a18', [x+s*.07,1.28,1.05+c*.07],[0,d,0]); }
  for(let i=0;i<4;i++) B.setze(new THREE.TorusGeometry(.2-.012*i,.032,8,28), '#e2b469', [1.52,1.3+i*.05,1.05], [PI/2,0,i]);
  { const g = raketenbau(new Bau()).netze(); g.children.forEach((m,i)=>{ m.geometry.computeBoundingBox(); (i ? B.hell : B.matt).push(m.geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(-.36,1.52,1.02),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,.4,-.12)),new THREE.Vector3(.42,.42,.42)))); }); }
  // Markise und Giebelbrett
  markise(B, 4.2, ['#e0452f','#fff1d2'], 2.95, .55);
  { const s = new THREE.Shape(); s.moveTo(-2.1,0).lineTo(-2.1,.95).lineTo(-1.6,.95).lineTo(-1.6,1.25).lineTo(-.95,1.25).absarc(0,1.25,.95,PI,0,true).lineTo(1.6,1.25).lineTo(1.6,.95).lineTo(2.1,.95).lineTo(2.1,0);
    const g = tiefe=>{ const x = new THREE.ExtrudeGeometry(s,{ depth:tiefe, bevelEnabled:true, bevelSize:.05, bevelThickness:.04, bevelSegments:2, curveSegments:28 }); return x; };
    B.setze(g(.12), '#7a4524', [0,2.85,.36],[0,0,0],[1.04,1.05,1]); B.setze(g(.1), '#c07c45', [0,2.9,.44],[0,0,0],[.96,.95,1]); }
  for(const x of [-1.85,1.85]) B.setze(kugel(.1,14), '#ffc531', [x,3.98,.5]);
  // Laternen
  for(const x of [-1.7,1.7]){ B.setze(rohr(.012,.012,.3,6), '#2c2f45', [x,2.45,1.5]); B.setze(rohr(.05,.15,.1,14), '#2c2f45', [x,2.27,1.5]); B.setze(rohr(.13,.13,.05,14), '#2c2f45', [x,1.96,1.5]); B.setze(rohr(.1,.1,.26,14), '#ffcf70', [x,2.1,1.5],[0,0,0],1,true); }
  // Davor: Fass, Dynamitkiste, Wagenrad, Säcke
  { const f = dreh([[.001,0],[.3,0],[.37,.25],[.39,.45],[.37,.65],[.3,.9],[.27,.9],[.27,.84],[.001,.84]],28); B.setze(f,'#a05f30',[-2.35,-.02,1.35]); for(const y of [.18,.7]) B.setze(new THREE.TorusGeometry(.365,.028,8,32),'#3b3f58',[-2.35,y,1.35],[PI/2,0,0]); for(let i=0;i<7;i++) B.setze(kugel(.12,14), i%3 ? '#e0402c' : '#8fc93a', [-2.35+cos(i*2.4)*.15,.9+(i===6 ? .1 : 0),1.35+sin(i*2.4)*.15]); }
  { B.setze(brett(.8,.5,.6), '#b87644', [2.4,.25,1.3],[0,-.3,0]); for(let i=0;i<6;i++){ const x = 2.22+(i%3)*.18, z = 1.2+Math.floor(i/3)*.2; B.setze(rohr(.075,.075,.5,14), '#e0301c', [x,.55,z]); B.setze(rohr(.078,.078,.06,14), '#ffe9a0', [x,.62,z]); B.setze(rohr(.012,.012,.14,6), '#3b2a1c', [x,.86,z],[.2,0,.3]); } }
  { const m = [2.22,.72,-.2], r = [0,PI/2-.12,0]; B.setze(new THREE.TorusGeometry(.66,.07,10,40), '#7a4524', m, r); for(let i=0;i<4;i++) B.setze(brett(.07,1.28,.07,.015), '#94582e', m, [0,PI/2-.12,i*PI/4]); B.setze(rohr(.14,.14,.2,16), '#5d3218', m, [0,-.12,PI/2]); }
  for(const [x,z,s] of [[-2.3,.45,1],[-2.45,-.2,.85]]){ B.setze(kugel(.36,20), '#d9bd8a', [x,.26*s,z],[0,0,0],[s,s*.95,s*.9]); B.setze(rohr(.13,.07,.16,14), '#c9a870', [x,.64*s,z]); }
  const g = B.netze(), t = schild(2.9,.82,(x,b,h)=>{ schrift(x,'SHOP',215,b/2,h*.54,'#fff3cf',['#5a2408',40]); }); t.position.set(0,3.42,.62); g.add(t);
  const u = schild(1.5,.5,(x,b,h)=>{ schrift(x,'★',300,b/2,h*.5,'#ffc531',['#5a2408',34]); }); u.position.set(0,4.18,.62); g.add(u);
  t.material.transparent = u.material.transparent = true; t.material.depthWrite = u.material.depthWrite = false; return g;
}

function hexe(){
  const B = new Bau(), H = ['#5b3f78','#4c3468','#6a4a8a','#443060'];
  for(let i=0;i<8;i++) B.setze(brett(.54,.16,3), H[i%4], [(i-3.5)*.55,.2,0],[0,sin(i*5)*.02,0]);
  B.setze(brett(4.3,1.1,2.8), '#34264c', [0,-.43,0]);
  for(let i=0;i<8;i++) B.setze(brett(.5,2.4+(i%3)*.1,.1), H[(i*3+1)%4], [(i-3.5)*.51,1.45,-1.15],[0,0,sin(i*3)*.03]);
  // krumme Pfosten
  for(const [x,z] of [[-1.9,1.05],[1.9,1.05],[-1.9,-1.1],[1.9,-1.1]]){ const k = new THREE.CatmullRomCurve3([[x,.2,z],[x*1.05,1.0,z*1.02],[x*.95,1.8,z*.97],[x*1.02,2.85,z*.9]].map(p=>new THREE.Vector3(...p))); B.setze(new THREE.TubeGeometry(k,18,.105,10), '#3a2a44'); for(const y of [.95,1.7]) B.setze(kugel(.14,12), '#3a2a44', k.getPoint(y/2.9).toArray()); }
  // Dach: ein riesiger Hexenhut mit Knick
  { const n = 64, krempe = [[1.3,.34],[1.75,.2],[2.25,.05],[2.62,.12],[2.72,.2],[2.64,.17],[2.25,0],[1.7,.1],[1.3,.2]]; const g = dreh(krempe,n), p = g.attributes.position; for(let i=0;i<p.count;i++){ const x = p.getX(i), z = p.getZ(i), w = Math.atan2(z,x), r = Math.hypot(x,z); p.setY(i,p.getY(i)+sin(w*3+.6)*.09*(r-1.2)); p.setZ(i,z*.80); } g.computeVertexNormals(); B.setze(g,'#6a35b8',[0,2.75,.05]);
    const mitte = new THREE.CatmullRomCurve3([[0,2.8,0],[.05,3.5,0],[.22,4.15,0],[.72,4.62,.05],[1.28,4.42,.12]].map(q=>new THREE.Vector3(...q))), R = [1.5,1.02,.62,.32,.05], S = 40, V = 36, P = [], I = [];
    const rad = k=>{ const a = k*4, i = Math.min(3,Math.floor(a)), f = a-i; return R[i]+(R[i+1]-R[i])*f+(k>.12 && k<.9 ? sin(k*38)*.035 : 0); };
    for(let i=0;i<=S;i++){ const k = i/S, m = mitte.getPoint(k), t = mitte.getTangent(k), w = Math.atan2(t.x,t.y), r = rad(k); for(let j=0;j<=V;j++){ const a = j/V*2*PI, x = cos(a)*r, z = sin(a)*r*(1-.16*(1-k)); P.push(m.x+x*cos(w), m.y-x*sin(w), m.z+z); } }
    for(let i=0;i<S;i++) for(let j=0;j<V;j++){ const a = i*(V+1)+j, b = a+V+1; I.push(a,b,a+1, a+1,b,b+1); }
    const h = new THREE.BufferGeometry(); h.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); h.setIndex(I); h.computeVertexNormals(); B.setze(h,'#7a42cc');
    B.setze(kugel(.15,18), '#ffd23f', [1.32,4.38,.12],[0,0,0],1,true);
    B.setze(dreh([[1.5,0],[1.53,.02],[1.40,.36],[1.36,.36]],n), '#ff9a2a', [.01,2.98,0],[0,0,0],[1,1,.85]); }
  // Regal mit Tränken
  const T = ['#5dff9a','#ff6ad5','#58c8ff','#ffd23f','#b47bff']; for(const y of [1.3,1.95]) B.setze(brett(3.4,.08,.42), '#34264c', [0,y,-.92]);
  for(let i=0;i<12;i++){ const y = i%2 ? 1.34 : 1.99, x = -1.5+i*.27, s = .7+(i%3)*.12; B.setze(dreh(FLASCHE.slice(0,5).concat([[.001,.31]]),18), T[i%5], [x,y,-.9],[0,0,0],s,true); B.setze(rohr(.052,.06,.18,12), '#cfe6ff', [x,y+.38*s,-.9],[0,0,0],s); B.setze(rohr(.055,.045,.09,10), '#8a5a34', [x,y+.52*s,-.9],[0,0,0],s); }
  // Theke mit Tuch
  B.setze(brett(3.6,.86,.62), '#4c3468', [0,.72,1.0]); B.setze(brett(3.8,.12,.78), '#7a5a9c', [0,1.2,1.0]);
  for(let i=0;i<9;i++){ const s = new THREE.Shape(); s.moveTo(-.2,0).lineTo(.2,0).lineTo(0,-.42); B.setze(new THREE.ExtrudeGeometry(s,{ depth:.03, bevelEnabled:false }), i%2 ? '#ff9a2a' : '#8d4fe0', [(i-4)*.4,1.15,1.38]); }
  // Auf der Theke: Würfel, Kugel mit Schild, Frosch, Handschuh
  wuerfel(B,[-1.4,1.47,1.05],.4,.45,'#ffd23f');
  B.setze(rohr(.2,.26,.12,24), '#ffb325', [-.55,1.32,1.05]); B.setze(kugel(.27,28), '#59d6ff', [-.55,1.6,1.05],[0,0,0],1,true);
  { const x = .5, y = 1.26, z = 1.08, f = '#5fc93f'; B.setze(kugel(.24,22), f, [x,y+.17,z],[0,0,0],[1.15,.8,1]); for(const s of [-1,1]){ B.setze(kugel(.09,16), f, [x+s*.13,y+.36,z+.08]); B.setze(kugel(.062,14), '#fff', [x+s*.13,y+.38,z+.13]); B.setze(kugel(.034,10), '#14162e', [x+s*.13,y+.385,z+.18]); B.setze(kugel(.11,14), '#4bb030', [x+s*.24,y+.07,z+.03],[0,0,0],[1,.7,1.3]); } B.setze(new THREE.TorusGeometry(.12,.014,6,18,PI), '#2c6e1c', [x,y+.2,z+.225],[0,0,PI]); }
  for(let i=0;i<3;i++){ const x = 1.2+i*.24, h = .2+(i*7%3)*.09; B.setze(rohr(.06,.07,h,14), '#fff1d8', [x,1.26+h/2,1.0+i%2*.12]); B.setze(kugel(.045,12), '#ffb84a', [x,1.33+h,1.0+i%2*.12],[0,0,0],[1,1.8,1],true); }
  // Davor: Kessel, Kürbisse, Besen
  { const k = dreh([[.05,.14],[.38,.17],[.6,.4],[.64,.68],[.52,.94],[.5,1.0],[.6,1.05],[.6,1.1],[.46,1.09],[.45,.9]],36); B.setze(k,'#2b2f52',[-2.5,-.05,1.1]); B.setze(new THREE.CircleGeometry(.47,30), '#74ff6a', [-2.5,.96,1.1],[-PI/2,0,0],1,true); for(let i=0;i<5;i++) B.setze(kugel(.06+i%3*.035,14), '#a8ff8a', [-2.5+cos(i*2.4)*.26,.99,1.1+sin(i*2.4)*.26],[0,0,0],1,true); }
  for(const [x,z,s,ge] of [[2.45,1.3,1,1],[2.75,.7,.68,0],[2.3,.65,.5,0]]){ for(let i=0;i<8;i++){ const a = i*PI/4; B.setze(kugel(.3,16), i%2 ? '#ff8a1f' : '#f2760f', [x+cos(a)*.17*s,.3*s,z+sin(a)*.17*s],[0,0,0],[s*.8,s,s*.8]); } B.setze(rohr(.03,.06,.2,8), '#4f7a2c', [x,.66*s,z],[0,0,.25],s);
    if(ge){ const y = .36; for(const q of [-1,1]) B.setze(new THREE.ConeGeometry(.085,.14,3), '#ffe25a', [x+q*.15,y+.06,z+.42],[.1,0,0],[1,1,.35],true); B.setze(brett(.3,.07,.05,.02), '#ffe25a', [x,y-.14,z+.425],[.1,0,0],1,true); } }
  { B.setze(rohr(.035,.035,2.1,10), '#8a5a34', [2.12,1.2,-.1],[.1,0,-.14]); B.setze(new THREE.ConeGeometry(.24,.62,16), '#d9a441', [1.98,.36,-.2],[.1,0,-.14]); B.setze(rohr(.1,.12,.09,14), '#7a42cc', [2.02,.66,-.17],[.1,0,-.14]); }
  // Lampen mit grünem Licht
  for(const x of [-1.75,1.75]){ B.setze(rohr(.012,.012,.35,6), '#1d2340', [x,2.5,1.5]); B.setze(new THREE.ConeGeometry(.17,.16,14), '#1d2340', [x,2.32,1.5]); B.setze(kugel(.14,18), '#8dffb0', [x,2.14,1.5],[0,0,0],1,true); }
  // Schild unter der Krempe
  B.setze(brett(2.5,.74,.1,.04), '#34264c', [0,2.5,1.62],[0,0,.025]); for(const x of [-.95,.95]) B.setze(rohr(.018,.018,.4,6), '#1d2340', [x,2.95,1.6]);
  const g = B.netze(), t = schild(2.36,.64,(x,b,h)=>{ x.fillStyle = '#4a2a80'; x.fillRect(0,0,b,h); x.strokeStyle = '#ff9a2a'; x.lineWidth = 16; x.strokeRect(14,14,b-28,h-28); schrift(x,'SHOP',185,b/2,h*.54,'#c8ff9a',['#1c0d38',34]); }); t.position.set(0,2.5,1.68); t.rotation.z = .025; g.add(t); return g;
}

/** Spielzeugrakete, Spitze oben, rund 1,7 hoch */
function raketenbau(B){
  B.setze(dreh([[.001,-.55],[.2,-.55],[.27,-.3],[.3,0],[.27,.32],[.2,.55]],28), '#f4f6ff'); B.setze(dreh([[.2,.55],[.12,.8],[.001,.98]],28), '#e8344a'); B.setze(new THREE.TorusGeometry(.275,.03,10,32), '#e8344a', [0,-.28,0],[PI/2,0,0]);
  B.setze(rohr(.14,.14,.06,22), '#ffc531', [0,.18,.27],[PI/2,0,0]); B.setze(rohr(.1,.1,.08,20), '#4fd8ff', [0,.18,.275],[PI/2,0,0],1,true);
  for(let i=0;i<3;i++){ const a = i*PI*2/3+PI/6, s = new THREE.Shape(); s.moveTo(0,.32).lineTo(.34,-.12).lineTo(.34,-.36).lineTo(0,-.16); B.setze(new THREE.ExtrudeGeometry(s,{ depth:.05, bevelEnabled:true, bevelSize:.015, bevelThickness:.015, bevelSegments:1 }), '#3b7fe0', [cos(a)*.2,-.34,sin(a)*.2],[0,-a,0]); }
  B.setze(rohr(.15,.2,.12,20), '#3b3f58', [0,-.6,0]); return B;
}
export function rakete(){ return raketenbau(new Bau()).netze(); }

/** Baut beide Läden. boden(x,z): Geländehöhe. Ergebnis: gruppe (unbeweglich), belebe() stellt die Verkäufer hinein, update(t,dt) */
export function baueLaeden(spaces, boden){
  const gruppe = new THREE.Group(), leute = [];
  const l = LAEDEN.map(L=>{
    const f = spaces[L.feld], g = L.id==='hexe' ? hexe() : canyon(), [x,z] = L.ort; let y = 0; for(let i=0;i<12;i++) y = Math.max(y, boden(x+cos(i)*1.5, z+sin(i)*1.5));
    const yaw = Math.atan2(f.pos.x-x, f.pos.z-z); g.position.set(x,y-.06,z); g.rotation.y = yaw; g.updateMatrixWorld(true); gruppe.add(g); return { ...L, obj:g, yaw, mitte:new THREE.Vector3(x,y,z), wirt:null };
  });
  return { gruppe, laeden:l,
    belebe(szene){ l.forEach(L=>{ const c = L.wirt = createCharacter(L.farbe); c.root.position.set(0,.5,.25).applyMatrix4(L.obj.matrixWorld); c.root.rotation.y = L.yaw; c.setSkin(L.skin); c.show(); szene.add(c.root); leute.push(c); }); },
    update(t,dt){ leute.forEach(c=>c.update(t,dt)); } };
}
