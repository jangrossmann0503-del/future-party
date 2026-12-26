// Minispiel „Rhythmus“ (zwei Teams, 2–8 Spieler, Jans Liste): Noten kommen auf vier Spuren angeflogen, jede Person im Team übernimmt eigene Tasten.
// Beide Teams spielen dasselbe Lied. Ein Fehler von einem bricht die Serie für alle, eine lange Serie vervielfacht die Punkte.
import * as THREE from 'three';
import { klemm, hyp } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { V, rnd, pick, TAU, neon, stoff, klotz, schild, mat4 } from './kulisse.js';
import { weltBau, Sammler, kacheln } from './welt.js';
import { mitTeams, rollenKarte, leibchen, TEAM } from './teams.js';

export const INFO = {
  id:'rhythmus', name:'Rhythmus', kategorie:'2 gegen 2', spieler:[2,8], ort:'Neonbühne', akzent:'#c78aff', musik:'rhythmus', runden:3,
  regeln:'Jeder im Team hat eigene Tasten. Drück genau dann, wenn die Note den Ring trifft.',
  handy:{ stick:false, t:[['A',-1],['S',3],['W',2],['D',1]] }, springen:false, geist:null, stupsen:false, freieMaus:true, tod:-1e9, keinFall:true, flug:{ r:24, h:12, blick:3 },
  hilfe:'Spiel deine Spuren: A, S, W, D. Welche dir gehören, steht unten.', rundenText:'Jede Runde ein schnelleres Lied. Die Punkte des Teams zählen.', eigeneTasten:[['A S W D','deine Spuren (steht unten)'],['Pfeile','Spieler 2']],
  css:'.mg.bs.rhythmus .rk{left:17%!important} @media(max-height:480px){.mg.bs.rhythmus .rk{left:12px!important}} @media(max-width:760px) and (min-height:481px){.mg.bs.rhythmus .rk{left:50%!important}}',
  anleitung:[ { title:'Deine Tasten', text:'Unten steht, welche Spuren dir gehören. Die anderen spielt dein Team.' }, { title:'Im Takt', text:'Drück, wenn die Note genau im Ring liegt.' }, { title:'Serie', text:'Trefft ihr alle nacheinander, gibt es bis zu vierfache Punkte. Ein Fehler, und sie ist weg.' } ],
};
const X = [-1.8,-0.6,0.6,1.8], TA = [-1,3,2,1], NA = ['A','S','W','D'], PF = ['←','↓','↑','→'], F = ['#4fe3ff','#7cff9b','#ffd23f','#ff6ab0'], BX = [-4.4,4.4], VOR = 2.1, LZ = 26, GUT = 0.16, PERF = 0.07, ZZ = 3.2;
const LEITER = [0,3,5,7,10,12,15,17];

export class RhythmDuel extends mitTeams(Schiene) {
  constructor(o){ super(o, INFO); this.R = 14; this.lied = []; this._welt(); }
  mitte(){ return { x:0, y:2, z:0, r:13 }; }
  _welt(){
    weltBau(this, { farben:['#c78aff',TEAM[0].f,TEAM[1].f], nebel:'#2a1660', himmel:{ oben:'#0a0630', mitte:'#3c1a8a', glut:'#ff5fd0', unten:'#180c44', wolken:'#9a5aff' }, licht:{ oben:'#efe4ff', unten:'#5a3ac0', hemi:1.4, stark:1.9, bereich:20, von:[-8,22,10] }, stadt:{ innen:75 }, feuer:true, kegel:{ stark:0.34, r:60 }, fans:{ r:21, y:-1.5, stufen:4, bogen:[[3.6,5.82]], licht:'#c78aff' } });
    const S = new Sammler(); S.kiste(0,-1.4,4.4,22,1.4,9,'#4a34a8',0.6).kiste(0,-2.8,-6,19,1.4,25,'#33237c',0.8); S.neon(0,-0.25,8.95,21,0.14,0.08,'#c78aff').neon(0,-0.25,-0.14,21,0.14,0.08,'#ff6ab0');
    for(const t of [0,1]){ const x = BX[t]; S.kiste(x,-0.5,-LZ/2+ZZ,5.2,0.5,LZ+2,'#1c1450',0.1); for(let i=0;i<4;i++) S.neon(x+X[i],0.005,-LZ/2+ZZ,1.12,0.01,LZ+1.8,i%2 ? '#2a2070' : '#241a62',1); for(let i=0;i<5;i++) S.neon(x+(i-2)*1.2,0.02,-LZ/2+ZZ,0.04,0.02,LZ+1.8,'#8a7aff',1); for(const q of [-1,1]) S.neon(x+q*2.62,0.03,-LZ/2+ZZ,0.12,0.1,LZ+2,TEAM[t].f,2); }
    for(const q of [-1,1]){ S.kiste(q*10.4,-1.4,-1,2.2,7,2.2,'#2a2070',0.2); for(let i=0;i<2;i++) S.glut(new THREE.TorusGeometry(0.78,0.07,8,36),'#c78aff',mat4(q*10.4,1.2+i*2.6,0.14),1.8).geo(new THREE.CylinderGeometry(0.7,0.55,0.12,30).rotateX(Math.PI/2),'#4a3a9a',mat4(q*10.4,1.2+i*2.6,0.14)); } this.world.add(S.netz());
    this.box = [-1,1].flatMap(q=>[0,1].map(i=>{ const m = new THREE.Mesh(new THREE.CircleGeometry(0.4,28),neon('#ff9ae8',1.5)); m.position.set(q*10.4,1.2+i*2.6,0.24); this.world.add(m); return m; }));
    this.noten = kacheln(160,klotz(1.02,0.26,0.46,0.12,0.06),new THREE.MeshStandardMaterial({ roughness:0.25, emissive:'#ffffff', emissiveIntensity:0.12 })); this.buehne.add(this.noten); this.ringe = [0,1].map(t=>X.map((x,i)=>{ const g = new THREE.Group(), r = new THREE.Mesh(new THREE.TorusGeometry(0.5,0.07,8,36).rotateX(Math.PI/2),neon(F[i],1.7)), s = schild(0.72,0.72,NA[i],F[i],{ hell:0.9 }); s.rotation.x = -Math.PI/2; s.position.y = 0.012; s.rotation.x = -Math.PI/2; g.add(r,s); g.position.set(BX[t]+x,0.06,ZZ); g.userData = { r, s, p:0 }; this.buehne.add(g); return g; }));
    this.eq = kacheln(26,new THREE.BoxGeometry(0.6,1,0.3).translate(0,0.5,0),new THREE.MeshBasicMaterial()); this.world.add(this.eq); this.serS = [0,1].map(t=>{ const s = schild(3.6,1.2,'x1',TEAM[t].f,{ hell:1 }); s.position.set(t ? 9.4 : -9.4,2,3.4); this.buehne.add(s); return s; });
  }
  statistik(){ return { perfekt:0, treffer:0, daneben:0 }; }
  auszeichnungen(){ return [ { title:'Taktgefühl', stat:'perfekt', min:6, text:v=>`${v} perfekte Noten` }, { title:'Notenfresser', stat:'treffer', min:15, text:v=>`${v} Noten getroffen` }, { title:'Falscher Film', stat:'daneben', min:5, text:v=>`${v}× daneben` } ]; }
  aufbau(){
    const b = this.bpm = [104,122,140][Math.min(2,this.runde-1)], s = this.schlag = 60/b; this.lied = []; let sp = 1, h = 0; const muster = [[0,1,2,3],[0,1,1.5,2,3],[0,0.5,1,2,2.5,3],[0,1,2,2.5,3,3.5],[0,0.5,1.5,2,3],[0,1.5,2,3]]; const T0 = 2.4, takte = Math.round(30/(4*s)); this.ende_ = T0+takte*4*s+1;
    for(let t=0;t<takte;t++){ const m = muster[Math.min(5,Math.floor(rnd(0,1.6+t/takte*2.8+this.runde*0.9)))]; for(const z of m){ sp = klemm(sp+pick([-1,1,-2,2,1,-1]),0,3); if(Math.random()<0.1) sp = Math.floor(rnd(0,4)); h = klemm(h+pick([-1,0,1,1,-1,2,-2]),0,7); this.lied.push({ t:T0+(t*4+z)*s, sp, h, z:[0,0] }); if(z===0 && t>2 && Math.random()<0.14*this.runde) this.lied.push({ t:T0+t*4*s, sp:(sp+2)%4, h:(h+2)%8, z:[0,0] }); } }
    this.lied.sort((a,b)=>a.t-b.t || a.sp-b.sp); this.pkt = [0,0]; this.serie = [0,0]; this.beat = -1; this.wackel = [0,0];
  }
  teamPlatz(t, k, von){ return { x:BX[t]+(k-(von-1)/2)*Math.min(1.7,5/von), z:6.5, y:0, face:Math.PI }; }
  /** Spuren aufteilen: zwei Leute je zwei, drei Leute 2-1-1, allein alle vier; wechselt jede Runde durch */
  teamBereit(){ for(const p of this.players){ leibchen(p); p.sp = []; p.hau = 0; } for(const t of [0,1]){ const l = this.team(t), n = l.length; if(n) for(let i=0;i<4;i++) l[(Math.floor(i*Math.min(n,4)/4)+this.runde-1)%n].sp.push(i); if(n===3){ const v = [[0,1],[2],[3]]; l.forEach((p,i)=>p.sp = v[(i+this.runde-1)%3]); } if(n>4) l.forEach((p,i)=>{ if(!p.sp.length) p.sp = [i%4]; }); } this.ringe.forEach((l,t)=>l.forEach((g,i)=>g.userData.s.userData.set(this.zweiMenschen() && this.team(t).some(p=>p.m.human===1 && p.sp.includes(i)) ? PF[i] : NA[i],F[i]))); }
  zeit(){ return this.spiel; }
  druck(p, a){ if(a===0) return; const i = TA.indexOf(a); if(i<0) return; if(!p.sp.includes(i)){ this.klang.ton(120,0.08,{ art:'square', vol:0.04 }); return; } const n = this._naechste_(p.team,i), d = n ? n.t-this.zeit() : 9; this.will(p,Math.abs(d)<=GUT ? `n${this.lied.indexOf(n)},${Math.abs(d)<=PERF ? 1 : 0}` : `x${i}`); }
  _naechste_(t, i){ let b = null; for(const n of this.lied){ if(n.sp!==i || n.z[t]) continue; if(n.t>this.zeit()+GUT) break; if(!b || Math.abs(n.t-this.zeit())<Math.abs(b.t-this.zeit())) b = n; } return b; }
  tat(p, w){
    const t = p.team; p.hau = 0.18; if(w[0]==='x'){ const i = +w[1]; if(!p.sp.includes(i)) return; this._bruch(p,i); return; } const m = /^n(\d+),([01])$/.exec(w), n = m && this.lied[+m[1]]; if(!n || n.z[t] || !p.sp.includes(n.sp) || Math.abs(n.t-this.zeit())>0.7) return; n.z[t] = 1; const per = m[2]==='1'; this.serie[t]++; const k = this._mal(t); this.pkt[t] += (per ? 100 : 60)*k; p.stats.treffer++; if(per) p.stats.perfekt++; const g = this.ringe[t][n.sp]; g.userData.p = 1; g.userData.gut = true;
    this.effekt.funken({ x:BX[t]+X[n.sp], y:0.3, z:ZZ },F[n.sp],per ? 14 : 7,{ v:3.5, hoch:5 }); this.effekt.welle({ x:BX[t]+X[n.sp], y:0.05, z:ZZ },F[n.sp],per ? 1.5 : 1,0.3); const me = this._me(); if(!me || me.team===t){ const f = 220*Math.pow(2,LEITER[n.h]/12); this.klang.ton(f,0.3,{ art:'triangle', vol:0.15 }); this.klang.ton(f*2,0.18,{ art:'square', vol:0.03 }); } if(p.m.human!=null) this.zahl({ x:BX[t]+X[n.sp], y:1.3, z:ZZ },per ? 'Perfekt' : 'Gut',per ? '#7cff9b' : '#ffffff');
  }
  _mal(t){ const s = this.serie[t]; return s>=36 ? 4 : s>=20 ? 3 : s>=8 ? 2 : 1; }
  _bruch(p, i){ const t = p.team; if(this.serie[t]>=8 && (!this._me() || this._me().team===t)){ this.klang.schlecht(); this.feed(`Serie gerissen: ${p.m.name}`,'#ff8a8a'); } this.serie[t] = 0; this.wackel[t] = 0.4; p.stats.daneben++; const g = this.ringe[t][i]; g.userData.p = 1; g.userData.gut = false; if(p.m.human!=null){ this.ruettel(0.25); this.klang.ton(100,0.12,{ art:'sawtooth', vol:0.07 }); } }
  regie(dt){
    const z = this.zeit(); for(const n of this.lied){ if(n.t>z+0.05) break; for(const t of [0,1]){ if(n.z[t] || !this.groesse[t]) continue; const p = this.team(t).find(q=>q.sp.includes(n.sp)); if(!p) continue; if(p.bot && !n['b'+t] && n.t<=z+0.02){ n['b'+t] = true; if(Math.random()>this.level.fehler*0.3+0.015) this.tat(p,`n${this.lied.indexOf(n)},${Math.random()<0.25+this.level.reflex*0.5 ? 1 : 0}`); } if(!n.z[t] && n.t<z-GUT-0.12){ n.z[t] = 2; this._bruch(p,n.sp); } } }
    for(const t of [0,1]) this.teamStand(t,this.pkt[t].toLocaleString('de-DE')); if(z>this.ende_) this.teamVorbei(this.pkt[0]===this.pkt[1] ? null : this.pkt[0]>this.pkt[1] ? 0 : 1);
  }
  zug(p, dt){ p.hau -= dt; p.face = this.phase==='end' ? 0 : Math.PI; p.moving = false; }
  rundeText(w){ const [a,b] = super.rundeText(w); return [a, this.sieg==null ? b : `rockt die Bühne: ${this.pkt[this.sieg].toLocaleString('de-DE')} Punkte`]; }
  spannung(){ return klemm(this.zeit()/this.ende_,0.1,1); }
  statusText(me){ const t = me?.team ?? 0; return `Serie ${this.serie[t]} · ${this._mal(t)}-fach`; }
  figur(p){ const J = p.J, b = this.zeit()/this.schlag; if(this.phase==='play'){ p.body.position.y += Math.abs(Math.sin(b*Math.PI))*0.12; if(J?.ArmL){ const i = p.sp[0]<2; J.ArmL.rotation.x = p.hau>0 && i ? -2.4 : -0.9; J.ArmR.rotation.x = p.hau>0 && !i ? -2.4 : -0.9; } } }
  optik(dt){
    this.weltTick(dt); const z = this.phase==='play' ? this.zeit() : 0, C = this._cc ||= new THREE.Color(), M = this._mm ||= new THREE.Matrix4(), v = (LZ-1)/VOR, me = this._me(); let k = 0; if(this.phase==='play') for(const n of this.lied){ const d = n.t-z; if(d>VOR) break; if(d<-0.35) continue; for(const t of [0,1]){ if(n.z[t]===1 || k>=160 || !this.groesse[t]) continue; const mein = !me || me.team!==t || me.sp.includes(n.sp); this.noten.setMatrixAt(k,M.makeTranslation(BX[t]+X[n.sp],0.08,ZZ-d*v)); this.noten.setColorAt(k,C.set(n.z[t]===2 ? '#555577' : F[n.sp]).multiplyScalar(mein ? 1.25 : 0.42)); k++; } } this.noten.count = k; this.noten.instanceMatrix.needsUpdate = this.noten.instanceColor.needsUpdate = true;
    const b = Math.floor(z/this.schlag), ph = z/this.schlag-b, puls = Math.max(0,1-ph*2.4); if(this.phase==='play' && b!==this.beat){ this.beat = b; if(z>0.6 && z<this.ende_-0.5){ this.klang.ton(b%4===0 ? 70 : 58,0.16,{ art:'sine', vol:b%2===0 ? 0.32 : 0.16, zu:0.5 }); if(b%2) this.klang.rausch(0.09,{ vol:0.1, f:5000, bis:1500 }); } }
    this.ringe.forEach((l,t)=>l.forEach((g,i)=>{ const u = g.userData, m = me && me.team===t && !me.sp.includes(i); u.p = Math.max(0,u.p-dt*4); u.r.material.color.set(u.p>0 ? u.gut ? '#ffffff' : '#ff3a4a' : F[i]).multiplyScalar(m ? 0.5 : 1.6+u.p); g.scale.setScalar((m ? 0.86 : 1)+u.p*0.3+puls*0.05); })); this.box.forEach(m=>m.scale.setScalar(1+puls*0.4)); this.serS.forEach((s,t)=>{ const k_ = this._mal(t); s.visible = this.groesse?.[t]>0 && this.phase==='play'; s.userData.set(`${k_}-FACH`,k_>1 ? '#ffd23f' : TEAM[t].f,`Serie ${this.serie[t]}`); this.wackel[t] = Math.max(0,this.wackel[t]-dt); s.rotation.z = Math.sin(this.t*60)*this.wackel[t]*0.3; s.scale.setScalar(1+puls*0.04*k_); });
    for(let i=0;i<26;i++){ const h = 0.6+Math.abs(Math.sin(this.t*3+i*1.7)*Math.sin(this.t*1.3+i))*3*(0.5+puls); M.makeScale(1,h,1); M.setPosition((i-12.5)*0.8,-1.2,-LZ+1); this.eq.setMatrixAt(i,M); this.eq.setColorAt(i,C.set(F[i%4]).multiplyScalar(1.2)); } this.eq.instanceMatrix.needsUpdate = this.eq.instanceColor.needsUpdate = true;
    if(this.hud) if(me && this.phase==='play') rollenKarte(this.hud,me.sp.map(i=>NA[i]).join('   '),me.sp.length===4 ? 'Du spielst alle Spuren' : me.sp.length===1 ? 'Das ist deine Taste' : 'Das sind deine Tasten',TEAM[me.team].f); else rollenKarte(this.hud,'');
  }
  kamera(dt, cam){ const me = this._me(), e = this.phase==='end' && this.sieg!=null, a = cam.aspect<1.3 ? 1.45/cam.aspect : 1, x = e ? BX[this.sieg] : me && !this.zweiMenschen() ? BX[me.team]*0.72 : 0; this._x = zu(this._x ?? x,x,3,dt); this._e = zu(this._e||0,e ? 1 : 0,3,dt); const k = this._e; this._fov(cam,52); cam.position.set(this._x,(8.3*a)*(1-k)+2.4*k,(11.6*a)*(1-k)+12*k); cam.lookAt(this._x*0.9,0.2*(1-k)+1.6*k,-1.9*(1-k)+6*k); return true; }
}
