// Minispiel „Krone klauen“ (alle gegen alle, 2–8 Spieler, Jans Liste): Wer die Krone trägt, sammelt Punkte, alle anderen jagen ihn.
// Schlagen (Linksklick) klaut die Krone (Jan, 26.12.2026: kein Hechten mehr). Der König hat dafür eine Druckwelle. Die Goldzone wandert und zählt doppelt.
import * as THREE from 'three';
import { Basis, klemm, hyp, winkel, besteRichtung, rundGrenze, klotzBoden, klotzWand } from './basis.js';
import { V, rnd, pick, TAU, neon, stoff, plattformRund, bodenkarte } from './kulisse.js';
import { weltBau, Sammler } from './welt.js';

export const INFO = {
  id:'krone', name:'Krone klauen', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Königsterrasse', akzent:'#ffd23f', musik:'krone', karten:['turbo','mond','mini','flummi'],
  regeln:'Schnapp dir die Krone und halt sie fest. Alle anderen jagen dich!',
  tempo:7.4, sprung:8.6, schwer:22, ausscheiden:false, finale:false, keinFall:true, tod:-1e9, geist:null, neigung:0.5, sicht:64, zoom:{ start:9, max:22 }, flug:{ r:28, h:17 }, staub:'#ffe9a8',
  tasten:{ d:'Schlagen', D:'SCHLAG' }, hilfe:'Laufen: WASD · Schlagen: Linksklick · Als König: Druckwelle · Springen: Leertaste', rundenText:'Jede Sekunde mit der Krone zählt. Wer sie am längsten hatte, bekommt die meisten Punkte.',
  anleitung:[ { title:'Krone klauen', text:'Lauf nah an den König und hau ihn mit Linksklick. Dann gehört sie dir.' }, { title:'Du bist König', text:'Lauf weg! Linksklick ist jetzt eine Druckwelle, die alle wegstößt.' }, { title:'Goldzone', text:'Im goldenen Kreis zählt die Krone doppelt.' } ],
};
const R = 19, ZEIT = 60, ZR = 3.4, ZIEL = 30, CD = 0.65, WEIT = 2.3;
// Podeste: x, z, Radius, Höhe. Hohe erreicht man über die niedrigen oder über Sprungplatten.
const KARTE = [ [[0,0,3.6,1.3],[0,0,1.7,2.6],[10,0,2.4,1.4],[-10,0,2.4,1.4],[0,10.5,2.4,1.4],[0,-10.5,2.4,1.4],[8,8.4,1.5,2.7],[-8,-8.4,1.5,2.7]],
  [[-7,-5,3,1.4],[7,5,3,1.4],[-8.4,6.5,2.2,2.8],[8.4,-6.5,2.2,2.8],[-4,9.4,1.8,1.4],[4,-9.4,1.8,1.4],[0,0,2.2,1.3]],
  [[0,7.4,2.6,1.4],[6.4,-3.7,2.6,1.4],[-6.4,-3.7,2.6,1.4],[0,12.6,1.6,2.8],[10.9,-6.3,1.6,2.8],[-10.9,-6.3,1.6,2.8],[0,0,2.8,1.4],[0,-10,1.7,1.4]] ];

export class CrownGrab extends Basis {
  constructor(o){ super(o, INFO); this.R = R; this.klotze = []; this.federn = []; this._welt(); }
  _welt(){
    weltBau(this, { farben:['#ffd23f','#ff5fa8','#8a7bff'], nebel:'#3a2468', himmel:{ oben:'#1a0f4e', mitte:'#6a3aa8', glut:'#ffb04a', unten:'#2c1650', glutH:7, wolken:'#ff9ac0' }, licht:{ oben:'#fff0e0', unten:'#7a4ac0', hemi:1.5, sonne:'#ffe8c0', stark:2.5, bereich:24, von:[-14,28,10] }, stadt:{ haus:['#20144e','#301a58'], dunst:'#4e2f86' }, fans:{ r:R+4.6, y:-1.4, licht:'#ffd23f', farbe:'#4a2f86' }, feuer:true });
    const karte = bodenkarte({ grund:'#5a46b8', grund2:'#3c2f92', linie:'rgba(255,220,140,.3)', akzent:'#ffd23f', male:(g,W)=>{ const c = W/2; g.fillStyle = 'rgba(255,210,63,.9)'; for(let k=0;k<4;k++){ g.save(); g.translate(c,c); g.rotate(k*TAU/4+TAU/8); g.translate(0,-W*0.33); g.beginPath(); g.moveTo(-34,22); g.lineTo(-40,-18); g.lineTo(-18,2); g.lineTo(0,-28); g.lineTo(18,2); g.lineTo(40,-18); g.lineTo(34,22); g.closePath(); g.fill(); g.restore(); } } });
    this.platte = plattformRund(R+0.6,{ karte, licht:'#ffd23f', licht2:'#ff5fa8', rand:'#4a3aa8', dick:2, glut:0.4 }); this.world.add(this.platte);
    const zaun = new THREE.Mesh(new THREE.CylinderGeometry(R+0.62,R+0.62,1.1,72,1,true),new THREE.MeshBasicMaterial({ color:'#ffd98a', transparent:true, opacity:0.16, side:THREE.DoubleSide, depthWrite:false })); zaun.position.y = 0.55; const k = new THREE.Mesh(new THREE.TorusGeometry(R+0.62,0.06,8,110).rotateX(Math.PI/2),neon('#ffd98a',1.6)); k.position.y = 1.1; this.world.add(zaun,k);
    // Krone
    const g = this.krone = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color:'#ffc62a', emissive:'#ff9a00', emissiveIntensity:0.45, metalness:0.9, roughness:0.2, side:THREE.DoubleSide }), sh = new THREE.CylinderGeometry(0.46,0.38,0.5,40,4,true), P = sh.attributes.position; for(let i=0;i<P.count;i++) if(P.getY(i)>0.05){ const a = Math.atan2(P.getZ(i),P.getX(i)); P.setY(i,P.getY(i)+(P.getY(i)-0.05)*Math.max(0,Math.cos(a*5))*1.5); } sh.computeVertexNormals(); g.add(new THREE.Mesh(sh,gold),new THREE.Mesh(new THREE.TorusGeometry(0.385,0.06,8,36).rotateX(Math.PI/2).translate(0,-0.24,0),gold)); for(let i=0;i<5;i++){ const a = i/5*TAU, e = new THREE.Mesh(new THREE.SphereGeometry(0.075,14,10),neon(['#ff4f7a','#4fe3ff','#7cff9b'][i%3],1.7)); e.position.set(Math.cos(a)*0.48,0.62,Math.sin(a)*0.48); g.add(e); } g.traverse(o=>{ o.castShadow = true; }); this.buehne.add(g);
    this.saeule = new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.75,26,24,1,true).translate(0,13,0),new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, uniforms:{ f:{ value:new THREE.Color('#ffd23f') } }, vertexShader:'varying float h; void main(){ h=position.y/26.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader:'varying float h; uniform vec3 f; void main(){ gl_FragColor=vec4(f*.75,(1.-h)*(1.-h)*.42); }' })); this.buehne.add(this.saeule);
    this.zone = new THREE.Group(); const zr = new THREE.Mesh(new THREE.TorusGeometry(ZR,0.1,8,70).rotateX(Math.PI/2),neon('#ffd23f',2.4)), zf = new THREE.Mesh(new THREE.CircleGeometry(ZR,56).rotateX(-Math.PI/2),neon('#ffd23f',1.1,{ transparent:true, opacity:0.24, depthWrite:false })), zw = new THREE.Mesh(new THREE.CylinderGeometry(ZR,ZR,2.2,56,1,true).translate(0,1.1,0),neon('#ffd23f',1.2,{ transparent:true, opacity:0.12, depthWrite:false, side:THREE.DoubleSide })); zf.position.y = 0.03; this.zone.add(zr,zf,zw); this.buehne.add(this.zone);
  }
  statistik(){ return { hiebe:0, klau:0, zeit:0, welle:0 }; }
  auszeichnungen(){ return [ { title:'Sitzfleisch', stat:'zeit', min:10, text:v=>`${Math.round(v)} Sekunden König` }, { title:'Langfinger', stat:'klau', min:2, text:v=>`${v}× die Krone geklaut` }, { title:'Harte Faust', stat:'hiebe', min:4, text:v=>`${v} Treffer verteilt` }, { title:'Majestät, bitte Abstand', stat:'welle', min:2, text:v=>`${v} mit der Druckwelle erwischt` } ]; }
  aufbau(){
    const l = KARTE[(this.runde-1)%3]; this.klotze = l.map(([x,z,r,h])=>({ x, z, r, h })); this.bau?.traverse(o=>o.geometry?.dispose()); this.bau?.removeFromParent(); const S = new Sammler(), f = ['#ffd23f','#ff5fa8','#8adfff'];
    this.klotze.forEach((k,i)=>{ S.rohr(k.x,0,k.z,k.r+0.06,k.h-0.16,i%2 ? '#6a55cc' : '#7a4ac0',k.r-0.04,48).rohr(k.x,k.h-0.16,k.z,k.r,0.16,'#efe6ff',k.r,48).glut(new THREE.TorusGeometry(k.r+0.02,0.05,8,60).rotateX(Math.PI/2),f[i%3],new THREE.Matrix4().makeTranslation(k.x,k.h-0.2,k.z)).glut(new THREE.TorusGeometry(k.r+0.08,0.04,8,60).rotateX(Math.PI/2),f[i%3],new THREE.Matrix4().makeTranslation(k.x,0.08,k.z)).glut(new THREE.RingGeometry(k.r*0.55,k.r*0.66,48).rotateX(-Math.PI/2),f[i%3],new THREE.Matrix4().makeTranslation(k.x,k.h+0.015,k.z),1.2); });
    this.federn = [0,1,2,3].map(i=>{ const a = i/4*TAU+TAU/8+this.runde*0.12; return { x:Math.cos(a)*14.6, z:Math.sin(a)*14.6, t:0 }; }); for(const q of this.federn) S.rohr(q.x,0,q.z,1.2,0.12,'#2a1c70').glut(new THREE.TorusGeometry(1.08,0.09,8,36).rotateX(Math.PI/2),'#5dffc0',new THREE.Matrix4().makeTranslation(q.x,0.14,q.z),2.2).glut(new THREE.CircleGeometry(0.95,30).rotateX(-Math.PI/2),'#9affdc',new THREE.Matrix4().makeTranslation(q.x,0.13,q.z),1);
    this.bau = S.netz(); this.buehne.add(this.bau); this.traeger = null; const m = this.klotze.find(k=>!k.x && !k.z && k.h>2) || this.klotze.find(k=>!k.x && !k.z); this.kr = { x:0, z:0, y:m ? m.h : 0 }; this.fest_ = 0; this._zoneNeu();
  }
  _zoneNeu(){ const a = rnd(0,TAU), r = rnd(5,13); this.zo = { x:Math.cos(a)*r, z:Math.sin(a)*r, t:13 }; }
  platz(i, n){ const a = i/n*TAU+0.3; return { x:Math.cos(a)*16.4, z:Math.sin(a)*16.4, y:0 }; }
  bereitgestellt(){ for(const p of this.players) Object.assign(p,{ kz:0, hieb:0, cd:0, frei_:0 }); }
  boden(x, z, p){ return hyp(x,z)<R+0.9 ? klotzBoden(this.klotze,x,z,p.y) : -Infinity; }
  waende(p){ klotzWand(p,this.klotze); rundGrenze(p,R); }
  landet(p){ if(p.stun>0) return; for(const q of this.federn) if(hyp(p.pos.x-q.x,p.pos.z-q.z)<1.25 && p.y<0.4) return this._feder(p,q); }
  _feder(p, q){ p.vy = 12.6; p.y += 0.03; p.am = false; p.luft = 1; q.t = 0.3; this.klang.boing(); this.effekt.welle({ x:q.x, y:0.1, z:q.z },'#5dffc0',2); }
  aktion(p, inp){
    if(p.cd>0) return false; if(p===this.traeger){ p.cd = 5; this.klang.knall(0.6); this.effekt.welle({ x:p.pos.x, y:p.y, z:p.pos.z },'#ffd23f',5.4,0.5); this.effekt.ausbruch({ x:p.pos.x, y:p.y, z:p.pos.z },'#ffd23f',0.8); this.ruettel(0.45,p); for(const o of this.players){ if(o===p) continue; const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz)||1; if(d<5 && Math.abs(o.y-p.y)<2.6){ this.stoss(o,dx/d*15,dz/d*15,5,0.45); o.hieb = 0; p.stats.welle++; } } return; }
    const x = Math.sin(p.face), z = Math.cos(p.face); p.cd = CD; p.hieb = 0.26; p.armT = 0.26; p.vel.x += x*3; p.vel.z += z*3; this.klang.wusch();
  }
  /** Der Schlag trifft kurz nach dem Klick alle, die nah vor einem stehen. Trifft er den König, wechselt die Krone */
  _hieb(p){
    const x = Math.sin(p.face), z = Math.cos(p.face); this.effekt.hauch({ x:p.pos.x+x*1.1, y:p.y+1, z:p.pos.z+z*1.1 },p.m.color,3,{ gross:0.7, add:0.6, leben:0.25 }); let da = false;
    for(const o of this.players){ if(o===p) continue; const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz)||1e-3; if(d>WEIT || Math.abs(o.y-p.y)>1.7 || (dx*x+dz*z)/d<0.35 && d>0.9) continue; da = true; p.stats.hiebe++;
      this.effekt.funken({ x:o.pos.x, y:o.y+1.1, z:o.pos.z },['#ffffff','#ffd23f',p.m.color],12,{ v:5, hoch:3 }); if(o===this.traeger && this.fest_<=0){ this._nimm(p,o); continue; } if(o!==this.traeger){ this.stoss(o,dx/d*8,dz/d*8,3,0.3); o.cd = Math.max(o.cd,0.45); } if(o.m.human!=null) this.ruettel(0.4); }
    if(da) this.klang.treffer(0.45);
  }
  _nimm(p, von){
    this.traeger = p; this.fest_ = 1.3; p.cd = 1.2; p.tempoT = 1.3; p.tempoK = 1.15; if(von){ p.stats.klau++; const dx = von.pos.x-p.pos.x, dz = von.pos.z-p.pos.z, d = hyp(dx,dz)||1; this.stoss(von,dx/d*9,dz/d*9,4,0.5); von.cd = Math.max(von.cd,0.9); this.feed(`${p.m.name} klaut die Krone von ${von.m.name}`,p.m.color); if(von.m.human!=null){ this.banner('Krone weg!',p.m.name,900,'#ff9a8b'); this.klang.schlecht(); this.ruettel(0.6); } } else this.feed(`${p.m.name} hat die Krone`,p.m.color);
    this.klang.item(); this.effekt.funken({ x:p.pos.x, y:p.y+2, z:p.pos.z },['#ffd23f','#fff3b0'],26,{ v:5, hoch:6 }); if(p.m.human!=null) this.banner('Du bist König!','Lauf!',1000,'#ffd23f');
  }
  immer(dt){
    this.fest_ -= dt; for(const q of this.federn){ q.t -= dt; for(const p of this.players) if(p.am && p.y<0.3 && p.stun<=0 && hyp(p.pos.x-q.x,p.pos.z-q.z)<0.95) this._feder(p,q); }
    for(const p of this.players){ p.cd -= dt; if(p.hieb>0){ const vor = p.hieb; p.hieb -= dt; if(vor>0.18 && p.hieb<=0.18 && this.phase==='play' && p.stun<=0) this._hieb(p); } }
  }
  regie(dt){
    if(!this.traeger){ let b = null, d = 1.5; for(const p of this.players){ const e = hyp(p.pos.x-this.kr.x,p.pos.z-this.kr.z); if(e<d && Math.abs(p.y-this.kr.y)<1.6){ d = e; b = p; } } if(b) this._nimm(b,null); }
    this.zo.t -= dt; if(this.zo.t<=0) this._zoneNeu(); const T = this.traeger;
    if(T && !(T.tempoT>0.05)){ T.tempoT = 0.05; T.tempoK = 0.87; } if(T){ const dop = this._inZone(T), alt = Math.floor(T.kz); T.kz += dt*(dop ? 2 : 1); T.stats.zeit += dt; if(Math.floor(T.kz)!==alt){ if(T.m.human!=null) this.klang.muenze(Math.floor(T.kz)%8); this.zahl({ x:T.pos.x, y:T.y+3.3, z:T.pos.z },dop ? '+2' : '+1',dop ? '#fff3b0' : '#ffd23f'); } if(T.kz>=ZIEL) return this.rundeVorbei([T]); }
    for(const p of this.players) this.stand(p,Math.floor(p.kz)); if(this.spiel>=ZEIT){ const m = Math.max(...this.players.map(p=>p.kz)); this.rundeVorbei(this.players.filter(p=>p.kz===m && m>0)); }
  }
  _inZone(p){ return hyp(p.pos.x-this.zo.x,p.pos.z-this.zo.z)<ZR; }
  rundenPunkte(p){ return this.players.filter(o=>o!==p && o.kz<p.kz).length+(p.kz>=ZIEL ? 1 : 0); }
  rundeText(w){ return [w.length===1 ? w[0].m.name : 'Unentschieden', w.length===1 ? `hält die Krone ${Math.floor(w[0].kz)} Punkte lang` : 'Keiner war länger König']; }
  statusText(me){ const T = this.traeger; return !T ? 'Hol dir die Krone in der Mitte!' : T===me ? this._inZone(me) ? 'Goldzone: doppelte Punkte!' : 'Du hast die Krone. Lauf!' : `${T.m.name} hat die Krone. Hinterher!`; }
  spannung(){ return klemm(this.spiel/ZEIT,0,1); }
  bot(p, dt){
    const L = this.level, A = p.ai, T = this.traeger; A.t -= dt; if(A.t<=0){ A.t = L.denk*rnd(0.5,1.1); A.neu = true; } if(!A.neu && A.inp) return { ...A.inp, aktion:false, sprung:A.inp.sprung && !p.am }; A.neu = false; let out;
    const hind = (dx,dz)=>{ for(const k of this.klotze) if(k.h>p.y+0.5 && hyp(p.pos.x+dx*1.6-k.x,p.pos.z+dz*1.6-k.z)<k.r+0.4) return k; return null; };
    if(T===p){
      const nah = this.players.filter(o=>o!==p); const r = besteRichtung((x,z)=>{ const X = p.pos.x+x*3.4, Z = p.pos.z+z*3.4; let s = 0; for(const o of nah){ const d = hyp(o.pos.x-X,o.pos.z-Z); s -= 14/(d+0.6)*(o.y>p.y+1.5 ? 0.5 : 1); } const e = hyp(X,Z); if(e>R-3) s -= (e-R+3)*1.7; s -= hyp(X-this.zo.x,Z-this.zo.z)*0.13*L.lust; if(hind(x,z)) s -= 1.6; return s+rnd(-0.5,0.5)*L.fehler*3; });
      const eng = nah.filter(o=>hyp(o.pos.x-p.pos.x,o.pos.z-p.pos.z)<4 && Math.abs(o.y-p.y)<2).length; out = { x:r.x, z:r.z, sprung:!!hind(r.x,r.z) || Math.random()<0.05, aktion:eng>0 && p.cd<=0 && Math.random()<L.reflex*0.6 };
    } else {
      const q = T ? { x:T.pos.x+T.vel.x*0.35, z:T.pos.z+T.vel.z*0.35, y:T.y } : this.kr; let dx = q.x-p.pos.x+(p.i%3-1)*(T ? 1.2 : 0), dz = q.z-p.pos.z; const d = hyp(dx,dz)||1; dx /= d; dz /= d; const k = hind(dx,dz); let sprung = false; if(k){ if(k.h-p.y<1.75) sprung = true; else { const s = p.i%2 ? 1 : -1; [dx,dz] = [dx*0.35-dz*s,dz*0.35+dx*s]; } } if(q.y>p.y+0.7 && d<3.5) sprung = true;
      out = { x:dx, z:dz, sprung, ziel:{ x:(q.x-p.pos.x)/d, z:(q.z-p.pos.z)/d }, aktion:!!T && this.fest_<=0.1 && p.cd<=0 && d<2.5 && Math.abs(q.y-p.y)<1.7 && Math.random()<L.lust*0.55 };
    }
    A.inp = out; return out;
  }
  optik(dt){
    this.weltTick(dt); const T = this.traeger, t = this.t, g = this.krone; if(T){ const b = T.body; g.position.set(b.position.x,b.position.y+2.75*b.scale.y/1.25+Math.sin(t*6)*0.05,b.position.z); g.rotation.set(0,t*1.4,0); this.saeule.position.set(b.position.x,b.position.y,b.position.z); if(Math.random()<dt*14) this.effekt.hauch({ x:g.position.x, y:g.position.y, z:g.position.z },'#ffd23f',1,{ gross:0.35, add:1, leben:0.5 }); } else { g.position.set(this.kr.x,this.kr.y+1.4+Math.sin(t*2)*0.15,this.kr.z); g.rotation.set(0.12,t*1.2,0); this.saeule.position.set(this.kr.x,this.kr.y,this.kr.z); } g.scale.setScalar(T ? 1 : 1.5); g.visible = this.saeule.visible = this.phase!=='over'; this.saeule.material.uniforms.f.value.set(T ? T.m.color : '#ffd23f');
    const Z = this.zone, z = this.zo, s = Math.min(1,(13-z.t)*3,z.t*3); Z.position.set(z.x,0.06,z.z); Z.scale.set(Math.max(0.01,s),1,Math.max(0.01,s)); Z.children[2].material.opacity = 0.1+Math.sin(t*4)*0.04; this.uhr(this.phase==='play' ? ZEIT-this.spiel : null,ZEIT);
    const me = this._me(); if(me) this.koennen('h',this.phase==='play' ? T===me ? 'Druckwelle' : 'Schlagen' : null,1-Math.max(0,me.cd)/(T===me ? 5 : CD),'Linksklick',T===me ? '#ffd23f' : '#4fe3ff'); this.rand(me && T===me && this.phase==='play' ? 0.35+Math.sin(t*5)*0.1 : 0,'#ffc83a');
  }
  figur(p){ if(p.hieb>0){ const k = Math.sin(klemm(p.hieb/0.26,0,1)*Math.PI); p.body.rotation.x = 0.32*k; p.body.rotation.y += 0.5*k; } }
}
