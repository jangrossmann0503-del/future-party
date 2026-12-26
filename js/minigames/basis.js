// Gemeinsamer Unterbau der neuen Minispiele (Spark-Regen, Raketenhagel, Farbboden, …).
// Er kümmert sich um alles, was in jedem Spiel gleich ist: Figuren, Laufen und Springen, Stöße, Kamera, Eingaben (auch online),
// Runden mit Punktestand, Geister, Anzeige, Töne, Partikel und Siegerehrung. Ein Spiel beschreibt nur noch seine Welt und seine Regeln.
//
//   export class MeinSpiel extends Basis { constructor(o){ super(o, INFO); … Welt bauen … } }
//
// Haken, die ein Spiel überschreibt (alle freiwillig):
//   aufbau(n)            zu Beginn jeder Runde: Map zurücksetzen (n Spieler)
//   platz(i,n)           → { x, z, y?, face? } Startplatz
//   regie(dt)            läuft nur, solange gespielt wird: Ereignisse, Zeit, Punkte
//   immer(dt)            läuft in jeder Phase (Dinge bewegen, die den Verlauf betreffen)
//   optik(dt)            nur Anzeige, darf anders laufen als bei anderen Geräten
//   bot(p,dt)            → Eingabe { x, z, aktion, sprung, ziel:{x,z}, extra, duck }
//   aktion(p, inp)       Linksklick; extra(p, inp) Rechtsklick/E
//   boden(x,z,p)         → Höhe des Bodens oder -Infinity
//   waende(p)            Figur aus Hindernissen schieben
//   rundenPunkte(p)      Punkte am Rundenende (Vorgabe: wie viele vor einem raus waren)
//   geistTat(p, ziel)    was Geister tun (Vorgabe: Schockkugel, fliegt gerade und betäubt kurz)
//   kamera(dt,cam)       → true, wenn das Spiel die Kamera selbst setzt
//
// Online-Regeln stehen in netz.js. Alles unter optik(), effekt.* und klang.* ist reine Anzeige und dort schon eingepackt.
import * as THREE from 'three';
import { createCharacter } from '../characters.js';
import { tastenName, vibriere } from '../controller.js';
import { showIntro, showPodium, announceOne, getFx, pickAwards, fuehrerKrone } from './common.js';
import { zeigeTafel, TAFEL_ZEIT } from './tafel.js';
import { istMensch, eingabe, blickVon, kosmetik } from './netz.js';
import { leise, spielZeit, zeitlupe, zeitlupeAus, nxRoot, geisterLeiste, geisterLook, geistTasten, geistFlugText, geistAktionText, createEmotes, istTouch } from './neu.js';
import { ActionMusik } from './actionmusik.js';
import { createZoom, hinterKopf, geistKamera, siegerKamera } from './kamera.js';
import { V, rnd, pick, TAU } from './kulisse.js';

export const winkel = d=>Math.atan2(Math.sin(d), Math.cos(d));
export const klemm = (x,a,b)=>x<a ? a : x>b ? b : x;
export const weich = x=>{ x = klemm(x,0,1); return x*x*(3-2*x); };
export const hyp = (x,z)=>Math.sqrt(x*x+z*z);
const hyp3 = (x,y,z)=>Math.sqrt(x*x+y*y+z*z);
export { zeitlupe, istMensch, eingabe, kosmetik, getFx, istTouch, announceOne };

export const STUFEN = {
  easy:   { denk:0.36, tempo:0.84, lust:0.4,  fehler:0.6,  reflex:0.35 },
  normal: { denk:0.24, tempo:0.93, lust:0.65, fehler:0.32, reflex:0.6 },
  hard:   { denk:0.14, tempo:1.0,  lust:0.85, fehler:0.13, reflex:0.82 },
  pro:    { denk:0.08, tempo:1.0,  lust:1.0,  fehler:0.03, reflex:0.96 },
};
// Sonderregeln: Ab Runde 2 zieht jede Runde eine Karte, damit sich keine Runde wie die vorige spielt. Welche es in einem Spiel gibt, steht in INFO.karten.
export const KARTEN = {
  mond:   { name:'Mondsprung', text:'Kaum Schwerkraft, alle springen riesig weit', schwer:0.5, sprung:0.92 },
  turbo:  { name:'Turbo', text:'Alle rennen viel schneller', tempo:1.28 },
  eis:    { name:'Glatteis', text:'Der Boden ist spiegelglatt', halt:0.24 },
  wucht:  { name:'Doppelte Wucht', text:'Jeder Stoß fliegt viel weiter', wucht:1.55 },
  mini:   { name:'Zwergenrunde', text:'Alle sind winzig und flink', gross:0.62, tempo:1.12 },
  kopf:   { name:'Dickköpfe', text:'Riesenköpfe! Wer rempelt, federt weg', kopf:1.75, wucht:1.2 },
  flummi: { name:'Flummischuhe', text:'Nach jedem Sprung hüpfst du noch mal', huepf:0.6 },
};
const WURF_V = 34, STARR = 1.0;   // Geister-Wurf: Tempo und wie lange er betäubt
const FIGUR = 1.25, SCHRITT = 2.0, RADIUS = 0.5;

// ---------- Töne ----------
export class Klang {
  constructor(getVolume){ this.getVolume = getVolume || (()=>0.6); this.ctx = null; this.letzt = {}; }
  _c(){
    if(!this.ctx){ try{ const c = this.ctx = new (window.AudioContext||window.webkitAudioContext)(); this.out = c.createGain(); this.out.connect(c.destination); }catch(e){ this.ctx = null; return null; } }
    if(this.ctx.state==='suspended') this.ctx.resume();
    this.out.gain.value = this.getVolume()*leise(0.3); return this.ctx;
  }
  ton(freq, dur, { art='triangle', vol=0.12, zu=0, nach=0 }={}){
    const c = this._c(); if(!c) return; const t = c.currentTime+nach, o = c.createOscillator(), g = c.createGain(); o.type = art; o.frequency.setValueAtTime(freq, t);
    if(zu) o.frequency.exponentialRampToValueAtTime(Math.max(28, freq*zu), t+dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t+dur); o.connect(g); g.connect(this.out); o.start(t); o.stop(t+dur+0.02);
  }
  rausch(dur, { vol=0.3, f=900, art='lowpass', bis=80, nach=0 }={}){
    const c = this._c(); if(!c) return; const t = c.currentTime+nach;
    if(!this.buf){ const n = c.sampleRate*2, b = this.buf = c.createBuffer(1,n,c.sampleRate), ch = b.getChannelData(0); for(let i=0;i<n;i++) ch[i] = Math.random()*2-1; }
    const s = c.createBufferSource(); s.buffer = this.buf; const q = c.createBiquadFilter(); q.type = art; q.frequency.setValueAtTime(f, t); q.frequency.exponentialRampToValueAtTime(Math.max(40,bis), t+dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t+dur); s.connect(q); q.connect(g); g.connect(this.out); s.start(t, Math.random()*(1.9-Math.min(1.8,dur)), dur+0.05);
  }
  /** höchstens alle ms einmal */
  oft(name, ms){ const n = performance.now(); if(n-(this.letzt[name]||0)<ms) return false; this.letzt[name] = n; return true; }
  sprung(){ this.ton(260, 0.18, { vol:0.08, zu:2 }); }
  land(){ this.rausch(0.08, { vol:0.09, f:700, bis:150 }); }
  wusch(){ this.rausch(0.17, { vol:0.15, art:'bandpass', f:2600, bis:600 }); }
  treffer(k=0.5){ this.ton(150, 0.17, { art:'sine', vol:0.3+k*0.2, zu:0.5 }); this.rausch(0.12, { vol:0.22+k*0.2, f:1900, bis:200 }); }
  boing(){ this.ton(180, 0.32, { art:'sine', vol:0.2, zu:2.6 }); this.ton(360, 0.2, { vol:0.06, zu:1.8, nach:0.05 }); }
  knall(k=1){ this.ton(70, 0.7*k, { art:'sine', vol:0.45*k, zu:0.45 }); this.rausch(0.6*k, { vol:0.42*k, f:1500, bis:60 }); }
  muenze(i=0){ const p = [0,2,4,7,9,12,14,16][i%8]; this.ton(988*Math.pow(2,p/12), 0.07, { art:'square', vol:0.045 }); this.ton(1319*Math.pow(2,p/12), 0.16, { art:'square', vol:0.04, nach:0.06 }); }
  gut(){ [659,880,1175].forEach((f,i)=>this.ton(f, 0.16, { vol:0.1, nach:i*0.07 })); }
  schlecht(){ this.ton(220, 0.22, { art:'sawtooth', vol:0.08, zu:0.7 }); this.ton(165, 0.3, { art:'sawtooth', vol:0.08, zu:0.6, nach:0.14 }); }
  alarm(){ [660,880].forEach((f,i)=>this.ton(f, 0.15, { art:'square', vol:0.045, nach:i*0.16 })); }
  tick(h=1){ this.ton(880*h, 0.06, { art:'square', vol:0.05 }); }
  raus(){ this.ton(520, 0.5, { art:'triangle', vol:0.14, zu:0.22 }); this.rausch(0.35, { vol:0.18, f:1200, bis:120 }); }
  finale(){ [523,659,784,1046].forEach((f,i)=>this.ton(f, 0.3, { vol:0.12, nach:i*0.1 })); }
  item(){ [784,988,1319,1568].forEach((f,i)=>this.ton(f, 0.12, { art:'square', vol:0.035, nach:i*0.045 })); }
}

// ---------- Partikel: ein Netz für Funken/Konfetti, eins für Leuchten/Staub, eins für Ringe ----------
const PM = 460, PN = 520;
export class Effekte {
  constructor(gruppe){
    this.g = gruppe; this.k = []; this.n = []; this.r = []; this.lager = [];
    this.fest = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshBasicMaterial(), PM); this.fest.frustumCulled = false; this.fest.count = 0; this.fest.setColorAt(0, new THREE.Color()); this.fest.instanceColor.setUsage(THREE.DynamicDrawUsage); this.fest.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const geo = this.geo = new THREE.BufferGeometry(), a = (n,s)=>{ const b = new THREE.BufferAttribute(new Float32Array(PN*s),s); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n,b); return b; };
    this.aP = a('position',3); this.aF = a('f',4); this.aG = a('g',2); geo.setDrawRange(0,0);
    this.wolke = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor, uniforms:{ uH:{ value:800 } },
      vertexShader:'attribute vec4 f; attribute vec2 g; varying vec4 vF; varying float vA; uniform float uH; void main(){ vF=f; vA=g.y; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(280.,g.x*uH*projectionMatrix[1][1]/gl_Position.w); }',
      fragmentShader:'varying vec4 vF; varying float vA; void main(){ float l=length(gl_PointCoord*2.-1.), a=smoothstep(1.,.0,l); a*=a*vF.a; gl_FragColor=vec4(vF.rgb*a,a*(1.-vA)); }' })); this.wolke.frustumCulled = false; this.wolke.renderOrder = 5;
    this.ringG = new THREE.RingGeometry(0.84,1,56); this.ringG.rotateX(-Math.PI/2); gruppe.add(this.fest, this.wolke);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._a = V(0.5,0.7,0.5).normalize(); this._s = V(); this._p = V(); this._c = new THREE.Color(); this.leicht = 1;
  }
  /** Eckige Funken oder Konfetti. farbe: Farbe oder Liste, o: { v Tempo, hoch, g Schwerkraft, gross, leben, streu, hell } */
  funken(p, farbe, n=10, o={}){
    n = Math.round(n*this.leicht); const { v=3.4, hoch=3.5, g=11, gross=0.12, leben=0.75, streu=0.2, hell=1.6, zug=0.6, flach=1 } = o, l = Array.isArray(farbe) ? farbe : [farbe];
    for(let i=0;i<n;i++){ if(this.k.length>=PM) this.k.shift(); const w = rnd(0,TAU), k = v*rnd(0.35,1); this.k.push({ x:p.x+rnd(-streu,streu), y:(p.y||0)+rnd(0,streu*2), z:p.z+rnd(-streu,streu), vx:Math.cos(w)*k, vy:hoch*rnd(0.4,1.15), vz:Math.sin(w)*k, g, zug, s:gross*rnd(0.6,1.4), fl:flach, a:rnd(0,6), d:rnd(-12,12), t:0, l:leben*rnd(0.7,1.25), c:this._c.set(pick(l)).multiplyScalar(hell).clone() }); }
  }
  konfetti(p, n=40, o={}){ this.funken(p, ['#ff4f9a','#4fe3ff','#ffd23f','#7cff9b','#b98bff','#ffffff'], n, { v:6, hoch:9, g:7, zug:1.6, gross:0.17, leben:2.2, flach:0.2, hell:1.25, ...o }); }
  /** Weiche Punkte. add 1 = leuchtet, 0 = Staub/Rauch */
  hauch(p, farbe, n=4, o={}){
    n = Math.max(1, Math.round(n*this.leicht)); const { v=0.8, hoch=0.8, g=0, gross=0.6, wachs=1.6, leben=0.5, streu=0.2, add=0, a=0.7, hell=1, vx=0, vy=0, vz=0 } = o;
    for(let i=0;i<n;i++){ if(this.n.length>=PN) this.n.shift(); const w = rnd(0,TAU); this._c.set(farbe).multiplyScalar(hell); this.n.push({ x:p.x+rnd(-streu,streu), y:(p.y||0)+rnd(0,streu), z:p.z+rnd(-streu,streu), vx:vx+Math.cos(w)*v*rnd(0.3,1), vy:vy+hoch*rnd(0.4,1.2), vz:vz+Math.sin(w)*v*rnd(0.3,1), g, s:gross*rnd(0.7,1.3), w:wachs, t:0, l:leben*rnd(0.75,1.25), r:this._c.r, gr:this._c.g, b:this._c.b, a, add }); }
  }
  staub(p, farbe='#cfd4ff', n=2, s=1){ this.hauch({ x:p.x, y:(p.y||0)+0.1, z:p.z }, farbe, n, { gross:0.42*s, a:0.4, v:0.7*s, hoch:0.6 }); }
  blitz(p, farbe, gross=4, leben=0.22){ this.hauch(p, farbe, 1/this.leicht, { gross, leben, add:1, a:1, v:0, hoch:0, streu:0, wachs:1.5, hell:1.6 }); }
  /** Ring, der über den Boden läuft */
  welle(p, farbe, r=2, leben=0.5, hell=2){
    const m = this.lager.pop() || new THREE.Mesh(this.ringG, new THREE.MeshBasicMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide })); m.material.color.set(farbe).multiplyScalar(hell); m.material.opacity = 1; m.position.set(p.x,(p.y||0)+0.07,p.z); m.scale.setScalar(0.01); m.visible = true; this.g.add(m); this.r.push({ m, r, t:0, l:leben });
  }
  ausbruch(p, farbe, k=1){ this.blitz({ x:p.x, y:(p.y||0)+0.8, z:p.z }, farbe, 5*k); this.funken(p, [farbe,'#ffffff'], 16*k, { v:6*k, hoch:7*k }); this.hauch({ x:p.x, y:(p.y||0)+0.5, z:p.z }, farbe, 6*k, { gross:1.3*k, v:3*k, hoch:1.6, leben:0.6, add:0.6, a:0.6 }); this.welle(p, farbe, 2.6*k); }
  update(dt){
    let i = 0; this.k = this.k.filter(o=>(o.t += dt)<o.l);
    for(const o of this.k){ const z = Math.exp(-o.zug*dt); o.vx *= z; o.vz *= z; o.vy = o.vy*z-o.g*dt; o.x += o.vx*dt; o.y += o.vy*dt; o.z += o.vz*dt; o.a += o.d*dt; const s = o.s*Math.min(1,(o.l-o.t)*4/o.l); this._m.compose(this._p.set(o.x,o.y,o.z), this._q.setFromAxisAngle(this._a,o.a), this._s.set(s,s*o.fl,s)); this.fest.setMatrixAt(i, this._m); this.fest.setColorAt(i, o.c); i++; }
    this.fest.count = i; if(i){ this.fest.instanceMatrix.needsUpdate = true; this.fest.instanceColor.needsUpdate = true; }
    i = 0; this.n = this.n.filter(o=>(o.t += dt)<o.l);
    for(const o of this.n){ o.vy -= o.g*dt; o.x += o.vx*dt; o.y += o.vy*dt; o.z += o.vz*dt; const u = o.t/o.l; this.aP.setXYZ(i,o.x,o.y,o.z); this.aF.setXYZW(i,o.r,o.gr,o.b,o.a*(1-u)*Math.min(1,u*12+0.3)); this.aG.setXY(i,o.s*(1+(o.w-1)*u),o.add); i++; }
    this.geo.setDrawRange(0,i); if(i) this.aP.needsUpdate = this.aF.needsUpdate = this.aG.needsUpdate = true;
    this.r = this.r.filter(o=>{ o.t += dt; const u = o.t/o.l; if(u>=1){ o.m.visible = false; o.m.removeFromParent(); this.lager.push(o.m); return false; } o.m.scale.setScalar(0.2+(1-(1-u)*(1-u))*o.r); o.m.material.opacity = 1-u; return true; });
    this.wolke.material.uniforms.uH.value = innerHeight*Math.min(2,devicePixelRatio)/2;
  }
  leer(){ this.k = []; this.n = []; this.r.forEach(o=>{ o.m.removeFromParent(); this.lager.push(o.m); }); this.r = []; this.update(0); }
}

// ---------- Oberfläche ----------
const CSS = `
.mg.bs{position:fixed;inset:0;z-index:20;pointer-events:none;font-family:Rubik,system-ui,sans-serif;color:#f4f7ff}
.mg.bs .hidden{display:none!important}
.mg.bs.podium>*{display:none!important}
.mg.bs.tafel>:not(.pt){visibility:hidden}
.mg.bs .mg-top{position:absolute;top:14px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:8px;width:min(calc(100vw - 230px),1100px)}
.mg.bs .mg-title{font-family:Unbounded,Rubik,sans-serif;font-weight:900;font-size:clamp(18px,3vw,28px);background:linear-gradient(180deg,#fff,var(--a));-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 14px color-mix(in srgb,var(--a) 50%,transparent))}
.mg.bs .mg-title{max-height:60px;transition:opacity .6s,max-height .6s,margin .6s} .mg.bs.los .mg-title{opacity:0;max-height:0;margin-bottom:-8px}
.mg.bs .mg-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.mg.bs .mg-chip{position:relative;display:flex;align-items:center;gap:6px;padding:4px 10px;border-radius:99px;background:rgba(10,10,38,.62);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(6px);font-size:13px;font-weight:600;transition:opacity .3s,transform .2s}
.mg.bs .mg-chip i{width:9px;height:9px;border-radius:50%;background:var(--c);box-shadow:0 0 8px var(--c)}
.mg.bs .mg-chip.ich{border-color:rgba(255,255,255,.75)} .mg.bs .mg-chip.dran{background:color-mix(in srgb,var(--c) 55%,#0a0a26);transform:scale(1.08)}
.mg.bs .mg-chip.vorn{background:linear-gradient(90deg,rgba(255,210,63,.55),rgba(12,17,42,.7))} .mg.bs .mg-status:empty{display:none}
.mg.bs .mg-chip.out{opacity:.45} .mg.bs .mg-chip.out span{text-decoration:line-through}
.mg.bs .mg-chip b{min-width:20px;padding:0 5px;border-radius:99px;background:rgba(255,255,255,.18);text-align:center;font-weight:800;font-variant-numeric:tabular-nums}
.mg.bs .mg-chip b.plop{animation:bsPlop .3s}
@keyframes bsPlop{40%{transform:scale(1.5);background:var(--c)}}
.mg.bs .mg-status{font-weight:700;font-size:15px;padding:6px 16px;border-radius:99px;background:rgba(10,10,38,.62);border:1px solid rgba(255,255,255,.14)}
.mg.bs .mg-status.warn{background:rgba(160,30,40,.88);border-color:#ff9a8b}
.mg.bs .bs-uhr{position:absolute;top:18px;right:20px;width:74px;height:74px;border-radius:50%;display:grid;place-items:center;font:900 25px Unbounded,Rubik,sans-serif;font-variant-numeric:tabular-nums;background:radial-gradient(closest-side,rgba(10,10,38,.92) 80%,transparent 81%),conic-gradient(var(--a) calc(var(--p,1)*360deg),rgba(255,255,255,.14) 0)}
.mg.bs .bs-uhr.knapp{color:#ff8f8f;animation:bsPuls .5s infinite alternate} @keyframes bsPuls{to{transform:scale(1.12)}}
.mg.bs .mg-banner{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);font-family:Unbounded,Rubik,sans-serif;font-weight:900;text-align:center;font-size:clamp(28px,6.5vw,78px);line-height:1.05;text-shadow:0 2px 0 rgba(8,8,34,.9),0 0 6px rgba(8,8,34,.9),0 0 16px rgba(8,8,34,.65),0 6px 30px rgba(0,0,0,.5);width:96vw}
.mg.bs .mg-banner small{display:block;font-family:Rubik,sans-serif;font-weight:700;font-size:clamp(14px,2.2vw,22px);margin-top:10px;opacity:.95}
.mg.bs .mg-banner.pop{animation:bsPop .45s cubic-bezier(.2,1.6,.4,1)}
body .mg.bs .mg-banner.karte small{display:table;margin:14px auto 0;padding:11px 24px;border-radius:18px;background:rgba(10,10,38,.86);border:2px solid var(--a);box-shadow:0 0 34px color-mix(in srgb,var(--a) 45%,transparent);opacity:1}
@keyframes bsPop{from{transform:translate(-50%,-50%) scale(.4);opacity:0}}
.mg.bs .mg-tag{position:absolute;left:0;top:0;will-change:transform;white-space:nowrap;font-weight:700;font-size:12px;padding:2px 9px;border-radius:99px;background:rgba(10,10,38,.62);border:1px solid rgba(255,255,255,.18)}
.mg.bs .mg-tag::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--c);margin-right:6px;vertical-align:1px}
.mg.bs .mg-tag.you{border-color:#ffd23f}
.mg.bs .bs-zahl{position:absolute;left:0;top:0;font:900 22px Unbounded,Rubik,sans-serif;color:var(--c);text-shadow:0 2px 0 rgba(8,8,30,.8),0 0 10px rgba(8,8,30,.7);animation:bsZahl .9s ease-out both}
@keyframes bsZahl{0%{opacity:0;margin-top:14px}20%{opacity:1;margin-top:-6px}100%{opacity:0;margin-top:-54px}}
.mg.bs .mg-help{position:absolute;left:14px;bottom:14px;font-size:12px;color:#c9cdf0;background:rgba(10,10,38,.55);padding:8px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.12)}
.mg.bs .bs-feed{position:absolute;left:14px;top:84px;display:grid;gap:5px;justify-items:start}
.mg.bs .bs-feed div{font-size:13px;font-weight:600;padding:5px 11px;border-radius:11px;background:rgba(10,10,38,.64);border-left:3px solid var(--c);animation:bsFeed 5s both}
@keyframes bsFeed{0%{opacity:0;transform:translateX(-14px)}6%,85%{opacity:1;transform:none}100%{opacity:0}}
.mg.bs .bs-ziel{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px;border-radius:50%;border:2px solid rgba(255,255,255,.85);box-shadow:0 0 8px rgba(0,10,50,.6)}
.mg.bs .bs-ziel::after{content:"";position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px;border-radius:50%;background:#fff}
.mg.bs .bs-koennen{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);display:flex;gap:10px}
.mg.bs .bs-koennen div{position:relative;overflow:hidden;display:flex;align-items:center;gap:8px;min-height:42px;padding:0 16px 0 12px;border-radius:14px;background:rgba(10,10,38,.72);border:1px solid rgba(255,255,255,.22);font-weight:700;font-size:14px}
.mg.bs .bs-koennen div::before{content:"";position:absolute;inset:0;background:var(--c,var(--a));opacity:.34;transform-origin:left;transform:scaleX(var(--p,1))}
.mg.bs .bs-koennen span{position:relative} .mg.bs .bs-koennen kbd{position:relative;font:700 11px Rubik,sans-serif;padding:2px 6px;border-radius:6px;background:rgba(255,255,255,.18)} .mg.bs .bs-koennen .voll{border-color:#fff}
.mg.bs .bs-rand{position:absolute;inset:0;opacity:0;transition:opacity .12s;box-shadow:inset 0 0 120px 24px var(--rf,#ff2a3a)}
.mg.bs .mg-stick{position:absolute;left:24px;bottom:24px;width:130px;height:130px;border-radius:50%;background:rgba(10,10,38,.4);border:2px solid rgba(255,255,255,.2);pointer-events:auto;touch-action:none}
.mg.bs .mg-stick b{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px;border-radius:50%;background:rgba(255,255,255,.35)}
.mg.bs .mg-btn{position:absolute;width:88px;height:88px;border-radius:50%;border:2px solid rgba(255,255,255,.35);display:grid;place-items:center;text-align:center;font-family:Unbounded,sans-serif;font-weight:700;font-size:11px;pointer-events:auto;touch-action:none;color:#fff;user-select:none;background:radial-gradient(circle at 50% 35%,color-mix(in srgb,var(--a) 80%,#fff0),rgba(20,20,70,.85))}
.mg.bs .mg-btn.b0{right:20px;bottom:20px;width:98px;height:98px} .mg.bs .mg-btn.b1{right:128px;bottom:26px} .mg.bs .mg-btn.b2{right:36px;bottom:130px}
@media (max-width:700px){ .mg.bs .mg-top{top:70px;width:96vw} .mg.bs .mg-chip{font-size:11px;padding:3px 8px} .mg.bs .mg-help{display:none} .mg.bs .bs-feed{top:190px} .mg.bs .bs-uhr{top:70px;right:8px;width:56px;height:56px;font-size:18px} .mg.bs .bs-koennen{bottom:240px} }
@media (pointer:coarse),(max-width:1500px){ .mg.bs .mg-help{display:none} }
@media (prefers-reduced-motion:reduce){ .mg.bs *{animation-duration:.01s!important} .mg.bs .bs-feed div{animation:none!important} }
`;
const _p = V(), _w = V(), _d = V();
const KNOEPFE = 'button,select,input,.mg-stick,.mg-btn,#setup,.mgc,.nx-emo,.bs-klick';

// ---------- Unterbau ----------
export class Basis {
  constructor({ getVolume }={}, info){
    this.I = { akzent:'#4fe3ff', runden:3, tempo:6.2, sprung:7.2, schwer:21, zoom:{ start:7.5, max:26 }, springen:true, geist:{ text:'Schockkugel', cd:2.6 }, tod:-7, sicht:62, stupsen:true, flug:{ r:26, h:15 }, ...info };
    const s = this.scene = new THREE.Scene(); this.world = new THREE.Group(); s.add(this.world); this.arena = { world:this.world }; this.buehne = new THREE.Group(); this.world.add(this.buehne);
    this.klang = kosmetik(new Klang(getVolume)); this.effekt = kosmetik(new Effekte(this.buehne)); this.musik = new ActionMusik(getVolume, this.I.musik);
    this.players = []; this.keys = new Set(); this.active = false; this.phase = 'intro'; this.shake = 0; this.bomben = [];
    this.touch = { x:0, z:0, active:false, d:false, j:false, b:false }; this.mouse = { x:0, y:0, inside:false, down:false, klick:false, rechts:false, rklick:false };
    this.camYaw = 0; this.camPitch = 0.42; this.ringGeo = new THREE.RingGeometry(0.62,0.8,40);
    this.zoom = createZoom({ key:this.I.id, start:this.I.zoom.start, max:this.I.zoom.max, aktiv:()=>this.active && this._third() });
    kosmetik(this, '_kamera', '_hudStep', '_figuren', 'optik', 'banner', 'feed', 'status', 'zahl', '_beam', 'ruettel', 'koennen', 'uhr', 'rand');
    this._onMouse = e=>{
      if(!this.active) return; const M = this.mouse;
      if(e.type==='mouseup'){ if(e.button===0) M.down = false; if(e.button===2) M.rechts = false; return; }
      if(e.target.closest?.(KNOEPFE)) return;
      if(e.type==='mousemove'){ M.x = e.clientX/innerWidth*2-1; M.y = -(e.clientY/innerHeight*2-1); M.inside = true; if(this.I.freieMaus) return;
        this.camYaw -= klemm(e.movementX,-120,120)*0.0028; this.camPitch = klemm(this.camPitch+klemm(e.movementY,-120,120)*0.0022, -0.5, 1.25); return; }
      if(e.button===2){ M.rechts = M.rklick = true; return; } if(e.button!==0) return;
      if(!this.I.freieMaus && this._third() && !document.pointerLockElement){ try{ const el = document.body, r = el.requestPointerLock?.({ unadjustedMovement:true }); r?.catch?.(()=>{ try{ el.requestPointerLock()?.catch?.(()=>{}); }catch(e2){} }); }catch(err){} }
      M.down = M.klick = true;
    };
    this._onMenu = e=>{ if(this.active && !e.target.closest?.('input,textarea')) e.preventDefault(); };
    this._onLeave = ()=>{ this.mouse.inside = false; }; this._onBlur = ()=>{ this.mouse.inside = this.mouse.down = this.mouse.rechts = false; this.keys.clear(); };
    this._onKey = e=>{ if(e.target.closest?.('input,select,textarea')) return;
      if(e.type==='keydown'){ if(!e.repeat) this.taste?.(e); this.keys.add(e.code); if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Slash'].includes(e.code) && this.active) e.preventDefault(); } else this.keys.delete(e.code); };
  }
  // ----- Haken mit Vorgaben -----
  aufbau(){} immer(){} optik(){} regie(){} aktion(){} extra(){} waende(){}
  bot(){ return {}; }
  boden(x, z){ return hyp(x,z)<(this.R||12) ? 0 : -Infinity; }
  platz(i, n){ const a = this.dreh+i/n*TAU, r = (this.R||12)*0.6; return { x:Math.cos(a)*r, z:Math.sin(a)*r }; }
  rundenPunkte(p){ return this.players.filter(o=>o!==p && o.rausT<p.rausT).length; }
  rundeText(w){ return [w.length===1 ? w[0].m.name : 'Unentschieden', w.length===1 ? (this.runden>1 ? `gewinnt Runde ${this.runde}` : 'gewinnt!') : w.length ? 'Alle gleich weit' : 'Keiner übrig']; }
  spannung(){ return klemm(this.spiel/50,0,1); }
  statusText(){ return `Noch ${this.lebende().length} im Spiel`; }
  auszeichnungen(){ return []; }
  statistik(){ return {}; }

  _me(){ return this.players.find(p=>p.m.human===0); }
  _third(){ return !!this._me() && !this.players.some(p=>p.m.human===1); }
  _camFwd(){ return { x:Math.sin(this.camYaw), z:Math.cos(this.camYaw) }; }
  lebende(){ return this.players.filter(p=>p.alive); }
  ruettel(k, p){ const me = this._me(); if(p && me && p!==me){ const q = p.pos || p, d = hyp(me.pos.x-q.x, me.pos.z-q.z); k *= klemm(1.3-d/14,0,1); } if(k>this.shake) vibriere(k); this.shake = Math.max(this.shake, k); }

  // ----- Start / Ende -----
  start({ players, difficulty='normal', runden=this.I.runden, onFinish, onAgain, onExit }){
    this.stop();
    Object.assign(this, { onFinish, onAgain, onExit, active:true, t:0, spiel:0, phase:'intro', phaseT:0, _result:false, podium:null, runde:1, karte:null, _alteKarten:[], runden, _zaehl:9, _flugK:0 });
    this.level = STUFEN[difficulty] || STUFEN.normal; zeitlupeAus(); const order = players.slice(0,8);
    this._hudBau(); this.nx = nxRoot(); this.geistBar = geisterLeiste(this.nx);
    this._aufstellen(order.map(m=>({ m, punkte:0, siege:0, vorher:0, plus:0, platz:0 })));
    this.emotes = createEmotes({ root:this.nx, spieler:()=>this.players, kamera:()=>this._cam, pos:p=>_w.set(p.body.position.x, p.body.position.y+2.9, p.body.position.z), sichtbar:p=>p.alive || !!p.geist });
    addEventListener('keydown', this._onKey); addEventListener('keyup', this._onKey); addEventListener('contextmenu', this._onMenu);
    for(const n of ['mousedown','mouseup','mousemove']) addEventListener(n, this._onMouse);
    document.addEventListener('mouseleave', this._onLeave); addEventListener('blur', this._onBlur); this.zoom.an(); this.status('Gleich geht’s los …');
    this._abort = new AbortController(); const I = this.I, humans = this.players.filter(p=>p.m.human!=null).map(p=>({ name:p.m.name, color:p.m.color, set:p.m.human })), zwei = humans.some(h=>h.set===1);
    const akt = I.tasten || {}, tasten = zwei ? [['WASD','Laufen'], ...(I.springen ? [['Leertaste','Springen']] : []), ...(akt.d ? [['F',akt.d]] : []), ...(akt.b ? [['E',akt.b]] : []), ['Pfeile','Spieler 2'], ...(I.springen ? [['Enter','Springen 2']] : []), ...(akt.d ? [['Shift rechts',akt.d+' 2']] : []), ...(akt.b ? [['Minus',akt.b+' 2']] : [])]
      : [['WASD','Laufen'], ...(akt.d ? [['Linksklick',akt.d]] : []), ...(akt.b ? [['Rechtsklick / E',akt.b]] : []), ...(I.springen ? [['Leertaste','Springen']] : []), ...(akt.duck ? [['Shift',akt.duck]] : []), ['Maus','Umschauen'], ['Mausrad','Zoom']];
    showIntro({ title:I.name, runden, accent:I.akzent, signal:this._abort.signal, tagline:I.ort+' · '+(I.modus || 'Alle gegen alle'), rules:[...I.anleitung, ...(runden>1 ? [{ title:`${runden} Runden`, text:I.rundenText || 'Wer länger durchhält, bekommt mehr Punkte. Die höchste Summe gewinnt.' }] : [])],
      controls:I.eigeneTasten || tasten, touchControls:[['Joystick','Laufen'], ...(akt.d ? [[akt.D,akt.d]] : []), ...(I.springen ? [['SPRUNG','Springen']] : []), ...(akt.b ? [[akt.B,akt.b]] : [])], humans, botCount:this.players.length-humans.length,
      onCount:n=>{ this._zaehl = n; if(n===0) this._los(); } }).catch(()=>{});
  }
  _los(){ this.phase = 'play'; this.phaseT = 0; const M = this.mouse; M.down = M.klick = M.rklick = false; this._titelT = setTimeout(()=>this.hud?.root.classList.add('los'), 2500); const K = this.koenig; if(K && this.I.kopfgeld!==false && this.I.ausscheiden!==false) this.feed(`Kopfgeld: +1 Punkt, wer ${K.m.name} rauswirft`, '#ffd23f'); this.los?.(); announceOne(['Los geht’s!','Und los!']); }
  _aufstellen(liste){
    const n = liste.length; Object.assign(this, { spiel:0, shake:0, tafel:null, gewertet:false, finale:false, _ende:false, dreh:rnd(0,TAU) }); this.players = []; this.hud.tags.replaceChildren(); this.hud.chips.replaceChildren(); this.anzahl = n;
    this.aufbau(n);
    this.players = liste.map(({ m, punkte, siege, vorher, plus, platz, stats },i)=>{
      const s = this.platz(i,n), c = createCharacter(m.color), body = new THREE.Group(); body.rotation.order = 'YXZ'; body.scale.setScalar(FIGUR); body.add(c.root); const y = s.y ?? Math.max(0, this.boden(s.x,s.z,null)); body.position.set(s.x,y,s.z);
      const face = s.face ?? Math.atan2(-s.x,-s.z); body.rotation.y = face; c.setSkin(m.skin); this.buehne.add(body);
      const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color:new THREE.Color(m.color).multiplyScalar(2), transparent:true, opacity:0.9, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 })); ring.rotation.x = -Math.PI/2; ring.position.set(s.x,y+0.04,s.z); this.buehne.add(ring);
      const el = (t,c,x)=>{ const e = document.createElement(t); if(c) e.className = c; if(x!=null) e.textContent = x; return e; };
      const tag = el('div','mg-tag'+(m.human!=null ? ' you' : ''),m.name); tag.style.setProperty('--c', m.color); this.hud.tags.append(tag);
      const chip = el('div','mg-chip'+(m.human===0 ? ' ich' : '')), pkt = el('b','',punkte); chip.style.setProperty('--c', m.color); chip.append(el('i'), el('span','',m.name), pkt); this.hud.chips.append(chip); if(this.runden<2 && !this.I.zaehlt) pkt.hidden = true;
      return { i, m, c, body, ring, tag, chip, pkt, punkte, siege, vorher, plus, platz, bot:!istMensch(m), pos:V(s.x,0,s.z), vel:V(), y, vy:0, am:true, luft:0, jB:0, face, alive:true, rausT:Infinity, faellt:false, geist:null, weg:0, stun:0, armT:0, armArt:0, schutz:0, von:null, vonT:0, tempoT:0, tempoK:1, moving:false, duck:0,
        inp:{ x:0, z:0 }, druck:false, druckB:false, stats:stats || { kicks:0, ...this.statistik() }, ai:{ t:rnd(0,0.2), x:0, z:0 } };
    });
    this._kroenen();
    this.players.forEach((p,i)=>setTimeout(()=>{ if(!this.active || !this.players.includes(p)) return; p.c.show(); p.da = true; this._beam(p); this.klang.ton(300+i*60, 0.35, { art:'sine', vol:0.09, zu:3 }); }, 300+i*150));
    const me = this._me(); if(me){ this.camYaw = me.face; this.camPitch = this.I.neigung ?? 0.42; } this._head = null; this.bereitgestellt?.();
  }
  /** Wer nach Punkten allein führt, trägt ab Runde 2 eine Krone. Auf ihn ist ein Kopfgeld ausgesetzt: +1 Punkt für den, der ihn rauswirft. */
  _kroenen(){ fuehrerKrone(this); }
  _raeumen(){
    this.tafel?.remove(); this.tafel = null; this.hud?.root.classList.remove('tafel'); if(this.nx) this.nx.style.display = '';
    this.players.forEach(p=>{ p.body.removeFromParent(); p.ring.removeFromParent(); p.sterne?.removeFromParent(); p.ring.material.dispose(); p.geist?.mats.forEach(m=>m.dispose()); }); this.players = []; this.bomben.forEach(b=>b.o.removeFromParent()); this.bomben = []; this.effekt.leer(); this.aufraeumen?.();
  }
  _werten(){
    this.gewertet = true; for(const p of this.players){ p.vorher = p.punkte; p.plus = this.rundenPunkte(p)+(p.kopf||0); p.rang = 0; } const max = Math.max(...this.players.map(p=>p.plus));
    for(const p of this.players){ p.punkte += p.plus; p.platz = 1+this.players.filter(o=>o.plus>p.plus).length; if(p.plus===max) p.siege++; p.pkt.textContent = p.punkte; }
  }
  _stand(){ return [...this.players].sort((a,b)=>b.punkte-a.punkte || b.siege-a.siege || a.platz-b.platz || a.i-b.i); }
  _zeigeStand(){
    clearTimeout(this._bannerT); this.hud.banner.classList.add('hidden'); const zwei = this.players.some(p=>p.m.human===1); this.hud.root.classList.add('tafel'); if(this.nx) this.nx.style.display = 'none';
    this.tafel = zeigeTafel({ root:this.hud.root, titel:this.I.tafel || 'Punktestand', runde:this.runde, runden:this.runden, farbe:this.I.akzent, zeilen:this._stand().map(p=>({ id:p.m.id, name:p.m.name, color:p.m.color, skin:p.m.skin, ich:p.m.human==null ? false : zwei ? 'P'+(p.m.human+1) : true, vorher:p.vorher, plus:p.plus, punkte:p.punkte })) });
  }
  _naechste(){
    const l = this.players.map(p=>({ m:p.m, punkte:p.punkte, siege:p.siege, vorher:p.vorher, plus:p.plus, platz:p.platz, stats:p.stats })); this._raeumen(); this.geistBar?.weg(); this.runde++; this._zieheKarte(); this.phase = 'bereit'; this.phaseT = 0; this._zahl = 4;
    this._aufstellen(l); this.banner(this.runde===this.runden ? 'Letzte Runde' : `Runde ${this.runde}`, this.karte ? `Sonderregel: ${this.karte.name}` : this.rundenHinweis?.() || `von ${this.runden}`, 0); if(this.karte) this.klang.item(); this.status('');
  }
  _zieheKarte(){ let l = (this.I.karten || []).filter(k=>!this._alteKarten.includes(k)); this.karte = null; if(!l.length) return; const k = pick(l); this._alteKarten.push(k); this.karte = KARTEN[k]; }
  _bereit(){
    this.hud.banner.classList.toggle('karte', !!this.karte);
    const z = Math.ceil((3.7-this.phaseT)/0.75); if(z>=this._zahl) return; this._zahl = z;
    if(z>0){ this.banner(String(z), this.karte ? `${this.karte.name}: ${this.karte.text}` : '', 0); this.klang.ton(440, 0.12, { art:'sine', vol:0.12 }); } else { this.hud.banner.classList.remove('karte'); this.banner('Los!', '', 700); this.klang.ton(880, 0.3, { art:'sine', vol:0.14 }); this._los(); }
  }
  stop(){
    this.active = false; this.musik.kill(); this._abort?.abort(); this.podium?.close(); this.podium = null; clearTimeout(this._bannerT); clearTimeout(this._titelT); this.emotes?.dispose(); this.emotes = null; this.nx?.remove(); this.nx = null; document.body.classList.remove('nx-ohne-hilfe'); zeitlupeAus(); this.zoom.aus();
    removeEventListener('keydown', this._onKey); removeEventListener('keyup', this._onKey); removeEventListener('contextmenu', this._onMenu); for(const n of ['mousedown','mouseup','mousemove']) removeEventListener(n, this._onMouse); document.removeEventListener('mouseleave', this._onLeave); removeEventListener('blur', this._onBlur);
    try{ if(document.pointerLockElement) document.exitPointerLock(); }catch(e){} this._raeumen(); this.hud?.root.remove(); this.hud = null; this.keys.clear(); Object.assign(this.touch, { x:0, z:0, active:false, d:false, j:false, b:false });
  }

  // ----- Anzeige -----
  _hudBau(){
    for(const [id,css] of [['mg-css-bs',CSS],['mg-css-bs-'+this.I.id,this.I.css]]) if(css && !document.getElementById(id)){ const s = document.createElement('style'); s.id = id; s.textContent = css; document.head.append(s); }   // jedes Spiel bringt sein eigenes CSS mit
    const I = this.I, akt = I.tasten || {}, root = document.createElement('div'); root.className = 'mg bs '+I.id; root.style.setProperty('--a', I.akzent);
    root.innerHTML = `<div class="bs-rand"></div><div class="mg-tags"></div><div class="mg-top"><div class="mg-title"></div><div class="mg-chips"></div><div class="mg-status"></div></div><div class="bs-uhr hidden"></div><div class="bs-feed"></div><div class="mg-banner hidden"></div><div class="bs-ziel hidden"></div><div class="bs-koennen"></div><div class="bs-extra"></div><div class="mg-help"></div>`;
    const q = s=>root.querySelector(s); q('.mg-title').textContent = I.name; q('.mg-help').textContent = I.hilfe || ['Laufen: WASD', akt.d && `${akt.d}: Linksklick oder F`, akt.b && `${akt.b}: Rechtsklick oder E`, I.springen && 'Springen: Leertaste', akt.duck && `${akt.duck}: Shift`, 'Zoom: Mausrad'].filter(Boolean).join(' · ');
    document.body.append(root); this.hud = { root, tags:q('.mg-tags'), chips:q('.mg-chips'), status:q('.mg-status'), banner:q('.mg-banner'), feed:q('.bs-feed'), ziel:q('.bs-ziel'), extra:q('.bs-extra'), koennen:q('.bs-koennen'), uhr:q('.bs-uhr'), rand:q('.bs-rand') }; this._koennen = {};
    if(istTouch()) this._touchBau(root, akt); this.hudBau?.(this.hud);
  }
  _touchBau(root, akt){
    const T = this.touch, stick = document.createElement('div'); stick.className = 'mg-stick'; const knob = document.createElement('b'); stick.append(knob); root.append(stick); let id = null;
    const move = e=>{ const r = stick.getBoundingClientRect(); let dx = (e.clientX-r.left-r.width/2)/(r.width/2), dy = (e.clientY-r.top-r.height/2)/(r.height/2); const l = Math.hypot(dx,dy); if(l>1){ dx/=l; dy/=l; } T.x = dx; T.z = dy; knob.style.transform = `translate(${dx*37}px,${dy*37}px)`; };
    stick.addEventListener('pointerdown', e=>{ id = e.pointerId; stick.setPointerCapture(id); T.active = true; move(e); }); stick.addEventListener('pointermove', e=>{ if(e.pointerId===id) move(e); });
    const end = e=>{ if(e.pointerId!==id) return; id = null; T.x = T.z = 0; T.active = false; knob.style.transform = ''; }; stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    [akt.d && ['d',akt.D], this.I.springen && ['j','SPRUNG'], akt.b && ['b',akt.B], akt.duck && !akt.b && ['u','DUCKEN']].filter(Boolean).forEach(([k,text],i)=>{ const b = document.createElement('div'); b.className = 'mg-btn b'+i; b.textContent = text; root.append(b); b.addEventListener('pointerdown', e=>{ e.preventDefault(); b.setPointerCapture(e.pointerId); T[k] = true; }); for(const n of ['pointerup','pointercancel']) b.addEventListener(n, ()=>{ T[k] = false; }); });
  }
  status(text, warn=false){ const s = this.hud?.status; if(!s) return; if(s.textContent!==text) s.textContent = text; s.classList.toggle('warn', warn); }
  banner(gross, klein, ms=1800, farbe){
    if(!this.hud) return; const b = this.hud.banner; b.textContent = gross; b.style.color = farbe || ''; if(klein){ const s = document.createElement('small'); s.textContent = klein; b.append(s); }
    b.classList.remove('hidden','pop'); void b.offsetWidth; b.classList.add('pop'); clearTimeout(this._bannerT); if(ms) this._bannerT = setTimeout(()=>b.classList.add('hidden'), ms);
  }
  feed(text, farbe){ const f = this.hud?.feed; if(!f) return; const d = document.createElement('div'); d.textContent = text; d.style.setProperty('--c', farbe); f.append(d); while(f.children.length>4) f.firstChild.remove(); setTimeout(()=>d.remove(), 5000); }
  /** Kleine Zahl, die an einer Stelle der Welt aufsteigt */
  zahl(p, text, farbe='#ffd23f'){ if(!this.hud || !this._cam) return; _w.set(p.x,p.y||0,p.z).project(this._cam); if(_w.z>1 || Math.abs(_w.x)>1 || Math.abs(_w.y)>1) return; const d = document.createElement('div'); d.className = 'bs-zahl'; d.textContent = text; d.style.setProperty('--c', farbe); d.style.left = (_w.x+1)/2*innerWidth+'px'; d.style.top = (1-_w.y)/2*innerHeight+'px'; this.hud.tags.append(d); setTimeout(()=>d.remove(), 900); }
  /** Anzeige einer Fähigkeit unten in der Mitte: p 0…1 = bereit. text null entfernt sie */
  koennen(id, text, p=1, taste='', farbe){
    const H = this.hud; if(!H) return; let e = this._koennen[id]; if(text==null){ if(e){ e.remove(); delete this._koennen[id]; } return; }
    if(!e){ e = this._koennen[id] = document.createElement('div'); e.append(document.createElement('kbd'), document.createElement('span')); H.koennen.append(e); }
    if((taste = tastenName(taste)) && e.firstChild.textContent!==taste){ e.firstChild.textContent = taste; } e.firstChild.hidden = !taste || istTouch(); if(e.lastChild.textContent!==text) e.lastChild.textContent = text; e.style.setProperty('--p', klemm(p,0,1).toFixed(3)); if(farbe) e.style.setProperty('--c', farbe); e.classList.toggle('voll', p>=1);
  }
  uhr(rest, ganz){ const u = this.hud?.uhr; if(!u) return; u.classList.toggle('hidden', rest==null); if(rest==null) return; const s = String(Math.max(0,Math.ceil(rest))); if(u.textContent!==s){ u.textContent = s; if(rest<=5.01 && rest>0 && this.phase==='play') this.klang.tick(rest<=1 ? 1.5 : 1); } u.style.setProperty('--p', klemm(rest/ganz,0,1).toFixed(3)); u.classList.toggle('knapp', rest<=5); }
  rand(k, farbe){ const r = this.hud?.rand; if(!r) return; r.style.opacity = klemm(k,0,1).toFixed(2); if(farbe) r.style.setProperty('--rf', farbe); }
  /** Punktzahl auf dem Schild oben ändern */
  stand(p, n){ if(p.pkt.textContent===String(n)) return; p.pkt.textContent = n; p.pkt.classList.remove('plop'); void p.pkt.offsetWidth; p.pkt.classList.add('plop'); }

  // ----- Ablauf -----
  update(dt, camera){
    if(!this.active) return; this._cam = camera; dt = spielZeit(dt); this.t += dt; this.phaseT += dt;
    if(this.phase==='play'){ this.spiel += dt; this.regie(dt); if(this.phase==='play' && !this.finale && this.I.finale!==false && this.players.length>2 && this.lebende().length===2){ this.finale = true; this.klang.finale(); this.banner('Finale!', this.lebende().map(p=>p.m.name).join(' gegen '), 1700); announceOne(['Finale!']); } }
    else if(this.phase==='bereit') this._bereit();
    else if(this.phase==='end' && !this._result){
      if(!this.gewertet) this._werten(); const s = this.phaseT-(this.I.nachlauf ?? 2.6);
      if(this.runden<2){ if(s>0) this._ergebnis(); } else if(s>TAFEL_ZEIT){ if(this.runde<this.runden) this._naechste(); else { this.tafel?.remove(); this.tafel = null; this._ergebnis(); } } else if(s>0 && !this.tafel) this._zeigeStand();
    }
    this.musik.laufen(this.phase!=='intro' && !this._result, this.phase==='play' ? this.spannung() : 0);
    this.immer(dt); this._schritt(dt); this._bombenlauf(dt);
    if(this.phase==='play' && !this._ende) this._pruefe();
    this._figuren(dt); this.optik(dt); this.emotes?.update(dt); this.effekt.update(dt);
    if(this.podium) this.podium.update(dt); else this._kamera(dt, camera);
    this._hudStep();
  }
  /** Runde vorbei, sobald höchstens einer übrig ist */
  _pruefe(){ if(this.I.ausscheiden===false) return; const l = this.lebende(); if(l.length<=(this.players.length>1 ? 1 : 0)) this.rundeVorbei(l); }
  rundeVorbei(sieger){
    if(this.phase!=='play') return; this._ende = true; zeitlupe(0.9,0.3); this.phase = 'end'; this.phaseT = 0; const [a,b] = this.rundeText(sieger); this.sieger = sieger; this.jubel?.(1.6);
    for(const p of sieger){ p.vel.multiplyScalar(0.3); p.c.cheer(); this.effekt.konfetti({ x:p.pos.x, y:p.y+2, z:p.pos.z }, 50); }
    this.klang.finale(); this.banner(a, b, 0); if(sieger.length===1) announceOne(['{name} gewinnt!'], { name:sieger[0].m.name }); this.vorbei?.(sieger);
  }

  // ----- Eingaben -----
  _mensch(p){
    const N = eingabe(p); if(!N) return this._tasten(p);
    return { x:N.x||0, z:N.z||0, aktion:!!N.d, sprung:!!N.j, extra:!!N.b, duck:!!N.s, ziel:typeof N.a==='number' && isFinite(N.a) ? { x:Math.sin(N.a), z:Math.cos(N.a) } : null, wurf:!!N.w, hoch:N.h||0, bk:N.bk || null, roh:N };
  }
  netzLies(){
    const p = this._me(); if(!p) return null; const i = this._tasten(p), g = !!p.geist, zielt = i.ziel && (this.I.zieltImmer || i.aktion || i.extra || p.armT>0);
    return { x:i.x, z:i.z, d:i.aktion, j:i.sprung, b:i.extra, s:i.duck, a:zielt ? Math.atan2(i.ziel.x, i.ziel.z)||0.0001 : null, w:g && i.wurf, h:g && i.hoch, bk:(g && i.wurf || this.I.blick && (i.aktion||i.extra)) && this._cam && blickVon(this._cam), ...(this.netzMehr?.(p)||{}) };
  }
  _tasten(p){
    const k = this.keys, T = this.touch, M = this.mouse, set = p.m.human, solo = !this.players.some(o=>o.m.human===1), G = geistTasten(k, set, !solo); let x = 0, z = 0, aktion = false, sprung = false, extra = false, duck = false, wurf = G.aktion;
    if(set===0){
      if(k.has('KeyA')) x--; if(k.has('KeyD')) x++; if(k.has('KeyW')) z--; if(k.has('KeyS')) z++;
      sprung = k.has('Space') || T.j; aktion = M.down || M.klick || k.has('KeyF') || T.d; extra = M.rechts || M.rklick || k.has('KeyE') || T.b; duck = k.has('ShiftLeft') || k.has('KeyC') || !!T.u; wurf = wurf || M.down || M.klick || T.d || T.j; if(T.active){ x = T.x; z = T.z; } M.klick = M.rklick = false;
    }
    if(set===1 || solo){ if(k.has('ArrowLeft')) x--; if(k.has('ArrowRight')) x++; if(k.has('ArrowUp')) z--; if(k.has('ArrowDown')) z++; sprung = sprung || k.has('Enter') || k.has('NumpadEnter'); aktion = aktion || k.has('ShiftRight') || k.has('Numpad0'); extra = extra || k.has('Slash'); if(this.I.ducken && k.has('Slash')) duck = true; }
    // Gemeinsame Kamera für zwei Spieler an einem Gerät steht bei -z und schaut nach +z: Tasten umdrehen, damit D auch im Bild rechts ist
    if(!this._third() && (!this.kamera || this.I.zweiDreh) && (this.I.vorn ?? 1)>0){ x = -x; z = -z; }
    let ziel = null; if(set===0 && this._third()){ const f = this._camFwd(), rx = -f.z, rz = f.x, a = -z*f.x+x*rx, b = -z*f.z+x*rz; x = a; z = b; if(!istTouch()) ziel = f; }
    const l = Math.hypot(x,z); if(l>1){ x/=l; z/=l; } return { x, z, aktion, sprung, extra, duck, ziel, wurf, hoch:G.hoch };
  }

  // ----- Simulation -----
  stoss(p, jx, jz, hoch=0, stun=0.25){ if(p.schild>0) return false; const kw = this.karte?.wucht || 1; jx *= kw; jz *= kw; p.vel.x += jx; p.vel.z += jz; const v = hyp(p.vel.x,p.vel.z), m = (this.I.maxStoss ?? 20)*kw; if(v>m){ p.vel.x *= m/v; p.vel.z *= m/v; } p.stun = Math.max(p.stun, stun); if(hoch){ p.vy = Math.max(p.vy,hoch); p.y += 0.02; p.am = false; } return true; }
  _schritt(dt){
    const spielt = this.phase==='play', I = this.I;
    for(const p of this.players){
      p.stun -= dt; p.armT -= dt; p.vonT -= dt; p.schutz -= dt; p.tempoT -= dt; p.jB -= dt; p.starr -= dt; p.starrFrei -= dt; if(p.schild>0) p.schild -= dt;
      if(p.geist){ this._geist(p, dt); continue; }
      if(!p.alive){ p.weg += dt; if(I.geist && p.weg>1.4 && this.phase==='play') this._werdeGeist(p); continue; }
      let inp = { x:0, z:0 }; let halt = null; const frei = spielt && !p.faellt && !p.fest; if(frei) inp = p.bot ? this.bot(p, dt) : this._mensch(p); else if(spielt && !p.bot) halt = this._mensch(p); if(p.starr>0) inp = { x:0, z:0 }; p.inp = inp;
      if(frei && p.stun<=0){ if(inp.ziel && (inp.aktion || inp.extra || p.armT>0 || I.zieltImmer)) p.face = Math.atan2(inp.ziel.x, inp.ziel.z); else if(hyp(inp.x,inp.z)>0.15) p.face = Math.atan2(inp.x, inp.z); }
      const neuD = inp.aktion && !p.druck, neuB = inp.extra && !p.druckB; p.druck = !!(halt || inp).aktion; p.druckB = !!(halt || inp).extra; if(neuD) p.will = 0.16; else p.will = (p.will||0)-dt;
      if(frei && p.stun<=0){ if(p.will>0 && this.aktion(p, inp)!==false) p.will = 0; if(neuB) this.extra(p, inp); }
      this._lauf(p, inp, dt); if(halt) p.jD = halt.sprung;      // wer beim Fallen eine Taste hält, soll danach nicht von selbst hechten oder springen
    }
    if(I.stupsen){ const l = this.players.filter(p=>p.alive && !p.faellt && !p.fest);
      for(let i=0;i<l.length;i++) for(let j=i+1;j<l.length;j++){ const a = l[i], b = l[j]; if(Math.abs(a.y-b.y)>1.3) continue; let dx = b.pos.x-a.pos.x, dz = b.pos.z-a.pos.z, d = hyp(dx,dz); const m = RADIUS*2; if(d<m){ if(d<1e-4){ dx = 1; dz = 0; d = 1; } dx/=d; dz/=d; const u = (m-Math.min(d,m))/2; a.pos.x -= dx*u; a.pos.z -= dz*u; b.pos.x += dx*u; b.pos.z += dz*u; const v = (a.vel.x-b.vel.x)*dx+(a.vel.z-b.vel.z)*dz; if(v>0){ const s = v*0.5; a.vel.x -= dx*s; a.vel.z -= dz*s; b.vel.x += dx*s; b.vel.z += dz*s; if(v>7){ b.von = a; b.vonT = 2.5; this.klang.treffer(0); } } } } }
  }
  _lauf(p, inp, dt){
    const I = this.I, spielt = this.phase==='play', tempo = I.tempo*(p.bot ? this.level.tempo : 1)*(p.tempoT>0 ? p.tempoK : 1)*(p.duck>0.5 ? 0.55 : 1)*(this.karte?.tempo || 1), geht = hyp(inp.x||0,inp.z||0)>0.1; p.duck = I.ducken && inp.duck && p.stun<=0 ? 1 : 0;
    if(inp.sprung && !p.jD) p.jB = 0.14; p.jD = !!inp.sprung; p.luft = p.am ? 0 : p.luft+dt;
    if(I.springen && p.jB>0 && (p.am || p.luft<0.1 && p.vy<=0) && p.stun<=0 && !p.faellt && !p.fest){ p.vy = I.sprung*(p.sprungK||1)*(this.karte?.sprung || 1); p.am = false; p.luft = 1; p.jB = 0; p.y += 0.02; p.stats.spruenge = (p.stats.spruenge||0)+1; this.klang.sprung(); this.effekt.staub({ x:p.pos.x, y:p.y, z:p.pos.z }, '#ffffff', 3); }
    if(!p.jD && p.vy>I.sprung*0.45 && p.stun<=0 && !p.wurf_ && !p.bot && I.sprungHalten) p.vy -= 30*dt;
    const wx = (inp.x||0)*tempo, wz = (inp.z||0)*tempo; let ax = wx-p.vel.x, az = wz-p.vel.z; const al = hyp(ax,az), A = (p.faellt ? 0 : p.stun>0 ? (p.am ? (p.starr>0 ? 16 : 9) : 2) : !p.am ? (I.luft ?? 18) : geht ? (I.antritt ?? 52) : (I.bremse ?? 46))*(p.glatt>0 ? 0.13 : p.am && this.karte?.halt || 1)*dt; if(p.glatt>0) p.glatt -= dt; if(al>A){ ax *= A/al; az *= A/al; } p.vel.x += ax; p.vel.z += az;
    p.pos.x += p.vel.x*dt; p.pos.z += p.vel.z*dt; if(p.mit){ p.pos.x += p.mit.x*dt; p.pos.z += p.mit.z*dt; } p.moving = geht && p.am;
    if(!p.faellt && !p.fest) this.waende(p, dt);
    const h = p.faellt ? -Infinity : this.boden(p.pos.x, p.pos.z, p); p.h = h;
    if(p.am){ if(h>-1e8 && Math.abs(h-p.y)<0.5) p.y = h; else { p.am = false; p.vy = Math.min(0,p.vy); } }
    if(!p.am){ p.vy -= I.schwer*(this.karte?.schwer || 1)*dt; const vor = p.y; p.y += p.vy*dt; if(p.vy<=0 && h>-1e8 && p.y<=h && vor>=h-0.55){ p.y = h; if(p.vy<-7){ this.klang.land(); this.effekt.staub({ x:p.pos.x, y:h, z:p.pos.z }, '#ffffff', 4); } p.landung?.(); this.landet?.(p, p.vy); if(this.karte?.huepf && p.vy<-6 && p.stun<=0 && !p.faellt){ p.vy *= -this.karte.huepf; this.klang.sprung(); } if(p.vy<=0){ p.vy = 0; p.am = true; } } }
    if(!p.faellt && p.y<-1.1 && h<-1e8 && I.tod>-1e8 && !I.keinFall){ p.faellt = true; p.vel.multiplyScalar(0.7); }
    if(p.y<I.tod && this.phase!=='intro'){ if(spielt) this.raus(p, 'sturz'); else if(this.phase==='end'){ const q = this.rettung(p); p.pos.x = q.x; p.pos.z = q.z; p.y = (q.y||0)+3; p.vy = 0; p.vel.set(0,0,0); p.faellt = false; } }
  }
  rettung(){ return { x:0, z:0, y:0 }; }
  /** Spieler scheidet aus. grund: freier Text fürs Spiel, siehe rausText */
  raus(p, grund){
    if(!p.alive || this.phase!=='play') return; p.alive = false; p.rausT = this.spiel; p.weg = 0; p.grund = grund; p.c.hide(); p.ring.visible = false; p.chip.classList.add('out'); this.klang.raus(); this.jubel?.(0.9); const o = { x:p.pos.x, y:Math.max(p.y,-3), z:p.pos.z }; this.effekt.ausbruch(o, p.m.color, 1);
    const k = p.vonT>0 && p.von && p.von!==p ? p.von : null; const kopf = k && p===this.koenig && this.I.kopfgeld!==false; if(k) k.stats.kicks++; const [text,ich] = this.rausText(p, grund, k); this.feed(text, (k||p).m.color);
    if(p===this.koenig) this.effekt.funken({ ...o, y:o.y+2 }, ['#ffd23f','#fff3b0'], 26, { v:5, hoch:7 }); if(kopf){ k.kopf = (k.kopf||0)+1; this.klang.item(); this.zahl({ x:k.pos.x, y:k.y+2.6, z:k.pos.z }, '+1 Kopfgeld'); this.feed(`${k.m.name} holt sich das Kopfgeld`, '#ffd23f'); } if(p.m.human!=null){ this.banner(ich || 'Raus!', text, 1700); this.ruettel(0.8); } else if(k?.m.human!=null) this.banner('Erwischt!', p.m.name, 1100); if(k) this.emotes?.bot(k, 0, 0.6); this.ausgeschieden?.(p, grund);
  }
  rausText(p, grund, k){ return [k ? `${k.m.name} wirft ${p.m.name} raus` : `${p.m.name} ist raus`, 'Raus!']; }

  // ----- Geister -----
  _werdeGeist(p){
    const me = p.m.human===0, r = hyp(p.pos.x,p.pos.z)||1, R = this.I.geist.weit ?? 15; p.body.rotation.set(0,p.face,0); p.body.visible = true; p.vel.set(0,0,0); if(r>R*0.8){ p.pos.x *= R*0.8/r; p.pos.z *= R*0.8/r; } p.geist = { cd:1.2, h:4, t:0, mats:geisterLook(p.c.root), a:Math.atan2(p.pos.z,p.pos.x), dreh:Math.random()<0.5 ? 1 : -1, held:true }; p.c.show(); p.tag.textContent = '👻 '+p.m.name;
    p.faellt = false; p.stun = 0; if(me){ this._head = null; this.zoom.mindestens(6); this.banner('Du bist ein Geist!', `${geistFlugText()}. ${geistAktionText()}: ${this.I.geist.text}`, 3000); } else if(p.m.human===1) this.banner(`${p.m.name} ist ein Geist!`, `${geistFlugText(1)}. ${geistAktionText(1)}: ${this.I.geist.text}`, 3000);
  }
  _geist(p, dt){
    const g = p.geist, I = this.I.geist, hE = I.ebene ?? 0; g.t += dt; g.cd -= dt; let x = 0, z = 0, hoch = 0, ziel = null;
    if(this.phase==='play'){
      if(p.bot){ g.a += dt*0.3*g.dreh; const R = I.kreis ?? (this.R||12)+2, zx = Math.cos(g.a)*R+(I.mitte?.x||0)-p.pos.x, zz = Math.sin(g.a)*R+(I.mitte?.z||0)-p.pos.z, l = hyp(zx,zz); if(l>0.4){ x = zx/l*0.6; z = zz/l*0.6; } if(g.cd<-2.2 && Math.random()<dt*0.45){ const o = pick(this.lebende()); if(o){ const T = hyp(o.pos.x-p.pos.x,o.pos.z-p.pos.z)/WURF_V; ziel = { x:o.pos.x+o.vel.x*T+rnd(-1.3,1.3), z:o.pos.z+o.vel.z*T+rnd(-1.3,1.3), y:o.y+0.5 }; } } }
      else { const i = this._mensch(p); x = i.x; z = i.z; hoch = i.hoch||0; const neuD = i.wurf && !g.held; g.held = i.wurf; const bk = i.bk || (!eingabe(p) && this._third() && this._cam && blickVon(this._cam)); if(neuD && g.cd<=0) ziel = this._zielpunkt(p, g, bk, hE); }
    }
    if(ziel){ g.cd = I.cd; p.armT = 0.3; p.face = Math.atan2(ziel.x-p.pos.x, ziel.z-p.pos.z); this.geistTat(p, ziel); }
    const k = 1-Math.exp(-dt*(p.bot ? 6 : 16)); const gt = I.tempo ?? 11; p.vel.x += (x*gt-p.vel.x)*k; p.vel.z += (z*gt-p.vel.z)*k; p.pos.x += p.vel.x*dt; p.pos.z += p.vel.z*dt; g.h = klemm(g.h+hoch*7*dt, hE+1.2, hE+13); const mx = I.mitte?.x||0, mz = I.mitte?.z||0, d = hyp(p.pos.x-mx,p.pos.z-mz), R = I.weit ?? 22; if(d>R){ p.pos.x = mx+(p.pos.x-mx)*R/d; p.pos.z = mz+(p.pos.z-mz)*R/d; }
    if(p.armT<=0){ if(p.bot) p.face = Math.atan2(mx-p.pos.x,mz-p.pos.z); else if(p.vel.lengthSq()>0.6) p.face = Math.atan2(p.vel.x,p.vel.z); } p.y = g.h;
    if(p.m.human===0){ if(this.phase==='end') this.geistBar?.weg(); else this.geistBar?.zeige('👻 Geist', g.cd>0 ? 'Gleich wieder bereit …' : istTouch() ? I.text : `${geistAktionText()}: ${I.text} · ${geistFlugText()}`, 1-Math.max(0,g.cd)/I.cd); }
  }
  /** Worauf der Blick zeigt: der erste Spieler dicht am Sehstrahl (mit Vorhalt), sonst der Punkt am Boden */
  _zielpunkt(p, g, bk, hE){
    const vor = o=>{ const T = hyp3(o.pos.x-p.pos.x,o.pos.z-p.pos.z,o.y-p.y)/WURF_V; return { x:o.pos.x+(o.vel.x+(o.mit?.x||0))*T, z:o.pos.z+(o.vel.z+(o.mit?.z||0))*T, y:o.y+0.9 }; };
    if(!bk){ let b = null, bd = 9; for(const o of this.lebende()){ const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz); if(d<bd && Math.abs(winkel(Math.atan2(dx,dz)-p.face))<0.5){ bd = d; b = o; } } return b ? vor(b) : { x:p.pos.x+Math.sin(p.face)*7, z:p.pos.z+Math.cos(p.face)*7, y:hE }; }
    let b = null, bs = 1; for(const o of this.lebende()){ const dx = o.pos.x-bk[0], dy = o.y+0.9-bk[1], dz = o.pos.z-bk[2], t = dx*bk[3]+dy*bk[4]+dz*bk[5]; if(t<1 || t>70) continue; const s = hyp3(dx-bk[3]*t,dy-bk[4]*t,dz-bk[5]*t)/(1.1+t*0.035); if(s<bs){ bs = s; b = o; } } if(b) return vor(b);
    const t = bk[4]<-0.02 ? Math.min(60,(hE-bk[1])/bk[4]) : 60; return { x:bk[0]+bk[3]*t, y:bk[1]+bk[4]*t, z:bk[2]+bk[5]*t };
  }
  /** Vorgabe: Schockkugel. Fliegt schnurgerade auf das Ziel und betäubt, wen sie trifft */
  geistTat(p, q){
    if(!this._kGeo){ this._kGeo = new THREE.IcosahedronGeometry(0.3,3); this._kMat = new THREE.MeshBasicMaterial({ color:new THREE.Color('#fff3b0').multiplyScalar(1.8) }); this._kHof = new THREE.MeshBasicMaterial({ color:new THREE.Color('#ffc53d').multiplyScalar(1.3), transparent:true, opacity:0.38, depthWrite:false, blending:THREE.AdditiveBlending }); }
    const o = new THREE.Mesh(this._kGeo, this._kMat), hof = new THREE.Mesh(this._kGeo, this._kHof); hof.scale.set(1.7,1.7,2.6); o.add(hof); const sx = p.pos.x, sy = p.y+1, sz = p.pos.z, dx = q.x-sx, dy = (q.y||0)-sy, dz = q.z-sz, L = Math.max(0.5,hyp3(dx,dy,dz)); o.position.set(sx,sy,sz); o.lookAt(q.x,q.y||0,q.z); this.buehne.add(o);
    this.bomben.push({ o, p, x:sx, y:sy, z:sz, dx:dx/L, dy:dy/L, dz:dz/L, L, s:0 }); this.klang.ton(520,0.16,{ art:'sawtooth', vol:0.05, zu:2.4 }); this.klang.wusch();
  }
  _bombenlauf(dt){
    for(let i=this.bomben.length-1;i>=0;i--){
      const b = this.bomben[i], w = Math.min(WURF_V*dt,b.L-b.s); b.s += w; b.x += b.dx*w; b.y += b.dy*w; b.z += b.dz*w; b.o.position.set(b.x,b.y,b.z); this.effekt.hauch({ x:b.x, y:b.y, z:b.z },'#ffc53d',1,{ gross:0.5, add:0.9, leben:0.22, v:0.2, hoch:0 });
      let wen = null, wd = 1.05; if(!this.bombeTrifft) for(const o of this.players){ if(!o.alive || o.faellt || o.geist) continue; const d = hyp3(o.pos.x-b.x,(o.y+0.9-b.y)*0.7,o.pos.z-b.z); if(d<wd){ wd = d; wen = o; } }
      if(!wen && b.s<b.L-1e-6) continue; b.o.removeFromParent(); this.bomben.splice(i,1); if(this.bombeTrifft?.(b)) continue;
      const q = { x:b.x, y:b.y, z:b.z }; this.klang.ton(1100,0.09,{ art:'square', vol:0.06, zu:0.3 }); this.klang.treffer(0.35); this.effekt.funken(q,['#fff3b0','#ffc53d','#ffffff'],22,{ v:5, hoch:4 }); this.effekt.blitz(q,'#ffd98a',4,0.18); this.effekt.welle({ x:b.x, y:(wen ? wen.y : b.y)+0.08, z:b.z },'#ffc53d',2);
      for(const o of this.players){ if(!o.alive || o.faellt || o.geist) continue; const dx = o.pos.x-b.x, dz = o.pos.z-b.z, d = hyp(dx,dz); if(o!==wen && (d>1.6 || Math.abs(o.y+0.6-b.y)>1.6)) continue; this._betaeube(o,b); }
    }
  }
  /** Kurz starr: keine Steuerung, Sterne um den Kopf. Danach einen Moment geschützt, damit mehrere Geister niemanden festhalten */
  _betaeube(o, b){
    if(o.starrFrei>0 || !this.stoss(o,b.dx*2.4,b.dz*2.4,0,STARR)) return; o.starr = STARR; o.starrFrei = STARR+2; o.von = b.p; o.vonT = 3; this.emotes?.bot(o,2,0.4); this.zahl({ x:o.pos.x, y:o.y+2.9, z:o.pos.z },'Betäubt','#ffd23f');
    if(b.p.m.human===0){ this.banner('Treffer!', o.m.name, 800); this.klang.gut(); } if(o.m.human!=null){ this.banner('Betäubt!', `von ${b.p.m.name}`, 900, '#ffd98a'); this.ruettel(0.5); }
  }
  /** Drei Sterne kreisen um den Kopf, solange jemand betäubt ist */
  _sterne(){
    for(const p of this.players){ const an = p.alive && p.starr>0; let m = p.sterne; if(!an){ if(m) m.visible = false; continue; }
      if(!m){ if(!this._sGeo){ const s = new THREE.Shape(); for(let i=0;i<10;i++){ const a = i/10*Math.PI*2+Math.PI/2, r = i%2 ? 0.09 : 0.21; s[i ? 'lineTo' : 'moveTo'](Math.cos(a)*r,Math.sin(a)*r); } this._sGeo = new THREE.ExtrudeGeometry(s,{ depth:0.05, bevelEnabled:true, bevelSize:0.025, bevelThickness:0.025, bevelSegments:2 }); this._sMat = new THREE.MeshStandardMaterial({ color:'#ffd23f', emissive:'#ffae00', emissiveIntensity:0.9, roughness:0.3 }); } m = p.sterne = new THREE.Group(); for(let i=0;i<3;i++) m.add(new THREE.Mesh(this._sGeo,this._sMat)); this.buehne.add(m); }
      m.visible = true; const k = Math.min(1,(STARR-p.starr)*8,p.starr*6); m.position.set(p.pos.x,p.y+2.35,p.pos.z); m.children.forEach((s,i)=>{ const a = this.t*5+i*Math.PI*2/3; s.position.set(Math.cos(a)*0.72,Math.sin(this.t*7+i*2)*0.07,Math.sin(a)*0.72); s.rotation.y = this.t*4+i; s.scale.setScalar(Math.max(0.01,k)); }); }
  }

  // ----- Darstellung der Figuren -----
  _figuren(dt){
    this._sterne();
    const t = this.t, L = THREE.MathUtils.lerp;
    for(const p of this.players){
      p.c.update(t, dt); const b = p.body; if(!p.alive && !p.geist){ b.position.y -= dt*2; continue; }
      b.rotation.y += winkel(p.face-b.rotation.y)*Math.min(1,dt*15);
      if(p.geist){ b.rotation.x = Math.min(0.45, hyp(p.vel.x,p.vel.z)*0.04); b.position.set(p.pos.x, p.y*Math.min(1,0.3+p.geist.t)+Math.sin(t*2.3+p.i)*0.15, p.pos.z); if(p.armT>0) this._pose(p); continue; }
      const v = hyp(p.vel.x,p.vel.z); if(this.phase!=='end' && !p.eigenePose) p.c.run?.(p.moving, klemm(v/2.6,0.7,3)); p.runAmt = L(p.runAmt||0, p.moving ? 1 : 0, Math.min(1,dt*12)); const alt = p.schritt||0; p.schritt = alt+Math.max(v, p.moving ? 3 : 0)*dt/SCHRITT*p.runAmt; this._pose(p);
      if(p.runAmt>0.5 && p.sicht!==false && Math.floor(alt*2)!==Math.floor(p.schritt*2)) this.effekt.staub({ x:p.pos.x-Math.sin(p.face)*0.3, y:p.y, z:p.pos.z-Math.cos(p.face)*0.3 }, this.I.staub || '#b9b4ff', 1, 0.8);
      // Strecken beim Springen, Stauchen beim Landen
      const zs = p.am ? 1 : 1+klemm(Math.abs(p.vy)*0.012,0,0.12); if(p.am && p.warLuft) p.stauch = 0.18; p.warLuft = !p.am; p.stauch = Math.max(0,(p.stauch||0)-dt); const st = zs-Math.sin(p.stauch/0.18*Math.PI)*0.16; const G = (p.gross||1)*(this.karte?.gross || 1), dk = p.duckV = L(p.duckV||0, p.duck||0, Math.min(1,dt*16)); b.scale.set(FIGUR/Math.sqrt(st)*G, FIGUR*st*(1-dk*0.42)*G, FIGUR/Math.sqrt(st)*G); if(this.karte?.kopf && p.J?.Head) p.J.Head.scale.setScalar(this.karte.kopf);
      const taumel = p.stun>0 ? Math.sin(t*34)*0.16 : 0; b.position.set(p.pos.x, p.y+Math.abs(Math.sin(p.schritt*Math.PI*2))*0.13*p.runAmt, p.pos.z); b.rotation.x = 0.13*p.runAmt+(p.armT>0 ? 0.22 : 0)+(p.stun>0 ? -0.25 : 0)+(p.faellt ? 0.5+(p.weg||0) : 0)+dk*0.25; b.rotation.z = taumel+Math.sin(p.schritt*Math.PI*2)*0.06*p.runAmt;
      const hB = p.h>-1e8 ? p.h : null; p.ring.visible = hB!=null && !p.faellt; if(hB!=null) p.ring.position.set(p.pos.x, hB+0.04, p.pos.z); p.ring.scale.setScalar(klemm(1.05-(p.y-(hB||0))*0.12,0.5,1.05));
      if(v>this.I.tempo*1.55 && p.sicht!==false && Math.random()<dt*30) this.effekt.hauch({ x:p.pos.x, y:p.y+0.7, z:p.pos.z }, p.m.color, 1, { gross:0.75, v:0.4, hoch:0.3, leben:0.35, a:0.45 });
      if(this._sk===p && p.am && !p.eigenePose){ b.position.y += Math.abs(Math.sin(t*6.5))*0.42; const J = p.J; if(J) for(const n of ['ArmL','ArmR']) if(J[n]) J[n].rotation.x = -2.75+Math.sin(t*13+(n==='ArmR' ? 1 : 0))*0.28; }
      this.figur?.(p, dt);
    }
  }
  _pose(p){
    let J = p.J; if(!J || !J.LegL || !J.LegL.parent){ J = p.J = {}; p.c.root.traverse(o=>{ if(/^(LegL|LegR|ArmL|ArmR|Spine|Head)$/.test(o.name) && !J[o.name]) J[o.name] = o; }); if(!J.LegL) return; }
    if(p.eigenePose){ p.eigenePose(J, p); return; } const L = THREE.MathUtils.lerp, a = p.runAmt||0, s = Math.sin((p.schritt||0)*Math.PI*2);
    if(a>0.01){ J.LegL.rotation.x = L(J.LegL.rotation.x,s,a); J.LegR.rotation.x = L(J.LegR.rotation.x,-s,a); if(J.ArmL) J.ArmL.rotation.x = L(J.ArmL.rotation.x,-s*0.9,a); if(J.ArmR) J.ArmR.rotation.x = L(J.ArmR.rotation.x,s*0.9,a); }
    if(!p.am && !p.geist && !p.faellt && p.stun<=0){ J.LegL.rotation.x = -0.7; J.LegR.rotation.x = 0.5; for(const n of ['ArmL','ArmR']) if(J[n]) J[n].rotation.x = -2.2; }
    let arm = null; if(p.armT>0) arm = -1.6; else if(p.faellt || p.stun>0.05) arm = -2.6+Math.sin(this.t*22)*0.4; if(arm!=null) for(const n of (p.armT>0 && p.armArt ? ['ArmR'] : ['ArmL','ArmR'])) if(J[n]) J[n].rotation.x = arm;
  }
  _beam(p){ this.effekt.blitz({ x:p.pos.x, y:p.y+1.2, z:p.pos.z }, p.m.color, 6, 0.5); this.effekt.hauch({ x:p.pos.x, y:p.y+0.2, z:p.pos.z }, p.m.color, 16, { v:0.5, hoch:9, gross:0.7, leben:0.7, add:1, a:0.8, hell:1.4, streu:0.6 }); this.effekt.welle({ x:p.pos.x, y:p.y, z:p.pos.z }, p.m.color, 1.8, 0.6); }
  _hudStep(){
    const H = this.hud; if(!H || !this._cam) return; const me = this._me(), hoch = innerHeight, breit = innerWidth;
    for(const p of this.players){ if((!p.alive && !p.geist) || this.podium){ p.tag.style.opacity = 0; continue; } const w = _w.set(p.body.position.x, p.body.position.y+(p.duckV>0.5 ? 1.9 : 2.7)*(p.gross||1), p.body.position.z), d = w.distanceTo(this._cam.position); w.project(this._cam);
      p.tag.style.transform = `translate(${((w.x+1)/2*breit).toFixed(1)}px,${((1-w.y)/2*hoch).toFixed(1)}px) translate(-50%,-100%) scale(${klemm(13/d,0.62,1).toFixed(2)})`; p.tag.style.opacity = w.z>1 || this._ego===p || (p.geist && p.m.human===0) || this.namenAus ? 0 : p.geist ? 0.6 : 1; }
    H.ziel.classList.toggle('hidden', !((me?.geist || this.I.fadenkreuz && me?.alive) && this._third() && this.phase==='play') || istTouch());
    if(this.phase==='play'){ const s = this.statusText(me), warn = Array.isArray(s) && s[1]; this.status((this.runden>1 && !warn ? `Runde ${this.runde}/${this.runden} · ` : '')+(this.karte && !warn ? this.karte.name+' · ' : '')+(Array.isArray(s) ? s[0] : s), !!warn); } else if(this.phase==='end') this.status(this.runde<this.runden ? `Runde ${this.runde} vorbei` : 'Spiel vorbei');
  }

  // ----- Kamera -----
  /** Kamera nicht unter die Bühne und nicht in die Zuschauer lassen */
  kameraGrenze(pos){ const y = Math.max(0.5, (hyp(pos.x,pos.z)-(this.R||12)-3.5)*1.15); if(pos.y<y) pos.y = y; }
  mitte(){ return { x:0, y:0, z:0, r:this.R||12 }; }
  _kamera(dt, cam){
    if(this.phase!=='intro' || this._zaehl<=3) this._flugK = Math.min(1,this._flugK+dt/(this.runde>1 ? 0.01 : 2.3)); const intro = 1-weich(this._flugK);
    if(!this.kamera?.(dt, cam)){
      const me = this._third() ? this._me() : null; this._ego = null;
      if(!me){
        // Zwei Menschen an einem Gerät oder nur Bots: gemeinsame Kamera, die alle Lebenden im Bild hält
        this._fov(cam,40); const l = this.players.filter(p=>p.alive && (p.m.human!=null || !this.players.some(o=>o.m.human!=null && o.alive))), q = this.mitte(); let x = q.x, z = q.z, r = q.r; if(l.length && this.I.engeKamera){ x = z = 0; l.forEach(p=>{ x += p.pos.x/l.length; z += p.pos.z/l.length; }); r = Math.max(7,...l.map(p=>hyp(p.pos.x-x,p.pos.z-z)+4)); }
        const d = (r+1.5)*Math.max(2.5,3.35/Math.min(1.6,cam.aspect)), P = this._cp || (this._cp = V(0,30,30)), k = 1-Math.exp(-dt*3); P.lerp(_p.set(x, q.y+d*0.8, z-d*0.62*(this.I.vorn ?? 1)), k); const Lk = this._cl || (this._cl = V()); Lk.lerp(_p.set(x,q.y,z), k); cam.position.copy(P); cam.lookAt(Lk);
      } else {
        this._schub = (this._schub||0)+(klemm((hyp(me.vel.x,me.vel.z)-this.I.tempo*1.25)*0.9,0,11)*(me.geist ? 0 : 1)-(this._schub||0))*(1-Math.exp(-dt*9)); this._fov(cam, this.I.sicht+(this._schnell||0)+this._schub); if(istTouch() && me.moving) this.camYaw += winkel(me.face-this.camYaw)*Math.min(1,dt*1.8);
        if(!this.I.freieMaus && !document.pointerLockElement && this.mouse.inside && !istTouch() && this.phase!=='intro'){ const e = Math.abs(this.mouse.x)-0.85; if(e>0) this.camYaw -= Math.sign(this.mouse.x)*Math.min(1,e/0.15)*2.4*dt; }
        const h = this._head || (this._head = V(me.pos.x,me.y+1.8,me.pos.z)), ky = 1-Math.exp(-dt*(me.am || me.geist ? 12 : 7)), k = 1-Math.exp(-dt*16); h.x += (me.pos.x-h.x)*k; h.z += (me.pos.z-h.z)*k; h.y += (Math.max(me.geist ? me.body.position.y+0.9 : me.y+1.8,this.I.tod+3)-h.y)*ky;
        const pos = this._tp || (this._tp = V()), look = this._tl || (this._tl = V()); this.zoom.update(dt); this.zoom.zeigen(me.alive || me.geist ? me.body : null); this._ego = this.zoom.ego ? me : null; if(this._ego && !me.moving) me.face = this.camYaw;
        // Wer fliegt oder rausfällt, dem schaut die Kamera vom letzten Platz aus hinterher, statt mit ihm über den Rand zu gehen
        if(!me.geist && (me.faellt || !me.alive || this.I.flugblick && !me.am && me.h<-1e8 && this.phase==='play') && this._fertigCam){ (this._haltP ||= V()).copy(pos); (this._haltL ||= V()); this._halt = 1; look.lerp(_p.set(me.body.position.x, Math.max(me.body.position.y+1, this.I.tod*0.6), me.body.position.z), 1-Math.exp(-dt*7)); cam.position.copy(pos); cam.lookAt(look); this._haltL.copy(look); }
        else { const K = { kopf:h, f:this._camFwd(), pitch:this.camPitch, seite:this.I.seite ?? 0.8, pos, look }; if(me.geist) geistKamera(this.zoom, K, q=>this.kameraGrenze(q, h, true)); else { hinterKopf(this.zoom, K); this.kameraGrenze(pos, h); } cam.position.copy(pos); if(this._halt>0){ this._halt = Math.max(0,this._halt-dt*2.6); const u = weich(this._halt); cam.position.lerp(this._haltP,u); look.lerp(this._haltL,u); } cam.lookAt(look); this._fertigCam = true; }
      }
    }
    // Vorspann: ruhiger Rundflug, dann Sturzflug hinter die eigene Figur
    if(intro>0.001 && this.runde===1){ const F = this.I.flug, q = this.mitte(), a = 0.6+this.t*0.16; _p.set(q.x+Math.cos(a)*F.r, q.y+F.h+Math.sin(this.t*0.3)*1.5, q.z+Math.sin(a)*F.r); const qa = cam.quaternion.clone(); cam.position.lerp(_p, intro); _d.set(q.x,q.y+(F.blick ?? 1),q.z); const o = this._o || (this._o = new THREE.Object3D()); o.position.copy(cam.position); const m = this._m4 || (this._m4 = new THREE.Matrix4()); m.lookAt(cam.position, _d, _w.set(0,1,0)); const qb = (this._qb ||= new THREE.Quaternion()).setFromRotationMatrix(m); cam.quaternion.copy(qa.slerp(qb, weich(intro*1.4))); }
    siegerKamera(this, cam, dt, this.phase==='end' && this.I.siegerkamera!==false && this.sieger?.length===1 && !this.sieger[0].faellt ? this.sieger[0] : null, { hoch:1.5*(this.karte?.gross || 1) });
    if(this.shake>0){ this.shake = Math.max(0,this.shake-dt*1.6); if(getFx().shake){ const s = this.shake*this.shake*0.5; cam.position.x += rnd(-.5,.5)*s; cam.position.y += rnd(-.5,.5)*s; cam.position.z += rnd(-.5,.5)*s; } }
  }
  _fov(cam, f){ if(cam.aspect<1) f += 12; if(Math.abs(cam.fov-f)>0.01){ cam.fov += (f-cam.fov)*0.2; if(Math.abs(cam.fov-f)<0.2) cam.fov = f; cam.updateProjectionMatrix(); } }

  // ----- Ergebnis -----
  ranking(){ if(!this.gewertet) this._werten(); return this._stand().map((p,i)=>({ id:p.m.id, name:p.m.name, color:p.m.color, skin:p.m.skin, place:i+1, punkte:p.punkte })); }
  _ergebnis(){
    this._result = true; const r = this.ranking(); this.onFinish?.(r); clearTimeout(this._bannerT); this.hud?.root.classList.add('podium'); if(this.nx) this.nx.style.display = 'none'; this.zoom.zeigen(null); this.geistBar?.weg(); this.players.forEach(p=>{ if(p.geist) p.c.hide(); }); try{ if(document.pointerLockElement) document.exitPointerLock(); }catch(e){}
    const aw = pickAwards(this.auszeichnungen(), this.players.map(p=>{ const s = { ...p.stats }; for(const k in s) s[k] = Math.round(s[k]*10)/10; return { id:p.m.id, name:p.m.name, color:p.m.color, ...s }; })).slice(0,4);
    this.podium = showPodium({ scene:this.scene, camera:this._cam, title:this.I.name, ranking:r, awards:aw, center:V(0,7.5,0), exit:this.onExit ? 'Zurück' : '', again:this.onAgain ? 'Nochmal' : '' });
    this.podium.done.then(c=>{ this.podium = null; if(c==='again') this.onAgain?.(); else this.onExit?.(); });
  }
}
/** Bot-Hilfe: von 17 Richtungen die mit der besten Note. note(x,z,i) bekommt die Richtung (0,0 = stehen) */
export function besteRichtung(note){ let b = -Infinity, x = 0, z = 0; for(let i=-1;i<16;i++){ const a = i/16*TAU, dx = i<0 ? 0 : Math.cos(a), dz = i<0 ? 0 : Math.sin(a), s = note(dx,dz,i); if(s>b){ b = s; x = dx; z = dz; } } return { x, z, note:b }; }

// ---------- Feste Hindernisse: runde Podeste { x,z,r,h } und gerade Kisten { x,z,w,d,h } ----------
/** Höhe des Bodens über einer Liste von Klötzen (nur was höchstens 0,55 über den Füßen liegt, zählt als Boden) */
export function klotzBoden(liste, x, z, y=99, grund=0){ let h = grund; for(const k of liste){ if(k.h<=h || k.h>y+0.55) continue; if(k.r ? (x-k.x)*(x-k.x)+(z-k.z)*(z-k.z)<=k.r*k.r : Math.abs(x-k.x)<=k.w/2 && Math.abs(z-k.z)<=k.d/2) h = k.h; } return h; }
/** Figur seitlich aus Klötzen schieben */
export function klotzWand(p, liste, rad=0.42){
  for(const k of liste){ if(k.h<=p.y+0.5) continue; const dx = p.pos.x-k.x, dz = p.pos.z-k.z;
    if(k.r){ const d = hyp(dx,dz), m = k.r+rad; if(d<m){ const l = d>1e-4 ? 1/d : 0; p.pos.x = k.x+dx*l*m; p.pos.z = k.z+dz*l*m; const v = (p.vel.x*dx+p.vel.z*dz)*l; if(v<0){ p.vel.x -= dx*l*v; p.vel.z -= dz*l*v; } } }
    else { const ox = k.w/2+rad-Math.abs(dx), oz = k.d/2+rad-Math.abs(dz); if(ox>0 && oz>0){ if(ox<oz){ p.pos.x += (dx<0 ? -1 : 1)*ox; if(p.vel.x*dx<0) p.vel.x = 0; } else { p.pos.z += (dz<0 ? -1 : 1)*oz; if(p.vel.z*dz<0) p.vel.z = 0; } } } }
}
/** Runde Grenze */
export function rundGrenze(p, R){ const d = hyp(p.pos.x,p.pos.z); if(d>R){ const x = p.pos.x/d, z = p.pos.z/d; p.pos.x = x*R; p.pos.z = z*R; const v = p.vel.x*x+p.vel.z*z; if(v>0){ p.vel.x -= x*v; p.vel.z -= z*v; } } }
