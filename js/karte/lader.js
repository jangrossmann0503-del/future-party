// Entpackt die Kartendaten (gzip + Base64, Differenzen) zu BufferGeometry. Gegenstück: blender/pack.py
import * as THREE from 'three';

export async function entpacke(b64){
  const s = atob(b64), roh = new Uint8Array(s.length);
  for(let i=0;i<s.length;i++) roh[i] = s.charCodeAt(i);
  const strom = new Blob([roh]).stream().pipeThrough(new DecompressionStream('gzip'));
  const b = new Uint8Array(await new Response(strom).arrayBuffer());
  const n = b[0] | b[1]<<8 | b[2]<<16 | b[3]<<24;
  const kopf = JSON.parse(new TextDecoder().decode(b.subarray(4, 4+n)));
  const daten = b.subarray(4+n);
  const netze = {};
  for(const [name,h] of Object.entries(kopf.netze)) netze[name] = netz(h, daten);
  return { netze, meta:kopf.meta, bild:name=>{ const [p,l] = kopf.bilder[name]; return new Blob([daten.slice(p,p+l)], { type:'image/webp' }); } };
}
function netz(h, d){
  const { nv, ni, lo, sp } = h; let p = h.ab;
  const pos = new Float32Array(nv*3), nor = new Int8Array(nv*4), col = new Uint8Array(nv*4);
  for(let a=0;a<3;a++){ let v=0; const l=p+a*nv, m=l+3*nv, f=sp[a]/65535; for(let i=0;i<nv;i++){ v = (v + d[l+i] + (d[m+i]<<8)) & 65535; pos[i*3+a] = lo[a] + v*f; } }
  p += 6*nv;
  let u=0, w=0;
  for(let i=0;i<nv;i++){
    u = (u + d[p+i]) & 255; w = (w + d[p+nv+i]) & 255;
    let x = (u<<24>>24)/127, y = (w<<24>>24)/127; const z = 1-Math.abs(x)-Math.abs(y);
    if(z<0){ const t=x; x = (1-Math.abs(y))*(x>=0?1:-1); y = (1-Math.abs(t))*(y>=0?1:-1); }
    const k = 127/Math.hypot(x,y,z); nor[i*4]=Math.round(x*k); nor[i*4+1]=Math.round(y*k); nor[i*4+2]=Math.round(z*k);
  }
  p += 2*nv;
  for(let a=0;a<4;a++){ let v=0; for(let i=0;i<nv;i++){ v = (v + d[p+a*nv+i]) & 255; col[i*4+a] = v; } }
  p += 4*nv;
  const idx = nv<65536 ? new Uint16Array(ni) : new Uint32Array(ni);
  for(let i=0,v=0;i<ni;i++){ const z = d[p+i] | d[p+ni+i]<<8 | d[p+2*ni+i]<<16; v += (z>>>1) ^ -(z&1); idx[i] = v; }
  p += 3*ni; const zus = {};                                       // weitere Bytes je Punkt (z. B. Knochen und Gewichte)
  for(const [n,k] of Object.entries(h.zus||{})){ const z = zus[n] = new Uint8Array(nv*k); for(let a=0;a<k;a++){ let v=0; for(let i=0;i<nv;i++){ v = (v + d[p+a*nv+i]) & 255; z[i*k+a] = v; } } p += k*nv; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos,3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor,4,true));
  g.setAttribute('farbe', new THREE.BufferAttribute(col,4,true));   // rgb = Farbe (sRGB), a = Verdeckung bzw. Bodenanteil
  for(const n in zus) g.setAttribute(n, new THREE.BufferAttribute(zus[n], h.zus[n], !/^kn$/.test(n)));
  g.setIndex(new THREE.BufferAttribute(idx,1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
