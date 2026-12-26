// Minispiel „Parkour“ (alle gegen alle, 2–8 Spieler, Jans Liste: „Zuerst ins Ziel kommen“): Rennen über die Dächer der Neonstadt.
// Dreharme, Pendelhämmer, Stoßkolben, Doppelsprung, Trampoline, Seilrutsche, bröckelnde Platten, Schwebeplatten, Wind und Abkürzungen. Jede Runde eine neu gewürfelte Strecke.
// Wer fällt, startet am letzten Tor. Wer im Ziel ist, feiert kurz und spukt danach als Geist mit Schockkugeln.
import * as THREE from 'three';
import { Basis, klemm, hyp, winkel } from './basis.js';
import { V, rnd, pick, mat4, schild, neon, stoff, klotz } from './kulisse.js';
import { mische } from './netz.js';
import { weltBau, Sammler, rennLeiste, fensterStoff, hausGeo, kacheln } from './welt.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const INFO = {
  id:'parkour', name:'Parkour', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Über den Dächern', akzent:'#38e8c8', musik:'parkour', karten:['mond','turbo','mini'],
  regeln:'Renn über die Dächer ins Ziel. Mit einem zweiten Sprung in der Luft schaffst du die weiten Lücken.',
  tempo:8.2, sprung:8.4, schwer:22, luft:26, ausscheiden:false, finale:false, keinFall:true, tod:-1e9, neigung:0.4, sicht:66, zoom:{ start:8.2, max:18 }, flug:{ r:26, h:15, blick:0 }, staub:'#a8fff0', geist:{ text:'Schockkugel', cd:4, weit:1e9, tempo:16 },
  tasten:{}, rundenText:'Jede Runde eine neue Strecke. Je früher im Ziel, desto mehr Punkte.', eigeneTasten:[['WASD','Laufen'],['Leertaste','Springen'],['Leertaste in der Luft','Doppelsprung'],['Maus','Umschauen']], hilfe:'Laufen: WASD · Springen: Leertaste, in der Luft noch einmal · Umschauen: Maus',
  anleitung:[ { title:'Doppelsprung', text:'Drück in der Luft noch einmal Springen. Weite Lücken gehen nur so.' }, { title:'Hindernisse', text:'Über Dreharme springst du drüber. Bei Hämmern und Kolben wartest du auf die Lücke.' }, { title:'Abkürzungen', text:'Kleine Plattformen sind schneller, breite Stege sicherer.' }, { title:'Gefallen?', text:'Dann geht es am letzten Tor weiter. Danach zählt jede Sekunde.' } ],
};
const FARBEN = ['#38e8c8','#ff5fa8','#ffc845','#8f7bff'], DJ = 7.7, REST = 28, BR = 0.36, BRZ = 3;

export class Parkour extends Basis {
  constructor(o){ super(o, INFO); this.K = []; this.R = 20; this._welt(); }
  mitte(){ return { x:0, y:2, z:16, r:16 }; }
  _welt(){
    weltBau(this, { farben:['#38e8c8','#ff5fa8','#ffc845'], nebel:'#3a2a80', dichte:0.0042, himmel:{ oben:'#101050', mitte:'#5a3ab0', glut:'#ff9a7a', unten:'#2a1a60', glutH:5, wolken:'#ff8ac0', sonne:{ d:[0.35,0.2,1], r:0.12, farbe:'#ffe0a0', farbe2:'#ff5f9a', streifen:true } }, licht:{ oben:'#e8f0ff', unten:'#6a4ac0', hemi:1.55, sonne:'#fff0d8', stark:2.6, bereich:26, von:[-12,26,-8] }, stadt:{ innen:62, aussen:260, n:240, haus:['#1c1650','#2c1658'], dunst:'#5a3a9a', tief:-46, hoch:70 }, verkehr:{ r:[34,95], y:[-26,20] } });
    this.fm = fensterStoff(['#ffd79a','#7af0ff','#ff8ac8'],'#2a2060'); this.bau = null;
    this.platte = kacheln(30, klotz(1,0.5,1,0.08,0.03).translate(0,-0.5,0)); this.platte.castShadow = this.platte.receiveShadow = true; this.buehne.add(this.platte);
    this.seilM = neon('#ffc845',1.8); this.griff = Array.from({ length:8 },()=>{ const g = new THREE.Mesh(new THREE.TorusGeometry(0.3,0.06,8,20),neon('#ffffff',1.6)); g.visible = false; this.buehne.add(g); return g; });
  }
  hudBau(H){ this.leiste = rennLeiste(H); }
  statistik(){ return { getroffen:0, stuerze:0, doppel:0, siege_:0 }; }
  auszeichnungen(){ return [ { title:'Dachkönig', stat:'siege_', min:1, text:v=>`${v}× als Erster im Ziel` }, { title:'Bruchpilot', stat:'stuerze', min:3, text:v=>`${v}× abgestürzt` }, { title:'Hammermagnet', stat:'getroffen', min:3, text:v=>`${v}× vom Hindernis erwischt` }, { title:'Doppelhüpfer', stat:'doppel', min:8, text:v=>`${v} Doppelsprünge` } ]; }

  // ----- Strecke bauen -----
  _haus(x, z, w, d, h, f){ const S = this.S; this.K.push({ x, z, w, d, h }); S.kiste(x,h-0.55,z,w+0.24,0.55,d+0.24,'#d9d4ff',0.25); if(w>4){ S.kiste(x,h-0.04,z,w-0.7,0.05,d-0.7,'#5a4db4',0.2); for(let i=0;i<3;i++) for(const q of [-1,1]) S.neon(x+q*0.42,h+0.018,z+(i-1)*1.1-0.1,1.05,0.012,0.16,f,1.2,q*0.7); } this.H.push(hausGeo(x,h-0.5,z,w,d)); for(const q of [-1,1]){ S.neon(x,h-0.24,z+q*(d/2+0.13),w,0.1,0.06,f); S.neon(x+q*(w/2+0.13),h-0.24,z,0.06,0.1,d,f); } return h; }
  _steg(x, z, w, d, h, f='#ffc845'){ const S = this.S; this.K.push({ x, z, w, d, h, steg:true }); S.kiste(x,h-0.3,z,w,0.3,d,'#8a7ae0',0.05); for(const q of [-1,1]) S.neon(x+q*(w/2-0.06),h+0.015,z,0.07,0.03,d,f); }
  _weg(x, z, h, o={}){ this.W.push({ x, z, h, ...o }); }
  _bauteile(){ return {
    daecher:(z,h,f)=>{ for(const [g,dh] of [[4.6,0],[7.2,-0.9],[5.4,1.2]]){ z += g; h += dh; const x = rnd(-1.6,1.6); this._haus(x,z+3.2,6.6,6.4,h,f); if(dh){ const q = pick([-1,1])*2; this._dreh(x,z+3.2,h,2.9); this._weg(x+q,z+0.8,h); this._weg(x+q,z+3.2,h); this._weg(x+q*0.8,z+5.8,h); } else { this.S.kiste(x+pick([-1,1])*2.2,h,z+4.4,1.3,1,1.3,'#6a5ac8'); this._weg(x,z+1.4,h); this._weg(x,z+5.4,h); } z += 6.4; } return [z,h]; },
    balken:(z,h,f)=>{ this._steg(0,z+5.2,0.8,10.4,h,f); this._weg(0,z+0.6,h); this._weg(0,z+9.8,h,{ eng:1 }); z += 10.4+5.2; const x = pick([-1.5,1.5]); this._steg(x,z+4.5,0.8,9,h,f); this._weg(x,z+0.7,h); this._weg(x,z+8.4,h,{ eng:1 }); return [z+9,h]; },
    stapel:(z,h,f)=>{ let s = pick([-1,1]); for(let i=0;i<5;i++){ z += 2.5; h += i%2 ? 1.2 : 2.0; const x = s*1.9; s = -s; this.K.push({ x, z:z+1.4, w:2.3, d:2.3, h }); this.S.kiste(x,h-2.6,z+1.4,2.3,2.6,2.3,FARBEN[(i+1)%4],0.08); this.S.neon(x,h-0.12,z+0.22,2.2,0.09,0.05,'#ffffff',1.4); this.H.push(hausGeo(x,h-2.6,z+1.4,1.6,1.6)); this._weg(x,z+1.3,h); z += 2.8; } return [z,h]; },
    schweber:(z,h,f)=>{ for(let i=0;i<4;i++){ z += i ? 3.4 : 3; const k = { x:0, z:z+1.7, w:2.7, d:2.9, h, art:'schwebt', a:rnd(2.6,3.6), v:rnd(1.05,1.45)*(i%2 ? 1 : -1), p:rnd(0,6), f }; this.K.push(k); this.fl.push(k); this._weg(0,z+1.7,h,{ k }); z += 3.4; } return [z+2.8,h]; },
    trampolin:(z,h,f)=>{ this._haus(0,z+6.6,6,6,h,f); this._weg(0,z+4.4,h); const q = { x:0, z:z+7.9, r:1.35, h }; this.tramp.push(q); this.S.rohr(0,h,q.z,1.45,0.16,'#2a1c70'); this.S.glut(new THREE.TorusGeometry(1.35,0.1,8,36).rotateX(Math.PI/2),'#ff5fa8',new THREE.Matrix4().makeTranslation(0,h+0.17,q.z),2.2); this.S.glut(new THREE.CircleGeometry(1.2,32).rotateX(-Math.PI/2),'#ff9ad0',new THREE.Matrix4().makeTranslation(0,h+0.18,q.z),1.1); this._weg(0,q.z,h,{ warte:true }); z += 9.6; h += 4.6; z += 4.6; this._haus(0,z+3.4,6.4,6.8,h,f); this._weg(0,z+1.6,h); return [z+6.8,h]; },
    platten:(z,h,f)=>{ z += 1.2; for(let r=0;r<6;r++) for(let c=0;c<3;c++){ if(Math.random()<0.3 && c!==1) continue; const k = { x:(c-1)*2.25, z:z+r*2.7+1, w:2.05, d:2.05, h, art:'platte', t:-1, y:0, f }; this.K.push(k); this.fl.push(k); } for(let r=0;r<6;r++) this._weg((r%3-1)*0.6,z+r*2.7+1,h,{ platte:true }); return [z+6*2.7+0.6,h]; },
    seil:(z,h,f)=>{ const h1 = h+2, L = 27; this._haus(0,z+7,6,5,h1,f); this._weg(0,z+5.4,h1); const a = V(0,h1+2.9,z+9), b = V(0,h1-1.2,z+9+L); this.seile.push({ a, b, h:h1, L }); this.S.kiste(0,h1,a.z-0.3,0.3,3,0.3,'#e8e2ff').kiste(0,b.y-4.4,b.z+0.2,0.3,4.5,0.3,'#e8e2ff'); const g = new THREE.CylinderGeometry(0.045,0.045,a.distanceTo(b),8).rotateX(Math.PI/2); const m = new THREE.Matrix4().lookAt(a,b,V(0,1,0)); m.setPosition(a.clone().add(b).multiplyScalar(0.5)); this.S.glut(g,'#ffc845',m,1.8); this._weg(0,a.z,h1,{ seil:true }); z += 9+L; h = h1-4.2; this._haus(0,z+2.2,6.4,7,h,f); this._weg(0,z+3,h,{ nachSeil:true }); return [z+5.7,h]; },
    gabel:(z,h,f)=>{ const s = pick([-1,1]), x1 = -s*1.4, W = []; for(let i=0;i<4;i++){ const zz = z+3.4+i*4.7; this.K.push({ x:x1, z:zz, w:1.25, d:1.25, h:h+0.3 }); this.S.kiste(x1,h-0.2,zz,1.25,0.5,1.25,'#ff8ac8',0.2); this.S.neon(x1,h-0.25,zz,1,0.08,1,'#ff5fa8',2.4); W.push({ x:x1, z:zz, h:h+0.3 }); } const X = s*5.6; this._steg(s*3.2,z+1.1,6.4,2.2,h,f); this._steg(X,z+9.7,2.2,15,h,f); this._steg(s*3.2,z+18.3,6.4,2.2,h,f); this._weg(0,z+1,h); const w2 = [{ x:X, z:z+1.4, h },{ x:X, z:z+17.9, h },{ x:s*1.2, z:z+18.4, h }]; this.W.push({ wahl:[W,w2] }); return [z+19.4,h]; },
    wind:(z,h,f)=>{ const D = 19; this._steg(0,z+D/2,3.3,D,h,f); for(let i=0;i<3;i++){ const s = i%2 ? 1 : -1, zz = z+3.6+i*5.8; this.wi.push({ z:zz, s, p:i*0.9 }); this.S.kiste(s*4.6,h-1.4,zz,0.8,3.6,3.4,'#4a3cb0',0.2); this.S.glut(new THREE.TorusGeometry(1.35,0.12,8,30).rotateY(Math.PI/2),'#4fe3ff',new THREE.Matrix4().makeTranslation(s*4.15,h+0.5,zz),2); } this._weg(0,z+1,h); this._weg(0,z+D-0.6,h,{ wind:true }); return [z+D,h]; },
    huerden:(z,h,f)=>{ z += 3.8; this._haus(0,z+9,7,18,h,f); for(let i=0;i<4;i++){ const zz = z+3+i*4.1, hoch = i%2 ? 2.05 : 1.1, l = pick([-1,1]); for(const q of [-1,1]){ const hh = i%2 && q===l ? 1.1 : hoch; this.K.push({ x:q*1.75, z:zz, w:3.5, d:0.9, h:h+hh }); this.S.kiste(q*1.75,h,zz,3.5,hh,0.9,i%2 ? '#ff8ac8' : '#7ae8ff',0.1); } this._weg((i%2 ? l : 0.6)*1.7,zz-1.9,h); this._weg((i%2 ? l : 0.6)*1.7,zz,h+1.1); } this._weg(0,z+17,h); return [z+18,h]; },
    dreher:(z,h,f)=>{ for(let i=0;i<2;i++){ z += i ? 4.6 : 3.6; const q = i ? 2.2 : -2.2; this._haus(0,z+4.6,9.2,9.2,h,f); this._dreh(0,z+4.6,h,4.3); this._weg(q*0.7,z+0.5,h); this._weg(q,z+3.4,h); this._weg(q,z+5.8,h); this._weg(q*0.6,z+8.8,h); z += 9.2; } return [z,h]; },
    haemmer:(z,h,f)=>{ this._steg(0,z+10,2.5,20,h,f); for(let i=0;i<4;i++){ const zz = z+3.4+i*4.5; this.bew.push({ art:'hammer', z:zz, h, v:1.9+i*0.12, p:i*1.7 }); for(const q of [-1,1]) this.S.kiste(q*4.3,h-1.6,zz,0.42,8.1,0.42,'#f2eeff'); this.S.neon(0,h+6.4,zz,9,0.3,0.3,f,2); this._weg(0,zz-1.75,h,{ b:this.bew.at(-1) }); } this._weg(0,z+19.4,h); return [z+20,h]; },
    kolben:(z,h,f)=>{ this._steg(0,z+10.4,3,20.8,h,f); for(let i=0;i<4;i++){ const s = i%2 ? 1 : -1, zz = z+3.6+i*4.6; this.bew.push({ art:'kolben', z:zz, h, s, v:0.62, p:i*0.37 }); this.S.kiste(s*5.6,h-1.2,zz,3.4,3.6,2.9,'#4a3cb0',0.2); this.S.neon(s*3.87,h+0.6,zz,0.08,2.5,2.4,'#ff5f7a',1.6); this._weg(0,zz-1.95,h,{ b:this.bew.at(-1) }); } this._weg(0,z+20.2,h); return [z+20.8,h]; },
  }; }
  _dreh(x, z, h, r){ this.bew.push({ art:'dreh', x, z, h, r, v:(1.45+this.runde*0.15)*pick([-1,1])*(r<3 ? 1.15 : 1), p:rnd(0,3) }); this.K.push({ x, z, w:1, d:1, h:h+1.5 }); this.S.rohr(x,h,z,0.5,1.5,'#2a1c70',0.42); this.S.glut(new THREE.TorusGeometry(r+0.12,0.045,6,56).rotateX(Math.PI/2),'#ff5f7a',new THREE.Matrix4().makeTranslation(x,h+0.03,z),1.5); }
  /** Bewegte Hindernisse: Form einmal je Runde bauen, bewegt wird nur die Gruppe */
  _bewBau(b){
    const S = new Sammler(); if(b.art==='dreh') for(const q of [0,1]){ const w = q*Math.PI, x = Math.sin(w), z = Math.cos(w); S.geo(klotz(0.34,0.5,b.r-0.35,0.12,0.05),'#ff4f7a',mat4(x*(b.r+0.35)/2,0.18,z*(b.r+0.35)/2,0,w,0)); for(let i=0;i<Math.round(b.r);i++) S.neon(x*(0.9+i*0.95),0.44,z*(0.9+i*0.95),0.37,0.3,0.3,i%2 ? '#ffffff' : '#ffd23f',1.5,w); }
    if(b.art==='hammer'){ S.rohr(0,-4.6,0,0.1,4.6,'#e8e2ff').geo(new THREE.CylinderGeometry(0.72,0.72,2,28).rotateZ(Math.PI/2),'#ff4f7a',mat4(0,-5.15,0)); for(const q of [-1,1]) S.glut(new THREE.TorusGeometry(0.73,0.09,8,30).rotateY(Math.PI/2),'#ffd23f',mat4(q*0.8,-5.15,0),2.1); }
    if(b.art==='kolben'){ S.kiste(0,-0.95,0,1.1,1.9,2.4,'#ff4f7a',0.16).geo(new THREE.CylinderGeometry(0.34,0.34,4,18).rotateZ(Math.PI/2),'#e8e2ff',mat4(b.s*2.4,0,0)); for(let i=0;i<4;i++) S.neon(-b.s*0.56,0,-0.85+i*0.57,0.05,1.5,0.22,i%2 ? '#ffffff' : '#ffd23f',1.5); }
    const g = b.o = S.netz(); g.traverse(o=>o.castShadow = o.isMesh && !!o.material?.isMeshStandardMaterial); this._bewStell(b,0); this.bau.add(g);
  }
  _bewStell(b, dt){
    const t = this.t; if(b.art==='dreh'){ b.w = b.p+t*b.v; b.o.position.set(b.x,b.h+0.22,b.z); b.o.rotation.y = b.w; }
    else if(b.art==='hammer'){ b.w = 0.86*Math.sin(t*b.v+b.p); b.x = Math.sin(b.w)*5.15; b.o.position.set(0,b.h+6.4,b.z); b.o.rotation.z = b.w; }
    else { b.a = this._hub(b,t); b.x = b.s*(3.25-b.a*3.7); b.o.position.set(b.x,b.h+1.1,b.z); }
  }
  /** Kolben: 0 = eingefahren, 1 = quer über dem Steg. Kurz vor dem Stoß zittert er */
  _hub(b, t){ const u = ((t*b.v+b.p)%1+1)%1; return u<0.52 ? (u>0.4 ? Math.sin(u*180)*0.02 : 0) : u<0.6 ? (u-0.52)/0.08 : u<0.78 ? 1 : 1-(u-0.78)/0.22; }
  /** Ist der Weg an b vorbei frei, wenn man gleich losläuft? (für Bots) */
  _frei(b, von, bis){ for(let s=von;s<=bis;s+=0.07){ if(b.art==='hammer'){ if(Math.abs(Math.sin(0.86*Math.sin((this.t+s)*b.v+b.p))*5.15)<1.95) return false; } else if(this._hub(b,this.t+s)>0.3) return false; } return true; }
  _bewTreffer(p){
    if(p.zip || p.ht>this.t) return; for(const b of this.bew){ const dz = p.pos.z-b.z; if(Math.abs(dz)>4.8) continue; let x = 0, z = 0, hit = false;
      if(b.art==='dreh'){ const dx = p.pos.x-b.x, r = hyp(dx,dz); if(r<b.r+0.3 && r>0.4 && p.y<b.h+0.62 && p.y>b.h-0.8){ const c = Math.cos(b.w), s = Math.sin(b.w), q = dx*c-dz*s; if(Math.abs(q)<0.52){ hit = true; const v = Math.sign(b.v)*8.5; x = dz/r*v+dx/r*2; z = -dx/r*v+dz/r*2; } } }
      else if(b.art==='hammer'){ if(Math.abs(dz)<0.95 && Math.abs(p.pos.x-b.x)<1.35 && p.y<b.h+2.4 && p.y>b.h-1){ hit = true; x = Math.sign(Math.cos(this.t*b.v+b.p))*10.5; z = -2; } }
      else if(b.a>0.12 && Math.abs(dz)<1.5 && p.y<b.h+2 && p.y>b.h-1 && (p.pos.x-b.x)*b.s>-0.95 && Math.abs(p.pos.x)<4){ hit = true; x = -b.s*11; z = -1.5; }
      if(hit && this.stoss(p,x,z,4.6,0.55)){ p.ht = this.t+0.7; p.stats.getroffen++; p.dj = true; const o = { x:p.pos.x, y:p.y+0.9, z:p.pos.z }; this.effekt.funken(o,['#ffd23f','#ffffff','#ff4f7a'],18,{ v:5, hoch:3 }); if(p.m.human===0){ this.klang.treffer(0.5); this.ruettel(0.5); } return; } }
  }
  aufbau(){
    if(this.bau){ this.bau.traverse(o=>{ o.geometry?.dispose(); }); this.bau.removeFromParent(); } Object.assign(this,{ K:[], W:[], S:new Sammler(), H:[], fl:[], tramp:[], bew:[], seile:[], wi:[], tor:[], fertig:0, rest:null }); const T = this._bauteile();
    let l = mische(Object.keys(T)); if(this.runde>1 && this._alt){ l = [...l.filter(k=>!this._alt.includes(k)), ...l.filter(k=>this._alt.includes(k))]; } l = mische(l.slice(0,9)); this._alt = l;
    let z = -6, h = 0; this._haus(0,z+5.5,13,11,0,FARBEN[0]); z += 11; this.start_ = 0; this._weg(0,z-1,0); this.schilder ||= []; this.schilder.forEach(s=>s.removeFromParent()); this.schilder = [];
    l.forEach((k,i)=>{ const f = FARBEN[i%4]; [z,h] = T[k](z,h,f); const g = i===l.length-1 ? 0 : 1; z += pick([0.4,3.2]); const ziel = !g, w = ziel ? 13 : 7, d = ziel ? 12 : 5.4; this._haus(0,z+d/2,w,d,h,ziel ? '#ffc845' : '#ffffff'); this._weg(0,z+1.2,h); if(!ziel) this._weg(0,z+d-0.7,h); this.tor.push({ z:z+1, h, ziel });
      const S = this.S, x = ziel ? 4 : 3.1; for(const q of [-1,1]) S.kiste(q*x,h,z+1,0.36,4,0.36,'#f2eeff'); S.neon(0,h+4.05,z+1,x*2+0.4,0.22,0.22,ziel ? '#ffc845' : '#38e8c8',2.2); const t = schild(ziel ? 5 : 3,ziel ? 1.7 : 1,ziel ? 'ZIEL' : `TOR ${i+1}`,ziel ? '#ffc845' : '#38e8c8'); t.position.set(0,h+(ziel ? 5.2 : 4.8),z+1); t.rotation.y = Math.PI; this.buehne.add(t); this.schilder.push(t); z += d; });
    this.zielZ = this.tor.at(-1).z; const g = this.bau = this.S.netz(); if(this.H.length){ const m = new THREE.Mesh(mergeGeometries(this.H),this.fm); m.receiveShadow = true; g.add(m); } this.buehne.add(g); this.bew.forEach(b=>this._bewBau(b)); this.S = null; this.H = null;
  }
  platz(i, n){ return { x:((i%4)-(Math.min(4,n)-1)/2)*2.2, z:-1.6-Math.floor(i/4)*2.2, y:0, face:0 }; }
  bereitgestellt(){ for(const p of this.players) Object.assign(p,{ cp:-1, dj:false, ziel:0, zt:0, zip:null, w:0, wahl:null, tot:0, ht:0 }); this.camYaw = 0; }

  // ----- Physik -----
  _drauf(k, x, z){ return Math.abs(x-k.x)<=k.w/2+0.12 && Math.abs(z-k.z)<=k.d/2+0.12; }
  boden(x, z, p){ let h = -Infinity, u = null; const y = p ? p.y : 99; for(const k of this.K){ if(k.weg || k.h<=h || k.h>y+0.55 || !this._drauf(k,x,z)) continue; h = k.h; u = k; } if(p){ p.mit = u?.art==='schwebt' && p.am ? { x:u.vx||0, z:0 } : null; if(u?.art==='platte' && p.am && u.t<0 && this.phase==='play') u.t = 0; } return h; }
  waende(p){ for(const k of this.K){ if(k.weg || k.steg || k.art || k.h<=p.y+0.5 || Math.abs(k.z-p.pos.z)>12) continue; const dx = p.pos.x-k.x, dz = p.pos.z-k.z, ox = k.w/2+0.4-Math.abs(dx), oz = k.d/2+0.4-Math.abs(dz); if(ox<=0 || oz<=0) continue; if(ox<oz){ p.pos.x += Math.sign(dx||1)*ox; if(p.vel.x*dx<0) p.vel.x = 0; } else { p.pos.z += Math.sign(dz||1)*oz; if(p.vel.z*dz<0) p.vel.z = 0; } } }
  _lauf(p, inp, dt){
    if(p.zip) return; if(p.am) p.dj = false;
    if(inp.sprung && !p.jD && !p.am && p.luft>0.12 && !p.dj && p.stun<=0 && !p.fest && this.phase==='play'){ p.dj = true; p.vy = DJ*(this.karte?.sprung||1); p.jD = true; p.stats.doppel++; this.klang.ton(420,0.16,{ vol:0.08, zu:2 }); this.effekt.welle({ x:p.pos.x, y:p.y-0.1, z:p.pos.z },'#a8fff0',1.1,0.3); this.effekt.funken({ x:p.pos.x, y:p.y, z:p.pos.z },['#38e8c8','#ffffff'],7,{ v:2.5, hoch:1 }); }
    super._lauf(p, inp, dt);
  }
  landet(p){ for(const q of this.tramp) if(hyp(p.pos.x-q.x,p.pos.z-q.z)<q.r+0.25 && Math.abs(p.y-q.h)<0.6){ p.vy = 15.6*(this.karte?.sprung||1); p.y += 0.05; p.am = false; p.luft = 1; p.dj = false; this.klang.boing(); this.effekt.welle({ x:q.x, y:q.h+0.2, z:q.z },'#ff5fa8',2.4); } }
  immer(dt){
    for(const b of this.bew) this._bewStell(b,dt);
    for(const k of this.fl){ if(k.art==='schwebt'){ const x = Math.sin(this.t*k.v+k.p)*k.a; k.vx = dt>0 ? (x-k.x)/dt : 0; k.x = x; } else if(k.t>=0){ k.t += dt; k.weg = k.t>BR; k.y = k.weg ? Math.min(0,-(k.t-BR)*(k.t-BR)*14) : 0; if(k.t>BR+BRZ){ k.t = -1; k.weg = false; k.y = 0; } } }
    if(this.phase!=='play') return;
    for(const p of this.players){
      if(p.geist || !p.alive) continue; if(!p.ziel) this._bewTreffer(p); if(p.ziel){ this._imZiel(p,dt); continue; }
      if(p.am) for(const q of this.tramp) if(hyp(p.pos.x-q.x,p.pos.z-q.z)<q.r && Math.abs(p.y-q.h)<0.3) this.landet(p);
      if(p.zip){ const s = p.zip, q = s.s; s.v = Math.min(17,s.v+dt*13); s.d += s.v*dt; const u = klemm(s.d/q.L,0,1); p.pos.set(q.a.x+(q.b.x-q.a.x)*u,0,q.a.z+(q.b.z-q.a.z)*u); p.y = q.a.y+(q.b.y-q.a.y)*u-2.55; p.vel.set(0,0,s.v); p.vy = 0; p.am = false; p.h = -Infinity; p.face = 0; p.moving = false; if(u>=0.94){ p.zip = null; p.vel.z = 7; p.vy = 3; p.dj = false; } continue; }
      for(const q of this.seile) if(Math.abs(p.pos.x)<1.3 && p.pos.z>q.a.z-0.9 && p.pos.z<q.a.z+1.6 && p.y>q.h-1 && p.y<q.h+3){ p.zip = { s:q, d:Math.max(0,p.pos.z-q.a.z), v:6 }; this.klang.wusch(); this.klang.ton(300,0.9,{ art:'sawtooth', vol:0.03, zu:2.6 }); }
      for(const w of this.wi) if(Math.abs(p.pos.z-w.z)<1.7 && Math.abs(p.pos.x)<4 && this._weht(w)) p.vel.x -= w.s*(p.am ? 34 : 13)*dt;
      while(p.cp+1<this.tor.length && p.pos.z>this.tor[p.cp+1].z && p.am && p.y>this.tor[p.cp+1].h-0.5){ p.cp++; const t = this.tor[p.cp]; if(p.m.human===0 && !t.ziel){ this.klang.gut(); this.effekt.welle({ x:p.pos.x, y:p.y, z:p.pos.z },'#38e8c8',2.4); }
        if(t.ziel){ p.ziel = ++this.fertig; p.zt = 0; p.fest = true; p.vel.multiplyScalar(0.4); if(p.ziel===1){ this.rest = REST; p.stats.siege_++; } this.effekt.konfetti({ x:p.pos.x, y:p.y+1, z:p.pos.z },60); this.klang.gut(); this.feed(`${p.ziel}. ${p.m.name}`,p.m.color); if(p.m.human!=null) this.banner(`Platz ${p.ziel}!`,p.ziel===1 ? 'Als Erster im Ziel' : 'Geschafft',2000,'#ffe08a'); p.face = Math.PI; p.c.dance?.(); } }
      const u = p.cp<0 ? 0 : this.tor[p.cp].h; let tief = u; for(const t of this.tor) if(t.z>p.pos.z-34 && t.z<p.pos.z+34) tief = Math.min(tief,t.h); if(p.y<tief-9) this._zurueck(p);
    }
  }
  _weht(w){ return Math.sin(this.t*1.5+w.p*2)>-0.15; }
  _zurueck(p){ const t = p.cp<0 ? { z:-3, h:0 } : this.tor[p.cp]; p.stats.stuerze++; p.pos.x = ((p.i%4)-1.5)*1.2; p.pos.z = t.z+1.2; p.y = t.h+1.2; p.vy = 0; p.vel.set(0,0,0); p.am = false; p.stun = 0.35; p.dj = false; p.face = 0; p.w = p.wNr?.[p.cp+1] ?? this._wegAb(p.pos.z-0.6); p.wahl = null; this._beam(p); this.klang.ton(240,0.3,{ zu:2, vol:0.07 }); if(p.m.human===0){ this._head = null; this.camYaw = 0; this.ruettel(0.3); } }
  _wegAb(z){ let i = this.W.findIndex(w=>!w.wahl && w.z>z); return i<0 ? this.W.length-1 : i; }
  _imZiel(p, dt){
    p.zt += dt; const x = ((p.ziel-1)%4-1.5)*2, z = this.zielZ+4.5+Math.floor((p.ziel-1)/4)*2.2, k = 1-Math.exp(-dt*4); p.pos.x += (x-p.pos.x)*k; p.pos.z += (z-p.pos.z)*k; p.vel.set(0,0,0);
    if(p.zt<3) return; const l = this.players.filter(o=>!o.ziel && !o.geist); if(!l.length) return; const v = l.reduce((a,b)=>b.pos.z>a.pos.z ? b : a); p.fest = false; p.alive = false; p.weg = 0; this._werdeGeist(p); p.pos.x = p.i%2 ? 3 : -3; p.pos.z = Math.min(this.zielZ+6,v.pos.z+11); p.geist.h = v.y+4.5; p.face = Math.PI; if(p.m.human===0){ this.camYaw = Math.PI; this.camPitch = 0.35; this._head = null; }
  }
  _geist(p, dt){ const l = this.players.filter(o=>!o.ziel && !o.geist), o = l.length ? l[p.i%l.length] : null; const G = this.I.geist; G.kreis = 6; if(p.bot){ p.ai.mz ??= p.pos.z; if(o) p.ai.mz += (o.pos.z+4-p.ai.mz)*Math.min(1,dt*3); G.mitte = { x:0, z:p.ai.mz }; } else G.mitte = null; let h = 0, d = 1e9; for(const t of this.tor){ const q = Math.abs(t.z-p.pos.z); if(q<d){ d = q; h = t.h; } } G.ebene = h; super._geist(p,dt); p.pos.x = klemm(p.pos.x,-14,14); p.pos.z = klemm(p.pos.z,-12,this.zielZ+16); }
  regie(dt){ if(this.rest!=null) this.rest -= dt; const alle = this.players.every(p=>p.ziel); if(alle && this.players.some(p=>p.zt>1.2) || this.rest!=null && this.rest<=0 || this.spiel>170) this.rundeVorbei(this.players.filter(p=>p.ziel===1)); }
  _rang(){ return [...this.players].sort((a,b)=>(a.ziel||99)-(b.ziel||99) || b.pos.z-a.pos.z || a.i-b.i); }
  rundenPunkte(p){ return this.players.length-1-this._rang().indexOf(p); }
  rundeText(w){ return w[0] ? [w[0].m.name,'war zuerst im Ziel'] : ['Zeit vorbei','Niemand war im Ziel']; }
  spannung(){ return this.rest!=null ? 1 : klemm(Math.max(...this.players.map(p=>p.pos.z))/this.zielZ,0,1)*0.8; }
  statusText(me){ const r = me ? `Platz ${this._rang().indexOf(me)+1} von ${this.players.length}` : `${this.fertig} im Ziel`; return this.rest!=null ? [`${r} · Noch ${Math.max(0,Math.ceil(this.rest))} Sekunden`,!me?.ziel] : r; }

  // ----- Bots: laufen von Wegpunkt zu Wegpunkt, springen an Kanten, zweiter Sprung nach Bedarf -----
  bot(p, dt){
    const ai = p.ai; if(p.w>=this.W.length || p.stun>0) return { x:0, z:0.6 }; let W = this.W[p.w]; if(W.wahl){ if(!p.wahl) p.wahl = { l:W.wahl[Math.random()<0.5+(this.level.fehler-0.3)*0.5 ? 1 : 0], i:0 }; W = p.wahl.l[p.wahl.i]; } const wx = W.k ? W.k.x : W.x, wz = W.k ? W.k.z : W.z; let dx = wx-p.pos.x, dz = wz-p.pos.z; const d = hyp(dx,dz);
    if((p.am && d<(W.eng ? 0.7 : 0.85) && Math.abs(p.y-W.h)<0.8) || dz<-1.6 && p.am && !p.wahl || W.seil && p.zip || W.warte && p.vy>9){ if(p.wahl){ if(++p.wahl.i>=p.wahl.l.length){ p.wahl = null; p.w++; } } else p.w++; ai.fehl = Math.random()<this.level.fehler*0.13; ai.j2 = false; return { x:d ? dx/d : 0, z:d ? dz/d : 1 }; }
    // Hindernisse: vor Hammer und Kolben auf die Lücke warten, über den Dreharm springen
    const V0 = this.W[p.w-1]; if(V0?.b && !p.wahl && p.am && p.pos.z<V0.b.z-0.9 && !ai.fehl){ if(!this._frei(V0.b,0.1,(V0.b.z+1.4-p.pos.z)/7.4)) return { x:klemm(-p.pos.x*0.6,-0.5,0.5), z:V0.b.z-1.6<p.pos.z ? -0.35 : 0 }; }
    if(p.am && !p.jD && !ai.fehl) for(const b of this.bew) if(b.art==='dreh'){ const ax = p.pos.x-b.x, az = p.pos.z-b.z, r = hyp(ax,az); if(r<b.r+0.7){ let w = (Math.atan2(ax,az)-b.w)*Math.sign(b.v); w -= Math.floor(w/Math.PI)*Math.PI; const zeit = w/Math.abs(b.v); if(zeit<0.24+this.level.reflex*0.05) return { x:dx/(d||1), z:dz/(d||1), sprung:true }; } }
    const l = d||1; let x = dx/l, z = dz/l, sprung = false; if(d<0.7 && !W.warte) { x *= d/0.7; z *= d/0.7; }
    if(p.am){ const vor = this._sicht(p.pos.x+x*0.75,p.pos.z+z*0.75,p.y); const kante = vor===-Infinity, stufe = this._stufe(p.pos.x+x*1.35,p.pos.z+z*1.35,p.y); if(W.k && kante){ const q = W.k, zeit = 0.45, kommt = Math.abs(q.x+(q.vx||0)*zeit-p.pos.x); if(kommt>1.5){ return { x:klemm((q.x-p.pos.x)*0.15,-0.4,0.4), z:0 }; } } if(kante || stufe) sprung = !p.jD; }
    else if(p.vy<(W.h>p.y+0.4 ? 1.2 : -2.5) && !p.dj && !p.jD && !ai.fehl && this._sicht(p.pos.x,p.pos.z+0.5,p.y)===-Infinity || !p.am && !p.dj && !p.jD && p.vy<1 && W.h>p.y+0.1 && !ai.fehl) sprung = true;
    for(const w of this.wi) if(Math.abs(p.pos.z-w.z)<1.9 && this._weht(w)) x = klemm(x+w.s*0.6,-1,1);
    return { x, z, sprung };
  }
  _sicht(x, z, y){ let h = -Infinity; for(const k of this.K) if(!k.weg && k.h>h && k.h<y+0.6 && k.h>y-3.5 && this._drauf(k,x,z)) h = k.h; return h; }
  _stufe(x, z, y){ return this.K.some(k=>!k.weg && !k.steg && k.h>y+0.5 && k.h<y+3 && this._drauf(k,x,z)); }

  // ----- Anzeige -----
  figur(p){ if(p.zip){ p.ring.visible = false; const J = p.J; if(J) for(const n of ['ArmL','ArmR']) if(J[n]) J[n].rotation.x = -3; } else if(p.dj && !p.am && p.vy>-1){ p.salto = (p.salto||0)+0.3; p.body.rotation.x += Math.min(6.28,p.salto); if(p.salto>6.28) p.salto = 6.28; } else p.salto = 0; }
  optik(dt){
    this.weltTick(dt); const me = this._me() || this._rang()[0], z = me ? me.pos.z : 0, M = this._M ||= new THREE.Matrix4(), P = this._P ||= V(), Q = this._Q ||= new THREE.Quaternion(), S = this._S ||= V(), c = this._c ||= new THREE.Color(); this.ferne.position.z += (z-this.ferne.position.z)*Math.min(1,dt*2); this.himmel.position.z = z; const y = me ? me.y : 0; this.L.sonne.position.set(-12,y+26,z-8); this.L.sonne.target.position.set(0,y,z+5);
    for(let i=0;i<30;i++){ const k = this.fl[i]; if(!k){ this.platte.setMatrixAt(i,M.makeScale(0,0,0)); continue; } const b = k.art==='platte' && k.t>=0 && !k.weg, s = k.art==='platte' && k.t>BR+BRZ-0.3 ? 0.01 : 1; this.platte.setMatrixAt(i,M.compose(P.set(k.x+(b ? Math.sin(this.t*70+i)*0.05 : 0),k.h+(k.y||0),k.z),Q,S.set(k.w*s,1,k.d*s))); this.platte.setColorAt(i,c.set(b ? '#ff5a5a' : k.art==='platte' ? '#ffd890' : '#7af0e0')); } this.platte.instanceMatrix.needsUpdate = this.platte.instanceColor.needsUpdate = true;
    this.griff.forEach((g,i)=>{ const p = this.players[i]; g.visible = !!p?.zip; if(p?.zip) g.position.set(p.pos.x,p.y+2.75,p.pos.z); });
    for(const w of this.wi) if(this._weht(w) && Math.random()<dt*40 && Math.abs(w.z-z)<40){ const h = this._sicht(0,w.z,99) ; this.effekt.hauch({ x:w.s*4, y:(this.W.find(q=>q.wind && Math.abs(q.z-w.z)<20)?.h ?? 0)+rnd(0,1.8), z:w.z+rnd(-1.3,1.3) },'#c8f6ff',1,{ vx:-w.s*13, v:0, hoch:0, gross:0.35, leben:0.5, add:0.7, streu:0 }); }
    if(me?.zip && Math.random()<0.6) this.effekt.funken({ x:me.pos.x, y:me.y+2.7, z:me.pos.z },['#ffc845','#ffffff'],2,{ v:2, hoch:1 });
    this.leiste?.setze(this.players,p=>p.ziel ? 1 : p.geist ? 1 : p.pos.z/this.zielZ);
  }
  kameraGrenze(){}
}
