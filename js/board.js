// Das Spielbrett „Neustadt“: vier schwimmende Welten rund um den Himmelskompass, unter der Glaskuppel mitten in der Stadt.
// Modelle, Bodentexturen und Feldnetz kommen fertig aus js/karte/daten-*.js (Quellen siehe js/karte/LIESMICH.md).
import * as THREE from 'three';
import { stadt } from './karte/stadt.js';
import { ANFLUG } from './karte/anflug.js';
import { entpacke } from './karte/lader.js';
import { uhr, fein, farbstoff, bodenstoff, wasserstoff, lavastoff, magmastoff, vulkanfels, verfeinere, FELS } from './karte/stoffe.js';
import { maleRelief } from './karte/relief.js';
import { GR, MEER, gefaelle } from './karte/mass.js';
import { SONNE, nebel, himmel, promenade, kuppel } from './karte/umgebung.js';
import { Partikel } from './karte/partikel.js';
import { drache } from './karte/drache.js';
import { belebe } from './karte/leben.js';
import { FELDER, VERTEILUNG, baueFelder } from './karte/felder.js';
import { baueLaeden, raeume } from './karte/laden.js';
import { hoehenraster, hindernisse, kacheln, schattenspeicher } from './karte/tempo.js';

// Reihenfolge = Reihenfolge der Startgebiete (Spieler 1 → Gebiet 0, Spieler 2 → Gebiet 1 …)
export const AREAS = [
  { id:'western', name:'Goldgräber-Canyon', short:'Wilder Westen', sx: 1, sz: 1, color:'#ffb347', landmark:[37,5,37] },
  { id:'lullaby', name:'Lullaby Valley',    short:'Traumtal',      sx:-1, sz: 1, color:'#c9a7ff', landmark:[-42,5,25] },
  { id:'grusel',  name:'Gruselwald',        short:'Spukschloss',   sx:-1, sz:-1, color:'#7cff9b', landmark:[-35,12,-54] },
  { id:'vulkan',  name:'Feuerberg',         short:'Vulkan',        sx: 1, sz:-1, color:'#ff5a3d', landmark:[35,11,-56] },
];
AREAS.forEach(a=>{
  a.dir = new THREE.Vector3(a.sx, 0, a.sz).normalize();
  a.perp = new THREE.Vector3(-a.dir.z, 0, a.dir.x);
  a.landmark = new THREE.Vector3(...a.landmark);
});

export { FELDER };

/** Zwischenpunkte der Kamerafahrt, damit die Stadt dort Platz lässt */
const fluglinie = k=>{ const c = new THREE.CatmullRomCurve3(k.map(p=>p.pos)); return c.getSpacedPoints(260); };

let daten = null;
/** Kartendaten laden und entpacken. Läuft nur einmal und darf schon in der Lobby angestoßen werden. */
export function ladeKarte(){
  return daten ||= (async()=>{
    const mod = await Promise.all([import('./karte/daten-brett.js'), import('./karte/daten-western.js'), import('./karte/daten-lullaby.js'), import('./karte/daten-grusel.js'), import('./karte/daten-vulkan.js')]);
    const D = {}, namen = ['brett','western','lullaby','grusel','vulkan'];
    for(let i=0;i<5;i++){
      const d = await entpacke(mod[i].default), n = i ? 'tex_'+namen[i] : 'ufer';
      d.tex = await createImageBitmap(d.bild(n), { colorSpaceConversion:'none', premultiplyAlpha:'none' });
      D[namen[i]] = d;
    }
    return D;
  })().catch(e=>{ daten = null; throw e; });
}

export async function buildBoard(renderer){
  const D = await ladeKarte();
  const scene = new THREE.Scene();
  scene.fog = nebel();
  const welt = new THREE.Group(); scene.add(welt);

  // ---------- Stadt, Himmel, Umgebungslicht ----------
  scene.add(himmel());
  { const s = new THREE.Scene(); s.add(himmel());
    const b = new THREE.Mesh(new THREE.CircleGeometry(400,48), new THREE.MeshBasicMaterial({ color:'#7C86A8' })); b.rotation.x = -Math.PI/2; b.position.y = -8; s.add(b);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, .03, .5, 3000).texture; scene.environmentIntensity = .55; pm.dispose(); }
  const city = stadt({ env:scene.environment, bahn:fluglinie(ANFLUG) }); scene.add(city.gruppe);
  // Straßenbäume in acht Richtungen aufteilen, dann zählen nur die im Blickfeld
  const alle = city.gruppe.getObjectByName('baeume'), alleen = [];
  { const f = Array.from({ length:8 },()=>[]), m = new THREE.Matrix4(), c = new THREE.Color(); alle.visible = false;
    for(let i=0;i<alle.userData.voll;i++){ alle.getMatrixAt(i,m); f[Math.min(7,Math.floor((Math.atan2(m.elements[14],m.elements[12])/Math.PI+1)*4))].push(i); }
    for(const l of f){ if(!l.length) continue; const x = new THREE.InstancedMesh(alle.geometry, alle.material, l.length); l.forEach((i,j)=>{ alle.getMatrixAt(i,m); x.setMatrixAt(j,m); alle.getColorAt(i,c); x.setColorAt(j,c); }); x.computeBoundingSphere(); x.userData.voll = l.length; alleen.push(x); city.gruppe.add(x); } }

  // ---------- Stoffe ----------
  maleRelief(renderer);
  const S = { matt:farbstoff('matt',{ holz:'quer' }), glanz:farbstoff('glanz'), metall:farbstoff('metall'), leucht:farbstoff('leucht'), flach:vulkanfels() };
  const wieBaum = haut=>({ matt:farbstoff('matt',{ wind:.05, dehnung:.45, haut, holz:'hoch' }), glanz:S.glanz, metall:S.metall, leucht:S.leucht });
  const baum = wieBaum('laub'), tanne = wieBaum('nadel'), stein = { ...S, matt:farbstoff('matt',{ haut:'stein' }), glanz:farbstoff('glanz',{ haut:'stein' }) }, zart = { ...S, matt:farbstoff('matt') };
  const fest = { lullaby:farbstoff('matt',{ haut:'putz' }), grusel:farbstoff('matt',{ haut:'mauer', holz:'quer' }), vulkan:farbstoff('matt',{ haut:'mauer', holz:'quer' }) };      // Häuser und Aufbauten je Welt
  const halm = { matt:farbstoff('matt',{ wind:.14, dehnung:1.8, side:THREE.DoubleSide }), glanz:farbstoff('glanz',{ wind:.14, dehnung:1.8 }) };
  const netz = (g, m, schatten=true)=>{ const x = new THREE.Mesh(g, m); x.castShadow = schatten && !m.isMeshBasicMaterial; x.receiveShadow = true; return x; };
  const feste = (g, m)=>{ let x; for(const k of kacheln(g)) welt.add(x = netz(k,m)); return x; };      // große Landschaft in Kacheln
  const textur = (bild, farbe)=>{ const t = new THREE.Texture(bild); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; if(farbe) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };

  // ---------- Feste Teile je Insel ----------
  const boeden = [], gras = [];
  const teile = {};                      // bewegte/wiederholte Teile: name → { stoff: Geometrie }
  for(const [insel,d] of Object.entries(D)) for(const [name,g] of Object.entries(d.netze)){
    if(name.startsWith('d:')) continue;      // Drache, siehe karte/drache.js
    const t = name.match(/^[bs]:(.+)\|(.+)$/);
    if(t){ (teile[t[1]] ||= {})[t[2]] = g; continue; }
    if(name.endsWith('_boden')){ const m = bodenstoff(textur(d.tex,true), FELS[insel]); boeden.push(new THREE.Mesh(g,m)); feste(g,m); continue; }
    if(name.startsWith('magma')){ welt.add(new THREE.Mesh(verfeinere(g), magmastoff(d.meta.krater))); continue; }
    if(name.startsWith('lava')){ welt.add(new THREE.Mesh(g, lavastoff(/\d/.test(name)))); continue; }
    if(name.startsWith('wasser_')){ const a = name.slice(7);
      const m = new THREE.Mesh(g, wasserstoff(a, a==='moor' ? { tief:'#1C3B3A', flach:'#3F7A5A', schaum:'#9CE0A8' } : { tief:'#2C9FD0', flach:'#7FE6EC' })); m.receiveShadow = true; m.renderOrder = 1; welt.add(m); continue; }
    if(name==='vulkan_basalt_flach'){ feste(verfeinere(g), S.flach); continue; }
    const st = name.split('_').pop(); feste(g, st==='matt' && fest[insel] || S[st]);
  }
  const baue = name=>{ const g = new THREE.Group(); for(const [s,geo] of Object.entries(teile[name])) g.add(netz(geo, S[s])); return g; };

  // ---------- Bewuchs und Kleinkram ----------
  /** Viele gleiche Dinge nach Kacheln sortieren, damit wegfällt, was nicht im Bild ist. Kleine Mengen bleiben zusammen. */
  const stuecke = (n, ort, dreiecke, weite)=>{ const l = [...Array(n).keys()]; if(n*dreiecke<9000) return [l];
    const f = new Map(); for(const i of l){ const [x,z] = ort(i), k = Math.floor(x/weite)*1000+Math.floor(z/weite); (f.get(k) ?? f.set(k,[]).get(k)).push(i); } return [...f.values()]; };
  const o = new THREE.Object3D(), farbe = new THREE.Color();
  for(const [insel,d] of Object.entries(D)) for(const [name,alles] of Object.entries(d.meta.streu||{})){
    const a = raeume(alles);      // wo ein Laden steht, wächst nichts
    const klein = /^(gras|blume)/.test(name), wiegt = /^(baum|tanne|spuk|kohle)/.test(name), n = a.length/5;
    for(const [s,geo] of Object.entries(teile[name])) for(const l of stuecke(n, i=>[a[i*5],a[i*5+2]], geo.index.count/3, klein ? 21 : 28)){
      if(!l.length) continue;
      const im = new THREE.InstancedMesh(geo, (klein?halm : /^(tanne|spuk|kohle)/.test(name)?tanne : wiegt?baum : /^fels/.test(name)?stein : /^(schaf|pilz|kuerbis|kaktus|zucker)/.test(name)?zart : S)[s], l.length);
      l.forEach((i,j)=>{ const k=i*5, z=(i*.6180339)%1; o.position.set(a[k],a[k+1],a[k+2]); o.rotation.set(0,a[k+3],0); o.scale.setScalar(a[k+4]); o.updateMatrix(); im.setMatrixAt(j,o.matrix);
        im.setColorAt(j, farbe.setRGB(.90+.16*z, .92+.12*((z*7)%1), .90+.14*((z*13)%1))); });
      im.castShadow = !klein && s!=='leucht'; im.receiveShadow = true; im.computeBoundingSphere(); welt.add(im); if(klein) gras.push(im);
    }
  }

  // ---------- Meer ----------
  { const g = new THREE.RingGeometry(0, MEER, 160, 10); g.rotateX(-Math.PI/2);
    const meer = new THREE.Mesh(g, wasserstoff('meer', { ufer:textur(D.brett.tex) })); meer.receiveShadow = true; meer.renderOrder = 0; welt.add(meer);
    const grund = new THREE.Mesh(new THREE.CircleGeometry(MEER,128), new THREE.MeshBasicMaterial({ color:'#0C5C86' })); grund.rotation.x = -Math.PI/2; grund.position.y = -2.6; welt.add(grund); }

  // ---------- Felder ----------
  const { knoten, kanten } = D.brett.meta;
  const spaces = knoten.map(([type,x,y,z],id)=>({ id, type, pos:new THREE.Vector3(x,y,z), next:[], area:Math.abs(x)>3&&Math.abs(z)>3 ? AREAS.findIndex(A=>A.sx*x>0&&A.sz*z>0) : -1 }));
  kanten.forEach(([a,b])=>{ spaces[a].next.push(b); spaces[b].next.push(a); });
  for(const f of spaces) if(FELDER[VERTEILUNG[f.id]]) f.type = VERTEILUNG[f.id];      // Arten stehen in karte/felder.js; Start und Kompass kommen aus der Karte
  const felder = await baueFelder(spaces); welt.add(felder);

  // ---------- Startplätze ----------
  const pads = AREAS.map(A=>{
    const s = spaces.find(f=>f.type==='start' && f.pos.x*A.sx>0 && f.pos.z*A.sz>0), g = baue('start_'+A.id);
    g.position.copy(s.pos); g.rotation.y = Math.atan2(A.sx,A.sz); welt.add(g);
    A.start = s.pos.clone(); A.start.y += .45;
    const spots = [-1,1].map(k=>{ const pos = new THREE.Vector3(k*1.3,.45,0).applyEuler(g.rotation).add(s.pos);
      const circle = new THREE.Mesh(new THREE.RingGeometry(.60,.76,40), new THREE.MeshBasicMaterial({ color:A.color, transparent:true, opacity:.9, depthWrite:false })); circle.rotation.x = -Math.PI/2; circle.position.copy(pos); circle.position.y += .012; welt.add(circle);
      return { pos, circle }; });
    return { area:A, space:s, spots };
  });

  // ---------- Höhe des Geländes (für Figuren und Kamera) ----------
  const strahl = new THREE.Raycaster(), runter = new THREE.Vector3(0,-1,0);
  const genau = (x,z)=>{ strahl.set(new THREE.Vector3(x,80,z), runter); return strahl.intersectObjects(boeden,false)[0]?.point.y ?? (Math.hypot(x,z)<9.3 ? spaces.find(s=>s.type==='kompass').pos.y : 0); };

  const raster = hoehenraster(boeden, GR+8), mitteY = spaces.find(s=>s.type==='kompass').pos.y;
  const heightAt = (x,z)=>raster(x,z) ?? (Math.hypot(x,z)<9.3 ? mitteY : 0);      // für jedes Bild: Tabelle statt Strahl
  const laeden = baueLaeden(spaces, heightAt); scene.add(laeden.gruppe);
  const festeSchatten = []; scene.traverse(x=>{ if(x.castShadow) festeSchatten.push(x); });

  // ---------- Leben ----------
  const P = new Partikel(), schafe = [], a = D.lullaby.meta.streu.schaf; for(let i=0;i<a.length;i+=5) schafe.push([a[i],a[i+1],a[i+2]]);
  const lebe = belebe({ welt, baue, P, meta:{ western:D.western.meta, lullaby:{ ...D.lullaby.meta, schafe }, grusel:D.grusel.meta, vulkan:D.vulkan.meta, brett:{ kompassY:spaces.find(s=>s.type==='kompass').pos.y }, hoehe:genau } });
  const drachenflug = drache(welt, D.vulkan.netze, D.vulkan.meta, SONNE);
  scene.add(P.baue());
  { const p = promenade(baum.matt, ['baum_r','baum_t','baum_l','baum_g'].map(n=>teile[n].matt)); welt.add(p); p.traverse(x=>{ if(x.castShadow) festeSchatten.push(x); }); }
  laeden.belebe(scene);
  const dome = kuppel(); scene.add(dome);

  // ---------- Licht ----------
  const hemi = new THREE.HemisphereLight('#FFE9E0', '#7D6FA6', .95); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#FFE2BC', 3.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096,4096);
  Object.assign(sun.shadow.camera, { near:30, far:340 });
  // Schatten: nah dran liegt der Ausschnitt eng um den Blickpunkt (scharf), von weit oben über dem ganzen Brett
  const NAH = 60, GANZ = GR+13, vorn = new THREE.Vector3(), rechts = new THREE.Vector3(), hoch = new THREE.Vector3(), mitte = new THREE.Vector3(), alt = new THREE.Vector3(); let weite = 0;
  function schattenfeld(cam){
    const y = cam ? cam.position.y : 99, r = cam ? Math.hypot(cam.position.x,cam.position.z) : 999, eng = r<GR+20 && y<(weite===NAH ? 46 : 40), w = eng ? NAH : GANZ, c = sun.shadow.camera;
    let neu = w!==weite; if(neu){ weite = w; c.left = c.bottom = -w; c.right = c.top = w; c.updateProjectionMatrix(); }
    mitte.set(0,0,0);
    if(eng){ cam.getWorldDirection(vorn).setY(0); if(vorn.lengthSq()>1e-4) vorn.normalize(); mitte.copy(cam.position).setY(0).addScaledVector(vorn, 32);
      if(!neu && mitte.distanceToSquared(alt)<81) return; neu = true; alt.copy(mitte);      // erst nach 9 m weiterrücken, bis dahin gelten die gemerkten Schatten
      const px = 2*w/sun.shadow.mapSize.x*8; rechts.set(SONNE.z,0,-SONNE.x).normalize(); hoch.crossVectors(SONNE,rechts); const a = Math.round(mitte.dot(rechts)/px)*px, b = Math.round(mitte.dot(hoch)/px)*px, d = mitte.dot(SONNE); mitte.set(0,0,0).addScaledVector(rechts,a).addScaledVector(hoch,b).addScaledVector(SONNE,d); }      // im Raster der Schattenkarte verschieben, sonst flimmern die Kanten
    if(!neu) return; speicher.neu();
    sun.target.position.copy(mitte); sun.position.copy(SONNE).multiplyScalar(170).add(mitte);
  }
  sun.shadow.bias = -.0003; sun.shadow.normalBias = .05;
  const gegen = new THREE.DirectionalLight('#A9B8FF', .55); gegen.position.set(70,45,-60);
  scene.add(sun, sun.target, gegen);
  const imWeg = hindernisse(festeSchatten.filter(x=>!boeden.includes(x)), GR+8, heightAt);      // für die Kamera beim Umschauen
  const speicher = schattenspeicher(renderer, scene, sun, festeSchatten); schattenfeld(null);

  /** 'low' | 'mid' | 'high' */
  function quality(q){
    city.quality(q); alleen.forEach(m=>m.count = Math.floor(m.userData.voll*(q==='low' ? .45 : 1)));
    sun.castShadow = q!=='low'; fein.value = q==='low' ? 0 : 1;
    const g = q==='high' ? 4096 : 2048; if(sun.shadow.mapSize.x!==g){ sun.shadow.mapSize.set(g,g); sun.shadow.map?.dispose(); sun.shadow.map = null; speicher.neu(); }
    gras.forEach(m=>{ m.userData.voll ??= m.count; m.count = q==='low' ? Math.floor(m.userData.voll*.35) : m.userData.voll; });
  }
  const blick = new THREE.Vector3();
  function update(t, dt, kamera){
    schattenfeld(kamera);
    uhr.value = t; city.update(t, kamera?.position, kamera?.getWorldDirection(blick)); lebe(t); drachenflug(t); laeden.update(t, dt);
    pads.forEach((p,i)=>p.spots.forEach((s,k)=>{ s.circle.material.opacity = .7+.2*Math.sin(t*2+i+k); }));
  }
  return { scene, update, sun, pads, spaces, zeigeFeld:felder.userData.zeige, helfer:{ zug:lebe.zug, ballon:lebe.ballon, geister:lebe.geister, drache:drachenflug.ruf, krater:D.vulkan.meta.krater, laeden:laeden.laeden }, dome, heightAt, imWeg, quality, hubY:spaces.find(s=>s.type==='kompass').pos.y };
}
