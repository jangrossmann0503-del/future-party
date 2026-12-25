// Minispiel „Muskelprobe“ (alle gegen alle, 2–8 Spieler, Jans Idee vom 25.12.2026): Halte die Hantel oben, sie wird immer schwerer.
// Drei Runden, drei Arten in zufälliger Reihenfolge: Rhythmus (W, A, S, D im Takt), Power (Linksklick hämmern) und Reaktion.
// Reaktion: Eine der Tasten W, A, S, D leuchtet grün auf, wer sie schnell drückt, hält durch. Leuchtet sie rot, darf man sie nicht drücken.
// Die Reihenfolge ist für alle gleich, die Zeit zum Drücken wird immer kürzer.
// Rhythmus: Es beginnt mit A und D, nach ein paar Sekunden kommen W und S dazu, dann schnelle Doppelschläge. Der Takt zieht immer weiter an.
// Alle paar Sekunden kommen neue Scheiben dazu. Wem die Hantel fällt, der ist raus. Wer zuletzt oben hält, gewinnt die Runde.
import * as THREE from 'three';
import { klemm, weich, istTouch } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { mische } from './netz.js';
import { V, rnd, pick, TAU, himmel, neonstadt, verkehr, zuschauer, tribuene, licht, neon, stoff, klotz, teil, fuege, mat4, leinwand, schild, plattformRund, bodenkarte, SCHRIFT } from './kulisse.js';

export const INFO = {
  id:'hantel', name:'Muskelprobe', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Muscle Beach 2100', akzent:'#ff7a3a', musik:'hantel', runden:3,
  regeln:'Halte die immer schwerere Hantel oben: mit schneller Reaktion, im Rhythmus oder mit purer Kraft. Wer sie fallen lässt, ist raus.',
  springen:false, geist:null, stupsen:false, freieMaus:true, tod:-1e9, keinFall:true, nachlauf:2.4, tafel:'Kraftwertung', kopfgeld:false, flug:{ r:22, h:10, blick:2 },
  hilfe:'Reaktion: die grüne Taste drücken · Rhythmus: W, A, S, D im Takt · Power: Linksklick hämmern', rundenText:'Reaktion, Rhythmus und Power kommen je einmal dran, die Reihenfolge ist zufällig. Wer länger hält, bekommt mehr Punkte.',
  eigeneTasten:[['W A S D','Leuchtende Taste drücken (Reaktion)'],['W A S D','Im Takt treffen (Rhythmus)'],['Linksklick','Hämmern (Power)']],
  anleitung:[ { title:'Reaktion', text:'Eine Taste leuchtet grün? Drück sie, so schnell du kannst. Leuchtet sie rot: Finger weg!' }, { title:'Rhythmus', text:'Drück die Taste genau dann, wenn sie im Ring ist. Erst A und D, dann auch W und S, dazu Doppelschläge. Der Takt wird immer schneller!' }, { title:'Power', text:'Hämmere auf die linke Maustaste, so schnell du kannst. Die Hantel wird immer schwerer!' } ],
  css:`.mg.bs.hantel .mg-stick{display:none} .mg.bs .ha{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);display:grid;justify-items:center;gap:10px;width:min(560px,94vw)} .mg.bs .ha-kg{font:900 26px Unbounded,Rubik,sans-serif;padding:5px 20px;border-radius:99px;background:rgba(40,16,8,.82);border:2px solid var(--a)} .mg.bs .ha-kg.neu{animation:bsPop2 .4s} @keyframes bsPop2{40%{transform:scale(1.35);background:var(--a)}}
  .mg.bs .ha-r{position:relative;width:100%;height:82px;border-radius:24px;background:rgba(24,10,34,.84);border:2px solid rgba(255,255,255,.2);overflow:hidden} .mg.bs .ha-r u{position:absolute;left:110px;top:50%;width:66px;height:66px;margin:-33px;border-radius:50%;border:5px solid #fff;box-sizing:border-box;box-shadow:0 0 18px rgba(255,255,255,.4)} .mg.bs .ha-r u.gut{border-color:#6dff8a;box-shadow:0 0 26px #6dff8a} .mg.bs .ha-r u.mies{border-color:#ff5a6a;box-shadow:0 0 26px #ff5a6a}
  .mg.bs .ha-r i{position:absolute;left:0;top:50%;width:52px;height:52px;margin:-26px;border-radius:50%;display:grid;place-items:center;font:900 22px Unbounded,Rubik,sans-serif;font-style:normal;color:#10081c;will-change:transform} .mg.bs .ha-r i.l{background:#4fd8ff} .mg.bs .ha-r i.r{background:#ffb03a} .mg.bs .ha-r i.o{background:#ff6fb4} .mg.bs .ha-r i.u{background:#8dff7a} .mg.bs .ha-r i{box-shadow:0 0 0 3px rgba(24,10,34,.9)}
  .mg.bs .ha-w{display:grid;grid-template-columns:repeat(3,74px);grid-auto-rows:70px;gap:9px} .mg.bs .ha-w b{position:relative;display:grid;place-content:center;justify-items:center;border-radius:17px;font:900 27px/1 Unbounded,Rubik,sans-serif;color:rgba(255,255,255,.55);background:rgba(24,10,34,.8);border:3px solid rgba(255,255,255,.22);box-shadow:0 6px 0 rgba(10,4,18,.75);transition:transform .07s;overflow:hidden;pointer-events:auto;touch-action:none} .mg.bs .ha-w b small{font-size:13px;margin-top:4px;opacity:.8} .mg.bs .ha-w b:first-child{grid-column:2} .mg.bs .ha-w b:nth-child(2){grid-column:1}
  .mg.bs .ha-w b.an{color:#04230d;background:#4dff7a;border-color:#fff;transform:scale(1.16);box-shadow:0 0 34px #4dff7a,0 6px 0 #14803a;z-index:1} .mg.bs .ha-w b.rot{color:#fff;background:#f01f3c;border-color:#fff;transform:scale(1.16);box-shadow:0 0 34px #ff3a55,0 6px 0 #7a0a1c;z-index:1} .mg.bs .ha-w b i{position:absolute;left:0;bottom:0;height:7px;width:100%;background:#fff;transform-origin:left;transform:scaleX(var(--z,0))} .mg.bs .ha-w b.ok{background:#fff;color:#0a7a30} .mg.bs .ha-w b.weg{background:#5a1020;color:#ff9aa8}
  .mg.bs .ha-k{width:100%;height:26px;border-radius:13px;background:rgba(24,10,34,.84);border:3px solid rgba(255,255,255,.3);overflow:hidden} .mg.bs .ha-k i{display:block;height:100%;transform-origin:left;transform:scaleX(var(--p,1));background:linear-gradient(90deg,#ff3a4a,#ffb03a 45%,#6dff8a)} .mg.bs .ha-t{font:900 24px Unbounded,Rubik,sans-serif;padding:12px 40px;border-radius:16px;background:linear-gradient(180deg,#fff,#d8dcf4);color:#1a1030;box-shadow:0 8px 0 #7a80a8,0 14px 26px rgba(20,8,0,.5)} .mg.bs .ha-t.ab{transform:translateY(6px);box-shadow:0 2px 0 #7a80a8}
  .mg.bs .ha.takt .ha-w{grid-template-columns:repeat(4,74px)} .mg.bs .ha.takt .ha-w b{grid-row:1}
  @media (max-height:520px){ .mg.bs .ha{gap:7px;bottom:12px} .mg.bs .ha.takt .ha-kg{display:none} .mg.bs .ha.takt .ha-w{grid-auto-rows:56px} .mg.bs .ha.takt .ha-r{height:70px} .mg.bs .ha-k{height:18px} }
  .mg.bs .mg-tag s{display:block;height:5px;margin-top:2px;border-radius:3px;background:linear-gradient(90deg,#ff3a4a,#ffb03a,#6dff8a);transform-origin:left;text-decoration:none} .mg.bs.hantel .mg-banner{top:32%}`,
};
const MODI = { reaktion:{ n:'Reaktion', t:'Grün: schnell drücken. Rot: nicht drücken!' }, rhythmus:{ n:'Rhythmus', t:'Taste genau im Ring drücken, erst A und D, dann alle vier!' }, power:{ n:'Power', t:'Linke Maustaste hämmern!' } };
const TAKT = 6, OBEN = 3.18, VOR = 1.7, PX = 250;     // TAKT: alle so viele Sekunden neue Scheiben
const TASTEN = [['W','▲',2],['A','◀',-1],['S','▼',3],['D','▶',1]];     // Reaktion: Beschriftung und Tastennummer aus schiene.js
const GUT = 0.12, PERFEKT = 0.045;     // Rhythmus: erlaubte Abweichung in Sekunden
const SCH = ['#e8303a','#2f7ae8','#ffc52a','#2fb85a','#f4f4fa','#7a3ae0'];

export class DumbbellHold extends Schiene {
  constructor(o){ super(o, INFO); this.R = 13; this._welt(); }
  mitte(){ return { x:0, y:2, z:0, r:12 }; }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#8fd8f0', 0.0026);
    this.himmel = himmel({ oben:'#1f6ad8', mitte:'#5fb8f4', glut:'#ffe2b0', unten:'#3fb8d0', glutH:6, sterne:0, wolken:'#ffffff', sonne:{ d:[-0.45,0.42,-0.8], r:0.08, farbe:'#fff8d8', farbe2:'#ffe08a' } }); s.add(this.himmel);
    this.L = licht(s, { oben:'#e8f6ff', unten:'#d8a870', hemi:1.35, sonne:'#fff2d8', stark:2.7, bereich:18, von:[-10,22,14], gegen1:'#ff9a5a', gegen2:'#5fd8ff', g1:0.6, g2:0.6 });
    w.add(this.stadt = neonstadt({ n:150, innen:110, aussen:280, farben:['#5fe8ff','#ff8a5a','#ffffff'], haus:['#e8f0f8','#c8dcec'], dunst:'#a8dcf0', hell:0.86, dichte:0.004 }), this.autos = verkehr({ farben:['#ffffff','#ff8a5a','#ffd23f'] }));
    // Strand und Wasser
    const meer = this.meer = new THREE.Mesh(new THREE.CircleGeometry(700,64), new THREE.ShaderMaterial({ uniforms:{ uT:{ value:0 } }, vertexShader:'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader:`varying vec3 vW; uniform float uT; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float r=length(vW.xz), a=n(vW.xz*.18+uT*.3)+n(vW.xz*.43-uT*.4)*.5; vec3 sand=mix(vec3(.88,.66,.36),vec3(.98,.80,.50),n(vW.xz*.9)); vec3 c=mix(vec3(.05,.50,.62),vec3(.03,.24,.52),smoothstep(40.,130.,r)); c+=smoothstep(.95,1.3,a)*.22; float k=33.+n(vW.xz*.12)*7.+sin(uT*.8)*.8; c=mix(c,vec3(.95),smoothstep(1.6,.0,abs(r-k))*.8); c=mix(sand*.82,c,smoothstep(-.5,.5,r-k)); c=mix(c,vec3(.55,.80,.90),1.-exp(-r*.0035)); gl_FragColor=vec4(c,1.); }` })); meer.rotation.x = -Math.PI/2; meer.position.y = -2.2; w.add(meer);
    const karte = leinwand(1024,1024,(g,W)=>{ const c = W/2; g.fillStyle = '#e9663a'; g.fillRect(0,0,W,W); for(let i=0;i<900;i++){ g.fillStyle = ['rgba(255,255,255,.10)','rgba(90,20,10,.12)'][i%2]; g.fillRect(rnd(0,W),rnd(0,W),rnd(2,6),rnd(2,6)); } g.strokeStyle = '#fff4e4'; g.lineWidth = 14; for(const r of [0.95,0.6]){ g.beginPath(); g.arc(c,c,c*r,0,TAU); g.stroke(); } g.save(); g.translate(c,c*1.5); g.fillStyle = 'rgba(255,244,228,.9)'; g.font = `900 92px ${SCHRIFT}`; g.textAlign = 'center'; g.fillText('MUSCLE BEACH',0,0); g.restore(); });
    this.platt = plattformRund(13, { karte, licht:'#ffffff', licht2:'#ffd23f', rand:'#f4f0ea', glut:0.08 }); w.add(this.platt);
    const T = [], L = [], Z = (o,u,h,q=36)=>new THREE.CylinderGeometry(o,u,h,q);
    // Hintere Stufe für die zweite Reihe, Riesenhantel als Wahrzeichen
    T.push(teil(klotz(17,1.15,3.6,0.4,0.1),'#2f6ac8',mat4(0,0,-4.4)), teil(klotz(16.4,0.06,3.0,0.3,0.02),'#4f8ae8',mat4(0,1.15,-4.4))); L.push(teil(new THREE.BoxGeometry(16.6,0.08,0.08),'#ffffff',mat4(0,1.0,-2.56),1.3));
    T.push(teil(Z(0.28,0.28,15).rotateZ(Math.PI/2),'#dfe4f0',mat4(0,8.0,-9.4))); for(const q of [-1,1]){ for(const [x,r,f] of [[5.4,2.5,'#e8303a'],[6.15,2.1,'#ffc52a'],[6.8,1.6,'#2f7ae8']]) T.push(teil(Z(r,r,0.6,48).rotateZ(Math.PI/2),f,mat4(q*x,8.0,-9.4)), teil(new THREE.TorusGeometry(r*0.72,0.08,8,40).rotateY(Math.PI/2),'#ffffff',mat4(q*(x+0.31),8.0,-9.4))); T.push(teil(Z(0.35,0.5,8.6),'#f4f0ea',mat4(q*4.2,3.9,-9.4)), teil(klotz(1.2,0.5,1.2,0.2),'#ffc52a',mat4(q*4.2,7.5,-9.4))); }
    // Palmen
    for(let i=0;i<10;i++){ const a = Math.PI*(1.0+i*0.112)-0.02, r = 16.4+(i%2)*2.4, x = Math.cos(a)*r, z = Math.sin(a)*r-1, h = 7+(i%3)*1.6, b = Math.cos(a)*0.14; for(let k=0;k<7;k++) T.push(teil(Z(0.24-k*0.012,0.32-k*0.012,h/7+0.08,10),k%2 ? '#a8794a' : '#93683c',mat4(x+b*k*k*0.16,-2.2+h/7*(k+0.5),z))); const tx = x+b*49*0.16, ty = h-2.2; for(let k=0;k<9;k++){ const g = new THREE.SphereGeometry(1,8,6).scale(0.34,0.06,1.75).translate(0,0,1.6), p = g.attributes.position; for(let j=0;j<p.count;j++) p.setY(j,p.getY(j)-p.getZ(j)*p.getZ(j)*0.13); g.computeVertexNormals(); T.push(teil(g,k%2 ? '#2fa04a' : '#48bf58',mat4(tx,ty,z,-0.25,k/9*TAU,0))); } for(let k=0;k<3;k++) T.push(teil(new THREE.SphereGeometry(0.24,12,10),'#8a5a30',mat4(tx+Math.cos(k*2.1)*0.3,ty-0.25,z+Math.sin(k*2.1)*0.3))); }
    // Hantelständer und Bälle am Rand
    for(const q of [-1,1]){ T.push(teil(klotz(0.9,1.1,4.2,0.15),'#f4f0ea',mat4(q*11.2,0,-0.5))); for(let i=0;i<4;i++) T.push(teil(Z(0.09,0.09,0.9,10).rotateZ(Math.PI/2),'#c8ccd8',mat4(q*11.2,1.35,-1.9+i*0.95)), ...[-1,1].map(k=>teil(Z(0.28,0.28,0.24,20).rotateZ(Math.PI/2),SCH[i],mat4(q*11.2+k*0.36,1.35,-1.9+i*0.95)))); T.push(teil(new THREE.SphereGeometry(0.85,28,20),q>0 ? '#4fd8c8' : '#ff7ab0',mat4(q*10.7,0.85,3.6))); }
    this.lm = stoff('#ffffff',{ vertexColors:true, side:THREE.DoubleSide, metalness:0.1, roughness:0.5 }); const X = l=>fuege(l.map(t=>t.index ? t.toNonIndexed() : t)), b = new THREE.Mesh(X(T),this.lm); b.castShadow = b.receiveShadow = true; w.add(b,new THREE.Mesh(X(L),new THREE.MeshBasicMaterial({ vertexColors:true })));
    const tr = tribuene({ r:16, stufen:3, y:-0.6, bogen:[[Math.PI*0.02,Math.PI*0.3],[Math.PI*0.7,Math.PI*0.98]], farbe:'#f0e6da', licht:'#ff8a5a' }); w.add(tr.netz); this.fans = zuschauer(tr.orte); w.add(this.fans); this.jubel = k=>this.fans.userData.jubel(k);
    // Hanteln: Stange und sechs Scheibenpaare
    const st = X([teil(Z(0.055,0.055,2.9,14).rotateZ(Math.PI/2),'#eef1fa'),...[-1,1].flatMap(q=>[teil(Z(0.09,0.09,0.09,16).rotateZ(Math.PI/2),'#ffd23f',mat4(q*0.82,0,0)),teil(Z(0.075,0.075,0.6,14).rotateZ(Math.PI/2),'#3a3a4a',mat4(q*0.42,0,0))])]), sm = new THREE.MeshStandardMaterial({ vertexColors:true, metalness:0.55, roughness:0.26 }), sg = SCH.map((f,i)=>X([-1,1].flatMap(q=>[teil(Z(0.34+i*0.055,0.34+i*0.055,0.085,36).rotateZ(Math.PI/2),f,mat4(q*(0.93+i*0.092),0,0)),teil(new THREE.TorusGeometry((0.34+i*0.055)*0.7,0.016,6,30).rotateY(Math.PI/2),'#ffffff',mat4(q*(0.977+i*0.092),0,0))])));
    this.han = Array.from({ length:8 },()=>{ const g = new THREE.Group(), a = new THREE.Mesh(st,sm); a.castShadow = true; g.add(a); const sch = sg.map(q=>{ const m = new THREE.Mesh(q,this.lm); m.castShadow = true; m.visible = false; g.add(m); return m; }); g.userData = { sch, vy:0, rz:0, unten:false }; this.buehne.add(g); return g; });
    this.pod = Array.from({ length:8 },()=>{ const m = new THREE.Mesh(new THREE.TorusGeometry(1.05,0.07,8,50),new THREE.MeshBasicMaterial()); m.rotation.x = Math.PI/2; this.buehne.add(m); return m; });
  }
  hudBau(H){
    const d = document.createElement('div'); d.className = 'ha hidden'; d.innerHTML = '<div class="ha-kg"></div><div class="ha-r"><u></u></div><div class="ha-w">'+TASTEN.map(([b,p])=>`<b>${istTouch() ? p : `${b}<small>${p}</small>`}<i></i></b>`).join('')+'</div><div class="ha-k"><i></i></div><div class="ha-t">'+(istTouch() ? 'TIPPEN!' : 'LINKSKLICK')+'</div>'; H.extra.append(d); const q = s=>d.querySelector(s), R = q('.ha-r'); this.ha = { d, kg:q('.ha-kg'), r:R, ring:q('.ha-r u'), k:q('.ha-k'), ki:q('.ha-k i'), t:q('.ha-t'), w:q('.ha-w'), wt:[...d.querySelectorAll('.ha-w b')], noten:Array.from({ length:9 },()=>{ const i = document.createElement('i'); i.style.visibility = 'hidden'; R.append(i); return i; }) };
    this.ha.wt.forEach((b,k)=>b.addEventListener('pointerdown',e=>{ e.stopPropagation(); const me = this._me(); if(me && this.phase==='play') this.druck(me,TASTEN[k][2]); }));
  }

  // ----- Runde -----
  statistik(){ return { perfekt:0, druecke:0, blitz:0, kg:0 }; }
  auszeichnungen(){ return [ { title:'Taktgefühl', stat:'perfekt', min:6, text:v=>`${v} perfekte Treffer im Rhythmus` }, { title:'Presslufthammer', stat:'druecke', min:40, text:v=>`${v} Mal auf die Taste gehämmert` }, { title:'Blitzfinger', stat:'blitz', min:6, text:v=>`${v} Mal blitzschnell reagiert` }, { title:'Stärkster Mensch', stat:'kg', min:60, text:v=>`${v} Kilo gestemmt` } ]; }
  aufbau(n){ this._wahl = null; this._sig = -1;
    if(this.runde===1 || !this.plan) this.plan = mische(['reaktion','rhythmus','power']); this.modus = this.plan[(this.runde-1)%3]; this.mt = -VOR; this.stufe = 0; this.beben = 0;
    // Noten: t = Zeitpunkt, s = Taste (Platz in TASTEN). Doppelschläge liegen immer auf derselben Taste, damit sie spielbar bleiben
    if(this.modus==='rhythmus'){ this.noten = []; let t = 1.5, s = 1, doppelt = false; for(let i=0;i<260;i++){ if(!doppelt) s = t<7 ? (Math.random()<0.6 ? 4-s : s) : Math.random()<0.22 ? s : (s+1+((Math.random()*3)|0))%4; this.noten.push({ t, s }); const a = Math.max(0.29,0.64-t*0.0105); doppelt = !doppelt && t>10 && Math.random()<0.13+t*0.004; t += doppelt ? Math.max(0.17,a*0.5) : a; } }
    // Signale: t = Beginn, d = Zeit zum Drücken, k = Taste, rot = nicht drücken. Zwischen zwei Signalen liegt immer eine kurze Pause
    if(this.modus==='reaktion'){ this.noten = []; let t = 1.2, k = -1; for(let i=0;i<220;i++){ const d = Math.max(0.5,1.4-t*0.027), rot = i>4 && Math.random()<0.2 && !this.noten[i-1].rot; k = (k+1+((Math.random()*3)|0))%4; this.noten.push({ t, d, k, rot }); t += d+Math.max(0.27,0.55-t*0.007); } }
    this.han.forEach((g,i)=>{ g.visible = i<n; Object.assign(g.userData,{ vy:0, unten:false, y:null }); g.userData.sch.forEach((m,k)=>{ m.visible = k<1; m.userData.f = 0; }); }); this.pod.forEach((m,i)=>m.visible = i<n);
  }
  platz(i, n){ const vorn = n<=4 ? n : Math.ceil(n/2), h = i>=vorn, k = h ? n-vorn : vorn, j = h ? i-vorn : i; return { x:(j-(k-1)/2)*(h ? 3.7 : 3.9), z:h ? -4.4 : 0.9, y:h ? 1.2 : 0, face:0 }; }
  boden(x, z){ return z<-2.7 ? 1.2 : 0; }
  bereitgestellt(){ this.camYaw = Math.PI; this.players.forEach((p,i)=>{ Object.assign(p,{ unten:false, kraft:1, bi:0, los_:-1, serie:0, puls:0, tempoB:rnd(0.92,1.08), nt:0, faellT:0 }); p.y = p.pos.z<-2.7 ? 1.2 : 0; this.pod[i].position.set(p.pos.x,p.y+0.05,p.pos.z); this.pod[i].material.color.set(p.m.color).multiplyScalar(1.5); p.eigenePose = J=>this._arme(J,p); const s = document.createElement('s'); p.tag.append(s); p.balken = s; }); }
  lebende(){ return this.players.filter(p=>p.alive && !p.unten); }
  kg(){ return 20+this.stufe*20; }
  rundenHinweis(){ return `${MODI[this.modus].n}: ${MODI[this.modus].t}`; }
  los(){ if(this.runde===1) this.banner(MODI[this.modus].n,MODI[this.modus].t,1700,'#ffe08a'); }
  statusText(){ return `${MODI[this.modus].n} · ${this.lebende().length} halten noch`; }
  spannung(){ return klemm(this.mt/40,0,1); }
  rundeText(w){ return [w.length===1 ? w[0].m.name : 'Unentschieden', w.length===1 ? `hält ${this.kg()} Kilo am längsten oben` : 'Alle gleichzeitig']; }
  regie(dt){
    this.mt += dt; const s = Math.max(0,Math.floor(this.mt/TAKT)); if(s>this.stufe){ this.stufe = s; this.klang.ton(220,0.5,{ art:'triangle', vol:0.16, zu:0.7 }); this.klang.ton(1460,0.35,{ art:'sine', vol:0.05 }); this.ruettel(0.25); this.jubel(0.5); } for(const p of this.lebende()) p.stats.kg = Math.max(p.stats.kg,this.kg());
  }
  fallen(p){ if(p.unten || this.phase!=='play') return; p.unten = true; p.faellT = 0; p.rausT = this.spiel; p.chip.classList.add('out'); this.klang.raus(); this.klang.knall(0.35); this.jubel(0.9); this.feed(`${p.m.name} lässt die Hantel fallen`,p.m.color); this.effekt.staub({ x:p.pos.x, y:p.y, z:p.pos.z+1 },'#fff0d8',10,2); if(p.m.human!=null){ this.banner('Fallen gelassen!',`Platz ${this.lebende().length+1}`,1500,'#ff9a8a'); this.ruettel(0.8); } }
  zug(p, dt){
    p.vel.set(0,0,0); p.moving = false; p.puls = Math.max(0,p.puls-dt*5); if(p.unten){ p.faellT += dt; return; } if(this.phase!=='play' || this.mt<0){ if(this.phase==='play' && !p.bot) this._mensch(p); return; } const t = this.mt; if(!p.bot) this._mensch(p);
    if(this.modus==='reaktion'){
      p.kraft -= dt*(0.014+t*0.0008); const N = this.noten[p.bi]; if(N && p.bot && p.nt!==p.bi+1){ const L = this.level; p.nt = p.bi+1; p.ab = (p.tempoB*2-1)*(0.3+L.denk*0.75)+Math.abs(Math.random()+Math.random()-1)*(0.24+L.denk*0.5); p.patzt = Math.random()<0.02+L.fehler*0.12+t*0.0008; }
      if(N && p.bot && (N.rot ? p.patzt : !p.patzt) && t>=N.t+p.ab && p.ab<N.d) this._signal(p,p.bi,p.ab,N.k);
      else if(N && t>N.t+N.d+0.2){ p.bi++; if(!N.rot){ p.kraft -= 0.17; p.serie = 0; if(p.m.human===0) this._urteil('Zu langsam',false); } else { p.kraft += 0.05; if(p.m.human===0) this._urteil('Gut gewartet',true); } }
      if(p.kraft<=0) this.fallen(p);
    } else if(this.modus==='rhythmus'){
      p.kraft -= dt*(0.02+t*0.0016); const N = this.noten[p.bi]; if(N && t>N.t+0.2){ p.bi++; p.kraft -= 0.17; p.serie = 0; if(p.m.human===0) this._urteil('Verpasst',false); } if(p.bot && N){ if(p.nt!==p.bi+1){ p.nt = p.bi+1; const g = Math.random()+Math.random()-1; p.ab = g*(0.05+this.level.denk*0.3)*(1+t/60); p.patzt = Math.random()<0.012+this.level.fehler*0.08+t*0.0014; } if(!p.patzt && t>=N.t+p.ab) this._note(p,p.bi,p.ab,N.s); }
      if(p.kraft<=0) this.fallen(p);
    } else { p.kraft -= dt*(0.17+t*0.0125); if(p.bot){ p.nt -= dt; if(p.nt<=0){ const r = (6.1+(1-this.level.denk*2)*2.6)*p.tempoB*(1-Math.min(0.22,t*0.004)); p.nt = 1/r*rnd(0.8,1.2); this._druck(p); } } if(p.kraft<=0) this.fallen(p); }
    p.kraft = klemm(p.kraft,0,1);
  }
  _druck(p){ p.kraft = Math.min(1,p.kraft+0.056); p.puls = 1; p.stats.druecke++; if(p.m.human===0) this.klang.ton(200+p.kraft*260,0.06,{ art:'square', vol:0.04 }); }
  _note(p, i, ab, s){
    const N = this.noten[i]; if(!N || i<p.bi) return; const a = Math.abs(ab); p.puls = 1; p.bi = i+1; if(i>p.bi) p.kraft -= 0.1; if(s!==N.s || a>GUT){ p.kraft -= 0.14; p.serie = 0; if(p.m.human===0) this._urteil(s!==N.s ? 'Falsche Taste' : ab<0 ? 'Zu früh' : 'Zu spät',false); return; }
    p.serie++; if(a<PERFEKT){ p.kraft += 0.06; p.stats.perfekt++; if(p.m.human===0) this._urteil(p.serie>4 ? `Perfekt ×${p.serie}` : 'Perfekt!',true); } else { p.kraft += 0.025; if(p.m.human===0) this._urteil('Gut',true); } if(p.m.human===0) this.klang.muenze(p.serie);
  }
  /** Reaktion: Taste k nach ab Sekunden gedrückt */
  _signal(p, i, ab, k){
    const N = this.noten[i]; if(!N || i<p.bi || ab<0 || ab>N.d+0.05) return; p.bi = i+1; p.puls = 1; if(N.rot || k!==N.k){ p.kraft -= 0.2; p.serie = 0; if(p.m.human===0) this._urteil(N.rot ? 'Rot! Nicht drücken' : 'Falsche Taste',false); return; }
    p.serie++; const f = ab<0.42; p.kraft += f ? 0.08 : 0.045; if(f) p.stats.blitz++; if(p.m.human===0){ this._urteil(f ? (p.serie>4 ? `Blitzschnell ×${p.serie}` : 'Blitzschnell!') : 'Gut',true); this.klang.muenze(p.serie); }
  }
  _urteil(text, gut){ const r = this.ha?.ring, me = this._me(); if(!r) return; r.className = gut ? 'gut' : 'mies'; clearTimeout(this._uT); this._uT = setTimeout(()=>{ r.className = ''; },170); if(!gut) this.klang.schlecht(); if(me) this.zahl({ x:me.pos.x+1.5, y:me.y+1.5, z:me.pos.z+0.5 },text,gut ? '#8dffa8' : '#ff8a94'); }
  tat(p, w){
    if(p.unten || this.mt<0) return; if(w==='d'){ if(this.modus==='power') this._druck(p); return; } const [,i,ab,s] = w.split(':').map(Number); if(w[0]==='r' && this.modus==='reaktion'){ if(isFinite(i) && isFinite(ab)) this._signal(p,i,ab,s); return; } if(this.modus!=='rhythmus' || w[0]!=='n') return; if(isFinite(i) && isFinite(ab)) this._note(p,i,klemm(ab,-1,1),s);
  }
  druck(p, a){
    if(p.unten || this.mt<0) return; if(this.modus==='power'){ if(a===0 && p.m.human===1) this.will(p,'d'); return; }
    if(this.modus==='reaktion'){ const k = TASTEN.findIndex(q=>q[2]===a); if(k<0) return; const i = this.noten.findIndex((N,j)=>j>=p.bi && this.mt>=N.t && this.mt<=N.t+N.d); if(i<0 || p.los_===i) return; p.los_ = i; if(p.m.human===0) this._wahl = { i, k }; this.will(p,`r:${i}:${(this.mt-this.noten[i].t).toFixed(3)}:${k}`); return; }
    const k = TASTEN.findIndex(q=>q[2]===a); if(this.modus!=='rhythmus' || k<0) return;
    let b = -1, bd = 0.3; for(let i=p.bi;i<p.bi+3;i++){ const N = this.noten[i]; if(!N) break; const d = this.mt-N.t; if(Math.abs(d)<bd){ bd = Math.abs(d); b = i; } } if(b<0) return; this.will(p,`n:${b}:${(this.mt-this.noten[b].t).toFixed(3)}:${k}`);
  }
  klick(x){ const me = this._me(); if(!me) return; if(this.modus==='power' && !me.unten && this.mt>=0) this.will(me,'d'); }

  // ----- Figuren und Hanteln -----
  _arme(J, p){ const unten = p.unten, z = (1-p.kraft)*0.16, t = this.t; for(const n of ['ArmL','ArmR']) if(J[n]) J[n].rotation.x = unten ? -0.7 : -3.0+Math.sin(t*38+(n==='ArmR' ? 2 : 0))*z+(this.modus!=='power' ? 0.22*p.puls : 0); const b = unten ? 1.35 : 0; if(J.LegL) J.LegL.rotation.x = unten ? -b : 0.12; if(J.LegR) J.LegR.rotation.x = unten ? -b : -0.12; }
  figur(p, dt){
    const b = p.body, g = this.han[p.i], u = g.userData, zitter = p.unten ? 0 : (1-p.kraft)*0.05, t = this.t; if(this.phase==='end' && !p.unten) b.position.y += Math.abs(Math.sin(t*6))*0.12;
    if(p.unten){ const k = weich(p.faellT/0.35); b.position.z -= 1.0*k; b.position.y = p.y-0.42*k; b.rotation.x = -0.28*k; } else { const knie = (1-p.kraft)*0.16+p.puls*(this.modus==='power' ? -0.03 : 0.03); b.scale.y *= 1-knie; b.rotation.z = 0; b.position.x += Math.sin(t*41)*zitter; }
    const H = p.unten ? 0 : OBEN*(1-(1-p.kraft)*0.17)+(this.modus==='power' ? p.puls*0.07 : -p.puls*0.05); if(p.unten){ if(!u.unten){ u.unten = true; u.vy = 1.5; u.rz = p.i%2 ? 1.2 : -1.2; u.y = g.position.y; } u.vy -= 22*dt; u.y += u.vy*dt; const bo = p.y+0.36+this.stufeR()*0.055; if(u.y<bo){ u.y = bo; if(u.vy<-3){ this.klang.ton(95,0.3,{ art:'sine', vol:0.25, zu:0.6 }); this.klang.ton(620,0.4,{ art:'triangle', vol:0.05, zu:0.9 }); this.effekt.staub({ x:p.pos.x, y:p.y, z:p.pos.z+1.1 },'#ffe9c8',6,1.6); } u.vy *= -0.34; u.rz *= 0.4; } g.position.y = u.y; g.position.z = zu(g.position.z,p.pos.z+1.15,7,dt); g.rotation.z = zu(g.rotation.z,0,3,dt)+u.rz*dt; } else { g.position.set(b.position.x+Math.sin(t*37)*zitter*0.7,p.y+(b.position.y-p.y)+H,p.pos.z+0.08); g.rotation.z = -Math.sin(t*23+p.i)*(1-p.kraft)*0.07; }
    u.sch.forEach((m,i)=>{ const an = i<=this.stufe; if(an && !m.visible){ m.visible = true; m.userData.f = 1; if(!p.unten) this.effekt.funken({ x:p.pos.x, y:p.y+4, z:p.pos.z },[SCH[i],'#ffffff'],6,{ v:2.4, hoch:2 }); } if(p.unten && m.userData.f===1) m.visible = i<=(p.st_ ??= this.stufe); m.userData.f = Math.max(0,m.userData.f-dt*3.2); m.position.y = m.userData.f*m.userData.f*3; }); if(!p.unten) p.st_ = undefined;
  }
  stufeR(){ return Math.min(5,this.stufe); }
  optik(dt){
    const t = this.t, H = this.ha, me = this._me() || null, an = !!H && this.phase==='play' && !!me && !me.unten && !this.zweiMenschen(), M = this.modus; if(H){ const zeigKg = this.phase==='play'; H.d.classList.toggle('hidden',!zeigKg); if(zeigKg){ const k = this.kg()+' kg'; if(H.kg.textContent!==k){ H.kg.textContent = k; H.kg.classList.remove('neu'); void H.kg.offsetWidth; H.kg.classList.add('neu'); } const zwei = this.zweiMenschen(); H.w.classList.toggle('hidden',!(an || zwei) || M!=='reaktion' && !(M==='rhythmus' && istTouch())); H.r.classList.toggle('hidden',!(an || this.zweiMenschen()) || M!=='rhythmus'); H.k.classList.toggle('hidden',!an); H.d.classList.toggle('takt',M==='rhythmus'); H.t.classList.toggle('hidden',!an || M!=='power');
      if(an){ H.ki.style.setProperty('--p',me.kraft.toFixed(3)); H.t.classList.toggle('ab',me.puls>0.35 || Math.sin(t*22)>0); }
      if(M==='reaktion'){ const N = this.noten.find(n=>this.mt<n.t+n.d), i = this.noten.indexOf(N), an_ = N && this.mt>=N.t, W = this._wahl, weg = an_ && !zwei && W?.i===i; if(an_ && this._sig!==i){ this._sig = i; this.klang.ton(N.rot ? 170 : 880,0.08,{ art:N.rot ? 'square' : 'sine', vol:0.07 }); } H.wt.forEach((e,k)=>{ const da = an_ && k===N.k && !weg, c = da ? (N.rot ? 'rot' : 'an') : weg && k===W.k ? (N.rot || W.k!==N.k ? 'weg' : 'ok') : ''; if(e.className!==c) e.className = c; if(da) e.lastChild.style.setProperty('--z',klemm(1-(this.mt-N.t)/N.d,0,1).toFixed(3)); else e.lastChild.style.setProperty('--z',0); }); }
      if(M==='rhythmus'){ if(istTouch()) H.wt.forEach(e=>{ if(e.className) e.className = ''; e.lastChild.style.setProperty('--z',0); }); const b0 = me ? me.bi : 0; H.noten.forEach((e,i)=>{ const N = this.noten[b0+i], x = N ? 110+(N.t-this.mt)*PX : -99; if(!N || x>600 || x<20){ e.style.visibility = 'hidden'; return; } e.style.visibility = 'visible'; e.className = 'olur'[N.s]; const s = TASTEN[N.s][istTouch() ? 1 : 0]; if(e.textContent!==s) e.textContent = s; e.style.transform = `translateX(${x.toFixed(1)}px)`; }); } } }
    if(an) this.rand(me.kraft<0.3 ? (0.3-me.kraft)*2.6 : 0,'#ff2a3a'); else this.rand(0); for(const p of this.players) if(p.balken) p.balken.style.transform = `scaleX(${p.unten ? 0 : klemm(p.kraft,0,1).toFixed(2)})`;
    this.himmel.material.uniforms.uT.value = this.stadt.material.uniforms.uT.value = this.autos.material.uniforms.uT.value = this.meer.material.uniforms.uT.value = t; this.fans.userData.tick(t,dt);
  }
  kamera(dt, cam){
    const hk = cam.aspect<1.3 ? 1.3/cam.aspect : 1, me = this._me(), n = this.players.length; let A, B, f = 46; if(!me || this.zweiMenschen()){ A = V(0,5.0,17.5*hk); B = V(0,2.6,-1.5); } else { const h = me.pos.z<-2 ? 1 : 0; A = V(me.pos.x*0.72,4.4+h*1.4,me.pos.z+(h ? 13 : 10.8)*hk); B = V(me.pos.x*0.86,me.y+(this.modus==='reaktion' ? 0.7 : 2.0),me.pos.z-1); if(me.unten){ A = V(0,5.2,16.5*hk); B = V(0,2.4,-1.5); } }
    this._fov(cam,f); const q = 1-Math.exp(-dt*3); this._kp = (this._kp||A.clone()).lerp(A,q); this._kl = (this._kl||B.clone()).lerp(B,q); cam.position.copy(this._kp); cam.lookAt(this._kl); return true;
  }
  stop(){ clearTimeout(this._uT); super.stop(); }
}
