// Minispiel „Hole in the Wall“ (alle gegen alle, 2–8 Spieler): Wände aus bunten Blöcken rasen auf die Plattform zu. Durch die Löcher muss man
// laufen, springen oder sich ducken, sonst schiebt einen die Wand ins Schleimbecken. Später kommen Wände von der Seite, doppelt und mit wandernden Löchern.
// Eigene Mechanik: Rissige Blöcke lassen sich mit einem Schlag zertrümmern. Der Boden zeigt, wo ein Loch kommt (grün laufen, blau springen, orange ducken).
import * as THREE from 'three';
import { Basis, klemm, hyp, winkel, weich } from './basis.js';
import { V, rnd, pick, TAU, himmel, neonstadt, verkehr, scheinwerfer, zuschauer, licht, neon, stoff, klotz, teil, fuege, mat4, leinwand, schild, rr, SCHRIFT } from './kulisse.js';

export const INFO = {
  karten:['turbo','kopf','eis','wucht'],
  id:'wand', name:'Hole in the Wall', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Wand-Show', akzent:'#4fb8ff', musik:'wand',
  regeln:'Wände rasen auf euch zu. Lauf, spring oder duck dich durch die Löcher, sonst schiebt dich die Wand ins Schleimbecken. Rissige Blöcke kannst du zerschlagen.',
  flugblick:true, tempo:7.2, sprung:8.1, schwer:21, ducken:true, zoom:{ start:8.8, max:22 }, flug:{ r:25, h:13, blick:1 }, neigung:0.42, tod:-5.6, staub:'#c0e4ff', keinFall:false,
  tasten:{ d:'Schlagen', D:'SCHLAG', duck:'Ducken' }, geist:{ text:'Wasserbombe', cd:3, kreis:11, weit:15, wucht:5 },
  hilfe:'WASD: Laufen · Leertaste: Springen · Shift: Ducken · Linksklick: Schlagen',
  anleitung:[ { title:'Find das Loch', text:'Grün: durchlaufen. Blau: springen. Orange: mit Shift ducken. Die Farben siehst du auch am Boden.' }, { title:'Zerschlagen', text:'Rissige Blöcke gehen mit einem Linksklick kaputt. Der Schlag geht rundherum und schubst alle weg, die neben, vor oder hinter dir stehen.' }, { title:'Nicht schieben lassen', text:'Drückt dich eine Wand, rutsch an ihr entlang zum nächsten Loch.' } ],
};
const N = 12, H5 = 5, B = 1.06, HZ = 1.1, HALB = N*B/2, DICK = 0.42, START = 36, EXTRA = 3;
const ARTF = { lauf:'#3dff8a', sprung:'#4fb0ff', duck:'#ff9a3d', riss:'#ffd23f' };
const PAL = [['#ff4f8a','#ff8a4a'],['#7a5bff','#4fa0ff'],['#ffb02a','#ff5f5a'],['#22c4b0','#3f7aff'],['#d04bff','#ff5fa2'],['#ff6a3a','#ffd23f']];

export class HoleWall extends Basis {
  constructor(o){ super(o, INFO); this.R = HALB; this.w = []; this._welt(); }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#20306a', 0.0032);
    this.himmel = himmel({ oben:'#0c1650', mitte:'#3a3aa8', glut:'#ff6ac0', unten:'#1a2a70', glutH:6, sterne:0.8, wolken:'#8a9aff', sonne:{ d:[-0.6,0.3,-0.8], r:0.13, farbe:'#ffe4a8', farbe2:'#ff6aa8', streifen:true } }); s.add(this.himmel);
    this.L = licht(s, { oben:'#e4ecff', unten:'#5a4ac8', hemi:1.5, sonne:'#fff4e0', stark:2.6, bereich:15, von:[9,26,14], gegen1:'#ff5fb0', gegen2:'#4fc8ff' });
    w.add(this.stadt = neonstadt({ farben:['#4fb8ff','#ff5fb0','#ffd23f'], haus:['#16205e','#2a1a60'], dunst:'#38409a', frei:(x,z)=>Math.abs(x)<34 && z<0 && z>-120 }), this.autos = verkehr({}), this.kegel = scheinwerfer([[0.3,'#4fb8ff'],[1.7,'#ff5fb0'],[3.0,'#ffd23f'],[4.9,'#4fb8ff']]));
    const lm = stoff('#ffffff',{ vertexColors:true }), gm = new THREE.MeshBasicMaterial({ vertexColors:true }), T = [], G = [], Q = HALB*2+0.9;
    // Plattform
    const kt = leinwand(1024,1024,(g,W)=>{ g.fillStyle = '#3440b8'; g.fillRect(0,0,W,W); const q = W/N; for(let y=0;y<N;y++) for(let x=0;x<N;x++){ g.fillStyle = (x+y)%2 ? '#3d4ccc' : '#3340b0'; rr(g,x*q+3,y*q+3,q-6,q-6,12); g.fill(); } g.strokeStyle = '#ffd23f'; g.lineWidth = 14; g.strokeRect(12,12,W-24,W-24); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 8; g.beginPath(); g.arc(W/2,W/2,W*0.2,0,TAU); g.stroke(); });
    T.push(teil(klotz(Q,1.1,Q,0.9,0.1),'#5a62e0',mat4(0,-1.12,0)), teil(klotz(Q*0.8,1.2,Q*0.8,1.2),'#2a2f88',mat4(0,-2.2,0)), teil(new THREE.CylinderGeometry(2.4,3.4,7,28),'#3a429e',mat4(0,-5.4,0))); for(const q of [-1,1]){ G.push(teil(new THREE.BoxGeometry(Q-1.4,0.1,0.1),'#4fb8ff',mat4(0,-0.35,q*(Q/2+0.02)),2.2), teil(new THREE.BoxGeometry(0.1,0.1,Q-1.4),'#ff5fb0',mat4(q*(Q/2+0.02),-0.35,0),2.2)); }
    const top = new THREE.Mesh(new THREE.PlaneGeometry(HALB*2+0.3,HALB*2+0.3), new THREE.MeshStandardMaterial({ map:kt, roughness:0.4, metalness:0.1, emissive:'#ffffff', emissiveMap:kt, emissiveIntensity:0.22 })); top.rotation.x = -Math.PI/2; top.position.y = 0.0; top.receiveShadow = true; w.add(top);
    // Schienen und Tore, aus denen die Wände kommen
    const tor = (dir)=>{ const m = dir ? new THREE.Matrix4().makeRotationY(Math.PI/2) : new THREE.Matrix4(), ad = (g,f,x,h)=>(h ? G : T).push(teil(g,f,x.premultiply(m),h||1)), b = HALB+1.0; for(const q of [-1,1]){ ad(klotz(0.5,0.5,START-HALB,0.1),'#4a54c8',mat4(q*b*0.7,-1.3,-(START+HALB)/2-0.4)); ad(new THREE.BoxGeometry(0.12,0.08,START-HALB),dir ? '#ff5fb0' : '#4fb8ff',mat4(q*b*0.7,-0.76,-(START+HALB)/2-0.4),2); ad(klotz(1.6,8.4,1.8,0.3),'#f0ecff',mat4(q*(b+0.9),-1.2,-START+0.4)); ad(new THREE.BoxGeometry(0.16,6.6,0.16),dir ? '#ff5fb0' : '#4fb8ff',mat4(q*(b+0.05),2.6,-START+1.35),2.2); } ad(klotz(b*2+3.4,1.6,1.8,0.3),'#f0ecff',mat4(0,7.0,-START+0.4)); ad(new THREE.BoxGeometry(b*2,0.16,0.16),dir ? '#ff5fb0' : '#4fb8ff',mat4(0,6.9,-START+1.35),2.2); ad(klotz(b*2,8,0.4,0.1),'#141a4a',mat4(0,-1,-START-1.2)); }; tor(0); tor(1);
    for(const d of [0,1]){ const m = schild(8,1.5,'HOLE IN THE WALL',d ? '#ff5fb0' : '#4fb8ff',{}); m.position.set(d ? -START+1.6 : 0,8.0,d ? 0 : -START+1.6); m.rotation.y = d ? Math.PI/2 : 0; w.add(m); }
    // Zuschauer: rechts, und schräg hinten
    const orte = []; const reihe = (x0,z0,dx,dz,a,n)=>{ for(let r=0;r<3;r++){ const nx = dz, nz = -dx, X = x0+nx*r*1.7, Z = z0+nz*r*1.7; T.push(teil(klotz(n*1.3,1.1,1.65,0.2),'#3a42a8',mat4(X+dx*n*0.65,-1.9+r*0.95,Z+dz*n*0.65,0,-Math.atan2(dz,dx),0))); for(let i=0;i<n;i++) if(Math.random()<0.88) orte.push({ x:X+dx*(i+0.5)*1.3, y:-0.8+r*0.95, z:Z+dz*(i+0.5)*1.3, a }); } }; reihe(HALB+5.5,9,0,-1,-Math.PI/2,18); reihe(-HALB-2,HALB+11,1,0,Math.PI,13); T.forEach(()=>0);
    const leib = new THREE.Mesh(fuege(T),lm); leib.castShadow = leib.receiveShadow = true; w.add(leib, new THREE.Mesh(fuege(G),gm)); this.fans = zuschauer(orte.map(o=>o.a===-Math.PI/2 ? { ...o, x:Math.abs(o.x) } : o)); w.add(this.fans); this.jubel = k=>this.fans.userData.jubel(k);
    // Schleimbecken
    this.becken = new THREE.Mesh(new THREE.CircleGeometry(32,64), new THREE.ShaderMaterial({ uniforms:{ uT:{ value:0 } }, vertexShader:'varying vec2 v; void main(){ v=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader:'varying vec2 v; uniform float uT; void main(){ vec2 p=v*.42; float a=sin(p.x*1.3+uT*.8+sin(p.y*1.7-uT*.5)*1.4), b=sin(p.y*1.5-uT*.7+sin(p.x*1.1+uT*.4)*1.6), k=smoothstep(.55,1.,abs(a*b)); float r=length(v)/32.; vec3 c=mix(vec3(.10,.55,.16),vec3(.36,1.0,.28),.5+.5*a*b); c+=vec3(.5,1.,.4)*k*.7; c*=1.-r*r*.55; gl_FragColor=vec4(c,1.); }' })); this.becken.rotation.x = -Math.PI/2; this.becken.position.y = -5.2; w.add(this.becken); const br = new THREE.Mesh(new THREE.TorusGeometry(32,0.7,12,90),stoff('#f0ecff')); br.rotation.x = Math.PI/2; br.position.y = -5; w.add(br);
    // Blöcke der Wände, Bodenstreifen
    this.MAXW = 5; const n = (N+EXTRA*2)*H5*this.MAXW, bg = klotz(B*0.97,HZ*0.97,DICK*2,0.12,0.05); bg.translate(0,-HZ*0.485,0); this.block = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ roughness:0.28, metalness:0.08 }), n); this.block.material.onBeforeCompile = q=>{ q.fragmentShader = q.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance = diffuseColor.rgb*0.22;'); }; this.block.material.customProgramCacheKey = ()=>'wandblock'; this.block.castShadow = true; this.block.frustumCulled = false; this.block.setColorAt(0,new THREE.Color()); this.block.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.buehne.add(this.block); this.glas = new THREE.InstancedMesh(new THREE.BoxGeometry(B*0.94,HZ*0.94,DICK), new THREE.MeshBasicMaterial({ transparent:true, opacity:0.13, depthWrite:false }), (N+EXTRA*2)*H5*2); this.glas.geometry.translate(0,0,0); this.glas.frustumCulled = false; this.glas.setColorAt(0,new THREE.Color()); this.glas.renderOrder = 5; this.buehne.add(this.glas);
    const riss = leinwand(128,128,(g)=>{ g.clearRect(0,0,128,128); g.strokeStyle = '#3a1a10'; g.lineWidth = 7; g.lineCap = 'round'; for(const l of [[64,64,20,14],[64,64,112,30],[64,64,100,112],[64,64,26,104],[40,38,18,60],[88,46,96,16],[84,90,112,80],[44,86,58,118]]){ g.beginPath(); g.moveTo(l[0],l[1]); g.lineTo((l[0]+l[2])/2+7,(l[1]+l[3])/2-5); g.lineTo(l[2],l[3]); g.stroke(); } }); this.riss = new THREE.InstancedMesh(new THREE.PlaneGeometry(B*0.95,HZ*0.95), new THREE.MeshBasicMaterial({ map:riss, transparent:true, depthWrite:false, side:THREE.DoubleSide }), 60); this.riss.frustumCulled = false; this.buehne.add(this.riss);
    const sg = new THREE.PlaneGeometry(1,1); sg.rotateX(-Math.PI/2); this.spur = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ transparent:true, opacity:0.55, depthWrite:false, blending:THREE.AdditiveBlending }), N*2+12); this.spur.frustumCulled = false; this.spur.setColorAt(0,new THREE.Color()); this.spur.renderOrder = 1; this.buehne.add(this.spur);
  }

  // ----- Wände -----
  /** Zelle fest? c Spalte (kann außerhalb liegen), r Reihe */
  _fest(w,c,r){ if(r>=H5) return false; if(c<-EXTRA || c>=N+EXTRA) return false; return c<0 || c>=N ? true : w.z[r*N+c]>0; }
  _neu(){
    const nr = ++this.nr, L = this.lebende().length, dir = nr>=5 && Math.random()<Math.min(0.5,0.12+nr*0.025) ? 1 : 0, w = { dir, u:-START, v:Math.min(14.5,5.6+nr*0.52), z:new Uint8Array(N*H5).fill(1), off:0, amp:0, om:0, ph:rnd(0,TAU), y:0, loch:[], pal:(this._pal = ((this._pal ?? -1)+1)%PAL.length), t:0, nr };
    const frei = new Array(N).fill(true), setz = (art,b)=>{ for(let k=0;k<40;k++){ const c = (Math.random()*(N-b+1))|0; let ok = true; for(let i=-1;i<=b;i++) if(c+i>=0 && c+i<N && !frei[c+i]) ok = false; if(!ok) continue; const rs = art==='lauf' ? [0,1,2] : art==='duck' ? [0] : art==='riss' ? [0,1,2] : [1,2,3]; for(let i=0;i<b;i++){ frei[c+i] = false; for(const r of rs) w.z[r*N+c+i] = art==='riss' ? 2 : 0; } w.loch.push({ art, c, b }); return true; } return false; };
    const anz = Math.max(1,(L>4 ? 3 : 2)-(nr>7 ? 1 : 0)), arten = nr<=1 ? ['lauf'] : nr<=3 ? ['lauf','sprung'] : ['lauf','sprung','duck','sprung','duck']; for(let i=0;i<anz;i++) setz(pick(arten), Math.random()<Math.max(0.15,0.75-nr*0.05) ? 3 : 2); if(nr>=3 && Math.random()<0.45) setz('riss',2); if(!w.loch.length) setz('lauf',2);
    if(nr>=4 && Math.random()<0.35){ w.amp = rnd(1,2.2); w.om = rnd(0.9,1.4)+nr*0.02; } this.w.push(w); if(this.w.length===1) this.klang.ton(dir ? 330 : 440,0.25,{ art:'square', vol:0.05 }); if(dir && !this._seitG){ this._seitG = true; this.banner('Von der Seite!','Schau nach links',1300,'#ff8ac0'); } return w;
  }
  _lat(w,x){ return Math.floor((x-w.off+HALB)/B); }
  /** steckt eine Figur an Querposition q mit Fußhöhe y und Höhe h in der Wand? */
  _zu(w,q,y,h){ const a = this._lat(w,q-0.36), b = this._lat(w,q+0.36), r0 = Math.max(0,Math.floor((y+0.16)/HZ)), r1 = Math.floor((y+h)/HZ); for(let c=a;c<=b;c++) for(let r=r0;r<=r1;r++) if(this._fest(w,c,r)) return true; return false; }

  // ----- Runde -----
  statistik(){ return { waende:0, truemmer:0, geschoben:0 }; }
  auszeichnungen(){ return [ { title:'Lochprofi', stat:'waende', min:3, text:v=>`${v} Wände überstanden` }, { title:'Abrissbirne', stat:'truemmer', min:1, text:v=>`${v}× durch die Wand geschlagen` }, { title:'Türsteher', stat:'kicks', min:1, text:v=>`${v}× jemanden ins Becken befördert` } ]; }
  aufbau(){ this.w = []; this.nr = 0; this.naechste = 0.3; this._seitG = false; }
  platz(i,n){ const x = (i-(n-1)/2)*Math.min(1.9,11/n); return { x, z:(i%2)*1.6-0.4, y:0, face:Math.PI }; }
  bereitgestellt(){ this.players.forEach(p=>{ p.cd = 0; p.lw = null; p.schub = 0; p.vq = [p.pos.x,p.pos.z]; p.seiten = new Map(); }); }
  boden(x,z,p){ const auf = Math.abs(x)<HALB+0.3 && Math.abs(z)<HALB+0.3; let h = auf ? 0 : -Infinity; if(p) for(const w of this.w){ if(w.y<0) continue; const u = w.dir ? x : z, q = w.dir ? z : x; if(Math.abs(u-w.u)<DICK+0.3 && p.y>0.75){ const c = this._lat(w,q); if(this._fest(w,c,0) && !this._fest(w,c,1) && p.y>HZ-0.35) h = Math.max(h,HZ); } } return h; }
  spannung(){ return klemm(this.nr/16,0,1); }
  statusText(){ return `Wand ${Math.max(1,this.nr)} · Noch ${this.lebende().length} auf der Plattform`; }
  waende(p,dt){
    let drin = null; for(const w of this.w){ if(w.y<0) continue; const d = w.dir, u = d ? p.pos.x : p.pos.z, q = d ? p.pos.z : p.pos.x, m = DICK+0.42, rel = u-w.u; let s = p.seiten.get(w); if(s==null){ s = rel>=0 ? 1 : -1; p.seiten.set(w,s); } if(Math.abs(rel)>=m && Math.sign(rel)===s) continue;
      if(p.y<-0.8 || p.y>H5*HZ-0.2) { p.seiten.set(w,rel>=0 ? 1 : -1); continue; } const hh = p.duck>0 ? 0.92 : 1.75;
      if(p.lw===w){ if(this._zu(w,q,p.y,0.9)){ const alt = p.vq[d ? 1 : 0]; if(d){ p.pos.z = alt+(w.off-w.offV); p.vel.z = 0; } else { p.pos.x = alt+(w.off-w.offV); p.vel.x = 0; } } if(Math.abs(rel)<m) drin = w; else p.seiten.set(w,rel>=0 ? 1 : -1); continue; }
      if(!this._zu(w,q,p.y,hh)){ if(Math.abs(rel)<m) drin = w; else { p.seiten.set(w,rel>=0 ? 1 : -1); } continue; }
      const z = w.u+s*m; if(d) p.pos.x = z; else p.pos.z = z; const v = d ? p.vel.x : p.vel.z; if(s>0 && v<w.v){ if(d) p.vel.x = w.v; else p.vel.z = w.v; if(p.schub<=0 && p.m.human!=null){ this.klang.treffer(0.4); this.ruettel(0.4); } p.schub = 0.15; } else if(s<0 && v>w.v){ if(d) p.vel.x = w.v; else p.vel.z = w.v; } }
    p.lw = drin; if(drin && p.duck<=0 && this._zu(drin,drin.dir ? p.pos.z : p.pos.x,p.y,1.75)) p.duck = 1; p.vq[0] = p.pos.x; p.vq[1] = p.pos.z;
  }
  immer(dt){
    for(let i=this.w.length-1;i>=0;i--){ const w = this.w[i]; w.t += dt; w.offV = w.off; if(w.amp) w.off = Math.sin(w.t*w.om+w.ph)*w.amp; w.u += w.v*dt; if(!w.gez && w.u>HALB+1.2){ w.gez = true; if(this.phase==='play') for(const p of this.lebende()) if(!p.faellt) p.stats.waende++; } if(w.u>HALB+1.4){ w.y -= dt*26; } if(w.y<-9){ this.w.splice(i,1); for(const p of this.players) p.seiten?.delete(w); } }
  }
  regie(dt){ this.naechste -= dt; for(const p of this.players){ p.cd -= dt; p.schub -= dt; if(p.schub>0) p.stats.geschoben += dt; } if(this.naechste<=0 && this.w.length<this.MAXW){ this._neu(); this.naechste = Math.max(1.55,4.3-this.nr*0.2); if(this.nr>=8 && Math.random()<0.3) this.naechste *= 0.6; } }
  aktion(p){
    if(p.cd>0) return false; p.cd = 0.8; p.armT = 0.3; this.klang.wusch(); this.effekt.welle({ x:p.pos.x, y:p.y+0.05, z:p.pos.z },p.m.color,2.1);
    for(const w of this.w){ if(w.y<0) continue; const u = w.dir ? p.pos.x : p.pos.z, q = w.dir ? p.pos.z : p.pos.x, rel = u-w.u; if(rel<-0.3 || rel>2.6) continue; const k = this._lat(w,q); let hit = false; for(const l of w.loch) if(l.art==='riss' && !l.auf && k>=l.c-1 && k<=l.c+l.b){ l.auf = true; hit = true; for(let r=0;r<3;r++) for(let i=0;i<l.b;i++) w.z[r*N+l.c+i] = 0; const m = (l.c+l.b/2)*B-HALB+w.off, P = w.dir ? { x:w.u, y:1.3, z:m } : { x:m, y:1.3, z:w.u }; this.effekt.funken(P,[...PAL[w.pal],'#ffffff'],34,{ v:6, hoch:5, gross:0.3, streu:0.8, leben:1 }); this.effekt.hauch(P,'#ffe0c0',8,{ gross:1.2, v:2 }); this.klang.knall(0.7); } if(hit){ p.stats.truemmer++; if(p.m.human!=null){ this.banner('Durchbruch!','',700,'#ffd23f'); this.ruettel(0.6); } return; } }
    for(const o of this.players){ if(o===p || !o.alive || o.faellt || Math.abs(o.y-p.y)>1.4) continue; const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz); if(d>2.05) continue; const nx = d>0.05 ? dx/d : Math.sin(p.face), nz = d>0.05 ? dz/d : Math.cos(p.face); if(this.stoss(o,nx*5.6,nz*5.6,1.8,0.2)){ o.von = p; o.vonT = 2.6; this.klang.treffer(0.5); this.effekt.funken({ x:o.pos.x, y:1, z:o.pos.z },[p.m.color,'#fff'],10); if(o.m.human!=null || p.m.human!=null) this.ruettel(0.4); } }
  }
  rausText(p,g,k){ return [k ? `${k.m.name} schubst ${p.m.name} ins Becken` : `${p.m.name} wurde ins Becken geschoben`, 'Platsch!']; }
  ausgeschieden(p){ const P = { x:p.pos.x, y:-5, z:p.pos.z }; this.effekt.funken(P,['#5fe83a','#b8ff7a'],36,{ v:5, hoch:9, gross:0.24 }); this.effekt.welle(P,'#8dff5a',3.4); this.klang.rausch(0.5,{ vol:0.3, f:1400, bis:140 }); }

  // ----- Bots -----
  bot(p,dt){
    const ai = p.ai, L = this.level; ai.t -= dt; let w = null, best = 1e9; for(const q of this.w){ const rel = (q.dir ? p.pos.x : p.pos.z)-q.u; if(q.y<0 || rel<-0.95 && p.lw!==q) continue; const e = (rel-0.8)/q.v; if(e<best){ best = e; w = q; } }
    let gx = ai.hx||0, gz = 0.5+(ai.hz||0), spr = false, duck = false, akt = false, zl = null; if(ai.t<=0){ ai.t = rnd(1,2.5); ai.hx = rnd(-3.5,3.5); ai.hz = rnd(-1.5,1.5); }
    if(w && best<4.2){ const q = w.dir ? p.pos.z : p.pos.x;
      if(ai.w!==w){ ai.w = w; ai.rT = L.denk*rnd(1.5,4)+(w.nr>6 ? 0 : 0.1); ai.patz = Math.random()<L.fehler*(0.14+Math.min(0.3,w.nr*0.016)); ai.l = null; ai.jT = rnd(0.13,0.24)+(Math.random()<L.fehler*0.35 ? rnd(-0.16,0.2) : 0); } ai.rT -= dt;
      if(ai.rT<=0){ const off = l=>w.amp ? Math.sin((w.t+Math.max(0,best))*w.om+w.ph)*w.amp : 0; if(!ai.l){ let b = 1e9; for(const l of w.loch){ const m = (l.c+l.b/2)*B-HALB+off(l), voll = this.players.filter(o=>o!==p && o.alive && o.ai.w===w && o.ai.l===l).length, d = Math.abs(m-q)+voll*1.3+(l.art==='riss' ? 1.6 : 0)+rnd(0,1.5)*L.fehler; if(d<b){ b = d; ai.l = l; ai.vr = rnd(-0.5,0.5)*(l.b-1.2)*B; } } }
        const l = ai.l, m = (l.c+l.b/2)*B-HALB+off(l)+ai.vr*0.8+(ai.patz ? (q<0 ? 1 : -1)*l.b*0.9 : 0); if(ai.patz && best<-0.05) ai.patz = false; if(w.dir){ gz = m; gx = klemm(p.pos.x,-1,3); } else { gx = m; gz = klemm(p.pos.z,-1,3); } const nah = Math.abs(m-q)<l.b*B/2; if(l.art==='sprung' && nah && best<ai.jT && best>-0.1) spr = true; if(l.art==='duck' && best<0.45) duck = true; if(l.art==='riss' && !l.auf && Math.abs(m-q)<1.4 && best<0.35 && p.cd<=0){ akt = true; zl = w.dir ? { x:-1, z:0 } : { x:0, z:-1 }; }
        if(l.art==='sprung' && best<0 && nah && p.am) spr = true; } }
    if(!akt && p.cd<=0 && best>0.6 && Math.random()<dt*0.5*L.lust) for(const o of this.players) if(o!==p && o.alive){ const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz); if(d<1.6){ akt = true; zl = { x:dx/d, z:dz/d }; break; } }
    const dx = gx-p.pos.x, dz = gz-p.pos.z, d = hyp(dx,dz), v = d<0.1 ? 0 : Math.min(1,d/0.5); return { x:d ? dx/d*v : 0, z:d ? dz/d*v : 0, sprung:spr, duck, aktion:akt, ziel:zl };
  }

  // ----- Anzeige -----
  optik(dt){
    const t = this.t, M = this._M ||= new THREE.Matrix4(), Q = this._Q ||= new THREE.Quaternion(), Q0 = this._Q0 ||= new THREE.Quaternion(), Q1 = this._Q1 ||= new THREE.Quaternion().setFromAxisAngle(V(0,1,0),Math.PI/2), P = this._P ||= V(), S = this._S ||= V(), c = this._c ||= new THREE.Color(), c2 = this._c2 ||= new THREE.Color(), me = this._third() ? this._me() : null; let n = 0, ri = 0, gl = 0;
    for(const w of this.w){ const auf = weich(w.t/0.5), rel = me && me.alive ? (w.dir ? me.pos.x : me.pos.z)-w.u : 1, geist = !w.dir && rel<-0.9 && w.y>=0, rand = new Set(); for(const l of w.loch) for(const i of [-1,l.b]) rand.add(l.c+i); const lw = k=>w.loch.find(l=>k>=l.c-1 && k<=l.c+l.b);
      for(let k=-EXTRA;k<N+EXTRA;k++){ const q = (k+0.5)*B-HALB+w.off; if(Math.abs(q)>HALB+0.6) continue; for(let r=0;r<H5;r++){ if(!this._fest(w,k,r)) continue; const l = lw(k), art = l && (r<=(l.art==='duck' ? 1 : l.art==='lauf' ? 3 : 4)) ? l.art : null, rs = k>=0 && k<N && w.z[r*N+k]===2, z = auf; if(w.dir) P.set(w.u,w.y+(r+0.5)*HZ,q); else P.set(q,w.y+(r+0.5)*HZ,w.u); if(geist){ if(gl<this.glas.instanceMatrix.count){ this.glas.setMatrixAt(gl,M.compose(P,w.dir ? Q1 : Q0,S.setScalar(1))); this.glas.setColorAt(gl++,c.set(PAL[w.pal][1])); } continue; } this.block.setMatrixAt(n,M.compose(P,w.dir ? Q1 : Q0,S.setScalar(Math.max(0.01,z)))); c.set(PAL[w.pal][0]).lerp(c2.set(PAL[w.pal][1]),r/4); if((k+r)%2) c.multiplyScalar(0.86); if(rs) c.set('#ffd98a').multiplyScalar(0.9+0.2*Math.sin(t*8)); else if(art && art!=='riss' && l) c.set(ARTF[art]).multiplyScalar(1.15); this.block.setColorAt(n++,c); if(rs && ri<60 && !geist){ if(w.dir) P.x += DICK+0.03; else P.z += DICK+0.03; this.riss.setMatrixAt(ri++,M.compose(P,w.dir ? Q1 : Q0,S.setScalar(1))); } } } }
    this.glas.count = gl; this.glas.instanceMatrix.needsUpdate = this.glas.instanceColor.needsUpdate = true; this.block.count = n; this.riss.count = ri; this.block.instanceMatrix.needsUpdate = this.block.instanceColor.needsUpdate = this.riss.instanceMatrix.needsUpdate = true;
    // Bodenstreifen für die nächste Wand
    let s = 0, na = null, nb = 1e9; for(const w of this.w){ const e = (-HALB-w.u)/w.v; if(w.u<HALB && e<nb && w.y>=0){ nb = e; na = w; } } if(na && this.phase==='play') for(const l of na.loch){ if(l.auf) continue; const q = (l.c+l.b/2)*B-HALB+na.off, von = Math.max(-HALB,na.u), len = HALB-von; if(len<=0) continue; const kk = klemm((START+na.u)/8,0,1)*(0.5+0.25*Math.sin(t*(nb<1.2 ? 18 : 7))); c.set(ARTF[l.art]).multiplyScalar(kk); if(na.dir){ P.set(von+len/2,0.03,q); S.set(len,1,l.b*B-0.1); } else { P.set(q,0.03,von+len/2); S.set(l.b*B-0.1,1,len); } this.spur.setMatrixAt(s,M.compose(P,Q0,S)); this.spur.setColorAt(s++,c); for(let i=0;i<3;i++){ const u = ((t*0.9+i/3)%1), z = von+len*u; if(na.dir) P.set(z,0.045,q); else P.set(q,0.045,z); if(na.dir) S.set(0.18,1,l.b*B-0.5); else S.set(l.b*B-0.5,1,0.18); this.spur.setMatrixAt(s,M.compose(P,Q0,S)); this.spur.setColorAt(s++,c); } } this.spur.count = s; if(s){ this.spur.instanceMatrix.needsUpdate = this.spur.instanceColor.needsUpdate = true; }
    this.himmel.material.uniforms.uT.value = this.stadt.material.uniforms.uT.value = this.autos.material.uniforms.uT.value = this.becken.material.uniforms.uT.value = t; this.kegel.userData.tick(t); this.fans.userData.tick(t,dt); if(Math.random()<dt*3){ const a = rnd(0,TAU), r = rnd(9,24); this.effekt.hauch({ x:Math.cos(a)*r, y:-5, z:Math.sin(a)*r },'#8dff5a',1,{ gross:0.9, hoch:1.6, leben:0.9, a:0.5 }); }
    const an = me?.alive && this.phase==='play'; this.koennen('d',an ? 'Schlagen' : null,1-Math.max(0,me?.cd||0)/0.8,'Klick'); this.koennen('u',an ? 'Ducken' : null,1,'Shift','#ff9a3d'); this.rand(an && me.schub>0 ? 0.6 : 0);
    for(const p of this.players) if(p.schub>0 && Math.random()<dt*25) this.effekt.staub({ x:p.pos.x, y:0, z:p.pos.z },'#ffffff',1);
  }
  kameraGrenze(pos){ if(pos.y<0.6) pos.y = 0.6; const y = (Math.max(Math.abs(pos.x),pos.z)-HALB-4.6)*1.3; if(pos.y<y) pos.y = y; }
}
