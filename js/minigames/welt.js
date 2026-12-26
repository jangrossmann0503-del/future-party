// Fertige Umgebung für neue Spiele: Himmel, Neonstadt, Verkehr, Scheinwerfer, Licht und auf Wunsch Zuschauer. Jedes Spiel gibt nur Farben und Extras an.
//   weltBau(this, { himmel:{…}, licht:{…}, farben:['#…','#…','#…'], nebel:'#…', dichte, stadt:{…}, verkehr:{…}, feuer:true, fans:{ r, y, … } });
//   welt:'orbit'|'mars'|'inseln'|'strand' (welten.js) tritt an die Stelle der Stadt, weltFarben:{…} ändert deren Farben
//   in optik(dt): this.weltTick(dt)
// Dazu Bauhilfen: Sammler (viele Teile, ein Netz) und Figuren an einem Ort (statist).
import * as THREE from 'three';
import { welt } from './welten.js';
import { TAU, himmel, neonstadt, verkehr, scheinwerfer, zuschauer, tribuene, licht, feuerwerk, stoff, teil, fuege, mat4, klotz } from './kulisse.js';

export function weltBau(g, o={}){
  const s = g.scene, w = g.world, F = o.farben || ['#27e0ff','#ff4fd0','#ffb04a']; s.fog = new THREE.FogExp2(o.nebel || '#2a1a55', o.dichte ?? 0.0026);
  g.himmel = himmel({ oben:'#0a0830', mitte:'#38207a', glut:F[1], unten:'#1a0f44', sterne:1, wolken:'#8a5aff', ...(o.himmel || {}) }); s.add(g.himmel); g.L = licht(s, o.licht || {}); const T = [g.himmel];
  g.ferne = new THREE.Group(); w.add(g.ferne);
  if(o.welt){ g.welt_ = welt(o.welt, o.weltFarben); g.ferne.add(g.welt_.gruppe); o = { verkehr:false, kegel:false, ...o, stadt:false }; }
  if(o.stadt!==false){ g.stadt = neonstadt({ farben:F, ...(o.stadt || {}) }); g.ferne.add(g.stadt); T.push(g.stadt); }
  if(o.verkehr!==false){ g.autos = verkehr(o.verkehr || {}); g.ferne.add(g.autos); T.push(g.autos); }
  if(o.kegel!==false){ g.kegel = scheinwerfer([0.5,1.6,2.7,3.8,4.9,6].map((a,i)=>[a,F[i%3]]), { r:85, ...(o.kegel || {}) }); g.ferne.add(g.kegel); }
  if(o.feuer){ g.feuer = feuerwerk({ farben:F.concat('#ffffff'), ...(o.feuer===true ? {} : o.feuer) }); g.ferne.add(g.feuer); T.push(g.feuer); }
  if(o.fans){ const t = tribuene({ farbe:'#2b2560', licht:F[1], bogen:[[0.12,1.45],[1.7,3.03],[3.26,4.59],[4.83,6.16]], ...o.fans }); g.fans = zuschauer(t.orte); w.add(t.netz, g.fans); g.jubel = k=>g.fans.userData.jubel(k); }
  g.weltTick = dt=>{ if(g.welt_){ g.welt_.tick(g.t); for(const m of g.welt_.stoffe) m.uniforms.uT.value = g.t; } for(const m of T) if(m.material.uniforms?.uT) m.material.uniforms.uT.value = g.t; g.kegel?.userData.tick(g.t); g.fans?.userData.tick(g.t, dt); };
}
/** Stadt, Himmel und Sonne mit der Rennstrecke mitführen, damit die Häuser nie auf der Bahn stehen und der Schatten bei den Figuren bleibt */
export function weltMit(g, x, z){ g.ferne.position.set(x,0,z); g.himmel.position.set(x,0,z); const s = g.L.sonne, v = s.userData.v ||= s.position.clone(); s.position.set(v.x+x,v.y,v.z+z); s.target.position.set(x,0,z); }
/** Viele feste Teile sammeln und als zwei Netze ausgeben: matt (mit Schatten) und leuchtend */
export class Sammler {
  constructor(){ this.a = []; this.b = []; }
  /** Kiste mit runden Kanten: Mitte x,z, Unterkante y */
  kiste(x,y,z,w,h,d,farbe,r=0.12,ry=0){ this.a.push(teil(klotz(w,h,d,r,Math.min(0.05,h/4)), farbe, mat4(x,y,z,0,ry,0))); return this; }
  rohr(x,y,z,r,h,farbe,r2=r,n=20){ this.a.push(teil(new THREE.CylinderGeometry(r2,r,h,n), farbe, mat4(x,y+h/2,z))); return this; }
  geo(g,farbe,m=mat4(0,0,0)){ this.a.push(teil(g,farbe,m)); return this; }
  neon(x,y,z,w,h,d,farbe,hell=1.9,ry=0){ this.b.push(teil(new THREE.BoxGeometry(w,h,d), farbe, mat4(x,y,z,0,ry,0), hell)); return this; }
  glut(g,farbe,m=mat4(0,0,0),hell=1.9){ this.b.push(teil(g,farbe,m,hell)); return this; }
  netz(o={}){ const g = new THREE.Group(); if(this.a.length){ const m = new THREE.Mesh(fuege(this.a), stoff('#ffffff',{ vertexColors:true, roughness:0.42, metalness:0.22, side:THREE.DoubleSide, ...o })); m.castShadow = m.receiveShadow = true; g.add(m); } if(this.b.length) g.add(new THREE.Mesh(fuege(this.b), new THREE.MeshBasicMaterial({ vertexColors:true, side:THREE.DoubleSide }))); return g; }
}
export const kreis = (i,n,r,a0=0)=>[Math.cos(a0+i/n*TAU)*r, Math.sin(a0+i/n*TAU)*r];
/** Kachel mit eigenem Instanz-Netz: n gleiche Kisten, Farbe und Ort je Bild setzbar */
export function kacheln(n, geo, mat){ const m = new THREE.InstancedMesh(geo, mat || new THREE.MeshStandardMaterial({ roughness:0.45, metalness:0.1 }), n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0,new THREE.Color()); m.instanceColor.setUsage(THREE.DynamicDrawUsage); return m; }
/** Rennanzeige: Leiste am rechten Rand, jede Figur ein farbiger Punkt. const l = rennLeiste(hud); l.setze(players, p=>0…1) */
export function rennLeiste(hud, css=''){
  const e = document.createElement('div'); e.style.cssText = 'position:absolute;left:30px;top:54%;width:10px;height:min(46vh,360px);transform:translateY(-50%);border-radius:9px;background:linear-gradient(0deg,rgba(255,255,255,.16),color-mix(in srgb,var(--a) 70%,transparent));border:1px solid rgba(255,255,255,.3);'+css;
  const z = document.createElement('div'); z.textContent = '🏁'; z.style.cssText = 'position:absolute;left:50%;top:-34px;transform:translateX(-50%);font-size:22px'; e.append(z); hud.extra.append(e); const D = new Map();
  return { e, setze(l, f){ for(const [p,d] of D) if(!l.includes(p)){ d.remove(); D.delete(p); } for(const p of l){ let d = D.get(p); if(!d){ d = document.createElement('div'); const ich = p.m.human!=null, g = ich ? 24 : 16; d.style.cssText = `position:absolute;left:50%;width:${g}px;height:${g}px;margin:${-g/2}px;border-radius:50%;background:${p.farbe_ || p.m.color};border:${ich ? 3 : 2}px solid ${ich ? '#fff' : 'rgba(10,10,38,.8)'};z-index:${ich ? 3 : 1};transition:bottom .15s linear`; e.append(d); D.set(p,d); } d.style.bottom = (Math.max(0,Math.min(1,f(p)))*100).toFixed(1)+'%'; } } };
}
/** Hauswand mit Fenstern als Textur: 1 Wiederholung = 12 × 12 Meter */
export function fensterStoff(farben=['#ffd79a','#4fe3ff','#ff7ac0'], wand='#221a4e'){
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = wand; g.fillRect(0,0,512,512); for(let y=0;y<8;y++) for(let x=0;x<8;x++){ const an = Math.random()<0.5; g.fillStyle = an ? farben[Math.random()*farben.length|0] : 'rgba(255,255,255,.07)'; g.globalAlpha = an ? 0.55+Math.random()*0.45 : 1; g.fillRect(x*64+12,y*64+14,40,30); g.globalAlpha = 1; }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map:t, emissive:'#ffffff', emissiveMap:t, emissiveIntensity:0.55, roughness:0.4, metalness:0.3 });
}
/** Hauskörper unter einem Dach, Oberkante bei y, mit Fenstermaß in Metern */
export function hausGeo(x, y, z, w, d, hoch=46){
  const g = new THREE.BoxGeometry(w,hoch,d), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for(let i=0;i<p.count;i++) u.setXY(i, (Math.abs(n.getX(i))>0.5 ? p.getZ(i)+z : p.getX(i)+x)/12, (p.getY(i)-hoch/2)/12); g.translate(x,y-hoch/2,z); return g;
}
