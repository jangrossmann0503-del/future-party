// Minispiel „Memory“ (alle gegen alle, 2–8 Spieler, Jans Liste: „Muster merken“): Auf der großen Wand leuchten Felder auf, danach tippt jeder das Muster nach.
// Runde 1: Muster. Runde 2: Reihenfolge. Runde 3: Muster, aber die Wand dreht sich. Alle spielen immer mit, richtig gibt 2 Punkte, der Schnellste 1 extra.
import * as THREE from 'three';
import { klemm, weich, istTouch } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { V, rnd, pick, TAU, schild, neon, stoff, klotz } from './kulisse.js';
import { mische } from './netz.js';
import { weltBau, Sammler, kacheln } from './welt.js';

export const INFO = {
  id:'memory', name:'Memory', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Lichtlabor', akzent:'#7ce0ff', musik:'memory', runden:3,
  regeln:'Merk dir das Muster auf der Wand und tippe es nach. Es werden immer mehr Felder.',
  handy:{ stick:false, t:[] }, springen:false, geist:null, stupsen:false, freieMaus:true, ausscheiden:false, finale:false, kopfgeld:false, tod:-1e9, keinFall:true, zaehlt:true, tafel:'Memory-Punkte', flug:{ r:20, h:9, blick:4 },
  hilfe:'Felder anklicken · oder WASD und Leertaste', rundenText:'Erst Muster, dann Reihenfolge, dann dreht sich die Wand. Alle Punkte zählen zusammen.', eigeneTasten:[['Linksklick','Feld antippen'],['WASD + Leertaste','geht auch'],['Pfeile + Enter','Spieler 2']],
  anleitung:[ { title:'Merken', text:'Ein paar Felder leuchten kurz auf. Präg sie dir ein.' }, { title:'Nachtippen', text:'Tippe genau diese Felder an. Ein falsches Feld, und der Versuch ist vorbei.' }, { title:'Punkte', text:'Richtig gibt 2 Punkte. Wer es als Erster schafft, bekommt 1 extra.' } ],
  css:`.mg.bs.memory .mg-stick,.mg.bs.memory .mg-btn{display:none} .mg.bs .mm{position:absolute;left:26px;top:52%;transform:translateY(-50%);width:min(24vw,330px);text-align:left;padding:16px 22px 20px;border-radius:20px;background:rgba(9,14,44,.88);border:2px solid var(--a);box-shadow:0 0 26px color-mix(in srgb,var(--a) 40%,transparent);overflow:hidden} .mg.bs .mm b{display:block;font:900 clamp(17px,2vw,28px)/1.15 Unbounded,Rubik,sans-serif} .mg.bs .mm span{font-weight:600;font-size:14px;color:#c9e6ff} .mg.bs .mm i{position:absolute;left:0;bottom:0;height:5px;width:100%;transform-origin:left;transform:scaleX(var(--p,1));background:var(--a)} .mg.bs .mm.gut{border-color:#5dffa0;box-shadow:0 0 30px #5dffa088} .mg.bs .mm.weg{border-color:#ff5a6e;box-shadow:0 0 30px #ff5a6e88}
  .mg.bs.memory .mg-banner{top:58%} .mg.bs.memory .mg-status{display:none} @media(max-width:700px){.mg.bs .mm{top:auto;bottom:14px;left:50%;transform:translateX(-50%);width:88vw;text-align:center}}`,
};
const STUFEN_N = 6, GR = 7.4, MITTE = 6.4, WZ = -7, ART = ['muster','reihe','dreh'];
const TITEL = { muster:['Muster','Welche Felder leuchten?'], reihe:['Reihenfolge','Diesmal zählt, welches Feld zuerst kommt'], dreh:['Drehwand','Nach dem Merken dreht sich die Wand'] };

export class PatternMemory extends Schiene {
  constructor(o){ super(o, INFO); this.R = 12; this.L_ = null; this._welt(); }
  mitte(){ return { x:0, y:3, z:-2, r:10 }; }
  _welt(){
    weltBau(this, { farben:['#4fd8ff','#b07bff','#7cffc8'], nebel:'#1c2a6a', himmel:{ oben:'#061038', mitte:'#1c3f8a', glut:'#58e0ff', unten:'#0c1f50', wolken:'#5a8aff', nordlicht:'#6affd8', glutH:6 }, licht:{ oben:'#e6f4ff', unten:'#4a5ac8', hemi:1.6, sonne:'#ffffff', stark:2.1, bereich:17, von:[-8,20,14], gegen1:'#b07bff', gegen2:'#4fd8ff' }, stadt:{ haus:['#0e1c50','#1a1a5a'], dunst:'#24408a' }, fans:{ r:17.5, stufen:3, y:-0.8, bogen:[[0.15,1.35],[1.8,2.99]], licht:'#7cffc8', farbe:'#1f3278' } });
    const S = new Sammler(); S.rohr(0,-1.2,0,13,1.2,'#dfe9ff',13.6,72).rohr(0,-0.02,0,12.4,0.05,'#31459c',12.4,72); S.glut(new THREE.TorusGeometry(13.05,0.09,8,110).rotateX(Math.PI/2),'#7ce0ff'); for(const r of [4,8]) S.glut(new THREE.TorusGeometry(r,0.035,6,80).rotateX(Math.PI/2),'#8aa4ff',new THREE.Matrix4().makeTranslation(0,0.03,0),1.2);
    for(const q of [-1,1]){ S.kiste(q*5.6,0,WZ-0.5,1.3,11.4,1.3,'#e6edff',0.3).neon(q*4.9,6,WZ+0.2,0.1,10.2,0.1,'#7ce0ff'); S.kiste(q*5.6,0,WZ-0.5,2.4,0.8,2.4,'#8fa6ff',0.4); } S.kiste(0,11.2,WZ-0.5,12.8,1,1.5,'#e6edff',0.4).neon(0,11.1,WZ+0.3,10,0.09,0.1,'#b07bff'); this.world.add(S.netz());
    this.wand = new THREE.Group(); this.wand.position.set(0,MITTE,WZ); this.buehne.add(this.wand); const rm = new THREE.Mesh(klotz(GR+0.7,0.6,GR+0.7,0.5).rotateX(Math.PI/2),stoff('#1a2768',{ metalness:0.5 })); rm.position.z = -0.75; rm.castShadow = true; const rand = new THREE.Mesh(new THREE.TorusGeometry((GR+0.6)*0.707,0.07,6,4).rotateZ(Math.PI/4),neon('#7ce0ff',2)); this.randM = rand.material; this.wand.add(rm,rand);
    this.pfeil = new THREE.Mesh(new THREE.ConeGeometry(0.34,0.6,3),neon('#ffd23f',2)); this.pfeil.position.set(0,GR/2+0.75,0); this.wand.add(this.pfeil);
    this.feld = kacheln(25, klotz(1,0.35,1,0.13,0.05).rotateX(Math.PI/2).translate(0,0,-0.18), new THREE.MeshStandardMaterial({ roughness:0.35, metalness:0.05 })); this.feld.material.onBeforeCompile = q=>{ q.fragmentShader = q.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance = diffuseColor.rgb*diffuseColor.rgb*0.42;'); }; this.feld.material.customProgramCacheKey = ()=>'memory'; this.wand.add(this.feld);
    this.flaeche = new THREE.Mesh(new THREE.PlaneGeometry(GR,GR),new THREE.MeshBasicMaterial({ visible:false })); this.wand.add(this.flaeche); this.cursor = [0,1].map(i=>{ const m = new THREE.Mesh(new THREE.TorusGeometry(0.707,0.05,4,4).rotateZ(Math.PI/4),neon(i ? '#ff5fa8' : '#ffd23f',2)); m.visible = false; this.wand.add(m); return m; });
    this.pult = Array.from({ length:8 },()=>{ const g = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(0.95,1.1,0.5,32),stoff('#e8eeff')), r = new THREE.Mesh(new THREE.TorusGeometry(0.96,0.06,8,40).rotateX(Math.PI/2),neon('#ffffff',2)), s = schild(1.7,0.8,'','#7ce0ff',{ hell:0.95 }); a.position.y = 0.25; r.position.y = 0.5; s.position.set(0,4.1,0); a.castShadow = a.receiveShadow = true; g.add(a,r,s); g.userData = { r, s }; this.buehne.add(g); return g; });
  }
  hudBau(H){ const e = document.createElement('div'); e.className = 'mm hidden'; e.innerHTML = '<b></b><span></span><i></i>'; H.extra.append(e); this.mm = { e, b:e.querySelector('b'), s:e.querySelector('span'), i:e.querySelector('i') }; }
  statistik(){ return { richtig:0, erster:0, falsch:0 }; }
  auszeichnungen(){ return [ { title:'Fotografisches Gedächtnis', stat:'richtig', min:3, text:v=>`${v} Muster richtig` }, { title:'Blitzmerker', stat:'erster', min:1, text:v=>`${v}× als Erster fertig` }, { title:'Siebhirn', stat:'falsch', min:3, text:v=>`${v}× danebengetippt` } ]; }
  aufbau(n){ this.art = ART[(this.runde-1)%3]; this.stufe = 0; this.st = 'pause'; this.st_ = 0.9; this.g = 3; this.soll = []; this.dreh_ = this.dz = 0; this.pult.forEach((g,i)=>{ g.visible = i<n; if(i<n){ const a = (i-(n-1)/2); g.position.set(a*Math.min(2.5,15/n),0,1.6+Math.abs(a)*0.35); } }); }
  platz(i){ const q = this.pult[i].position; return { x:q.x, z:q.z, y:0.5, face:Math.PI }; }
  boden(){ return 0.5; }
  bereitgestellt(){ for(const p of this.players){ Object.assign(p,{ n:0, w:[], ok:null, cur:4, bt:0 }); this.pult[p.i].userData.r.material.color.set(p.m.color).multiplyScalar(2); } }
  rundenPunkte(p){ return p.n; }
  rundenHinweis(){ const t = TITEL[ART[(this.runde-1)%3]]; return `${t[0]}: ${t[1]}`; }
  rundeText(w){ return [w.length===1 ? w[0].m.name : 'Gleichstand', `mit ${w[0]?.n ?? 0} Punkten`]; }
  spannung(){ return this.stufe/STUFEN_N; }
  statusText(){ return `${TITEL[this.art][0]} · Aufgabe ${Math.max(1,this.stufe)} von ${STUFEN_N}`; }
  regie(dt){
    this.st_ -= dt; const S = this.stufe;
    if(this.st==='pause' && this.st_<=0){
      if(S>=STUFEN_N){ const m = Math.max(...this.players.map(p=>p.n)); return this.rundeVorbei(this.players.filter(p=>p.n===m)); }
      this.stufe++; this.g = this.stufe<3 ? 3 : this.stufe<5 ? 4 : 5; const N = this.g*this.g, k = this.art==='reihe' ? 2+this.stufe : Math.min(3+this.stufe,9); this.soll = this._muster(k,N); this.st = 'zeig'; this.st_ = this.zeigT = this.art==='reihe' ? k*0.62+0.35 : 1.35+k*0.17; this.dz = this.dreh_ = 0; for(const p of this.players){ p.w = []; p.ok = null; p.cur = N>>1; } this.leucht = -1; this.klang.item(); this._anz = true;
    } else if(this.st==='zeig'){ if(this.art==='reihe'){ const i = Math.floor((this.zeigT-this.st_)/0.62); if(i!==this.leucht && i<this.soll.length){ this.leucht = i; this.klang.ton(440*Math.pow(2,[0,2,4,7,9,12,14,16][i%8]/12),0.3,{ vol:0.12, art:'sine' }); } } if(this.st_<=0){ if(this.art==='dreh'){ this.st = 'dreh'; this.st_ = 0.95; this.dz = pick([1,-1,2]); this.klang.wusch(); } else this._tippen(); } }
    else if(this.st==='dreh'){ if(this.st_<=0) this._tippen(); }
    else if(this.st==='tipp'){ if(this.st_<=0) for(const p of this.players) if(p.ok==null) this._ende_(p,false); if(this.players.every(p=>p.ok!=null)){ this.st = 'loes'; this.st_ = 1.9; const k = this.players.filter(p=>p.ok).length; this.klang[k ? 'gut' : 'schlecht'](); if(k) this.jubel(0.4+k*0.2); } }
    else if(this.st==='loes' && this.st_<=0){ this.st = 'pause'; this.st_ = 0.45; this.dreh_ = this.dz = 0; }
  }
  /** Muster hängen gern zusammen, das lässt sich besser merken als reiner Zufall */
  _muster(k, N){ const g = this.g; if(this.art==='reihe') return mische([...Array(N).keys()]).slice(0,k); const s = [Math.random()*N|0]; while(s.length<k){ let c; if(Math.random()<0.62){ const a = pick(s), [dx,dy] = pick([[1,0],[-1,0],[0,1],[0,-1]]), x = a%g+dx, y = Math.floor(a/g)+dy; if(x<0||y<0||x>=g||y>=g) continue; c = y*g+x; } else c = Math.random()*N|0; if(!s.includes(c)) s.push(c); } return s; }
  _tippen(){ this.st = 'tipp'; const k = this.soll.length; this.st_ = this.tippT = 4+k*0.95; for(const p of this.players){ p.bt = 0.6+this.level.denk*rnd(1.5,4); p.fehl = Math.random()<this.level.fehler*(0.12+this.stufe*0.13+(this.art==='muster' ? 0 : 0.12)) ? 1+(Math.random()*(k-1)|0) : 99; } this.klang.ton(880,0.2,{ art:'square', vol:0.05 }); }
  _ende_(p, ok){ p.ok = ok; if(ok){ const e = !this.players.some(o=>o!==p && o.ok); const plus = e ? 3 : 2; p.n += plus; p.stats.richtig++; if(e) p.stats.erster++; this.stand(p,p.punkte+p.n); this.zahl({ x:p.pos.x, y:3.4, z:p.pos.z },'+'+plus,'#5dffa0'); this.effekt.funken({ x:p.pos.x, y:2, z:p.pos.z },['#5dffa0','#ffffff'],14); p.c.cheer(); if(p.m.human!=null) this.klang.gut(); } else { p.stats.falsch++; if(p.m.human!=null){ this.klang.schlecht(); this.ruettel(0.3); } } }
  // ----- Eingabe -----
  tat(p, w){ if(this.st!=='tipp' || p.ok!=null) return; const c = +w; if(!(c>=0 && c<this.g*this.g) || p.w.includes(c) && this.art!=='reihe') return; const k = p.w.length, gut = this.art==='reihe' ? this.soll[k]===c : this.soll.includes(c); p.w.push(c); if(!gut) return this._ende_(p,false); if(p.m.human!=null) this.klang.ton(520+k*70,0.1,{ vol:0.1 }); if(p.w.length>=this.soll.length) this._ende_(p,true); }
  klick(x, y){ const me = this._me(); if(!me || this.st!=='tipp') return; const t = this.strahl(x,y,[this.flaeche]); if(!t) return; const l = this.wand.worldToLocal(t.point.clone()), g = this.g, c = klemm(Math.floor((l.x/GR+0.5)*g),0,g-1), r = klemm(Math.floor((0.5-l.y/GR)*g),0,g-1); me.maus = true; this.will(me,r*g+c); }
  druck(p, a){ if(this.st!=='tipp') return; p.maus = false; if(a===0) return this.will(p,p.cur); // Cursor bewegt sich so, wie man es auf der gedrehten Wand sieht
    let dx = a===-1 ? -1 : a===1 ? 1 : 0, dy = a===2 ? -1 : a===3 ? 1 : 0; for(let i=0;i<((this.dz%4)+4)%4;i++) [dx,dy] = [-dy,dx]; const g = this.g, x = klemm(p.cur%g+dx,0,g-1), y = klemm(Math.floor(p.cur/g)+dy,0,g-1); p.cur = y*g+x; this.klang.tick(1.4); }
  immer(dt){ if(this.st==='tipp' && this.phase==='play') for(const p of this.players) if(p.bot && p.ok==null){ p.bt -= dt; if(p.bt<=0){ p.bt = (0.35+this.level.denk*1.6)*rnd(0.7,1.5); const k = p.w.length; let c = this.art==='reihe' ? this.soll[k] : this.soll.find(s=>!p.w.includes(s)); if(k>=p.fehl) c = [...Array(this.g*this.g).keys()].find(i=>!this.soll.includes(i)) ?? c; this.tat(p,c); } } }
  zug(p){ p.face = this.phase==='end' ? 0 : Math.PI; p.moving = false; }
  // ----- Anzeige -----
  optik(dt){
    this.weltTick(dt); const me = this._me() || this.players[0], g = this.g, z = GR/g, M = this._M ||= new THREE.Matrix4(), P = this._P ||= V(), Q = this._Q ||= new THREE.Quaternion(), S = this._S ||= V(), c = this._c ||= new THREE.Color(), t = this.t;
    if(this.st==='dreh' || this.dz) this.dreh_ = zu(this.dreh_,this.dz*Math.PI/2,7,dt); else this.dreh_ = zu(this.dreh_,0,9,dt); this.wand.rotation.z = this.dreh_;
    const zwei = this.zweiMenschen(), P1 = this.players.find(p=>p.m.human===1);
    for(let i=0;i<25;i++){ if(i>=g*g){ this.feld.setMatrixAt(i,M.makeScale(0,0,0)); continue; } let f = (i%g+Math.floor(i/g))%2 ? '#3a4fae' : '#4359c0', s = 0.92, vor = 0; const soll = this.soll.includes(i);
      if(this.phase==='play' || this.phase==='end'){ if(this.st==='zeig' && (this.art==='reihe' ? this.soll[this.leucht]===i && (this.zeigT-this.st_)%0.62<0.5 : soll && this.zeigT-this.st_>0.15)){ f = '#8affff'; vor = 0.25; } else if(this.st==='tipp' || this.st==='loes'){ const w = me?.w || [], hat = w.includes(i), hat2 = zwei && P1?.w.includes(i); if(hat){ f = this.soll.includes(i) ? me.m.human==null ? '#5ad8b0' : '#55ff9d' : '#ff3d58'; vor = 0.15; } else if(hat2){ f = soll ? '#ff9ad0' : '#ff3d58'; vor = 0.15; } else if(soll && (this.st==='loes')) f = '#ffd23f'; } } else f = c.setHSL(0.55+0.1*Math.sin(t+i),0.6,0.45+0.12*Math.sin(t*2+i%g+Math.floor(i/g))).getStyle();
      this.feld.setMatrixAt(i,M.compose(P.set((i%g-(g-1)/2)*z,((g-1)/2-Math.floor(i/g))*z,vor),Q.identity(),S.set(z*s,z*s,1))); this.feld.setColorAt(i,c.set(f)); }
    this.feld.instanceMatrix.needsUpdate = this.feld.instanceColor.needsUpdate = true; this.randM.color.set(this.st==='zeig' ? '#8affff' : this.st==='dreh' ? '#ff5fd0' : this.st==='tipp' ? '#ffd23f' : '#7ce0ff').multiplyScalar(2);
    this.cursor.forEach((m,i)=>{ const p = this.players.find(q=>q.m.human===i); m.visible = !!p && this.st==='tipp' && p.ok==null && p.maus===false; if(m.visible){ m.position.set((p.cur%g-(g-1)/2)*z,((g-1)/2-Math.floor(p.cur/g))*z,0.4); m.scale.setScalar(z*0.96); } });
    for(const p of this.players){ const s = this.pult[p.i].userData.s, an = this.st==='tipp' || this.st==='loes'; s.visible = an && this.phase==='play'; if(an) p.ok ? s.userData.set('Richtig','#5dffa0') : p.ok===false ? s.userData.set('Falsch','#ff5a6e') : s.userData.set(`${p.w.length}/${this.soll.length}`,p.m.color); }
    const H = this.mm; if(H){ const an = this.phase==='play' && this.st!=='pause'; H.e.classList.toggle('hidden',!an); if(an){ const k = this.soll.length, r = this.st, T = r==='zeig' ? ['Merken!',this.art==='reihe' ? 'Achte auf die Reihenfolge' : `${k} Felder`] : r==='dreh' ? ['Achtung, Drehung!','Das Muster dreht sich mit'] : r==='tipp' ? me?.ok ? ['Richtig!','Warte auf die anderen'] : me?.ok===false ? ['Falsch!','Warte auf die anderen'] : [`Nachtippen: ${me?.w.length||0} von ${k}`,this.art==='reihe' ? 'In der richtigen Reihenfolge' : this.dz ? 'Auf der gedrehten Wand' : istTouch() ? 'Tippe die Felder an' : 'Klick die Felder an'] : [me?.ok ? 'Richtig!' : 'Das war es',`${this.players.filter(p=>p.ok).length} von ${this.players.length} hatten es`]; if(H.b.textContent!==T[0]) H.b.textContent = T[0]; T[1] = `Aufgabe ${this.stufe}/${STUFEN_N} · `+T[1]; if(H.s.textContent!==T[1]) H.s.textContent = T[1]; H.i.style.setProperty('--p',klemm(this.st_/(r==='zeig' ? this.zeigT : r==='tipp' ? this.tippT : 1.9),0,1).toFixed(3)); H.e.classList.toggle('gut',!!me?.ok && r!=='zeig' && r!=='dreh'); H.e.classList.toggle('weg',me?.ok===false); } }
  }
  kamera(dt, cam){ const h = cam.aspect<1.2 ? 1.25/cam.aspect : 1; this._fov(cam,this.phase==='end' ? 62 : 50); if(this.phase==='end'){ cam.position.lerp(V(0,4.4,-4.6),1-Math.exp(-dt*2.5)); const Lk = this._lk ||= V(0,MITTE,WZ); Lk.lerp(V(0,1.6,3),1-Math.exp(-dt*3)); cam.lookAt(Lk); return true; } this._lk = null; cam.position.set(Math.sin(this.t*0.2)*0.4,6.6,11.6*h); cam.lookAt(0,4.75,WZ); return true; }
}
