// Minispiel „Blindlauf“ (alle gegen alle, 2–8 Spieler, Jans Idee vom 25.12.2026): Lauf genau so weit wie angesagt, zum Beispiel 50 Meter.
// Markierungen gibt es nur bei 5, 10 und 15 Metern, danach muss man schätzen. Ab dort sieht man auch die anderen nicht mehr.
// Wer stehen bleibt, ist nach einem Moment festgelegt. Zum Schluss wird nachgemessen: Wer am nächsten dran ist, gewinnt die Runde.
import * as THREE from 'three';
import { klemm, weich, zeitlupe, istTouch } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { V, rnd, TAU, himmel, neonstadt, verkehr, scheinwerfer, licht, neon, stoff, klotz, teil, fuege, mat4, leinwand, schild, rr, SCHRIFT } from './kulisse.js';

export const INFO = {
  id:'strecke', name:'Blindlauf', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Skyway über dem Meer', akzent:'#ff9a5a', musik:'strecke', runden:3,
  regeln:'Lauf die angesagte Strecke und bleib nach Gefühl stehen. Markierungen gibt es nur bei 5, 10 und 15 Metern.',
  springen:false, geist:null, stupsen:false, freieMaus:true, ausscheiden:false, finale:false, tod:-1e9, keinFall:true, nachlauf:2.0, tafel:'Blindlauf-Wertung', flug:{ r:20, h:11, blick:1 }, staub:'#ffd9b8',
  hilfe:'W halten: Laufen · loslassen: Stehen bleiben · Leertaste im Stehen: Festlegen', rundenText:'Jede Runde eine andere Strecke. Je näher du dran bist als die anderen, desto mehr Punkte.',
  eigeneTasten:[['W halten','Laufen'],['Loslassen','Stehen bleiben'],['Leertaste','Festlegen']], tasten:{ d:'Laufen', D:'LAUFEN' },
  anleitung:[ { title:'Strecke merken', text:'Oben steht, wie weit du laufen sollst. Halte W, um zu laufen.' }, { title:'Gefühl zählt', text:'Bei 5, 10 und 15 Metern sind Markierungen, danach kommt nichts mehr.' }, { title:'Stehen bleiben', text:'Lass W los. Stehst du kurz still, bist du festgelegt. Zurück geht es nicht.' } ],
  css:`.mg.bs.strecke .mg-stick{display:none} .mg.bs .bl{position:absolute;left:50%;top:92px;transform:translateX(-50%);text-align:center;padding:10px 30px 12px;border-radius:22px;background:rgba(26,12,40,.82);border:3px solid var(--a);box-shadow:0 0 30px color-mix(in srgb,var(--a) 45%,transparent)} .mg.bs .bl span{display:block;font-weight:700;font-size:14px;color:#ffd9b8} .mg.bs .bl b{font:900 clamp(30px,5vw,58px)/1 Unbounded,Rubik,sans-serif;font-variant-numeric:tabular-nums}
  .mg.bs .bl-l{position:absolute;right:82px;top:54%;transform:translateY(-50%);display:grid;gap:6px;min-width:250px} .mg.bs .bl-l div{display:grid;grid-template-columns:26px 1fr auto auto;gap:10px;align-items:center;padding:8px 14px;border-radius:13px;background:rgba(20,12,40,.86);border-left:5px solid var(--c);font-weight:700;font-size:16px;animation:bsFeed2 .35s both} @keyframes bsFeed2{from{opacity:0;transform:translateX(30px)}} .mg.bs .bl-l div.ich{outline:2px solid #fff} .mg.bs .bl-l i{font-style:normal;color:#ffd23f;font-weight:800} .mg.bs .bl-l em{font-style:normal;font-variant-numeric:tabular-nums} .mg.bs .bl-l u{text-decoration:none;font-variant-numeric:tabular-nums;color:#ffb98a;min-width:56px;text-align:right}
  .mg.bs.strecke .mg-banner{top:46%} body.nx-klein .mg.bs.strecke .mg-banner{top:58%} .mg.bs.strecke .mg-status{display:none} .mg.bs.strecke:not(.los) .bl{top:136px} @media(max-width:700px){.mg.bs .bl{top:170px} .mg.bs .bl-l{right:6px;min-width:190px;transform:translateY(-40%)} .mg.bs .bl-l div{font-size:13px;padding:5px 9px}}`,
};
// p.d, p.v und this.ziel sind angezeigte Meter, METER macht daraus Wege in der Welt: Die Marken liegen dadurch weiter auseinander und man läuft länger.
const METER = 1.7, BREIT = 3, LANG = 290, BLIND = 16.5, ANTRITT = 13, BREMSE = 17, RUHE = 1.5, MESS = 4.6;
const komma = (x,n=1)=>x.toFixed(n).replace('.',',');

export class BlindRun extends Schiene {
  constructor(o){ super(o, INFO); this.R = 16; this._welt(); }
  mitte(){ return { x:0, y:1, z:-6, r:11 }; }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#a84a7a', 0.0034);
    this.himmel = himmel({ oben:'#1c1258', mitte:'#8a3a9a', glut:'#ffb060', unten:'#ff7a6a', glutH:5, sterne:0.7, wolken:'#ff8ac0', sonne:{ d:[0,0.13,-1], r:0.2, farbe:'#fff0a0', farbe2:'#ff4f8a', streifen:true } }); s.add(this.himmel);
    this.L = licht(s, { oben:'#ffe6f0', unten:'#8a4aa0', hemi:1.55, sonne:'#ffe0b8', stark:2.5, bereich:16, von:[-9,20,10], gegen1:'#ff8a5a', gegen2:'#8a7aff' }); this.ferne = new THREE.Group(); w.add(this.ferne);
    this.stadt = neonstadt({ n:190, innen:120, aussen:330, farben:['#ffb060','#ff5fb0','#7ad8ff'], haus:['#2a1450','#3a1650'], dunst:'#9a4a8a', dichte:0.0028, frei:(x,z)=>Math.abs(x)<62 && z<0 }); this.ferne.add(this.stadt, this.autos = verkehr({ r:[70,140], y:[-10,30] }), this.kegel = scheinwerfer([[3.7,'#ff9a5a'],[5.7,'#ff5fb0']],{ r:110 }));
    // Meer mit Glitzerstraße zur Sonne
    this.meer = new THREE.Mesh(new THREE.PlaneGeometry(1600,1600), new THREE.ShaderMaterial({ uniforms:{ uT:{ value:0 } }, vertexShader:'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader:`varying vec3 vW; uniform float uT; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 v=normalize(vW-cameraPosition); float d=length(vW-cameraPosition), a=n(vW.xz*.11+vec2(uT*.35,uT*.2))+n(vW.xz*.27-vec2(uT*.3,uT*.5))*.6; vec3 c=mix(vec3(.10,.04,.22),vec3(.42,.12,.34),a*.55); float k=exp(-abs(v.x/max(.05,abs(v.z)))*6.)*step(v.z,0.); c+=vec3(1.5,.62,.32)*k*smoothstep(.85,1.25,a+.25*k)*1.1; c+=vec3(.5,.2,.35)*smoothstep(1.2,1.5,a)*.5; c=mix(c,vec3(.78,.30,.36),1.-exp(-d*.0042)); gl_FragColor=vec4(c,1.); }` })); this.meer.rotation.x = -Math.PI/2; this.meer.position.y = -26; this.ferne.add(this.meer);
    // Bahnen: der Boden wiederholt sich nicht im Metertakt, mitzählen bringt nichts
    const bt = leinwand(256,2048,(g,W,H)=>{ g.fillStyle = '#5a3a98'; g.fillRect(0,0,W,H); let y = 0; while(y<H){ const h = rnd(40,150); g.fillStyle = ['#64429f','#5a3a98','#6d49ab','#523490'][Math.random()*4|0]; g.fillRect(0,y,W,h); g.fillStyle = 'rgba(30,14,70,.55)'; g.fillRect(0,y,W,4); if(Math.random()<0.45){ g.fillStyle = 'rgba(255,190,140,.30)'; rr(g,W*rnd(0.15,0.5),y+h*0.3,W*rnd(0.1,0.35),7,3); g.fill(); } y += h; } }); bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.repeat.set(1,LANG/43); bt.anisotropy = 16;
    const bm = new THREE.MeshStandardMaterial({ map:bt, roughness:0.4, metalness:0.2, emissive:'#ffffff', emissiveMap:bt, emissiveIntensity:0.16 }), bg = new THREE.PlaneGeometry(BREIT-0.16,LANG); bg.rotateX(-Math.PI/2); bg.translate(0,0,8-LANG/2);
    this.lm = stoff('#ffffff',{ vertexColors:true, side:THREE.DoubleSide }); this.gm = new THREE.MeshBasicMaterial({ vertexColors:true }); const zr = 8-LANG/2, unter = fuege([teil(klotz(BREIT-0.04,0.5,LANG,0.1,0.04),'#3a2478',mat4(0,-0.52,zr))]), kante = fuege([-1,1].map(q=>teil(new THREE.BoxGeometry(0.07,0.05,LANG),'#ffb060',mat4(q*(BREIT/2-0.06),0.02,zr),1.5)));
    this.bahn = Array.from({ length:8 },()=>{ const g = new THREE.Group(), b = new THREE.Mesh(bg,bm), u = new THREE.Mesh(unter,this.lm), k = new THREE.Mesh(kante,this.gm); b.receiveShadow = true; g.add(b,u,k); this.buehne.add(g); return g; });
    // Markierungen 0, 5, 10, 15 als Tore neben und über der Bahn; danach der Nebelvorhang
    this.marken = [0,5,10,15].map(m=>{ const g = new THREE.Group(), f = m ? '#ffd23f' : '#ffffff'; const li = new THREE.Mesh(new THREE.BoxGeometry(1,0.03,0.24),neon(f,1.5)); li.position.y = 0.03; const sl = schild(2.2,1.1,m ? m+' m' : 'START',f), sr = schild(2.2,1.1,m ? m+' m' : 'START',f), pf = new THREE.Mesh(fuege([teil(new THREE.CylinderGeometry(0.09,0.14,4.4,12),'#fff0e0',mat4(0,-0.2,0))]),this.lm); const p2 = pf.clone(); g.add(li,sl,sr,pf,p2); g.position.z = -m*METER; g.userData = { li, sl, sr, pf, p2 }; this.buehne.add(g); return g; });
    this.nebel = new THREE.Mesh(new THREE.PlaneGeometry(1,1), new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, uniforms:{ uT:{ value:0 }, uK:{ value:1 } }, vertexShader:'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader:'varying vec2 v; uniform float uT,uK; void main(){ float s=.5+.5*sin(v.y*40.-uT*5.+sin(v.x*30.+uT)*1.5); vec3 c=mix(vec3(1.,.45,.65),vec3(1.,.8,.5),v.y); float a=(.20+.16*s)*smoothstep(1.,.75,v.y)+smoothstep(.03,.0,v.y)*.8; gl_FragColor=vec4(c*1.2,a*uK); }' })); this.nebel.position.set(0,2.4,-BLIND*METER); this.nebel.renderOrder = 2; this.buehne.add(this.nebel);
    // Zielbogen (erst beim Nachmessen) und Zehnerstriche
    this.ziel_ = new THREE.Group(); this.zTor = new THREE.Mesh(fuege([teil(new THREE.BoxGeometry(1,0.34,0.34),'#ffd23f',mat4(0,5.2,0),1.4),...[-0.5,0.5].map(q=>teil(new THREE.BoxGeometry(0.02,5.2,0.34),'#ffd23f',mat4(q,2.6,0),1.4)),teil(new THREE.BoxGeometry(1,0.04,0.4),'#ffd23f',mat4(0,0.05,0),2)]),this.gm); this.zSch = schild(5,1.7,'50 m','#ffd23f'); this.zSch.position.y = 6.5; this.ziel_.add(this.zTor,this.zSch); this.ziel_.visible = false; this.buehne.add(this.ziel_);
    this.zehner = Array.from({ length:13 },(_,i)=>{ const m = new THREE.Mesh(new THREE.BoxGeometry(1,0.03,0.1),neon('#ff9ac0',1.6)); m.visible = false; m.position.set(0,0.03,-(i+2)*10*METER); this.buehne.add(m); return m; });
    // Fahnen
    this.fahne = Array.from({ length:8 },()=>{ const g = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,3.3,10),stoff('#fff4e8')), t = schild(1.9,0.8,'','#ffffff'); m.position.y = 1.65; t.position.set(0,3.7,0); g.add(m,t); g.visible = false; g.userData = { t }; this.buehne.add(g); return g; });
    // Schwebende Laternen, in jeder Runde anders verteilt
    const lg = fuege([teil(new THREE.SphereGeometry(0.5,18,14),'#ffe2a8',mat4(0,0,0),1.35),teil(new THREE.TorusGeometry(0.72,0.07,8,30).rotateX(Math.PI/2),'#ff7ab0',mat4(0,0,0),1.5)]); this.lat = new THREE.InstancedMesh(lg,this.gm,80); this.lat.frustumCulled = false; this.buehne.add(this.lat);
  }
  hudBau(H){ const a = document.createElement('div'); a.className = 'bl hidden'; a.innerHTML = '<span>Lauf genau</span><b></b>'; const l = document.createElement('div'); l.className = 'bl-l'; H.extra.append(a,l); this.bl = { a, z:a.querySelector('b'), s:a.querySelector('span'), l }; }

  // ----- Runde -----
  statistik(){ return { best:99, summe:0, weit:0 }; }
  auszeichnungen(){ return [ { title:'Eingebautes Maßband', stat:'nah', min:1, text:v=>`${v}× weniger als 1 Meter daneben` }, { title:'Übers Ziel hinaus', stat:'weit', min:2, text:v=>`${v}× zu weit gelaufen` }, { title:'Bremser', stat:'kurz', min:2, text:v=>`${v}× zu früh gestoppt` } ]; }
  aufbau(n){
    // Kurz, mittel, lang in zufälliger Reihenfolge: jede Runde fühlt sich anders an
    if(this.runde===1 || !this.plan){ this.plan = [[24,40],[44,66],[70,98]]; for(let i=2;i>0;i--){ const j = (Math.random()*(i+1))|0; [this.plan[i],this.plan[j]] = [this.plan[j],this.plan[i]]; } }
    const [a,b] = this.plan[(this.runde-1)%3]; this.ziel = Math.round(rnd(a,b)); this.tempo = rnd(7.6,9.6)/METER; this.mess = -1; this.rest = this.ziel/this.tempo+13; this.lauf_ = 0;
    const B = n*BREIT; this.bahn.forEach((g,i)=>{ g.visible = i<n; g.position.x = (i-(n-1)/2)*BREIT; }); for(const g of this.marken){ const u = g.userData; u.li.scale.x = B; u.sl.position.set(-B/2-1.5,2.5,0); u.sr.position.set(B/2+1.5,2.5,0); u.pf.position.x = -B/2-1.5; u.p2.position.x = B/2+1.5; } this.nebel.scale.set(B+0.4,4.8,1); this.zTor.scale.x = B+0.6; this.zehner.forEach(m=>{ m.scale.x = B; m.visible = false; }); this.ziel_.visible = false; this.ziel_.position.z = -this.ziel*METER; this.zSch.userData.set(this.ziel+' m','#ffd23f'); this.fahne.forEach(f=>f.visible = false);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(); for(let i=0;i<80;i++){ const s = i%2 ? 1 : -1, k = rnd(0.7,1.6); this.lat.setMatrixAt(i,M.compose(V(s*(B/2+rnd(5,26)),rnd(-3,9),rnd(6,-LANG+20)),q,V(k,k,k))); } this.lat.instanceMatrix.needsUpdate = true; this.bl?.l.replaceChildren();
  }
  platz(i, n){ return { x:(i-(n-1)/2)*BREIT, z:0, y:0, face:Math.PI }; }
  bereitgestellt(){ this.camYaw = Math.PI; const L = this.level, streu = L===undefined ? 0.13 : 0.03+L.denk*0.42; for(const p of this.players){ Object.assign(p,{ d:0, v:0, ruhe:0, fest_:false, ab:null, gezeigt:false, los_:rnd(0.1,0.5) }); const g = (Math.random()+Math.random()+Math.random()-1.5)/1.5; p.will_ = Math.max(6,this.ziel*(1+g*streu*2)); } }
  rundenPunkte(p){ return this.players.filter(o=>o!==p && o.ab>p.ab+1e-9).length; }
  rundeText(w){ return [w.length===1 ? w[0].m.name : 'Gleichstand', w[0] ? (w[0].ab<0.5 ? 'Punktlandung! ' : '')+`nur ${komma(w[0].ab,w[0].ab<1 ? 2 : 1)} m daneben` : '']; }
  rundenHinweis(){ return `Diesmal: ${this.ziel} Meter`; }
  spannung(){ return this.mess>=0 ? 0.8 : klemm((this.zeigt_?.d||0)/this.ziel,0,1)*0.7; }
  statusText(me){ if(this.mess>=0) return 'Es wird nachgemessen'; const f = this.players.filter(p=>p.fest_).length; return me?.fest_ ? `Festgelegt · ${f} von ${this.players.length} stehen` : [`${f} von ${this.players.length} stehen`,false]; }
  regie(dt){
    if(this.mess<0){ this.rest -= dt; if(this.rest<=0) for(const p of this.players) if(!p.fest_) this._fest(p); if(this.players.every(p=>p.fest_)){ this.lauf_ += dt; if(this.lauf_>0.9){ this.mess = 0; for(const p of this.players){ p.ab = Math.abs(p.d-this.ziel); if(p.ab<1) p.stats.nah = (p.stats.nah||0)+1; if(p.d>this.ziel) p.stats.weit++; else p.stats.kurz = (p.stats.kurz||0)+1; } this.banner('Nachmessen!','',900); this.klang.item(); } } return; }
    this.mess += dt; if(this.mess>MESS+2.0){ const m = Math.min(...this.players.map(p=>p.ab)); this.rundeVorbei(this.players.filter(p=>p.ab===m)); }
  }
  _fest(p){ if(p.fest_) return; p.fest_ = true; p.v = 0; if(p.m.human!=null){ this.klang.gut(); this.banner('Festgelegt!','',800); } }
  tat(p, w){ if(w==='fest' && !p.fest_ && p.d>1 && p.v<0.4 && this.mess<0) this._fest(p); }
  druck(p, a){ if(a===0 && !p.fest_ && p.d>1 && p.v<0.4 && this.mess<0) this.will(p,'fest'); }
  zug(p, dt){
    if(this.phase==='play' && this.mess<0 && !p.fest_){
      let vor; if(p.bot){ p.los_ -= dt; vor = p.los_<0 && p.d+p.v*p.v*METER/(2*BREMSE)<p.will_ && !p.halt; if(p.d>3 && p.los_<0 && !vor) p.halt = true; } else { const i = this._mensch(p); vor = i.z<-0.3 || !!i.aktion; }
      p.v = vor ? Math.min(this.tempo,p.v+ANTRITT/METER*dt) : Math.max(0,p.v-BREMSE/METER*dt); p.d = Math.min((LANG-26)/METER,p.d+p.v*dt); p.ruhe = !vor && p.v<=0 && p.d>1 ? p.ruhe+dt : 0; if(p.ruhe>RUHE) this._fest(p);
    } else p.v = Math.max(0,p.v-BREMSE/METER*dt);
    p.halt = p.halt && p.d>3; p.pos.z = -p.d*METER; p.vel.set(0,0,-p.v*METER); p.moving = p.v>0.5; p.face = this.phase==='end' || this.mess>MESS ? 0 : Math.PI;
  }

  // ----- Anzeige -----
  /** Wie weit ist die Messkamera schon? Erst gemächlich, dann schnell, am Ziel ruhig */
  _messZ(){ const e = Math.max(this.ziel,...this.players.map(p=>p.d))+3; return weich(this.mess/MESS)*e; }
  optik(dt){
    const t = this.t, me = this.zeigt_ = this._me() || this.players[0], an = this.phase==='play' || this.phase==='bereit' || this.phase==='end', B = this.bl; if(B){ B.a.classList.toggle('hidden',!an); const mz = this.mess>=0 ? this._messZ() : 0, k = this.mess>=0 ? komma(Math.min(mz,this.ziel),0)+' m' : this.ziel+' Meter'; if(B.z.textContent!==k) B.z.textContent = k; const s = this.mess>=0 ? (mz>=this.ziel ? 'Das Ziel' : 'Gemessen') : `Runde ${this.runde} von ${this.runden} · Lauf genau`; if(B.s.textContent!==s) B.s.textContent = s; }
    const blind = this.phase==='play' && this.mess<0 && me && me.d>BLIND-1.2 && !this.zweiMenschen(); this.nebel.visible = this.mess<0; this.nebel.material.uniforms.uT.value = t; this.nebel.material.uniforms.uK.value = me ? klemm(1.3-Math.max(0,me.d-BLIND+2)*0.5,0.1,1) : 1; if(me && me.m.human===0 && me.d>BLIND && !me.blind_ && this.mess<0){ me.blind_ = true; this.banner('Ab hier blind!','Keine Markierungen mehr',1300); this.klang.wusch(); }
    for(const p of this.players){ p.sicht = p===me || !blind && !(me && me.d<=BLIND && p.d>BLIND && this.mess<0 && this.phase==='play' && !this.zweiMenschen()); if(p!==me) p.body.visible = p.sicht; if(!p.sicht) p.ring.visible = false; }
    if(this.mess>=0){ const z = this._messZ(); this.zehner.forEach((m,i)=>{ const an = z>(i+2)*10 && (i+2)*10<this.ziel+20; if(an && !m.visible) this.klang.tick(0.8+i*0.08); m.visible = an; }); if(z>=this.ziel-2 && !this.ziel_.visible){ this.ziel_.visible = true; this.ziel_.userData.t = 0; this.klang.gut(); this.ruettel(0.3); } if(this.ziel_.visible){ const u = this.ziel_.userData.t += dt; this.ziel_.scale.y = Math.max(0.01,weich(u/0.35)*(1+0.12*Math.sin(klemm(u/0.5,0,1)*Math.PI))); }
      this.players.forEach((p,i)=>{ const f = this.fahne[i]; if(z>=p.d && !p.gezeigt){ p.gezeigt = true; f.visible = true; f.userData.a = 0; f.position.set(p.pos.x+1.0,0,p.pos.z+0.2); f.userData.t.userData.set(komma(p.d)+' m',p.m.color); this.klang.tick(1.3); this.effekt.welle({ x:p.pos.x, y:0, z:p.pos.z },p.m.color,2); } if(f.visible){ const u = f.userData.a += dt; f.scale.setScalar(Math.max(0.01,weich(u/0.3))); f.userData.t.position.y = 3.7+0; } });
      if(this.mess>MESS && B && !B.l.children.length){ [...this.players].sort((a,b)=>a.ab-b.ab || a.i-b.i).forEach((p,i)=>{ const d = document.createElement('div'); d.style.setProperty('--c',p.m.color); d.style.animationDelay = i*0.09+'s'; if(p.m.human!=null) d.className = 'ich'; const el = (t,x)=>{ const e = document.createElement(t); e.textContent = x; d.append(e); }; el('i',i+1); el('span',p.m.name); el('em',komma(p.d)+' m'); el('u',(p.d>=this.ziel ? '+' : '−')+komma(p.ab)); B.l.append(d); }); } }
    // Still stehen: Ring füllt sich, bis man festgelegt ist
    if(me?.m.human===0 && this.phase==='play' && this.mess<0){ if(me.fest_) this.koennen('fest','Festgelegt',1,''); else if(me.ruhe>0.05) this.koennen('fest','Wird festgelegt …',me.ruhe/RUHE,'Leertaste','#ffd23f'); else this.koennen('fest',me.d<0.3 ? (istTouch() ? 'LAUFEN gedrückt halten' : 'W halten und laufen') : me.v>0.5 ? 'Loslassen zum Stehen' : 'Weiter oder stehen bleiben',me.v>0.5 ? 0 : 1,'W'); } else this.koennen('fest',null);
    if(me && me.v>2.4 && Math.floor(me.d*METER/2.1)!==me.tritt){ me.tritt = Math.floor(me.d*METER/2.1); if(me.m.human===0) this.klang.rausch(0.05,{ vol:0.07, f:900, bis:200 }); }
    const z = this._kl ? this._kl.z : 0; this.L.sonne.position.set(-9,20,z+10); this.L.sonne.target.position.set(0,0,z); this.ferne.position.z = z; this.himmel.position.z = z; this.uhr(this.phase==='play' && this.mess<0 && this.rest<8 ? this.rest : null,8);
    this.himmel.material.uniforms.uT.value = this.stadt.material.uniforms.uT.value = this.autos.material.uniforms.uT.value = this.meer.material.uniforms.uT.value = t; this.kegel.userData.tick(t);
  }
  _hudStep(){ super._hudStep(); for(const p of this.players) if(p.sicht===false) p.tag.style.opacity = 0; }
  aufraeumen(){ this._kp = this._kl = null; }
  kamera(dt, cam){
    const hk = cam.aspect<1.2 ? 1.2/cam.aspect : 1, me = this.zeigt_ || this.players[0]; if(!me) return false; let A, B, k = 9, f = 58; const n = this.players.length*BREIT;
    if(this.phase==='end' || this.mess>MESS){ const e = this.ziel*METER; A = V(n*0.5+3.5,5.4,-e+9.5+n*0.25); B = V(-n*0.02+1,1.2,-e-1); k = 3; f = 50; }
    else if(this.mess>=0){ const z = this._messZ()*METER; A = V(n*0.28+1.5,5.6,-z+9*hk); B = V(0,0.8,-z-4); k = 7; }
    else if(this.zweiMenschen()){ const l = this.players.filter(p=>p.m.human!=null), a = Math.max(...l.map(p=>p.d)), b = Math.min(...l.map(p=>p.d)); const w = (a-b)*METER; A = V(0,6+w*0.35,-b*METER+9+w*0.1); B = V(0,1,-(a+b)/2*METER-4); }
    else { f = 56+me.v*METER*1.3; A = V(me.pos.x*0.86,3.5,me.pos.z+6.6*hk); B = V(me.pos.x*0.95,1.7,me.pos.z-7); k = 14; }
    this._fov(cam,f); const q = 1-Math.exp(-dt*k); this._kp = (this._kp||A.clone()).lerp(A,q); this._kl = (this._kl||B.clone()).lerp(B,q); cam.position.copy(this._kp); cam.lookAt(this._kl); return true;
  }
}
