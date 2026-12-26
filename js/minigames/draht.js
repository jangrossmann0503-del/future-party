// Minispiel „Heißer Draht“ (alle gegen alle, 2–8 Spieler, Jans Liste): Führ deine Kugel mit der Maus durch das Labyrinth, ohne die Wände zu berühren.
// Alle fahren im selben Labyrinth, aber jeder für sich (keine Zusammenstöße). Wer die Wand berührt, bekommt einen Schlag und startet am letzten Ring.
// Das Labyrinth ist ein Baum aus Gängen auf einem Raster; ein Punkt ist frei, wenn er nah genug an einem Gang liegt.
import * as THREE from 'three';
import { klemm, hyp, istTouch } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { V, rnd, pick, TAU, neon, stoff, schild } from './kulisse.js';
import { mische, eingabe } from './netz.js';
import { weltBau, Sammler, rennLeiste } from './welt.js';

export const INFO = {
  id:'draht', name:'Heißer Draht', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Orbitalkraftwerk', akzent:'#ffb52e', musik:'draht', runden:3,
  regeln:'Führ deine Kugel mit der Maus durch das Labyrinth. Berühr die Wände nicht!',
  springen:false, geist:null, stupsen:false, freieMaus:true, ausscheiden:false, finale:false, tod:-1e9, keinFall:true, flug:{ r:30, h:26, blick:0 }, zoom:{ start:9, max:20 },
  hilfe:'Kugel: folgt der Maus (oder WASD) · langsam in den Kurven!', rundenText:'Jede Runde ein größeres, engeres Labyrinth. Wer früher ankommt, bekommt mehr Punkte.', eigeneTasten:[['Maus','Kugel führen'],['WASD','geht auch'],['Pfeile','Spieler 2']],
  anleitung:[ { title:'Ruhige Hand', text:'Deine Kugel rollt dorthin, wo deine Maus ist. Schneller als Höchsttempo geht es nicht.' }, { title:'Nicht berühren', text:'Die Wände stehen unter Strom. Ein Schlag wirft dich zum letzten Ring zurück.' }, { title:'Hindernisse', text:'Laserschranken, Stachelkugeln und Dreharme: Warte auf die Lücke. Und nicht jeder Gang führt ans Ziel.' } ],
};
const MASS = [[6,5,2.7,6],[8,6,2.45,10],[9,7,2.25,14]], ZELLE = 4.5, RK = 0.38, VMAX = 5, REST = 25;

export class HotWire extends Schiene {
  constructor(o){ super(o, INFO); this.R = 18; this.kn = []; this._welt(); }
  mitte(){ return { x:0, y:0, z:0, r:15 }; }
  _welt(){
    weltBau(this, { welt:'orbit', weltFarben:{ planet:[90,-270,-120], meer:'#6a2a10', meer2:'#c8602a', land:'#e8a050', land2:'#ffd890', luft:'#ffa050' }, farben:['#ffb52e','#ff5a3a','#3fd8ff'], nebel:'#0c1028', himmel:{ oben:'#02030f', mitte:'#070a26', glut:'#141c58', unten:'#03040f', glutH:5, wolken:'#2a2a7a' }, dichte:0.0008, licht:{ oben:'#dfe8ff', unten:'#4a4ab0', hemi:1.5, sonne:'#fff0d8', stark:2.2, bereich:26, von:[-12,30,10], gegen1:'#ff8a3a', gegen2:'#3fb8ff' } });
    this.kugelG = new THREE.SphereGeometry(RK,28,20); this.kugeln = Array.from({ length:8 },()=>{ const g = new THREE.Group(), k = new THREE.Mesh(this.kugelG,new THREE.MeshStandardMaterial({ roughness:0.15, metalness:0.5 })), h = new THREE.Mesh(new THREE.TorusGeometry(RK+0.16,0.05,8,36).rotateX(Math.PI/2),neon('#ffffff',2)); k.castShadow = true; k.position.y = RK; h.position.y = 0.1; g.add(k,h); g.userData = { k, h }; g.visible = false; this.buehne.add(g); return g; });
    this.tor = Array.from({ length:6 },()=>{ const g = new THREE.Group(), l = new THREE.Mesh(new THREE.BoxGeometry(1,0.12,0.12),neon('#ff3a4a',2.6)), a = new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.28,1,14),stoff('#ffe2b8')), b = a.clone(); l.position.y = 0.45; g.add(l,a,b); a.position.y = b.position.y = 0.5; g.userData = { l, a, b }; g.visible = false; this.buehne.add(g); return g; });
    this.block = Array.from({ length:6 },()=>{ const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.52,0),new THREE.MeshStandardMaterial({ color:'#ff5a3a', emissive:'#ff3a1a', emissiveIntensity:0.9, roughness:0.4, flatShading:true })); m.castShadow = true; m.visible = false; this.buehne.add(m); return m; });
    this.arm = Array.from({ length:6 },()=>{ const g = new THREE.Group(), l = new THREE.Mesh(new THREE.BoxGeometry(0.16,0.16,1).translate(0,0,0.5),neon('#ff3a4a',2.4)), a = new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.36,0.8,18),stoff('#ffe2b8')), r = new THREE.Mesh(new THREE.TorusGeometry(0.31,0.05,8,24).rotateX(Math.PI/2),neon('#ffb52e',2)); l.position.y = 0.42; a.position.y = 0.4; r.position.y = 0.72; a.castShadow = true; g.add(l,a,r); g.userData = { l }; g.visible = false; this.buehne.add(g); return g; });
    this.linie = new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),neon('#ffffff',1.2,{ transparent:true, opacity:0.4, depthWrite:false })); this.buehne.add(this.linie);
    this.zielS = schild(4,1.4,'ZIEL','#5dffa0'); this.buehne.add(this.zielS); this.ringe = Array.from({ length:7 },()=>{ const m = new THREE.Mesh(new THREE.TorusGeometry(0.72,0.07,8,36).rotateX(Math.PI/2),neon('#5dd8ff',2)); m.visible = false; this.buehne.add(m); return m; });
    this.ebene = new THREE.Mesh(new THREE.PlaneGeometry(400,400).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({ visible:false })); this.world.add(this.ebene);
  }
  hudBau(H){ this.leiste = rennLeiste(H); }
  statistik(){ return { schlaege:0, sauber:0, erster:0 }; }
  auszeichnungen(){ return [ { title:'Chirurgenhand', stat:'sauber', min:1, text:v=>`${v}× ohne einen Schlag im Ziel` }, { title:'Blitzableiter', stat:'schlaege', min:3, text:v=>`${v} Stromschläge` }, { title:'Leitungsprofi', stat:'erster', min:1, text:v=>`${v}× als Erster im Ziel` } ]; }

  // ----- Labyrinth -----
  aufbau(){
    const [nx,nz,w,hind] = MASS[Math.min(2,this.runde-1)]; this.w = w; const N = nx*nz, id = (x,z)=>z*nx+x, ort = i=>({ x:(i%nx-(nx-1)/2)*ZELLE, z:((nz-1)/2-Math.floor(i/nx))*ZELLE }); let best = null;
    for(let v=0;v<8;v++){ const zu_ = new Array(N).fill(-1), s = [0]; zu_[0] = 0; const E = []; while(s.length){ const c = s[s.length-1], x = c%nx, z = Math.floor(c/nx), l = [[1,0],[-1,0],[0,1],[0,-1]].map(([a,b])=>[x+a,z+b]).filter(([a,b])=>a>=0&&b>=0&&a<nx&&b<nz&&zu_[id(a,b)]<0); if(!l.length){ s.pop(); continue; } const [a,b] = pick(l), q = id(a,b); zu_[q] = c; E.push([c,q]); s.push(q); } const weg = []; let q = N-1; while(q!==0){ weg.push(q); q = zu_[q]; } weg.push(0); weg.reverse(); const g = Math.abs(weg.length-N*0.56); if(!best || g<best.g) best = { E, weg, g }; }
    this.kn = best.weg.map(ort); this.E = best.E.map(([a,b])=>[ort(a),ort(b)]); this.len = this.kn.length-1; this.start_ = this.kn[0]; this.ziel_ = this.kn[this.len]; this.fertig = 0; this.rest = null;
    this.cps = []; for(let i=0;i<this.len-2;i+=5) this.cps.push(i); this.ringe.forEach((m,i)=>{ const k = this.cps[i+1]; m.visible = k!=null; if(k!=null) m.position.set(this.kn[k].x,0.06,this.kn[k].z); });
    // Hindernisse nur auf dem richtigen Weg, nie an Ringen
    const frei = []; for(let i=2;i<this.len-1;i++) if(!this.cps.includes(i) && !this.cps.includes(i+1)) frei.push(i); mische(frei); this.hi = frei.slice(0,hind).map((i,k)=>{ const a = this.kn[i], b = this.kn[i+1], art = ['tor','block','arm'][k%3], quer = Math.abs(a.x-b.x)<0.1, x = (a.x+b.x)/2, z = (a.z+b.z)/2, s = pick([-1,1]); return { art, i, x, z, quer, p:rnd(0,3), v:art==='arm' ? rnd(1.35,1.75)*pick([-1,1]) : rnd(1.6,2.3), px:x+(quer ? s*w/2 : 0), pz:z+(quer ? 0 : s*w/2), l:w*0.86 }; });
    this.bau?.traverse(o=>o.geometry?.dispose()); this.bau?.removeFromParent(); const S = new Sammler(), W = nx*ZELLE+2, D = nz*ZELLE+2, f = ['#ffb52e','#3fd8ff','#ff5fa8'][(this.runde-1)%3];
    S.kiste(0,-1.4,0,W+1.4,1,D+1.4,'#dfe4ff',0.8).kiste(0,-0.38,0,W,0.3,D,'#3346a0',0.6); for(let i=-9;i<=9;i++) for(let j=-8;j<=8;j++) if((i+j)%2===0 && Math.abs(i*2.25)<W/2-0.6 && Math.abs(j*2.25)<D/2-0.6) S.glut(new THREE.PlaneGeometry(0.9,0.9).rotateX(-Math.PI/2),(i*7+j*3)%5 ? '#3d54bc' : '#6a7cf0',new THREE.Matrix4().makeTranslation(i*2.25,-0.2,j*2.25),1); S.neon(0,-0.55,D/2+0.72,W,0.12,0.06,f).neon(0,-0.55,-D/2-0.72,W,0.12,0.06,f).neon(W/2+0.72,-0.55,0,0.06,0.12,D,f).neon(-W/2-0.72,-0.55,0,0.06,0.12,D,f);
    for(const q of [-1,1]) for(const r of [-1,1]) S.rohr(q*(W/2+0.2),-0.4,r*(D/2+0.2),0.35,2.2,'#e8ecff').glut(new THREE.SphereGeometry(0.42,20,14),f,new THREE.Matrix4().makeTranslation(q*(W/2+0.2),2,r*(D/2+0.2)),1.8);
    const flach = (x,z,a,b,y,fa,h)=>S.glut(new THREE.PlaneGeometry(a,b).rotateX(-Math.PI/2),fa,new THREE.Matrix4().makeTranslation(x,y,z),h), rund = (x,z,r,y,fa,h)=>S.glut(new THREE.CircleGeometry(r,30).rotateX(-Math.PI/2),fa,new THREE.Matrix4().makeTranslation(x,y,z),h), R = w/2;
    for(const [r,y,fa,h] of [[R+0.16,-0.05,f,1.9],[R,-0.02,'#141c4c',1]]) for(const [a,b] of this.E){ const x = (a.x+b.x)/2, z = (a.z+b.z)/2, h_ = Math.abs(a.x-b.x)>0.1; flach(x,z,h_ ? ZELLE : r*2,h_ ? r*2 : ZELLE,y,fa,h); rund(a.x,a.z,r,y,fa,h); rund(b.x,b.z,r,y,fa,h); }
    rund(this.start_.x,this.start_.z,R*0.8,-0.005,'#3a6aff',0.9); rund(this.ziel_.x,this.ziel_.z,R*0.85,-0.005,'#35e08a',1.1); this.bau = S.netz(); this.buehne.add(this.bau); this.zielS.position.set(this.ziel_.x,2.6,this.ziel_.z-0.6); this.zielS.rotation.x = -0.5; this.breit = [W,D];
    this.tor.forEach(g=>g.visible = false); this.block.forEach(g=>g.visible = false); this.arm.forEach(g=>g.visible = false); let a = 0, b = 0, c = 0; for(const h of this.hi){ if(h.art==='tor'){ h.o = this.tor[a++]; h.o.position.set(h.x,0,h.z); h.o.rotation.y = h.quer ? 0 : Math.PI/2; h.o.userData.l.scale.x = w; h.o.userData.a.position.x = -w/2-0.15; h.o.userData.b.position.x = w/2+0.15; } else if(h.art==='arm'){ h.o = this.arm[c++]; h.o.position.set(h.px,0,h.pz); h.o.userData.l.scale.z = h.l; } else h.o = this.block[b++]; h.o.visible = true; }
  }
  platz(i, n){ const r = n>1 ? 0.55 : 0; return { x:this.start_.x+Math.cos(i/n*TAU)*r, z:this.start_.z+Math.sin(i/n*TAU)*r, y:0, face:0 }; }
  bereitgestellt(){ this.camYaw = Math.PI; for(const p of this.players){ Object.assign(p,{ ziel:0, cp:0, k:0, n:0, los_:0, gross:0.5, mz_:null, wi:1 }); const u = this.kugeln[p.i].userData; u.k.material.color.set(p.m.color); u.h.material.color.set(p.m.color).multiplyScalar(2); } this.kugeln.forEach((g,i)=>g.visible = i<this.players.length); }
  /** Abstand zum nächsten Gang */
  _ab(x, z){ let m = 1e9; for(const [a,b] of this.E){ const x0 = Math.min(a.x,b.x), x1 = Math.max(a.x,b.x), z0 = Math.min(a.z,b.z), z1 = Math.max(a.z,b.z), dx = x<x0 ? x0-x : x>x1 ? x-x1 : 0, dz = z<z0 ? z0-z : z>z1 ? z-z1 : 0, d = dx*dx+dz*dz; if(d<m) m = d; } return Math.sqrt(m); }
  _an(h){ return Math.sin(this.t*h.v+h.p*2)>-0.1; }
  _blockOrt(h){ const s = Math.sin(this.t*h.v+h.p)*(this.w/2-0.35); return h.quer ? [h.x+s,h.z] : [h.x,h.z+s]; }

  /** Abstand zum Dreharm (dreht sich um einen Pfosten an der Wand) */
  _armAb(h, x, z){ const w = h.p*2+this.t*h.v, s = Math.sin(w), c = Math.cos(w), dx = x-h.px, dz = z-h.pz, u = klemm(dx*s+dz*c,0,h.l); return hyp(dx-s*u,dz-c*u); }
  /** Wie weit ragt der Arm in den Gang (0 … 1), t Sekunden später */
  _armQuer(h, t){ const w = h.p*2+(this.t+t)*h.v; return h.quer ? Math.sin(w)*Math.sign(h.x-h.px) : Math.cos(w)*Math.sign(h.z-h.pz); }

  // ----- Eingabe: Punkt unter der Maus -----
  _maus(){ if(!this._cam || !this.mouse.inside) return null; const t = this.strahl(this.mouse.x,this.mouse.y,[this.ebene]); return t ? { x:Math.round(t.point.x*100)/100, z:Math.round(t.point.z*100)/100 } : null; }
  netzMehr(){ const m = this._maus(); return m && !istTouch() ? { mm:1, mx:m.x, mz:m.z } : {}; }
  zug(p, dt){
    p.los_ -= dt; let vx = 0, vz = 0; p.stats.t = this.spiel;
    if(this.phase==='play' && !p.ziel && p.los_<=0){
      if(p.bot) [vx,vz] = this._botV(p,dt); else { const N = eingabe(p), i = this._mensch(p), l = hyp(i.x,i.z); let m = N ? (N.mm ? { x:N.mx||0, z:N.mz||0 } : null) : p.m.human===0 && !istTouch() ? this._maus() : null; if(l>0.1){ vx = i.x*VMAX*0.85; vz = i.z*VMAX*0.85; p.taste_ = 0.4; } else if(m && !((p.taste_ -= dt)>0)){ const dx = m.x-p.pos.x, dz = m.z-p.pos.z, d = hyp(dx,dz), v = Math.min(VMAX,Math.max(0,d-0.12)*2.8); if(d>0.05){ vx = dx/d*v; vz = dz/d*v; } } }
    }
    const k = 1-Math.exp(-dt*11); p.vel.x += (vx-p.vel.x)*k; p.vel.z += (vz-p.vel.z)*k; p.pos.x += p.vel.x*dt; p.pos.z += p.vel.z*dt; p.y = RK*2-0.03; if(hyp(p.vel.x,p.vel.z)>0.8) p.face = Math.atan2(p.vel.x,p.vel.z); p.moving = hyp(p.vel.x,p.vel.z)>0.6;
    if(this.phase!=='play' || p.ziel || p.los_>0) return;
    let schlag = this._ab(p.pos.x,p.pos.z)>this.w/2-RK*0.55; for(const h of this.hi){ if(h.art==='tor'){ const l = h.quer ? Math.abs(p.pos.z-h.z) : Math.abs(p.pos.x-h.x), q = h.quer ? Math.abs(p.pos.x-h.x) : Math.abs(p.pos.z-h.z); if(l<0.3 && q<this.w/2 && this._an(h)) schlag = true; } else if(h.art==='arm'){ if(this._armAb(h,p.pos.x,p.pos.z)<0.08+RK*0.8) schlag = true; } else { const [x,z] = this._blockOrt(h); if(hyp(p.pos.x-x,p.pos.z-z)<0.52+RK*0.8) schlag = true; } }
    if(schlag) return this._schlag(p);
    for(let c=p.cp+1;c<this.cps.length;c++){ const q = this.kn[this.cps[c]]; if(hyp(p.pos.x-q.x,p.pos.z-q.z)<0.95){ p.cp = c; if(p.m.human!=null){ this.klang.gut(); this.effekt.welle({ x:q.x, y:0, z:q.z },'#5dd8ff',1.8); } } }
    if(hyp(p.pos.x-this.ziel_.x,p.pos.z-this.ziel_.z)<this.w/2*0.8){ p.ziel = ++this.fertig; if(!p.n) p.stats.sauber++; if(p.ziel===1){ p.stats.erster++; this.rest = REST; } this.effekt.konfetti({ x:p.pos.x, y:1, z:p.pos.z },40); this.klang.gut(); this.feed(`${p.ziel}. ${p.m.name}`,p.m.color); if(p.m.human!=null) this.banner(`Platz ${p.ziel}!`,p.n ? `mit ${p.n} ${p.n===1 ? 'Schlag' : 'Schlägen'}` : 'ohne einen Schlag',1800,'#ffe08a'); }
  }
  _schlag(p){ p.n++; p.stats.schlaege++; this.effekt.blitz({ x:p.pos.x, y:0.6, z:p.pos.z },'#ffe08a',4); this.effekt.funken({ x:p.pos.x, y:0.5, z:p.pos.z },['#ffd23f','#ffffff','#ff8a3a'],20,{ v:5, hoch:4 }); if(p.m.human!=null){ this.klang.ton(90,0.3,{ art:'sawtooth', vol:0.16, zu:1.6 }); this.klang.rausch(0.25,{ vol:0.2, f:5000, bis:900 }); this.ruettel(0.6); this.zahl({ x:p.pos.x, y:2, z:p.pos.z },'Bzzt!','#ffd23f'); } const q = this.kn[this.cps[p.cp]]; p.pos.x = q.x; p.pos.z = q.z; p.vel.set(0,0,0); p.los_ = 0.75; p.wi = this.cps[p.cp]+1; p.fehl = 0; }
  regie(dt){ if(this.rest!=null) this.rest -= dt; if(this.players.every(p=>p.ziel) || this.rest!=null && this.rest<=0 || this.spiel>110) this.rundeVorbei(this.players.filter(p=>p.ziel===1)); }
  /** Fortschritt: welcher Wegknoten liegt am nächsten */
  _weit(p){ if(p.ziel) return 100-p.ziel; let b = 0, d = 3.4; this.kn.forEach((q,i)=>{ const e = hyp(p.pos.x-q.x,p.pos.z-q.z); if(e<d){ d = e; b = i; } }); return Math.max(this.cps[p.cp],b); }
  _rang(){ const w = new Map(this.players.map(p=>[p,this._weit(p)])); return [...this.players].sort((a,b)=>w.get(b)-w.get(a) || a.n-b.n || a.i-b.i); }
  rundenPunkte(p){ return this.players.length-1-this._rang().indexOf(p); }
  rundeText(w){ return w[0] ? [w[0].m.name,'war zuerst am Ziel'] : ['Zeit vorbei','Niemand kam an']; }
  spannung(){ return this.rest!=null ? 1 : klemm(this.spiel/45,0,0.8); }
  statusText(me){ return this.rest!=null ? [`Noch ${Math.max(0,Math.ceil(this.rest))} Sekunden`,!me?.ziel] : me ? `${me.n} ${me.n===1 ? 'Schlag' : 'Schläge'} · Platz ${this._rang().indexOf(me)+1}` : 'Ruhige Hand!'; }
  _botV(p, dt){
    const q = this.kn[Math.min(p.wi,this.len)], L = this.level; let dx = q.x-p.pos.x, dz = q.z-p.pos.z; const d = hyp(dx,dz); if(d<0.45 && p.wi<this.len){ p.wi++; p.ai.o = rnd(-0.35,0.35); if(Math.random()<L.fehler*0.09) p.fehl = rnd(0.25,0.5); }
    p.warte_ = false; for(const h of this.hi){ if(h.i!==p.wi-1) continue; const vor = (h.x-p.pos.x)*dx+(h.z-p.pos.z)*dz, e = hyp(h.x-p.pos.x,h.z-p.pos.z); if(vor>0 && e<(h.art==='arm' ? 2.5 : 1.75) && e>(h.art==='arm' ? 2.05 : 0.7)){ if(h.art==='tor'){ const s0 = Math.sin((this.t+0.1)*h.v+h.p*2), s1 = Math.sin((this.t+0.65)*h.v+h.p*2); if(s0>-0.2 || s1>-0.2) p.warte_ = Math.random()>L.fehler*0.01; } else if(h.art==='arm'){ let zu_ = false; for(let s=0.05;s<1;s+=0.1) if(this._armQuer(h,s)>0.12) zu_ = true; if(zu_) p.warte_ = Math.random()>L.fehler*0.01; } else { const s = Math.sin((this.t+0.28)*h.v+h.p); if(Math.abs(s)<0.8) p.warte_ = Math.random()>L.fehler*0.012; } } }
    if(p.warte_) return [0,0]; if((p.fehl||0)>0){ p.fehl -= dt; const s = p.i%2 ? 1 : -1; return [dx/(d||1)*4-dz/(d||1)*4.4*s,dz/(d||1)*4+dx/(d||1)*4.4*s]; } const v = Math.min(VMAX*0.92,(3.3+L.tempo*1.4-L.denk*3))*(d<1 ? 0.8 : 1); const bl = this.hi.find(h=>h.art==='block' && h.i===p.wi-1 && hyp(h.x-p.pos.x,h.z-p.pos.z)<1.3); if(bl){ const [bx,bz] = this._blockOrt(bl), s = this.w/2-0.55; if(bl.quer) dx += (bx>bl.x ? -s : s); else dz += (bz>bl.z ? -s : s); } const l = hyp(dx,dz)||1; return [dx/l*v,dz/l*v];
  }

  // ----- Anzeige -----
  figur(p){ const g = this.kugeln[p.i], u = g.userData; g.position.set(p.pos.x,0,p.pos.z); u.k.rotation.x += p.vel.z*0.03; u.k.rotation.z -= p.vel.x*0.03; p.ring.visible = false; p.body.position.y = p.y+(p.moving ? Math.abs(Math.sin(this.t*12))*0.05 : 0); if(p.los_>0 && p.n) p.body.rotation.z = Math.sin(this.t*60)*0.2; }
  optik(dt){
    this.zielS.visible = this.phase!=='end' && this.phase!=='over'; this.weltTick(dt); const me = this._me(); for(const h of this.hi){ if(h.art==='tor'){ const an = this._an(h), l = h.o.userData.l, bald = !an && Math.sin((this.t+0.35)*h.v+h.p*2)>-0.1; l.visible = an || bald && Math.sin(this.t*50)>0.3; l.scale.y = l.scale.z = an ? 1+Math.sin(this.t*40)*0.3 : 0.3; } else if(h.art==='arm'){ h.o.rotation.y = h.p*2+this.t*h.v; } else { const [x,z] = this._blockOrt(h); h.o.position.set(x,0.55,z); h.o.rotation.x += dt*3; h.o.rotation.y += dt*2; } }
    this.ringe.forEach((m,i)=>{ const an = me && me.cp>i; m.material.color.set(an ? '#5dffa0' : '#5dd8ff').multiplyScalar(2); m.scale.setScalar(1+Math.sin(this.t*3+i)*0.06); }); this.leiste?.setze(this.players,p=>p.ziel ? 1 : this._weit(p)/this.len);
    const m = me && !me.ziel && this.phase==='play' && !istTouch() ? this._maus() : null; this.linie.visible = !!m; if(m){ const dx = m.x-me.pos.x, dz = m.z-me.pos.z, d = hyp(dx,dz); this.linie.position.set((m.x+me.pos.x)/2,0.05,(m.z+me.pos.z)/2); this.linie.scale.set(0.07,1,Math.max(0.01,d)); this.linie.rotation.y = Math.atan2(dx,dz); }
  }
  kamera(dt, cam){
    const zwei = this.zweiMenschen(), me = this._me(), a = cam.aspect<1.2 ? 1.35/cam.aspect : 1; let x = 0, z = 0, h; const [W,D] = this.breit || [30,25], ganz = Math.max(D*0.98,W/Math.max(0.6,cam.aspect)*1.0)*1.08; if(!me || zwei || me.ziel || this.phase==='bereit' || this.phase==='end') h = ganz; else { h = Math.min(ganz,(13.5+this.zoom.ist*0.45)*a); const k = h<ganz ? 1 : 0; x = me.pos.x*0.85*k; z = me.pos.z*0.85*k; }
    this._fov(cam,46); const q = 1-Math.exp(-dt*(this._kx==null ? 1e3 : 4)); this._kx = zu(this._kx ?? x,x,4,dt); this._kz = zu(this._kz ?? z,z,4,dt); this._kh = zu(this._kh ?? h,h,3,dt); this.zoom.update(dt); cam.position.set(this._kx,this._kh,this._kz+this._kh*0.36); cam.lookAt(this._kx,0,this._kz+0.4); return true;
  }
}
