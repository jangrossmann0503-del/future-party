// Minispiel „Nah dran“ (alle gegen alle, 2–8 Spieler, Jans Idee vom 25.12.2026): Ein Gegenstand, riesig vergrößert. Die Kamera zoomt langsam heraus.
// Wer ihn zuerst erkennt, bekommt am meisten Punkte. Ein Tipp pro Bild, falsch heißt null Punkte. Die Gegenstände stehen in lupe.js.
import * as THREE from 'three';
import { klemm, weich, istTouch } from './basis.js';
import { Schiene } from './schiene.js';
import { mische } from './netz.js';
import { V, rnd, TAU, himmel, neonstadt, verkehr, scheinwerfer, licht, neon, stoff, klotz, teil, fuege, mat4, leinwand, schild, plattformRund, bodenkarte, SCHRIFT } from './kulisse.js';
import { LUPE, lupeBau } from './lupe.js';

export const INFO = {
  id:'nah', name:'Nah dran', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Labor der Riesenlupe', akzent:'#5ff0d0', musik:'nah', runden:1,
  regeln:'Erkenne den stark vergrößerten Gegenstand, während die Kamera langsam herauszoomt. Je früher, desto mehr Punkte.',
  springen:false, geist:null, stupsen:false, freieMaus:true, ausscheiden:false, finale:false, zaehlt:true, tod:-1e9, keinFall:true, nachlauf:2.2, scharf:true, flug:{ r:21, h:9, blick:3 },
  hilfe:'Antwort anklicken · oder Zahl 1 bis 6 · oder A/D und Leertaste', eigeneTasten:[['Maus','Antwort anklicken'],['1 – 6','Antwort direkt'],['A / D','Antwort wechseln'],['Leertaste','Einloggen']],
  anleitung:[ { title:'Genau hinschauen', text:'Du siehst einen Gegenstand aus nächster Nähe. Die Kamera fährt langsam weg.' }, { title:'Früh tippen', text:'Am Anfang gibt es 5 Punkte, dann werden es immer weniger.' }, { title:'Nur ein Versuch', text:'Eingeloggt ist eingeloggt. Falsch bringt nichts. Die höchste Summe gewinnt.' } ],
  css:`.mg.bs.nah .mg-stick{display:none} .mg.bs .nd{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);display:grid;gap:8px;width:min(1120px,calc(100vw - 32px))} .mg.bs .nd-p{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;padding:0 4px;font:800 15px Rubik,sans-serif;text-shadow:0 1px 6px rgba(0,8,24,.9),0 0 2px rgba(0,8,24,.9)} .mg.bs .nd-p em{font-style:normal;font:900 20px Unbounded,Rubik,sans-serif;color:#fff}
  .mg.bs .nd-z{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;height:6px} .mg.bs .nd-z i{border-radius:3px;background:rgba(6,18,36,.62);overflow:hidden} .mg.bs .nd-z i::before{content:"";display:block;height:100%;background:var(--a);transform-origin:left;transform:scaleX(var(--f,0))}
  .mg.bs .nd-k{display:grid;grid-template-columns:repeat(6,1fr);border-radius:18px;overflow:hidden;background:rgba(7,17,34,.78);backdrop-filter:blur(16px) saturate(1.3);box-shadow:0 14px 40px rgba(0,6,20,.5),inset 0 0 0 1px rgba(255,255,255,.14)}
  .mg.bs .nd-k button{pointer-events:auto;position:relative;display:grid;align-content:center;justify-items:center;gap:7px;min-height:84px;padding:10px 6px;border:0;border-left:1px solid rgba(255,255,255,.1);background:transparent;color:#fff;font:700 clamp(14px,1.35vw,18px)/1.15 Rubik,sans-serif;text-align:center;overflow-wrap:anywhere;cursor:pointer;transition:background .15s,opacity .2s} .mg.bs .nd-k button:first-child{border-left:0}
  .mg.bs .nd-k button b{font:800 12px Rubik,sans-serif;min-width:24px;height:22px;border-radius:7px;display:grid;place-items:center;background:rgba(255,255,255,.12);color:#bfe9e2} .mg.bs .nd-k button::after{content:"";position:absolute;left:0;right:0;bottom:0;height:4px;background:var(--a);transform:scaleX(0);transition:transform .16s} .mg.bs .nd-k button.m0{background:rgba(95,240,208,.16)} .mg.bs .nd-k button.m0::after{transform:none} .mg.bs .nd-k button.m1{box-shadow:inset 0 0 0 3px #ffd23f}
  .mg.bs .nd-k button.fix{background:var(--a);color:#04231d} .mg.bs .nd-k button.fix b{background:rgba(4,35,29,.2);color:#04231d} .mg.bs .nd-k.zu button:not(.fix){opacity:.42} .mg.bs .nd-k button.ja{opacity:1!important;background:#35d07a;color:#03240f} .mg.bs .nd-k button.nein{background:#e8465c;color:#fff} .mg.bs .nd-k button.ja b,.mg.bs .nd-k button.nein b{background:rgba(0,0,0,.18);color:inherit}
  .mg.bs.nah .mg-banner{top:26%} @media(max-width:760px){.mg.bs .nd{bottom:10px;width:calc(100vw - 16px)} .mg.bs .nd-k{grid-template-columns:repeat(3,1fr)} .mg.bs .nd-k button{min-height:56px;padding:7px 5px;gap:4px;font-size:14px} .mg.bs .nd-k button:nth-child(4){border-left:0} .mg.bs .nd-k button:nth-child(n+4){border-top:1px solid rgba(255,255,255,.1)}}`,
};
const BILDER = 8, KURZ = 4, ZEIT = 16, NAH = 0.15, WEIT = 4.6, FOV = 30, HOCH = 3.3;

export class CloseUp extends Schiene {
  constructor(o){ super(o, INFO); this.R = 13; this.z = null; this.lager = new Map(); this._welt(); this._waehle(); }
  mitte(){ return { x:0, y:2.5, z:0, r:11 }; }
  /** Acht Gegenstände auslosen und schon jetzt bauen, damit im Spiel nichts nachgeladen wird */
  _waehle(){ this.wahl = mische(LUPE.map((_,i)=>i)).slice(0,BILDER); for(const i of this.wahl) this._ding(i); }
  _ding(i){ let g = this.lager.get(i); if(!g){ g = lupeBau(i); g.position.y = HOCH; g.visible = false; this.lager.set(i,g); this.buehne.add(g); } return g; }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#0f4a5a', 0.0024);
    this.himmel = himmel({ oben:'#04122e', mitte:'#0f4a6a', glut:'#5ff0d0', unten:'#0a2440', glutH:7, sterne:1, wolken:'#3fc0d8', nordlicht:'#5ff0d0', sonne:{ d:[0.5,0.42,-0.8], r:0.09, farbe:'#eafff8', farbe2:'#8fe0ff', mond:true } }); s.add(this.himmel);
    this.L = licht(s, { oben:'#eafcff', unten:'#3a6a9a', hemi:1.7, sonne:'#fff8ea', stark:2.4, bereich:14, von:[-6,18,15], gegen1:'#5ff0d0', gegen2:'#a58aff' });
    w.add(this.stadt = neonstadt({ farben:['#5ff0d0','#5fa8ff','#ffd23f'], haus:['#082a40','#101f4a'], dunst:'#124a62' }), this.autos = verkehr({ farben:['#b8fff0','#ffe0a0','#ffffff'] }), this.kegel = scheinwerfer([[4.1,'#5ff0d0'],[4.9,'#a58aff'],[5.6,'#5fa8ff']]));
    this.platt = plattformRund(13, { karte:bodenkarte({ grund:'#1c5a78', grund2:'#123a5a', akzent:'#5ff0d0', linie:'rgba(140,255,230,.28)' }), licht:'#5ff0d0', licht2:'#a58aff', rand:'#1f4a78', glut:0.2 }); w.add(this.platt);
    const T = [], L = [], Z = (o,u,h,q=40)=>new THREE.CylinderGeometry(o,u,h,q), R = (r,d,b=80)=>new THREE.TorusGeometry(r,d,10,b);
    T.push(teil(Z(1.7,2.1,0.5,60),'#eafcff',mat4(0,0.25,0)), teil(Z(1.25,1.5,0.4,60),'#2f7f9a',mat4(0,0.68,0))); L.push(teil(R(1.72,0.06).rotateX(Math.PI/2),'#5ff0d0',mat4(0,0.5,0),2), teil(R(1.05,0.05).rotateX(Math.PI/2),'#ffffff',mat4(0,0.9,0),1.6));
    // Riesenlupe hinter dem Gegenstand
    T.push(teil(R(3.5,0.32,100),'#eafcff',mat4(0,HOCH+0.35,-2.2)), teil(R(3.82,0.14,100),'#ffc93a',mat4(0,HOCH+0.35,-2.2)), teil(Z(0.34,0.44,3.4),'#ffc93a',mat4(3.75,-0.15+0.3,-2.2,0,0,0.85))); for(let i=0;i<48;i++){ const a = i/48*TAU, l = i%4 ? 0.12 : 0.26; L.push(teil(new THREE.BoxGeometry(0.05,l,0.05),i%4 ? '#9ff8e8' : '#ffd23f',mat4(Math.cos(a)*(3.05-l/2),HOCH+0.35+Math.sin(a)*(3.05-l/2),-2.0,0,0,a+Math.PI/2),1.5)); }
    // Laborröhren und Regale im Halbkreis
    for(let i=0;i<9;i++){ const a = Math.PI*(1.1+i*0.1), x = Math.cos(a)*11.6, z = Math.sin(a)*11.6; T.push(teil(Z(0.95,1.1,0.6),'#eafcff',mat4(x,0.3,z)), teil(Z(1.0,0.9,0.5),'#eafcff',mat4(x,5.4,z))); L.push(teil(Z(0.72,0.72,4.6),['#1f8f9a','#5a4ac0','#2a6ac8'][i%3],mat4(x,2.9,z),0.9)); for(let k=0;k<6;k++) L.push(teil(new THREE.SphereGeometry(0.1+(k%3)*0.05,10,8),'#d8fff6',mat4(x+Math.sin(k*2.3+i)*0.4,1+k*0.72,z+0.62),1.4)); }
    const lm = this.lm = stoff('#ffffff',{ vertexColors:true, side:THREE.DoubleSide }), b = new THREE.Mesh(fuege(T.map(t=>t.index ? t.toNonIndexed() : t)),lm); b.castShadow = b.receiveShadow = true; w.add(b,new THREE.Mesh(fuege(L.map(t=>t.index ? t.toNonIndexed() : t)),new THREE.MeshBasicMaterial({ vertexColors:true })));
    this.glas = new THREE.Mesh(new THREE.CircleGeometry(3.4,64), new THREE.MeshStandardMaterial({ color:'#7fe8ff', transparent:true, opacity:0.14, roughness:0.05, metalness:0.2, depthWrite:false })); this.glas.position.set(0,HOCH+0.35,-2.25); w.add(this.glas);
    this.tafel_ = schild(8,1.7,'NAH DRAN','#5ff0d0'); this.tafel_.position.set(0,8.9,-5); w.add(this.tafel_);
    this.pult = Array.from({ length:8 },()=>{ const g = new THREE.Group(), a = new THREE.Mesh(klotz(1.5,1.0,0.5,0.14),stoff('#eafcff')), f = new THREE.Mesh(new THREE.PlaneGeometry(1.24,0.72),new THREE.MeshBasicMaterial({ map:leinwand(192,112,()=>{}) })); a.castShadow = true; a.position.z = 0.95; f.position.set(0,0.52,1.21); g.add(a,f); g.userData = { f, t:'' }; this.buehne.add(g); return g; });
  }
  hudBau(H){ const d = document.createElement('div'); d.className = 'nd hidden'; d.innerHTML = '<div class="nd-p"><span>Was ist das?</span><em></em></div><div class="nd-z"></div><div class="nd-k"></div>'; H.extra.append(d); const sp = d.querySelector('.nd-z'); for(let i=0;i<5;i++) sp.append(document.createElement('i')); this.nd = { d, k:d.querySelector('.nd-k'), b:[...sp.children], t:d.querySelector('em'), alt:null }; }

  // ----- Ablauf -----
  statistik(){ return { richtig:0, blitz:0, falsch:0 }; }
  auszeichnungen(){ return [ { title:'Adlerauge', stat:'blitz', min:1, text:v=>`${v}× für volle 5 Punkte erkannt` }, { title:'Sicherer Tipp', stat:'richtig', min:4, text:v=>`${v} richtig erkannt` }, { title:'Zu schnell geschossen', stat:'falsch', min:3, text:v=>`${v}× danebengetippt` } ]; }
  aufbau(n){ if(this._gespielt) this._waehle(); this._gespielt = true; this.z = null; this.nr = 0; this.bilder = this.runden>1 ? KURZ : BILDER; this.pause = 0.5; for(const g of this.lager.values()) g.visible = false; this.pult.forEach((g,i)=>g.visible = i<n); }
  platz(i, n){ const q = i%2 ? 1 : -1, k = (i>>1), z = 0.6+k*1.15; return { x:q*(4.3+k*1.45), z, y:0, face:-q*0.22 }; }
  bereitgestellt(){ this.players.forEach((p,i)=>{ Object.assign(p,{ n:0, wahl:null, wahlT:0, mark:0, plusN:0, urteil:null, serie:0 }); const g = this.pult[i]; g.position.set(p.pos.x,0,p.pos.z); g.rotation.y = p.face; this._pult(p,'?','#5ff0d0'); }); }
  _pult(p, text, farbe){ const u = this.pult[p.i].userData, k = text+farbe; if(u.t===k) return; u.t = k; const t = u.f.material.map, g = t.userData.g; g.fillStyle = '#0c2238'; g.fillRect(0,0,192,112); g.strokeStyle = farbe; g.lineWidth = 8; g.strokeRect(4,4,184,104); g.fillStyle = farbe; g.font = `900 64px ${SCHRIFT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text,96,60); t.needsUpdate = true; }
  rundenPunkte(p){ return p.n; }
  rundeText(w){ const m = Math.max(...this.players.map(p=>p.n)); return [w.length===1 ? w[0].m.name : 'Gleichstand', w.length===1 ? `gewinnt mit ${m} Punkten` : `${m} Punkte`]; }
  statusText(){ return `Bild ${Math.max(1,this.nr)} von ${this.bilder}${this.z?.st==='zoom' ? ` · ${this.players.filter(p=>p.wahl!=null).length} von ${this.players.length} haben getippt` : ''}`; }
  spannung(){ return this.z?.st==='zoom' ? 0.3+0.6*this.z.t/ZEIT : 0.1; }
  wert(z){ return 5-Math.min(4,Math.floor(z.t/ZEIT*5)); }
  _bild(){
    const d = this.wahl[this.nr++], k = LUPE[d].k, andere = mische(LUPE.map((_,i)=>i).filter(i=>i!==d)), gleich = andere.filter(i=>LUPE[i].k===k).slice(0,3), rest = andere.filter(i=>!gleich.includes(i)).slice(0,5-gleich.length);
    this.z = { st:'zoom', t:0, d, karten:mische([d,...gleich,...rest]), a:rnd(-0.5,0.5), rolle:rnd(-0.7,0.7) }; for(const g of this.lager.values()) g.visible = false; this._ding(d).visible = true;
    for(const p of this.players){ p.wahl = null; p.urteil = null; p.mark = 0; const L = this.level; p.tippT = p.bot ? ZEIT*klemm(rnd(0.12,0.62)+L.denk*rnd(0.2,1.2),0.1,0.93) : 0; p.weiss = Math.random()<klemm(0.28+L.reflex*0.4+p.tippT/ZEIT*0.5,0,0.97); this._pult(p,'?','#5ff0d0'); } this.klang.item();
  }
  regie(dt){
    const z = this.z; if(!z){ this.pause -= dt; if(this.pause<=0){ if(this.nr>=this.bilder){ const m = Math.max(...this.players.map(p=>p.n)); this.rundeVorbei(this.players.filter(p=>p.n===m)); } else this._bild(); } return; }
    z.t += dt;
    if(z.st==='zoom'){ for(const p of this.players) if(p.bot && p.wahl==null && z.t>=p.tippT) this._tippe(p,p.weiss ? z.karten.indexOf(z.d) : (Math.random()*6)|0); if(this.players.every(p=>p.wahl!=null)) z.alle = (z.alle||0)+dt; if(z.t>=ZEIT || z.alle>0.5) this._loese(z); }
    else if(z.t>=4.3){ this.z = null; this.pause = 0.05; }
  }
  tat(p, w){ this._tippe(p,parseInt(w,10)); }
  _tippe(p, i){ const z = this.z; if(!z || z.st!=='zoom' || p.wahl!=null || !(i>=0 && i<6)) return; p.wahl = i; p.wahlT = z.t; p.plusN = i===z.karten.indexOf(z.d) ? this.wert(z) : 0; this._pult(p,'✓','#ffd23f'); this.klang.tick(1.4); }
  _loese(z){
    z.st = 'los'; z.t0 = z.t; z.t = 0; const r = z.karten.indexOf(z.d); let gut = 0;
    for(const p of this.players){ p.urteil = p.wahl===r; if(p.urteil){ gut++; p.n += p.plusN; p.stats.richtig++; if(p.plusN===5) p.stats.blitz++; p.c.cheer(); } else { p.plusN = 0; if(p.wahl!=null) p.stats.falsch++; } this._pult(p,p.urteil ? '+'+p.plusN : '✗',p.urteil ? '#6dff8a' : '#ff5a6a'); this.stand(p,p.n); }
    const me = this._me(); this.banner(LUPE[z.d].n,me ? (me.urteil ? `Richtig! +${me.plusN}` : me.wahl==null ? 'Zu langsam' : 'Leider falsch') : `${gut} von ${this.players.length} richtig`,2400,!me || me.urteil ? '#8dffd8' : '#ff9aa8'); if(me && !me.urteil) this.klang.schlecht(); else this.klang.gut(); this.effekt.ausbruch({ x:0, y:HOCH-0.6, z:0.6 },'#5ff0d0',1.2);
  }
  zug(p){ p.vel.set(0,0,0); p.moving = false; }

  // ----- Eingaben -----
  druck(p, a){ if(this.z?.st!=='zoom' || p.wahl!=null) return; if(a===0) this.will(p,p.mark); else { const s = a===-1 ? -1 : a===1 ? 1 : a===2 ? -3 : 3; p.mark = (p.mark+s+6)%6; this.klang.tick(0.9); } }
  taste(e){ const n = /^(?:Digit|Numpad)([1-6])$/.exec(e.code), me = this._me(); if(n && me && this.phase==='play'){ if(this.z?.st==='zoom' && me.wahl==null){ me.mark = +n[1]-1; this.will(me,me.mark); } return; } super.taste(e); }

  // ----- Anzeige -----
  _karten(){
    const w = this.nd, z = this.z, an = !!z && this.phase==='play'; if(!w) return; w.d.classList.toggle('hidden',!an || z.st==='los' && z.t>1.3); if(!an){ w.alt = null; return; } const me = this._me();
    if(w.alt!==z){ w.alt = z; w.k.replaceChildren(...z.karten.map((d,i)=>{ const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; const k = document.createElement('b'); k.textContent = i+1; b.append(k,document.createTextNode(LUPE[d].n)); b.addEventListener('pointerdown',e=>{ e.preventDefault(); e.stopPropagation(); const p = this._me(); if(p && p.wahl==null && this.z?.st==='zoom'){ p.mark = i; this.will(p,i); } }); return b; })); }
    const zw = this.players.find(p=>p.m.human===1), r = z.karten.indexOf(z.d), los = z.st==='los'; [...w.k.children].forEach((b,i)=>{ const L = b.classList; L.toggle('m0',!!me && !los && me.wahl==null && me.mark===i && !istTouch()); L.toggle('m1',!!zw && !los && zw.wahl==null && zw.mark===i); L.toggle('fix',!!me && me.wahl===i); L.toggle('ja',los && i===r); L.toggle('nein',los && !!me && me.wahl===i && i!==r); }); w.k.classList.toggle('zu',los || !!me && me.wahl!=null);
    const x = klemm((los ? z.t0 : z.t)/ZEIT,0,1)*5; w.b.forEach((b,i)=>b.style.setProperty('--f',klemm(5-x-i,0,1).toFixed(3))); const n = this.wert({ t:los ? z.t0 : z.t }), s = los ? LUPE[z.d].n : me?.wahl!=null ? 'Eingeloggt!' : `noch ${n} ${n===1 ? 'Punkt' : 'Punkte'}`; if(w.t.textContent!==s) w.t.textContent = s;
  }
  optik(dt){
    const t = this.t, z = this.z; this._karten(); if(z){ const g = this._ding(z.d), a = z.st==='los' ? weich(z.t/0.9) : 0; g.rotation.y = a*(z.st==='los' ? (z.t-0.2)*1.3 : 0); g.position.y = HOCH+a*(0.15+Math.sin(z.t*3)*0.12); const an = z.st==='los' && z.t>0.5; this.glas.visible = true; if(an && z.konf!==1){ z.konf = 1; for(const p of this.players) if(p.urteil) this.effekt.konfetti({ x:p.pos.x, y:2.6, z:p.pos.z },20,{ v:3, hoch:6 }); } }
    this.platt.userData.unten.rotation.z = t*0.1; this.himmel.material.uniforms.uT.value = this.stadt.material.uniforms.uT.value = this.autos.material.uniforms.uT.value = t; this.kegel.userData.tick(t); this.tafel_.userData.set(z?.st==='los' ? LUPE[z.d].n.toUpperCase() : 'WAS IST DAS?','#5ff0d0');
    this.uhr(this.phase==='play' && z?.st==='zoom' ? ZEIT-z.t : null,ZEIT); this.namenAus = z?.st==='zoom' && z.t<ZEIT*0.75;
  }
  figur(p){ const z = this.z; if(z?.st==='los' && p.urteil) p.body.position.y += Math.abs(Math.sin(this.t*8+p.i))*0.5; }
  kamera(dt, cam){
    const z = this.z, hk = cam.aspect<1.4 ? 1.4/cam.aspect : 1, tief = 2*Math.tan(FOV*Math.PI/360), ganz = V(Math.sin(this.t*0.3)*0.7,4.6,19.5*hk), blick = V(0,2.9,0); this._fov(cam,FOV);
    if(this.phase==='intro' || !z){ this._kp = (this._kp||ganz.clone()).lerp(ganz,1-Math.exp(-dt*3)); this._kl = (this._kl||blick.clone()).lerp(blick,1-Math.exp(-dt*3)); cam.up.set(0,1,0); cam.position.copy(this._kp); cam.lookAt(this._kl); return true; }
    if(Math.abs(cam.fov-FOV)>0.01){ cam.fov = FOV; cam.updateProjectionMatrix(); }
    if(cam.near>0.03){ this._near = [cam,cam.near]; cam.near = 0.03; cam.updateProjectionMatrix(); }
    // Sichtbare Größe wächst gleichmäßig in Prozent, dadurch fühlt sich der Zoom immer gleich schnell an
    const u = klemm((z.st==='los' ? z.t0 : z.t)/ZEIT,0,1), g = this._ding(z.d), S = g.userData, gr = NAH*Math.pow(WEIT/NAH,u), n = V(0,0,1), weg = weich((u-0.35)/0.65), m = V().copy(S.start).multiplyScalar(1-weich((gr-0.8)/2.6)); m.y += HOCH;
    const d = V().copy(S.d).lerp(n,weg).normalize(), quer = z.a*(1-weg)*0.5; d.applyAxisAngle(V(0,1,0),quer); const P = V().copy(m).addScaledVector(d,gr/tief*Math.max(1,hk*0.8)); const versatz = gr*0.1*(1-0); m.y -= versatz; P.y -= versatz; const roll = z.rolle*(1-weich(u/0.8));
    if(z.st==='los'){ const k = weich(z.t/1.1); P.lerp(ganz,k); m.lerp(blick,k); } this._kp = P.clone(); this._kl = m.clone(); const r = z.st==='los' ? roll*(1-weich(z.t/0.8)) : roll; cam.up.set(Math.sin(r),Math.cos(r),0); cam.position.copy(P); cam.lookAt(m); cam.up.set(0,1,0); return true;
  }
  stop(){ if(this._near){ const [c,n] = this._near; c.near = n; c.updateProjectionMatrix(); this._near = null; } super.stop(); }
}
