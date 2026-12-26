// Baut die gebackenen Modelle auf (panzer-modell.js, flieger-modell.js): sofort da, ohne Lader, damit online niemand warten muss.
import * as THREE from 'three';

const bytes = s=>{ const b = atob(s), a = new Uint8Array(b.length); for(let i=0;i<b.length;i++) a[i] = b.charCodeAt(i); return a.buffer; };
const matt = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.34, metalness:0.32 }), lacke = new Map(), lichter = new Map();
const lack = f=>{ let m = lacke.get(f); if(!m) lacke.set(f,m = new THREE.MeshStandardMaterial({ color:f, roughness:0.3, metalness:0.28, emissive:f, emissiveIntensity:0.12 })); return m; };
const licht = h=>{ let m = lichter.get(h); if(!m) lichter.set(h,m = new THREE.MeshBasicMaterial({ vertexColors:true, color:new THREE.Color(h,h,h) })); return m; };
function geo(T){
  if(T.geo) return T.geo; const g = T.geo = new THREE.BufferGeometry(), P = new Int16Array(bytes(T.p)), N = new Int8Array(bytes(T.n)), C = new Uint8Array(bytes(T.c)), p = new Float32Array(P.length), c = new Float32Array(P.length);
  for(let i=0;i<P.length;i++) p[i] = P[i]/32767*T.s; for(let i=0;i<C.length;i++) c.set(T.f[C[i]],i*3);
  g.setAttribute('position',new THREE.BufferAttribute(p,3)); g.setAttribute('normal',new THREE.BufferAttribute(N,3,true)); g.setAttribute('color',new THREE.BufferAttribute(c,3)); g.setIndex(new THREE.BufferAttribute(T.g ? new Uint32Array(bytes(T.i)) : new Uint16Array(bytes(T.i)),1)); g.computeBoundingSphere(); return g;
}
/** Geometrie eines einzelnen Teils: teilGeo(D,'kern','licht') */
export const teilGeo = (D, gruppe, art)=>geo(D.teile[gruppe][art]);
/** Eine Gruppe des Modells mit Farbe für den Lack. hell = Leuchtkraft der Lichter */
export function modellTeil(D, gruppe, farbe='#ffaf12', hell=2){
  const g = new THREE.Group(), t = D.teile[gruppe]; if(t.matt) g.add(new THREE.Mesh(geo(t.matt),matt)); if(t.lack) g.add(new THREE.Mesh(geo(t.lack),lack(farbe))); if(t.licht) g.add(new THREE.Mesh(geo(t.licht),licht(hell)));
  g.children.forEach(m=>{ m.castShadow = m.material!==lichter.get(hell); m.receiveShadow = m.castShadow; }); return g;
}
