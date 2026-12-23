// Power Cores: vier Kristalle, einer je Welt. Es liegt immer höchstens einer auf der Karte; wer daran vorbeikommt, kann ihn kaufen.
// Nach dem Einsammeln vergeht mindestens eine ganze Runde, dann erscheint der nächste in einer anderen Welt. Am Ende gewinnt, wer die meisten hat.
// Form nach Jans Entwurf (powercore-modell.js), dazu ein zweiter Ring, Lichtsäule, Schein auf dem Feld und kleine Kristalle, die um ihre Besitzer kreisen.
import * as THREE from 'three';
import { AREAS } from './board.js';
import { sparks } from './spark.js';

/** Kaufpreis in Sparks */
export const PREIS = 30;
/** So viele Runden bleibt es am Anfang ruhig; bei sehr kurzen Spielen nur eine */
const RUHIG = limit=>limit<8 ? 1 : 2;
/** So viele ganze Runden vergehen nach dem Einsammeln bis zum nächsten */
const PAUSE = limit=>limit>=25 ? 2 : 1;
const ABSTAND_FIGUR = limit=>limit<=12 ? 4 : 6;      // so viele Felder ist der nächste Spieler mindestens entfernt
const ABSTAND_CORE = 26;          // so viele Meter liegt der nächste Core mindestens vom vorigen weg
const HOEHE = 3.75, GROSS = .98;  // Mitte über dem Feld, Größe

/** Reihenfolge wie AREAS: Canyon, Lullaby Valley, Gruselwald, Feuerberg */
export const CORES = [
  { name:'Golden Core',  farbe:'#ffc531', hell:'#fff0a0' },
  { name:'Dream Core',   farbe:'#ff8be6', hell:'#a8f0ff' },
  { name:'Phantom Core', farbe:'#3dffbe', hell:'#d8fff0' },
  { name:'Inferno Core', farbe:'#ff5a2a', hell:'#ffd23f' },
].map((c,i)=>({ ...c, bild:`bilder/cores/core-${i}.webp` }));

const $ = id=>document.getElementById(id);
const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const klemm = k=>Math.max(0,Math.min(1,k)), glatt = k=>{ k = klemm(k); return k*k*(3-2*k); }, raus = k=>1-(1-klemm(k))**3, rein = k=>klemm(k)**3;
const rgb = (f,n=1)=>{ const c = new THREE.Color(f); return [c.r*n,c.g*n,c.b*n]; };

function geometrie({ n, d, i }){
  const roh = s=>{ const b = atob(s), a = new Uint8Array(b.length); for(let k=0;k<b.length;k++) a[k] = b.charCodeAt(k); return a.buffer; };
  const D = roh(d), o = new Int16Array(D,0,n*3), w = new Uint8Array(D,n*9,n*3), P = new Float32Array(n*3), C = new Float32Array(n*3);
  for(let k=0;k<n*3;k++){ P[k] = o[k]/18000; C[k] = (w[k]/255)**2; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(P,3)); g.setAttribute('normal',new THREE.BufferAttribute(new Int8Array(D,n*6,n*3),3,true));
  g.setAttribute('color',new THREE.BufferAttribute(C,3)); g.setAttribute('aGlut',new THREE.BufferAttribute(new Uint8Array(D,n*12,n),1,true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(roh(i)),1)); g.userData.bleibt = true; return g;
}
const zeit = { value:0 };

/** Metall und Kristall: Farben aus dem Modell. Symbole leuchten von selbst, der Kristall hat Randlicht, Pulsschlag und einen wandernden Glanz */
function stoff(kristall, farbe='#fff'){
  const m = new THREE.MeshStandardMaterial({ vertexColors:true, metalness:kristall ? .12 : .5, roughness:kristall ? .16 : .24, envMapIntensity:1.5 }), rand = { value:new THREE.Color(farbe) };
  m.onBeforeCompile = s=>{ s.uniforms.uZeit = zeit; s.uniforms.uRand = rand;
    s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nattribute float aGlut; varying float vGlut; varying vec3 vOrt;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGlut = aGlut; vOrt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vGlut; varying vec3 vOrt; uniform float uZeit; uniform vec3 uRand;')
      .replace('#include <emissivemap_fragment>', kristall ? `{ float r = 1.-abs(dot(normalize(vViewPosition),normal)), puls = .5+.5*sin(uZeit*2.6);
        float glanz = smoothstep(.10,.0,abs(fract((vOrt.x*.5+vOrt.y)*.32-uZeit*.28)-.5));
        totalEmissiveRadiance += diffuseColor.rgb*mix(.30+.14*puls,.95,vGlut)+uRand*(r*r*r*.7*(1.-vGlut)+glanz*.38*(1.-vGlut)); }` : 'totalEmissiveRadiance += diffuseColor.rgb*(.10+.85*vGlut);'); };
  m.customProgramCacheKey = ()=>'core-'+kristall; return m;
}
const licht = (farbe, frag, mehr={})=>new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, uniforms:{ uZeit:zeit, f:{ value:new THREE.Color(farbe) }, an:{ value:1 }, ...mehr },
  vertexShader:'varying vec3 q; varying vec2 u; void main(){ q=position; u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader:'varying vec3 q; varying vec2 u; uniform float uZeit, an; uniform vec3 f; void main(){ '+frag+' }' });

export class PowerCores {
  constructor(spiel){
    this.g = spiel; this.preis = PREIS; this.aktiv = null; this.offen = []; this.wartet = 0; this.letzter = null; this.trophaeen = [];
    spiel.unterwegs.push((ch,feld,rest)=>this._vorbei(ch,feld,rest));
    spiel.wegHinweise.push((ch,id,rest,ziele)=>this._hinweis(ch,id,ziele));
    $('hudCore').addEventListener('click', ()=>{ if(this.aktiv && spiel.runden.meinZug) spiel.waehle(spiel.view==='core' ? 'mine' : 'core'); });
  }
  async lade(){
    if(this.formen) return; const { default:roh } = await import('./powercore-modell.js');
    this.formen = roh.map(c=>({ kristall:geometrie(c.kristall), fassung:geometrie(c.fassung), funken:geometrie(c.funken) }));
    this.metall = stoff(false); this.kristalle = CORES.map(c=>stoff(true,c.hell));
    const F = this.teile = { saeule:new THREE.CylinderGeometry(.62,1.0,30,40,1,true), schein:new THREE.PlaneGeometry(6,6), ring:new THREE.TorusGeometry(1.62,.035,8,96), stein:new THREE.OctahedronGeometry(.13) };
    F.saeule.translate(0,15,0); F.schein.rotateX(-Math.PI/2); Object.values(F).forEach(g=>g.userData.bleibt = true);
    this.ringstoff = CORES.map(c=>new THREE.MeshBasicMaterial({ color:new THREE.Color(c.farbe).lerp(new THREE.Color('#fff'),.25) }));
  }
  /** Ein Power Core zum Hinstellen. Mitte bei 0; schweb = Teile, die sich bewegen */
  baue(welt){
    const F = this.formen[welt], T = this.teile, g = new THREE.Group(), netz = (geo,m)=>{ const x = new THREE.Mesh(geo,m); x.castShadow = true; return x; };
    const kristall = netz(F.kristall,this.kristalle[welt]), fassung = netz(F.fassung,this.metall), funken = new THREE.Mesh(F.funken,this.metall), ring = new THREE.Group(), kern = new THREE.Group();
    ring.add(new THREE.Mesh(T.ring,this.ringstoff[welt])); for(let i=0;i<3;i++){ const s = new THREE.Mesh(T.stein,this.ringstoff[welt]), w = i/3*Math.PI*2; s.position.set(Math.cos(w)*1.62,Math.sin(w)*1.62,0); ring.add(s); }
    kern.add(kristall,fassung,funken,ring); g.add(kern);
    const saeule = new THREE.Mesh(T.saeule, licht(CORES[welt].farbe,'float h=u.y, s=pow(abs(sin(u.x*18.85+uZeit*.5)),3.)*.35+.65, b=.75+.25*sin(h*60.-uZeit*5.); gl_FragColor=vec4(f*an*(1.-h)*(1.-h)*.17*s*b,1.);'));
    const schein = new THREE.Mesh(T.schein, licht(CORES[welt].farbe,'float r=length(q.xz), k=fract(uZeit*.5), w=smoothstep(.16,0.,abs(r-1.4-k*1.5))*(1.-k); gl_FragColor=vec4(f*an*(smoothstep(3.,.4,r)*.42*smoothstep(3.,2.4,r)+w*.8),1.);'));
    saeule.renderOrder = 4; schein.renderOrder = 3; saeule.frustumCulled = false;
    return { welt, g, kern, kristall, fassung, funken, ring, saeule, schein };
  }
  /** Zum Vorladen (game.zeigeAlles) */
  muster(){ const l = CORES.map((_,i)=>this.baue(i)); l.forEach(c=>c.g.scale.setScalar(.01)); return l.flatMap(c=>[c.g,c.saeule,c.schein]); }

  // ---------- Ablauf ----------
  neu(){ this.weg(); const n = this.g.chars.length; this.offen = [0,1,2,3]; this.letzter = null; this.wartet = RUHIG(this.g.rules.rounds)*n; this.anzeige(); }
  weg(){ this._raeume(); this.trophaeen.forEach(t=>t.m.removeFromParent()); this.trophaeen = []; }
  _raeume(){ const a = this.aktiv; this.aktiv = null; if(a) this._ausSzene(a); }
  _ausSzene(c){ [c.g,c.saeule,c.schein].forEach(o=>o.removeFromParent()); c.saeule.material.dispose(); c.schein.material.dispose(); }

  /** Nach jedem Zug. Zählt die ruhigen Züge herunter und lässt dann den nächsten Core erscheinen. false bei Abbruch */
  async zugEnde(){
    this.wartet = Math.max(0, this.wartet-1); let r = true;
    if(!this.aktiv && this.offen.length && this.wartet<=0) r = await this.erscheine(this._platz());
    this.anzeige(); return r;
  }

  /**
   * Feld für den nächsten Core: in einer Welt, die noch keinen hatte, weit weg vom vorigen und nicht direkt vor einer Figur.
   * Je weniger Runden für die restlichen Cores bleiben, desto näher liegt er, damit in kurzen Spielen auch alle vier drankommen.
   */
  _platz(){
    const g = this.g, R = g.runden, wurf = { '2d6':7, d10:5.5 }[g.rules.dice] ?? 3.5, runden = Math.max(1, R.uebrig-1)/this.offen.length-PAUSE(g.rules.rounds);
    const frei = ABSTAND_FIGUR(g.rules.rounds), soll = Math.max(frei+1, Math.min(24, runden*wurf*.7)), besetzt = new Set(g.chars.map(c=>c.feld)); let best = null, wert = Infinity;
    for(const streng of [true,false]){
      for(const f of g.board.spaces){
        if(!this.offen.includes(f.area) || !['plus','minus','boost'].includes(f.type) || f.laden || besetzt.has(f.id)) continue;
        if(streng && Math.min(Math.abs(f.pos.x),Math.abs(f.pos.z))<15) continue;      // nicht gleich vorn an der Brücke, sondern mitten in der Welt
        if(streng && this.letzter && f.pos.distanceTo(this.letzter)<ABSTAND_CORE) continue;
        const nah = Math.min(...g.chars.map(c=>g.wegweiser.vonFigur(c,f.id))); if(streng && nah<frei) continue;
        const w = Math.abs(nah-soll)+Math.random()*4; if(w<wert){ wert = w; best = f; }
      }
      if(best) return best;
    }
    return g.board.spaces.find(f=>this.offen.includes(f.area) && f.type==='plus');
  }

  async erscheine(feld){
    const g = this.g, E = g.ereignisse, welt = feld.area, C = CORES[welt], c = this.aktiv = { ...this.baue(welt), feld, hoch:0, dreh:0, gr:GROSS };
    this.offen = this.offen.filter(w=>w!==welt); this.letzter = feld.pos.clone();
    c.g.position.copy(feld.pos); c.saeule.position.copy(feld.pos); c.schein.position.copy(feld.pos).y += .34; g.scene.add(c.g,c.saeule,c.schein);
    const an = k=>{ c.saeule.material.uniforms.an.value = c.schein.material.uniforms.an.value = k; }; an(0); c.gr = .001;
    $('boardHud').classList.add('zug'); $('wartet').classList.add('weg'); g.zeige('core'); const ziel = feld.pos.clone().setY(feld.pos.y+1.9); E.blickAuf = ()=>ziel;
    const k = E.klang; k.ton(180,1.5,.4,'sine',0,3.4); k.zisch(300,1.6,.5,1.1,0,6);
    let r = await E.warte(.7);
    if(r){ const s = [[523,0],[659,.13],[784,.26],[1046,.39],[1319,.52]]; s.forEach(([f,t])=>k.ton(f,.5,.35,'triangle',t+.5));
      r = await E.fahre(1.5, q=>{ an(Math.min(1,q*2)*(1+Math.sin(q*Math.PI)*1.2)); c.gr = Math.max(.001,GROSS*Math.min(1,q*3)); c.hoch = 17*(1-raus(q)); c.dreh = (1-raus(q))*16; if(Math.random()<.7) E.funkeln.streu(V(feld.pos.x,feld.pos.y+HOEHE+c.hoch,feld.pos.z),2,1.6,.6,[rgb(C.farbe),rgb(C.hell)]); }); }
    c.hoch = 0; c.dreh = 0; c.gr = GROSS; an(1);
    if(r){ k.knall(); k.fanfare(); E._ring(feld.pos.clone().setY(feld.pos.y+.3), C.farbe, 6); E.funkeln.streu(V(feld.pos.x,feld.pos.y+HOEHE,feld.pos.z),46,7,.7,[rgb(C.farbe),rgb(C.hell),[1,1,1]]);
      g.runden.ansage(C.name, `ist im ${AREAS[welt].name} aufgetaucht! Er kostet ${sparks(this.preis)}.`, 'core'); this.anzeige(); r = await E.warte(3); }
    E.blickAuf = null; if(g.active){ $('boardHud').classList.remove('zug'); g.zeige('mine'); } $('wartet').classList.remove('weg'); return r;
  }

  /** Eine Figur kommt am Core vorbei oder landet darauf */
  async _vorbei(ch, feld, rest){
    if(ch.m.isMe) this.anzeige();
    const a = this.aktiv; if(!a || a.feld!==feld) return true;
    const g = this.g, E = g.ereignisse, C = CORES[a.welt], o = g.orbit, weit = o.wantDist, karte = { titel:C.name, bild:C.bild, farbe:C.farbe };
    if(!await g.laeufer.halt(ch)) return false; E._schau(ch, 13);
    let kauft = false, r = true;
    if(ch.muenzen<this.preis){ E.klang.ton(300,.3,.3,'triangle',0,.6); E._karte(ch, null, { ...karte, text:`Kostet ${sparks(this.preis)}. ${ch.m.isMe ? 'Dir' : 'Hier'} fehlen noch ${this.preis-ch.muenzen}.` }); r = await E.warte(ch.m.isMe ? 1.9 : 1.2); E._karteWeg(); }
    else {
      const l = [{ text:`Für ${sparks(this.preis)} kaufen`, klein:`danach hast du noch ${ch.muenzen-this.preis}`, farbe:C.farbe, wert:'ja' }, { text:'Liegen lassen', klein:'einfach weiterlaufen', farbe:'#9fb0d8', wert:'nein' }];
      const w = await E.waehle(ch, null, 'Willst du den Power Core haben?', l, karte, l[0]); if(!w) return false; kauft = w==='ja';
    }
    if(r && kauft) r = await this._kaufe(ch, a, C, karte);
    E.blickAuf = null; o.wantDist = weit; return r;
  }
  async _kaufe(ch, a, C, karte){
    const g = this.g, E = g.ereignisse, k = E.klang, funken = [rgb(C.farbe),rgb(C.hell),[1,1,1]];
    if(!await g.laeufer.muenze(ch, -this.preis)) return false;
    // Von hier an gehört er der Figur, auch wenn das Spiel jetzt unterbrochen wird
    this.aktiv = null; this.wartet = PAUSE(g.rules.rounds)*g.chars.length+1; ch.cores.push(a.welt); this.anzeige();      // +1: der laufende Zug zählt nicht mit
    const fig = ()=>ch.c.root.position, von = a.g.position.clone(); this.fliegt = a; a.frei = true;
    k.ton(260,1.3,.45,'sine',0,4); k.zisch(400,1.3,.5,1,0,5); let s = 0;
    const r = await E.fahre(1.7, q=>{ const p = fig(), ab = glatt((q-.62)/.38); a.dreh = q*q*26; a.gr = Math.max(.001,GROSS*(1+Math.sin(klemm(q/.62)*Math.PI)*.28)*(1-ab*.86));
      a.g.position.set(p.x+Math.sin(q*9)*.5*(1-ab), THREE.MathUtils.lerp(von.y+Math.sin(klemm(q/.62)*Math.PI/2)*.7, p.y+1.2, ab), p.z+Math.cos(q*9)*.5*(1-ab)); a.saeule.material.uniforms.an.value = a.schein.material.uniforms.an.value = 1-rein(q);
      if(q*22>s){ s++; E.funkeln.streu(a.g.position,3,2.4,.5,funken); } });
    this.fliegt = null; this._ausSzene(a); this._trophaee(ch, a.welt); if(!r) return false;
    k.knall(); k.fanfare(); ch.c.cheer(); E._ring(fig().clone(), C.farbe, 5); E._funken(ch, 60, funken);
    g.runden.ansage(ch.m.isMe ? 'Power Core!' : C.name, ch.m.isMe ? `Der ${C.name} gehört dir.` : `gehört jetzt ${ch.m.name}.`, 'core'); return E.warte(2.2);
  }
  /** Kleiner Kristall, der ab jetzt um die Figur kreist */
  _trophaee(ch, welt){ const m = new THREE.Mesh(this.formen[welt].kristall, this.kristalle[welt]); m.scale.setScalar(.001); this.g.scene.add(m); this.trophaeen.push({ m, ch, nr:ch.cores.indexOf(welt), gr:0 }); }

  // ---------- Anzeige ----------
  _hinweis(ch, id, ziele){
    const a = this.aktiv; if(!a) return null; const n = i=>this.g.wegweiser.schritte(ch.feld, i, a.feld.id)+1, hier = n(id), best = Math.min(...ziele.map(n)); if(!isFinite(hier)) return null;
    const e = document.createElement('small'); e.className = 'zumCore'+(hier===best ? ' best' : ''); e.style.backgroundImage = `url(${CORES[a.welt].bild})`; e.textContent = `Power Core: ${hier} ${hier===1 ? 'Feld' : 'Felder'}`; return e;
  }
  anzeige(){
    const el = $('hudCore'), a = this.aktiv, g = this.g, ich = g.chars.find(c=>c.m.isMe) || g.chars[0]; if(!ich) return; const [b,s] = [el.querySelector('b'), el.querySelector('small')], bild = el.querySelector('img');
    el.classList.toggle('da', !!a); el.style.setProperty('--c', a ? CORES[a.welt].farbe : '#8f9ccb');
    if(a){ const n = g.wegweiser.vonFigur(ich, a.feld.id); bild.src = CORES[a.welt].bild; b.textContent = CORES[a.welt].name; s.textContent = `${AREAS[a.welt].name} · ${this.preis} Sparks · ${n ? `noch ${n} ${n===1 ? 'Feld' : 'Felder'}` : 'du bist da'}`; }
    else { bild.src = CORES[this.offen[0] ?? 0].bild; b.textContent = 'Power Cores'; s.textContent = this.offen.length ? `Der nächste erscheint in ${this.wartet} ${this.wartet===1 ? 'Zug' : 'Zügen'}` : 'Alle vier sind vergeben'; }
    el.querySelector('i').innerHTML = CORES.map((c,w)=>{ const wer = g.chars.find(ch=>ch.cores.includes(w)); return `<em style="--f:${wer ? c.farbe : 'transparent'};--w:${wer ? wer.m.color : 'rgba(255,255,255,.35)'}"></em>`; }).join('');
    g.chars.forEach(ch=>{ const u = ch.zeile?.cores; if(u && u.children.length!==ch.cores.length) u.innerHTML = ch.cores.map(w=>`<img src="${CORES[w].bild}" alt="${CORES[w].name}">`).join(''); });
  }

  update(t, dt){
    zeit.value = t; const kam = this.g.kamera.position;
    for(const c of [this.aktiv, this.fliegt]){ if(!c) continue;
      const p = c.g.position; if(!c.frei) p.copy(c.feld.pos).y += HOEHE+c.hoch+Math.sin(t*1.7)*.14;
      c.g.scale.setScalar(c.gr); c.kern.rotation.y = Math.atan2(kam.x-p.x, kam.z-p.z)+Math.sin(t*.9)*.45+c.dreh;      // zeigt sein Symbol immer ungefähr zur Kamera
      c.fassung.rotation.z = Math.sin(t*.6)*.10; c.funken.rotation.z = -t*.35; c.kristall.scale.setScalar(1+Math.sin(t*2.6)*.035); c.ring.rotation.set(t*.9, t*.6, 0);
    }
    for(const x of this.trophaeen){ const R = x.ch.c.root, n = x.ch.cores.length, w = t*1.5+x.nr/n*Math.PI*2; x.gr += (.24-x.gr)*(1-Math.exp(-dt*6)); x.m.visible = R.visible && x.ch.skala==null;
      x.m.position.set(R.position.x+Math.cos(w)*.98, R.position.y+1.15+Math.sin(t*2+x.nr*2)*.1, R.position.z+Math.sin(w)*.98); x.m.rotation.y = -w+t; x.m.scale.setScalar(x.gr); }
  }
}
