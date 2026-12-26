// Minispiel „Stapelturm“ (1 gegen 1, 2–8 Spieler, Idee von Claude): Etagen im richtigen Moment fallen lassen. Was übersteht, wird abgeschnitten. Alle Paare gleichzeitig.
// Den Moment beurteilt das eigene Gerät und schickt ihn mit, damit online nichts verrutscht.
import * as THREE from 'three';
import { klemm } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { rnd, neon, stoff, mat4 } from './kulisse.js';
import { weltBau, Sammler, kacheln } from './welt.js';
import { mitPaaren, DF } from './duelle.js';

export const INFO = {
  id:'stapel', name:'Stapelturm', kategorie:'1 gegen 1', spieler:[2,8], ort:'Baustelle über der Stadt', akzent:'#8affc8', musik:'stapel', runden:3, abstand:24, bis:20, zeit:80,
  regeln:'Lass die Etagen genau übereinander fallen. Wer zuerst 20 Etagen hat, gewinnt.',
  handy:{ stick:false, t:[] }, springen:false, geist:null, stupsen:false, freieMaus:true, tod:-1e9, keinFall:true, flug:{ r:24, h:9, blick:2 },
  hilfe:'Leertaste oder Klick: Etage fallen lassen', rundenText:'Jede Runde ein neuer Gegner und mehr Tempo.', eigeneTasten:[['Leertaste / Linksklick','Fallen lassen'],['Enter','Spieler 2']],
  anleitung:[ { title:'Fallen lassen', text:'Die Etage gleitet hin und her. Drück, wenn sie genau über dem Turm ist.' }, { title:'Perfekt!', text:'Drei perfekte Etagen hintereinander: Dein Turm wird breiter und der Gegner bekommt Turbo.' }, { title:'Daneben', text:'Was übersteht, bricht ab. Ganz daneben kostet zwei Etagen.' } ],
};
const H = 0.62, W0 = 3.2, WEG = 4.4, PERF = 0.14, TX = 3.9, BIS = INFO.bis;

export class StackTower extends mitPaaren(Schiene) {
  constructor(o){ super(o, INFO); this.R = 18; this.weiterDanach = true; this._welt(); }
  mitte(){ return { x:this._schau()?.x || 0, y:2, z:0, r:12 }; }
  paarPlatz(q, s){ return { x:(q?.x||0)+(s ? TX+3.4 : -TX-3.4), z:0, y:0.2, face:s ? -Math.PI/2 : Math.PI/2 }; }
  _welt(){ weltBau(this, { farben:['#8affc8',...DF], nebel:'#123a5a', himmel:{ oben:'#081838', mitte:'#1e6a9a', glut:'#ffd08a', unten:'#0c2a4a', wolken:'#a8f0ff' }, licht:{ oben:'#f0fcff', unten:'#3a68a8', hemi:1.7, stark:2.3, bereich:46, von:[-10,30,16] }, stadt:{ innen:86, haus:['#10264e','#1a305e'], dunst:'#2a6088' } }); this.bg = new THREE.BoxGeometry(1,1,1); }
  statistik(){ return { perfekt:0, weg:0 }; }
  auszeichnungen(){ return [ { title:'Architekt', stat:'perfekt', min:6, text:v=>`${v} perfekte Etagen` }, { title:'Abrissbirne', stat:'weg', min:1, text:v=>`${v}× komplett daneben` } ]; }
  aufbau(){ const n = this._p.length; if(this._bn===n) return; this._bn = n; this.bau?.traverse(o=>o.geometry?.dispose()); this.bau?.removeFromParent(); const S = new Sammler(); for(let i=0;i<n;i++) for(const q of [-1,1]){ const x = this.mitteX(i)+q*TX, f = DF[q<0 ? 0 : 1]; const r = Math.PI/4; S.kiste(x,-0.7,0,4.4,0.7,4.4,'#e8f0ff',0.2,r).kiste(x,-16,0,3.6,15.3,3.6,'#2a4a88',0.2,r).neon(x,0.0,0,4.2,0.03,0.08,f,0.01,r); for(let k=0;k<8;k++) S.neon(x,-1.6-k*1.7,0,3.66,0.35,3.66,k%3 ? '#5ac8e8' : '#ffd08a',0.8,r); S.glut(new THREE.TorusGeometry(3.15,0.07,4,4).rotateX(Math.PI/2),f,mat4(x,0.02,0),2.2); } this.bau = S.netz(); this.world.add(this.bau); }
  paarBereit(q){
    q.d.forEach((a,s)=>{ const g = new THREE.Group(); g.position.set(q.x+(s ? TX : -TX),0,0); g.rotation.y = Math.PI/4; const m = kacheln(BIS+8,this.bg,new THREE.MeshStandardMaterial({ roughness:0.35, metalness:0.15, emissive:'#ffffff', emissiveIntensity:0.04 })); m.castShadow = m.receiveShadow = true; g.add(m); const c = new THREE.Mesh(this.bg,new THREE.MeshStandardMaterial({ roughness:0.3, metalness:0.1, emissiveIntensity:0.35 })); c.castShadow = true; g.add(c); const sch = new THREE.Mesh(this.bg,new THREE.MeshBasicMaterial({ color:'#ffffff', transparent:true, opacity:0.16, depthWrite:false })); g.add(sch); this.rb.add(g); const d = new THREE.Group(), D = new Sammler(); D.rohr(0,-0.22,0,0.8,0.22,'#e8f0ff',0.95,32).glut(new THREE.TorusGeometry(0.95,0.05,8,36).rotateX(Math.PI/2),DF[s],mat4(0,-0.1,0),2.4); d.add(D.netz()); this.rb.add(d); if(a.p) a.p.ring.visible = false; Object.assign(a,{ g, m, c, sch, d, L:[{ x:0, z:0, w:W0, d:W0 }], n:0, combo:0, turbo:0, pause:0.4, t:0, hub:0, rest:[], neu:true }); this._neu(a); });
  }
  _neu(a){ const o = a.L[a.L.length-1]; a.ach = a.L.length%2; a.w = o.w; a.dd = o.d; a.t = 0; a.ri = (a.L.length>>1)%2 ? 1 : -1; a.v = (3.6+a.n*0.12+this.runde*0.45)*(a.turbo>0 ? 1.4 : 1); a.nr = (a.nr||0)+1; a.ab = false; a.kiT = null; }
  _off(a){ const l = WEG*4, u = (a.t*a.v)%l; return a.ri*(u<WEG*2 ? -WEG+u : WEG*3-u); }
  druck(p, a){ if(a===0) this._los_(p); }
  klick(){ const p = this._me(); if(p) this._los_(p); }
  _los_(p){ const a = p.a; if(!a || p.q.zu || a.pause>0 || a.ab===a.nr || this.phase!=='play') return; a.ab = a.nr; this.will(p,`f${a.nr},${Math.round((this._off(a)+20)*1000)}`); }
  tat(p, w){ const m = /^f(\d+),(\d+)$/.exec(w); if(m && p.a && !p.q.zu && +m[1]===p.a.nr && !(p.a.pause>0)) this._fall(p.q,p.a,+m[2]/1000-20); }
  _fall(q, a, off){
    const o = a.L[a.L.length-1], breit = a.ach ? o.d : o.w, k = a.ach ? o.z : o.x, dif = off, y = a.L.length*H, wo = { x:a.g.position.x, y, z:0 }, mein = this._schau()===q; let n = { x:o.x, z:o.z, w:o.w, d:o.d }; a.pause = 0.24;
    const stueck = (x,z,w,d,v)=>{ if(a.rest.length<6) a.rest.push({ x, y, z, w, d, vy:0, vx:a.ach ? 0 : v, vz:a.ach ? v : 0, r:0, t:0, i:a.L.length }); };
    if(Math.abs(dif)>=breit-0.05){ stueck(a.ach ? o.x : k+dif,a.ach ? k+dif : o.z,o.w,o.d,Math.sign(dif)*2); a.combo = 0; if(a.p) a.p.stats.weg++; for(let i=0;i<2 && a.L.length>1;i++){ a.L.pop(); a.n--; } a.pause = 0.8; q.s[a.seite] = a.n; if(mein){ this.klang.schlecht(); this.klang.knall(0.4); } this.zahl(wo,'Daneben!','#ff8a8a'); this.effekt.staub(wo,'#cfe4ff',8,2); a.neu = true; this._neu(a); return; }
    if(Math.abs(dif)<PERF){ a.combo++; if(a.p) a.p.stats.perfekt++; if(mein) this.klang.ton(480+Math.min(10,a.combo)*70,0.24,{ vol:0.12, zu:1.5 }); this.zahl(wo,a.combo>1 ? `Perfekt ×${a.combo}` : 'Perfekt','#7cff9b'); this.effekt.funken(wo,['#ffffff','#8affc8'],16,{ v:5, hoch:3 }); if(a.combo%3===0){ n.w = Math.min(W0,n.w+0.4); n.d = Math.min(W0,n.d+0.4); const g = q.d[1-a.seite]; g.turbo = 2; g.v *= 1.4; g.t /= 1.4; this.zahl({ x:g.g.position.x, y:g.L.length*H+1, z:0 },'Turbo!','#ffb04a'); } }
    else { a.combo = 0; const b = breit-Math.abs(dif), c = k+dif/2, r = Math.abs(dif), rc = k+Math.sign(dif)*(breit/2+r/2); if(a.ach){ n.d = b; n.z = c; stueck(o.x,rc,o.w,r,Math.sign(dif)*1.5); } else { n.w = b; n.x = c; stueck(rc,o.z,r,o.d,Math.sign(dif)*1.5); } if(mein) this.klang.treffer(0.3); }
    a.L.push(n); a.n++; if(a.turbo>0) a.turbo--; q.s[a.seite] = a.n; a.neu = true; a.wackel = 1; if(a.n>=BIS){ q.s[a.seite]--; this.punkt(q,a.seite); } else this._neu(a);
  }
  duell(q, dt, an){ for(const a of q.d){ if(!an) continue; if(a.pause>0){ a.pause -= dt; continue; } a.t += dt; if(!a.p || a.p.bot){ if(a.kiT==null){ const L = this.level, fuer = 1+Math.floor(rnd(0,1.6)); a.kiT = (WEG*(fuer*2-1)/a.v)+rnd(-1,1)*(0.03+L.fehler*0.07+(rnd(0,1)<0.22 ? 0.09 : 0)); } if(a.t>=a.kiT) this._fall(q,a,this._off(a)); } } }
  zug(p, dt){ const a = p.a; if(!a?.L) return; p.pos.x = p.q.x+(a.seite ? TX+3.4 : -TX-3.4); p.pos.z = 0; p.moving = false; p.vel.set(0,0,0); p.y = zu(p.y,a.n*H+0.2,5,dt); p.face = this.phase==='end' ? (this._s<0 ? Math.PI : 0) : a.face; }
  optik(dt){
    this.weltTick(dt); this._dlNeu(); for(const q of this.paare) for(const a of q.d){ if(!a.g) continue; if(a.neu){ a.neu = false; for(let i=0;i<a.m.count;i++){ const l = a.L[i]; if(!l) _m.makeScale(0,0,0); else { _m.makeScale(l.w,H-0.03,l.d).setPosition(l.x,i*H+H/2,l.z); a.m.setColorAt(i,this._f(a,i)); } a.m.setMatrixAt(i,_m); } a.m.instanceMatrix.needsUpdate = a.m.instanceColor.needsUpdate = true; }
      const o = a.L[a.L.length-1], y = a.L.length*H+H/2, zeig = !q.zu && this.phase!=='end', off = this._off(a); a.c.visible = a.sch.visible = zeig; a.c.scale.set(a.w,H-0.03,a.dd); a.c.position.set(o.x+(a.ach ? 0 : off),y+(a.pause>0 ? a.pause*3 : 0),o.z+(a.ach ? off : 0)); this._f(a,a.L.length); a.c.material.color.copy(_c); a.c.material.emissive.copy(_c); a.sch.scale.set(a.ach ? a.w : WEG*2+a.w,0.02,a.ach ? WEG*2+a.dd : a.dd); a.sch.position.set(o.x,a.L.length*H+0.01,o.z); a.wackel = Math.max(0,(a.wackel||0)-dt*4); a.g.scale.y = 1-a.wackel*0.02; const h = a.p ? a.p.y : (a.ry = zu(a.ry??0.2,a.n*H+0.2,5,dt)); a.d.position.set(q.x+(a.seite ? TX+3.4 : -TX-3.4),h,0); if(a.rob) a.rob.position.y = h;
      for(let i=a.rest.length-1;i>=0;i--){ const r = a.rest[i]; if(!r.o){ r.o = new THREE.Mesh(this.bg,new THREE.MeshStandardMaterial({ color:this._f(a,r.i).clone(), roughness:0.4 })); r.o.scale.set(r.w,H-0.03,r.d); a.g.add(r.o); } r.t += dt; r.vy -= 22*dt; r.x += r.vx*dt; r.z += r.vz*dt; r.y += r.vy*dt; r.o.position.set(r.x,r.y+H/2,r.z); r.o.rotation.set(r.vz*r.t,0,-r.vx*r.t); if(r.t>2){ r.o.removeFromParent(); r.o.material.dispose(); a.rest.splice(i,1); } } }
    this.uhr(this.phase==='play' ? INFO.zeit-this.spiel : null,INFO.zeit);
  }
  _f(a, i){ return _c.setHSL((a.seite ? 0.9 : 0.5)+(a.seite ? 1 : -1)*i*0.012,0.85,0.5+0.1*(i%2)); }
  statusText(me){ return me?.q?.zu && this.phase==='play' ? 'Du schaust zu' : me?.a?.turbo>0 ? ['Turbo vom Gegner!',true] : 'Erster mit 20 Etagen'; }
  kamera(dt, cam){ const q = this._schau(), me = this._me(); if(!q?.d?.[0]?.L) return true; const zw = this.zweiMenschen(), g = !zw || me.q===this.players.find(p=>p.m.human===1)?.q, s = this._s = !zw && me?.q===q && me.a.seite ? -1 : 1, a = Math.max(1,1.55/cam.aspect)*(g ? 1 : 2.2), e = this.phase==='end' && q.sieger!=null; const A = q.d[me?.q===q ? me.a.seite : 0], B = q.d[1-A.seite], hoch = Math.max(A.n,(A.n+B.n)/2-1)*H; this._cy = zu(this._cy??0,hoch,3.5,dt); this._cx = zu(this._cx??q.x,g ? q.x : 0,5,dt); this._e = zu(this._e||0,e ? 1 : 0,2.2,dt); const k = this._e, w = q.d[q.sieger??0], wx = w.g.position.x; this._fov(cam,44); cam.position.set(this._cx*(1-k)+(wx+(w.seite ? 1 : -1)*2)*k,this._cy+8.6*a*(1-k)+3.2*k,s*(16.2*a*(1-k)+11.5*k)); cam.lookAt(this._cx*(1-k)+(wx+(w.seite ? 1.4 : -1.4))*k,this._cy+0.9*(1-k)+0.4*k,0); return true; }
}
const _m = new THREE.Matrix4(), _c = new THREE.Color();
