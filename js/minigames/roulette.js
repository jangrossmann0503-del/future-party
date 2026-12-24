// Minispiel „Russisch Roulette“ (alle gegen alle, 2–8 Spieler), als bunte Casino-Show mit einer Konfettikanone.
// Alle stehen um „Bumm-Betty“. In ihrer Trommel mit sechs Kammern steckt ein Knaller. Reihum drückt jeder ab: Klick heißt Glück gehabt,
// Bumm heißt Abflug vom Casinodach. Wer sich traut, drückt mehrmals ab und holt Extrapunkte. Zwei Joker je Runde: umlenken und Trommel drehen.
import * as THREE from 'three';
import { Basis, klemm, hyp, winkel, weich, zeitlupe, istMensch, istTouch } from './basis.js';
import { befehl } from './netz.js';
import { V, rnd, pick, TAU, himmel, neonstadt, verkehr, scheinwerfer, zuschauer, tribuene, plattformRund, schild, licht, neon, stoff, klotz, leinwand, SCHRIFT } from './kulisse.js';

export const INFO = {
  siegerkamera:false,
  id:'roulette', name:'Russisch Roulette', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Casino Royal 2099', akzent:'#ff4f6a', musik:'roulette',
  regeln:'In der Trommel der Konfettikanone steckt ein Knaller. Reihum abdrücken: Klick ist Glück, Bumm ist raus. Mehrmals abdrücken gibt Extrapunkte. Je Runde ein Mal umlenken und ein Mal drehen.',
  springen:false, geist:null, stupsen:false, freieMaus:true, tod:-14, nachlauf:3, flug:{ r:21, h:11, blick:1.5 },
  hilfe:'Leertaste: Abdrücken · E: Weitergeben · Q: Trommel drehen · A/D: Ziel wechseln',
  eigeneTasten:[['Leertaste','Abdrücken'],['E','Weitergeben'],['A / D','Auf andere zielen'],['Q','Trommel drehen']],
  anleitung:[ { title:'Sechs Kammern', text:'In einer steckt der Knaller. Nach jedem Klick wird es gefährlicher.' }, { title:'Mut lohnt sich', text:'Einmal musst du. Jeder weitere Klick bringt einen Extrapunkt.' }, { title:'Zwei Joker', text:'Einmal umlenken auf jemand anderen, einmal die Trommel neu drehen.' } ],
  css:`.mg.bs .ro{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);display:flex;align-items:center;gap:16px;padding:12px 18px;border-radius:24px;background:linear-gradient(165deg,rgba(70,16,50,.92),rgba(18,10,40,.95));border:1px solid rgba(255,190,120,.35);box-shadow:0 14px 44px rgba(10,2,24,.55)}
  .mg.bs .ro svg{width:104px;height:104px;flex:none;transition:transform .5s cubic-bezier(.3,1.3,.5,1)} .mg.bs .ro.dreht svg{animation:roDreh .7s cubic-bezier(.3,0,.2,1)} @keyframes roDreh{to{rotate:1080deg}}
  .mg.bs .ro-t{min-width:150px;font-weight:600;font-size:14px;color:#ffd9c0} .mg.bs .ro-t b{display:block;font:900 clamp(19px,2.4vw,27px)/1.1 Unbounded,Rubik,sans-serif;color:#fff;margin-bottom:3px}
  .mg.bs .ro-k{display:flex;gap:8px;flex-wrap:wrap;max-width:460px} .mg.bs .ro-k:empty{display:none}
  .mg.bs .ro-k button{pointer-events:auto;min-height:50px;padding:0 15px;border:0;border-radius:15px;font:700 15px Rubik,sans-serif;color:#fff;background:rgba(255,255,255,.14);cursor:pointer;transition:transform .1s,filter .1s} .mg.bs .ro-k button:hover{filter:brightness(1.25);transform:translateY(-2px)} .mg.bs .ro-k button.main{background:linear-gradient(180deg,#ff6a6a,#d3204a);box-shadow:0 4px 18px rgba(255,60,90,.5)} .mg.bs .ro-k button:disabled{opacity:.35;cursor:default}
  .mg.bs .ro-k kbd{font:700 11px Rubik,sans-serif;padding:2px 6px;margin-right:7px;border-radius:6px;background:rgba(0,0,0,.28)}
  @media(max-width:760px){.mg.bs .ro{flex-wrap:wrap;width:94vw;box-sizing:border-box;justify-content:center;padding:10px;gap:8px} .mg.bs .ro svg{width:64px;height:64px} .mg.bs .ro-k button{min-height:46px;font-size:13px}} @media(pointer:coarse){.mg.bs .ro-k kbd{display:none}}`,
};
const KREIS = 6.6, R = 9, WAHL = 9, KAMMERN = 6;
const HERZ = '#ff4f6a', GOLD = '#ffc94f';

export class Roulette extends Basis {
  constructor(o){ super(o, INFO); this.R = R; this.z = null; this._welt(); }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#3a1238', 0.0024);
    this.himmel = himmel({ oben:'#0d0826', mitte:'#3a1048', glut:'#ff4a5a', unten:'#1c0a2c', glutH:6, sterne:1, wolken:'#ff6a90', sonne:{ d:[0.55,0.36,0.75], r:0.09, farbe:'#ffe9c4', farbe2:'#ffb48a', mond:true } }); s.add(this.himmel);
    this.L = licht(s, { oben:'#ffd6c8', unten:'#7a2a80', hemi:1.35, sonne:'#ffe0b8', stark:2.5, bereich:13, von:[-9,24,8], gegen1:'#ff4f8a', gegen2:'#ffb04a' });
    w.add(this.stadt = neonstadt({ farben:['#ff3f6e','#ffc24a','#a05bff'], haus:['#1a0a28','#2c0e34'], dunst:'#4a1644' }), this.autos = verkehr({ farben:['#ff5a4a','#ffd9a0','#ff7ad0'] }), this.kegel = scheinwerfer([[0.4,'#ffc24a'],[2.0,'#ff4f7a'],[3.7,'#ffc24a'],[5.2,'#c07bff']]));
    // Boden: ein riesiges Rouletterad
    const N = 24, karte = leinwand(1024,1024,(g,W)=>{ const c = W/2; g.fillStyle = '#5a1f22'; g.fillRect(0,0,W,W); for(let i=0;i<N;i++){ const a = i/N*TAU, b = (i+1)/N*TAU; g.fillStyle = i===0 ? '#17935e' : i%2 ? '#c3213f' : '#211a35'; g.beginPath(); g.moveTo(c,c); g.arc(c,c,c*0.985,a,b); g.fill(); g.strokeStyle = '#ffc94f'; g.lineWidth = 4; g.stroke(); g.save(); g.translate(c,c); g.rotate((a+b)/2+Math.PI/2); g.fillStyle = '#fff'; g.font = `900 ${W*0.05}px ${SCHRIFT}`; g.textAlign = 'center'; g.fillText(String((i*7)%N), 0, -c*0.86); g.restore(); }
      for(const [r,b] of [[0.985,12],[0.80,8],[0.50,8]]){ g.strokeStyle = '#ffc94f'; g.lineWidth = b; g.beginPath(); g.arc(c,c,c*r,0,TAU); g.stroke(); } const v = g.createRadialGradient(c,c,0,c,c,c*0.5); v.addColorStop(0,'#6b1a3a'); v.addColorStop(1,'#34102e'); g.fillStyle = v; g.beginPath(); g.arc(c,c,c*0.49,0,TAU); g.fill(); for(let i=0;i<4;i++){ g.save(); g.translate(c,c); g.rotate(i*Math.PI/2); g.fillStyle = i%2 ? '#ff5a7a' : '#ffe3b0'; g.font = `${W*0.11}px serif`; g.textAlign = 'center'; g.fillText('♠♥♣♦'[i], 0, -c*0.30); g.restore(); } });
    this.platt = plattformRund(R, { karte, licht:'#ffc94f', licht2:'#ff3f6e', rand:'#6a1d4a', glut:0.3 }); w.add(this.platt);
    { const n = 48, m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13,10,8), new THREE.MeshBasicMaterial(), n), M = new THREE.Matrix4(); for(let i=0;i<n;i++){ const a = i/n*TAU; m.setMatrixAt(i, M.makeTranslation(Math.cos(a)*(R+0.45),-0.14,Math.sin(a)*(R+0.45))); m.setColorAt(i,new THREE.Color('#ffd98a')); } this.birnen = m; w.add(m); }
    const T = tribuene({ r:R+6.5, stufen:3, y:-2.2, bogen:[[0.1,1.47],[1.67,3.04],[3.24,4.61],[4.81,6.18]], farbe:'#4a1540', licht:'#ffc94f' }); this.fans = zuschauer(T.orte, ['#ffc94f','#ff4f6a','#ffffff','#b96bff','#ff9a5a']); w.add(T.netz,this.fans); this.jubel = k=>this.fans.userData.jubel(k);
    // Kulisse: Riesenwürfel, Chipstapel, Neonschilder
    const wt = [1,2,3,4,5,6].map(n=>leinwand(128,128,(g)=>{ g.fillStyle = '#fff4ea'; g.fillRect(0,0,128,128); g.fillStyle = '#d3204a'; const P = { 1:[[64,64]],2:[[36,36],[92,92]],3:[[32,32],[64,64],[96,96]],4:[[36,36],[92,36],[36,92],[92,92]],5:[[34,34],[94,34],[64,64],[34,94],[94,94]],6:[[38,30],[90,30],[38,64],[90,64],[38,98],[90,98]] }[n]; for(const [x,y] of P){ g.beginPath(); g.arc(x,y,13,0,TAU); g.fill(); } }));
    const wm = wt.map(t=>new THREE.MeshStandardMaterial({ map:t, roughness:0.3, emissive:'#ffffff', emissiveMap:t, emissiveIntensity:0.18 })); this.wuerfel = [[-17,6,-15,3],[19,9,-9,2.4],[14,5,18,2.8],[-20,10,10,2.2]].map(([x,y,z,g])=>{ const m = new THREE.Mesh(new THREE.BoxGeometry(g,g,g), wm); m.position.set(x,y,z); m.userData.y = y; w.add(m); return m; });
    const chip = new THREE.CylinderGeometry(1.3,1.3,0.34,32), cm = ['#d3204a','#2b50d8','#17935e','#ffb92e','#5a2a9a'].map(f=>stoff(f,{ metalness:0.1, emissive:f, emissiveIntensity:0.18 })), cr = new THREE.TorusGeometry(1.31,0.05,6,32).rotateX(Math.PI/2), cw = neon('#fff0d0',1.2); for(let i=0;i<8;i++){ const a = i*Math.PI/4+0.39, x = Math.cos(a)*(R+3.4), z = Math.sin(a)*(R+3.4), h = 3+(i*3)%5; for(let k=0;k<h;k++){ const m = new THREE.Mesh(chip,cm[(i+k)%5]); m.position.set(x+Math.sin(k*2+i)*0.1,-1.6+k*0.36,z+Math.cos(k*3)*0.1); const r = new THREE.Mesh(cr,cw); r.position.copy(m.position); w.add(m,r); } }
    this.tafeln = [0,1,2,3].map(i=>{ const a = i*Math.PI/2+Math.PI/4, m = schild(6,1.9,'CASINO','#ffc94f',{ klein:'Bumm-Betty lädt durch' }); m.position.set(Math.cos(a)*(R+11.5),6.5,Math.sin(a)*(R+11.5)); m.rotation.y = Math.atan2(-Math.cos(a),-Math.sin(a)); w.add(m); return m; });
    this._kanone();
  }
  _kanone(){
    const g = this.kan = new THREE.Group(); this.buehne.add(g); const rot = stoff('#d8284f',{ metalness:0.35, roughness:0.25, emissive:'#7a0d2c', emissiveIntensity:0.35 }), gold = stoff('#ffc24a',{ metalness:0.85, roughness:0.22, emissive:'#a85c08', emissiveIntensity:0.35 }), dunkel = stoff('#2a1838',{ metalness:0.6 });
    const so = new THREE.Mesh(new THREE.CylinderGeometry(1.6,2.1,0.7,40), dunkel); so.position.y = 0.35; so.castShadow = true; const sr = new THREE.Mesh(new THREE.TorusGeometry(1.85,0.1,8,60), neon(GOLD,2)); sr.rotation.x = Math.PI/2; sr.position.y = 0.42; this.buehne.add(so,sr);
    g.position.y = 0.7; for(const x of [-0.95,0.95]){ const b = new THREE.Mesh(klotz(0.32,1.7,1.3,0.12), gold); b.position.set(x,0,0); b.castShadow = true; g.add(b); }
    const l = this.lauf_ = new THREE.Group(); l.position.y = 1.45; g.add(l);
    // Lauf aus einem Profil, Mündung mit Goldrand, kleines Gesicht
    const P = [[0.02,-1.0],[0.55,-0.92],[0.74,-0.6],[0.74,0.2],[0.62,0.6],[0.6,1.7],[0.86,2.1],[0.9,2.35],[0.68,2.42],[0.5,2.2],[0.46,0.8]].map(p=>new THREE.Vector2(...p)), r = new THREE.Mesh(new THREE.LatheGeometry(P,40).rotateX(Math.PI/2), rot); r.castShadow = true; r.material.side = THREE.DoubleSide; l.add(r);
    for(const [z,q] of [[2.3,0.86],[0.62,0.66]]){ const t = new THREE.Mesh(new THREE.TorusGeometry(q,0.1,10,44), gold); t.position.z = z; l.add(t); }
    for(const x of [-0.27,0.27]){ const a = new THREE.Mesh(new THREE.SphereGeometry(0.21,18,14), neon('#ffffff',1.1)), pu = new THREE.Mesh(new THREE.SphereGeometry(0.1,12,10), new THREE.MeshBasicMaterial({ color:'#12081c' })); a.position.set(x,0.62,1.35); pu.position.set(x,0.68,1.53); l.add(a,pu); (this.auge ||= []).push(a,pu); }
    this.lunte = new THREE.Mesh(new THREE.TorusGeometry(0.3,0.05,6,16,Math.PI*0.9), stoff('#e8d2a0')); this.lunte.position.set(0,0.75,-0.75); this.lunte.rotation.y = Math.PI/2; l.add(this.lunte);
    // Trommel mit sechs Kammern: Lampen zeigen, welche schon leer sind
    const tr = this.trommel = new THREE.Group(); tr.position.z = -0.2; l.add(tr); const tk = new THREE.Mesh(new THREE.CylinderGeometry(1.02,1.02,0.9,36).rotateX(Math.PI/2), dunkel); tk.castShadow = true; tr.add(tk);
    this.kammer = Array.from({ length:KAMMERN },(_,i)=>{ const a = i/KAMMERN*TAU, m = new THREE.Mesh(new THREE.CylinderGeometry(0.21,0.21,1.0,18).rotateX(Math.PI/2), neon(GOLD,1.6)); m.position.set(Math.sin(a)*0.74,Math.cos(a)*0.74,0); tr.add(m); return m; });
    this.strahl = new THREE.Mesh(new THREE.PlaneGeometry(1.5,1).rotateX(-Math.PI/2).translate(0,0,0.5), new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:{ uT:{ value:0 }, uK:{ value:0 }, uF:{ value:new THREE.Color(HERZ) } }, vertexShader:'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader:'varying vec2 v; uniform float uT,uK; uniform vec3 uF; void main(){ float x=abs(v.x-.5)*2.; float p=step(.5,fract(v.y*5.+x*.5+uT*1.6)); gl_FragColor=vec4(uF*(p*.8+.25)*smoothstep(1.,.75,x)*uK*1.6,1.); }' })); this.strahl.position.y = 0.06; this.buehne.add(this.strahl);
    // Podeste der Spieler
    this.pult = Array.from({ length:8 },()=>{ const q = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(1.0,1.15,0.24,36), stoff('#3a1640',{ metalness:0.5 })), b = new THREE.Mesh(new THREE.TorusGeometry(1.0,0.07,8,44), new THREE.MeshBasicMaterial()); a.position.y = 0.12; a.receiveShadow = true; b.rotation.x = Math.PI/2; b.position.y = 0.24; q.add(a,b); q.userData.r = b; this.buehne.add(q); return q; });
  }
  hudBau(H){ const d = document.createElement('div'); d.className = 'ro hidden'; d.innerHTML = `<svg viewBox="-50 -50 100 100"><circle r="47" fill="#1d1230" stroke="${GOLD}" stroke-width="4"/>${Array.from({ length:KAMMERN },(_,i)=>`<circle cx="${(Math.sin(i/KAMMERN*TAU)*29).toFixed(1)}" cy="${(-Math.cos(i/KAMMERN*TAU)*29).toFixed(1)}" r="11.5"/>`).join('')}<circle r="8" fill="${GOLD}"/></svg><div class="ro-t"><b></b><span></span></div><div class="ro-k"></div>`; H.extra.append(d); this.ro = { d, svg:d.querySelector('svg'), k:[...d.querySelectorAll('svg circle')].slice(1,-1), b:d.querySelector('b'), s:d.querySelector('span'), kn:d.querySelector('.ro-k'), alt:'' }; }

  // ----- Runde -----
  statistik(){ return { klicks:0, mut:0, umgelenkt:0 }; }
  auszeichnungen(){ return [ { title:'Nerven aus Stahl', stat:'mut', min:1, text:v=>`${v}× freiwillig abgedrückt` }, { title:'Fiese Tour', stat:'umgelenkt', min:1, text:v=>`${v}× jemanden abgeschossen` }, { title:'Glückspilz', stat:'klicks', min:3, text:v=>`${v}× Klick statt Bumm` } ]; }
  aufbau(n){ this.z = null; this.lade = null; this.nr = -1; this.pult.forEach((q,i)=>{ q.visible = i<n; const a = this.dreh+i/n*TAU; q.position.set(Math.cos(a)*KREIS,0,Math.sin(a)*KREIS); }); this.gier = 0; this.hebel = 0; this._kr = 0; }
  platz(i,n){ const a = this.dreh+i/n*TAU; return { x:Math.cos(a)*KREIS, z:Math.sin(a)*KREIS, y:0.24 }; }
  bereitgestellt(){ this.players.forEach((p,i)=>{ p.fest = true; p.um = 1; p.drehs = 1; p.bonus = 0; p.angst = 0; this.pult[i].userData.r.material.color.set(p.m.color).multiplyScalar(1.8); }); this.dran = (Math.random()*this.players.length)|0; }
  boden(x,z){ for(const q of this.pult) if(q.visible && hyp(x-q.position.x,z-q.position.z)<1) return 0.24; return hyp(x,z)<R+0.4 ? 0 : -Infinity; }
  rundenPunkte(p){ return super.rundenPunkte(p)+p.bonus; }
  spannung(){ return this.z ? klemm(this._quote()*1.3,0,1) : 0; }
  statusText(){ const z = this.z; return z ? `${z.p.m.name} ist dran · ${z.st==='bumm' ? 'Bumm!' : this._zeichen()}` : 'Die Kanone wird geladen'; }
  rundenHinweis(){ return this.runde===this.runden ? 'Finale: ein Knaller mehr' : `von ${this.runden}`; }
  _zeichen(){ const l = this.lade; return l ? `${l.k.filter((v,i)=>v && i>=l.i).length} von ${KAMMERN-l.i} Kammern ist scharf`.replace(/^([2-9].*) ist/,'$1 sind') : ''; }
  _quote(){ const l = this.lade; if(!l) return 0; return l.k.filter((v,i)=>v && i>=l.i).length/(KAMMERN-l.i); }
  _laden(){ const l = this.lebende().length, n = (l>=4 ? 2 : 1)+(this.runde===this.runden && this.runden>1 ? 1 : 0), k = Array(KAMMERN).fill(false); let c = n; while(c>0){ const i = (Math.random()*KAMMERN)|0; if(!k[i]){ k[i] = true; c--; } } this.lade = { k, i:0 }; this.klang.ton(300,0.5,{ art:'square', vol:0.04, zu:3 }); for(let i=0;i<7;i++) this.klang.ton(1100,0.03,{ art:'square', vol:0.04, nach:i*0.07 }); this.dreht = 0.7; }
  _naechster(){ const n = this.players.length; for(let k=1;k<=n;k++){ const p = this.players[(this.dran+k)%n]; if(p.alive && p.fest){ this.dran = p.i; this._zug(p); return; } } }
  _zug(p){ if(!this.lade) this._laden(); this.z = { p, ziel:p, st:'schwenk', t:0, eigen:0 }; this.players.forEach(q=>q.chip.classList.toggle('dran',q===p)); this.klang.ton(520,0.12,{ vol:0.08 }); if(p.m.human===0) this.banner('Du bist dran!', '', 900, '#ffd98a'); p.ai.t = rnd(0.4,1.0); }
  regie(dt){
    if(!this.z){ if(this.phaseT>0.5 && this.lebende().length>1 && !this.players.some(p=>p.alive && (p.faellt || !p.fest))) this._naechster(); return; }
    const z = this.z, p = z.p; z.t += dt;
    if(z.st==='schwenk'){ if(z.t>0.55){ z.st = 'wahl'; z.t = 0; } }
    else if(z.st==='wahl'){
      if(p.bot){ p.ai.t -= dt; if(p.ai.t<=0) this._tat(p, this._denke(p,z)); }
      if(this.z===z && z.st==='wahl' && z.t>WAHL) this._tat(p, z.eigen ? 'weiter' : 'schuss');
    } else if(z.st==='zuender'){ z.ziel.angst = 1; const T = z.T; if(Math.floor((z.t-dt)*5)!==Math.floor(z.t*5)) this.klang.ton(70+z.t*20,0.12,{ art:'sine', vol:0.2, zu:0.7 }); if(z.t>=T) this._ausloesen(z); }
    else if(z.st==='klick'){ if(z.t>0.6){ z.ziel.angst = 0; if(z.ziel!==p){ z.ziel = p; z.st = 'schwenk'; z.t = 0.1; p.ai.t = rnd(0.4,0.9); } else { z.st = 'wahl'; z.t = 0; p.ai.t = rnd(0.4,0.9); } } }
    else if(z.st==='bumm'){ if(z.t>1.7){ this.z = null; this.lade = null; } }
  }
  _denke(p,z){ const q = this._quote(), L = this.level; if(z.ziel!==p) return 'schuss';
    if(z.eigen){ return q<=0.2 && Math.random()<L.lust*0.45 ? 'schuss' : 'weiter'; }
    if(p.drehs && q>=0.45 && Math.random()<0.5+L.reflex*0.5) return 'dreh'; if(p.um && q>=0.33 && Math.random()<0.35+L.reflex*0.5){ const l = this.lebende().filter(o=>o!==p).sort((a,b)=>b.punkte-a.punkte || a.i-b.i); z.ziel = Math.random()<0.6 ? l[0] : pick(l); p.ai.t = 0.8; return 'zielen'; } return 'schuss'; }
  /** Entscheidung des Spielers, der dran ist */
  _tat(p, w){
    const z = this.z; if(!z || z.p!==p || z.st!=='wahl' || this.phase!=='play') return; 
    if(w==='zielen'){ this.klang.tick(0.8); return; }
    if(w==='links' || w==='rechts'){ if(!p.um || z.eigen) return; const l = this.players.filter(o=>o.alive && o.fest), i = l.indexOf(z.ziel); z.ziel = l[(i+(w==='rechts' ? 1 : l.length-1))%l.length]; this.klang.tick(1.2); return; }
    if(w==='dreh'){ if(!p.drehs || z.eigen) return; p.drehs--; this._laden(); z.ziel = p; z.t = 0; p.ai.t = rnd(0.9,1.4); this.feed(`${p.m.name} dreht die Trommel`, p.m.color); return; }
    if(w==='weiter'){ if(!z.eigen) return; this.z = null; this.klang.ton(440,0.1,{ vol:0.07 }); return; }
    if(w!=='schuss') return; if(z.ziel!==p) p.um--; z.st = 'zuender'; z.t = 0; z.T = 0.75+Math.min(1,this._quote()*1.3)*0.8; this.klang.rausch(z.T,{ vol:0.07, art:'highpass', f:3000, bis:7000 });
  }
  _ausloesen(z){
    const l = this.lade, scharf = l.k[l.i], o = z.ziel, p = z.p; l.i++;
    if(!scharf){ z.st = 'klick'; z.t = 0; this.klang.ton(1500,0.04,{ art:'square', vol:0.1 }); this.klang.ton(900,0.05,{ art:'square', vol:0.08, nach:0.05 }); if(o===p){ z.eigen++; p.stats.klicks++; if(z.eigen>1){ p.bonus++; p.stats.mut++; this.stand(p,p.punkte+p.bonus); this.zahl({ x:p.pos.x, y:p.y+2.8, z:p.pos.z },'+1 Mut',GOLD); this.klang.muenze(z.eigen); } } else this.feed(`${p.m.name} zielt auf ${o.m.name}: nur Klick`, p.m.color); this.effekt.hauch(this._muendung(),'#ffffff',4,{ gross:0.5, hoch:1.4, a:0.5 }); this.banner('Klick', o===p ? (z.eigen>1 ? 'Extrapunkt für Mut' : 'Glück gehabt') : 'Jetzt musst du selbst ran', 700); this.emotes?.bot(o,3,0.4); return; }
    z.st = 'bumm'; z.t = 0; zeitlupe(0.7,0.35); this.klang.knall(1.1); const m = this._muendung(); this.effekt.konfetti(m,90,{ v:9 }); this.effekt.blitz(m,'#ffd98a',8,0.3); this.effekt.hauch(m,'#ffe0c0',14,{ gross:1.6, v:4, hoch:1.5, leben:0.9, a:0.6 }); this.effekt.welle({ x:o.pos.x, y:0.2, z:o.pos.z },HERZ,3); this.ruettel(1); this.jubel(1.4); this._kr = 1;
    const d = hyp(o.pos.x,o.pos.z)||1; o.fest = false; o.angst = 0; o.vel.set(o.pos.x/d*9.5,0,o.pos.z/d*9.5); o.vy = 14; o.am = false; o.stun = 9; o.y += 0.1; if(o!==p){ o.von = p; o.vonT = 9; p.stats.umgelenkt++; p.bonus++; this.stand(p,p.punkte+p.bonus); } this.banner('BUMM!', o.m.human!=null ? 'Guten Flug!' : `${o.m.name} hebt ab`, 1500, '#ffd98a'); this.emotes?.menge(0,o,0.5);
  }
  rausText(p,g,k){ return [k ? `${k.m.name} hat ${p.m.name} abgeschossen` : `${p.m.name} hat den Knaller erwischt`, 'Abflug!']; }
  vorbei(){ this.z = null; this.players.forEach(p=>p.chip.classList.remove('dran')); }
  _muendung(){ const a = this.gier; return { x:Math.sin(a)*2.5, y:2.1, z:Math.cos(a)*2.5 }; }

  // ----- Eingaben: einzelne Befehle, gehen online an alle -----
  _will(w, p=this._me()){ if(!p || this.z?.p!==p || this.z.st!=='wahl') return; if(!befehl('tat',w)) this._tat(p,w); }
  netzBefehl(p,name,w){ if(name==='tat' && typeof w==='string') this._tat(p,w); }
  taste(e){ const p = this.z?.p; if(!p || p.m.human==null) return; const T = p.m.human===1 ? { Enter:'schuss', NumpadEnter:'schuss', ArrowLeft:'links', ArrowRight:'rechts', ArrowDown:'weiter', ArrowUp:'dreh' } : { Space:'schuss', KeyA:'links', KeyD:'rechts', KeyE:'weiter', KeyQ:'dreh', ArrowLeft:'links', ArrowRight:'rechts' }; if(T[e.code]) this._will(T[e.code],p); }

  // ----- Anzeige -----
  optik(dt){
    const t = this.t, z = this.z, K = this.kan, zi = z?.ziel; const soll = zi ? Math.atan2(zi.pos.x,zi.pos.z) : this.gier+dt*0.4; this.gier += winkel(soll-this.gier)*Math.min(1,dt*(z?.st==='bumm' ? 1 : 7)); K.rotation.y = this.gier; const zu = z?.st==='zuender'; this._kr = Math.max(0,(this._kr||0)-dt*2.2);
    this.lauf_.rotation.x = 0.03+(zi ? 0 : -0.35)+Math.sin(t*2)*0.02+(zu ? Math.sin(t*50)*0.02*(1+z.t) : 0)-this._kr*0.35; this.lauf_.position.z = -weich(this._kr)*0.7; const sc = zu ? 1+z.t*0.06 : 1+this._kr*0.2; this.lauf_.scale.set(sc,sc,1/sc); if(zu && Math.random()<dt*60) this.effekt.funken({ x:-Math.sin(this.gier)*1.1, y:3.0, z:-Math.cos(this.gier)*1.1 },[GOLD,'#ff7a3a'],1,{ v:2, hoch:3, gross:0.08 });
    this.dreht = Math.max(0,(this.dreht||0)-dt); const l = this.lade, zr = l ? -l.i/KAMMERN*TAU : 0; this._tr = (this._tr||0)+winkel(zr-(this._tr||0))*Math.min(1,dt*9)+this.dreht*dt*40; this.trommel.rotation.z = this._tr; this.kammer.forEach((m,i)=>m.material.color.set(l && i<l.i ? '#3a2a48' : zu ? HERZ : GOLD).multiplyScalar(l && i<l.i ? 1 : zu ? 1.4+Math.sin(t*20)*0.6 : 1.7));
    const S = this.strahl.material.uniforms; S.uT.value = t; S.uK.value += ((zi && z.st!=='bumm' ? (zu ? 1.4 : 0.6) : 0)-S.uK.value)*Math.min(1,dt*8); this.strahl.rotation.y = this.gier; this.strahl.scale.set(1,1,KREIS);
    this.himmel.material.uniforms.uT.value = this.stadt.material.uniforms.uT.value = this.autos.material.uniforms.uT.value = t; this.kegel.userData.tick(t); this.fans.userData.tick(t,dt); this.wuerfel.forEach((m,i)=>{ m.rotation.set(t*0.3+i,t*0.4+i*2,0); m.position.y = m.userData.y+Math.sin(t*0.7+i)*0.7; }); this.platt.userData.top.rotation.z = t*0.05;
    if(!this._bt || t-this._bt>0.09){ this._bt = t; const c = this._bc ||= new THREE.Color(), k = (t*10)|0; for(let i=0;i<48;i++) this.birnen.setColorAt(i,c.set((i+k)%4<2 ? '#ffd98a' : '#8a3a4a').multiplyScalar((i+k)%4<2 ? 2 : 1)); this.birnen.instanceColor.needsUpdate = true; }
    this.tafeln.forEach(m=>m.userData.set(z ? z.p.m.name : 'CASINO', '#ffc94f', z && z.st!=='bumm' ? this._zeichen() : 'Bumm-Betty lädt durch'));
    this._leiste(); this.players.forEach((p,i)=>{ const q = this.pult[i]; if(p.fest) q.scale.setScalar(1+(z?.p===p ? 0.06*Math.sin(t*5)+0.06 : 0)); });
    if(z?.st==='wahl') this.uhr(WAHL-z.t,WAHL); else this.uhr(null); this.rand(zu && zi?.m.human===0 ? 0.4+0.4*Math.sin(t*16) : 0);
  }
  figur(p){ if(p.angst){ p.body.position.x += Math.sin(this.t*60)*0.045; p.body.rotation.x = -0.12; p.body.scale.multiplyScalar(0.97); for(const n of ['ArmL','ArmR']) if(p.J?.[n]) p.J[n].rotation.x = -2.7; } if(!p.fest && p.alive && !p.am){ p.body.rotation.x = this.t*9; } }
  _leiste(){
    const o = this.ro, z = this.z, l = this.lade; if(!o) return; o.d.classList.toggle('hidden',this.phase!=='play' && this.phase!=='end' || !l); if(!l) return; o.d.classList.toggle('dreht',this.dreht>0); o.svg.style.transform = `rotate(${-l.i*60}deg)`; o.k.forEach((c,i)=>{ const f = i<l.i ? '#3a2a48' : GOLD; if(c.getAttribute('fill')!==f) c.setAttribute('fill',f); });
    const p = z?.p, ich = p && p.m.human!=null && z.st==='wahl', zwei = p?.m.human===1, k = [!!ich,z?.eigen,p?.um,p?.drehs,z?.ziel?.m.id,z?.st,l.i,p?.m.id].join(); if(k===o.alt) return; o.alt = k; const q = Math.round(this._quote()*100);
    o.b.textContent = z?.st==='bumm' ? 'BUMM!' : `${q} % Bumm`; o.s.textContent = !z ? '' : z.ziel!==p ? `${p.m.name} zielt auf ${z.ziel.m.name}` : z.st==='zuender' ? 'Die Lunte brennt …' : ich ? (z.eigen ? 'Weitergeben oder noch mal?' : 'Trau dich!') : `${p.m.name} überlegt`;
    const T = [], kn = (w,text,key,main,aus)=>{ const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; if(main) b.className = 'main'; b.disabled = !!aus; const kb = document.createElement('kbd'); kb.textContent = key; b.append(kb,document.createTextNode(text)); b.addEventListener('pointerdown',e=>{ e.preventDefault(); e.stopPropagation(); this._will(w,p); }); T.push(b); };
    if(ich){ kn('schuss', z.ziel!==p ? `Auf ${z.ziel.m.name}!` : z.eigen ? 'Noch mal, +1' : 'Abdrücken', zwei ? 'Enter' : 'Leertaste', true); if(z.eigen) kn('weiter','Weitergeben',zwei ? '↓' : 'E'); else { kn('rechts','Umlenken',zwei ? '← →' : 'A / D',false,!p.um); kn('dreh','Trommel drehen',zwei ? '↑' : 'Q',false,!p.drehs); } } o.kn.replaceChildren(...T);
  }
  kamera(dt, cam){
    const me = this._third() ? this._me() : null, z = this.z, zi = z?.ziel; this._fov(cam,me ? 56 : 46); const mx = this.mouse.inside ? this.mouse.x : 0, my = this.mouse.inside ? this.mouse.y : 0, a = me?.alive || me && !this._weg ? Math.atan2(me.pos.x,me.pos.z)+(me.fest ? 0 : 0) : this.t*0.1; if(me && me.fest) this._ka = a; const w = (me ? (me.fest ? a : (this._ka||0)+ (this.t-(this._kt ??= this.t))*0.06) : this.t*0.1)+0.34-mx*0.75; if(me?.fest) this._kt = undefined;
    const d = (me?.fest ? 12.6 : 16)*(cam.aspect<1 ? 1.35 : 1), P = V(Math.sin(w)*d,(me?.fest ? 5.0 : 8)-my*2.6,Math.cos(w)*d), L = V(0,1.5,0); if(zi){ L.x += zi.pos.x*0.32; L.z += zi.pos.z*0.32; L.y += Math.max(0,zi.y)*0.25; } if(z?.st==='zuender') P.multiplyScalar(1-0.10*weich(z.t/1.2)); const k = 1-Math.exp(-dt*4); this._kp = (this._kp||P.clone()).lerp(P,k); this._kl = (this._kl||L.clone()).lerp(L,k); cam.position.copy(this._kp); cam.lookAt(this._kl); return true;
  }
}
