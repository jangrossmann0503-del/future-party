// Minispiel „Boxhandschuh“ (alle gegen alle, 2–8 Spieler): Jeder trägt einen Boxhandschuh an einer Feder, der weit ausfährt.
// Wer getroffen wird, sammelt Schaden, und mit jedem Prozent fliegt man weiter. Ziel: alle anderen von der Bühne boxen.
// Auf den Sockeln liegen Wechselhandschuhe: Riese, Doppelschlag, Greifer, Bumerang und Eis. Blocken kontert einen Schlag.
import * as THREE from 'three';
import { Basis, klemm, hyp, winkel, weich, besteRichtung, zeitlupe } from './basis.js';
import { V, rnd, pick, TAU, himmel, neonstadt, verkehr, scheinwerfer, zuschauer, tribuene, plattformRund, schild, licht, neon, stoff, klotz, teil, fuege, mat4, leinwand, bodenkarte, SCHRIFT } from './kulisse.js';

export const INFO = {
  karten:['eis','wucht','mond','kopf','mini','turbo'],
  id:'boxen', name:'Boxhandschuh', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Neon-Boxarena', akzent:'#ff8a3d', musik:'boxen',
  regeln:'Box die anderen mit deinem Federhandschuh von der Bühne. Je mehr Schaden jemand hat, desto weiter fliegt er. Hol dir Wechselhandschuhe und blocke im richtigen Moment.',
  flugblick:true, tempo:6.8, sprung:7.6, schwer:21, maxStoss:36, zoom:{ start:8.2, max:22 }, flug:{ r:25, h:13, blick:1 }, neigung:0.4, tod:-9, staub:'#ffd0a0',
  tasten:{ d:'Boxen', D:'BOXEN', b:'Blocken', B:'BLOCK' }, geist:{ text:'Wasserbombe', cd:2.8, kreis:12, weit:17, wucht:6 },
  anleitung:[ { title:'Boxen', text:'Linksklick schießt den Handschuh nach vorn. Schaden macht leicht: Wer viel hat, fliegt weit.' }, { title:'Handschuh wechseln', text:'Riese, Doppelschlag, Greifer, Bumerang und Eis liegen auf der Bühne.' }, { title:'Blocken', text:'Rechtsklick im richtigen Moment stoppt den Schlag und wirft den Boxer zurück.' } ],
  css:`.mg.bs .bx-p{font-style:normal;font-size:12px;color:#ffe08a;font-variant-numeric:tabular-nums}`,
};
const KERN = 7.4, R = 11.6, SEG = 8, BL = 0.42, BLCD = 1.5;
export const ARTEN = {
  normal:{ n:'Federhandschuh', r:4.7, v:27, k:5.2, g:0.62, s:10, cd:0.62, gr:1 },
  riese:{ n:'Riesenfaust', r:4.9, v:21, k:9, g:1.35, s:19, cd:1.15, gr:2.2, f:'#ffc93c', z:4 },
  doppel:{ n:'Doppelschlag', r:4.7, v:34, k:4.0, g:0.62, s:7, cd:0.24, gr:1, f:'#ff5fa2', z:12 },
  greif:{ n:'Greifer', r:8.2, v:27, k:0, g:0.85, s:7, cd:1.0, gr:1.15, f:'#7cff9b', z:4 },
  bumerang:{ n:'Bumerang', r:8.5, v:0, T:1.0, k:6, g:0.8, s:11, cd:1.15, gr:1.1, f:'#b98bff', z:4 },
  eis:{ n:'Eisfaust', r:5.2, v:27, k:5, g:0.7, s:9, cd:0.75, gr:1.1, f:'#6fe4ff', z:5 },
};
const EXTRA = ['riese','doppel','greif','bumerang','eis'], RUHE = 0.75;
const PUFFER = [0,1,2].map(i=>({ x:Math.cos(i/3*TAU+0.5)*4.5, z:Math.sin(i/3*TAU+0.5)*4.5, r:0.72, t:0 }));

export class BoxingArena extends Basis {
  constructor(o){ super(o, INFO); this.R = R; this.seg = Array.from({ length:SEG },(_,i)=>({ i, da:true, w:0, y:0, vy:0 })); this.kap = []; this._welt(); }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#3a1850', 0.0024);
    this.himmel = himmel({ oben:'#12083a', mitte:'#5a1f7a', glut:'#ff7a3a', unten:'#24104a', glutH:5, sterne:0.8, wolken:'#ff8a5a', sonne:{ d:[0.4,0.2,-0.9], r:0.16, farbe:'#ffd88a', farbe2:'#ff4f6a', streifen:true } }); s.add(this.himmel);
    this.L = licht(s, { oben:'#ffe6d8', unten:'#6a2a9a', hemi:1.35, sonne:'#fff0dc', stark:2.7, bereich:17, von:[-10,28,12], gegen1:'#ff5a3a', gegen2:'#5f8aff' });
    w.add(this.stadt = neonstadt({ farben:['#ff7a3a','#ff3f9a','#5fc8ff'], haus:['#241046','#3a1650'], dunst:'#5a2468' }), this.autos = verkehr({ farben:['#ffd060','#ff5a4a','#ffffff'] }), this.kegel = scheinwerfer([[0.2,'#ff8a3d'],[1.8,'#ff3f9a'],[3.3,'#5fc8ff'],[4.9,'#ff8a3d']]));
    const karte = bodenkarte({ grund:'#4a3ad8', grund2:'#3526a8', linie:'rgba(255,220,180,.22)', akzent:'#ffb84a', male:(g,W)=>{ const c = W/2; g.save(); g.translate(c,c); for(let i=0;i<16;i++){ g.rotate(TAU/16); g.fillStyle = 'rgba(255,255,255,.045)'; g.beginPath(); g.moveTo(0,0); g.arc(0,0,c*0.95,0,TAU/32); g.fill(); } g.restore(); g.fillStyle = '#ff8a3d'; g.beginPath(); for(let i=0;i<16;i++){ const a = i/16*TAU-Math.PI/2, r = c*(i%2 ? 0.26 : 0.40); g.lineTo(c+Math.cos(a)*r,c+Math.sin(a)*r); } g.closePath(); g.fill(); g.lineWidth = 10; g.strokeStyle = '#fff2d8'; g.stroke(); g.fillStyle = '#fff'; g.font = `900 ${W*0.17}px ${SCHRIFT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('KO',c,c+6); } });
    this.platt = plattformRund(KERN-0.26, { karte, licht:'#ffb84a', licht2:'#ff3f9a', rand:'#4a2a9a', glut:0.3, dick:1.4 }); this.buehne.add(this.platt);
    // Acht Außenteile, die nacheinander abfallen
    const a1 = TAU/SEG, form = (r0,r1,rand)=>{ const q = new THREE.Shape(); q.absarc(0,0,r1,rand,a1-rand,false); q.absarc(0,0,r0,a1-rand,rand,true); return q; };
    this.segG = this.seg.map(o=>{ const g = new THREE.Group(), e = new THREE.ExtrudeGeometry(form(KERN+0.52,R,0.022),{ depth:0.9, bevelEnabled:true, bevelSize:0.05, bevelThickness:0.05, bevelSegments:2, curveSegments:10 }); e.rotateX(Math.PI/2); const m = new THREE.Mesh(e, stoff(o.i%2 ? '#5a3ac8' : '#7a48e0',{ emissive:'#ff3a2a', emissiveIntensity:0, metalness:0.3 })); m.position.y = -0.05; m.castShadow = m.receiveShadow = true; const l = new THREE.ExtrudeGeometry(form(R-0.24,R-0.08,0.04),{ depth:0.05, bevelEnabled:false, curveSegments:12 }); l.rotateX(Math.PI/2); const k = new THREE.Mesh(l, neon('#ffb84a',2)); k.position.y = 0.05; const u = new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.85,0.9,18), stoff('#2a1a5a')); u.position.set(Math.cos(a1/2)*(R-2),-1.4,Math.sin(a1/2)*(R-2)); const uf = new THREE.Mesh(new THREE.CylinderGeometry(0.6,0.3,0.25,18), neon('#5fc8ff',2.2)); uf.position.copy(u.position); uf.position.y = -1.95; g.add(m,k,u,uf); g.rotation.y = -o.i*a1; g.userData = { m, k }; this.buehne.add(g); return g; });
    // Gummipuffer wie im Flipper
    this.puf = PUFFER.map((p,i)=>{ const f = ['#ff3f9a','#5fc8ff','#ffc93c'][i], g = new THREE.Group(), a = new THREE.Mesh(fuege([teil(new THREE.CylinderGeometry(0.72,0.85,0.5,30), '#f4efff', mat4(0,0.25,0)), teil(new THREE.CylinderGeometry(0.5,0.5,1.5,24), f, mat4(0,0.9,0)), teil(new THREE.SphereGeometry(0.85,30,14,0,TAU,0,1.4), f, mat4(0,1.0,0)), teil(new THREE.SphereGeometry(0.34,18,12), '#ffffff', mat4(0,1.78,0))]), stoff('#ffffff',{ vertexColors:true })), r = new THREE.Mesh(new THREE.TorusGeometry(0.74,0.09,10,40), neon(f,2.2)); r.rotation.x = Math.PI/2; r.position.y = 0.75; a.castShadow = true; g.add(a,r); g.position.set(p.x,0,p.z); this.buehne.add(g); return g; });
    const T = tribuene({ r:R+6, stufen:4, y:-2.4, bogen:[[0.12,1.45],[1.69,3.02],[3.26,4.59],[4.83,6.16]], farbe:'#3a1a6a', licht:'#ff8a3d' }); this.fans = zuschauer(T.orte,['#ff8a3d','#ff5fa2','#ffd23f','#5fc8ff','#ffffff']); w.add(T.netz,this.fans); this.jubel = k=>this.fans.userData.jubel(k);
    this.tafeln = [0,1,2,3].map(i=>{ const a = i*Math.PI/2, m = schild(7,2.3,'KNOCKOUT','#ffb84a',{ klein:'Ring frei!' }); m.position.set(Math.cos(a)*(R+13),8,Math.sin(a)*(R+13)); m.rotation.y = Math.atan2(-Math.cos(a),-Math.sin(a)); w.add(m); return m; });
    // Zwei riesige Dekohandschuhe über der Arena
    const hg = this._handschuh(); this.gross = [-1,1].map(q=>{ const m = new THREE.Mesh(hg, stoff(q<0 ? '#ff3f4a' : '#3f8aff',{ vertexColors:true, roughness:0.28 })); m.scale.setScalar(6); m.position.set(q*17,10,-14); m.rotation.y = -q*0.9; w.add(m); return m; });
    this.hand = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.27, metalness:0.05 }), 24); this.feder = new THREE.InstancedMesh(new THREE.TorusGeometry(0.17,0.045,7,16), new THREE.MeshStandardMaterial({ color:'#eef1ff', metalness:0.85, roughness:0.22, emissive:'#8a90c0', emissiveIntensity:0.25 }), 200);
    for(const m of [this.hand,this.feder]){ m.frustumCulled = false; m.castShadow = true; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.buehne.add(m); } this.hand.setColorAt(0,new THREE.Color());
    this.sockel = Array.from({ length:3 },()=>{ const g = new THREE.Group(), r = new THREE.Mesh(new THREE.TorusGeometry(0.8,0.07,8,40), neon('#ffffff',2)); r.rotation.x = Math.PI/2; r.position.y = 0.06; const l = new THREE.Mesh(new THREE.CylinderGeometry(0.75,0.75,2.6,28,1,true), new THREE.MeshBasicMaterial({ transparent:true, opacity:0.16, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending })); l.position.y = 1.3; const h = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.27 })); h.position.y = 1.15; g.add(r,l,h); g.userData = { r, l, h }; g.visible = false; this.buehne.add(g); return g; });
    this.block = Array.from({ length:8 },()=>{ const m = new THREE.Mesh(new THREE.SphereGeometry(1.35,24,12,-0.2,Math.PI+0.4,0.6,1.5), new THREE.MeshBasicMaterial({ color:new THREE.Color('#fff0b0').multiplyScalar(1.5), transparent:true, opacity:0, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending })); m.visible = false; this.buehne.add(m); return m; });
  }
  /** Boxhandschuh, schaut nach +z, Größe rund 1 */
  _handschuh(){ const S = new THREE.SphereGeometry(0.5,24,18); return fuege([teil(S.clone(), '#ffffff', mat4(0,0.02,0.16, 0,0,0, 0.92,0.86,1.0)), teil(S.clone(), '#ffffff', mat4(0,-0.10,-0.16, 0,0,0, 0.78,0.70,0.8)), teil(new THREE.CapsuleGeometry(0.17,0.3,6,14), '#f2f2f2', mat4(-0.44,0.10,0.12, 1.2,0,0.2)), teil(new THREE.CylinderGeometry(0.31,0.35,0.34,24), '#fff6e6', mat4(0,-0.10,-0.52, Math.PI/2,0,0)), teil(new THREE.TorusGeometry(0.34,0.05,8,26), '#ffd98a', mat4(0,-0.10,-0.42)), teil(new THREE.TorusGeometry(0.36,0.05,8,26), '#ffd98a', mat4(0,-0.10,-0.66))]); }

  // ----- Runde -----
  statistik(){ return { schlaege:0, schaden:0, blocks:0 }; }
  auszeichnungen(){ return [ { title:'KO-Maschine', stat:'kicks', min:1, text:v=>`${v} Gegner von der Bühne geboxt` }, { title:'Schwere Faust', stat:'schaden', min:30, text:v=>`${Math.round(v)} % Schaden ausgeteilt` }, { title:'Deckung hoch', stat:'blocks', min:1, text:v=>`${v} Schläge geblockt` } ]; }
  aufbau(){ for(const o of this.seg) Object.assign(o,{ da:true, w:0, y:0, vy:0 }); this.kap = []; this.kapT = 3; this.fallT = 15; this.faust = []; }
  platz(i,n){ const a = this.dreh+i/n*TAU; return { x:Math.cos(a)*6.4, z:Math.sin(a)*6.4 }; }
  bereitgestellt(){ this.players.forEach(p=>{ Object.assign(p,{ dmg:0, art:'normal', rest:0, cd:0, fst:null, block:0, bcd:0, links:0 }); p.pEl = document.createElement('em'); p.pEl.className = 'bx-p'; p.pEl.textContent = '0 %'; p.chip.insertBefore(p.pEl,p.pkt); }); }
  _segBei(x,z){ let a = Math.atan2(z,x); if(a<0) a += TAU; return this.seg[Math.min(SEG-1,Math.floor(a/TAU*SEG))]; }
  boden(x,z){ const r = hyp(x,z); return r<KERN+0.55 ? 0 : r<R+0.1 && this._segBei(x,z).da ? 0 : -Infinity; }
  spannung(){ return klemm(this.spiel/45,0,1); }
  statusText(){ const n = this.seg.filter(s=>s.da).length; return this.seg.some(s=>s.w>0) ? ['Achtung, der Rand bricht ab!',true] : n ? `Noch ${this.lebende().length} im Ring` : `Noch ${this.lebende().length} im Ring · nur noch die Mitte`; }
  waende(p){ for(const q of PUFFER){ const dx = p.pos.x-q.x, dz = p.pos.z-q.z, d = hyp(dx,dz); if(d<q.r+0.5 && p.y<1.7){ const l = d>0.01 ? 1/d : 0; p.pos.x = q.x+dx*l*(q.r+0.5); p.pos.z = q.z+dz*l*(q.r+0.5); const v = hyp(p.vel.x,p.vel.z); if(p.schutzP>this.spiel) continue; p.schutzP = this.spiel+0.25; q.t = 0.35; this.stoss(p,dx*l*(5+v*0.45),dz*l*(5+v*0.45),2.4,0.16); this.klang.boing(); this.effekt.funken({ x:p.pos.x, y:1, z:p.pos.z },'#ffffff',6); if(p.m.human!=null) this.ruettel(0.35); } } }
  regie(dt){
    this.fallT -= dt; if(this.fallT<=0){ const l = this.seg.filter(s=>s.da && !s.w); if(l.length){ const a = pick(l); a.w = 2.6; const b = this.seg[(a.i+SEG/2)%SEG]; if(b.da && !b.w) b.w = 2.6; this.klang.alarm(); this.fallT = 7.5; } else this.fallT = 1e9; }
    for(const s of this.seg) if(s.w>0){ s.w -= dt; if(s.w<=0){ s.w = 0; s.da = false; s.vy = 0; this.klang.knall(0.6); this.ruettel(0.4); } }
    for(const q of PUFFER) q.t -= dt;
    this.kapT -= dt; if(this.kapT<=0){ this.kapT = rnd(4,6.5); if(this.kap.length<3){ const a = rnd(0,TAU), r = rnd(1.5,KERN-0.8), x = Math.cos(a)*r, z = Math.sin(a)*r; if(!PUFFER.some(q=>hyp(q.x-x,q.z-z)<1.7)) this.kap.push({ x, z, t:0, art:pick(EXTRA) }); else this.kapT = 0.1; } }
    for(let i=this.kap.length-1;i>=0;i--){ const k = this.kap[i]; k.t += dt; for(const p of this.players) if(p.alive && !p.faellt && k.t>0.5 && p.y<1.5 && hyp(p.pos.x-k.x,p.pos.z-k.z)<1.1){ this.kap.splice(i,1); p.art = k.art; p.rest = ARTEN[k.art].z; if(p.fst && !p.fst.los) p.fst = null; p.cd = 0.15; this.effekt.ausbruch({ x:k.x, y:0.2, z:k.z },ARTEN[k.art].f,0.8); if(p.m.human===0){ this.klang.item(); this.banner(ARTEN[k.art].n,'',900,ARTEN[k.art].f); } break; } }
    if(this.spiel>40) for(const p of this.lebende()) p.dmg += dt*4;
    for(const p of this.players){ p.cd -= dt; p.block -= dt; p.bcd -= dt; if(p.fst) this._faust(p,dt); if(p.alive && p.pEl){ const s = Math.round(p.dmg)+' %'; if(p.pEl.textContent!==s) p.pEl.textContent = s; } }
  }
  immer(dt){ for(const s of this.seg) if(!s.da && s.y>-40){ s.vy -= 15*dt; s.y += s.vy*dt; } }
  extra(p){ if(p.bcd>0 || p.fst) return; p.bcd = BLCD; p.block = BL; this.klang.ton(520,0.12,{ vol:0.08 }); }
  aktion(p, inp){
    if(p.cd>0 || p.fst || p.block>0) return false; const A = ARTEN[p.art]; let a = p.face, b = null, bw = 0.34;
    // kleine Zielhilfe auf den nächsten Gegner in Blickrichtung
    for(const o of this.players){ if(o===p || !o.alive || o.faellt) continue; const dx = o.pos.x+o.vel.x*0.1-p.pos.x, dz = o.pos.z+o.vel.z*0.1-p.pos.z, d = hyp(dx,dz); if(d>A.r+1.4) continue; const w = Math.abs(winkel(Math.atan2(dx,dz)-a)); if(w<bw){ bw = w; b = o; } } if(b) a = Math.atan2(b.pos.x+b.vel.x*0.1-p.pos.x,b.pos.z+b.vel.z*0.1-p.pos.z);
    p.face = a; p.links ^= 1; p.fst = { a, ext:RUHE, zu:false, t:0, art:p.art, los:p.art==='bumerang', x:p.pos.x, z:p.pos.z, y:p.y, seite:p.links && p.art==='doppel' ? -1 : 1, hit:[], fang:null }; p.cd = A.cd; p.armT = 0.28; p.stats.schlaege++; this.klang.wusch(); this.klang.ton(p.art==='riese' ? 120 : 220,0.15,{ art:'square', vol:0.05, zu:1.8 });
    p.vel.x += Math.sin(a)*1.6; p.vel.z += Math.cos(a)*1.6; if(p.art!=='normal' && --p.rest<=0){ p.leer = true; }
  }
  _hpos(p,h){ if(h.los){ const u = h.t/ARTEN.bumerang.T, w = Math.sin(u*Math.PI)*ARTEN.bumerang.r, q = Math.sin(u*TAU)*2.2, z = u*u; const bx = h.x+(p.pos.x-h.x)*z, bz = h.z+(p.pos.z-h.z)*z; return { x:bx+Math.sin(h.a)*w+Math.cos(h.a)*q, z:bz+Math.cos(h.a)*w-Math.sin(h.a)*q, y:h.y+1.05 }; } const s = 0.42*h.seite*(1-klemm((h.ext-RUHE)/3,0,1)); return { x:p.pos.x+Math.sin(h.a)*h.ext-Math.cos(h.a)*s, z:p.pos.z+Math.cos(h.a)*h.ext+Math.sin(h.a)*s, y:p.y+1.05 }; }
  _faust(p,dt){
    const h = p.fst, A = ARTEN[h.art]; h.t += dt; const ende = ()=>{ p.fst = null; if(p.leer){ p.leer = false; p.art = 'normal'; if(p.m.human===0) this.klang.ton(300,0.15,{ vol:0.06, zu:0.6 }); } };
    if(!p.alive && !h.los){ p.fst = null; return; } if(h.los){ if(h.t>=A.T){ ende(); return; } } else if(!h.zu){ h.ext += A.v*dt; if(h.ext>=A.r){ h.ext = A.r; h.zu = true; } } else { h.ext -= A.v*0.72*dt; if(h.fang){ const o = h.fang; if(o.alive && !o.faellt && h.ext>1.3){ const q = this._hpos(p,h); o.pos.x = q.x; o.pos.z = q.z; o.vel.set(0,0,0); o.stun = 0.25; o.y = Math.max(o.y,0.4); o.am = false; o.vy = 0; } else { if(o.alive){ o.stun = 0; this.stoss(o,-Math.sin(h.a)*(8.5+o.dmg*0.07),-Math.cos(h.a)*(8.5+o.dmg*0.07),5.5,0.6); o.von = p; o.vonT = 3; } h.fang = null; } } if(h.ext<=RUHE){ ende(); return; } }
    if(h.zu && !h.los) return; const q = this._hpos(p,h);
    for(const o of this.players){
      if(o===p || !o.alive || o.faellt || h.hit.includes(o)) continue; const dx = o.pos.x-q.x, dz = o.pos.z-q.z; if(hyp(dx,dz)>A.g+0.5 || Math.abs(o.y+0.6-q.y)>1.3+A.g*0.4) continue; h.hit.push(o); const ri = h.los ? Math.atan2(o.pos.x-p.pos.x,o.pos.z-p.pos.z) : h.a, sx = Math.sin(ri), sz = Math.cos(ri);
      if(o.block>0 && Math.abs(winkel(Math.atan2(-sx,-sz)-o.face))<1.5){ o.stats.blocks++; o.bcd = 0.15; this.klang.ton(1250,0.25,{ art:'square', vol:0.09 }); this.klang.treffer(0.4); this.effekt.ausbruch({ x:q.x, y:0.9, z:q.z },'#fff0b0',0.8); this.stoss(p,-sx*7,-sz*7,3,0.55); p.von = o; p.vonT = 2.5; h.zu = true; if(o.m.human!=null || p.m.human!=null){ this.banner('Geblockt!',o.m.name,800,'#fff0b0'); this.ruettel(0.5); } this.emotes?.bot(o,3,0.4); if(!h.los) return; continue; }
      o.dmg = Math.min(200,o.dmg+A.s); p.stats.schaden += A.s; o.von = p; o.vonT = 3.5; const k = A.k*(1+o.dmg/115), st = 0.13+Math.min(0.55,o.dmg/290); this.klang.treffer(0.6+A.s/30); this.effekt.funken({ x:q.x, y:q.y, z:q.z },[p.m.color,'#ffffff',A.f||'#ffb84a'],12+A.s*0.6,{ v:6, hoch:5 }); this.effekt.blitz({ x:q.x, y:q.y, z:q.z },A.f||'#ffd8a0',1.2+A.gr); this.effekt.welle({ x:o.pos.x, y:o.y, z:o.pos.z },p.m.color,1.8+o.dmg/80);
      if(h.art==='greif'){ h.fang = o; h.zu = true; o.stun = 0.4; } else { this.stoss(o,sx*k,sz*k,2.0+o.dmg/32,st); if(h.art==='eis'){ o.glatt = 2.4; o.tempoT = 2; o.tempoK = 0.7; this.effekt.hauch({ x:o.pos.x, y:0.8, z:o.pos.z },'#a8f0ff',10,{ gross:1, v:2 }); } if(!h.los) h.zu = true; }
      if(o.m.human!=null || p.m.human!=null) this.ruettel(0.3+Math.min(0.7,k/26)); if(p.m.human===0) this.zahl({ x:o.pos.x, y:o.y+2.6, z:o.pos.z },`+${A.s} %`,o.dmg>90 ? '#ff5a5a' : '#ffd23f'); if(o.dmg>85 && k>18 && (o.m.human!=null || p.m.human!=null)) zeitlupe(0.35,0.35,true); if(!h.los) return;
    }
  }
  rausText(p,g,k){ return [k ? `${k.m.name} boxt ${p.m.name} von der Bühne` : `${p.m.name} ist gefallen`, 'KO!']; }

  // ----- Bots -----
  bot(p,dt){
    const ai = p.ai, L = this.level; ai.t -= dt; ai.sc = (ai.sc??0.6)-dt; let akt = false, blk = false, ziel = null;
    if(p.bcd<=0 && !p.fst) for(const o of this.players) if(o!==p && o.fst && !o.fst.zu && !o.fst.los && o.fst.ext<3){ const dx = p.pos.x-o.pos.x, dz = p.pos.z-o.pos.z, d = hyp(dx,dz); if(d<ARTEN[o.fst.art].r+1 && Math.abs(winkel(Math.atan2(dx,dz)-o.fst.a))<0.3 && o.fst.hit.length===0 && o.fst.t<0.05 && Math.random()<L.reflex*0.42){ blk = true; ziel = { x:-dx/d, z:-dz/d }; } }
    if(ai.t<=0){ ai.t = L.denk*rnd(0.6,1.2); let b = null, bs = -1e9; for(const o of this.players){ if(o===p || !o.alive || o.faellt) continue; let voll = 0; for(const q of this.players) if(q!==p && q.alive && q.ai?.o===o) voll++; const d = hyp(o.pos.x-p.pos.x,o.pos.z-p.pos.z), s = -d-voll*1.7+o.dmg*0.03+hyp(o.pos.x,o.pos.z)*0.35+(o===ai.o ? 1.5 : 0)+(o===this.koenig ? 1.8 : 0); if(s>bs){ bs = s; b = o; } } ai.o = b; let k = null, kd = p.art==='normal' ? 9 : 2; for(const c of this.kap){ const d = hyp(c.x-p.pos.x,c.z-p.pos.z); if(d<kd){ kd = d; k = c; } }
      const A = ARTEN[p.art], weg = ai.sc>0.3, will = A.r*(weg ? 1.15 : 0.72);      // nach dem Schlag kurz auf Abstand, statt im Knäuel stehen zu bleiben
       let gx, gz; if(k){ gx = k.x; gz = k.z; } else if(b){ const r = hyp(b.pos.x,b.pos.z)||1, f = p.art==='greif' ? 1 : -1; gx = b.pos.x+b.pos.x/r*will*f*0.8; gz = b.pos.z+b.pos.z/r*will*f*0.8; } else { gx = gz = 0; }
      const dx = gx-p.pos.x, dz = gz-p.pos.z, gl = hyp(dx,dz)||1, w = besteRichtung((x,z,i)=>{ let s = i<0 ? (gl<0.8 ? 0.9 : 0) : (x*dx+z*dz)/gl; for(const e of [0.9,2.2]){ const X = p.pos.x+x*e, Z = p.pos.z+z*e, r = hyp(X,Z); if(this.boden(X,Z)<-1) s -= 9; else if(r>KERN && this._segBei(X,Z).w>0) s -= 6; if(r>KERN-0.6) s -= (r-KERN+0.6)*0.35*(1+p.dmg/90); for(const q of PUFFER) if(hyp(X-q.x,Z-q.z)<1.5) s -= 1.2; for(const q of this.players){ if(q===p || !q.alive || q.faellt || (q===ai.o && !weg)) continue; const a = hyp(X-q.pos.x,Z-q.pos.z); if(a<2.4) s -= (2.4-a)*0.42; } } return s; }); ai.x = w.x; ai.z = w.z; }
    const o = ai.o; if(o?.alive && !blk){ const dx = o.pos.x+o.vel.x*0.12-p.pos.x, dz = o.pos.z+o.vel.z*0.12-p.pos.z, d = hyp(dx,dz), A = ARTEN[p.art]; if(d<A.r+0.4 && p.cd<=0 && !p.fst && ai.sc<=0){ ai.sc = rnd(0.35,1.6)*(1.7-L.lust); const f = rnd(-1,1)*L.fehler*0.75, a = Math.atan2(dx,dz)+f; akt = true; ziel = { x:Math.sin(a), z:Math.cos(a) }; } }
    return { x:ai.x, z:ai.z, aktion:akt, extra:blk, ziel };
  }

  // ----- Anzeige -----
  optik(dt){
    const t = this.t, M = this._M ||= new THREE.Matrix4(), Q = this._Q ||= new THREE.Quaternion(), E = this._E ||= new THREE.Euler(0,0,0,'YXZ'), P = this._P ||= V(), S = this._S ||= V(), c = this._c ||= new THREE.Color(); let n = 0, f = 0;
    const setz = (q,a,gr,farbe,neig=0)=>{ E.set(neig,a,0); this.hand.setMatrixAt(n,M.compose(P.set(q.x,q.y,q.z),Q.setFromEuler(E),S.setScalar(gr))); this.hand.setColorAt(n++,c.set(farbe)); };
    for(const p of this.players){ if(!p.alive || !p.art || !p.da) continue; const A = ARTEN[p.fst?.art || p.art], fa = A.f || p.m.color, hy = p.y+1.02+Math.abs(Math.sin((p.schritt||0)*TAU))*0.12, a = p.body.rotation.y, s0 = 0.46; const ruhe = q=>({ x:p.pos.x+Math.sin(a)*0.62-Math.cos(a)*s0*q, y:hy+(p.block>0 ? 0.35 : 0)+Math.sin(t*3+p.i+q)*0.03, z:p.pos.z+Math.cos(a)*0.62+Math.sin(a)*s0*q }), gr = 0.82*A.gr;
      const h = p.fst; for(const q of [1,-1]){ const fliegt = h && h.seite===q; if(!fliegt){ setz(ruhe(q),a,q===1 || p.art==='doppel' ? gr*(A.gr>1.5 ? 0.62 : 1) : 0.74,q===1 || p.art==='doppel' ? fa : p.m.color,-0.35); continue; }
        const z = this._hpos(p,h); setz(z,h.los ? t*22 : h.a,gr*(1+0.25*Math.sin(Math.min(1,h.t*9)*Math.PI)),fa); if(Math.random()<dt*40) this.effekt.hauch(z,fa,1,{ gross:0.6*A.gr, add:0.8, leben:0.3, v:0.3 }); if(!h.los){ const v = ruhe(q), l = Math.max(3,Math.min(22,Math.ceil(h.ext*4.2))); for(let i=1;i<=l && f<198;i++){ const u = i/(l+1); E.set(0,h.a+(i%2 ? 0.45 : -0.45),0); this.feder.setMatrixAt(f++,M.compose(P.set(v.x+(z.x-v.x)*u,v.y+(z.y-v.y)*u,v.z+(z.z-v.z)*u),Q.setFromEuler(E),S.setScalar(1+0.12*Math.sin(t*50+i)))); } } } }
    this.hand.count = n; this.feder.count = f; this.hand.instanceMatrix.needsUpdate = this.feder.instanceMatrix.needsUpdate = true; if(this.hand.instanceColor) this.hand.instanceColor.needsUpdate = true;
    this.seg.forEach((s,i)=>{ const g = this.segG[i], u = g.userData; g.visible = s.y>-38; g.position.y = s.y+(s.w>0 ? Math.sin(t*50)*0.04 : 0); g.rotation.z = s.y*0.012; u.m.material.emissiveIntensity = s.w>0 ? 0.5+0.5*Math.sin(t*16) : 0; u.k.material.color.set(s.w>0 ? '#ff3a2a' : '#ffb84a').multiplyScalar(2); });
    this.puf.forEach((g,i)=>{ const k = Math.max(0,PUFFER[i].t)/0.35; g.scale.set(1+0.28*Math.sin(k*Math.PI*2)*k,1-0.2*Math.sin(k*Math.PI*2)*k,1+0.28*Math.sin(k*Math.PI*2)*k); });
    this.sockel.forEach((g,i)=>{ const k = this.kap[i]; g.visible = !!k; if(!k) return; const u = g.userData, A = ARTEN[k.art]; g.position.set(k.x,0,k.z); const e = weich(k.t/0.5); u.h.scale.setScalar(1.05*Math.min(1.35,A.gr)*e); u.h.rotation.y = t*1.8; u.h.position.y = 1.15+Math.sin(t*2.6+i)*0.13; u.h.material.color.set(A.f); u.r.material.color.set(A.f).multiplyScalar(2); u.l.material.color.set(A.f); });
    this.players.forEach((p,i)=>{ const b = this.block[i]; b.material.opacity += ((p.block>0 ? 0.6 : 0)-b.material.opacity)*Math.min(1,dt*22); b.visible = b.material.opacity>0.02 && p.alive; if(b.visible){ b.position.set(p.pos.x,p.y+0.5,p.pos.z); b.rotation.y = p.face; } if(p.alive && p.dmg>90 && Math.random()<dt*9) this.effekt.hauch({ x:p.pos.x, y:p.y+1.9, z:p.pos.z },'#6a5a7a',1,{ gross:0.6, hoch:1.4, a:0.4 }); if(p.glatt>0 && Math.random()<dt*14) this.effekt.hauch({ x:p.pos.x, y:p.y+0.3, z:p.pos.z },'#a8f0ff',1,{ gross:0.6, add:0.4 }); });
    this.himmel.material.uniforms.uT.value = this.stadt.material.uniforms.uT.value = this.autos.material.uniforms.uT.value = t; this.kegel.userData.tick(t); this.fans.userData.tick(t,dt); this.gross.forEach((m,i)=>{ const u = Math.max(0,Math.sin(t*1.1)); m.position.x = (i ? 1 : -1)*(17-u*u*5); m.position.y = 10+Math.sin(t*0.8+i)*0.5; });
    const l = [...this.players].filter(p=>p.alive).sort((a,b)=>(b.dmg||0)-(a.dmg||0))[0]; this.tafeln.forEach(m=>m.userData.set(this.phase==='play' && l?.dmg>30 ? l.m.name : 'KNOCKOUT','#ffb84a',this.phase==='play' && l?.dmg>30 ? `${Math.round(l.dmg)} % Schaden` : 'Ring frei!'));
    const me = this._me(), an = me?.alive && this.phase==='play', A = an && ARTEN[me.art]; this.koennen('d',an ? (me.art==='normal' ? 'Boxen' : `${A.n} ×${me.rest}`) : null,an ? 1-Math.max(0,me.cd)/A.cd : 1,'Klick',an ? A.f || '#ff8a3d' : ''); this.koennen('b',an ? 'Blocken' : null,1-Math.max(0,me?.bcd||0)/BLCD,'E','#ffe08a'); if(an) this.koennen('s',`${Math.round(me.dmg)} % Schaden`,klemm(me.dmg/150,0,1),'','#ff4f4f'); else this.koennen('s',null);
  }
  figur(p){ if(p.J && !p.geist){ const v = p.block>0 ? -1.9 : -1.25; if(p.J.ArmR) p.J.ArmR.rotation.x = p.fst && p.fst.seite===1 ? -1.6 : v; if(p.J.ArmL) p.J.ArmL.rotation.x = p.fst && p.fst.seite===-1 ? -1.6 : v; } if(p.stun>0.1 && !p.am) p.body.rotation.x = -0.6-Math.min(1,p.stun)*0.5; }
}
