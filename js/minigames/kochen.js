// Minispiel „Kochduell“ (zwei Teams, 2–8 Spieler, Jans Liste): Gemeinsam die Zutaten in der richtigen Reihenfolge in den Topf werfen.
// Jede Küche ist gleich aufgebaut. Zutat aus der Kiste holen, zum Topf bringen, werfen. Falsche Zutat: Der Topf spuckt sie aus und ihr verliert Zeit.
import * as THREE from 'three';
import { Basis, klemm, hyp, winkel, klotzWand } from './basis.js';
import { V, rnd, pick, TAU, neon, stoff, klotz, schild, mat4, teil, fuege, bodenkarte } from './kulisse.js';
import { mische } from './netz.js';
import { weltBau, Sammler } from './welt.js';
import { mitTeams, leibchen, TEAM } from './teams.js';

export const INFO = {
  id:'kochen', name:'Kochduell', kategorie:'2 gegen 2', spieler:[2,8], ort:'Inselküche', akzent:'#ffb347', musik:'kochen',
  regeln:'Werft die Zutaten in der richtigen Reihenfolge in euren Topf. Wer zuerst fünf Gerichte kocht, gewinnt.',
  tempo:7.2, sprung:7, schwer:21, keinFall:true, tod:-1e9, geist:null, neigung:0.75, sicht:62, zoom:{ start:11, max:22 }, flug:{ r:25, h:18, blick:0 }, staub:'#ffe8c8',
  tasten:{ d:'Nehmen / Werfen', D:'NEHMEN' }, hilfe:'Laufen: WASD · Zutat nehmen und in den Topf werfen: Linksklick', rundenText:'Jede Runde stehen die Kisten woanders und die Rezepte werden länger.',
  anleitung:[ { title:'Rezept lesen', text:'Über eurem Topf steht, was als Nächstes hinein muss. Von links nach rechts!' }, { title:'Holen und werfen', text:'Linksklick an der Kiste nimmt eine Zutat, Linksklick Richtung Topf wirft sie.' }, { title:'Teilt euch auf', text:'Einer holt schon die nächste, während der andere wirft. Falsches fliegt zurück!' } ],
  css:`.mg.bs .kr{position:absolute;top:150px;left:50%;transform:translateX(-50%);display:flex;gap:7px;padding:8px 14px;border-radius:16px;background:rgba(10,10,38,.72);border:2px solid var(--c)} .mg.bs .kr span{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;font-size:27px;background:rgba(255,255,255,.12)} .mg.bs .kr .ok{opacity:.28} .mg.bs .kr .jetzt{background:#fff;transform:scale(1.18);box-shadow:0 0 16px var(--c)} .mg.bs.kochen .mg-status{display:none} body .mg.bs.zt.kochen .mg-banner{top:50%!important} @media(max-width:700px){.mg.bs .kr{top:215px} .mg.bs .kr span{width:32px;height:32px;font-size:20px}}`,
};
const KX = [-8.6,8.6], BR = 7.6, TI = 7.4, ZIEL = 5, ZEIT = 100;
const ZUT = [ { n:'Tomate', e:'🍅', f:'#ff4a3d' }, { n:'Karotte', e:'🥕', f:'#ff8a2a' }, { n:'Käse', e:'🧀', f:'#ffd23f' }, { n:'Pilz', e:'🍄', f:'#e86a5a' }, { n:'Brokkoli', e:'🥦', f:'#3fbf5a' }, { n:'Fisch', e:'🐟', f:'#5ab4ff' } ];
function zutatGeo(i){
  const T = (g,f,m)=>teil(g,f,m || mat4(0,0,0)), K = (r,w=18,h=14)=>new THREE.SphereGeometry(r,w,h), Z = (a,b,h,n=16)=>new THREE.CylinderGeometry(a,b,h,n);
  if(i===0) return fuege([T(K(0.34),'#ff4a3d',mat4(0,0,0,0,0,0,1,0.86,1)),T(new THREE.ConeGeometry(0.16,0.12,5),'#3fae4a',mat4(0,0.3,0))]);
  if(i===1) return fuege([T(new THREE.ConeGeometry(0.17,0.75,16),'#ff8a2a',mat4(0,-0.05,0,Math.PI)),...[-1,0,1].map(q=>T(new THREE.ConeGeometry(0.05,0.3,6),'#4fc85a',mat4(q*0.07,0.44,0,0,0,-q*0.35)))]);
  if(i===2){ const s = new THREE.Shape(); s.moveTo(0,0); s.lineTo(0.75,0); s.lineTo(0.75,0.4); s.lineTo(0,0.1); s.closePath(); return fuege([T(new THREE.ExtrudeGeometry(s,{ depth:0.42, bevelEnabled:true, bevelSize:0.03, bevelThickness:0.03, bevelSegments:2 }),'#ffd23f',mat4(-0.38,-0.2,-0.21)),...[[0.12,-0.02],[0.28,0.05],[0,-0.09]].map(([x,y])=>T(K(0.07,10,8),'#f0b020',mat4(x,y,0.22)))]); }
  if(i===3) return fuege([T(Z(0.13,0.17,0.36),'#fff0dc',mat4(0,-0.14,0)),T(new THREE.SphereGeometry(0.36,20,10,0,TAU,0,Math.PI/2),'#e8503f',mat4(0,0.02,0)),...[[0,0.34,0],[0.2,0.25,0.12],[-0.19,0.25,0.14],[0.02,0.22,-0.26]].map(([x,y,z])=>T(K(0.06,10,8),'#ffffff',mat4(x,y,z)))]);
  if(i===4) return fuege([T(Z(0.1,0.14,0.36),'#a8dc7a',mat4(0,-0.18,0)),...[[0,0.16,0,0.24],[0.2,0.06,0.05,0.18],[-0.2,0.07,0.04,0.18],[0.03,0.08,0.2,0.18],[0,0.08,-0.2,0.18]].map(([x,y,z,r])=>T(new THREE.IcosahedronGeometry(r,1),'#3fbf5a',mat4(x,y,z)))]);
  return fuege([T(K(0.3),'#5ab4ff',mat4(0,0,0,0,0,0,1.35,0.75,0.5)),T(new THREE.ConeGeometry(0.22,0.3,4),'#3a8ae0',mat4(-0.5,0,0,0,0,-Math.PI/2,1,1,0.35)),...[-1,1].map(q=>T(K(0.05,10,8),'#10203a',mat4(0.27,0.06,q*0.12)))]);
}
export class CookOff extends mitTeams(Basis) {
  constructor(o){ super(o, INFO); this.R = 17; this.klotze = []; this.flug_ = []; this._welt(); }
  mitte(){ return { x:0, y:0, z:0, r:13.5 }; }
  kameraGrenze(p){ p.y = Math.max(p.y,1); }
  _welt(){
    weltBau(this, { welt:'strand', weltFarben:{ y:-20, innen:64 }, farben:['#ffb347',TEAM[0].f,TEAM[1].f], nebel:'#bfeaff', dichte:0.0016, himmel:{ oben:'#2a78e0', mitte:'#6ac4f4', glut:'#fff0c8', unten:'#7ad8ec', wolken:'#ffffff', sterne:0, sonne:{ d:[-0.5,0.4,-0.8], r:0.07, farbe:'#fffbe0', farbe2:'#ffe89a' } }, licht:{ oben:'#ffffff', unten:'#8ac0d0', hemi:1.7, sonne:'#fff4dc', stark:2.5, bereich:20, von:[-8,24,12] }, fans:{ r:22.5, y:-1, bogen:[[3.7,5.72]], licht:'#ffb347', farbe:'#2f8fa8' } });
    this.zg = ZUT.map((_,i)=>zutatGeo(i)); this.zm = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.45 }); const S = new Sammler();
    for(const t of [0,1]){ const x = KX[t], f = TEAM[t].f; S.kiste(x,-1.3,0,BR*2+0.6,1.3,TI*2+0.6,'#fff2e0',0.5); for(let i=0;i<8;i++) for(let j=0;j<8;j++) S.neon(x+(i-3.5)*1.88,0.006,(j-3.5)*1.84,1.84,0.01,1.8,(i+j)%2 ? '#f4e4d0' : t ? '#f0a8c8' : '#a8d8ee',0.82); for(const q of [-1,1]) S.neon(x,0.02,q*(TI+0.12),BR*2+0.4,0.06,0.12,f).neon(x+q*(BR+0.12),0.02,0,0.12,0.06,TI*2+0.4,f); S.rohr(x,0,0,1.75,0.5,'#5a4a70',1.75,40).glut(new THREE.TorusGeometry(1.5,0.1,8,44).rotateX(Math.PI/2),'#ff6a2a',mat4(x,0.52,0),2.4).rohr(x,0.55,0,1.15,1.25,'#dfe4f4',1.4,40).geo(new THREE.TorusGeometry(1.4,0.1,10,48).rotateX(Math.PI/2),'#ffffff',mat4(x,1.82,0)); for(const q of [-1,1]) S.geo(new THREE.TorusGeometry(0.3,0.08,10,20),'#ffffff',mat4(x+q*1.52,1.4,0)); S.rohr(x,1.55,0,1.32,0.06,t ? '#ff8ac0' : '#7ad8ff',1.32,40); }
    S.kiste(0,-2.6,0,30,1.3,12,'#5a3a8a',0.8); this.world.add(S.netz()); this.klotze = KX.map(x=>({ x, z:0, r:1.75, h:1.9 })); this.kisten = [0,1].map(t=>ZUT.map((z,i)=>{ const g = new THREE.Group(), b = new THREE.Mesh(klotz(1.5,0.8,1.2,0.14,0.05),stoff('#a8703a',{ roughness:0.7, metalness:0 })), r = new THREE.Mesh(new THREE.BoxGeometry(1.56,0.1,1.26),neon(z.f,1.3)), s = new THREE.Mesh(this.zg[i],this.zm); b.position.y = 0; b.castShadow = true; r.position.y = 0.78; g.add(b,r); for(const [x,q,a] of [[-0.36,0.18,0.4],[0.34,0.2,2.1],[0,-0.22,4]]){ const m = new THREE.Mesh(this.zg[i],this.zm); m.position.set(x,1,q); m.rotation.set(0.3,a,0.2); g.add(m); } s.position.y = 2.05; s.scale.setScalar(1.35); g.add(s); g.userData = { s }; this.buehne.add(g); return g; }));
    this.rez = [0,1].map(t=>{ const g = new THREE.Group(); g.position.set(KX[t],4.4,0); const hint = schild(5.4,1.35,'','#ffffff',{ hell:0.6 }); hint.renderOrder = 2; g.add(hint); g.userData = { l:Array.from({ length:6 },()=>{ const m = new THREE.Mesh(this.zg[0],this.zm); m.renderOrder = 3; g.add(m); return m; }), hint }; this.buehne.add(g); return g; });
  }
  hudBau(H){ const e = this.krE = document.createElement('div'); e.className = 'kr'; H.extra.append(e); }
  statistik(){ return { rein:0, falsch:0, gerichte:0 }; }
  auszeichnungen(){ return [ { title:'Sternekoch', stat:'rein', min:5, text:v=>`${v} Zutaten in den Topf` }, { title:'Küchenchaos', stat:'falsch', min:2, text:v=>`${v}× falsch gewürzt` } ]; }
  aufbau(){
    const P = mische([[-5.9,-5.6],[0,-6.4],[5.9,-5.6],[-5.9,5.6],[0,6.4],[5.9,5.6]]); this.klotze.length = 2; this.ort = P; this.kisten.forEach((l,t)=>l.forEach((g,i)=>{ const x = KX[t]+P[i][0]*(t ? -1 : 1), z = P[i][1]; g.position.set(x,0,z); this.klotze.push({ x, z, w:1.5, d:1.2, h:0.9 }); })); this.k = [0,1].map(()=>({ n:0, i:0, r:null, aerger:0, froh:0 })); this.rezepte = Array.from({ length:12 },(_,j)=>{ const n = Math.min(6,3+this.runde+(j>2 ? 1 : 0)), r = []; while(r.length<n){ const z = Math.floor(rnd(0,6)); if(z!==r[r.length-1]) r.push(z); } return r; }); for(const f of this.flug_) f.o.removeFromParent(); this.flug_ = []; for(const t of [0,1]) this.k[t].r = this._rez(t,0); this._karte = '';
  }
  aufraeumen(){ this.flug_ = []; }
  teamPlatz(t, k, von){ const a = (k+0.5)/von*TAU; return { x:KX[t]+Math.cos(a)*3.6, z:Math.sin(a)*3.6, y:0, face:Math.atan2(-Math.cos(a),-Math.sin(a)) }; }
  teamBereit(){ for(const p of this.players){ p.hat = null; p.sperr = 0; leibchen(p); const m = p.trag = new THREE.Mesh(this.zg[0],this.zm); m.position.set(0,1.05,0.62); m.scale.setScalar(1.1); m.visible = false; m.castShadow = true; p.body.add(m); } }
  boden(){ return 0; }
  waende(p){ klotzWand(p,this.klotze); const x = KX[p.team]; p.pos.x = klemm(p.pos.x,x-BR+0.3,x+BR-0.3); p.pos.z = klemm(p.pos.z,-TI+0.3,TI-0.3); }
  _nahKiste(p){ let b = -1, m = 2.05; this.kisten[p.team].forEach((g,i)=>{ const d = hyp(g.position.x-p.pos.x,g.position.z-p.pos.z); if(d<m){ m = d; b = i; } }); return b; }
  aktion(p){
    if(p.sperr>0) return false; const i = this._nahKiste(p), x = KX[p.team], d = hyp(p.pos.x-x,p.pos.z); if(p.hat==null){ if(i<0) return false; p.hat = i; p.sperr = 0.25; this.klang.ton(520+i*60,0.09,{ vol:0.08 }); return; }
    if(i>=0 && d>4){ p.hat = i===p.hat ? null : i; p.sperr = 0.25; this.klang.ton(380,0.08,{ vol:0.07 }); return; } p.sperr = 0.3; p.armT = 0.3; const a = Math.atan2(x-p.pos.x,-p.pos.z), trifft = Math.abs(winkel(a-p.face))<0.75 && d<7.2, w = trifft ? d-0.2 : 4, f = trifft ? a : p.face, o = new THREE.Mesh(this.zg[p.hat],this.zm); o.castShadow = true; this.buehne.add(o); this.flug_.push({ o, p, z:p.hat, t:0, d:0.32+w*0.045, x0:p.pos.x, z0:p.pos.z, x1:p.pos.x+Math.sin(f)*w, z1:p.pos.z+Math.cos(f)*w, trifft }); p.hat = null; this.klang.wusch();
  }
  /** Rezept Nummer n; wer in Unterzahl kocht, braucht eine Zutat weniger */
  _rez(t, n){ const r = this.rezepte[n%12]; return this.ausgleich(t)>1 && r.length>2 ? r.slice(0,-1) : r; }
  immer(dt){ for(const p of this.players) if(this.ausgleich(p.team)>1 && !(p.tempoT>0.1)){ p.tempoT = 0.1; p.tempoK = 1.2; }   // zu zweit gegen drei: etwas schneller auf den Beinen
   
    for(const p of this.players) p.sperr -= dt; for(const K of this.k){ K.aerger -= dt; K.froh -= dt; }
    for(let i=this.flug_.length-1;i>=0;i--){ const f = this.flug_[i]; f.t += dt; const u = Math.min(1,f.t/f.d); f.o.position.set(f.x0+(f.x1-f.x0)*u,1.2+(f.trifft ? 0.5*u : -1.1*u)+Math.sin(u*Math.PI)*1.9,f.z0+(f.z1-f.z0)*u); f.o.rotation.set(f.t*9,f.t*5,0); if(u<1) continue; f.o.removeFromParent(); this.flug_.splice(i,1); if(!f.trifft){ this.effekt.funken({ x:f.x1, y:0.2, z:f.z1 },ZUT[f.z].f,10); this.klang.treffer(0.1); continue; } if(this.phase!=='play') continue; const t = f.p.team, K = this.k[t], q = { x:KX[t], y:1.7, z:0 };
      if(K.froh>0 || K.r[K.i]!==f.z){ if(K.froh>0){ this.effekt.funken(q,ZUT[f.z].f,8); continue; } K.aerger = 1; f.p.stats.falsch++; if(K.i>0) K.i--; this.klang.schlecht(); this.klang.knall(0.4); this.effekt.funken(q,[ZUT[f.z].f,'#7a5a4a'],26,{ v:6, hoch:9 }); this.effekt.hauch(q,'#6a5a7a',8,{ gross:1.8, hoch:3 }); this.zahl({ ...q, y:3 },'Falsch!','#ff8a8a'); this.feed(`${f.p.m.name}: falsche Zutat`,TEAM[t].f); if(f.p.m.human!=null) this.ruettel(0.4); continue; }
      K.i++; f.p.stats.rein++; this.effekt.funken(q,[ZUT[f.z].f,'#ffffff'],14,{ v:3, hoch:6 }); this.effekt.hauch(q,'#ffffff',4,{ gross:1.2, hoch:2.4, a:0.5 }); this.klang.ton(440+K.i*90,0.18,{ vol:0.1, zu:1.3 }); if(K.i>=K.r.length){ K.n++; K.froh = 1.1; for(const p of this.team(t)) p.stats.gerichte++; this.teamStand(t,K.n); this.klang.gut(); this.effekt.konfetti({ x:KX[t], y:3, z:0 },46); this.jubel?.(1); this.banner('Gericht fertig!',`${TEAM[t].name}: ${K.n} von ${ZIEL}`,1000,TEAM[t].f); if(K.n>=ZIEL) return this.teamVorbei(t); } }
    for(const K of this.k) if(K.froh<=0 && K.i>=K.r.length){ K.i = 0; K.r = this._rez(this.k.indexOf(K),K.n); }
  }
  regie(){ if(this.spiel>=ZEIT){ const w = K=>K.n*10+K.i, [a,b] = this.k; this.teamVorbei(w(a)===w(b) ? null : w(a)>w(b) ? 0 : 1); } }
  rundeText(w){ const [a,b] = super.rundeText(w); return [a, this.sieg==null ? b : `kocht ${this.k[this.sieg].n} ${this.k[this.sieg].n===1 ? 'Gericht' : 'Gerichte'}`]; }
  spannung(){ return klemm(Math.max(this.k[0].n,this.k[1].n)/ZIEL,this.spiel/ZEIT*0.8,1); }
  bot(p, dt){
    const K = this.k[p.team], L = this.level, A = p.ai, l = this.team(p.team); A.t -= dt; if(p.hat==null){ if(A.z==null || A.t<=0 && A.fuer!==K.n*10+K.i){ A.fuer = K.n*10+K.i; const vergeben = l.filter(o=>o!==p).map(o=>o.hat ?? o.ai?.z), R = K.r.slice(K.i); const frei = [...vergeben]; let z = null; for(const r of R){ const j = frei.indexOf(r); if(j>=0) frei[j] = -1; else { z = r; break; } } A.z = z ?? K.r[K.i] ?? 0; if(Math.random()<L.fehler*0.12) A.z = Math.floor(rnd(0,6)); A.t = 0.4; } } else A.z = null;
    const x0 = KX[p.team]; let zx, zz, akt = false, ziel = null; if(p.hat==null){ const g = this.kisten[p.team][A.z].position; zx = g.x; zz = g.z; if(hyp(zx-p.pos.x,zz-p.pos.z)<1.6 && this._nahKiste(p)===A.z){ akt = Math.random()<dt*(3+L.reflex*8); zx = p.pos.x; zz = p.pos.z; } } else { const a = Math.atan2(p.pos.z,p.pos.x-x0), dran = K.r[K.i]===p.hat && !(K.froh>0); zx = x0+Math.cos(a)*3; zz = Math.sin(a)*3; const d = hyp(p.pos.x-x0,p.pos.z); if(d<3.9){ ziel = { x:(x0-p.pos.x)/d, z:-p.pos.z/d }; if(dran && !this.flug_.some(f=>f.p.team===p.team)) akt = Math.random()<dt*(3+L.reflex*8); else if(!K.r.slice(K.i).includes(p.hat) && Math.random()<dt*0.6) p.hat = null; A.steh = dran ? 0 : (A.steh||0)+dt; if(A.steh>1.6 && l.every(o=>o.hat!==K.r[K.i] && (o===p || o.hat!=null || !o.bot))){ A.steh = 0; p.hat = null; } } }
    let x = zx-p.pos.x, z = zz-p.pos.z; const e = hyp(x,z); if(e<0.3){ x = z = 0; } else { x /= e; z /= e; const dx = x0-p.pos.x, dz = -p.pos.z, d = hyp(dx,dz); if(d<2.8 && dx*x+dz*z>0.3*d){ const s = dx*z-dz*x>0 ? 1 : -1; x = -dz/d*s; z = dx/d*s; } } return { x, z, ziel, aktion:akt };
  }
  figur(p){ const J = p.J; p.trag.visible = p.hat!=null; if(p.hat!=null){ p.trag.geometry = this.zg[p.hat]; if(J?.ArmL && p.armT<=0) J.ArmL.rotation.x = J.ArmR.rotation.x = -1.35; } }
  optik(dt){
    this.weltTick(dt); const t = this.t, me = this._me(), mt = me?.team ?? 0; this.kisten.forEach((l,q)=>l.forEach((g,i)=>{ const K = this.k[q], jetzt = K.r[K.i]===i && this.phase==='play', s = g.userData.s; s.position.y = 2.05+Math.sin(t*3+i)*0.08; s.rotation.y = t*1.4; s.scale.setScalar(jetzt && q===mt ? 1.7+Math.sin(t*8)*0.15 : 1.25); }));
    this.rez.forEach((g,q)=>{ const K = this.k[q], n = K.r.length; g.quaternion.copy(this._cam.quaternion); g.visible = q!==mt || !me; g.userData.l.forEach((m,i)=>{ m.visible = i<n; if(!m.visible) return; m.geometry = this.zg[K.r[i]]; m.position.set((i-(n-1)/2)*0.86,0,0.35); m.scale.setScalar(i===K.i ? 1.15 : i<K.i ? 0.35 : 0.8); }); }); for(const q of [0,1]) if(this.phase==='play' && Math.random()<dt*7) this.effekt.hauch({ x:KX[q]+rnd(-0.6,0.6), y:1.8, z:rnd(-0.6,0.6) },this.k[q].aerger>0 ? '#6a4a5a' : '#ffffff',1,{ gross:1, hoch:1.8, a:0.35, leben:1 });
    if(this.krE){ const K = this.k[mt], k = K.r.join()+K.i+mt+this.phase; if(k!==this._karte){ this._karte = k; this.krE.style.display = this.phase==='play' && me ? 'flex' : 'none'; this.krE.style.setProperty('--c',TEAM[mt].f); this.krE.replaceChildren(...K.r.map((z,i)=>{ const s = document.createElement('span'); s.textContent = ZUT[z].e; s.className = i<K.i ? 'ok' : i===K.i ? 'jetzt' : ''; return s; })); } }
    if(me && this.phase==='play'){ const i = this._nahKiste(me); this.koennen('n',me.hat!=null ? `${ZUT[me.hat].n} werfen` : i>=0 ? `${ZUT[i].n} nehmen` : 'Hol eine Zutat',me.hat!=null || i>=0 ? 1 : 0.1,'Linksklick',me.hat!=null ? ZUT[me.hat].f : TEAM[mt].f); } else this.koennen('n',null); this.uhr(this.phase==='play' ? ZEIT-this.spiel : null,ZEIT);
  }
}
