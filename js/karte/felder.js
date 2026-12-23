// Die Spielfelder: welche Arten es gibt, welches Feld welche Art hat und wie sie aussehen (Emaille-Platte mit Zeichnung aus feldbilder.js).
// Was auf den Feldern passiert, steht in js/ereignisse.js.
import * as THREE from 'three';
import { feldSvg, BILDER } from './feldbilder.js';
import { BLICK } from './blick.js';
import { gefaelle } from './mass.js';
import { uhr } from './stoffe.js';

/** Alle Feldarten in der Reihenfolge der Legende. sparks: so viele bekommt oder verliert man. form: Umriss. gruppe: Überschrift in der Legende */
export const FELDER = {
  plus:      { name:'Plusfeld',        color:'#2f9bf2', sparks:3,  gruppe:'Überall', text:'Du bekommst 3 Sparks.' },
  minus:     { name:'Minusfeld',       color:'#f0304a', sparks:-3, gruppe:'Überall', form:'sechs', text:'Du verlierst 3 Sparks.' },
  spiel:     { name:'Minispiel',       color:'#8a4df0', gruppe:'Überall', gross:1, text:'Alle spielen ein zufälliges Minispiel.' },
  bonus:     { name:'Bonus-Minispiel', color:'#ffb31a', gruppe:'Überall', form:'zacken', gross:1, text:'Ein Minispiel mit doppelter Belohnung.' },
  welt:      { name:'Weltprüfung',     color:'#ff7a3d', gruppe:'Überall', form:'zacken', gross:1, text:'Ein Minispiel, das zu dieser Welt passt.' },
  boost:     { name:'Schubfeld',       color:'#19b8a8', gruppe:'Überall', text:'Du läufst 4 Felder weiter.' },
  wuerfel:   { name:'Nochmal würfeln', color:'#2f86ee', gruppe:'Überall', gross:1, text:'Du darfst gleich noch einmal würfeln.' },
  tausch:    { name:'Platztausch',     color:'#e2459a', gruppe:'Überall', gross:1, text:'Du tauschst den Platz mit einem Mitspieler.' },
  wunsch:    { name:'Sternschnuppe',   color:'#4b58e8', gruppe:'Überall', form:'zacken', gross:1, text:'Du hast einen Wunsch frei.' },
  portal:    { name:'Portal',          color:'#8a3ff0', gruppe:'Überall', gross:1, text:'Es bringt dich in eine andere Welt.' },
  taxi:      { name:'Flugtaxi',        color:'#3b8fe6', gruppe:'Überall', form:'zacken', gross:1, text:'Es fliegt dich zu einer Haltestelle deiner Wahl.' },
  laden:     { name:'Shop',            color:'#ff9f1c', gruppe:'Überall', form:'zacken', gross:1, text:'Hier kaufst du Items, auch beim Vorbeilaufen.' },
  weiche:    { name:'Weggabelung',     color:'#c49a5e', gruppe:'Überall', gross:1, text:'Hier kannst du dich ausruhen. Es passiert nichts.' },
  lok:       { name:'Dampflok',        color:'#d8501f', gruppe:'Goldgräber-Canyon', form:'zacken', gross:1, text:'Die Lok nimmt dich mit auf die andere Seite.' },
  mine:      { name:'Goldmine',        color:'#a8662c', gruppe:'Goldgräber-Canyon', form:'zacken', gross:1, text:'5 Sekunden lang Gold hacken!' },
  ballon:    { name:'Heißluftballon',  color:'#ff5fa2', gruppe:'Lullaby Valley', form:'zacken', gross:1, text:'Du steigst ein und suchst dir den Landeplatz aus.' },
  regenbogen:{ name:'Regenbogenrutsche', color:'#5aa0ff', gruppe:'Lullaby Valley', form:'zacken', gross:1, text:'Du rutschst 7 Felder weiter.' },
  geist:     { name:'Geisterdieb',     color:'#4fcf9c', gruppe:'Gruselwald', form:'zacken', gross:1, text:'Ein Geist klaut für dich 4 Sparks.' },
  kessel:    { name:'Hexenkessel',     color:'#7a3fd0', gruppe:'Gruselwald', form:'zacken', gross:1, text:'Du trinkst einen Trank. Was wohl drin ist?' },
  drache:    { name:'Drachenritt',     color:'#d8301c', gruppe:'Feuerberg', form:'zacken', gross:1, text:'Der Drache trägt dich 8 Felder weiter.' },
  vulkan:    { name:'Vulkanausbruch',  color:'#7a2a3c', gruppe:'Feuerberg', form:'zacken', gross:1, text:'Glühende Brocken machen Felder zu Lava.' },
  lava:      { name:'Lavafeld',        color:'#ff5a14', sparks:-4, gruppe:'Feuerberg', text:'Autsch! Du verlierst 4 Sparks.' },
};

/** Art je Feldnummer, zehn pro Zeile (Zeile 1: Feld 0 bis 9). Startplätze, Weggabelungen und der Kompass gehören zur Karte und bleiben stehen. */
export const VERTEILUNG = `
  kompass weiche weiche start weiche wuerfel spiel weiche minus wunsch
  mine spiel plus boost bonus plus minus plus lok plus
  mine spiel tausch plus minus laden plus spiel minus plus
  plus plus lok portal boost minus welt weiche weiche start
  weiche plus plus weiche boost plus plus spiel regenbogen minus
  spiel tausch ballon wuerfel welt plus plus regenbogen plus minus
  minus spiel plus minus boost plus wunsch ballon bonus minus
  plus portal plus spiel plus weiche weiche start weiche spiel
  kessel weiche wuerfel welt plus minus tausch boost minus plus
  geist bonus kessel minus boost boost minus spiel plus wunsch
  spiel plus geist spiel laden portal plus spiel plus weiche
  weiche start weiche wunsch drache weiche plus plus vulkan spiel
  boost plus minus plus tausch welt drache minus plus plus
  spiel boost plus spiel boost minus plus vulkan bonus wuerfel
  portal minus spiel plus spiel taxi spiel boost spiel taxi
  spiel plus plus taxi spiel minus spiel taxi spiel boost
`.trim().split(/\s+/);

/** Im letzten Teil des Spiels (js/runden.js) zählen Plus- und Minusfelder doppelt */
let doppelt = false;
export const stelleDoppelt = an=>{ doppelt = !!an; };
const zaehltDoppelt = art=>doppelt && (art==='plus' || art==='minus');
/** So viele Sparks bringt oder kostet ein Feld dieser Art gerade */
export const sparksVon = art=>(FELDER[art]?.sparks ?? 0)*(zaehltDoppelt(art) ? 2 : 1);
export const textVon = art=>zaehltDoppelt(art) ? FELDER[art].text.replace('3','6') : FELDER[art].text;
/** Name der Zeichnung: Weltprüfung und Shop sehen je nach Welt anders aus, Plus und Minus im letzten Teil auch */
export const bildVon = f=>f.type==='welt' ? 'welt'+Math.max(0,f.area) : f.type==='laden' && f.area===2 ? 'laden2' : zaehltDoppelt(f.type) ? f.type+'6' : f.type;

const GROSS = 1.76, KLEIN = 1.52, SPALTEN = 6;
const KACHELN = Object.keys(BILDER).filter(a=>a!=='start' && a!=='kompass'), ZEILEN = Math.ceil(KACHELN.length/SPALTEN);

/** Alle Zeichnungen auf ein großes Bild malen, dazu die Höhen (Motiv steht leicht hervor) */
async function atlas(px=512){
  const male = async (teil, p, weich)=>{ const c = document.createElement('canvas'); c.width = SPALTEN*p; c.height = ZEILEN*p; const g = c.getContext('2d'); if(teil){ g.fillStyle = '#000'; g.fillRect(0,0,c.width,c.height); g.filter = `blur(${weich}px)`; }
    await Promise.all(KACHELN.map(async (art,i)=>{ const b = new Image(); b.src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(feldSvg(art,{ teil, px:p })); await b.decode(); const x = i%SPALTEN*p, y = Math.floor(i/SPALTEN)*p;
      g.save(); g.beginPath(); g.rect(x,y,p,p); g.clip(); g.drawImage(b,x,y,p,p); g.restore(); }));
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };
  const [bild,hoehe] = await Promise.all([male(0,px), male(1,px/2,2.2)]); bild.colorSpace = THREE.SRGBColorSpace; return { bild, hoehe };
}

/** Umriss je Form: Abstand vom Mittelpunkt bei Winkel w (rund = 1) */
const UMRISS = {
  rund:()=>1,
  sechs:w=>{ const t = Math.PI/3, a = ((w%t)+t)%t-t/2; return Math.min(1.07, Math.cos(t/2)/Math.cos(a)*1.11); },
  zacken:w=>1+.032*Math.cos(w*12),
};
const N = 96;
/** Profil [Radius, Höhe] um den Umriss ziehen. Jede Stufe hat eigene Punkte, damit Kanten scharf bleiben */
function ring(stufen, umriss){
  const P = [], C = [], I = [], c = new THREE.Color();
  for(const [f,...pr] of stufen){ c.set(f); const o = P.length/3, m = pr.length; for(let i=0;i<=N;i++){ const w = i/N*Math.PI*2, u = umriss(w); for(const [r,y] of pr){ P.push(Math.cos(w)*r*u,y,Math.sin(w)*r*u); C.push(c.r,c.g,c.b); } }
    for(let i=0;i<N;i++) for(let j=0;j<m-1;j++){ const a = o+i*m+j, b = a+m; I.push(a,a+1,b, b,a+1,b+1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setAttribute('color',new THREE.Float32BufferAttribute(C,3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function platte(r, y, umriss){
  const P = [0,y,0], U = [.5,.5], I = []; for(let i=0;i<=N;i++){ const w = i/N*Math.PI*2, u = umriss(w)*r, x = Math.cos(w)*u, z = Math.sin(w)*u; P.push(x,y,z); U.push(.5+x/2,.5-z/2); if(i<N) I.push(0,i+2,i+1); }      // x, z von -1 bis 1 = ganze Zeichnung
  const g = new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2)); g.setAttribute('normal',new THREE.Float32BufferAttribute(P.map((_,i)=>i%3===1 ? 1 : 0),3)); g.setIndex(I); return g;
}
const DUNKEL = '#1d2340', CREME = '#fff3d6', GOLD = '#ffb325';
const sockel = (rand,u)=>ring([
  [DUNKEL,[.93,-.14],[1,-.09],[1,.10],[.965,.145]],
  [rand,[.965,.145],[.955,.20],[.93,.235],[.895,.245],[.865,.225],[.86,.19]],
], u);

export async function baueFelder(spaces){
  const { bild, hoehe } = await atlas(), gruppe = new THREE.Group(), netze = {}, o = new THREE.Object3D(), kipp = new THREE.Quaternion(), norm = new THREE.Vector3();
  const stoffRing = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.3, metalness:.12, side:THREE.DoubleSide }), stoffGold = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.25, metalness:.45, side:THREE.DoubleSide });
  const stoffBild = new THREE.MeshStandardMaterial({ map:bild, bumpMap:hoehe, bumpScale:2.2, emissiveMap:bild, emissive:'#fff', emissiveIntensity:.14, roughness:.5, envMapIntensity:.45 });
  stoffBild.customProgramCacheKey = ()=>'feldbild';
  stoffBild.onBeforeCompile = s=>{ s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aKachel;')
    .replace('#include <uv_vertex>',`#include <uv_vertex>\n{ vec2 k = (aKachel+vec2(uv.x,1.-uv.y))/vec2(${SPALTEN}.,${ZEILEN}.); k.y = 1.-k.y; vMapUv = k; vBumpMapUv = k; vEmissiveMapUv = k; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n{ float h=dot(diffuseColor.rgb,vec3(.3,.6,.1)); diffuseColor.rgb=max(vec3(0.),mix(vec3(h),diffuseColor.rgb,1.28))*.86; }'); };      // die Filmkurve bleicht aus, darum hier kräftiger
  const kachel = art=>{ const i = KACHELN.indexOf(art); return [i%SPALTEN, Math.floor(i/SPALTEN)]; };
  const lage = f=>{ const F = FELDER[f.type]; let w = BLICK[f.id]?.[0] ?? 0;      // das Bild steht richtig herum, wenn man von der Kamera der Figur aus schaut
    if(f.type==='boost' && f.next.length>1){ const a = spaces[f.next[0]].pos, b = spaces[f.next[1]].pos, q = Math.atan2(a.x-b.x,a.z-b.z); w = Math.cos(q-w)<0 ? q+Math.PI : q; }      // Pfeile zeigen den Weg entlang
    o.position.copy(f.pos); o.rotation.set(0,w,0); o.scale.set(1,1,1).multiplyScalar(F.gross ? GROSS : KLEIN); o.scale.y = 1.25;
    const [gx,gz] = gefaelle(f.pos.x,f.pos.z); if(gx||gz) o.quaternion.premultiply(kipp.setFromUnitVectors(o.up, norm.set(-gx,1,-gz).normalize()));      // liegt schräg auf der Brücke
    o.updateMatrix(); return o.matrix; };
  for(const form of Object.keys(UMRISS)){
    const l = spaces.filter(f=>FELDER[f.type] && (FELDER[f.type].form ?? 'rund')===form), u = UMRISS[form], gold = form==='zacken';
    const a = new THREE.InstancedMesh(sockel(gold ? GOLD : CREME, u), gold ? stoffGold : stoffRing, l.length), g = platte(.87,.20,gold ? w=>1 : u), b = new THREE.InstancedMesh(g, stoffBild, l.length), ka = new THREE.InstancedBufferAttribute(new Float32Array(l.length*2),2);
    g.setAttribute('aKachel',ka); l.forEach((f,i)=>{ const m = lage(f); a.setMatrixAt(i,m); b.setMatrixAt(i,m); ka.setXY(i,...kachel(bildVon(f))); netze[f.id] = { ka, i }; });
    a.castShadow = a.receiveShadow = b.receiveShadow = true; a.computeBoundingSphere(); b.computeBoundingSphere(); gruppe.add(a,b);
  }
  // Besondere Felder atmen: ein weicher Lichtring in ihrer Farbe
  { const l = spaces.filter(f=>FELDER[f.type]?.form==='zacken'), g = new THREE.RingGeometry(.9,1.5,64,1); g.rotateX(-Math.PI/2);
    const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:{ uZeit:uhr },
      vertexShader:'varying vec2 q; varying vec3 vF; varying float vP; void main(){ q=position.xz; vF=instanceColor; vP=instanceMatrix[3].x+instanceMatrix[3].z; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position.x,.02,position.z,1.); }',
      fragmentShader:'varying vec2 q; varying vec3 vF; varying float vP; uniform float uZeit; void main(){ float r=length(q), a=smoothstep(1.5,.95,r); gl_FragColor=vec4(vF*a*a*(.55+.3*sin(uZeit*2.2+vP)),1.); }' }), l.length), c = new THREE.Color();
    l.forEach((f,i)=>{ m.setMatrixAt(i,lage(f)); m.setColorAt(i,c.set(FELDER[f.type].color).lerp(new THREE.Color('#ffd27a'),.35)); }); m.renderOrder = 2; m.computeBoundingSphere(); gruppe.add(m); }
  /** Zeichnung eines Felds tauschen (Vulkanausbruch); ohne art wieder das eigene Bild */
  gruppe.userData.zeige = (id,art)=>{ const n = netze[id]; if(!n) return; n.ka.setXY(n.i,...kachel(art ?? bildVon(spaces[id]))); n.ka.needsUpdate = true; };
  return gruppe;
}
