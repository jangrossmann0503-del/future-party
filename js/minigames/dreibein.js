// Minispiel „Dreibein-Lauf“ (zwei Teams, 2–8 Spieler, Jans Liste): Alle im Team sind aneinander gebunden und müssen denselben Schritt gleichzeitig machen.
// Über der Bahn steht die nächste Taste (A, D oder W). Erst wenn alle sie gedrückt haben, geht es einen Schritt weiter, je gleichzeitiger, desto weiter.
import * as THREE from 'three';
import { klemm, hyp } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { V, rnd, pick, TAU, neon, stoff, klotz, schild, mat4 } from './kulisse.js';
import { istMensch } from './netz.js';
import { weltBau, Sammler, rennLeiste, weltMit } from './welt.js';
import { mitTeams, leibchen, TEAM } from './teams.js';

export const INFO = {
  id:'dreibein', name:'Dreibein-Lauf', kategorie:'3 gegen 3', spieler:[2,8], ort:'Strandpromenade', akzent:'#ffb0e0', musik:'dreibein', runden:3,
  regeln:'Ihr seid zusammengebunden! Drückt alle gleichzeitig dieselbe Taste, sonst fallt ihr hin.',
  handy:{ stick:false, t:[['A',-1],['D',1],['W',2]] }, springen:false, geist:null, stupsen:false, freieMaus:true, tod:-1e9, keinFall:true, flug:{ r:24, h:12, blick:1 }, nachlauf:3,
  hilfe:'Drück die Taste, die über eurer Bahn leuchtet: A, D oder W. Alle gleichzeitig!', rundenText:'Jede Runde ist die Strecke länger und bunter.', eigeneTasten:[['A / D','linker, rechter Fuß'],['W','über die Hürde'],['Pfeile','Spieler 2']],
  anleitung:[ { title:'Eine Taste für alle', text:'Über der Bahn leuchtet A, D oder W. Jeder im Team drückt genau diese Taste.' }, { title:'Gleichzeitig!', text:'Je gleichzeitiger ihr drückt, desto größer wird der Schritt.' }, { title:'Falsche Taste', text:'Dann stolpert ihr alle zusammen.' } ],
};
const TX = [-3.6,3.6], T = { a:-1, d:1, w:2 }, NAME = { '-1':'A', 1:'D', 2:'W' }, FA = { '-1':'#4fe3ff', 1:'#ff7ac0', 2:'#ffd23f' };

export class ThreeLegged extends mitTeams(Schiene) {
  constructor(o){ super(o, INFO); this.R = 14; this.g = []; this._welt(); }
  mitte(){ return { x:0, y:1, z:12, r:13 }; }
  _welt(){
    weltBau(this, { welt:'strand', weltFarben:{ y:-11, wasser:'#2a4a9a', wasser2:'#6a5ac0', spiegel:'#ffb08a', sonne:'#ffd090', licht:[1,1,5], dunst:'#ffa88a' }, farben:['#ffb0e0',TEAM[0].f,'#ffd23f'], nebel:'#ffa88a', dichte:0.0018, himmel:{ oben:'#2a2a8a', mitte:'#c85a9a', glut:'#ffc870', unten:'#e8806a', wolken:'#ffd0b0', sterne:0.4, glutH:5, sonne:{ d:[0.12,0.13,1], r:0.15, farbe:'#fff0b0', farbe2:'#ff6a6a', streifen:true } }, licht:{ oben:'#fff0f4', unten:'#b06aa8', hemi:1.8, sonne:'#ffe0c0', stark:2.4, bereich:22, von:[-10,24,-8] } });
    this.tafel_ = [0,1].map(t=>{ const g = new THREE.Group(), s = schild(2.1,2.1,'A','#4fe3ff',{ hell:0.95 }), l = [0,1,2].map(i=>{ const k = schild(0.95,0.95,'','#ffffff',{ hell:0.9 }); k.position.set(1.75+i*1.05,-0.45,0); return k; }); g.add(s,...l); g.userData = { s, l }; this.buehne.add(g); return g; });
    this.band = Array.from({ length:7 },()=>{ const m = new THREE.Mesh(new THREE.TorusGeometry(0.34,0.07,8,24).rotateX(Math.PI/2),neon('#ffffff',1.8)); m.scale.set(1.5,1,1); m.visible = false; this.buehne.add(m); return m; });
  }
  hudBau(H){ this.leiste = rennLeiste(H); }
  statistik(){ return { perfekt:0, falsch:0 }; }
  auszeichnungen(){ return [ { title:'Gleichschritt', stat:'perfekt', min:5, text:v=>`${v} perfekte Schritte` }, { title:'Zwei linke Füße', stat:'falsch', min:2, text:v=>`${v}× falsch getreten` } ]; }
  aufbau(){
    this.lang = [80,96,112][Math.min(2,this.runde-1)]; const l = this.lang; this.bau?.traverse(o=>o.geometry?.dispose()); this.bau?.removeFromParent(); const S = new Sammler(); S.kiste(0,-1.5,l/2,15.6,1.5,l+22,'#efe2ff',0.6).kiste(0,-3,l/2,11,1.5,l+16,'#5a42b8',0.6); for(const q of [-1,1]) S.neon(q*7.82,-0.4,l/2,0.06,0.14,l+20,'#ffb0e0').kiste(q*7.4,0,l/2,0.25,0.5,l+20,'#d8c8ff',0.05);
    for(const t of [0,1]){ S.kiste(TX[t],-0.04,l/2,6.1,0.07,l+1.6,'#3a2e8a',0.05); for(const q of [-1,1]) S.neon(TX[t]+q*3.05,0.04,l/2,0.1,0.03,l+1.6,TEAM[t].f,1.8); for(let z=4;z<l;z+=6) S.neon(TX[t],0.036,z,0.7,0.012,2,TEAM[t].d,1.2); }
    for(let i=0;i<16;i++) for(const q of [0,1]) S.glut(new THREE.PlaneGeometry(0.98,0.8).rotateX(-Math.PI/2),(i+q)%2 ? '#ffffff' : '#1a1440',mat4((i-7.5)*0.95,0.05,l+q*0.8),1); for(const q of [-1,1]) S.rohr(q*7.2,0,l+0.4,0.25,6.6,'#efe2ff'); S.kiste(0,6,l+0.4,15.2,1.3,0.5,'#4a38a8'); for(let z=6;z<l;z+=13) for(const q of [-1,1]){ S.rohr(q*8.6,-1.4,z,0.1,6.2,'#c8b8ff',0.08,10).glut(new THREE.SphereGeometry(0.34,16,12),q>0 ? '#ffd23f' : '#ffb0e0',mat4(q*8.6,4.9,z),1.9); S.neon(q*8.6,3.6,z,0.08,1.3,0.7,TEAM[q<0 ? 0 : 1].f,1.2); }
    this.bau = S.netz(); const z = schild(7,1.1,'ZIEL','#7cff9b'); z.position.set(0,6.65,l+0.1); z.rotation.y = Math.PI; this.bau.add(z); this.buehne.add(this.bau); this.h = [0,1].map(()=>[]); // Hürden je Bahn entstehen mit der Folge
    let v = 0; const n = 110; this.folge = Array.from({ length:n },(_,i)=>{ if(i<2) return i ? 1 : -1; const r = Math.random(), w = this.runde===1 ? 0.1 : 0.2; let a = r<w && v!==2 ? 2 : Math.random()<(this.runde===1 ? 0.88 : 0.68) ? -(v===2 ? pick([-1,1]) : v||1) : v===2 ? 1 : v||1; v = a; return a; });
    this.g = [0,1].map(()=>({ s:0, z:0, zz:0, t0:0, stolper:0, sperr:0, hoch:0, ziel:0, takt:0 })); this.fertig = 0; this.rest = null; this.band.forEach(b=>b.visible = false);
  }
  teamPlatz(t, k, von){ return { x:TX[t]-(k-(von-1)/2)*Math.min(1.25,5.2/von), z:0, y:0, face:0 }; }
  teamBereit(){ for(const p of this.players){ Object.assign(p,{ gedr:false, wann:0, botT:0 }); leibchen(p); } }
  druck(p, a){ if(a===0 || a===3) return; const G = this.g[p.team]; if(G.ziel || G.stolper>0 || p.gedr) return; this.will(p,a===2 ? 'w' : a<0 ? 'a' : 'd'); }
  tat(p, w){ const a = T[w], G = this.g[p.team]; if(!a || G.ziel || G.stolper>0 || G.sperr>0 || p.gedr) return; if(a!==this.folge[G.s]){ G.stolper = 1; G.takt = 0; for(const o of this.team(p.team)){ o.gedr = false; o.botT = rnd(0.1,0.3); } p.stats.falsch++; this.klang.schlecht(); this.effekt.funken({ x:p.pos.x, y:0.6, z:p.pos.z },['#ff8a8a','#ffffff'],12); this.zahl({ x:p.pos.x, y:2.9, z:p.pos.z },'Falsch!','#ff8a8a'); if(this._me()?.team===p.team) this.ruettel(0.5); return; }
    p.gedr = true; p.wann = this.spiel; if(p.m.human!=null) this.klang.tick(a===2 ? 1.5 : a<0 ? 0.9 : 1.15); const l = this.team(p.team); if(l.some(o=>!o.gedr)) return; const e = Math.max(...l.map(o=>o.wann))-Math.min(...l.map(o=>o.wann)), per = e<0.16, gut = e<0.38; G.s++; G.z += (per ? 2.6 : gut ? 2.05 : 1.5)*(1+0.13*(l.length-this.groesse[1-p.team])); G.sperr = l.length===1 ? 0.3 : 0.14; G.hoch = a===2 ? 0.5 : 0; G.takt++; G.fuss = a; if(per && l.length>1){ for(const o of l) o.stats.perfekt++; this.zahl({ x:TX[p.team], y:3.2, z:G.zz+1 },'Perfekt!','#7cff9b'); this.klang.ton(620+G.takt%8*70,0.12,{ vol:0.08 }); } this.effekt.staub({ x:TX[p.team], y:0, z:G.zz },'#ffffff',3); for(const o of l){ o.gedr = false; o.botT = rnd(0.12,0.3); }
    if(G.z>=this.lang && !G.ziel){ G.ziel = ++this.fertig; G.z = this.lang+3; for(const o of l) o.c.cheer(); this.effekt.konfetti({ x:TX[p.team], y:3, z:this.lang },70); if(G.ziel===1) this.rest = 0.7; }
  }
  zug(p, dt){
    const G = this.g[p.team]; if(p.nr===0){ G.stolper -= dt; G.sperr -= dt; G.hoch -= dt; G.zz += (G.z-G.zz)*(1-Math.exp(-dt*9)); } p.pos.z = G.zz; p.face = 0; p.moving = G.z-G.zz>0.25; p.vel.set(0,0,p.moving ? 5 : 0); p.y = G.hoch>0 ? Math.sin(klemm(G.hoch/0.5,0,1)*Math.PI)*1.1 : 0;
    if(p.bot && this.phase==='play' && !G.ziel && G.stolper<=0 && G.sperr<=0 && !p.gedr){ const l = this.team(p.team), M = l.filter(o=>istMensch(o.m)), L = this.level; if(M.length && !M.some(o=>o.gedr)) return; p.botT -= dt; if(p.botT<=0 && (M.length || Math.random()<dt*(2.4+L.reflex*5))){ const f = Math.random()<L.fehler*0.09 ? pick([-1,1,2]) : this.folge[G.s]; this.tat(p,f===2 ? 'w' : f<0 ? 'a' : 'd'); } }
  }
  regie(dt){ [0,1].forEach(t=>this.teamStand(t,this.g[t].ziel ? 'ZIEL' : Math.min(this.lang,Math.floor(this.g[t].z))+' m')); if(this.rest!=null){ this.rest -= dt; if(this.rest<=0) this.teamVorbei(this.g[0].ziel===1 ? 0 : 1); } else if(this.spiel>100) this.teamVorbei(this.g[0].z===this.g[1].z ? null : this.g[0].z>this.g[1].z ? 0 : 1); }
  rundeText(w){ const [a,b] = super.rundeText(w); return [a, this.sieg==null ? b : 'ist als Erstes im Ziel']; }
  spannung(){ return klemm(Math.max(this.g[0].z,this.g[1].z)/this.lang,0,1); }
  statusText(me){ if(!me) return 'Im Gleichschritt!'; const G = this.g[me.team], o = this.team(me.team).filter(p=>!p.gedr && p!==me); return G.stolper>0 ? ['Gestolpert!',true] : me.gedr && o.length ? `Warten auf ${o.map(p=>p.m.name).join(', ')}` : `Drück ${NAME[this.folge[G.s]]}!`; }
  figur(p){ const G = this.g[p.team]; if(G.stolper>0.2 && this.phase==='play'){ p.body.rotation.x = 1.25*Math.min(1,(1-G.stolper)*8,G.stolper*4); p.body.position.y += 0.15; } else { p.body.rotation.z += Math.sin(G.zz*1.3)*0.1; if(p.gedr) p.body.position.y += 0.18; } }
  optik(dt){
    this.weltTick(dt); let n = 0; for(const t of [0,1]){ const G = this.g[t], q = this.tafel_[t], u = q.userData, f = this.folge[G.s], l = this.team(t).sort((a,b)=>a.nr-b.nr); q.visible = this.phase==='play' && !G.ziel && l.length>0; q.position.set(TX[t]+1.1,4.4,G.zz+1.6); q.rotation.y = Math.PI; u.s.userData.set(NAME[f],G.stolper>0 ? '#ff5a5a' : FA[f]); u.s.scale.setScalar(zu(u.s.scale.x,G.sperr>0 ? 1.3 : 1,14,dt)); u.l.forEach((k,i)=>{ const a = this.folge[G.s+i+1]; k.userData.set(NAME[a],FA[a]); }); for(let i=0;i+1<l.length;i++){ const b = this.band[n++]; if(!b) break; b.visible = true; b.material.color.set(TEAM[t].f).multiplyScalar(1.8); b.position.set((l[i].body.position.x+l[i+1].body.position.x)/2,l[i].body.position.y+0.32,l[i].body.position.z); } }
    for(;n<7;n++) this.band[n].visible = false; for(const p of this.players) p.farbe_ = TEAM[p.team].f; this.leiste?.setze(this.players.filter(p=>p.nr===0),p=>this.g[p.team].z/this.lang);
  }
  kamera(dt, cam){ const me = this._me(), z = me && !this.zweiMenschen() ? this.g[me.team].zz : Math.max(this.g[0].zz,this.g[1].zz)*0.6+Math.min(this.g[0].zz,this.g[1].zz)*0.4, a = cam.aspect<1.3 ? 1.5/cam.aspect : 1; this._kz = zu(this._kz ?? z,z,6,dt); if(this.phase==='bereit') this._kz = z; const e = this.phase==='end' && this.sieg!=null; if(e){ this._e = zu(this._e||0,1,3,dt); } else this._e = 0; const s = e ? TX[this.sieg] : 0, k = this._e; weltMit(this,0,this._kz); this._fov(cam,56); cam.position.set((me ? TX[me.team]*0.25 : 0)*(1-k)+s*k,7.2*a*(1-k)+2.8*k,(this._kz-10.5*a)*(1-k)+(this.lang+11)*k); cam.lookAt((me ? TX[me.team]*0.3 : 0)*(1-k)+s*k,1.9*(1-k)+1.5*k,(this._kz+4.5)*(1-k)+(this.lang+3)*k); return true; }
}
