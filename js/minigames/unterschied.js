// Minispiel „Finde den Unterschied“ (zwei Teams, 2–8 Spieler, Jans Liste): Zwei Bilder, das Team sucht gemeinsam. Wer zuerst alle Fehler findet, gewinnt.
// Die Bilder werden jede Runde neu gewürfelt und gemalt. Beide Teams suchen dieselben Fehler, sehen aber nur die eigenen Kreise.
import * as THREE from 'three';
import { klemm, hyp } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { V, rnd, pick, TAU, neon, stoff, klotz, schild, mat4, leinwand, rr } from './kulisse.js';
import { mische } from './netz.js';
import { weltBau, Sammler } from './welt.js';
import { mitTeams, leibchen, TEAM } from './teams.js';

export const INFO = {
  id:'unterschied', name:'Finde den Unterschied', kategorie:'2 gegen 2', spieler:[2,8], ort:'Leinwandkino', akzent:'#ffd86a', musik:'unterschied', runden:3,
  regeln:'Findet alle Unterschiede zwischen den beiden Bildern, bevor es das andere Team schafft.',
  handy:{ stick:false, t:[] }, springen:false, geist:null, stupsen:false, freieMaus:true, tod:-1e9, keinFall:true, flug:{ r:22, h:9, blick:5 },
  hilfe:'Klick auf einen Unterschied, egal in welchem Bild. Falsch geklickt: kurze Pause!', rundenText:'Jede Runde ein neues Bild mit einem Fehler mehr.', eigeneTasten:[['Maus','Zeigen'],['Linksklick','Unterschied anklicken'],['Pfeile + Enter','Spieler 2']],
  anleitung:[ { title:'Vergleichen', text:'Links und rechts hängt fast dasselbe Bild.' }, { title:'Anklicken', text:'Klick auf jeden Unterschied. Teilt euch das Bild auf!' }, { title:'Nicht raten', text:'Ein falscher Klick sperrt dich zwei Sekunden.' } ],
  css:`.mg.bs.unterschied .mg-chips,.mg.bs.unterschied .bs-feed,.mg.bs.unterschied .mg-title{display:none} .mg.bs.unterschied .mg-top{flex-direction:row;justify-content:center;gap:18px}`,
};
const PX = 1200, PY = 860, BB = 10.6, BH = BB*PY/PX, BX = [-5.65,5.65], BY = 6.1, BZ = -3, ZEIT = 90, SPERR = 2;
const FB = ['#ff5a6a','#ffb02e','#ffe04a','#4fd87a','#4fb8ff','#a07aff','#ff8ad0','#ffffff'];
const kr = (g,x,y,r,f)=>{ g.fillStyle = f; g.beginPath(); g.arc(x,y,r,0,TAU); g.fill(); }, re = (g,x,y,w,h,r,f)=>{ g.fillStyle = f; rr(g,x,y,w,h,r); g.fill(); }, vi = (g,f,...p)=>{ g.fillStyle = f; g.beginPath(); p.forEach(([x,y],i)=>g[i ? 'lineTo' : 'moveTo'](x,y)); g.closePath(); g.fill(); };
// Alle Dinge um (0,0) in etwa 100 × 100 groß; f = Farbe, n = Stückzahl eines Details
const DING = {
  ballon:(g,f,n)=>{ g.strokeStyle = '#ffffffaa'; g.lineWidth = 3; g.beginPath(); g.moveTo(0,20); g.quadraticCurveTo(12,40,0,62); g.stroke(); g.fillStyle = f; g.beginPath(); g.ellipse(0,-14,29,36,0,0,TAU); g.fill(); for(let i=0;i<n;i++){ g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(-26+i*3,-30+i*15,52-i*6,6); } },
  eule:(g,f,n)=>{ g.fillStyle = f; g.beginPath(); g.ellipse(0,6,33,40,0,0,TAU); g.fill(); vi(g,f,[-30,-20],[-26,-50],[-6,-30]); vi(g,f,[30,-20],[26,-50],[6,-30]); g.fillStyle = '#fff4dc'; g.beginPath(); g.ellipse(0,20,20,24,0,0,TAU); g.fill(); for(const q of [-1,1]){ kr(g,q*14,-12,13,'#fff'); kr(g,q*13,-11,6,'#1a1440'); } vi(g,'#ffb02e',[-5,-4],[5,-4],[0,7]); g.strokeStyle = '#c8a070'; g.lineWidth = 3; for(let i=0;i<n;i++){ g.beginPath(); g.arc(0,8+i*9,9,0.3,Math.PI-0.3); g.stroke(); } },
  haus:(g,f,n)=>{ re(g,-34,-20,68,72,5,f); vi(g,'#5a3a8a',[-42,-18],[0,-52],[42,-18]); re(g,-10,20,20,32,4,'#3a2460'); for(let i=0;i<n;i++) re(g,-27+(i%2)*36,-10+Math.floor(i/2)*24,18,17,3,'#ffe88a'); },
  turm:(g,f,n)=>{ re(g,-20,-50,40,102,6,f); g.fillStyle = '#1c1450'; g.fillRect(-4,-66,8,18); kr(g,0,-68,6,'#ff5a6a'); for(let i=0;i<n;i++) re(g,-13,-40+i*18,26,10,2,'#ffe88a'); },
  baum:(g,f,n)=>{ re(g,-7,14,14,38,4,'#8a5a3a'); kr(g,0,-14,31,f); kr(g,-20,4,20,f); kr(g,20,4,20,f); for(let i=0;i<n;i++) kr(g,[-14,12,0,22][i],[-18,-24,4,6][i],6,'#ff5a6a'); },
  auto:(g,f,n)=>{ re(g,-46,-4,92,28,12,f); g.fillStyle = f; g.beginPath(); g.moveTo(-28,0); g.lineTo(-16,-24); g.lineTo(20,-24); g.lineTo(34,0); g.fill(); re(g,-14,-19,15,15,3,'#bfeaff'); if(n>1) re(g,5,-19,15,15,3,'#bfeaff'); for(const x of [-25,25]){ kr(g,x,25,12,'#1a1440'); kr(g,x,25,5,'#dfe6ff'); } },
  rakete:(g,f,n)=>{ g.fillStyle = f; g.beginPath(); g.moveTo(0,-54); g.quadraticCurveTo(26,-20,20,28); g.lineTo(-20,28); g.quadraticCurveTo(-26,-20,0,-54); g.fill(); vi(g,'#5a3ad0',[-20,8],[-36,38],[-18,28]); vi(g,'#5a3ad0',[20,8],[36,38],[18,28]); for(let i=0;i<n;i++) kr(g,0,-20+i*19,8,'#bfeaff'); vi(g,'#ffb02e',[-12,30],[12,30],[0,58]); },
  ufo:(g,f,n)=>{ g.fillStyle = '#bfeaff'; g.beginPath(); g.arc(0,-4,22,Math.PI,0); g.fill(); g.fillStyle = f; g.beginPath(); g.ellipse(0,4,48,16,0,0,TAU); g.fill(); for(let i=0;i<n;i++) kr(g,(i-(n-1)/2)*20,6,5,'#ffe04a'); },
  stern:(g,f,n)=>{ g.fillStyle = f; g.beginPath(); for(let i=0;i<(n+3)*2;i++){ const a = i/(n+3)*Math.PI-Math.PI/2, r = i%2 ? 15 : 34; g[i ? 'lineTo' : 'moveTo'](Math.cos(a)*r,Math.sin(a)*r); } g.closePath(); g.fill(); },
  wolke:(g,f,n)=>{ g.globalAlpha = 0.92; kr(g,-24,6,19,'#fff'); kr(g,2,-6,26,'#fff'); kr(g,27,6,18,'#fff'); re(g,-40,6,82,20,10,'#fff'); g.globalAlpha = 1; for(let i=0;i<n;i++) re(g,-24+i*20,32,5,14,2,f); },
  blume:(g,f,n)=>{ re(g,-3,4,6,46,2,'#3fae5a'); for(let i=0;i<n+3;i++){ const a = i/(n+3)*TAU; kr(g,Math.cos(a)*16,-10+Math.sin(a)*16,10.5,f); } kr(g,0,-10,10,'#ffe04a'); },
  laterne:(g,f,n)=>{ re(g,-4,-28,8,80,3,'#26305e'); re(g,-24,-34,48,8,3,'#26305e'); for(let i=0;i<Math.min(2,n);i++) kr(g,i ? 20 : -20,-16,11,f); re(g,-13,46,26,8,3,'#26305e'); },
  roboter:(g,f,n)=>{ re(g,-24,-8,48,42,9,f); re(g,-19,-44,38,32,8,f); for(const q of [-1,1]){ kr(g,q*9,-29,6,'#1a1440'); re(g,q*33-6,-4,12,30,6,'#c8d0ff'); re(g,q*12-6,34,12,18,4,'#c8d0ff'); } for(let i=0;i<n;i++) kr(g,-12+i*12,12,4.5,'#ffe04a'); g.fillStyle = '#c8d0ff'; g.fillRect(-2,-56,4,12); },
  fisch:(g,f,n)=>{ g.fillStyle = f; g.beginPath(); g.ellipse(-4,0,36,22,0,0,TAU); g.fill(); vi(g,f,[26,0],[48,-20],[48,20]); kr(g,-22,-5,6,'#fff'); kr(g,-23,-5,3,'#1a1440'); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 5; for(let i=0;i<n;i++){ g.beginPath(); g.moveTo(-6+i*11,-16); g.lineTo(-6+i*11,16); g.stroke(); } },
};
const OBEN = ['ballon','rakete','ufo','stern','wolke','eule'], UNTEN = ['haus','turm','baum','auto','blume','laterne','roboter','fisch','eule'], GRUND = [['#1a1a6a','#7a4ad0','#ff9ac8','#2f8a6a'],['#0e3a7a','#3fa0e8','#c8f0ff','#e8c070'],['#2a0e4a','#a03a8a','#ffb070','#4a3a8a']];

export class SpotDiff extends mitTeams(Schiene) {
  constructor(o){ super(o, INFO); this.R = 14; this.dinge = []; this.feh = []; this._welt(); }
  mitte(){ return { x:0, y:4, z:0, r:13 }; }
  _welt(){
    weltBau(this, { farben:['#ffd86a',TEAM[0].f,TEAM[1].f], nebel:'#241a5e', himmel:{ oben:'#0c0a38', mitte:'#38288e', glut:'#ffb87a', unten:'#1a124a' }, licht:{ oben:'#f4eeff', unten:'#5a40b8', hemi:1.6, stark:2, von:[-8,22,16], bereich:18 }, stadt:{ innen:80 } });
    const S = new Sammler(); S.kiste(0,-1.4,1.5,27,1.4,14,'#4a38a8',0.8).kiste(0,-2.8,1.5,22,1.4,10,'#2c2270',0.8).neon(0,-0.25,8.55,26,0.14,0.08,'#ffd86a'); for(const x of BX){ S.kiste(x,BY-BH/2-0.4,BZ-0.45,BB+0.8,BH+0.8,0.6,'#2a2068',0.2); for(const q of [-1,1]) S.neon(x,BY+q*(BH/2+0.22),BZ-0.1,BB+0.5,0.1,0.1,'#ffd86a',1.6).neon(x+q*(BB/2+0.22),BY,BZ-0.1,0.1,BH+0.5,0.1,'#ffd86a',1.6); for(const q of [-1,1]) S.kiste(x+q*3.4,0,BZ-0.4,0.5,BY-BH/2,0.4,'#5a48c0'); } this.world.add(S.netz());
    this.tafeln = BX.map((x,i)=>{ const t = leinwand(PX,PY,()=>{}), m = new THREE.Mesh(new THREE.PlaneGeometry(BB,BH),new THREE.MeshBasicMaterial({ map:t, toneMapped:false })); m.position.set(x,BY,BZ-0.08); m.userData.t = t; this.world.add(m); return m; }); this.zeiger = new THREE.Mesh(new THREE.RingGeometry(0.3,0.36,36),neon('#ffffff',1.6,{ depthTest:false, transparent:true })); this.zeiger2 = this.zeiger.clone(); this.zeiger2.material = neon('#ffffff',1.6,{ depthTest:false, transparent:true }); this.buehne.add(this.zeiger,this.zeiger2);
  }
  statistik(){ return { gef:0, falsch:0 }; }
  auszeichnungen(){ return [ { title:'Luchs', stat:'gef', min:3, text:v=>`${v} Unterschiede gefunden` }, { title:'Klickfinger', stat:'falsch', min:3, text:v=>`${v} falsche Klicks` } ]; }
  aufbau(){
    const D = this.dinge = [], add = (typ,x,y,s)=>D.push({ typ, x, y, s, f:Math.floor(rnd(0,FB.length)), n:Math.floor(rnd(1,4)), fl:Math.random()<0.5, r:OBEN.includes(typ) ? rnd(-0.25,0.25) : 0 }); let lt = '';
    for(let r=0;r<2;r++) for(let i=0;i<6;i++){ let t; do t = pick(OBEN); while(t===lt); lt = t; add(t,115+i*194+rnd(-34,34)+(r ? 40 : 0)*(i<5 ? 1 : 0),108+r*168+rnd(-26,26),rnd(1.05,1.4)); } for(let i=0;i<7;i++){ let t; do t = pick(UNTEN); while(t===lt); lt = t; add(t,95+i*168+rnd(-20,20),500+rnd(-14,14),rnd(1.25,1.6)); } for(let i=0;i<7;i++){ let t; do t = pick(UNTEN); while(t===lt); lt = t; add(t,100+i*166+rnd(-20,20),715+rnd(-18,18),rnd(1.35,1.75)); }
    const N = this.zahl_ = 5+this.runde, ix = mische(D.map((_,i)=>i)).slice(0,N); this.feh = ix.map((i,k)=>{ const d = D[i], a = { ...d }, art = ['weg','farbe','zahl','dreh','gross','farbe','weg','zahl'][k%8]; let w = art; if(w==='dreh' && !['auto','fisch','rakete','eule','haus','ballon','turm'].includes(d.typ)) w = 'farbe'; if(d.typ==='wolke' && w==='farbe') w = 'zahl'; if(w==='weg') a.weg = true; else if(w==='farbe') a.f = (d.f+2+Math.floor(rnd(0,4)))%FB.length; else if(w==='zahl') a.n = d.n>=3 ? 1 : d.n+(d.n===1 ? 2 : -1); else if(w==='dreh'){ if(['auto','fisch'].includes(d.typ)) a.fl = !d.fl; else a.r = d.r+Math.PI; } else a.s = d.s*0.6; return { i, a, w:[null,null], bot:[0,0] }; }); if(D.some(d=>d.typ==='turm'));
    this.seite = Math.random()<0.5 ? 0 : 1; this.neuBild = true; this.zg_ = GRUND[(this.runde-1)%3];
  }
  teamPlatz(t, k, von){ const b = Math.min(1.9,9/von); return { x:(t ? 1 : -1)*(1.6+k*b), z:3.4, y:0, face:Math.PI }; }
  teamBereit(){ for(const p of this.players){ Object.assign(p,{ sperr:0, cx:p.team ? 2 : -2, cy:BY, botT:rnd(5,9) }); leibchen(p); } }
  _treff(x, y){ const t = this.strahl(x,y,this.tafeln); if(!t) return null; const i = this.tafeln.indexOf(t.object); return [Math.round(t.uv.x*PX), Math.round((1-t.uv.y)*PY), i]; }
  klick(x, y){ const p = this._me(); if(!p) return; const q = this._treff(x,y); if(q) this._tipp(p,q); }
  _tipp(p, q){ if(p.sperr>0) return; this.will(p,`k${q[0]},${q[1]},${q[2]}`); }
  druck(p, a){ if(a===0 && (this.zweiMenschen())){ _v.set(p.cx,p.cy,BZ-0.08).project(this._cam); const q = this._treff(_v.x,_v.y); if(q) this._tipp(p,q); } }
  tat(p, w){
    const m = /^k(\d+),(\d+),([01])$/.exec(w); if(!m || p.sperr>0) return; const x = +m[1], y = +m[2]; let b = null, bd = 1e9; for(const f of this.feh){ const d = this.dinge[f.i], e = hyp(d.x-x,d.y-y)/d.s; if(e<62 && e<bd){ bd = e; b = f; } } const t = p.team, ort = this._ort(x,y,+m[3]); if(b && b.w[t]) return;
    if(b){ b.w[t] = p; p.stats.gef++; const n = this.feh.filter(f=>f.w[t]).length; this.teamStand(t,`${n}/${this.zahl_}`); const me = this._me(); if(!me || me.team===t){ this.klang.gut(); for(const s of [0,1]) this.effekt.funken({ ...this._ort(this.dinge[b.i].x,this.dinge[b.i].y,s) },['#7cff9b','#ffffff'],12,{ v:2.5, hoch:3 }); this.neuBild = true; this.feed(`${p.m.name} hat einen gefunden`,TEAM[t].f); } else { this.klang.alarm(); this.feed(`${TEAM[t].name} hat einen gefunden`,TEAM[t].f); } p.c.cheer(); p.freu = 0.8; if(n>=this.zahl_) this.teamVorbei(t); }
    else { p.sperr = SPERR; p.stats.falsch++; if(p.m.human!=null){ this.klang.schlecht(); this.zahl(ort,'✕','#ff5a6a'); } }
  }
  _ort(x, y, s){ return { x:BX[s]+(x/PX-0.5)*BB, y:BY-(y/PY-0.5)*BH, z:BZ+0.1 }; }
  zug(p, dt){ p.sperr -= dt; p.freu = (p.freu||0)-dt; p.face = this.phase==='end' ? 0 : Math.PI; if(p.bot && this.phase==='play'){ p.botT -= dt; if(p.botT<=0){ const L = this.level; p.botT = rnd(7,15)*(1.35-L.reflex*0.6)*Math.sqrt(this.groesse[p.team]/1.6); if(Math.random()<L.fehler*0.5) this.tat(p,`k${Math.floor(rnd(50,1150))},${Math.floor(rnd(50,800))},0`); else { const o = this.feh.filter(f=>!f.w[p.team]); if(o.length){ const d = this.dinge[pick(o).i]; this.tat(p,`k${Math.round(d.x)},${Math.round(d.y)},${Math.random()<0.5 ? 0 : 1}`); } } } } }
  los(){ for(const t of [0,1]) this.teamStand(t,`0/${this.zahl_}`); }
  regie(){ if(this.spiel>=ZEIT){ const n = [0,1].map(t=>this.feh.filter(f=>f.w[t]).length); this.teamVorbei(n[0]===n[1] ? null : n[0]>n[1] ? 0 : 1); } }
  rundeText(w){ const [a,b] = super.rundeText(w); return [a, this.sieg==null ? b : `findet ${this.feh.filter(f=>f.w[this.sieg]).length} von ${this.zahl_} Unterschieden`]; }
  spannung(){ return klemm(this.spiel/ZEIT,0,1); }
  statusText(me){ return me?.sperr>0 ? ['Falsch! Kurz warten …',true] : me ? (n=>`Noch ${n} ${n===1 ? 'Unterschied' : 'Unterschiede'}`)(this.feh.filter(f=>!f.w[me.team]).length) : 'Augen auf!'; }
  _male(alle){
    const [o,m,u,b] = this.zg_, me = this._me(), mt = me?.team ?? 0; this.tafeln.forEach((T,s)=>{ const t = T.userData.t, g = t.userData.g, v = g.createLinearGradient(0,0,0,430); v.addColorStop(0,o); v.addColorStop(0.65,m); v.addColorStop(1,u); g.setTransform(1,0,0,1,0,0); g.fillStyle = v; g.fillRect(0,0,PX,PY); for(let i=0;i<46;i++) kr(g,(i*271)%PX,(i*97)%330,1.6+(i%3),'rgba(255,255,255,.6)'); g.fillStyle = 'rgba(20,14,70,.28)'; for(let i=0;i<16;i++) g.fillRect(i*78-10,400-((i*53)%90),66,120); re(g,-20,440,PX+40,PY,0,b); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0,600,PX,30); g.fillStyle = 'rgba(0,0,0,.12)'; for(let i=0;i<30;i++) g.fillRect((i*137)%PX,470+(i*61)%360,40,5);
      this.dinge.forEach((d,i)=>{ const f = this.feh.find(q=>q.i===i), a = f && s===this.seite ? f.a : d; if(!a.weg){ g.save(); g.translate(a.x,a.y); g.rotate(a.r); g.scale(a.s*(a.fl ? -1 : 1),a.s); DING[a.typ](g,FB[a.f],a.n); g.restore(); } }); for(const f of this.feh){ const d = this.dinge[f.i], w = f.w[mt]; if(!w && !alle) continue; g.strokeStyle = w ? '#7cff9b' : '#ff5a6a'; g.lineWidth = 11; g.shadowColor = '#000'; g.shadowBlur = 10; g.beginPath(); g.arc(d.x,d.y,64*Math.min(1.35,d.s),0,TAU); g.stroke(); g.shadowBlur = 0; } t.needsUpdate = true; });
  }
  vorbei(){ this.neuBild = true; }
  figur(p){ if(p.freu>0 && this.phase==='play') p.body.position.y += Math.abs(Math.sin(this.t*12))*0.3; }
  optik(dt){
    this.weltTick(dt); if(this.neuBild && this.players.length){ this.neuBild = false; this._male(this.phase==='end'); } const me = this._me(), zwei = this.zweiMenschen(); this.zeiger.visible = this.zeiger2.visible = false; if(this.phase==='play') for(const p of this.players){ if(p.m.human==null) continue; const z = p.m.human ? this.zeiger2 : this.zeiger; if(zwei){ const K = this.keys, [l,r,o,u] = p.m.human ? ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'] : ['KeyA','KeyD','KeyW','KeyS']; p.cx = klemm(p.cx+((K.has(r) ? 1 : 0)-(K.has(l) ? 1 : 0))*dt*8,-11,11); p.cy = klemm(p.cy+((K.has(o) ? 1 : 0)-(K.has(u) ? 1 : 0))*dt*8,BY-BH/2,BY+BH/2); z.visible = true; z.position.set(p.cx,p.cy,BZ+0.1); } else { const t = this.strahl(this.mouse.x,this.mouse.y,this.tafeln); if(t){ z.visible = true; z.position.copy(t.point); z.position.z += 0.1; } } z.material.color.set(p.sperr>0 ? '#ff4a5a' : '#ffffff').multiplyScalar(1.5); z.scale.setScalar(p.sperr>0 ? 0.7 : 1); }
    this.uhr(this.phase==='play' ? ZEIT-this.spiel : null,ZEIT);
  }
  kamera(dt, cam){ const e = this.phase==='end' && this.phaseT>1.6 && this.sieg!=null, a = Math.max(1,1.78/cam.aspect); this._e = zu(this._e||0,e ? 1 : 0,3,dt); const k = this._e, x = this.sieg===1 ? 3 : -3; this._fov(cam,46); cam.position.set(x*k,5.9*(1-k)+2.4*k,(13*a)*(1-k)+11*k); cam.lookAt(x*k,5.3*(1-k)+1.4*k,BZ*(1-k)+3*k); return true; }
}
const _v = new THREE.Vector3();
