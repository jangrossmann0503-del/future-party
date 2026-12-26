// Minispiel „Neon-Duell“ (1 gegen 1, 2–8 Spieler, Idee von Claude): Wer drückt schneller den richtigen Pfeil? Rot ist eine Falle. Alle Paare gleichzeitig.
// Die Reaktion misst das eigene Gerät und schickt sie mit, damit online niemand durch die Leitung verliert.
import * as THREE from 'three';
import { klemm } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { rnd, pick, TAU, neon, stoff, klotz, mat4, teil, fuege, leinwand, rr } from './kulisse.js';
import { istMensch } from './netz.js';
import { weltBau, Sammler } from './welt.js';
import { mitPaaren, DF } from './duelle.js';

export const INFO = {
  id:'duell', name:'Neon-Duell', kategorie:'1 gegen 1', spieler:[2,8], ort:'Marskolonie', akzent:'#ffd23f', musik:'duell', runden:3, abstand:22, bis:4, zeit:80,
  regeln:'Warte auf den grünen Pfeil und drück ihn schneller als dein Gegner. Rot ist eine Falle!',
  handy:{ stick:false, t:[] }, springen:false, geist:null, stupsen:false, freieMaus:true, tod:-1e9, keinFall:true, flug:{ r:26, h:8, blick:2 },
  hilfe:'WASD: den grünen Pfeil drücken · Bei Rot nichts tun', rundenText:'Jede Runde ein neuer Gegner und mehr Fallen.', eigeneTasten:[['WASD','Pfeil drücken'],['Pfeile','Spieler 2']],
  anleitung:[ { title:'Ruhig bleiben', text:'Auf der Tafel erscheint irgendwann ein Pfeil.' }, { title:'Grün: Los!', text:'Drück die passende Taste. Der Schnellere trifft.' }, { title:'Rot: Falle!', text:'Wer bei Rot oder zu früh drückt, verliert den Punkt.' } ],
  css:`.mg.bs.duell .dz{position:absolute;bottom:26px;left:50%;transform:translateX(-50%);display:grid;grid-template-columns:repeat(3,64px);gap:7px;pointer-events:auto} .mg.bs.duell .dz button{height:56px;border-radius:14px;border:2px solid rgba(255,255,255,.35);background:rgba(10,10,38,.75);color:#fff;font:900 22px Rubik,sans-serif;cursor:pointer} .mg.bs.duell .dz button:nth-child(1){grid-column:2} .mg.bs.duell .dz button:nth-child(2){grid-column:1}`,
};
const PF = ['▲','◀','▼','▶'], TA = ['W','A','S','D'], AUS = 1.3, FX = 3.6;

export class NeonDuel extends mitPaaren(Schiene) {
  constructor(o){ super(o, INFO); this.R = 18; this.weiterDanach = true; this.kugeln = []; this._welt(); }
  mitte(){ return { x:this._schau()?.x || 0, y:1.5, z:0, r:9 }; }
  paarPlatz(q, s){ return { x:(q?.x||0)+(s ? FX : -FX), z:0, y:0, face:s ? -Math.PI/2 : Math.PI/2 }; }
  _welt(){ weltBau(this, { welt:'mars', weltFarben:{ tief:-15, innen:40 }, farben:['#ffd23f',...DF], nebel:'#e89a78', himmel:{ oben:'#5a2a6a', mitte:'#d8705a', glut:'#ffd8a0', unten:'#a8503a', wolken:'#ffc8a0', sterne:0.35, sonne:{ d:[0.25,0.3,-1], r:0.09, farbe:'#fff4d8', farbe2:'#ffe0a8' } }, licht:{ oben:'#fff0e0', unten:'#b86048', hemi:1.7, sonne:'#fff0d0', stark:2.5, bereich:44, von:[-10,22,12] } }); }
  hudBau(H){ const e = document.createElement('div'); e.className = 'dz bs-klick'; [0,1,2,3].forEach(i=>{ const b = document.createElement('button'); b.textContent = PF[i]; b.addEventListener('pointerdown',ev=>{ ev.preventDefault(); const p = this._me(); if(p && this.phase==='play') this._pf(p,i); }); e.append(b); }); H.extra.append(e); this.dz = e; }
  statistik(){ return { treffer:0, falle:0, best:9999 }; }
  auszeichnungen(){ return [ { title:'Schnellste Hand', stat:'treffer', min:3, text:v=>`${v} Schüsse waren schneller` }, { title:'Nervös', stat:'falle', min:2, text:v=>`${v}× zu früh gedrückt` } ]; }
  aufbau(){
    const n = this._p.length; if(this._bn===n) return; this._bn = n; this.bau?.traverse(o=>o.geometry?.dispose()); this.bau?.removeFromParent(); const S = new Sammler();
    for(let i=0;i<n;i++){ const x = this.mitteX(i); S.kiste(x,-0.5,0,6.2,0.5,3,'#5a3aa8',0.15); for(const s of [0,1]){ const q = s ? 1 : -1, f = DF[s]; S.rohr(x+q*FX,-1.4,0,2.3,1.4,'#6a48c0',2.6,40).glut(new THREE.TorusGeometry(2.45,0.07,8,52).rotateX(Math.PI/2),f,mat4(x+q*FX,0.02,0),2.2).glut(new THREE.RingGeometry(1.0,1.12,40).rotateX(-Math.PI/2),f,mat4(x+q*FX,0.015,0),1.8).rohr(x+q*FX,-9,0,0.6,7.6,'#3a2a80'); } for(const z of [-1,1]) S.neon(x,0.03,z*1.42,4.4,0.08,0.08,'#ffd23f',2); for(let k=0;k<6;k++) S.neon(x+(k-2.5)*0.8,0.012,0,0.42,0.02,2.2,k%2 ? '#8a5ae0' : '#7a4ad0',0.9); }
    this.bau = S.netz(); this.world.add(this.bau);
  }
  paarBereit(q){ const t = leinwand(512,512,()=>{}), g = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ map:t, transparent:true, toneMapped:false }), k = new THREE.Mesh(new THREE.CylinderGeometry(1.42,1.42,0.24,48).rotateX(Math.PI/2),stoff('#2a2060')); g.add(k); const D = new Sammler(); D.kiste(0,1.5,0,1.1,0.3,0.6,'#e8ecff'); for(const s of [-1,1]) D.kiste(s*1.1,1.62,0,1.3,0.1,0.16,'#e8ecff',0.04).rohr(s*1.75,1.62,0,0.09,0.24,'#8a92c8').glut(new THREE.TorusGeometry(0.5,0.045,8,32).rotateX(Math.PI/2),'#ffd23f',mat4(s*1.75,1.84,0),2); g.add(D.netz()); for(const s of [1,-1]){ const a = new THREE.Mesh(new THREE.CircleGeometry(1.32,48),m); a.position.z = s*0.125; if(s<0) a.rotation.y = Math.PI; g.add(a); } const r = new THREE.Mesh(new THREE.TorusGeometry(1.42,0.08,10,56),neon('#ffffff',2)); g.add(r); g.position.set(q.x,3.1,0); this.rb.add(g); Object.assign(q,{ t, ring:r, tafel:g, ph:'pause', w:0.9, nr:0, zeig:'', x_:null }); q.d.forEach(a=>{ a.fall = 0; a.ant = null; a.arm = 0; if(a.p) a.p.ring.visible = false; }); }
  _neu(q){ q.ph = 'warten'; q.nr++; q.w = rnd(1.1,3.6); q.fallen = rnd(0,1)<0.22+this.runde*0.14 ? 1+(rnd(0,1)<0.3 ? 1 : 0) : 0; q.zf = q.fallen ? rnd(0.7,1.6) : 9; q.k = Math.floor(rnd(0,3.999)); q.f = Math.floor(rnd(0,3.999)); q.rot = 0; q.d.forEach(a=>{ a.ant = null; a.bz = null; }); q.xs = null; q.tG = undefined; }
  duell(q, dt, an){
    for(const a of q.d){ a.fall -= dt; a.arm -= dt; } if(!an) return;
    if(q.ph==='pause'){ q.w -= dt; if(q.w<=0) this._neu(q); return; }
    if(q.ph==='warten'){ if(q.rot>0){ q.rot -= dt; if(q.rot<=0){ q.fallen--; q.zf = q.fallen>0 ? rnd(0.5,1.1) : 9; q.f = Math.floor(rnd(0,3.999)); } } else if(q.fallen>0){ q.zf -= dt; if(q.zf<=0){ q.rot = 0.75; for(const a of q.d) if((!a.p || !istMensch(a.p.m)) && rnd(0,1)<0.05+this.level.fehler*0.12) a.falsch = rnd(0.3,0.6); } } else { q.w -= dt; if(q.w<=0){ q.ph = 'los'; q.t0 = 0; for(const a of q.d) if(!a.p || !istMensch(a.p.m)) a.bz = 0.3+this.level.denk*0.35+rnd(0,0.22); } }
      for(const s of [0,1]){ const a = q.d[s]; if(a.falsch!=null){ a.falsch -= dt; if(a.falsch<=0){ a.falsch = null; return this._zufrueh(q,s); } } } return; }
    q.t0 += dt; for(const a of q.d) if(a.bz!=null && q.t0>=a.bz){ a.ant = a.bz*1000; a.arm = 0.5; a.bz = null; }
    const [A,B] = q.d; if(A.ant!=null && B.ant!=null || q.t0>AUS){ const a = A.ant??9999, b = B.ant??9999; if(a===b){ q.ph = 'pause'; q.w = 0.9; return; } this._treffer(q,a<b ? 0 : 1,Math.min(a,b),Math.max(a,b)); }
  }
  druck(p, a){ this._pf(p,a===2 ? 0 : a===-1 ? 1 : a===3 ? 2 : a===1 ? 3 : -1); }
  _pf(p, i){ const q = p.q, a = p.a; if(i<0 || !q || q.zu || a.raus===q.nr) return; if(q.ph==='warten'){ a.raus = q.nr; this.will(p,`f${q.nr}`); } else if(q.ph==='los' && a.ant==null){ a.raus = q.nr; const ms = klemm(Math.round(performance.now()-(q.tG??performance.now()-q.t0*1000)),60,1290); this.will(p,`d${q.nr},${i===q.k ? ms : 9000}`); } }
  tat(p, w){ const q = p.q, a = p.a, m = /^([fd])(\d+)(?:,(\d+))?$/.exec(w); if(!m || !q || q.zu || +m[2]!==q.nr) return; const s = a.seite; if(m[1]==='f'){ if(q.ph==='warten' || q.ph==='los' && a.ant==null) this._zufrueh(q,s); } else if(q.ph==='los' && a.ant==null){ a.ant = +m[3]; a.arm = 0.5; if(a.ant>=9000 && p.m.human!=null) this.klang.schlecht(); } }
  _zufrueh(q, s){ const a = q.d[s]; if(a.p) a.p.stats.falle++; const me = this._me(); this.zahl({ x:a.x, y:2.9, z:0 },q.rot>0 ? 'Falle!' : 'Zu früh!','#ff8a8a'); if(me?.q===q) this.banner(s===me.a.seite ? (q.rot>0 ? 'Rot war eine Falle!' : 'Zu früh!') : 'Gegner zu früh!','',900,'#ffd23f'); this._schuss(q,1-s); }
  _treffer(q, s, z, v){ const T = t=>t>=9999 ? 'zu langsam' : t>=9000 ? 'falsche Taste' : (t/1000).toFixed(3).replace('.',',')+' s'; const [w,l] = [q.d[s],q.d[1-s]]; this.zahl({ x:w.x, y:2.9, z:0 },T(z),'#7cff9b'); this.zahl({ x:l.x, y:2.9, z:0 },T(v),'#ffb0a0'); if(z>=9000 && v>=9000){ q.ph = 'pause'; q.w = 1; return; } if(w.p) w.p.stats.treffer++; this._schuss(q,s); }
  _schuss(q, s){ q.ph = 'pause'; q.w = 1.7; const a = q.d[s], b = q.d[1-s]; a.arm = 0.7; b.fall = 1.3; const m = new THREE.Mesh(new THREE.SphereGeometry(0.2,18,12),neon(DF[s],2.8)); this.rb.add(m); this.kugeln.push({ m, x0:a.x+(s ? -0.8 : 0.8), x1:b.x, t:0, s }); this.klang.wusch(); this.klang.ton(900,0.16,{ vol:0.12, zu:0.4 }); this.punkt(q,s); if(this._me()?.q===q) this.ruettel(0.35); }
  aufraeumen(){ this.kugeln = []; }
  zug(p){ const a = p.a; if(!a) return; p.pos.x = a.x; p.pos.z = 0; p.y = 0; p.moving = false; p.vel.set(0,0,0); if(a.arm>0) p.armT = 0.2; p.face = this.phase==='end' ? (this._dreh??1)>0 ? 0 : Math.PI : a.face; }
  figur(p){ const a = p.a; if(!a) return; const f = klemm(a.fall>0 ? Math.min((1.3-a.fall)*7,a.fall*3.5) : 0,0,1); p.body.rotation.x = -f*1.35; p.body.position.y = p.y+f*0.25; if(a.arm>0 && p.J?.ArmR) p.J.ArmR.rotation.x = -1.6; }
  _male(q, z){ if(q.zeig===z) return; q.zeig = z; const g = q.t.userData.g; g.setTransform(1,0,0,1,0,0); g.clearRect(0,0,512,512); const [a,k] = [z[0],+z[1]]; const f = a==='g' ? '#1fae5a' : a==='r' ? '#c8283c' : '#1a1448'; g.fillStyle = f; g.beginPath(); g.arc(256,256,256,0,TAU); g.fill(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; if(a==='g' || a==='r'){ g.save(); g.translate(256,a==='g' ? 226 : 256); g.rotate([0,-Math.PI/2,Math.PI,Math.PI/2][k]); g.beginPath(); g.moveTo(0,-140); g.lineTo(120,0); g.lineTo(48,0); g.lineTo(48,120); g.lineTo(-48,120); g.lineTo(-48,0); g.lineTo(-120,0); g.closePath(); g.fill(); g.restore(); if(a==='g'){ g.font = '900 90px Rubik,sans-serif'; g.fillText(TA[k],256,428); } } else { g.font = '900 170px Unbounded,Rubik,sans-serif'; g.fillText(a==='w' ? '···' : '',256,236); } q.t.needsUpdate = true; q.ring.material.color.set(a==='g' ? '#4fff9a' : a==='r' ? '#ff4a5a' : '#ffffff').multiplyScalar(a==='w' ? 1.2 : 2.6); }
  optik(dt){
    this.weltTick(dt); this._dlNeu(); const mq = this._me()?.q; for(const q of this.paare){ this._male(q,q.zu ? 'n0' : q.ph==='los' ? 'g'+q.k : q.ph==='warten' ? (q.rot>0 ? 'r'+q.f : 'w0') : 'n0'); if(q.ph==='los' && q.tG===undefined){ q.tG = performance.now(); if(q===mq) this.klang.ton(1200,0.12,{ vol:0.12 }); } if(q===mq && q.rot>0 && !q.rk) this.klang.tick(0.6); q.rk = q.rot>0; const s = q.ph==='los' ? 1.18 : 1+Math.sin(this.t*2+q.i)*0.02; q.tafel.scale.setScalar(zu(q.tafel.scale.x,s,14,dt)); for(const a of q.d) if(a.rob){ const f = klemm(a.fall>0 ? Math.min((1.3-a.fall)*7,a.fall*3.5) : 0,0,1); a.rob.rotation.x = 0; a.rob.rotation.z = (a.seite ? -1 : 1)*f*1.35; a.rob.position.y = f*0.3; } }
    for(let i=this.kugeln.length-1;i>=0;i--){ const k = this.kugeln[i]; k.t += dt*4.5; k.m.position.set(k.x0+(k.x1-k.x0)*k.t,1.2,0); if(k.t>=1){ this.effekt.funken({ x:k.x1, y:1.2, z:0 },[DF[k.s],'#ffffff'],44,{ v:7, hoch:5, gross:0.26 }); this.effekt.ausbruch({ x:k.x1, y:1.1, z:0 },DF[k.s],0.8); this.klang.knall(0.45); k.m.removeFromParent(); this.kugeln.splice(i,1); } }
    this.dz?.classList.toggle('hidden',!(this.phase==='play' && !this.zweiMenschen() && matchMedia('(pointer:coarse)').matches)); this.uhr(this.phase==='play' ? INFO.zeit-this.spiel : null,INFO.zeit);
  }
  statusText(me){ return me?.q?.zu && this.phase==='play' ? 'Du schaust zu' : 'Erster mit 4 Treffern'; }
  kamera(dt, cam){ const q = this._schau(), me = this._me(); if(!q) return true; const a = Math.max(1,1.5/cam.aspect), zw = this.zweiMenschen(), g = !zw || me.q===this.players.find(p=>p.m.human===1)?.q, s = !zw && me?.q===q && me.a.seite ? -1 : 1, w = g ? 1 : 2.3; this._dreh = s; const x = g ? q.x : 0; this._cx = zu(this._cx??x,x,5,dt); this._fov(cam,44); const e = this.phase==='end' && q.sieger!=null; this._e = zu(this._e||0,e ? 1 : 0,2.4,dt); const k = this._e, wx = q.d[q.sieger??0].x; cam.position.set((this._cx-s*0.8)*(1-k)+wx*k,3.6*(1-k)+2.2*k,s*(12.6*a*w*(1-k)+6*k)); cam.lookAt(this._cx*(1-k)+wx*k,2.2*(1-k)+1.4*k,0); return true; }
}
