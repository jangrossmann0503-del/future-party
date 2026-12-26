// Minispiel „Neon-Hockey“ (1 gegen 1, 2–8 Spieler, Idee von Claude): Airhockey im Orbit, man steht selbst auf dem Schieber. Alle Paare spielen gleichzeitig.
import * as THREE from 'three';
import { klemm, hyp, eingabe } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { rnd, TAU, neon, stoff, mat4, teil, fuege } from './kulisse.js';
import { weltBau, Sammler } from './welt.js';
import { mitPaaren, DF } from './duelle.js';

export const INFO = {
  id:'hockey', name:'Neon-Hockey', kategorie:'1 gegen 1', spieler:[2,8], ort:'Orbitalhalle', akzent:'#4fe3ff', musik:'hockey', runden:3, abstand:17, bis:5, zeit:75,
  regeln:'Schieb die Scheibe ins Tor deines Gegners. Wer zuerst fünf Tore hat, gewinnt das Duell.',
  handy:{ stick:true, t:[['SCHLAG',0]] }, springen:false, geist:null, stupsen:false, freieMaus:true, tod:-1e9, keinFall:true, tasten:{ d:'Schmettern' }, cd:1.1, flug:{ r:26, h:10, blick:0 },
  hilfe:'WASD: gleiten · Leertaste: Schmettern', rundenText:'Jede Runde ein neuer Gegner. In Runde 3 sind zwei Scheiben im Spiel!', eigeneTasten:[['WASD','Gleiten'],['Leertaste / Linksklick','Schmettern'],['Pfeile + Enter','Spieler 2']],
  anleitung:[ { title:'Gleiten', text:'Du stehst auf dem Schieber und bleibst in deiner Hälfte.' }, { title:'Über Bande', text:'Die Scheibe prallt von der Bande ab. Spiel deinen Gegner aus!' }, { title:'Schmettern', text:'Leertaste: kurzer Vorstoß, damit wird der Schuss richtig hart.' } ],
};
const HX = 4.7, HZ = 7.6, TOR = 1.95, PR = 0.78, SR = 0.46, RC = 1.75;   // RC: Radius der runden Ecken, damit die Scheibe nirgends hängen bleibt

export class NeonHockey extends mitPaaren(Schiene) {
  constructor(o){ super(o, INFO); this.R = 18; this.weiterDanach = true; this._welt(); }
  mitte(){ return { x:this._schau()?.x || 0, y:0, z:0, r:12 }; }
  paarPlatz(q, s){ return { x:q?.x||0, z:s ? -HZ+2 : HZ-2, y:0.24, face:s ? 0 : Math.PI }; }
  _welt(){ weltBau(this, { welt:'orbit', weltFarben:{ planet:[-120,-250,-150] }, farben:['#4fe3ff',...DF], nebel:'#080c2a', himmel:{ oben:'#02030f', mitte:'#070a26', glut:'#141c58', unten:'#03040f', glutH:5, wolken:'#2a2a7a' }, dichte:0.0008, licht:{ oben:'#e8f4ff', unten:'#4a4ac8', hemi:1.5, stark:2, bereich:36, von:[-8,24,12] } });
    const g = fuege([teil(new THREE.CylinderGeometry(PR,PR+0.05,0.2,36),'#ffffff',mat4(0,0.12,0)),teil(new THREE.CylinderGeometry(PR-0.12,PR-0.12,0.03,32),'#2a3070',mat4(0,0.235,0))]); this.sg = g; this.rg_ = new THREE.TorusGeometry(PR,0.06,8,40).rotateX(Math.PI/2); this.pg = fuege([teil(new THREE.CylinderGeometry(SR,SR,0.16,32),'#ffffff',mat4(0,0.1,0)),teil(new THREE.CylinderGeometry(SR*0.62,SR*0.62,0.02,28),'#2a2050',mat4(0,0.19,0))]); }
  statistik(){ return { tore:0, schmetter:0 }; }
  auszeichnungen(){ return [ { title:'Torjäger', stat:'tore', min:4, text:v=>`${v} Tore geschossen` }, { title:'Schmetterling', stat:'schmetter', min:8, text:v=>`${v}× geschmettert` } ]; }
  /** Rundet die vier Ecken ab: o = { x (zur Feldmitte), z }, r = eigener Radius. Liefert die Richtung nach innen oder null */
  _ecke(o, r){ const cx = HX-RC, cz = HZ-RC, ax = Math.abs(o.x)-cx, az = Math.abs(o.z)-cz; if(ax<=0 || az<=0) return null; const d = hyp(ax,az), m = RC-r; if(d<=m) return null; const sx = Math.sign(o.x), sz = Math.sign(o.z), nx = ax/d, nz = az/d; o.x = sx*(cx+nx*m); o.z = sz*(cz+nz*m); return { x:-sx*nx, z:-sz*nz }; }
  aufbau(){
    const n = this._p.length; if(this._bn===n) return; this._bn = n; this.bau?.traverse(o=>o.geometry?.dispose()); this.bau?.removeFromParent(); const S = new Sammler();
    for(let i=0;i<n;i++){ const x = this.mitteX(i); S.kiste(x,-1.1,0,HX*2+1.6,1.1,HZ*2+1.6,'#3a34a0',0.5); for(const s of [0,1]){ const q = s ? -1 : 1, f = DF[s]; S.neon(x,0.004,q*HZ/2,HX*2,0.012,HZ-0.04,s ? '#3a1c66' : '#16357c',0.9); for(const b of [-1,1]){ const w = HX-TOR; S.kiste(x+b*(TOR+w/2+0.1),0,q*(HZ+0.2),w+0.4,0.55,0.4,'#f0f4ff',0.12).neon(x+b*(TOR+w/2+0.1),0.56,q*(HZ+0.2),w+0.3,0.05,0.16,f,2.2); S.kiste(x+b*(HX+0.2),0,q*HZ/2,0.4,0.55,HZ,'#f0f4ff',0.12).neon(x+b*(HX+0.2),0.56,q*HZ/2,0.16,0.05,HZ,f,2.2); S.kiste(x+b*TOR,0,q*(HZ+0.6),0.2,1.3,0.2,'#ffffff',0.05); } S.kiste(x,1.25,q*(HZ+0.6),TOR*2+0.2,0.2,0.2,'#ffffff',0.05).neon(x,1.4,q*(HZ+0.6),TOR*2,0.08,0.1,f,2.4).neon(x,0.02,q*HZ,TOR*2,0.02,0.18,f,2.6); S.glut(new THREE.RingGeometry(2.25,2.35,48,1,q>0 ? Math.PI : 0,Math.PI).rotateX(-Math.PI/2).scale(1,1,-1),f,mat4(x,0.02,q*HZ),1.4); }
      for(const a of [-1,1]) for(const b of [-1,1]){ const s = new THREE.Shape(); s.moveTo(HX+0.02,HZ+0.02); s.lineTo(HX+0.02,HZ-RC); s.absarc(HX-RC,HZ-RC,RC,0,Math.PI/2,false); s.lineTo(HX+0.02,HZ+0.02); const e = new THREE.ExtrudeGeometry(s,{ depth:0.55, bevelEnabled:false, curveSegments:18 }).rotateX(Math.PI/2).translate(0,0.55,0), l = new THREE.TorusGeometry(RC+0.02,0.06,8,24,Math.PI/2).rotateX(Math.PI/2).translate(HX-RC,0.57,HZ-RC); S.geo(e,'#f0f4ff',mat4(x,0,0,0,0,0,a,1,b)).glut(l,DF[b>0 ? 0 : 1],mat4(x,0,0,0,0,0,a,1,b),2.2); }
      S.neon(x,0.02,0,HX*2,0.02,0.1,'#ffffff',1.5).glut(new THREE.RingGeometry(1.3,1.42,48).rotateX(-Math.PI/2),'#ffffff',mat4(x,0.022,0),1.4); for(let a=0;a<5;a++) for(let b=0;b<8;b++) S.neon(x+(a-2)*1.75,0.016,(b-3.5)*1.85,0.06,0.006,0.06,'#ffffff',0.7); }
    this.bau = S.netz(); this.world.add(this.bau);
  }
  paarBereit(q){
    q.sch = q.d.map((a,s)=>{ const g = new THREE.Group(), m = new THREE.Mesh(this.sg,stoff('#ffffff',{ vertexColors:true, roughness:0.25, metalness:0.4 })), r = new THREE.Mesh(this.rg_,neon(DF[s],2.4)); m.castShadow = true; r.position.y = 0.16; g.add(m,r); this.rb.add(g); Object.assign(a,{ vx:0, vz:0, dash:0, cd:0, ox:a.x, oz:a.z, zx:0, zt:0 }); if(a.p) a.p.ring.visible = false; return g; });
    q.b = Array.from({ length:this.runde>=3 ? 2 : 1 },(_,i)=>{ const o = new THREE.Group(), m = new THREE.Mesh(this.pg,stoff('#ffffff',{ vertexColors:true, emissive:'#ffffff', emissiveIntensity:0.25 })), r = new THREE.Mesh(new THREE.TorusGeometry(SR,0.07,8,32).rotateX(Math.PI/2),neon(i ? '#ff9a3a' : '#ffe04a',2.6)); m.castShadow = true; r.position.y = 0.1; o.add(m,r); const sp = Array.from({ length:7 },(_,k)=>{ const s = new THREE.Mesh(new THREE.CircleGeometry(SR*(0.9-k*0.09),24).rotateX(-Math.PI/2),neon(i ? '#ff9a3a' : '#ffe04a',1.6,{ transparent:true, opacity:0.3-k*0.036, depthWrite:false })); this.rb.add(s); return s; }); this.rb.add(o); return { o, sp, h:[], x:0, z:0, vx:0, vz:0, w:0.6, i }; }); q.b.forEach((b,i)=>this._anstoss(q,b,(q.i+this.runde+i)%2));
  }
  _anstoss(q, b, s){ b.x = b.i ? 1.6 : 0; b.z = (s ? -1 : 1)*1.8; b.vx = b.vz = 0; b.w = 0.7; b.fk = b.frei = b.ft = 0; b.fx = 1e9; b.neu = true; }
  _roh(p){ const k = this.keys, h = p.m.human, T = this.touch, zwei = this.zweiMenschen(), an = (a,b)=>(k.has(a) || !zwei && k.has(b)) ? 1 : 0; let x, y; if(h===1){ x = an('ArrowRight')-an('ArrowLeft'); y = an('ArrowUp')-an('ArrowDown'); } else if(T.active){ x = T.x; y = -T.z; } else { x = an('KeyD','ArrowRight')-an('KeyA','ArrowLeft'); y = an('KeyW','ArrowUp')-an('KeyS','ArrowDown'); } const l = Math.max(1,hyp(x,y)), s = p.a?.seite ? -1 : 1; x /= l; y /= l; return zwei ? { x:-y, z:-x } : { x:x*s, z:-y*s }; }
  netzLies(){ const p = this._me(); return p && p.a && this._roh(p); }
  druck(p, a){ if(a===0) this._stoss(p); }
  klick(){ const p = this._me(); if(p) this._stoss(p); }
  _stoss(p){ if(p.a && p.a.cd<=0 && !p.q.zu) this.will(p,'s'); }
  tat(p, w){ const a = p.a; if(w==='s' && a && a.cd<=0 && !p.q.zu) this._dash(a); }
  _dash(a){ a.cd = 1.1; a.dash = 0.2; if(a.p) a.p.stats.schmetter++; this.klang.wusch(); }
  zug(p){ const a = p.a; if(!a) return; p.pos.x = a.x; p.pos.z = a.z; p.y = 0.24; p.moving = false; p.vel.set(0,0,0); if(this.phase!=='end') p.face = a.seite ? 0 : Math.PI; }
  _ki(q, a, dt){
    const L = this.level, v = a.seite ? -1 : 1; a.zt -= dt; if(a.zt<=0){ a.zt = 0.05+L.denk*0.16; let b = q.b[0]; for(const o of q.b) if(o.z*v+(o.vz*v>0 ? 2 : 0)>b.z*v+(b.vz*v>0 ? 2 : 0)) b = o; const kommt = b.vz*v>0.5, da = b.z*v>0; let tx, tz; if(da && !kommt || da && hyp(b.vx,b.vz)<7){ const lt = (a.lt ??= rnd(-1,1)), zx = Math.abs(lt)>0.55 ? Math.sign(lt)*(2*HX-rnd(-0.6,0.6)) : lt*1.7*TOR*0.9, dx = q.x+zx-(q.x+b.x), dz = -v*HZ-b.z, l = hyp(dx,dz)||1, hinten = (a.z-b.z)*v>0.4; tx = b.x-dx/l*(hinten ? -0.3 : 1.1); tz = b.z-dz/l*(hinten ? -0.3 : 1.3); if(hinten && a.cd<=0 && hyp(a.x-q.x-b.x,a.z-b.z)<1.7 && rnd(0,1)<0.5){ this._dash(a); a.lt = rnd(-1,1); } } else { if(kommt && !a.kom) a.irr = rnd(-1,1)*(0.9+L.fehler*2.6); a.kom = kommt; const t = kommt ? klemm((a.z-b.z)*v/Math.max(1,Math.abs(b.vz)),0,1.2) : 0; let x = b.x+b.vx*t; if(x>HX) x = 2*HX-x; if(x<-HX) x = -2*HX-x; tx = klemm(kommt ? x+(a.irr||0) : b.x*0.5,-TOR-0.5,TOR+0.5); tz = v*(HZ-1.7); } a.tx = tx+rnd(-1,1)*L.fehler*1.5; a.tz = tz; }
    const dx = (a.tx??0)+q.x-a.x, dz = (a.tz??a.z)-a.z, l = hyp(dx,dz), k = l>0.15 ? Math.min(1,l*1.6)/l*(0.62+L.reflex*0.22) : 0; return { x:dx*k, z:dz*k };
  }
  duell(q, dt, an){
    for(const a of q.d){ const p = a.p, v = a.seite ? -1 : 1; a.cd -= dt; a.dash -= dt; const i = !an ? { x:0, z:0 } : !p || p.bot ? this._ki(q,a,dt) : (N=>N ? { x:N.x||0, z:N.z||0 } : this._roh(p))(eingabe(p)), V = a.dash>0 ? 17 : 9.2, k = 1-Math.exp(-dt*(a.dash>0 ? 26 : 13)); let ix = i.x, iz = i.z; if(a.dash>0 && hyp(ix,iz)<0.2) iz = -v; a.vx += (ix*V-a.vx)*k; a.vz += (iz*V-a.vz)*k; const ax = a.x, az = a.z; a.x = klemm(a.x+a.vx*dt,q.x-HX+PR,q.x+HX-PR); a.z = a.z+a.vz*dt; a.z = v>0 ? klemm(a.z,0.35,HZ-PR) : klemm(a.z,-HZ+PR,-0.35); { const o = { x:a.x-q.x, z:a.z }; if(this._ecke(o,PR)){ a.x = q.x+o.x; a.z = o.z; } } a.vx = (a.x-ax)/dt; a.vz = (a.z-az)/dt; }
    if(!an) return; const viel = Math.ceil(dt*150), h = dt/viel;
    for(const b of q.b){ b.w -= dt; if(b.w>0) continue; for(let n=0;n<viel;n++){ b.x += b.vx*h; b.z += b.vz*h; const rx = HX-SR; if(Math.abs(b.x)>rx){ b.x = Math.sign(b.x)*rx; if(b.vx*b.x>0){ b.vx *= -0.92; this._bande(q,b); } } const rz = HZ-SR; if(Math.abs(b.z)>rz){ const s = b.z>0 ? 0 : 1; if(Math.abs(b.x)<TOR-0.1){ if(Math.abs(b.z)>HZ+SR){ this._tor(q,b,1-s); break; } b.x = klemm(b.x,-TOR+SR*0.7,TOR-SR*0.7); } else { b.z = Math.sign(b.z)*rz; if(b.vz*b.z>0){ b.vz *= -0.92; this._bande(q,b); } } }
        const E = this._ecke(b,SR); if(E){ const v = b.vx*E.x+b.vz*E.z; if(v<0){ b.vx -= E.x*v*1.9; b.vz -= E.z*v*1.9; this._bande(q,b); } }
        if(!(b.frei>0)) for(const a of q.d){ const dx = b.x-(a.x-q.x), dz = b.z-a.z, d = hyp(dx,dz), R = PR+SR; if(d<R && d>1e-6){ const nx = dx/d, nz = dz/d; b.x = a.x-q.x+nx*R; b.z = a.z+nz*R; const r = (b.vx-a.vx)*nx+(b.vz-a.vz)*nz; if(r<0){ const m = -1.75*r+(a.dash>0 ? 5 : 0.6); b.vx += nx*m; b.vz += nz*m; const V = hyp(b.vx,b.vz), M = 21+this.runde; if(V>M){ b.vx *= M/V; b.vz *= M/V; } b.letzt = a; const o = { x:q.x+b.x, y:0.3, z:b.z }; if(-r>5 && !(b.fk>0)){ b.fk = 0.12; this.effekt.funken(o,['#ffffff',DF[a.seite]],Math.min(18,-r|0),{ v:4, hoch:2 }); if(this._schau()===q){ this.klang.treffer(Math.min(0.5,-r/40)); if(-r>17) this.ruettel(0.25); } } } } }
        // Eingeklemmt zwischen Schieber und Bande: nicht die Scheibe, sondern der Schieber gibt nach
        b.x = klemm(b.x,-HX+SR,HX-SR); if(Math.abs(b.x)>TOR-0.1) b.z = klemm(b.z,-HZ+SR,HZ-SR); this._ecke(b,SR); if(!(b.frei>0)) for(const a of q.d){ const dx = b.x-(a.x-q.x), dz = b.z-a.z, d = hyp(dx,dz), e = PR+SR-d; if(e>1e-3 && d>1e-6){ a.x -= dx/d*e; a.z -= dz/d*e; } } }
      b.fk -= dt; b.frei -= dt; this._loesen(q,b,dt); const r = Math.exp(-dt*0.28); b.vx *= r; b.vz *= r; if(Math.abs(b.z)<0.4 && hyp(b.vx,b.vz)<0.6) b.vz += (b.z>=0 ? 1 : -1)*dt*2; }
    if(q.b.length>1){ const [a,b] = q.b, dx = b.x-a.x, dz = b.z-a.z, d = hyp(dx,dz); if(d<SR*2 && d>1e-6 && a.w<=0 && b.w<=0){ const nx = dx/d, nz = dz/d, r = (b.vx-a.vx)*nx+(b.vz-a.vz)*nz, e = (SR*2-d)/2; a.x -= nx*e; a.z -= nz*e; b.x += nx*e; b.z += nz*e; if(r<0){ a.vx += nx*r; a.vz += nz*r; b.vx -= nx*r; b.vz -= nz*r; } } }
  }
  /** Liegt die Scheibe länger am Rand fest, schubst ein Luftstoß sie zurück ins Feld */
  _loesen(q, b, dt){
    if(hyp(b.x-(b.fx??1e9),b.z-(b.fz??0))>1.2){ b.fx = b.x; b.fz = b.z; b.ft = 0; return; } b.ft += dt; const rand = Math.abs(b.x)>HX-1.3 || Math.abs(b.z)>HZ-1.5; if(b.ft<(rand ? 1.3 : 5)) return;
    b.ft = 0; b.frei = 0.4; const l = hyp(b.x,b.z)||1; b.vx = -b.x/l*8; b.vz = -b.z/l*8 || 5; this.effekt.welle({ x:q.x+b.x, y:0.1, z:b.z },'#ffe04a',1.6); if(this._schau()===q) this.klang.boing(); }
  _bande(q, b){ if(this._schau()===q && hyp(b.vx,b.vz)>3) this.klang.ton(320,0.06,{ vol:0.06 }); }
  _tor(q, b, s){ const o = { x:q.x+b.x, y:0.6, z:b.z }; this.effekt.funken(o,['#ffffff',DF[s]],40,{ v:9, hoch:7, gross:0.25 }); const a = q.d[s]; if(a.p) a.p.stats.tore++; this.punkt(q,s); this._anstoss(q,b,1-s); const me = this._me(); if(me?.q===q && !q.zu){ this.ruettel(0.5); this.banner(s===me.a.seite ? 'Tor!' : 'Gegentor!','',800,DF[s]); } }
  figur(p){ const a = p.a; if(!a) return; p.body.rotation.x = klemm(a.vz*0.02,-0.25,0.25)*(a.seite ? 1 : -1); p.body.rotation.z = klemm(a.vx*0.02,-0.25,0.25)*(a.seite ? -1 : 1); }
  optik(dt){ this.weltTick(dt); this._dlNeu(); for(const q of this.paare){ q.d.forEach((a,s)=>{ q.sch[s].position.set(a.x,0,a.z); if(a.rob) a.rob.position.set(a.x,0.24,a.z); }); for(const b of q.b){ if(b.neu){ b.neu = false; b.h = []; } const y = b.w>0 ? 2.6*Math.max(0,b.w-0.2) : 0; b.o.position.set(q.x+b.x,y,b.z); b.h.unshift([b.x,b.z]); if(b.h.length>15) b.h.pop(); b.sp.forEach((m,k)=>{ const h = b.h[Math.min(b.h.length-1,(k+1)*2)]; m.visible = !!h && b.w<=0; if(h) m.position.set(q.x+h[0],0.03+k*0.001,h[1]); }); } } const me = this._me(); if(me?.a) this.koennen('s',this.phase==='play' && !me.q.zu ? 'Schmettern' : null,1-Math.max(0,me.a.cd)/1.1,'Leertaste',DF[me.a.seite]); this.uhr(this.phase==='play' ? INFO.zeit-this.spiel : null,INFO.zeit); }
  statusText(me){ return me?.q?.zu && this.phase==='play' ? 'Du schaust zu' : 'Erster mit 5 Toren'; }
  kamera(dt, cam){ const q = this._schau(), me = this._me(); if(!q) return true; const a = Math.max(1,cam.aspect<1 ? 1.02/cam.aspect : 1.5/cam.aspect); this._cx = zu(this._cx??q.x,q.x,5,dt); this._fov(cam,46); if(this.zweiMenschen()){ const g = me.q===this.players.find(p=>p.m.human===1)?.q; const w = g ? 1 : 2.1; cam.position.set((g ? this._cx : 0)+9.5*w*a,15*w*a,0); cam.lookAt((g ? this._cx : 0)-0.4,0,0); return true; }
    const s = me?.q===q && me.a.seite ? -1 : 1, e = this.phase==='end' ? 1 : 0; this._e = zu(this._e||0,e,2.4,dt); const w = q.d[q.sieger??0], k = this._e, wv = w.seite ? -1 : 1; cam.position.set(this._cx*(1-k)+(w.x+1.4)*k,(14.4*a)*(1-k)+2.6*k,s*(14*a)*(1-k)+(w.z-wv*6)*k); cam.lookAt(this._cx*(1-k)+w.x*k,0*(1-k)+1.3*k,-s*0.6*(1-k)+w.z*k); return true; }
}
