// Minispiel „Farbboden“ (alle gegen alle, 2–8 Spieler): Disco-Boden aus 81 Feldern. Die Anzeige nennt eine Farbe, alle anderen Felder fallen weg.
// Es wird immer schneller, sichere Felder werden seltener, und ab der vierten Farbe kommen Tricks dazu: NICHT-Farben, Farbwörter in falscher
// Farbe, Merken im Dunkeln, Farbwechsel. Eigene Mechanik: der Farbklecks. Einmal aufgeladen färbt er das Feld unter dir in die gesuchte Farbe.
import * as THREE from 'three';
import { Basis, klemm, hyp, winkel, weich, istTouch } from './basis.js';
import { V, rnd, pick, TAU, himmel, neonstadt, scheinwerfer, verkehr, zuschauer, tribuene, licht, neon, stoff, klotz, teil, fuege, mat4, leinwand, rr, SCHRIFT } from './kulisse.js';

export const INFO = {
  karten:['turbo','eis','wucht','mini','kopf','mond','flummi'],
  id:'farben', name:'Farbboden', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Sky-Disco', akzent:'#ff5fd0', musik:'farben',
  regeln:'Lauf auf die angezeigte Farbe, bevor alle anderen Felder wegfallen. Es wird immer schneller und gemeiner. Schubs andere weg oder färb dein Feld mit dem Farbklecks um.',
  tempo:7.8, sprung:8, schwer:21, zoom:{ start:9.5, max:26 }, flug:{ r:27, h:17, blick:0 }, neigung:0.55, tod:-9, staub:'#ffc0f0',
  tasten:{ d:'Schubsen', D:'SCHUBS', b:'Farbklecks', B:'KLECKS' }, geist:{ text:'Wasserbombe', cd:3, kreis:13, weit:17, wucht:5 },
  anleitung:[ { title:'Such die Farbe', text:'Oben steht, welche Farbe bleibt. Alle anderen Felder fallen weg.' }, { title:'Gemeine Tricks', text:'Manchmal zählt das Wort, manchmal NICHT die Farbe, manchmal wird der Boden dunkel.' }, { title:'Farbklecks', text:'Rechtsklick färbt das Feld unter dir um. Lädt sich nach vier Farben wieder auf.' } ],
  css:`.mg.bs .fb{position:absolute;left:50%;top:132px;transform:translateX(-50%);display:flex;align-items:center;gap:14px;padding:10px 26px 10px 16px;border-radius:20px;background:rgba(12,8,36,.86);border:3px solid var(--k,#fff);box-shadow:0 0 34px color-mix(in srgb,var(--k,#fff) 55%,transparent);transition:border-color .15s} .mg.bs .fb.neu{animation:fbNeu .4s cubic-bezier(.2,1.7,.4,1)} @keyframes fbNeu{from{transform:translateX(-50%) scale(.5);opacity:0}}
  .mg.bs .fb canvas{width:58px;height:58px;border-radius:14px} .mg.bs .fb b{display:block;font:900 clamp(24px,3.6vw,42px)/1 Unbounded,Rubik,sans-serif;letter-spacing:.5px} .mg.bs .fb span{display:block;font-weight:700;font-size:13px;margin-bottom:4px;color:#ffd9f6} .mg.bs.farben .mg-banner{top:52%} @media(max-width:700px){.mg.bs .fb{top:176px} .mg.bs .fb canvas{width:42px;height:42px}}`,
};
const N = 9, G = 2.55, HALB = N*G/2, KLECKS = 4, SCHUBS = 1.0;
export const FARB = [ { n:'ROT', f:'#ff2f4c' },{ n:'BLAU', f:'#2676ff' },{ n:'GRÜN', f:'#1fd368' },{ n:'GELB', f:'#ffd01c' },{ n:'LILA', f:'#a54cff' },{ n:'WEISS', f:'#cdd4ee' } ];
const zeichen = (g,i,x,y,r)=>{ g.beginPath(); if(i===0) g.arc(x,y,r,0,TAU); else if(i===1) rr(g,x-r*0.85,y-r*0.85,r*1.7,r*1.7,r*0.25); else if(i===2){ g.moveTo(x,y-r); g.lineTo(x+r*0.95,y+r*0.75); g.lineTo(x-r*0.95,y+r*0.75); g.closePath(); } else if(i===3) for(let k=0;k<10;k++){ const a = k/10*TAU-Math.PI/2, q = k%2 ? r*0.45 : r*1.05; g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q); } else if(i===4){ g.moveTo(x,y-r); g.lineTo(x+r*0.8,y); g.lineTo(x,y+r); g.lineTo(x-r*0.8,y); g.closePath(); } else { g.moveTo(x,y+r*0.9); g.bezierCurveTo(x-r*1.6,y-r*0.1,x-r*0.7,y-r*1.2,x,y-r*0.4); g.bezierCurveTo(x+r*0.7,y-r*1.2,x+r*1.6,y-r*0.1,x,y+r*0.9); } g.closePath(); g.fill(); };

export class ColorFloor extends Basis {
  constructor(o){ super(o, INFO); this.R = 13; this.f = Array.from({ length:N*N },(_,i)=>({ i, x:(i%N-(N-1)/2)*G, z:(Math.floor(i/N)-(N-1)/2)*G, c:0, da:true, y:0, vy:0, w:0, neu:0 })); this.z = null; this._welt(); }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#2a0f4a', 0.0026);
    this.himmel = himmel({ oben:'#080420', mitte:'#3a1070', glut:'#ff3fc0', unten:'#1a0838', glutH:7, sterne:1, wolken:'#b04aff', nordlicht:'#ff4fd0', sonne:{ d:[0.7,0.5,-0.6], r:0.05, farbe:'#ffe9ff', farbe2:'#d0b0ff', mond:true } }); s.add(this.himmel);
    this.L = licht(s, { oben:'#f0dcff', unten:'#7a3ac0', hemi:1.6, sonne:'#fff4ff', stark:2.1, bereich:17, von:[-9,28,12], gegen1:'#ff3fc0', gegen2:'#3fd8ff' });
    w.add(this.stadt = neonstadt({ farben:['#ff3fc0','#3fd8ff','#ffd23f'], haus:['#1a0a3a','#2a0e4a'], dunst:'#40186a' }), this.autos = verkehr({}), this.kegel = scheinwerfer([[0.5,'#ff3fc0'],[1.5,'#3fd8ff'],[2.6,'#ffd23f'],[3.7,'#ff3fc0'],[4.7,'#7cff9b'],[5.8,'#3fd8ff']],{ r:60, breit:9, stark:0.3 }));
    // Felder und Symbole
    this.kach = new THREE.InstancedMesh(klotz(G*0.95,0.6,G*0.95,0.32,0.07), new THREE.MeshStandardMaterial({ roughness:0.52, metalness:0.0, emissive:'#ffffff', emissiveIntensity:0.1 }), N*N); this.kach.receiveShadow = this.kach.castShadow = true; this.kach.setColorAt(0,new THREE.Color());
    this.kach.material.onBeforeCompile = q=>{ q.fragmentShader = q.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance = diffuseColor.rgb*0.3;'); }; this.kach.material.customProgramCacheKey = ()=>'farbboden';
    const at = leinwand(128*6,128,(g)=>{ g.clearRect(0,0,768,128); g.fillStyle = '#fff'; for(let i=0;i<6;i++) zeichen(g,i,i*128+64,64,44); }), pg = new THREE.PlaneGeometry(1.35,1.35); pg.rotateX(-Math.PI/2); pg.setAttribute('s',new THREE.InstancedBufferAttribute(new Float32Array(N*N*2),2));
    this.sym = new THREE.InstancedMesh(pg, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ uA:{ value:at } }, vertexShader:'attribute vec2 s; varying vec2 v; varying float a; void main(){ v=vec2((uv.x+s.x)/6.,uv.y); a=s.y; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader:'varying vec2 v; varying float a; uniform sampler2D uA; void main(){ float k=texture2D(uA,v).a; gl_FragColor=vec4(vec3(1.),k*.38*a); if(gl_FragColor.a<.01) discard; }' }), N*N); this.sym.renderOrder = 1; for(const m of [this.kach,this.sym]){ m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.buehne.add(m); }
    // Rahmen, Pfeiler mit Pegelbalken
    const T = [], L = [], H = HALB+0.55; for(const q of [-1,1]){ T.push(teil(klotz(H*2+1.4,0.8,0.8,0.2),'#efe4ff',mat4(0,-0.75,q*(H+0.2))), teil(klotz(0.8,0.8,H*2+1.4,0.2),'#efe4ff',mat4(q*(H+0.2),-0.75,0))); L.push(teil(new THREE.BoxGeometry(H*2+0.6,0.1,0.1),'#ff5fd0',mat4(0,0.08,q*H),2), teil(new THREE.BoxGeometry(0.1,0.1,H*2+0.6),'#4fe3ff',mat4(q*H,0.08,0),2)); for(const k of [-1,1]) T.push(teil(klotz(1.8,8,1.8,0.4),'#3a2470',mat4(q*(H+0.7),-8.2,k*(H+0.7)))); }
    const lm = stoff('#ffffff',{ vertexColors:true }), gm = new THREE.MeshBasicMaterial({ vertexColors:true }), ra = new THREE.Mesh(fuege(T),lm); ra.castShadow = ra.receiveShadow = true; w.add(ra, new THREE.Mesh(fuege(L),gm));
    this.pegel = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62,1,0.62).translate(0,0.5,0), new THREE.MeshBasicMaterial(), 64); this.pegel.frustumCulled = false; this.pegel.setColorAt(0,new THREE.Color()); w.add(this.pegel);
    const Tb = tribuene({ r:20.5, stufen:3, y:-1.6, bogen:[[0.10,1.47],[1.67,3.04],[3.24,4.61],[4.81,6.18]], farbe:'#36186a', licht:'#ff5fd0' }); this.fans = zuschauer(Tb.orte); w.add(Tb.netz,this.fans); this.jubel = k=>this.fans.userData.jubel(k);
    // Discokugel und Anzeigewürfel
    this.kugel = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4,4), new THREE.MeshStandardMaterial({ color:'#ffffff', metalness:1, roughness:0.12, flatShading:true, emissive:'#b06aff', emissiveIntensity:0.25 })); this.kugel.position.set(0,15.5,0); w.add(this.kugel);
    this.leuchte = new THREE.InstancedMesh(new THREE.CircleGeometry(0.34,14).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ transparent:true, opacity:0.35, blending:THREE.AdditiveBlending, depthWrite:false }), 70); this.leuchte.frustumCulled = false; this.leuchte.setColorAt(0,new THREE.Color()); w.add(this.leuchte);
    this.bild = leinwand(512,256,()=>{}); const bm = new THREE.MeshBasicMaterial({ map:this.bild }), rm = stoff('#efe4ff'); this.wand = [0,1,2,3].map(i=>{ const a = i*Math.PI/2, g = new THREE.Group(), b = new THREE.Mesh(new THREE.PlaneGeometry(9.4,4.7),bm), r = new THREE.Mesh(klotz(10.2,0.5,5.5,0.5).rotateX(Math.PI/2),rm); r.position.z = -0.55; g.add(b,r); g.position.set(Math.cos(a)*19.5,7.6,Math.sin(a)*19.5); g.rotation.y = Math.atan2(-Math.cos(a),-Math.sin(a)); w.add(g); return g; }); this._male(null);
  }
  /** Anzeige auf den vier Bildwänden und im HUD */
  _male(z){
    const g = this.bild.userData.g, W = 512, H = 256; g.fillStyle = '#140a34'; g.fillRect(0,0,W,H);
    if(!z){ for(let i=0;i<6;i++){ g.fillStyle = FARB[i].f; zeichen(g,i,56+i*80,128,30); } } else { const f = FARB[z.tinte]; g.fillStyle = f.f; g.fillRect(0,0,W,14); g.fillRect(0,H-14,W,14); zeichen(g,z.zeigt,86,134,54); if(z.nicht){ g.strokeStyle = '#ff2f4c'; g.lineWidth = 16; g.beginPath(); g.moveTo(32,188); g.lineTo(140,80); g.stroke(); } g.fillStyle = f.f; g.textBaseline = 'middle'; g.textAlign = 'left'; let q = 96; do{ g.font = `900 ${q}px ${SCHRIFT}`; q -= 4; } while(g.measureText(z.wort).width>330 && q>30); g.fillText(z.wort,162,z.text ? 148 : 134); g.fillStyle = '#ffffff'; g.font = `700 30px ${SCHRIFT}`; g.fillText(z.text||'',162,72); } this.bild.needsUpdate = true;
    const e = this.fb; if(!e) return; e.classList.toggle('hidden',!z); if(!z) return; e.style.setProperty('--k',FARB[z.tinte].f); e.classList.remove('neu'); void e.offsetWidth; e.classList.add('neu'); this.fbT.textContent = z.text || ''; this.fbB.textContent = z.wort; this.fbB.style.color = FARB[z.tinte].f; const c = this.fbC.getContext('2d'); c.clearRect(0,0,116,116); c.fillStyle = FARB[z.tinte].f; zeichen(c,z.zeigt,58,58,42); if(z.nicht){ c.strokeStyle = '#ff2f4c'; c.lineWidth = 12; c.beginPath(); c.moveTo(14,102); c.lineTo(102,14); c.stroke(); }
  }
  hudBau(H){ const e = this.fb = document.createElement('div'); e.className = 'fb hidden'; this.fbC = document.createElement('canvas'); this.fbC.width = this.fbC.height = 116; const d = document.createElement('div'); this.fbT = document.createElement('span'); this.fbB = document.createElement('b'); d.append(this.fbT,this.fbB); e.append(this.fbC,d); H.extra.append(e); }

  // ----- Runde -----
  statistik(){ return { farben:0, klecks:0, knapp:0 }; }
  auszeichnungen(){ return [ { title:'Farbprofi', stat:'farben', min:3, text:v=>`${v} Farben überstanden` }, { title:'Künstler', stat:'klecks', min:1, text:v=>`${v} Felder umgefärbt` }, { title:'Türsteher', stat:'kicks', min:1, text:v=>`${v}× jemanden vom Feld geschubst` }, { title:'Haarscharf', stat:'knapp', min:1, text:v=>`${v}× im letzten Moment` } ]; }
  aufbau(){ this.nr = 0; this.z = null; this.pause = 0.7; for(const q of this.f) Object.assign(q,{ c:(Math.random()*6)|0, da:true, y:0, vy:0, w:0, neu:0, k:0 }); this.dunkel = 0; }
  platz(i,n){ const a = this.dreh+i/n*TAU; return { x:Math.cos(a)*5.5, z:Math.sin(a)*5.5 }; }
  bereitgestellt(){ this.players.forEach(p=>{ p.cd = 0; p.kl = 0; }); this._male(null); }
  _feld(x,z){ const a = Math.floor((x+HALB)/G), b = Math.floor((z+HALB)/G); return a>=0 && b>=0 && a<N && b<N ? this.f[b*N+a] : null; }
  boden(x,z){ for(const [a,b] of [[0,0],[0.3,0],[-0.3,0],[0,0.3],[0,-0.3]]){ const q = this._feld(x+a,z+b); if(q && q.da) return 0; } return -Infinity; }
  spannung(){ return klemm(this.nr/12,0,1); }
  statusText(){ return this.z?.st==='weg' ? `Noch ${this.lebende().length} auf dem Boden` : `Farbe ${Math.max(1,this.nr)} · Noch ${this.lebende().length} im Spiel`; }
  _gut(q){ const z = this.z; return z ? (z.nicht ? q.c!==z.farbe : q.c===z.farbe) : true; }
  _neueFarbe(){
    const nr = ++this.nr, l = this.lebende(), T = Math.max(1.4,4.4-nr*0.38), farbe = (Math.random()*6)|0; let art = 'normal'; if(nr>=4 && Math.random()<0.62){ const m = ['nicht','wort','tinte','merken','wechsel'].filter(x=>x!==this.alt); art = pick(nr<6 ? m.filter(x=>x!=='wechsel') : m); } this.alt = art; const nicht = art==='nicht';
    // sichere Felder: von mehreren Verteilungen die fairste nehmen (kürzester Weg für den, der am weitesten weg steht)
    const n = nicht ? 0 : Math.max(Math.ceil(l.length/3),Math.round(15-nr*1.4),2); let best = null, bw = 1e9; for(let k=0;k<7;k++){ const s = new Set(); while(s.size<n) s.add((Math.random()*N*N)|0); let m = 0; for(const p of l){ let d = 99; for(const i of s) d = Math.min(d,hyp(this.f[i].x-p.pos.x,this.f[i].z-p.pos.z)); m = Math.max(m,d); } if(m<bw){ bw = m; best = s; } }
    for(const q of this.f){ if(nicht) q.c = Math.random()<Math.min(0.9,0.45+nr*0.035) ? farbe : (farbe+1+((Math.random()*5)|0))%6; else q.c = best.has(q.i) ? farbe : (farbe+1+((Math.random()*5)|0))%6; q.neu = 0.35; q.k = 0; }
    const andere = (farbe+1+((Math.random()*5)|0))%6, F = FARB; this.z = { st:'zeig', t:0, T:T+(art==='merken' ? 1.1 : art==='wechsel' ? 0.9 : art==='normal' ? 0 : 0.6), art, farbe, nicht, tinte:farbe, zeigt:farbe, wort:F[farbe].n, text:'' };
    const z = this.z; if(nicht){ z.wort = 'NICHT '+F[farbe].n; z.text = 'Runter von der Farbe!'; } if(art==='wort'){ z.tinte = andere; z.text = 'Das WORT zählt!'; } if(art==='tinte'){ z.wort = F[andere].n; z.text = 'Die SCHRIFTFARBE zählt!'; } if(art==='merken') z.text = 'Merken! Gleich wird es dunkel'; if(art==='wechsel') z.text = 'Achtung, gleich wechselt es';
    this._zeig = true; for(const p of this.players){ p.ai.r = -1; p.warGut = false; } this.klang.ton(660,0.12,{ art:'square', vol:0.05 }); this.klang.ton(990,0.16,{ art:'square', vol:0.05, nach:0.09 });
  }
  regie(dt){
    for(const p of this.players) p.cd -= dt; const z = this.z;
    if(!z){ this.pause -= dt; if(this.pause<=0) this._neueFarbe(); return; }
    z.t += dt;
    if(z.st==='zeig'){
      if(z.art==='wechsel' && !z.gew && z.t>z.T*0.42){ z.gew = true; z.farbe = (z.farbe+1+((Math.random()*5)|0))%6; if(!this.f.some(q=>q.c===z.farbe)) pick(this.f).c = z.farbe; z.tinte = z.zeigt = z.farbe; z.wort = FARB[z.farbe].n; z.text = 'Gewechselt!'; this._zeig = true; this.klang.alarm(); for(const p of this.players) p.ai.r = -1; }
      if(z.t>=z.T){ z.st = 'weg'; z.t = 0; for(const q of this.f) if(!this._gut(q)){ q.da = false; q.vy = rnd(-1,1); } this.klang.knall(0.6); this.klang.rausch(0.5,{ vol:0.2, f:900, bis:120 }); this.ruettel(0.35); for(const p of this.lebende()) if(this.boden(p.pos.x,p.pos.z)>-1){ p.stats.farben++; if(!p.warGut) p.stats.knapp++; } }
      else { const r = z.T-z.t; if(r<0.35) for(const p of this.lebende()) if(!p.warGut){ const q = this._feld(p.pos.x,p.pos.z); if(r>0.3) p.warGut = !!q && this._gut(q); } }
    } else if(z.t>1.55){ for(const q of this.f){ if(!q.da){ q.da = true; q.vy = 0; q.y = Math.min(q.y,-3); } } this.z = null; this._zeig = true; this.pause = Math.max(0.35,1.0-this.nr*0.05); for(const p of this.lebende()) if(p.kl>0) p.kl--; }
  }
  immer(dt){ for(const q of this.f){ q.neu = Math.max(0,q.neu-dt); if(!q.da){ q.vy -= 22*dt; q.y = Math.max(-30,q.y+q.vy*dt); } else if(q.y<0){ q.y += (0-q.y)*Math.min(1,dt*12); if(q.y>-0.01) q.y = 0; } } }
  vorbei(){ this.z = null; this._zeig = true; for(const q of this.f) q.da = true; }
  aktion(p){ if(p.cd>0) return false; p.cd = SCHUBS; p.armT = 0.3; this.klang.wusch(); const s = Math.sin(p.face), c = Math.cos(p.face); p.vel.x += s*3; p.vel.z += c*3; for(const o of this.players){ if(o===p || !o.alive || o.faellt || Math.abs(o.y-p.y)>1.4) continue; const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz); if(d>2.1 || d>0.6 && (dx*s+dz*c)/d<0.45) continue; const l = d>0.05 ? 1/d : 0; if(this.stoss(o,dx*l*8.5+s*2,dz*l*8.5+c*2,3,0.32)){ o.von = p; o.vonT = 2.6; this.klang.treffer(0.5); this.effekt.funken({ x:o.pos.x, y:1, z:o.pos.z },[p.m.color,'#fff'],10); if(o.m.human!=null || p.m.human!=null) this.ruettel(0.4); } } }
  extra(p){ if(p.kl>0 || p.y<-0.5) return; const q = this._feld(p.pos.x,p.pos.z), z = this.z; if(!q || !q.da || !z || z.st!=='zeig' || this._gut(q)) return; p.kl = KLECKS; p.stats.klecks++; q.c = z.nicht ? (z.farbe+1+((Math.random()*5)|0))%6 : z.farbe; q.neu = 0.35; q.k = 1; this.klang.ton(260,0.25,{ art:'sine', vol:0.16, zu:2.4 }); this.klang.rausch(0.2,{ vol:0.16, f:1800, bis:300 }); this.effekt.funken({ x:q.x, y:0.3, z:q.z },[FARB[q.c].f,'#ffffff'],26,{ v:4.5, hoch:5, gross:0.17 }); this.effekt.welle({ x:q.x, y:0, z:q.z },FARB[q.c].f,2.4); this.emotes?.bot(p,3,0.5); }
  rausText(p,g,k){ return [k ? `${k.m.name} schubst ${p.m.name} ins Nichts` : `${p.m.name} stand auf der falschen Farbe`, 'Falsche Farbe!']; }

  // ----- Bots -----
  bot(p,dt){
    const ai = p.ai, L = this.level, z = this.z; let akt = false, kl = false, zl = null;
    if(!z || z.st==='weg'){ ai.wt = (ai.wt||0)-dt; if(ai.wt<=0){ ai.wt = rnd(0.5,1.4); ai.gx = rnd(-4,4); ai.gz = rnd(-4,4); } if(z){ ai.q = ai.q && ai.q.da ? ai.q : null; const q = this._feld(p.pos.x,p.pos.z), s = q?.da ? q : ai.q; if(s){ ai.gx = s.x+klemm(p.pos.x-s.x,-0.5,0.5); ai.gz = s.z+klemm(p.pos.z-s.z,-0.5,0.5); } else { ai.gx = p.pos.x; ai.gz = p.pos.z; } } }
    else {
      if(ai.r===-1){ ai.r = z.t+0.22+L.denk*rnd(0.8,1.9)+(z.art==='normal' ? 0 : L.fehler*rnd(0.2,1.5)); ai.falsch = Math.random()<L.fehler*(z.art==='normal' ? 0.10 : 0.34); ai.q = null; ai.fs = (Math.random()*6)|0; }
      if(z.t>ai.r){ const ok = q=>ai.falsch && z.T-z.t>0.9 ? q.c===ai.fs : this._gut(q); if(!ai.q || !ok(ai.q) || (ai.ut = (ai.ut||0)-dt)<=0){ ai.ut = 0.35; let b = 1e9; ai.q = null; for(const q of this.f) if(q.da && ok(q)){ const voll = this.players.filter(o=>o!==p && o.alive && hyp(o.pos.x-q.x,o.pos.z-q.z)<1.1).length, d = hyp(q.x-p.pos.x,q.z-p.pos.z)+voll*1.9; if(d<b){ b = d; ai.q = q; } } ai.ox = rnd(-0.55,0.55); ai.oz = rnd(-0.55,0.55); }
        if(ai.q){ ai.gx = ai.q.x+ai.ox; ai.gz = ai.q.z+ai.oz; const rest = z.T-z.t, d = hyp(ai.q.x-p.pos.x,ai.q.z-p.pos.z); if(rest<0.55 && d>1.5+rest*5 && p.kl<=0 && Math.random()<dt*9*L.reflex) kl = true; } } else { ai.gx = p.pos.x; ai.gz = p.pos.z; }
      const rest = z.T-z.t; if(p.cd<=0 && rest<1.3) for(const o of this.players) if(o!==p && o.alive && !o.faellt){ const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz); if(d<1.7 && Math.random()<dt*(o===this.koenig ? 4.4 : 2.6)*L.lust){ akt = true; zl = { x:dx/d, z:dz/d }; break; } }
    }
    const dx = (ai.gx||0)-p.pos.x, dz = (ai.gz||0)-p.pos.z, d = hyp(dx,dz), v = d<0.12 ? 0 : Math.min(1,d/0.5); return { x:d ? dx/d*v : 0, z:d ? dz/d*v : 0, aktion:akt, extra:kl, ziel:zl };
  }

  // ----- Anzeige -----
  optik(dt){
    const t = this.t, z = this.z, M = this._M ||= new THREE.Matrix4(), Q = this._Q ||= new THREE.Quaternion(), E = this._E ||= new THREE.Euler(), P = this._P ||= V(), S = this._S ||= V(), c = this._c ||= new THREE.Color(), grau = this._g ||= new THREE.Color('#2a2050'), A = this.sym.geometry.attributes.s;
    if(this._zeig){ this._zeig = false; this._male(z && z.st==='zeig' ? z : null); }
    const rest = z?.st==='zeig' ? z.T-z.t : 9, dunkel = z?.art==='merken' && z.st==='zeig' && z.t>1.25 && rest>0.12; this.dunkel += ((dunkel ? 1 : 0)-this.dunkel)*Math.min(1,dt*9);
    for(const q of this.f){ const warn = rest<0.75 && !dunkel && !this._gut(q), pl = q.neu>0 ? Math.sin(q.neu/0.35*Math.PI) : 0; E.set(q.da ? 0 : q.y*0.05*((q.i%3)-1),0,q.da ? 0 : q.y*0.05*((q.i%2)*2-1)); this.kach.setMatrixAt(q.i,M.compose(P.set(q.x,q.y-0.6+pl*0.12+(warn ? Math.sin(t*55+q.i)*0.03 : 0),q.z),Q.setFromEuler(E),S.setScalar(q.da ? 1 : klemm(1+q.y/26,0.01,1)))); P.y += 0.615; this.sym.setMatrixAt(q.i,M.compose(P,Q,S)); c.set(FARB[q.c].f); if(this.phase!=='play' || !z) c.multiplyScalar(0.62+0.38*Math.sin(t*3+q.x*0.4+q.z*0.3)); if(warn) c.multiplyScalar(0.45+0.4*Math.abs(Math.sin(t*16))); if(this.dunkel>0.01 && !q.k) c.lerp(grau,this.dunkel); if(q.neu>0.2) c.lerp(this._w ||= new THREE.Color('#ffffff'),0.5); this.kach.setColorAt(q.i,c); A.setXY(q.i,q.c,q.da && !(this.dunkel>0.4 && !q.k) ? 1 : 0); }
    this.kach.instanceMatrix.needsUpdate = this.sym.instanceMatrix.needsUpdate = this.kach.instanceColor.needsUpdate = A.needsUpdate = true;
    const zf = z?.st==='zeig' ? FARB[z.tinte].f : null; for(let i=0;i<64;i++){ const s = i>>4, u = (i%16-7.5)*1.62, q = HALB+2.6, x = s===0 ? u : s===1 ? q : s===2 ? -u : -q, zz = s===0 ? -q : s===1 ? u : s===2 ? q : -u, h = 0.35+2.1*Math.pow(Math.abs(Math.sin(t*3.1+i*1.7)*Math.sin(t*4.3+i*0.6)),1.2)*(this.phase==='play' ? 1 : 0.5); this.pegel.setMatrixAt(i,M.compose(P.set(x,-1.5,zz),Q.identity(),S.set(1,h,1))); this.pegel.setColorAt(i,c.set(zf || FARB[(i+((t*3)|0))%5].f).multiplyScalar(1.3)); } this.pegel.instanceMatrix.needsUpdate = this.pegel.instanceColor.needsUpdate = true;
    for(let i=0;i<70;i++){ const a = i*2.39996+t*0.35, r = 2+Math.sqrt(i/70)*13; this.leuchte.setMatrixAt(i,M.compose(P.set(Math.cos(a)*r,0.05,Math.sin(a)*r),Q.identity(),S.setScalar(0.7+(i%3)*0.4))); this.leuchte.setColorAt(i,c.set(FARB[i%6].f)); } this.leuchte.instanceMatrix.needsUpdate = this.leuchte.instanceColor.needsUpdate = true; this.leuchte.material.opacity = z ? 0.06 : 0.35;
    this.kugel.rotation.y = t*0.6; this.himmel.material.uniforms.uT.value = this.stadt.material.uniforms.uT.value = this.autos.material.uniforms.uT.value = t; this.kegel.userData.tick(t*1.6); this.fans.userData.tick(t,dt); if(this.L) this.L.hemi.intensity = 1.6-this.dunkel*0.8;
    if(z?.st==='zeig' && this.phase==='play') this.uhr(rest,z.T); else this.uhr(null); const me = this._me(), an = me?.alive && this.phase==='play', mq = an && this._feld(me.pos.x,me.pos.z); this.rand(an && z?.st==='zeig' && rest<1.2 && mq && !this._gut(mq) ? 0.75*(1-rest/1.2) : 0); this.koennen('d',an ? 'Schubsen' : null,1-Math.max(0,me?.cd||0)/SCHUBS,'Klick'); this.koennen('k',an ? (me.kl>0 ? `Farbklecks in ${me.kl}` : 'Farbklecks') : null,an ? 1-me.kl/KLECKS : 1,'E','#4fe3ff');
  }
  kameraGrenze(pos){ const y = Math.max(0.6,(hyp(pos.x,pos.z)-18.5)*1.2); if(pos.y<y) pos.y = y; }
}
