// Fliegende Autos der Stadt, nach Jans Modell „Aero 07“: vier Hubrotoren, Glaskanzel, Heckflügel. Dazu Taxis mit Dachschild und Kurierwagen mit Paketen.
// Nah an der Kamera steht das feine Modell mit drehenden Rotoren, weiter weg ein sehr leichtes. Das wird in jedem Bild neu verteilt.
import * as THREE from 'three';
import modell from './flieger-modell.js';
import { uhr } from './stoffe.js';

const TAU = Math.PI*2, NAH = 140;
const lin = h=>{ const c = new THREE.Color(h); return [c.r,c.g,c.b]; };
// Lack, Zweitfarbe, Leuchten: die fünf Lackierungen der Vorlage und drei eigene
const LACKE = [['#E8F5FF','#008CA7','#13FAFF'],['#FFB629','#632725','#FFD856'],['#E2C0FF','#792AA7','#FF83DF'],['#12665C','#081D2B','#39FFBF'],['#443347','#E54412','#FF5418'],['#D8324A','#F6EEF2','#FFB04A'],['#2B5FD0','#F2F5FF','#6FE0FF'],['#F7F3F6','#E0467E','#FF7FC4']].map(l=>l.map(lin));
const TAXI = ['#FFC21A','#1B1B26','#FFE27A'].map(lin), KURIER = ['#F4F1EA','#FF7A2F','#FFB35C'].map(lin);

const roh = s=>{ const b = atob(s), a = new Uint8Array(b.length); for(let i=0;i<b.length;i++) a[i] = b.charCodeAt(i); return a.buffer; };
function form(name, plaetze){
  const m = modell[name], d = roh(m.d), n = m.n, g = new THREE.InstancedBufferGeometry();
  const ort = new Int16Array(d,0,n*3), P = new Float32Array(n*3); for(let i=0;i<n*3;i++) P[i] = ort[i]/8000;
  g.setAttribute('position', new THREE.BufferAttribute(P,3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(d,n*6,n*3),3,true)); g.setAttribute('aTeil', new THREE.BufferAttribute(new Uint8Array(d,n*9,n),1)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(roh(m.i)),1));
  felder(g, plaetze); return g;
}
const FELDER = { iOrt:4, iLage:4, iLack:3, iZweit:3, iLicht:3 };
function felder(g, n){ for(const [k,w] of Object.entries(FELDER)){ const a = new THREE.InstancedBufferAttribute(new Float32Array(n*w),w); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k,a); } g.instanceCount = 0; }

const STELLE = `attribute vec4 iOrt, iLage; attribute vec3 iLack, iZweit, iLicht;
  // iOrt: Ort und Größe, iLage: Richtung x/z, Schräglage, Sorte (0 Aero, 1 Taxi, 2 Kurier)
  vec3 kippe(vec3 p){ float c=cos(iLage.z), s=sin(iLage.z); p=vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c); return vec3(iLage.x*p.x-iLage.y*p.z,p.y,iLage.y*p.x+iLage.x*p.z); }`;

/** bahnen: [Art 0 Ring | 1..4 Prachtstraße, Radius bzw. Querlage, Start, Tempo, Höhe]; fahrt(bahn, t, ziel) liefert Ort und Richtung */
export function flieger(bahnen, fahrt, env, mitDunst){
  const n = bahnen.length;
  const wagen = bahnen.map((b,i)=>{ const z = (i*.6180339)%1, sorte = z<.11 ? 1 : z<.19 ? 2 : 0; return { b, sorte, f:sorte===1 ? TAXI : sorte===2 ? KURIER : LACKE[[0,6,1,7,2,0,5,3,4,0,6,7][i%12]], phase:z*TAU, gr:1.22+.12*((z*7)%1), x:0,y:0,z:0,vx:1,vz:0,roll:0,d:0 }; });
  const stoff = mitDunst(new THREE.MeshStandardMaterial({ roughness:.3, metalness:.3, envMap:env, envMapIntensity:1.25 }), 'flieger', s=>{
    s.vertexShader = s.vertexShader.replace('#include <common>',`#include <common>\nuniform float uZeit; attribute float aTeil; ${STELLE} varying vec3 vLack, vZweit, vLicht; flat varying float vTeil; varying float vHoch;
      vec3 dreh(vec3 p, float an){ if(an<.5) return p; float w=uZeit*19.*sign(position.x*position.z), c=cos(w), s=sin(w); return vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c); }`)
      .replace('#include <beginnormal_vertex>','float sorte=floor(aTeil/32.), rest=aTeil-sorte*32., rotor=step(15.5,rest); vTeil=rest-rotor*16.; vec3 objectNormal=kippe(dreh(normal,rotor));')
      .replace('#include <begin_vertex>','vec3 nabe=vec3(sign(position.x)*1.522,0.,sign(position.z)*1.522)*rotor; vec3 q=dreh(position-nabe,rotor)+nabe; if(sorte>.5&&abs(sorte-iLage.w)>.5) q=vec3(0.,.9,0.); vec3 transformed=iOrt.xyz+kippe(q*iOrt.w); vLack=iLack; vZweit=iZweit; vLicht=iLicht; vHoch=position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vLack, vZweit, vLicht; flat varying float vTeil; varying float vHoch;')
      .replace('#include <color_fragment>',`int t=int(vTeil+.5); vec3 glut=vec3(0.); float rau=.26, met=.15;
        if(t==0){ diffuseColor.rgb=vLack*(.80+.20*smoothstep(.5,1.2,vHoch)); glut=vLack*.09; } else if(t==1) diffuseColor.rgb=vZweit; else if(t==2){ diffuseColor.rgb=vec3(.022,.030,.060); rau=.42; } else if(t==3){ diffuseColor.rgb=vec3(.25,.31,.42); met=.8; rau=.34; } else if(t==4){ diffuseColor.rgb=vec3(1.,.42,.06); met=.55; rau=.3; }
        else if(t==5){ diffuseColor.rgb=vLicht*.1; glut=vLicht*1.15; } else if(t==6){ diffuseColor.rgb=vec3(.2); glut=vec3(1.2,1.12,.98); } else if(t==7){ diffuseColor.rgb=vec3(.1,.0,.01); glut=vec3(1.25,.05,.10); }
        else if(t==8){ diffuseColor.rgb=vec3(.06,.17,.27); met=.92; rau=.05; } else { diffuseColor.rgb=vec3(.2,.08,0.); glut=vec3(1.3,.48,.04)*(.35+.65*step(.5,fract(uZeit*1.4))); }`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=rau;').replace('#include <metalnessmap_fragment>','float metalnessFactor=met;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=glut;'); });
  const nah = new THREE.Mesh(form('nah',n), stoff), fern = new THREE.Mesh(form('fern',n), stoff);
  // Lichtspuren hinter den beiden Triebwerken und das Leuchten unter den Hubrotoren
  const spurG = new THREE.InstancedBufferGeometry(); { const P=[], U=[], I=[]; const band=(a,b,c,d,u0,u1)=>{ const o=P.length/3; P.push(...a,...b,...c,...d); U.push(u0,0,u0,1,u1,0,u1,1); I.push(o,o+1,o+2,o+2,o+1,o+3); };
    for(const z of [-1.64,1.64]){ band([-2.45,.75,z-.24],[-2.45,.75,z+.24],[-12,.75,z-.05],[-12,.75,z+.05],1,0); band([-2.45,.51,z],[-2.45,.99,z],[-12,.70,z],[-12,.80,z],1,0); }
    for(const x of [-1.522,1.522]) for(const z of [-1.522,1.522]) for(const w of [0,Math.PI/2]){ const c=Math.cos(w), s=Math.sin(w); band([x-c*.6,.52,z-s*.6],[x+c*.6,.52,z+s*.6],[x-c*.2,-.7,z-s*.2],[x+c*.2,-.7,z+s*.2],.55,0); }
    spurG.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); spurG.setAttribute('uv',new THREE.Float32BufferAttribute(U,2)); spurG.setIndex(I); felder(spurG,n); }
  const spur = new THREE.Mesh(spurG, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending,
    vertexShader:`${STELLE} varying vec2 vUv; varying vec3 vL; varying float vNah; void main(){ vUv=uv; vL=iLicht; vec4 m=modelViewMatrix*vec4(iOrt.xyz+kippe(position*iOrt.w),1.); vNah=smoothstep(420.,60.,-m.z); gl_Position=projectionMatrix*m; }`,
    fragmentShader:`varying vec2 vUv; varying vec3 vL; varying float vNah; void main(){ float q=1.-abs(vUv.y*2.-1.); gl_FragColor=vec4(vL*vUv.x*vUv.x*q*.30*vNah,1.); }` }));
  spur.renderOrder = 3;
  [nah,fern,spur].forEach(m=>m.frustumCulled=false);

  let hoechstens = 26, menge = 1; const da = [], ort = new THREE.Vector3();
  const schreib = (g,i,w)=>{ const a = g.attributes; a.iOrt.setXYZW(i,w.x,w.y,w.z,w.gr); a.iLage.setXYZW(i,w.vx,w.vz,w.roll,w.sorte); a.iLack.setXYZ(i,...w.f[0]); a.iZweit.setXYZ(i,...w.f[1]); a.iLicht.setXYZ(i,...w.f[2]); };
  /** auge, blick: Kamera in Stadtkoordinaten; was hinter ihr liegt, wird nicht gezeichnet */
  function update(t, auge, blick){
    da.length = 0; auge ||= ort;
    for(let i=0;i<n;i++){ const w = wagen[i]; if(menge<1 && (i*.6180339*3)%1>menge) continue;
      fahrt(w.b, t, w); w.y = w.b[4]+Math.sin(t*1.1+w.phase)*.35; w.roll = Math.sin(t*.7+w.phase*2)*.05+(w.b[0]<.5 ? .10*Math.sign(w.b[3]) : 0);      // schwebt leicht, legt sich in die Ringkurve
      w.d = (w.x-auge.x)**2+(w.y-auge.y)**2+(w.z-auge.z)**2;
      if(blick && (w.x-auge.x)*blick.x+(w.y-auge.y)*blick.y+(w.z-auge.z)*blick.z < .2*Math.sqrt(w.d)-16) continue; da.push(w); }
    da.sort((a,b)=>a.d-b.d);
    let a = 0, b = 0; da.forEach((w,i)=>{ if(a<hoechstens && w.d<NAH*NAH) schreib(nah.geometry,a++,w); else schreib(fern.geometry,b++,w); schreib(spurG,i,w); });
    nah.geometry.instanceCount = a; fern.geometry.instanceCount = b; spurG.instanceCount = da.length; nah.visible = a>0;
    for(const g of [nah.geometry,fern.geometry,spurG]) for(const k in FELDER) g.attributes[k].needsUpdate = true;
  }
  return { netze:[nah,fern,spur], update, quality(q){ hoechstens = { low:6, mid:14, high:26 }[q] ?? 26; menge = q==='low' ? .5 : 1; } };
}
