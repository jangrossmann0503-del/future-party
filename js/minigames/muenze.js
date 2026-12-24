// Leichte Spark-Münze für viele Münzen auf einmal (rund 180 Dreiecke). Das feine Modell liegt in js/spark.js.
import * as THREE from 'three';
import { leinwand, fuege, TAU } from './kulisse.js';
let geo = null, mat = null;
export function muenzGeo(){
  if(geo) return geo; const seg = 28, faerbe = (g,c)=>{ const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, a = new Float32Array(n*3); for(let i=0;i<n;i++) a.set(c, i*3); q.setAttribute('color', new THREE.BufferAttribute(a,3)); return q; };
  const rand = new THREE.LatheGeometry([[0.80,-0.10],[0.97,-0.12],[1.0,-0.08],[1.0,0.08],[0.97,0.12],[0.80,0.10]].map(p=>new THREE.Vector2(...p)), seg); rand.rotateX(Math.PI/2); { const u = rand.attributes.uv; for(let i=0;i<u.count;i++) u.setXY(i,0.5,0.985); }
  const seite = s=>{ const g = new THREE.CircleGeometry(0.84,seg); if(s<0) g.rotateY(Math.PI); g.translate(0,0,0.085*s); return g; };
  return geo = fuege([faerbe(rand,[1.3,0.72,0.12]), faerbe(seite(1),[1,1,1]), faerbe(seite(-1),[1,1,1])]);
}
export function muenzMat(){
  if(mat) return mat;
  const t = leinwand(256,256,(g,W)=>{ const c = W/2; g.fillStyle = '#ffc531'; g.fillRect(0,0,W,W); g.fillStyle = '#141944'; g.beginPath(); g.arc(c,c,c*0.92,0,TAU); g.fill();
    ['#ff4636','#ffae26','#ff7fe0','#2ff0ac'].forEach((f,i)=>{ g.strokeStyle = f; g.lineWidth = 20; g.beginPath(); g.arc(c,c,c*0.76,-Math.PI/2+0.2+i*Math.PI/2,-0.2+i*Math.PI/2); g.stroke(); });
    const stern = (r,q,f)=>{ g.fillStyle = f; g.beginPath(); for(let i=0;i<8;i++){ const a = i*Math.PI/4, k = i%2 ? q : r; g.lineTo(c+Math.sin(a)*k, c-Math.cos(a)*k); } g.fill(); }; g.save(); g.translate(c,c); g.rotate(Math.PI/4); g.translate(-c,-c); stern(c*0.42,c*0.16,'#c26a0c'); g.restore(); stern(c*0.62,c*0.17,'#ffd23f'); });
  return mat = new THREE.MeshStandardMaterial({ map:t, vertexColors:true, metalness:0.45, roughness:0.28, emissive:'#ffffff', emissiveMap:t, emissiveIntensity:0.55 });
}
