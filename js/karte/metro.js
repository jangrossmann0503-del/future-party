// Die Metro der Stadt, nach Jans Modell „Metro 09“: Drei Züge fahren außerhalb der Map auf der Ringbahn um die Glaskuppel.
// Nah an der Kamera steht das feine Modell mit Fahrgästen und Glas, weiter weg ein leichtes. Gefahren wird im Shader.
import * as THREE from 'three';
import modell from './metro-modell.js';
import { uhr } from './stoffe.js';

/** Maßstab, Reisetempo, Höhe über der Trasse, ab hier leichtes Modell */
const M = 1.12, TEMPO = 21, HOCH = .42, NAH = 190, TAU = Math.PI*2;
const lin = h=>{ const c = new THREE.Color(h); return [c.r,c.g,c.b]; };
// Lack, Zweitfarbe, Leuchtlinie: Perlmutt, Sonnengold und Traumlicht aus der Vorlage
const LACKE = [['#E8F1F8','#00839F','#4FE6EE'],['#FFB629','#632725','#FFD856'],['#DCC4F7','#6B2A9A','#FF9BE4']].map(l=>l.map(lin));
const roh = s=>{ const b = atob(s), a = new Uint8Array(b.length); for(let i=0;i<b.length;i++) a[i] = b.charCodeAt(i); return a.buffer; };
const FELDER = { iBahn:4, iLack:3, iZweit:3, iLicht:3 };
/** Netz aus metro-modell.js mit Plätzen für die Wagen. aTeil: Nummern siehe metro-bau.mjs. Vorne ist +z. */
function form(name, plaetze){
  const m = modell[name], d = roh(m.d), n = m.n, g = new THREE.InstancedBufferGeometry(), ort = new Int16Array(d,0,n*3), P = new Float32Array(n*3); for(let i=0;i<n*3;i++) P[i] = ort[i]/5000;
  g.setAttribute('position', new THREE.BufferAttribute(P,3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(d,n*6,n*3),3,true)); g.setAttribute('aTeil', new THREE.BufferAttribute(new Uint8Array(d,n*9,n),1)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(roh(m.i)),1));
  for(const [k,w] of Object.entries(FELDER)){ const a = new THREE.InstancedBufferAttribute(new Float32Array(plaetze*w),w); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k,a); } g.instanceCount = 0; return g;
}

function stoff(env, mitDunst, glas){
  const m = new THREE.MeshStandardMaterial({ envMap:env, envMapIntensity:glas ? 1.6 : 1.2, ...(glas ? { transparent:true, opacity:.38, depthWrite:false } : {}) });
  return mitDunst(m, glas ? 'metro-glas' : 'metro', s=>{
    // iBahn: Winkel, Radius der Wagenmitte, Höhe, 1 vorwärts | -1 rückwärts (Schlusswagen)
    s.vertexShader = s.vertexShader.replace('#include <common>',`#include <common>\nuniform float uZeit; attribute float aTeil; attribute vec4 iBahn; attribute vec3 iLack, iZweit, iLicht; flat varying float vTeil, vHeck; varying float vHoch; varying vec3 vLack, vZweit, vLicht;
      vec3 stelle(vec3 p, vec2 e){ vec2 v=vec2(-e.y,e.x)*iBahn.w; return vec3(v.x*p.z+v.y*p.x,p.y,v.y*p.z-v.x*p.x); }`)
      .replace('#include <beginnormal_vertex>',`float wk=iBahn.x+uZeit*${(TEMPO).toFixed(2)}/iBahn.y; vec2 wo=vec2(cos(wk),sin(wk)); vec3 objectNormal=stelle(normal,wo);`)
      .replace('#include <begin_vertex>',`vec3 transformed=vec3(wo.x*iBahn.y,iBahn.z+sin(uZeit*1.6+iBahn.x*9.)*.03,wo.y*iBahn.y)+stelle(position,wo)*${M.toFixed(3)};
        vTeil=mod(aTeil,16.); vHeck=step(iBahn.w,0.); vHoch=position.y; vLack=iLack; vZweit=iZweit; vLicht=iLicht;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nflat varying float vTeil, vHeck; varying float vHoch; varying vec3 vLack, vZweit, vLicht;')
      .replace('#include <color_fragment>',`int t=int(vTeil+.5); vec3 glut=vec3(0.); float rau=.22, met=.12;
        if(t==0) diffuseColor.rgb=vLack; else if(t==1){ diffuseColor.rgb=vZweit; met=.35; } else if(t==2){ diffuseColor.rgb=vec3(.022,.030,.058); rau=.36; } else if(t==3){ diffuseColor.rgb=vec3(.30,.35,.44); met=.85; rau=.30; } else if(t==4){ diffuseColor.rgb=vec3(1.,.50,.09); met=.62; rau=.27; }
        else if(t==5){ diffuseColor.rgb=vLicht*.25; glut=vLicht*.62; } else if(t==6){ diffuseColor.rgb=vec3(.2); glut=mix(vec3(1.10,1.04,.92),vec3(1.05,.05,.08),vHeck); } else if(t==7){ diffuseColor.rgb=vec3(.1,0.,.01); glut=vec3(1.05,.05,.08); }
        else if(t==8){ diffuseColor.rgb=vec3(.03,.09,.15); rau=.05; met=.6; } else if(t==9){ diffuseColor.rgb=vec3(.6,.25,.02); glut=vec3(.35,.14,.01); }
        else if(t==10){ diffuseColor.rgb=vec3(.5,.4,.25); glut=vec3(.95,.70,.38)*.75; } else if(t==11){ diffuseColor.rgb=vZweit*.8; rau=.8; } else if(t==12){ diffuseColor.rgb=vec3(.70,.12,.08); rau=.8; } else if(t==13){ diffuseColor.rgb=vec3(.10,.24,.55); rau=.8; } else if(t==14){ diffuseColor.rgb=vec3(.72,.40,.26); rau=.7; } else { diffuseColor.rgb=vec3(.09,.04,.025); rau=.8; }
        if(t<4||t==8) diffuseColor.rgb*=mix(.55,1.,smoothstep(0.,.55,vHoch));`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=rau;').replace('#include <metalnessmap_fragment>','float metalnessFactor=met;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=glut;'); });
}

/** Schwebetrasse oben auf der Ringbahn: dunkle Fahrbahn, helle Borde, Leitschienen und eine dünne Lichtlinie. y: Oberkante der Brücke */
function trasse(R, y, env, mitDunst){
  const ring = (profil,farbe,o={})=>{ const m = mitDunst(new THREE.MeshStandardMaterial({ color:farbe, roughness:.35, metalness:.1, envMap:env, side:THREE.DoubleSide, ...o }), 'trasse'); return new THREE.Mesh(new THREE.LatheGeometry(profil.map(([r,h])=>new THREE.Vector2(R+r,y+h)),240), m); };
  const bord = s=>ring([[s*2.24,.02],[s*2.28,.46],[s*2.62,.46],[s*2.72,.30],[s*2.72,-.12]],'#F3EFF8'), schiene = s=>ring([[s*.80,.02],[s*.84,.24],[s*1.10,.24],[s*1.14,.02]],'#8B93AE',{ metalness:.8, roughness:.3 });
  const licht = s=>ring([[s*2.04,.075],[s*2.20,.075]],'#0E2A33',{ emissive:'#38C6CC', emissiveIntensity:.55 });
  return [ring([[-2.3,.05],[2.3,.05]],'#232A48'),bord(1),bord(-1),schiene(1),schiene(-1),licht(1),licht(-1)];
}

/** R: Radius der Ringbahn, y: Oberkante der Brücke. Liefert die Netze und update(t, auge, blick). */
export function ringmetro(R, y, env, mitDunst){
  // Jeder Wagen steht mit zwei Drehgestellen auf dem Kreis, seine Mitte liegt deshalb ein wenig weiter innen
  const wagen = [], platz = (z,mitte,art,dreh=2.6,v=1)=>wagen.push({ art, w:z*TAU/3+mitte*M/R, r:R*Math.cos(dreh*M/R), v, f:LACKE[z], x:0, z:0, d:0 });
  for(let z=0;z<3;z++){ let m = 0; platz(z,m,'kopf'); for(let i=0;i<4;i++){ platz(z,m-4.23,'balg',.9); m -= 8.46; platz(z,m,'mitte'); } platz(z,m-4.23,'balg',.9); platz(z,m-8.46,'kopf',2.6,-1); }
  const lack = stoff(env,mitDunst,false), scheibe = stoff(env,mitDunst,true), netz = (name,n,m=lack)=>{ const k = new THREE.Mesh(form(name,n),m); k.frustumCulled = false; return k; };
  const N = { kopf:netz('kopf',6), mitte:netz('mitte',12), balg:netz('balg',15), kopfGlas:netz('kopfGlas',6,scheibe), mitteGlas:netz('mitteGlas',12,scheibe), kopfFern:netz('kopfFern',6), mitteFern:netz('mitteFern',12) };
  N.kopfGlas.renderOrder = N.mitteGlas.renderOrder = 2;
  let hoechstens = 10; const da = [];
  const schreib = (name,w)=>{ const g = N[name].geometry, a = g.attributes, i = g.instanceCount++; a.iBahn.setXYZW(i,w.w,w.r,y+HOCH,w.v); a.iLack.setXYZ(i,...w.f[0]); a.iZweit.setXYZ(i,...w.f[1]); a.iLicht.setXYZ(i,...w.f[2]); };
  /** auge, blick: Kamera in Stadtkoordinaten; was hinter ihr liegt, wird nicht gezeichnet */
  function update(t, auge, blick){
    da.length = 0; for(const k in N) N[k].geometry.instanceCount = 0;
    for(const w of wagen){ const a = w.w+t*TEMPO/w.r; w.x = Math.cos(a)*w.r; w.z = Math.sin(a)*w.r; if(!auge){ w.d = 1e9; da.push(w); continue; }
      const dx = w.x-auge.x, dy = y-auge.y, dz = w.z-auge.z; w.d = dx*dx+dy*dy+dz*dz; if(blick && dx*blick.x+dy*blick.y+dz*blick.z < .2*Math.sqrt(w.d)-14) continue; da.push(w); }
    da.sort((a,b)=>a.d-b.d); let fein = 0;
    for(const w of da){ const nah = w.d<NAH*NAH && fein<hoechstens; if(w.art==='balg'){ if(nah) schreib('balg',w); continue; } if(nah){ fein++; schreib(w.art,w); schreib(w.art+'Glas',w); } else schreib(w.art+'Fern',w); }
    for(const k in N){ const g = N[k].geometry; N[k].visible = g.instanceCount>0; if(g.instanceCount) for(const f in FELDER) g.attributes[f].needsUpdate = true; }
  }
  update(0); return { netze:[...Object.values(N),...trasse(R,y,env,mitDunst)], update, quality(q){ hoechstens = { low:2, mid:6, high:10 }[q] ?? 10; } };
}
