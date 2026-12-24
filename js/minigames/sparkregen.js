// Minispiel „Spark-Regen“ (alle gegen alle, 2–8 Spieler), Jans Idee „Münzenregen“.
// Sparks fallen vom Himmel. Wer in 45 Sekunden die meisten einsammelt, gewinnt die Runde. Dazu Kapseln (Turbo, Magnet, Doppelt, Riese),
// Bomben, Schauer an wechselnden Stellen, eine diebische Drohne und Rempeln: Wer gerammt wird, verliert Sparks.
import * as THREE from 'three';
import { Basis, klemm, hyp, winkel, klotzBoden, klotzWand, rundGrenze, besteRichtung, istMensch } from './basis.js';
import { V, rnd, pick, TAU, himmel, neonstadt, verkehr, scheinwerfer, zuschauer, tribuene, plattformRund, bodenkarte, schild, licht, neon, stoff, klotz, teil, fuege, mat4 } from './kulisse.js';
import { muenzGeo, muenzMat } from './muenze.js';
import { neuerSpark } from '../spark.js';

export const INFO = {
  karten:['turbo','mond','eis','mini','kopf','flummi','wucht'],
  id:'sparkregen', name:'Spark-Regen', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Dach der Spark-Bank', akzent:'#ffc93c', musik:'regen',
  regeln:'Sammle in 45 Sekunden so viele Sparks wie möglich. Kapseln machen dich schneller, magnetisch oder riesig. Bomben und Rempler kosten Sparks. Drei Runden, die Summe zählt.',
  tasten:{ d:'Rempeln', D:'REMPELN' }, ausscheiden:false, finale:false, geist:null, zaehlt:true, keinFall:true, tempo:7, zoom:{ start:8.5, max:28 }, flug:{ r:30, h:16, blick:5 }, tafel:'Sparks', rundenText:'Alle Sparks zählen zusammen. Wer am Ende die meisten hat, gewinnt.', staub:'#ffe6a8',
  anleitung:[ { title:'Sammeln', text:'Renn unter die fallenden Sparks. Große zählen fünf.' }, { title:'Kapseln', text:'Turbo, Magnet, Doppelt oder Riese. Einfach reinlaufen.' }, { title:'Rempeln', text:'Ramm andere, dann fallen ihre Sparks raus. Finger weg von Bomben!' } ],
};
const R = 14, ZEIT = 45, MAXM = 170, G = 10, REMPEL_CD = 1.5, REMPEL_T = 0.32;
const PODEST = [{ x:0, z:0, r:3.4, h:0.95 }, ...[0,1,2,3].map(i=>{ const a = Math.PI/4+i*Math.PI/2; return { x:Math.cos(a)*9.2, z:Math.sin(a)*9.2, r:1.9, h:0.95 }; })];
const ART = { turbo:{ f:'#4fe3ff', name:'Turbo', t:6 }, magnet:{ f:'#ff5fa2', name:'Magnet', t:7 }, doppel:{ f:'#ffd23f', name:'Doppelt', t:7 }, riese:{ f:'#7cff9b', name:'Riese', t:5 } };

export class SparkRain extends Basis {
  constructor(o){ super(o, INFO); this.R = R; this._welt(); }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#4a2a6c', 0.0022);
    this.himmel = himmel({ oben:'#150f42', mitte:'#5a2f8c', glut:'#ff8a4a', unten:'#2a1650', sterne:0.8, wolken:'#ff9ab0', glutH:5, sonne:{ d:[-0.5,0.16,0.85], r:0.13, farbe:'#ffd07a', farbe2:'#ff4f8a', streifen:true } }); s.add(this.himmel);
    this.L = licht(s, { oben:'#ffe9d0', unten:'#6a3fb0', hemi:1.5, sonne:'#ffe2b0', stark:2.6, bereich:19, gegen1:'#ff6fb0', gegen2:'#6fd0ff' });
    w.add(this.stadt = neonstadt({ farben:['#ffb23c','#ff4fa0','#3fd8ff'], haus:['#1a1140','#2c1450'], dunst:'#5a2c74' }), this.autos = verkehr({ r:[48,110], y:[-26,22] }), this.kegel = scheinwerfer([[0.4,'#ffd070'],[2.0,'#ff6fb0'],[3.7,'#ffd070'],[5.2,'#8f7bff']]));
    // Dachplattform mit Goldring und Podesten
    const karte = bodenkarte({ grund:'#4a3a8e', grund2:'#33296e', linie:'rgba(255,215,140,.30)', akzent:'#ffc93c', male:(g,W)=>{ const c = W/2; g.save(); g.translate(c,c); for(let i=0;i<8;i++){ g.rotate(Math.PI/4); g.fillStyle = i%2 ? 'rgba(255,201,60,.22)' : 'rgba(255,95,162,.18)'; g.beginPath(); g.moveTo(0,-W*0.17); g.lineTo(W*0.03,-W*0.26); g.lineTo(0,-W*0.44); g.lineTo(-W*0.03,-W*0.26); g.fill(); } g.restore(); } });
    this.boden_ = plattformRund(R+0.4, { karte, licht:'#ffc93c', licht2:'#ff5fa2', rand:'#3b3190', glut:0.38 }); w.add(this.boden_);
    const oben = bodenkarte({ px:512, grund:'#ffb52e', grund2:'#d9731a', linie:'rgba(255,255,255,.25)', akzent:'#fff1b8', hex:false, male:(g,W)=>{ const c = W/2; g.fillStyle = '#fff3c4'; g.beginPath(); for(let i=0;i<8;i++){ const a = i*Math.PI/4, k = i%2 ? W*0.09 : W*0.3; g.lineTo(c+Math.sin(a)*k, c-Math.cos(a)*k); } g.fill(); } });
    for(const p of PODEST){ const m = new THREE.Mesh(new THREE.CylinderGeometry(p.r,p.r+0.18,p.h,48), stoff('#4a3ea8', { metalness:0.45 })); m.position.set(p.x,p.h/2,p.z); m.castShadow = m.receiveShadow = true; const d = new THREE.Mesh(new THREE.CircleGeometry(p.r-0.06,48), new THREE.MeshStandardMaterial({ map:oben, roughness:0.4, metalness:0.3, emissive:'#ffffff', emissiveMap:oben, emissiveIntensity:0.22 })); d.rotation.x = -Math.PI/2; d.position.set(p.x,p.h+0.012,p.z); d.receiveShadow = true; const r = new THREE.Mesh(new THREE.TorusGeometry(p.r,0.07,8,64), neon('#ffc93c',2)); r.rotation.x = Math.PI/2; r.position.set(p.x,p.h,p.z); w.add(m,d,r); }
    // Geländer aus Licht
    const pf = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09,0.12,1,8), stoff('#6a5fd0'), 40), M = new THREE.Matrix4(); for(let i=0;i<40;i++) pf.setMatrixAt(i, M.makeTranslation(Math.cos(i/40*TAU)*(R+0.2),0.5,Math.sin(i/40*TAU)*(R+0.2))); w.add(pf);
    for(const [y,f] of [[1,'#ffc93c'],[0.55,'#ff5fa2']]){ const g = new THREE.Mesh(new THREE.TorusGeometry(R+0.2,0.045,6,120), neon(f,1.9)); g.rotation.x = Math.PI/2; g.position.y = y; w.add(g); }
    const T = tribuene({ r:R+4.2, stufen:3, y:-1.4, bogen:[[0.12,1.45],[1.7,3.03],[3.26,4.59],[4.83,6.16]], farbe:'#3a2a80', licht:'#ff9a3c' }); this.fans = zuschauer(T.orte, ['#ffd23f','#ff8a3d','#ff5fa2','#ffffff','#b98bff']); w.add(T.netz, this.fans); this.jubel = k=>this.fans.userData.jubel(k);
    // Das Wolkenschiff, aus dem es regnet
    const sch = this.schiff = new THREE.Group(); sch.position.y = 19; w.add(sch);
    const leib = new THREE.Mesh(new THREE.LatheGeometry([[0.1,1.8],[3.2,1.6],[6.4,0.7],[7.4,0],[6.6,-0.6],[4.2,-0.9],[4.0,-0.5],[0.1,-0.4]].map(p=>new THREE.Vector2(...p)),64), stoff('#5344c0', { metalness:0.6, roughness:0.28, side:THREE.DoubleSide })); sch.add(leib);
    for(const [r,y,f] of [[7.4,0,'#ffc93c'],[4.1,-0.85,'#fff0b0'],[5.2,1.1,'#ff5fa2']]){ const t = new THREE.Mesh(new THREE.TorusGeometry(r,0.12,8,90), neon(f,2.3)); t.rotation.x = Math.PI/2; t.position.y = y; sch.add(t); }
    this.gross = neuerSpark(3.1); this.gross.position.y = 5.2; this.gross.castShadow = false; sch.add(this.gross);
    this.tafel_ = [0,1,2,3].map(i=>{ const m = schild(5.4,1.7,'SPARK-REGEN','#ffc93c'); const a = i*Math.PI/2; m.position.set(Math.sin(a)*(R+7.5),6.4,Math.cos(a)*(R+7.5)); m.rotation.y = a+Math.PI; w.add(m); return m; });
    // Münzen: ein Netz für kleine, eins für Fünfer (golden größer), Schattenflecke am Boden
    this.netz = new THREE.InstancedMesh(muenzGeo(), muenzMat(), MAXM); this.netz.frustumCulled = false; this.netz.castShadow = true; this.netz.count = 0; this.buehne.add(this.netz);
    this.fleck = new THREE.InstancedMesh(new THREE.RingGeometry(0.55,0.72,28).rotateX(-Math.PI/2), neon('#ffd23f',1.5,{ transparent:true, opacity:0.75, depthWrite:false }), MAXM); this.fleck.frustumCulled = false; this.fleck.count = 0; this.buehne.add(this.fleck);
    this.rot = new THREE.InstancedMesh(new THREE.CircleGeometry(1,36).rotateX(-Math.PI/2), neon('#ff2a3a',1.3,{ transparent:true, opacity:0.5, depthWrite:false }), 24); this.rot.frustumCulled = false; this.rot.count = 0; this.buehne.add(this.rot);
    const bg = fuege([teil(new THREE.IcosahedronGeometry(0.62,2),'#241a3c'), teil(new THREE.TorusGeometry(0.63,0.07,6,28),'#ff3a4a',mat4(0,0,0,Math.PI/2,0,0),2.2), teil(new THREE.CylinderGeometry(0.16,0.2,0.24,10),'#8a86b8',mat4(0,0.68,0)), teil(new THREE.SphereGeometry(0.12,8,6),'#ffb03a',mat4(0,0.92,0),2.5)]);
    this.bombN = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.3, metalness:0.3 }), 24); this.bombN.frustumCulled = false; this.bombN.castShadow = true; this.bombN.count = 0; this.buehne.add(this.bombN);
    // Kapseln
    this.kapG = { glas:new THREE.CapsuleGeometry(0.62,0.5,6,18), kern:{ turbo:fuege([0,0.42].map(y=>new THREE.ConeGeometry(0.3,0.46,4).translate(0,y-0.2,0))), magnet:fuege([new THREE.TorusGeometry(0.26,0.1,8,20,Math.PI).toNonIndexed(), ...[-0.26,0.26].map(x=>new THREE.CylinderGeometry(0.1,0.1,0.3,10).translate(x,-0.14,0).toNonIndexed())]), doppel:muenzGeo(), riese:new THREE.IcosahedronGeometry(0.4,1) } };
    // Diebische Drohne
    const d = this.dieb = new THREE.Group(); const k = new THREE.Mesh(new THREE.SphereGeometry(0.8,24,16), stoff('#2a2148',{ metalness:0.6 })); k.scale.y = 0.62; const auge = new THREE.Mesh(new THREE.SphereGeometry(0.26,16,12), neon('#ff3a5a',2.4)); auge.position.set(0,0.05,0.66); const maske = new THREE.Mesh(new THREE.TorusGeometry(0.72,0.09,8,30), neon('#ff3a5a',1.4)); maske.rotation.x = Math.PI/2; const sack = new THREE.Mesh(new THREE.SphereGeometry(0.62,18,14), stoff('#c9a15a',{ metalness:0.05, roughness:0.8 })); sack.position.y = -0.85; this.sack = sack; this.prop = [-1,1].map(x=>{ const p = new THREE.Mesh(new THREE.BoxGeometry(1.3,0.05,0.14), neon('#ffffff',0.9)); p.position.set(x*0.85,0.5,0); d.add(p); return p; }); d.add(k,auge,maske,sack); d.visible = false; this.buehne.add(d);
  }
  statistik(){ return { gross:0, gerempelt:0, verloren:0, bomben:0, kapseln:0 }; }
  auszeichnungen(){ return [ { title:'Rempel-König', stat:'gerempelt', min:1, text:v=>`${v}× andere gerammt` }, { title:'Großverdiener', stat:'gross', min:2, text:v=>`${v} große Sparks gefangen` }, { title:'Bombenmagnet', stat:'bomben', min:1, text:v=>`${v}× in die Luft geflogen` }, { title:'Kapselsammler', stat:'kapseln', min:2, text:v=>`${v} Kapseln geschnappt` }, { title:'Loch in der Tasche', stat:'verloren', min:4, text:v=>`${v} Sparks verloren` } ]; }
  aufbau(){
    this._weg(); Object.assign(this, { m:[], bo:[], kap:[], tropf:0, bombT:9, kapT:4, evT:7, evNr:0, schauer:null, diebT:18+rnd(0,6), db:null, endspurt:false });
  }
  _weg(){ this.kap?.forEach(k=>k.o.removeFromParent()); this.kap = []; this.m = []; this.bo = []; if(this.dieb) this.dieb.visible = false; }
  aufraeumen(){ this._weg(); }
  bereitgestellt(){ this.players.forEach(p=>{ p.n = 0; p.cd = 0; p.ram = 0; p.combo = 0; p.comboT = 0; p.eff = {}; p.gross = 1; }); }
  boden(x, z, p){ return klotzBoden(PODEST, x, z, p ? p.y : 99); }
  waende(p){ rundGrenze(p, R-0.3); klotzWand(p, PODEST); }
  platz(i, n){ const a = this.dreh+i/n*TAU; return { x:Math.cos(a)*6.2, z:Math.sin(a)*6.2, y:0 }; }
  rundenPunkte(p){ return p.n; }
  spannung(){ return this.spiel/ZEIT; }
  statusText(me){ const l = [...this.players].sort((a,b)=>b.n-a.n); return this.endspurt ? ['Endspurt! Es regnet doppelt', true] : me ? `Du hast ${me.n} ${me.n===1 ? 'Spark' : 'Sparks'}` : `${l[0].m.name} führt mit ${l[0].n}`; }
  rundeText(w){ return [w.length===1 ? w[0].m.name : 'Gleichstand!', w.length===1 ? `hat mit ${w[0].n} Sparks die Runde gewonnen` : `je ${w[0]?.n ?? 0} Sparks`]; }

  // ----- Regie -----
  _spark(x, z, y=17, wert=1, o={}){ if(this.m.length>=MAXM) return; const d = hyp(x,z); if(d>R-1){ x *= (R-1)/d; z *= (R-1)/d; } this.m.push({ x, z, y, vx:0, vz:0, vy:-rnd(2,4), wert, t:0, liegt:false, ph:rnd(0,6), ...o }); }
  regie(dt){
    const T = this.spiel, n = this.players.length, u = T/ZEIT; if(T>=ZEIT){ const max = Math.max(...this.players.map(p=>p.n)); this.rundeVorbei(this.players.filter(p=>p.n===max)); return; }
    if(!this.endspurt && T>ZEIT-10){ this.endspurt = true; this.klang.alarm(); this.banner('Endspurt!', 'Jetzt regnet es doppelt', 1600, '#ffd23f'); this.jubel(1); }
    this.tropf -= dt*(2.6+n*0.85)*(this.endspurt ? 2.1 : 1); while(this.tropf<0){ this.tropf += 1; const a = rnd(0,TAU), r = Math.sqrt(Math.random())*(R-1.2); this._spark(Math.cos(a)*r, Math.sin(a)*r, 17, Math.random()<0.055+u*0.03 ? 5 : 1); }
    this.bombT -= dt; if(this.bombT<0){ this.bombT = rnd(2.6,4.2)-u*1.5; const k = this.runde>1 || u>0.5 ? 2 : 1; for(let i=0;i<k;i++){ const z = Math.random()<0.6 ? pick(this.players).pos : { x:rnd(-9,9), z:rnd(-9,9) }; this._bombe(z.x+rnd(-2,2), z.z+rnd(-2,2)); } }
    this.kapT -= dt; if(this.kapT<0 && this.kap.length<3){ this.kapT = rnd(4,6.5)-Math.min(1.5,n*0.2); this._kapsel(); }
    this.evT -= dt; if(this.evT<0){ this.evT = rnd(7.5,9.5); this._muster(this.evNr++); }
    if(this.schauer){ const s = this.schauer; s.t += dt; s.n -= dt*16; while(s.n<0){ s.n += 1; const a = rnd(0,TAU), r = Math.sqrt(Math.random())*2.8; this._spark(s.x+Math.cos(a)*r, s.z+Math.sin(a)*r, 17, Math.random()<0.1 ? 5 : 1); } if(s.t>2.6) this.schauer = null; }
    this.diebT -= dt; if(this.diebT<0 && !this.db){ this.db = { a:rnd(0,TAU), t:0, x:0, z:0, y:9, n:0, hp:1, ziel:null }; this.dieb.visible = true; this.klang.alarm(); this.banner('Diebische Drohne!', 'Spring sie an, dann fällt ihre Beute raus', 2000, '#ff7a8f'); }
  }
  _muster(nr){
    const art = ['schauer','ring','spirale','schauer','herz','linie'][(nr+this.runde)%6], cx = rnd(-5,5), cz = rnd(-5,5);
    if(art==='schauer'){ const a = rnd(0,TAU), r = rnd(4,9); this.schauer = { x:Math.cos(a)*r, z:Math.sin(a)*r, t:0, n:0 }; this.klang.gut(); this.banner('Goldrausch!', 'Schnell unter den Lichtkegel', 1500, '#ffd23f'); return; }
    const k = 18; for(let i=0;i<k;i++){ const u = i/k; let x, z; if(art==='ring'){ x = cx+Math.cos(u*TAU)*3.4; z = cz+Math.sin(u*TAU)*3.4; } else if(art==='spirale'){ x = Math.cos(u*TAU*2)*(2+u*10); z = Math.sin(u*TAU*2)*(2+u*10); } else if(art==='herz'){ const s = u*TAU, q = Math.sin(s); x = cx+q*q*q*4; z = cz+(13*Math.cos(s)-5*Math.cos(2*s)-2*Math.cos(3*s)-Math.cos(4*s))*-0.25; } else { x = (u-0.5)*20; z = Math.sin(u*TAU*1.5)*4; } this._spark(x, z, 17+u*(art==='ring'||art==='herz' ? 0 : 9), i===0 ? 5 : 1); }
  }
  _bombe(x, z){ if(this.bo.length>=24) return; const d = hyp(x,z); if(d>R-1){ x *= (R-1)/d; z *= (R-1)/d; } this.bo.push({ x, z, h:klotzBoden(PODEST,x,z), t:0, T:1.75 }); }
  _kapsel(){ const art = pick(Object.keys(ART)), a = rnd(0,TAU), r = rnd(3,R-2), o = new THREE.Group(), A = ART[art]; const g = new THREE.Mesh(this.kapG.glas, this[`_kg${art}`] ||= new THREE.MeshStandardMaterial({ color:A.f, transparent:true, opacity:0.32, roughness:0.05, metalness:0.1, emissive:A.f, emissiveIntensity:0.4, depthWrite:false })), k = new THREE.Mesh(this.kapG.kern[art], art==='doppel' ? muenzMat() : (this[`_kk${art}`] ||= neon(A.f,1.8))); if(art==='doppel') k.scale.setScalar(0.42); g.castShadow = true; g.renderOrder = 2; o.add(k,g); this.buehne.add(o); this.kap.push({ o, art, x:Math.cos(a)*r, z:Math.sin(a)*r, y:16, t:0, k }); }
  immer(dt){
    const spielt = this.phase==='play', R1 = R-0.6;
    // Sparks fallen, hüpfen, liegen, verschwinden
    for(let i=this.m.length-1;i>=0;i--){ const c = this.m[i]; c.t += dt; const h = klotzBoden(PODEST,c.x,c.z,c.y+0.4)+0.62;
      if(!c.liegt){ c.vy = Math.max(-13,c.vy-G*dt); c.y += c.vy*dt; c.x += c.vx*dt; c.z += c.vz*dt; const d = hyp(c.x,c.z); if(d>R1){ c.x *= R1/d; c.z *= R1/d; c.vx *= -0.5; c.vz *= -0.5; } if(c.y<=h){ c.y = h; if(c.vy<-3.2){ c.vy *= -0.38; c.vx *= 0.6; c.vz *= 0.6; } else { c.liegt = true; c.bt = 0; c.vx = c.vz = 0; } } } else { c.bt += dt; c.y = h; if(c.bt>6.5){ this.m.splice(i,1); continue; } }
      if(!spielt || c.t<(c.sperre||0)) continue; let nah = null, nd = 1e9;
      for(const p of this.players){ if(p.stun>0.1) continue; const g = p.gross||1, dx = p.pos.x-c.x, dz = p.pos.z-c.z, dy = p.y+1.1-c.y, d = hyp(dx,dz); if(d<1.05*g && Math.abs(dy)<1.5*g && d<nd){ nd = d; nah = p; } else if(p.eff.magnet>0 && d<5.2 && Math.abs(dy)<6){ const k = Math.min(1,dt*7/Math.max(0.6,d*0.5)); c.x += dx*k; c.z += dz*k; c.y += dy*k*0.8; c.liegt = false; c.vy = 0; } }
      if(nah){ this._nimm(nah, c); this.m.splice(i,1); } }
    // Bomben
    for(let i=this.bo.length-1;i>=0;i--){ const b = this.bo[i]; b.t += dt; if(b.t<b.T) continue; this.bo.splice(i,1); const q = { x:b.x, y:b.h, z:b.z }; this.effekt.ausbruch(q,'#ff5a3a',1.3); this.effekt.hauch(q,'#3a2a4a',10,{ gross:1.6, v:2.4, hoch:2, leben:0.9 }); this.klang.knall(0.7); this.ruettel(0.5,b);
      if(spielt) for(const p of this.players){ const dx = p.pos.x-b.x, dz = p.pos.z-b.z, d = hyp(dx,dz); if(d>2.5 || p.y>b.h+2.6) continue; if(p.gross>1.1) continue; const l = d>0.05 ? 1/d : 0; if(this.stoss(p,dx*l*9,dz*l*9,7,0.7)){ p.stats.bomben++; this._verliere(p, Math.min(8,Math.ceil(p.n*0.2)+1)); } } }
    // Kapseln schweben herab
    for(let i=this.kap.length-1;i>=0;i--){ const k = this.kap[i]; k.t += dt; const h = klotzBoden(PODEST,k.x,k.z)+0.95; k.y = Math.max(h, k.y-dt*6.5); if(k.t>16){ k.o.removeFromParent(); this.kap.splice(i,1); continue; } if(!spielt) continue;
      for(const p of this.players) if(hyp(p.pos.x-k.x,p.pos.z-k.z)<1.25*(p.gross||1) && Math.abs(p.y+1-k.y)<1.9){ const A = ART[k.art]; p.eff[k.art] = A.t; if(k.art==='turbo'){ p.tempoT = A.t; p.tempoK = 1.55; } p.stats.kapseln++; this.klang.item(); this.effekt.ausbruch({ x:k.x, y:k.y-0.6, z:k.z }, A.f, 0.8); if(p.m.human!=null) this.banner(A.name+'!', { turbo:'Du flitzt', magnet:'Sparks fliegen zu dir', doppel:'Jeder Spark zählt zweifach', riese:'Ramm sie alle um' }[k.art], 1100, A.f); else this.feed(`${p.m.name}: ${A.name}`, A.f); k.o.removeFromParent(); this.kap.splice(i,1); break; } }
    // Spieler: Wirkung läuft ab, Rempler
    for(const p of this.players){ if(!p.eff) continue; for(const a in p.eff) p.eff[a] -= dt; p.cd -= dt; p.comboT -= dt; if(p.comboT<=0) p.combo = 0; const g = p.eff.riese>0 ? 1.7 : 1; p.gross += (g-p.gross)*Math.min(1,dt*7); if(Math.abs(g-p.gross)<0.01) p.gross = g;
      if(p.ram>0){ p.ram -= dt; const f = V(Math.sin(p.face),0,Math.cos(p.face)); p.vel.x = f.x*15; p.vel.z = f.z*15; } if(spielt && (p.ram>0 || p.gross>1.3 && hyp(p.vel.x,p.vel.z)>3)) this._ramm(p); }
    this._drohne(dt, spielt);
  }
  _nimm(p, c){ const w = c.wert*(p.eff.doppel>0 ? 2 : 1); p.n += w; p.combo = Math.min(20,p.combo+1); p.comboT = 1.2; if(c.wert>1) p.stats.gross++; this.stand(p, p.n+p.punkte); this.effekt.funken({ x:c.x, y:c.y, z:c.z }, ['#ffd23f','#fff3b0'], c.wert>1 ? 14 : 4, { v:2.6, hoch:3, gross:0.09, leben:0.45 });
    if(p.m.human===0){ this.klang.muenze(p.combo); if(c.wert>1) this.klang.gut(); this.zahl({ x:c.x, y:c.y+0.8, z:c.z }, '+'+w, c.wert>1 ? '#ff9ad0' : '#ffd23f'); } }
  _verliere(p, n){ n = Math.min(n,p.n); if(!n) return; p.n -= n; p.stats.verloren += n; this.stand(p, p.n+p.punkte); for(let i=0;i<n;i++){ const a = i/n*TAU+rnd(0,0.6), v = rnd(2.5,5.5); this._spark(p.pos.x, p.pos.z, p.y+1.6, 1, { vx:Math.cos(a)*v, vz:Math.sin(a)*v, vy:rnd(5,8), sperre:0.55 }); } if(p.m.human!=null) this.zahl({ x:p.pos.x, y:p.y+2.6, z:p.pos.z }, '−'+n, '#ff6a7a'); }
  aktion(p){ if(p.cd>0) return false; p.cd = REMPEL_CD; p.ram = REMPEL_T; p.armT = 0.34; p.getroffen = new Set(); this.klang.wusch(); this.effekt.hauch({ x:p.pos.x, y:p.y+0.8, z:p.pos.z }, p.m.color, 7, { gross:0.7, add:1, v:1.4, leben:0.35 }); }
  _ramm(p){ for(const o of this.players){ if(o===p || o.schutz>0 || Math.abs(o.y-p.y)>1.6) continue; const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz); if(d>1.35*p.gross || o.gross>p.gross+0.2) continue; const l = d>0.05 ? 1/d : 0; if(this.stoss(o,dx*l*9,dz*l*9,4.5,0.5)){ o.schutz = 1.1; p.stats.gerempelt++; this._verliere(o, Math.min(5,1+Math.floor(o.n*0.1))); this.klang.treffer(0.6); this.effekt.funken({ x:o.pos.x, y:o.y+1, z:o.pos.z }, [p.m.color,'#fff'], 12); if(o.m.human!=null || p.m.human!=null) this.ruettel(0.5); this.emotes?.bot(p,0,0.35); } } }
  _drohne(dt, spielt){
    const d = this.db; if(!d) return; d.t += dt; const weg = d.t>11 || !spielt; if(weg) d.y += dt*9; else { if(!d.ziel || !this.m.includes(d.ziel)){ d.ziel = null; let b = 1e9; for(const c of this.m) if(c.liegt){ const e = hyp(c.x-d.x,c.z-d.z); if(e<b){ b = e; d.ziel = c; } } } d.y += ((d.ziel ? 2.3 : 4)-d.y)*Math.min(1,dt*2.4);
      if(d.ziel){ const dx = d.ziel.x-d.x, dz = d.ziel.z-d.z, e = hyp(dx,dz), v = Math.min(e,5.6*dt); if(e>0.01){ d.x += dx/e*v; d.z += dz/e*v; d.a = Math.atan2(dx,dz); } if(e<0.6 && d.y<3){ d.n += d.ziel.wert; this.m.splice(this.m.indexOf(d.ziel),1); d.ziel = null; } } }
    if(spielt && !weg) for(const p of this.players) if(hyp(p.pos.x-d.x,p.pos.z-d.z)<1.7 && p.y+2.4*p.gross>d.y-1.3 && (!p.am || p.ram>0 || p.gross>1.3)){ const n = d.n+8; for(let i=0;i<n && i<30;i++){ const a = i/n*TAU, v = rnd(2,6); this._spark(d.x,d.z,d.y,1,{ vx:Math.cos(a)*v, vz:Math.sin(a)*v, vy:rnd(4,8), sperre:0.25 }); } this.effekt.ausbruch({ x:d.x, y:d.y, z:d.z },'#ff5a7a',1.4); this.klang.knall(0.6); this.feed(`${p.m.name} knackt die Diebesdrohne`, p.m.color); if(p.m.human!=null) this.banner('Geknackt!', 'Sammel die Beute ein', 1200); this.db = null; this.dieb.visible = false; this.diebT = 99; return; }
    if(d.y>20){ this.db = null; this.dieb.visible = false; this.diebT = 99; }
  }

  // ----- Bots -----
  bot(p, dt){
    const ai = p.ai, L = this.level; ai.t -= dt;
    if(ai.t<=0){ ai.t = L.denk*rnd(0.7,1.3); let b = -1, z = null;
      for(const c of this.m){ if(c.t<(c.sperre||0)) continue; const d = hyp(c.x-p.pos.x,c.z-p.pos.z), fall = c.liegt ? 0 : Math.max(0,(c.y-1.5)/9), s = (c.wert+0.6)/(Math.max(d/7,fall)+0.35)*(1-Math.random()*L.fehler); if(s>b){ b = s; z = c; } }
      for(const k of this.kap){ const d = hyp(k.x-p.pos.x,k.z-p.pos.z), s = 5/(Math.max(d/7,(k.y-2)/6.5)+0.4)*L.reflex; if(s>b){ b = s; z = k; } }
      if(this.schauer && Math.random()<L.reflex && hyp(this.schauer.x-p.pos.x,this.schauer.z-p.pos.z)>3) z = this.schauer;
      ai.opfer = null; if(p.cd<=0 && Math.random()<L.lust*0.4) for(const o of this.players) if(o!==p && o.n>4 && hyp(o.pos.x-p.pos.x,o.pos.z-p.pos.z)<4) ai.opfer = o;
      const gx = z ? z.x-p.pos.x : -p.pos.x, gz = z ? z.z-p.pos.z : -p.pos.z, gl = hyp(gx,gz)||1;
      const w = besteRichtung((x,q,i)=>{ let s = i<0 ? (gl<0.5 ? 1 : -0.2) : (x*gx+q*gz)/gl; for(const c of this.bo){ const d = hyp(p.pos.x+x*2.4-c.x,p.pos.z+q*2.4-c.z); if(d<3) s -= (3-d)*1.4*L.reflex; } return s; }); ai.x = w.x; ai.z = w.z;
      const v = Math.min(1,gl/0.8); ai.x *= v; ai.z *= v; ai.j = z && (z.y>p.y+1.9 && z.y<p.y+3.6 && gl<1.6 || klotzBoden(PODEST,p.pos.x+w.x*1.2,p.pos.z+w.z*1.2)>p.y+0.5); }
    const o = ai.opfer; if(o && p.cd<=0){ const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz); if(d<3.4){ ai.opfer = null; return { x:dx/d, z:dz/d, aktion:true, ziel:{ x:dx/d, z:dz/d } }; } return { x:dx/d, z:dz/d }; }
    const j = ai.j; ai.j = false; return { x:ai.x, z:ai.z, sprung:j };
  }

  // ----- Anzeige -----
  optik(dt){
    const t = this.t, M = this._M ||= new THREE.Matrix4(), q = this._Q ||= new THREE.Quaternion(), e = this._E ||= new THREE.Euler(), P = V(), S = V(); let n = 0, f = 0;
    for(const c of this.m){ const g = c.wert>1 ? 0.92 : 0.5, bl = c.liegt && c.bt>4.8 ? (Math.sin(c.bt*18)>0 ? 1 : 0.55) : 1; e.set(c.liegt ? 0 : c.t*3+c.ph, t*(c.liegt ? 2.6 : 5)+c.ph, 0); M.compose(P.set(c.x,c.y+(c.liegt ? Math.sin(t*3+c.ph)*0.08 : 0),c.z), q.setFromEuler(e), S.setScalar(g*bl)); this.netz.setMatrixAt(n++, M);
      if(!c.liegt && c.vy<0 && !c.sperre){ const h = klotzBoden(PODEST,c.x,c.z), k = klemm(1.35-(c.y-h)/16,0.25,1)*(c.wert>1 ? 1.7 : 1); this.fleck.setMatrixAt(f++, M.compose(P.set(c.x,h+0.05,c.z), q.identity(), S.setScalar(k))); } }
    this.netz.count = n; this.fleck.count = f; this.netz.instanceMatrix.needsUpdate = this.fleck.instanceMatrix.needsUpdate = true;
    n = 0; for(const b of this.bo){ const u = b.t/b.T; this.rot.setMatrixAt(n, M.compose(P.set(b.x,b.h+0.06,b.z), q.identity(), S.setScalar(2.4*Math.min(1,u*1.15)*(0.94+0.06*Math.sin(t*22))))); e.set(t*4,t*3,0); this.bombN.setMatrixAt(n++, M.compose(P.set(b.x,b.h+0.6+(1-u)*17,b.z), q.setFromEuler(e), S.setScalar(1.15))); if(Math.random()<dt*20) this.effekt.hauch({ x:b.x, y:b.h+1.6+(1-u)*17, z:b.z },'#ff8a4a',1,{ gross:0.6, add:0.8, leben:0.35 }); } this.rot.count = this.bombN.count = n; this.rot.instanceMatrix.needsUpdate = this.bombN.instanceMatrix.needsUpdate = true;
    for(const k of this.kap){ k.o.position.set(k.x,k.y+Math.sin(t*2.4)*0.12,k.z); k.k.rotation.y = t*2.4; k.o.rotation.z = Math.sin(t*1.7)*0.12; if(Math.random()<dt*7) this.effekt.hauch({ x:k.x, y:k.y, z:k.z }, ART[k.art].f, 1, { gross:0.5, add:1, v:1, leben:0.6, streu:0.5 }); }
    if(this.db){ const d = this.db; this.dieb.position.set(d.x,d.y+Math.sin(t*5)*0.15,d.z); this.dieb.rotation.y += winkel(d.a-this.dieb.rotation.y)*Math.min(1,dt*6); this.sack.scale.setScalar(0.7+Math.min(1,d.n*0.03)); this.prop.forEach(p=>p.rotation.y = t*30); }
    this.himmel.material.uniforms.uT.value = this.stadt.material.uniforms.uT.value = this.autos.material.uniforms.uT.value = t; this.kegel.userData.tick(t); this.fans.userData.tick(t,dt); this.schiff.rotation.y = t*0.12; this.schiff.position.y = 19+Math.sin(t*0.8)*0.4; this.gross.rotation.y = t*0.9;
    const s = this.schauer; if(!this.strahl){ this.strahl = new THREE.Mesh(new THREE.CylinderGeometry(3.4,3.4,19,40,1,true), new THREE.MeshBasicMaterial({ color:new THREE.Color('#ffd23f'), transparent:true, opacity:0, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending })); this.buehne.add(this.strahl); } this.strahl.material.opacity += ((s ? 0.26 : 0)-this.strahl.material.opacity)*Math.min(1,dt*6); if(s) this.strahl.position.set(s.x,9.5,s.z);
    for(const p of this.players){ if(!p.eff) continue; if(p.eff.magnet>0 && Math.random()<dt*14){ const a = rnd(0,TAU); this.effekt.hauch({ x:p.pos.x+Math.cos(a)*2.6, y:p.y+1, z:p.pos.z+Math.sin(a)*2.6 },'#ff5fa2',1,{ vx:-Math.cos(a)*5, vz:-Math.sin(a)*5, v:0, gross:0.4, add:1, leben:0.45 }); } if(p.eff.turbo>0 && p.moving && Math.random()<dt*30) this.effekt.hauch({ x:p.pos.x, y:p.y+0.7, z:p.pos.z },'#4fe3ff',1,{ gross:0.7, add:1, leben:0.35 }); if(p.eff.doppel>0 && Math.random()<dt*10) this.effekt.funken({ x:p.pos.x, y:p.y+2, z:p.pos.z },'#ffd23f',1,{ v:1.4, hoch:2, gross:0.1 }); }
    const l = [...this.players].sort((a,b)=>b.n-a.n); this.players.forEach(p=>p.chip.classList.toggle('vorn', this.phase!=='intro' && p===l[0] && p.n>0)); if(this.phase==='play') this.uhr(ZEIT-this.spiel, ZEIT); else this.uhr(null);
    if(l[0]) this.tafel_.forEach(x=>x.userData.set(this.phase==='play' && l[0].n ? l[0].m.name : 'SPARK-REGEN', '#ffc93c', this.phase==='play' && l[0].n ? `führt mit ${l[0].n} Sparks` : 'Future Party'));
    const me = this._me(); if(me && this.phase==='play'){ this.koennen('d','Rempeln',1-Math.max(0,me.cd)/REMPEL_CD,'Klick'); for(const a in ART) this.koennen(a, me.eff[a]>0 ? ART[a].name : null, me.eff[a]/ART[a].t, '', ART[a].f); this._schnell = me.eff.turbo>0 ? 6 : 0; } else { this.koennen('d',null); for(const a in ART) this.koennen(a,null); }
  }
}
