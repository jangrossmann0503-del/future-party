// Minispiel „Rundlauf“ (alle gegen alle, 2–8 Spieler, Jans Idee vom 25.12.2026): Tischtennis, alle an einer Platte. Schlagen, um den Tisch laufen, hinten anstellen.
// Wer den Ball verfehlt oder zu spät am Tisch ist, fliegt raus. Der Ball wird mit jedem Schlag schneller. Sind nur noch zwei übrig, bleibt jeder auf seiner Seite: Duell.
//
// Gelaufen wird auf einer Ellipse um den Tisch: p.a ist der Winkel (wächst nur), p.k die nächste Station (gerade = Seite 0, ungerade = Seite 1).
// Linksklick schlägt nach links, Rechtsklick nach rechts. Der Ball fliegt vom Treffpunkt aus ein festes Stück zur Seite (WEIT):
// Wer einen Ball, der schon links ankommt, noch weiter nach links schlägt, schlägt ihn am Tisch vorbei (b.aus) und macht damit den Fehler.
// Den Schlag beurteilt das eigene Gerät (Abstand zum perfekten Moment) und schickt ihn mit, damit die Leitung online keine Rolle spielt.
import * as THREE from 'three';
import { klemm, weich, hyp, istTouch } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { V, rnd, TAU, himmel, neonstadt, verkehr, scheinwerfer, zuschauer, tribuene, licht, neon, stoff, klotz, teil, fuege, mat4, leinwand, schild, plattformRund, SCHRIFT } from './kulisse.js';

export const INFO = {
  id:'rundlauf', name:'Rundlauf', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Center Court', akzent:'#4fe8c8', musik:'rundlauf', runden:3,
  regeln:'Schlag den Ball zurück, renn um den Tisch und stell dich hinten an. Wer den Ball verfehlt oder am Tisch vorbeischlägt, ist raus.', rechtsklick:true,
  springen:false, geist:{ text:'Anfeuern', cd:1.6, kreis:10, weit:13 }, stupsen:false, freieMaus:false, tod:-1e9, keinFall:true, nachlauf:2.6, tafel:'Rundlauf-Wertung', kopfgeld:false, flug:{ r:16, h:9, blick:1 },
  hilfe:'Laufen: W halten · Linksklick: nach links schlagen · Rechtsklick: nach rechts', rundenText:'Wer länger drin bleibt, bekommt mehr Punkte. Die höchste Summe gewinnt.',
  eigeneTasten:[['W','Um den Tisch laufen'],['Linksklick','Nach links schlagen'],['Rechtsklick','Nach rechts schlagen']],
  anleitung:[ { title:'Schlagen', text:'Bist du dran, zieht sich ein Ring um den Ball zusammen. Schlag genau dann: Linksklick nach links, Rechtsklick nach rechts.' }, { title:'Nicht vorbei', text:'Kommt der Ball ganz links an, schlag ihn nach rechts. Noch weiter nach links fliegt er am Tisch vorbei!' }, { title:'Laufen', text:'Nach dem Schlag sofort W halten, um den Tisch rennen und auf der anderen Seite anstellen.' }, { title:'Raus', text:'Ball verfehlt, vorbeigeschlagen oder zu spät am Tisch? Raus. Perfekte Schläge machen den Ball schneller. Geister schauen zu und feuern an.' } ],
  css:`.mg.bs.rundlauf .mg-banner{top:30%} .mg.bs .ru-dran{position:absolute;left:50%;bottom:86px;transform:translateX(-50%);font:900 25px Unbounded,Rubik,sans-serif;padding:8px 26px;border-radius:99px;background:rgba(6,26,38,.84);border:2px solid var(--a);white-space:nowrap} .mg.bs .ru-dran kbd{font:inherit;font-size:.72em;padding:3px 12px;margin:0 6px;border-radius:9px;background:rgba(255,255,255,.18)} .mg.bs .ru-dran.jetzt kbd{background:rgba(60,30,0,.2)} .mg.bs .ru-dran.jetzt{background:linear-gradient(180deg,#ffe27a,#ffb42e);color:#2a1600;border-color:#fff} .mg.bs .ru-dran.renn{background:#d8263c;border-color:#fff}
  @media (max-width:700px){ .mg.bs .ru-dran{bottom:190px;font-size:18px} }`,
};
const X = 3.75, Z = 4.35, TB = 1.6, TL = 2.95, TH = 1.12, HOCH = 1.55, KZ = 3.55;     // Laufbahn, halbe Tischbreite und -länge, Tischhöhe, Höhe und Abstand des Treffpunkts
const LAUF = 8.2, LUECKE = 0.36, REICH = 1.35, SPAET = 0.2, FRUEH = -0.2, FRIST = 0.36, AUF = 0.7, WEIT = 1.1;     // AUF: Anteil des Flugs bis zum Aufprall, WEIT: so weit zieht ein Schlag zur Seite
const ort = a=>({ x:Math.sin(a)*X, z:Math.cos(a)*Z }), bogen = a=>{ const c = Math.cos(a)*X, s = Math.sin(a)*Z; return Math.sqrt(c*c+s*s); };

export class RoundTheTable extends Schiene {
  constructor(o){ super(o, INFO); this.R = 11; this._welt(); }
  mitte(){ return { x:0, y:0.5, z:0, r:7 }; }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#0f3a5a', 0.0042);
    this.himmel = himmel({ oben:'#06183f', mitte:'#0f5a86', glut:'#3fe0c0', unten:'#062238', glutH:9, sterne:0.9, wolken:'#1f6a90' }); s.add(this.himmel);
    this.L = licht(s, { oben:'#d8f4ff', unten:'#2a6a8a', hemi:1.35, sonne:'#fff4e2', stark:2.6, bereich:13, von:[-7,18,8], gegen1:'#4fe8c8', gegen2:'#ff8a5a', g1:0.8, g2:0.7 });
    w.add(this.stadt = neonstadt({ n:180, innen:48, aussen:190, farben:['#4fe8c8','#ff8a5a','#8fd0ff'], haus:['#0f2f52','#0a2240'], dunst:'#10405e' }), this.autos = verkehr({ farben:['#4fe8c8','#ffe0a0','#ff6a6a'] }), this.sw = scheinwerfer([[0.6,'#4fe8c8'],[2.3,'#ff8a5a'],[3.9,'#8fd0ff'],[5.4,'#ffd23f']]));
    const karte = leinwand(1024,1024,(g,W)=>{ const c = W/2, k = c/11; g.fillStyle = '#d2503a'; g.fillRect(0,0,W,W); g.fillStyle = '#c04430'; for(let i=0;i<26;i+=2) g.fillRect(i*W/26,0,W/26,W); for(let i=0;i<700;i++){ g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(rnd(0,W),rnd(0,W),3,3); }
      g.save(); g.translate(c,c); g.lineWidth = 1.9*k; g.strokeStyle = '#1b6f7c'; g.beginPath(); g.ellipse(0,0,X*k,Z*k,0,0,TAU); g.stroke(); for(const q of [-0.95,0.95]){ g.lineWidth = 5; g.strokeStyle = '#fff6e6'; g.beginPath(); g.ellipse(0,0,(X+q)*k,(Z+q)*k,0,0,TAU); g.stroke(); }
      g.fillStyle = 'rgba(255,246,230,.85)'; for(let i=0;i<12;i++){ const a = (i+0.5)/12*TAU, p = ort(a), dx = Math.cos(a)*X, dz = -Math.sin(a)*Z; g.save(); g.translate(p.x*k,p.z*k); g.rotate(Math.atan2(dz,dx)); g.beginPath(); g.moveTo(16,0); g.lineTo(-9,-13); g.lineTo(-3,0); g.lineTo(-9,13); g.fill(); g.restore(); }
      g.strokeStyle = '#fff6e6'; g.lineWidth = 9; g.beginPath(); g.arc(0,0,c*0.93,0,TAU); g.stroke(); g.restore(); });
    this.platt = plattformRund(11, { karte, licht:'#4fe8c8', licht2:'#ff8a5a', rand:'#123a56', glut:0.1 }); w.add(this.platt);
    const T = [], L = [], Zy = (o,u,h,q=20)=>new THREE.CylinderGeometry(o,u,h,q);
    T.push(teil(klotz(TB*2,0.13,TL*2,0.08,0.03),'#1466c4',mat4(0,TH-0.13,0)), teil(klotz(TB*2-0.3,0.2,TL*2-0.4,0.06,0.02),'#0b2f5e',mat4(0,TH-0.32,0)));
    for(const q of [-1,1]){ for(const r of [-1,1]) T.push(teil(klotz(0.2,TH-0.3,0.2,0.06),'#e8f0fa',mat4(q*(TB-0.35),0,r*(TL-0.8)))); T.push(teil(klotz(TB*2-0.5,0.12,0.2,0.05),'#e8f0fa',mat4(0,0.1,q*(TL-0.8)))); L.push(teil(new THREE.BoxGeometry(0.055,0.012,TL*2-0.05),'#ffffff',mat4(q*(TB-0.05),TH+0.006,0),1.1), teil(new THREE.BoxGeometry(TB*2-0.05,0.012,0.055),'#ffffff',mat4(0,TH+0.006,q*(TL-0.05)),1.1), teil(new THREE.BoxGeometry(0.03,0.05,TL*2),'#4fe8c8',mat4(q*(TB+0.012),TH-0.07,0),1.7), teil(new THREE.BoxGeometry(TB*2,0.05,0.03),'#4fe8c8',mat4(0,TH-0.07,q*(TL+0.012)),1.7)); T.push(teil(Zy(0.04,0.04,0.46),'#dfe8f4',mat4(q*(TB+0.12),TH+0.2,0))); }
    L.push(teil(new THREE.BoxGeometry(0.03,0.012,TL*2),'#dff0ff',mat4(0,TH+0.006,0),0.9), teil(new THREE.BoxGeometry(TB*2+0.24,0.05,0.035),'#ffffff',mat4(0,TH+0.42,0),1.15));
    // Banden mit Leuchtband rund um das Feld, Ballkorb, Schiedsrichterstuhl
    for(let i=0;i<20;i++){ const a = i/20*TAU, r = 9.4; if(i%5===0) continue; T.push(teil(klotz(2.5,0.75,0.2,0.08),i%2 ? '#12405c' : '#0f3550',mat4(Math.sin(a)*r,0,Math.cos(a)*r,0,a,0))); L.push(teil(new THREE.BoxGeometry(2.4,0.05,0.05),i%2 ? '#4fe8c8' : '#ff8a5a',mat4(Math.sin(a)*(r-0.1),0.7,Math.cos(a)*(r-0.1),0,a,0),1.6)); }
    for(const q of [-1,1]) T.push(teil(Zy(0.07,0.09,2.1),'#e8f0fa',mat4(6.9+q*0.35,1.0,0.4)), teil(Zy(0.07,0.09,2.1),'#e8f0fa',mat4(6.9+q*0.35,1.0,-0.4))); T.push(teil(klotz(1,0.14,1.1,0.1),'#ff8a5a',mat4(6.9,2.0,0)), teil(klotz(0.14,0.9,1.1,0.06),'#ff8a5a',mat4(7.36,2.1,0)));
    T.push(teil(Zy(0.55,0.42,0.7,24),'#1b5f78',mat4(-7,0.75,1.2)), teil(Zy(0.06,0.06,0.5),'#e8f0fa',mat4(-7,0.2,1.2))); for(let i=0;i<22;i++) T.push(teil(new THREE.SphereGeometry(0.13,12,9),i%3 ? '#fffaf0' : '#ffb04a',mat4(-7+rnd(-0.36,0.36),1.1+rnd(0,0.2),1.2+rnd(-0.36,0.36))));
    const F = l=>fuege(l.map(t=>t.index ? t.toNonIndexed() : t)); const b = new THREE.Mesh(F(T),stoff('#ffffff',{ vertexColors:true, metalness:0.12, roughness:0.42 })); b.castShadow = b.receiveShadow = true; w.add(b,new THREE.Mesh(F(L),new THREE.MeshBasicMaterial({ vertexColors:true })));
    const nt = leinwand(256,32,(g,W,H)=>{ g.clearRect(0,0,W,H); g.strokeStyle = 'rgba(240,250,255,.75)'; g.lineWidth = 1; for(let x=0;x<=W;x+=5){ g.beginPath(); g.moveTo(x,0); g.lineTo(x,H); g.stroke(); } for(let y=0;y<=H;y+=5){ g.beginPath(); g.moveTo(0,y); g.lineTo(W,y); g.stroke(); } }), netz = new THREE.Mesh(new THREE.PlaneGeometry(TB*2+0.24,0.42),new THREE.MeshBasicMaterial({ map:nt, transparent:true, side:THREE.DoubleSide, depthWrite:false })); netz.position.y = TH+0.21; w.add(netz);
    const tr = tribuene({ r:12.6, stufen:4, y:0.2, bogen:[[0.12,Math.PI/2-0.12],[Math.PI/2+0.12,Math.PI-0.12],[Math.PI+0.12,Math.PI*1.5-0.12],[Math.PI*1.5+0.12,TAU-0.12]], farbe:'#174a68', licht:'#4fe8c8', dichte:1.35 }); w.add(tr.netz); this.fans = zuschauer(tr.orte); w.add(this.fans); this.jubel = k=>this.fans.userData.jubel(k);
    this.tafeln = [-1,1].map(q=>{ const m = schild(3.4,1.55,'0','#4fe8c8',{ klein:'Ballwechsel' }); m.position.set(q*10.4,2.9,0); m.rotation.y = -q*Math.PI/2; w.add(m); return m; }); this.tafeln.push(...[-1,1].map(q=>{ const m = schild(3.4,1.55,'0','#ff8a5a',{ klein:'Ballwechsel' }); m.position.set(0,2.9,q*10.4); m.rotation.y = q>0 ? Math.PI : 0; w.add(m); return m; }));
    // Ball mit Schatten, Trefferringe, Schläger
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.15,20,14),new THREE.MeshStandardMaterial({ color:'#fffdf4', emissive:'#ffd8a0', emissiveIntensity:0.55, roughness:0.35 })); this.ball.castShadow = true; this.fleck = new THREE.Mesh(new THREE.CircleGeometry(0.17,20),new THREE.MeshBasicMaterial({ color:'#041428', transparent:true, opacity:0.5, depthWrite:false })); this.fleck.rotation.x = -Math.PI/2; this.buehne.add(this.ball,this.fleck);
    const RM = (f,k)=>new THREE.MeshBasicMaterial({ color:new THREE.Color(f).multiplyScalar(k), transparent:true, depthTest:false, depthWrite:false, side:THREE.DoubleSide }); this.ringe = [0,1].map(()=>{ const g = new THREE.Group(), i = new THREE.Mesh(new THREE.RingGeometry(0.40,0.47,48),RM('#ffffff',1.4)), a = new THREE.Mesh(new THREE.RingGeometry(0.93,1,56),RM('#4fe8c8',1.8)); i.renderOrder = a.renderOrder = 9; g.add(i,a); g.userData = { i, a }; g.visible = false; this.buehne.add(g); return g; });
    this.kG = F([teil(Zy(0.27,0.27,0.05,28).rotateX(Math.PI/2),'#ffffff',mat4(0,-0.42,0)),teil(klotz(0.1,0.26,0.07,0.03),'#c89060',mat4(0,-0.22,0)),teil(new THREE.TorusGeometry(0.27,0.022,6,30),'#e8c088',mat4(0,-0.42,0))]);
  }
  hudBau(H){ const d = document.createElement('div'); d.className = 'ru-dran hidden'; H.extra.append(d); this.dranEl = d; }

  // ----- Runde -----
  statistik(){ return { schlaege:0, perfekt:0, meter:0, aus:0 }; }
  auszeichnungen(){ return [ { title:'Ballwand', stat:'schlaege', min:6, text:v=>`${v} Bälle zurückgespielt` }, { title:'Schmetterkönig', stat:'perfekt', min:3, text:v=>`${v} perfekte Schläge` }, { title:'Dauerläufer', stat:'meter', min:60, text:v=>`${Math.round(v)} Meter um den Tisch gerannt` } ]; }
  aufbau(){ this.b = null; this.nr = 0; this.lang = 0; this.pause = 1.1; this.duell = false; this.tempoT = 1.45; this.reihe = [[],[]]; }
  platz(i, n){ const s = i%2, j = i>>1, a = s*Math.PI-j*LUECKE, o = ort(a); return { x:o.x, z:o.z, y:0, face:Math.atan2(-o.x,-o.z) }; }
  bereitgestellt(){
    const n = this.players.length; this.reihe = [[],[]]; this.players.forEach((p,i)=>{ const s = i%2; Object.assign(p,{ k:s, a:s*Math.PI-(i>>1)*LUECKE, lx:0, sperr:0, schw:0, warte:0, leben:n<=3 ? 2 : 1, rennt:false, tempo_:p.bot ? 0.93+0.07*this.level.tempo : 1 }); this.reihe[s].push(p); this._herz(p); }); this.duell = n===2;
    const me = this._me(); if(me) this._ka = me.a;
  }
  _herz(p){ if(this.players.length<=3 && p.alive) p.tag.textContent = `${p.m.name} ${p.leben>1 ? '♥♥' : '♥'}`; }
  rundenHinweis(){ return this.players.length<=3 ? 'Jeder hat zwei Leben' : 'Ein Fehler und du bist raus'; }
  statusText(){ return this.duell ? `Duell · Ballwechsel ${this.lang}` : `Ballwechsel ${this.lang} · noch ${this.lebende().length} am Tisch`; }
  spannung(){ return klemm(0.25+this.lang*0.035+(this.duell ? 0.3 : 0),0,1); }
  rausText(p){ return [p.grund==='aus' ? `${p.m.name} schlägt am Tisch vorbei` : p.grund==='spaet' ? `${p.m.name} war zu spät am Tisch` : `${p.m.name} verfehlt den Ball`, 'Raus!']; }
  ausgeschieden(p){ if(p.m.human===0) this.camYaw = Math.atan2(-p.pos.x,-p.pos.z); }
  _hudStep(){ super._hudStep(); const me = this._me(); if(me?.alive && !this.zweiMenschen() && this.phase==='play') me.tag.style.opacity = 0; }
  dran(){ return this.b && !this.b.aus ? this.reihe[this.b.nach][0] : null; }
  ziel_(p){ const s = p.k&1, j = Math.max(0,this.reihe[s].indexOf(p)); return p.k*Math.PI-j*LUECKE; }
  amTisch(p){ const d = this.ziel_(p)-p.a; return this.reihe[p.k&1][0]===p && d*X<REICH; }

  regie(dt){
    if(this.b){
      const b = this.b, h = this.dran(); b.t += dt; if(b.aus){ if(b.t>b.T*1.05) this._vorbei(b); return; } if(!h){ this.b = null; this.pause = 1; return; }
      if(h.bot && !b.fertig){ const da = this.amTisch(h); if(!b.patzt && b.t>=b.T+b.ab && b.t<b.T+SPAET && da) this._schlag(h,b.t-b.T,b.seite); }
      if(this.b===b && b.t>b.T+(h.bot ? SPAET : FRIST)) this._daneben(h);
      return;
    }
    this.pause -= dt; if(this.pause>0) return; const l = this.lebende(); if(l.length<2) return;
    if(l.some(p=>this.ziel_(p)-p.a>0.05) && this.pause>-3) return; const s = this.reihe[0].length>=this.reihe[1].length ? (this.reihe[0].length>this.reihe[1].length ? 0 : (this.nr&1)) : 1, p = this.reihe[s][0]; if(!p) return;
    this.lang = 0; this.tempoT = this.duell ? 1.3 : 1.45; p.schw = 1; this._flug(p,s,1.5,false,rnd(-0.45,0.45)); this._weiter(p,s); this.klang.ton(720,0.07,{ art:'square', vol:0.06 });
  }
  /** Ball fliegt von Seite s auf die andere und kommt dort bei xl auf (jenseits der Tischkante: vorbei) */
  _flug(p, s, T, hart, xl){
    const n = 1-s, von = this.b ? this._ballOrt() : { x:p.pos.x, y:HOCH, z:s ? -KZ : KZ }; this.nr++; const b = this.b = { nr:this.nr, nach:n, t:0, T, hart, x0:klemm(von.x,-2,2), y0:Math.max(1.3,von.y), z0:von.z, x1:0, z1:n ? -KZ : KZ, auf:false, ab:0, patzt:false, seite:1, aus:Math.abs(xl)>TB-0.02, von:p }; b.x1 = b.x0+(xl-b.x0)/AUF; if(!b.aus) this.lang++;
    const h = this.reihe[n][0]; if(h?.bot){ const L = this.level; b.ab = (Math.random()+Math.random()-1)*(0.05+L.denk*0.3); b.patzt = Math.random()<0.018+L.fehler*0.13+(this.lang-1)*(0.004+L.fehler*0.012)+(hart ? 0.04 : 0);
      // Seite wählen: weite Bälle müssen zurück zur Mitte, ab und zu vertut sich ein Bot
      const q = n ? -1 : 1, w = Math.abs(b.x1)>0.35; b.seite = w ? -Math.sign(b.x1)*q : Math.random()<0.5 ? -1 : 1; if(Math.random()<0.012+L.fehler*0.09+this.lang*L.fehler*0.006) b.seite = -b.seite; }
  }
  _ballOrt(b=this.b){
    const u = b.t/b.T, A = AUF, x = b.x0+(b.x1-b.x0)*u, z = b.z0+(b.z1-b.z0)*u, k = b.hart ? 0.42 : 0.5+b.T*0.42; let y; if(b.aus){ const v = u/1.0; y = v<1 ? b.y0+(0.15-b.y0)*v+k*3.2*v*(1-v) : 0.15+Math.abs(Math.sin((v-1)*7))*0.5*Math.exp(-(v-1)*2.5); return { x, y, z, u, A }; } if(u<A){ const v = u/A; y = b.y0+(TH+0.15-b.y0)*v+k*4*v*(1-v)*0.72; } else { const v = (u-A)/(1-A); y = TH+0.15+(HOCH-TH-0.15)*v+0.24*4*v*(1-v)*(v>1 ? 1.6 : 1); } return { x, y:Math.max(0.15,y), z, u, A };
  }
  /** Nach dem Schlag: hinten auf der anderen Seite anstellen. Im Duell bleibt jeder, wo er ist */
  _weiter(p, s){ if(this.duell) return; const l = this.reihe[s], i = l.indexOf(p); if(i>=0) l.splice(i,1); this.reihe[1-s].push(p); p.k++; p.warte = p.bot ? 0.08+this.level.denk*rnd(0.3,0.9) : 0; }
  /** d: -1 nach links, 1 nach rechts, immer aus der Sicht des Schlägers */
  _schlag(p, ab, d=1){
    const s = this.b.nach, a = Math.abs(ab), hart = a<=0.06, lahm = a>0.14, min = this.duell ? 0.56 : this.lebende().length===3 ? 0.95 : 0.8; this.tempoT = Math.max(min,this.tempoT*(this.duell ? 0.945 : 0.968)); p.stats.schlaege++; p.schw = 1; p.schD = d; const o = this._ballOrt(), xl = klemm(o.x,-2.2,2.2)+d*(s ? -1 : 1)*(WEIT+a*1.6);
    this._flug(p,s,this.tempoT*(hart ? 0.86 : lahm ? 1.14 : 1),hart,xl); const aus = this.b.aus; this._weiter(p,s); this.klang.ton(hart ? 980 : 760,0.06,{ art:'square', vol:0.08 }); this.klang.treffer(hart ? 0.4 : 0.05); if(hart && !aus){ p.stats.perfekt++; this.effekt.funken(o,['#ffd23f','#ffffff'],14,{ v:4, hoch:4 }); this.effekt.blitz(o,'#ffe9a0',2.4,0.16); this.jubel(0.35); }
    if(p.m.human!=null && !aus){ this.zahl({ x:o.x, y:o.y+0.7, z:o.z },hart ? 'Perfekt!' : lahm ? (ab<0 ? 'Etwas früh' : 'Etwas spät') : 'Gut',hart ? '#ffd23f' : lahm ? '#cfe0ff' : '#8dffa8'); this.ruettel(hart ? 0.3 : 0.12); } if(this.lang%10===0 && !aus){ this.jubel(1); this.banner(`${this.lang} Schläge!`,'',900,'#ffe08a'); }
  }
  /** Der Schläger hat den Ball am Tisch vorbeigeschlagen. Er hat sich schon wieder angestellt, darum kein _weiter */
  _vorbei(b){
    const p = b.von, o = this._ballOrt(); this.alt = { ...b }; this.b = null; this.pause = 1.7; this.effekt.funken(o,['#ffffff','#ffb04a'],8,{ v:2 }); this.klang.ton(240,0.12,{ art:'sine', vol:0.14, zu:0.7 }); p.stats.aus++; this.zahl({ x:o.x, y:1.3, z:o.z },'Vorbei!','#ff8a94'); if(!p.alive) return; p.leben--;
    if(p.leben>0){ this._leben(p,'Vorbeigeschlagen!'); return; } this._fliegt(p,'aus');
  }
  _leben(p, text){ this._herz(p); this.feed(`${p.m.name} verliert ein Leben`,p.m.color); this.klang.schlecht(); if(p.m.human!=null){ this.banner(text,'Noch ein Leben',1500,'#ffb0a0'); this.ruettel(0.6); } }
  _daneben(p){
    const da = this.amTisch(p), s = this.b.nach, o = this._ballOrt(); this.b.tot = true; this.alt = { ...this.b }; this.b = null; this.pause = 1.7; this.effekt.funken(o,['#ffffff','#ffb04a'],8,{ v:2 }); p.leben--;
    if(p.leben>0){ p.schw = 1; this._leben(p,da ? 'Verfehlt!' : 'Zu spät am Tisch!'); if(!this.duell) this._weiter(p,s); return; }
    this._fliegt(p,da ? 'verfehlt' : 'spaet');
  }
  _fliegt(p, grund){
    this.reihe = this.reihe.map(r=>r.filter(q=>q!==p)); this.raus(p,grund); const l = this.lebende();
    if(l.length===2 && !this.duell){ this.duell = true; this.pause = 2.6; for(const q of [0,1]) if(this.reihe[q].length===2){ const m = this.reihe[q].pop(); this.reihe[1-q].push(m); m.k++; } }
    // Seiten ausgleichen, damit nach jedem Schlag wieder jemand gegenüber steht
    for(const q of [0,1]) while(this.reihe[q].length>this.reihe[1-q].length+1){ const m = this.reihe[q].pop(); this.reihe[1-q].push(m); m.k++; }
  }
  /** Ein getroffener Läufer stolpert nur kurz, sonst wäre jeder Geister-Treffer das Aus */
  /** Geister schauen zu und dürfen nur jubeln: Konfetti über dem eigenen Kopf, ohne Wirkung auf die Spieler */
  geistTat(p){ p.c.cheer(); this.effekt.konfetti({ x:p.pos.x, y:p.y+2.2, z:p.pos.z },26,{ v:3.4, hoch:5 }); this.klang.ton(620,0.14,{ art:'triangle', vol:0.05, zu:1.6 }); this.jubel(0.25); }
  tat(p, w){
    if(w[0]==='f'){ if(p.alive){ p.schw = 1; p.sperr = 0.4; } return; } if(w[0]!=='s') return; const [,nr,ab,d] = w.split(':').map(Number), b = this.b; if(!b || b.nr!==nr || !isFinite(ab) || this.dran()!==p || p.sperr>0) return; if(!this.amTisch(p)){ p.schw = 1; if(p.m.human!=null) this.zahl({ x:p.pos.x, y:2.6, z:p.pos.z },'Zu weit weg','#ff8a94'); return; } this._schlag(p,klemm(ab,FRUEH,SPAET),d<0 ? -1 : 1);
  }
  /** a: -1 nach links (Linksklick oder A), 1 nach rechts (Rechtsklick oder D) */
  druck(p, a){
    if(a!==-1 && a!==1 || !p.alive || p.geist) return; const b = this.b; if(!b || this.dran()!==p || p.sperr>0) return; const ab = b.t-b.T; if(ab<-0.6 || ab>SPAET || b.weg_===p) return; if(ab<FRUEH){ this.will(p,'f'); this.zahl({ x:p.pos.x, y:2.7, z:p.pos.z },'Zu früh!','#ff8a94'); return; } b.weg_ = p; this.will(p,`s:${b.nr}:${ab.toFixed(3)}:${a}`); if(this.b===b) b.weg_ = null;
  }
  klick(x, y, e){ const me = this._me(); if(me) this.druck(me,istTouch() ? (x<0 ? -1 : 1) : e.button===2 ? 1 : -1); }
  zug(p, dt){
    const G = this.ziel_(p), rest = G-p.a, spielt = this.phase==='play', auto = !this.b; p.sperr -= dt; p.schw = Math.max(0,p.schw-dt*3.2); let lauf = false;
    if(spielt && !p.bot){ const i = this._mensch(p); lauf = hyp(i.x,i.z)>0.3; } if(p.bot){ p.warte -= dt; lauf = p.warte<=0; } if(auto && spielt && this.pause<1.3) lauf = true;
    p.rennt = lauf && rest>0.004; p.v_ = p.rennt ? Math.min(LAUF*p.tempo_,(p.v_||0)+46*dt) : 0; if(p.rennt){ const d = Math.min(rest,p.v_*dt/bogen(p.a)); p.a += d; p.stats.meter += d*bogen(p.a); }
    const o = ort(p.a), h = this.dran()===p && G-p.a<0.5, ziel = h ? this.b.x1*0.85 : 0; p.lx = zu(p.lx,ziel,9,dt); const tx = Math.cos(p.a)*X, tz = -Math.sin(p.a)*Z, L = hyp(tx,tz)||1; p.pos.x = o.x+p.lx; p.pos.z = o.z; p.y = 0; p.moving = p.rennt || Math.abs(ziel-p.lx)>0.25; p.vel.set(p.rennt ? tx/L*p.v_ : 0,0,p.rennt ? tz/L*p.v_ : 0); p.face = p.rennt && rest*X>0.5 ? Math.atan2(tx,tz) : Math.atan2(-o.x*0.4-p.lx*0.3,-o.z);
  }

  // ----- Darstellung -----
  figur(p){
    const J = p.J; if(!J?.ArmR) return; if(p.kelle?.parent!==J.ArmR){ p.kelle = new THREE.Mesh(this.kG,new THREE.MeshStandardMaterial({ color:p.m.color, vertexColors:true, roughness:0.45 })); p.kelle.position.set(0,-0.34,0.06); p.kelle.castShadow = true; J.ArmR.add(p.kelle); }
    const naechster = this.reihe[p.k&1][0]===p && !p.rennt, s = p.schw; if(s>0){ const u = 1-s; J.ArmR.rotation.x = -0.4-2.1*Math.sin(Math.min(1,u*1.7)*Math.PI*0.75); J.ArmR.rotation.z = -0.5+u; p.body.rotation.y -= Math.sin(u*Math.PI)*0.75*(p.schD||1); } else if(naechster && this.phase==='play'){ J.ArmR.rotation.x = -1.15+Math.sin(this.t*5+p.i)*0.08; J.ArmR.rotation.z = 0.15; } else if(!p.rennt) J.ArmR.rotation.z = 0;
  }
  optik(dt){
    const t = this.t, b = this.b, cam = this._cam, B = this.ball; let o = null; if(b) o = this._ballOrt(); else if(this.alt && this.pause>0.8){ this.alt.t += dt; o = this._ballOrt(this.alt); } else this.alt = null;
    B.visible = this.fleck.visible = !!o; if(o){ B.position.set(o.x,o.y,o.z); const auf = Math.abs(o.z)<TL && Math.abs(o.x)<TB; this.fleck.position.set(o.x,auf ? TH+0.016 : 0.03,o.z); this.fleck.scale.setScalar(klemm(1.3-(o.y-TH)*0.3,0.5,1.3)); if(b){ if(!b.auf && o.u>=o.A){ b.auf = true; this.klang.ton(1250,0.045,{ art:'sine', vol:0.13 }); this.effekt.welle({ x:o.x, y:TH-0.04, z:o.z },b.hart ? '#ffd23f' : '#bff4ff',0.75,0.3); } this.effekt.hauch(o,b.hart ? '#ffb02e' : '#bff4ff',1,{ gross:b.hart ? 0.5 : 0.3, add:0.9, leben:b.hart ? 0.34 : 0.22, v:0.05, hoch:0, streu:0.02, a:0.6 }); } }
    const H = this.phase==='play' ? this.players.filter(p=>p.m.human!=null && p.alive) : []; this.ringe.forEach((r,i)=>{ const p = H[i], an = !!b && !!p && this.dran()===p && b.weg_!==p; r.visible = an; if(!an) return; const e = this._ballOrt({ ...b, t:b.T }), re = b.T-b.t, { i:I, a:A } = r.userData; r.position.set(e.x,e.y,e.z); r.quaternion.copy(cam.quaternion); A.scale.setScalar(Math.max(0.36,0.45+Math.max(-0.1,re)*1.5)); const nah = Math.abs(re)<0.1; A.material.color.set(nah ? '#ffe04a' : re<0 ? '#ff5a5a' : '#4fe8c8').multiplyScalar(nah ? 2.2 : 1.6); A.material.opacity = klemm(1.25-re*0.7,0.25,1); I.material.opacity = nah ? 1 : 0.75; });
    const me = this._me(), E = this.dranEl; if(E){ const an = this.phase==='play' && !!me && me.alive && !this.zweiMenschen(); let tx = '', k = ''; if(an){ const rest = this.ziel_(me)-me.a, dran = b && this.dran()===me, bald = this.reihe[me.k&1][0]===me; if(b && rest>0.06 && !me.rennt){ tx = istTouch() ? 'Joystick: Renn!' : 'W halten: Renn!'; k = 'renn'; } else if(dran){ tx = istTouch() ? '<kbd>◀ Links tippen</kbd><kbd>Rechts tippen ▶</kbd>' : '<kbd>◀ Linksklick</kbd><kbd>Rechtsklick ▶</kbd>'; k = b.T-b.t<0.22 ? 'jetzt' : ''; } else if(bald && b && !this.duell) tx = 'Gleich bist du dran'; } E.classList.toggle('hidden',!tx); if(tx && this._dt!==tx) E.innerHTML = this._dt = tx; E.className = 'ru-dran '+k+(tx ? '' : ' hidden'); }
    const d = this.dran(); for(const p of this.players) p.chip.classList.toggle('dran',p===d && p.alive); for(const m of this.tafeln) m.userData.set(String(this.lang),this.duell ? '#ffd23f' : '#4fe8c8',this.duell ? 'Duell' : 'Ballwechsel');
    this.himmel.material.uniforms.uT.value = this.stadt.material.uniforms.uT.value = this.autos.material.uniforms.uT.value = t; this.sw.userData.tick(t); this.fans.userData.tick(t,dt);
  }
  kamera(dt, cam){
    const me = this._me(), hk = cam.aspect<1.3 ? 1.3/cam.aspect : 1; if(me?.geist && !this.zweiMenschen()){ this._kp = null; return false; }
    let A, B; if(!me || this.zweiMenschen() || !me.alive){ A = V(9.8*hk,7.2*hk,0.01); B = V(0,0.9,0); } else { const r = this.reihe[me.k&1][0]===me || this.duell ? 1 : 0, z = this.ziel_(me); this._ka = zu(this._ka ?? me.a,r && z-me.a<1.1 ? z : me.a,4.5,dt); const s = Math.sin(this._ka), c = Math.cos(this._ka); A = V(s*(X+4.9*hk)+me.lx*0.35,4.5+0.7*(hk-1)*3,c*(Z+4.5*hk)); B = V(s*0.7,1.15,c*0.4); }
    this._fov(cam,52); const q = 1-Math.exp(-dt*7); this._kp = (this._kp||A.clone()).lerp(A,q); this._kl = (this._kl||B.clone()).lerp(B,q); cam.position.copy(this._kp); cam.lookAt(this._kl); return true;
  }
}
