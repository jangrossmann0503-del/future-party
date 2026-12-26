// Ereignisfelder: was passiert, wenn eine Figur auf einem Feld landet. Arten, Namen und Verteilung stehen in js/karte/felder.js.
// Neues Ereignis: Eintrag in FELDER, Zeichnung in feldbilder.js und hier eine Methode mit dem Namen der Art. Sie bekommt die Figur und gibt
// false zurück, wenn der Zug abgebrochen wurde. Alles läuft in Spielzeit (`fahre`, `warte`), deshalb hält es mit dem Spiel zusammen an.
import * as THREE from 'three';
import { AREAS, FELDER } from './board.js';
import { feldBild } from './karte/feldbilder.js';
import { bildVon, sparksVon } from './karte/felder.js';
import { BLICK } from './karte/blick.js';
import { fuehrerstand } from './karte/fuehrerstand.js';
import { flieger } from './karte/flieger.js';
import { uhr } from './karte/stoffe.js';
import { sparks } from './spark.js';
import { MINISPIELE } from './minigames/index.js';
import { Slotmaschine } from './slotmaschine.js';

const $ = id=>document.getElementById(id);
const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const { sin, cos, PI, min, max, random } = Math;
const klemm = k=>max(0,min(1,k)), glatt = k=>{ k = klemm(k); return k*k*(3-2*k); }, raus = k=>1-(1-klemm(k))**3, rein = k=>klemm(k)**3;
const zufall = l=>l[(random()*l.length)|0];
const mische = l=>{ l = [...l]; for(let i=l.length-1;i>0;i--){ const j = (random()*(i+1))|0; [l[i],l[j]] = [l[j],l[i]]; } return l; };

/** Minispiele, die zu einer Welt passen (Feld „Weltprüfung“) */
const WELTSPIELE = [['sniperrun','buzzershot','roulette','boxen','nah','parkour','draht','erobern','rad','pilot','hockey'], ['jerusalem','eisscholle','farben','sparkregen','tueren','krone','fussball','huckepack','unterschied','duell'], ['huetchen','glasbruecke','wasfehlt','wand','verstecken','hantel','memory','geister','kanonen','rhythmus','pizza','stapel'], ['lavarun','kartoffel','raketen','autochaos','strecke','rundlauf','schaetzen','dreibein','kochen','sumo','panzer']].map(l=>l.filter(id=>MINISPIELE.some(m=>m.id===id)));      // pausierte Spiele fallen raus
const WELTPRUEFUNG = ['Westernprüfung','Traumprüfung','Geisterprüfung','Feuerprüfung'];
const LAVA_RUNDEN = 1, LAVA_FELDER = 6;      // so viele Runden glüht die Lava nach einem Ausbruch, so viele Felder trifft er
const HOECHSTENS = 2;                       // so viele Ereignisse löst ein Wurf höchstens nacheinander aus
const F = { gold:[[1,.78,.25],[1,.92,.6],[1,.6,.15]], blau:[[.3,.85,1],[.8,.95,1],[.3,.5,1]], gruen:[[.35,1,.55],[.8,1,.6],[.2,.8,.7]], lila:[[.7,.4,1],[1,.6,.95],[.5,.9,1]], glut:[[1,.45,.08],[1,.75,.2],[1,.2,.05]], bunt:[[1,.3,.4],[1,.85,.3],[.3,.9,.5],[.35,.65,1],[.7,.4,1]], rot:[[1,.25,.25],[1,.5,.3]] };
const SCHILD = '<svg viewBox="0 0 24 24" aria-label="Schutzschild"><path d="M12 1.5 21 5v6.5c0 5.5-3.6 9-9 11-5.4-2-9-5.5-9-11V5z" fill="#4fd8ff" stroke="#0b1740" stroke-width="1.8"/><path d="M12 4.5v15c-3.8-1.6-6.3-4.2-6.3-8V6.800z" fill="#c9f6ff"/></svg>';

// Dampflok: Abstand der Kabine hinter der Lokmitte, Toleranz beim Halten in Metern
const KABINE = 1.05;

export class Ereignisse {
  constructor(spiel){
    this.g = spiel; this.laeufe = []; this.dinge = []; this.ringe = []; this.blickAuf = null; this.beutel = []; this.lava = []; this.zuege = 0; this.offen = null; this.schilde = new Map();
    this.slot = new Slotmaschine(); this._tasten();
  }
  get L(){ return this.g.laeufer; }
  /** true, solange ein Ereignis die Kamera führt oder auf eine Wahl wartet: dann ruht das freie Umschauen (js/umschauen.js) */
  get fuehrt(){ return !!(this.blickAuf || this.offen || this.hacken || this.kabine); }
  get felder(){ return this.g.board.spaces; }
  get klang(){ return this.g.buehne.klang; }
  get funkeln(){ return this.L.sparkFlug.funkeln; }

  // ---------- Ablauf ----------
  /** Neues Spiel: Lava weg, Schilde weg */
  neu(){ this.abbruch(); this.lava.forEach(l=>this._kalt(l)); this.lava = []; this.zuege = 0; this.beutel = []; }
  /** Vor jedem Zug: Lava kühlt ab */
  zugBeginn(){ this.zuege++; this.lava = this.lava.filter(l=>{ if(l.bis>=this.zuege) return true; this._kalt(l); return false; }); }
  _kalt({ id, alt }){ if(!this.g.board) return; this.felder[id].type = alt; this.g.board.zeigeFeld(id); }

  /**
   * Löst das Feld aus, auf dem die Figur steht. Rückgabe: null bei Abbruch, sonst { spiel, faktor }, wenn danach ein Minispiel kommt, oder {}.
   * tiefe: das wievielte Ereignis dieses Wurfs. von: Art des Felds, das einen hergebracht hat (Taxi landet am Taxistand: nicht gleich wieder los)
   */
  async loese(ch, tiefe=1, von=null){
    const f = this.felder[ch.feld], art = f.type, A = FELDER[art];
    if(!A || art===von || art==='weiche' || tiefe>HOECHSTENS && !A.sparks) return {};
    if(A.sparks) return await this.sparkfeld(ch, A, art) ? {} : null;
    if(art==='spiel' || art==='bonus' || art==='welt') return this.minispiel(ch, f);
    if(art==='laden') return await this.g.laeden.besuch(ch) ? {} : null;
    this.klang.ergebnis(4); this._ring(this._ort(ch), A.color, 3.2); this._funken(ch, 14, F.gold);
    if(!await this.karte(ch, art, {})) return null;
    const e = await this[art](ch, f); this._aufraeumen(); if(!e) return null;
    if(ch.m.isMe) this.g._standort(ch);
    if(e==='wurf') return { wurf:true };
    return e==='weiter' ? this.loese(ch, tiefe+1, art) : {};
  }

  async sparkfeld(ch, A, art){
    if(A.sparks<0 && ch.schild) return this._schutz(ch);
    if(art==='lava'){ this._ring(this._ort(ch),'#ff5a14',3.4); this._funken(ch,26,F.glut); this.klang.zisch(900,.8,.8,.7,0,.4); }
    return this.L.muenze(ch, sparksVon(art));
  }

  // ---------- Minispiele ----------
  async minispiel(ch, f){
    const art = f.type, bonus = art==='bonus', welt = f.area<0 ? ch.welt : f.area, M = id=>MINISPIELE.find(m=>m.id===id);
    if(!this.beutel.length) this.beutel = mische(MINISPIELE.map(m=>m.id));      // jedes Spiel kommt einmal dran, bevor sich eins wiederholt
    let id; if(art==='welt') id = WELTSPIELE[welt].find(i=>this.beutel.includes(i)) ?? zufall(WELTSPIELE[welt]); else id = this.beutel[this.beutel.length-1];
    this.beutel = this.beutel.filter(i=>i!==id);
    this.klang.fanfare(); this._ring(this._ort(ch), FELDER[art].color, 4); this._funken(ch, 26, bonus ? F.gold : F.lila); ch.c.cheer();
    // Slotmaschine (js/slotmaschine.js): Die Walze bleibt auf dem Spiel stehen, das Bild wächst in den Ladebildschirm
    if(!await this.warte(.5)) return null;
    const da = await this.slot.dreh({ id, auswahl:art==='welt' ? WELTSPIELE[welt] : MINISPIELE.map(m=>m.id), wer:{ name:ch.m.name, ich:ch.m.isMe, farbe:ch.m.color },
      titel:art==='welt' ? WELTPRUEFUNG[welt] : FELDER[art].name, icon:feldBild(art==='welt' ? bildVon(f) : art), farbe:FELDER[art].color, zusatz:bonus ? 'Heute gibt es doppelte Sparks!' : '',
      klang:this.klang, fahre:(s,fn)=>this.fahre(s,fn), warte:s=>this.warte(s) });
    if(!da) return null;
    return { spiel:id, faktor:bonus ? 2 : 1 };
  }

  // ---------- Überall ----------
  async boost(ch){
    this.klang.zisch(500,.5,.7,.8,0,4);
    if(!await this.L.laufe(ch, 4, null, 1.7)) return false; return 'weiter';
  }
  async wuerfel(ch){ ch.c.cheer(); return await this.warte(.3) && 'wurf'; }

  /** zw: mit wem (Tauschlasso), sonst wird gefragt */
  async tausch(ch, f, zw){
    const l = this.g.chars.filter(c=>c!==ch && c.feld!==ch.feld); if(!l.length) return this._hinweis(ch,'tausch','Alle stehen schon bei dir. Glück gehabt!');
    zw ??= await this.waehle(ch, 'tausch', 'Mit wem willst du tauschen?', l.map(c=>({ text:c.m.name, klein:this._wo(c.feld), farbe:c.m.color, wert:c }))); if(!zw) return false;
    const a = ch, b = zw, pa = this._ort(a), pb = this._ort(b);
    this.klang.zisch(400,1.1,.6,1,0,5); [a,b].forEach(c=>this._strahl(this._ort(c), c.m.color));
    const wirbel = (weg,hoehe)=>k=>{ [a,b].forEach(c=>{ const q = weg ? k : 1-k; c.skala = max(.02,glatt(1-q)); c.wirbel = q*q*14; c.c.root.position.y = (c===a ? pa : pb).y+glatt(q)*hoehe; }); };
    if(!await this.fahre(1, wirbel(true,4.5))) return false;
    const m = { feld:a.feld, vorher:a.vorher }, fb = b.feld; this.L.setze(a, fb, b.vorher); this.L.setze(b, m.feld, m.vorher);
    pa.copy(this.L.platz(a, a.feld, pb)); pb.copy(this.L.platz(b, b.feld, pa)); a.c.root.position.copy(pa); b.c.root.position.copy(pb); this._schau(ch, 15);
    if(!await this.warte(.85)) return false;
    [a,b].forEach(c=>this._strahl(this._ort(c), c.m.color)); this.klang.ergebnis(6);
    if(!await this.fahre(.9, wirbel(false,4.5))) return false;
    [a,b].forEach(c=>{ c.skala = null; c.wirbel = 0; }); a.c.root.position.copy(pa); b.c.root.position.copy(pb); this._ring(pa.clone(), a.m.color, 3); a.c.cheer(); b.c.wave(); return this.warte(.6);
  }

  async portal(ch, f){
    const ziel = zufall(this.felder.filter(x=>x.type==='portal' && x!==f)), p = this._ort(ch);
    this.klang.zisch(300,1.2,.8,1.4,0,6); this.klang.ton(200,1.1,.4,'sine',0,4);
    let n = 0; if(!await this.fahre(1.15, k=>{ ch.skala = max(.02,1-rein(k)); ch.wirbel = k*k*22; ch.c.root.position.set(p.x,p.y+sin(k*PI)*.7-rein(k)*.4,p.z); if(k*8>n){ n++; this._ring(p.clone().setY(p.y+.1), n%2 ? '#8a3ff0' : '#5fe9ff', 3.4-n*.28, true); } })) return false;
    this.L.setze(ch, ziel.id, -1); const q = this.L.platz(ch, ziel.id, p); ch.c.root.position.copy(q); this._schau(ch, 15);
    if(!await this.warte(.8)) return false;
    this.klang.zisch(1800,.9,.8,1.2,0,.3); this._ring(q.clone(),'#8a3ff0',3.6); this._funken(ch,30,F.lila);
    if(!await this.fahre(.9, k=>{ ch.skala = max(.02,raus(k)); ch.wirbel = (1-k)*(1-k)*-16; ch.c.root.position.set(q.x,q.y+sin(k*PI)*2.2,q.z); })) return false;
    ch.skala = null; ch.wirbel = 0; ch.c.cheer(); return await this._hinweis(ch,'portal','Willkommen: '+this._wo(ziel.id)) && 'weiter';
  }

  async taxi(ch, f){
    const l = this.felder.filter(x=>x.type==='taxi' && x!==f), ziel = await this.waehle(ch,'taxi','Wohin soll es gehen?', l.map(x=>({ text:this._bruecke(x), klein:'Haltestelle auf der Brücke', farbe:'#ffc21a', wert:x }))); if(!ziel) return false;
    const w = this._taxi(), p = this._ort(ch), seite = this._quer(f,2.6), halt = p.clone().add(seite).setY(p.y-.25), q = this.L.platz(ch, ziel.id, p), halt2 = q.clone().add(this._quer(ziel,2.6)).setY(q.y-.25);
    // Anflug, Landung neben dem Feld
    const ein = halt.clone().addScaledVector(V(halt.x,0,halt.z).normalize(),-34).setY(halt.y+20), kurve1 = new THREE.CatmullRomCurve3([ein, halt.clone().lerp(ein,.35).setY(halt.y+9), halt.clone().setY(halt.y+3), halt]);
    this.g.scene.add(...w.netze); this.dinge.push({ weg:()=>w.netze.forEach(n=>n.removeFromParent()) }); this._schau(ch, 17); this.klang.zisch(260,2,.6,1.2,0,2.4);
    if(!await this.fahre(2.1, k=>w.auf(kurve1, raus(k)))) return false;
    this._ring(halt.clone(),'#ffe27a',3); if(!await this._huepfe(ch, halt.clone().setY(halt.y+1.2), .5, 0)) return false;
    ch.skala = .02; this.klang.ton(520,.1,.3,'square'); this.klang.ton(700,.16,.3,'square',.12); if(!await this.warte(.25)) return false;
    // Flug im hohen Bogen
    const m = halt.clone().lerp(halt2,.5), hoch = 15+halt.distanceTo(halt2)*.05, aus = V(m.x,0,m.z); if(aus.length()<4) aus.set(halt.z,0,-halt.x); aus.normalize().multiplyScalar(14);
    const kurve = new THREE.CatmullRomCurve3([halt, halt.clone().lerp(halt2,.12).setY(halt.y+7), m.add(aus).setY(hoch), halt2.clone().lerp(halt,.12).setY(halt2.y+7), halt2]);
    this.klang.zisch(400,3.2,.55,1,0,2.2); this.blickAuf = ()=>w.ort; this._weite(24,.62);
    if(!await this.fahre(3.6, k=>{ w.auf(kurve, glatt(k)); ch.c.root.position.copy(w.ort); })) return false;
    this.L.setze(ch, ziel.id, -1); ch.c.root.position.copy(halt2).y += 1.2; ch.skala = null; this._ring(halt2.clone(),'#ffe27a',3); this._schau(ch, 15);
    if(!await this._huepfe(ch, q, .55)) return false; ch.c.wave();
    const ab = new THREE.CatmullRomCurve3([halt2, halt2.clone().setY(halt2.y+4), halt2.clone().multiplyScalar(1.2).setY(halt2.y+16), halt2.clone().multiplyScalar(1.7).setY(halt2.y+26)]);
    return this.fahre(1.5, k=>w.auf(ab, rein(k)*.9+k*.1));
  }

  async wunsch(ch){
    // Die Sternschnuppe fällt neben die Figur
    const p = this._ort(ch), s = new THREE.Mesh(this._sternform(), new THREE.MeshStandardMaterial({ color:'#ffc52a', emissive:'#ff9a12', emissiveIntensity:.75, roughness:.3, metalness:.3 })); this._ding(s);
    const von = p.clone().add(V(-16,24,-10)), nach = p.clone().add(V(0,3.5,0)); this.klang.ton(1700,1,.35,'sine',0,.3);
    if(!await this.fahre(1.05, k=>{ s.position.lerpVectors(von,nach,rein(k)*.5+k*.5); s.rotation.set(0,k*9,k*7); this.funkeln.streu(s.position,2,1.2,.6,F.gold); })) return false;
    this.klang.ergebnis(8); this.funkeln.streu(nach,40,6,.7,F.bunt); this._ring(p.clone(),'#ffe27a',4);
    const schwebe = this._dauer(t=>{ s.position.set(p.x,p.y+3.5+sin(t*2.4)*.18,p.z); s.rotation.set(0,t*1.8,0); });
    const w = await this.waehle(ch,'wunsch','Such dir einen Wunsch aus.', [{ text:'6 Sparks', klein:'sofort auf die Hand', farbe:'#ffc531', wert:'geld' }, { text:'Nochmal würfeln', klein:'gleich weiterlaufen', farbe:'#4fb8ff', wert:'wurf' }, { text:'Schutzschild', klein:'hält den nächsten Verlust ab', farbe:'#4fd8ff', wert:'schild' }]);
    schwebe.ende = true; if(!w) return false;
    if(!await this.fahre(.5, k=>{ s.position.set(p.x,p.y+3.5-rein(k)*2.4,p.z); s.scale.setScalar(max(.01,1-rein(k))); })) return false;
    this._funken(ch,24,F.gold);
    if(w==='geld') return this.L.muenze(ch,6); if(w==='schild') return this.gibSchild(ch); return 'wurf';
  }

  // ---------- Goldgräber-Canyon ----------
  async lok(ch, f){
    // Der Zug hält neben dem Feld, man steigt in den Führerstand und wird zum anderen Lokfeld gefahren
    const Z = this.g.board.helfer.zug, ziel = this.felder.find(x=>x.type==='lok' && x!==f), p = this._ort(ch), v = V(), ich = ch.m.isMe;
    const naechster = o=>{ let b = 0, d = 1e9; for(let i=0;i<240;i++){ Z.kurve.getPointAt(i/240,v); const e = Math.hypot(v.x-o.x,v.z-o.z); if(e<d){ d = e; b = i/240; } } return b*Z.L; };
    const fahr = (o,mind)=>{ let d = naechster(o)+KABINE-Z.s; d = ((d%Z.L)+Z.L)%Z.L; return d<mind ? d+Z.L : d; };      // bis die Kabine neben o steht
    const kabine = V(), inKabine = ()=>Z.lok.localToWorld(kabine.set(0,.62,-KABINE));
    this._schau(ch, 19); this._pfeife(); const s0 = Z.s, d0 = fahr(p,18); Z.tempo = 0; let puff = 0;
    const schnauf = s=>{ if(s-puff>2.6){ puff = s; this.klang.zisch(500,.12,.45,.8,0,.6); } };
    if(!await this.fahre(3, k=>{ Z.s = s0+d0*(1-(1-k)**2.4); schnauf(Z.s-s0); })) return false;
    this.klang.zisch(3200,.7,.3,2,0,.5); if(!await this.warte(.2)) return false;
    if(!await this._huepfe(ch, inKabine().clone(), .7, 2.2)) return false; ch.skala = .74;
    const s1 = Z.s, weit = fahr(ziel.pos,14); puff = 0; this._haltestelle(Z, s1+weit);
    if(ich){ if(!await this._dampf(()=>{ this.kabine = { lok:Z.lok, yaw:0, pitch:0, zielYaw:0, zielPitch:0, q:null }; const S = this._stand(); Z.lok.children.forEach(o=>{ o.visible = false; }); Z.rauch = .5; S.g.visible = true; S.hoch(innerWidth<innerHeight); Z.lok.add(S.g); })) return false; }
    else { this.blickAuf = ()=>Z.lok.position; this._weite(20,.7,-2.36); }
    if(!await this._fahrt(ch, Z, s1, weit, inKabine, schnauf)) return false;
    const raus_ = ()=>{ this._ausKabine(); ch.skala = null; ch.richtung = null; ch.c.root.position.copy(inKabine()); this.L.setze(ch, ziel.id, -1); this._schau(ch, 15); this.g.orbitSofort(); };
    if(ich){ if(!await this._dampf(raus_)) return false; } else raus_();
    if(!await this._huepfe(ch, this.L.platz(ch, ziel.id, ch.c.root.position), .75, 2.6)) return false;
    Z.tempo = 1; this._pfeife(); ch.c.wave(); return this.warte(.4);
  }
  /** Die Fahrt: Die Lok fährt von allein, pfeift beim Anfahren und vor der Haltestelle und hält genau. Im Führerstand sieht man zu und schaut sich mit der Maus um. false bei Abbruch. */
  async _fahrt(ch, Z, s1, weit, inKabine, schnauf){
    const ich = ch.m.isMe, el = ich ? this._fahrtAnzeige() : null, stand = ich ? this._stand() : null;
    let v = 0, s = 0, z = 0, dampf = .35, klack = 0, pfiffe = 0, zug = 0;
    const da = await this.fahre(60, (k,dt)=>{
      z += dt; const rest = weit-s, soll = min(7.4, Math.sqrt(max(0,2*2.6*rest))+.12), gas = v<soll-.15 ? 1 : v<soll ? .4 : 0, bremse = v>soll ? min(1,.35+(v-soll)*2) : 0;
      v = min(soll, v+3*(1-v/9.5)*dt); s = min(weit, s+v*dt); Z.s = s1+s; schnauf(s);
      if(s-klack>3.1){ klack = s; this.klang.ton(95,.05,.22,'square'); this.klang.ton(82,.05,.18,'square',.07); }
      if(pfiffe===0 && z>.5 || pfiffe===1 && rest<13){ pfiffe++; zug = .7; this._pfeife(); } zug = max(0,zug-dt); dampf += ((gas ? .82 : .4)-dampf)*min(1,dt*.9);
      stand?.setze({ gas, bremse, pfeife:zug>0 ? 1 : 0, tempo:v/9.5, dampf }, z, dt); if(stand) this.g._beben = max(this.g._beben??0, v*.0009);
      ch.c.root.position.copy(inKabine()); ch.richtung = Z.lok.rotation.y;
      if(el){ el.punkt.style.left = klemm(s/weit)*100+'%'; if(rest<13) el.text.textContent = 'Gleich hält die Lok.'; }
      return weit-s<.03;
    }, true);
    if(!da) return false;
    stand?.setze({ gas:0, bremse:1, pfeife:0, tempo:0, dampf }, z, 1); this.klang.zisch(3200,.9,.4,2,0,.5);
    if(el) el.text.textContent = 'Angekommen!';
    return this.warte(ich ? .8 : .3);
  }
  /** Haltestelle am Gleis: zwei Laternen und ein Schild */
  _haltestelle(Z, s){
    const g = new THREE.Group(), gruen = new THREE.MeshBasicMaterial({ color:'#46ff8e' }), holz = new THREE.MeshStandardMaterial({ color:'#7a4526', roughness:.8 }), a = V(), b = V();
    const ort = (m,o)=>{ const u = ((m/Z.L)%1+1)%1; Z.kurve.getPointAt(u,a); Z.kurve.getPointAt((u+.4/Z.L)%1,b); o.position.copy(a); o.lookAt(b); return o; };
    const tor = ort(s+3.45, new THREE.Group()); g.add(tor);
    for(const x of [-1.5,1.5]){ const pf = new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,3.5,10), holz), l = new THREE.Mesh(new THREE.SphereGeometry(.2,18,12), gruen); pf.position.set(x,1.75,0); l.position.set(x,3.68,0); tor.add(pf,l); }
    const c = document.createElement('canvas'); c.width = 512; c.height = 112; const x = c.getContext('2d'); x.fillStyle = '#17603a'; x.fillRect(0,0,512,112); x.strokeStyle = '#ffe9b0'; x.lineWidth = 8; x.strokeRect(10,10,492,92); x.fillStyle = '#fff6df'; x.font = '900 58px Unbounded, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('HALT',256,60);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sch = new THREE.Mesh(new THREE.BoxGeometry(2.9,.62,.08), [holz,holz,holz,holz,new THREE.MeshStandardMaterial({ map:t, roughness:.7 }),new THREE.MeshStandardMaterial({ map:t, roughness:.7 })]); sch.position.y = 3.2; tor.add(sch);
    return this._ding(g);
  }
  _stand(){ return this._fstand ??= fuehrerstand(); }
  _ausKabine(){ if(!this.kabine) return; const s = this._stand().g; s.visible = false; s.removeFromParent(); this.kabine.lok.children.forEach(o=>{ o.visible = true; }); this.g.board.helfer.zug.rauch = 1; this.kabine = null; this._anzeige?.remove(); this._anzeige = null; }
  /** Dampfwolke über das ganze Bild, dahinter wechselt die Kamera */
  async _dampf(wechsel){
    const d = this._wolke ??= Object.assign(document.createElement('div'),{ id:'dampf' }); $('boardHud').append(d); this.klang.zisch(2400,.8,.5,1.2,0,.4);
    if(!await this.fahre(.32, k=>{ d.style.opacity = k; })) return false; wechsel(); if(!await this.warte(.12)) return false; return this.fahre(.45, k=>{ d.style.opacity = 1-k; });
  }
  /** Anzeige oben im Bild: Strecke bis zur Haltestelle */
  _fahrtAnzeige(){
    const el = this._anzeige = document.createElement('div'); el.id = 'fahrt';
    el.innerHTML = '<b>Dampflok</b><p>Schau dich um, die Lok fährt von allein.</p><div class="gleis"><i></i></div>';
    el.querySelector('i').style.backgroundImage = `url("${feldBild('lok')}")`; $('boardHud').append(el);
    return { text:el.querySelector('p'), punkt:el.querySelector('i') };
  }
  /** Von game.update nach der normalen Kamera gerufen. true = Blick aus dem Führerstand, die eigene Figur ist dann nicht im Bild */
  kamera(c, dt){
    const K = this.kabine; if(!K) return false; const k = 1-Math.exp(-dt*7), Q = this._kq ??= new THREE.Quaternion(), D = this._kd ??= new THREE.Quaternion(), E = this._ke ??= new THREE.Euler(0,0,0,'YXZ');
    K.yaw += (K.zielYaw-K.yaw)*k; K.pitch += (K.zielPitch-K.pitch)*k; K.lok.updateWorldMatrix(true,false); K.lok.getWorldQuaternion(Q);
    if(K.q) K.q.slerp(Q,1-Math.exp(-dt*11)); else K.q = Q.clone();      // Schienenknicke glätten
    const hoch = innerWidth<innerHeight; c.position.copy(K.lok.localToWorld(V(0,hoch ? 2.08 : 2.0,hoch ? -1.7 : -1.42))); c.quaternion.copy(K.q).multiply(D.setFromEuler(E.set((hoch ? -.2 : -.13)+K.pitch,PI+K.yaw,0)));
    const f = hoch ? 78 : 62; if(Math.abs(c.fov-f)>.01){ c.fov = f; c.updateProjectionMatrix(); } return true;
  }
  _pfeife(){ for(const [f,a] of [[740,0],[932,0],[740,.32],[932,.32]]) this.klang.ton(f,a ? .55 : .22,.22,'square',a,.96); }

  async mine(ch, f){
    // Goldbrocken und Spitzhacke neben der Figur
    const p = this._ort(ch), ort = p.clone().add(this._quer(f,1.9,true)); ort.y = max(this.g.board.heightAt(ort.x,ort.z), p.y-.3)+.35;
    const fels = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color:'#ffbe2e', emissive:'#b86a00', emissiveIntensity:.35, roughness:.28, metalness:.55, flatShading:true }), stein = new THREE.MeshStandardMaterial({ color:'#7a5138', roughness:.9, flatShading:true });
    for(const [m,r,x,y,z] of [[stein,.85,0,0,0],[gold,.42,.42,.46,.3],[gold,.34,-.42,.5,.26],[gold,.3,.05,.76,-.1],[gold,.3,-.1,.12,.76],[stein,.5,.7,-.1,-.3]]){ const k = new THREE.Mesh(this._klotz(), m); k.scale.setScalar(r); k.position.set(x,y,z); k.rotation.set(x*3,y*5,z*4); k.castShadow = true; fels.add(k); }
    fels.position.copy(ort); this._ding(fels);
    const hacke = new THREE.Group(), stiel = new THREE.Mesh(new THREE.CylinderGeometry(.055,.07,1.7,10), new THREE.MeshStandardMaterial({ color:'#a5622f', roughness:.7 })), kopf = new THREE.Mesh(new THREE.TorusGeometry(.95,.09,8,20,1.5), new THREE.MeshStandardMaterial({ color:'#c9d4ee', roughness:.25, metalness:.8 })); stiel.position.y = .85; kopf.rotation.z = PI/2-.75; kopf.position.y = .78; stiel.castShadow = kopf.castShadow = true; hacke.add(stiel,kopf);
    const zum = V(ort.x-p.x,0,ort.z-p.z).normalize(); hacke.position.copy(p).addScaledVector(zum,.55).setY(p.y+.75); hacke.rotation.y = Math.atan2(-zum.z,zum.x); this._ding(hacke); const arm = hacke.rotation; arm.order = 'YXZ'; arm.z = .5;
    ch.richtung = Math.atan2(zum.x,zum.z); this._schau(ch, 11);
    let schlaege = 0, schwung = 1; const wert = ()=>min(10, Math.floor(schlaege/3)), ich = ch.m.isMe;
    const el = this._karte(ch,'mine',{ text:ich ? 'Mach dich bereit …' : ch.m.name+' hackt drauflos.' }), balken = document.createElement('div'); balken.className = 'zeit'; balken.innerHTML = '<i></i>'; const zahl = document.createElement('b'); zahl.className = 'gold'; zahl.textContent = '0'; el.append(balken); el.querySelector('div').append(zahl);
    if(!await this.fahre(.7, k=>fels.scale.setScalar(max(.01,raus(k)*(1+sin(k*PI)*.2))))) return false;
    let knopf = null; const hau = ()=>{ if(!this.hacken) return; schlaege++; schwung = 0; zahl.textContent = wert(); this.klang.klack(.6); this.klang.ton(1300+random()*500,.16,.3,'triangle'); this.funkeln.streu(V(ort.x,ort.y+.7,ort.z),7,3.4,.45,F.gold); if(schlaege%3===0 && schlaege<=30) this.klang.ton(988,.3,.3,'square'); };
    if(ich){ knopf = document.createElement('button'); knopf.type = 'button'; knopf.className = 'hau'; knopf.textContent = 'Hacken!'; knopf.addEventListener('pointerdown',e=>{ e.preventDefault(); e.stopPropagation(); hau(); }); el.append(knopf); el.querySelector('span').textContent = 'Schnell klicken oder die Leertaste hämmern!'; }
    this.hacken = ich ? hau : ()=>{}; const bot = 9+random()*13; let n = 0;
    const da = await this.fahre(5, k=>{ balken.firstChild.style.width = (1-k)*100+'%'; if(!ich) while(n<bot*k){ n++; hau(); } schwung = min(1,schwung+.16); arm.z = .5-sin(schwung*PI)*1.25; const s = 1+sin(schwung*PI)*.07; fels.scale.set(s,2-s,s); });
    this.hacken = null; knopf?.remove(); balken.remove(); if(!da) return false;
    const n2 = max(1,wert()); el.querySelector('span').textContent = `${sparks(n2)} aus dem Fels geholt!`; this.klang.fanfare(); this.funkeln.streu(V(ort.x,ort.y+.6,ort.z),46,7,.7,F.gold); ch.richtung = null;
    if(!await this.fahre(.35, k=>{ fels.scale.setScalar(max(.01,1-k)); hacke.scale.setScalar(max(.01,1-k)); })) return false;
    const r = await this.L.muenze(ch, n2); this._karteWeg(); return r;
  }

  // ---------- Lullaby Valley ----------
  async ballon(ch, f){
    // zwei Landeplätze in der eigenen Welt, weit genug weg und auf verschiedenen Feldarten
    const l = mische(this.felder.filter(x=>x.area===f.area && FELDER[x.type] && !['minus','weiche','ballon','lava'].includes(x.type) && x.pos.distanceTo(f.pos)>22)), a = l[0], b = l.find(x=>x.type!==a.type) ?? l[1];
    const ziel = await this.waehle(ch,'ballon','Wo willst du landen?', [a,b].map(x=>({ text:FELDER[x.type].name, klein:this._naehe(x), bild:bildVon(x), farbe:FELDER[x.type].color, wert:x }))); if(!ziel) return false;
    const B = this.g.board.helfer.ballon, p = this._ort(ch), q = this.L.platz(ch, ziel.id, p), korb = V(); this._schau(ch, 24, .5);
    B.ort.copy(p).setY(p.y+12); if(!await this.fahre(2, k=>{ B.an = glatt(k); B.ort.y = p.y+12-glatt(k)*11.9; })) return false;
    this.klang.zisch(300,.8,.5,1,0,.6); if(!await this._huepfe(ch, p.clone().setY(p.y+.35), .5)) return false; ch.c.wave(); this.klang.zisch(700,1.6,.6,.8);
    this.blickAuf = ()=>korb.copy(B.obj.position).setY(B.obj.position.y+3); this._weite(25,.5);
    const lang = p.distanceTo(q); if(!await this.fahre(3.2+lang*.03, k=>{ const e = glatt(k); B.ort.lerpVectors(p,q,e).y += sin(k*PI)**.8*11+.1; ch.c.root.position.copy(B.obj.position).y += .3; })) return false;
    this.L.setze(ch, ziel.id, -1); this._ring(q.clone(),'#ff9fd0',3.4); if(!await this._huepfe(ch, q, .4)) return false; ch.c.cheer();
    if(!await this.fahre(1.9, k=>{ B.ort.copy(q).y += .1+rein(k)*14; B.an = 1-glatt((k-.45)/.55); })) return false; B.an = 0; return 'weiter';
  }

  async regenbogen(ch){
    const z = this._voraus(ch,7), p = this._ort(ch), q = this.L.platz(ch, z.id, p), m = p.clone().lerp(q,.5), hoch = 5+p.distanceTo(q)*.32; m.y = max(p.y,q.y)+hoch*2;
    const kurve = new THREE.QuadraticBezierCurve3(p.clone().setY(p.y-.2), m, q.clone().setY(q.y-.2)), N = 72, P = [], C = [], I = [], c = new THREE.Color(), quer = V(q.z-p.z,0,p.x-q.x).normalize(), v = V();
    ['#ff3b5c','#ff9226','#ffdc3a','#2fd07a','#2f9bff','#9a4dff'].forEach((f,j)=>{ c.set(f); const o = P.length/3; for(let i=0;i<=N;i++){ kurve.getPoint(i/N,v); for(const w of [j,j+1]){ const x = (w-3)*.42; P.push(v.x+quer.x*x, v.y, v.z+quer.z*x); C.push(c.r,c.g,c.b); } } for(let i=0;i<N;i++){ const a = o+i*2; I.push([i,[a,a+1,a+2,a+2,a+1,a+3]]); } });
    I.sort((a,b)=>a[0]-b[0]); const g = new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setAttribute('color',new THREE.Float32BufferAttribute(C,3)); g.setIndex(I.flatMap(x=>x[1])); g.setDrawRange(0,0);
    const mat = new THREE.MeshBasicMaterial({ vertexColors:true, transparent:true, opacity:.92, side:THREE.DoubleSide }), bogen = new THREE.Mesh(g,mat); bogen.frustumCulled = false; this._ding(bogen); this._schau(ch, 22, .5);
    let ton = 0; if(!await this.fahre(1.3, k=>{ g.setDrawRange(0,Math.ceil(glatt(k)*N)*36); if(k*8>ton) this.klang.ton(523*2**([0,2,4,5,7,9,11,12][ton++%8]/12),.35,.3,'triangle'); kurve.getPoint(glatt(k),v); this.funkeln.streu(v,2,2,.5,F.bunt); })) return false;
    ch.richtung = Math.atan2(q.x-p.x,q.z-p.z); ch.c.cheer(); this.blickAuf = ()=>ch.c.root.position; this.klang.ton(1500,1.7,.3,'sine',0,.4);
    if(!await this.fahre(2.1, k=>{ kurve.getPoint(rein(k)*.35+k*.65,v); ch.c.root.position.copy(v).y += .12; ch.wirbel = sin(k*PI*4)*.5; if(random()<.5) this.funkeln.streu(v,1,2,.5,F.bunt); })) return false;
    ch.wirbel = 0; ch.richtung = null; ch.c.root.position.copy(q); this.L.setze(ch, z.id, z.vorher); this._ring(q.clone(),'#ff9fd0',3.4); this._schau(ch, 15); this.klang.ergebnis(6);
    return await this.fahre(.7, k=>{ mat.opacity = .92*(1-k); }) && 'weiter';
  }

  // ---------- Gruselwald ----------
  async geist(ch){
    const andere = this.g.chars.filter(c=>c!==ch), reich = max(0,...andere.map(c=>c.muenzen)); if(!reich) return this._hinweis(ch,'geist','Keiner hat Sparks. Der Geist zieht beleidigt ab.');
    const opfer = zufall(andere.filter(c=>c.muenzen===reich)), n = min(4,opfer.muenzen), p = this._ort(ch), q = this._ort(opfer);
    const G = this.g.board.helfer.geister.reduce((a,b)=>a.obj.position.distanceTo(p)<b.obj.position.distanceTo(p) ? a : b);
    const huh = ()=>{ this.klang.ton(520,.9,.3,'sine',0,.62); this.klang.ton(523,.9,.2,'triangle',.03,.6); };
    const kreise = (m,k,r=1.7)=>{ const w = k*PI*2; G.ort.set(m.x+cos(w)*r, m.y+.9+sin(k*PI*3)*.25, m.z+sin(w)*r); G.dreh = -w; };
    huh(); this._schau(ch,15); kreise(p,0); if(!await this.fahre(1.4, k=>{ G.an = glatt(k); })) return false; G.an = 1;
    if(!await this.fahre(1.1, k=>kreise(p,k))) return false;
    // hinüber zum reichsten Mitspieler
    const s = G.ort.clone(), z = q.clone().add(V(1.7,.9,0)), dist = s.distanceTo(z); this.blickAuf = ()=>G.ort; this._weite(17,.55); G.dreh = Math.atan2(z.x-s.x,z.z-s.z); this.klang.zisch(500,1.4,.4,2,0,1.8);
    if(!await this.fahre(1+dist*.016, k=>{ G.ort.lerpVectors(s,z,glatt(k)).y += sin(k*PI)*min(16,dist*.3); })) return false;
    this._schau(opfer,14); huh(); if(!await this.fahre(1, k=>kreise(q,k))) return false;
    let beute = n; if(opfer.schild){ beute = 0; if(!await this._schutz(opfer)) return false; }
    else { opfer.c.wave(); if(!await this.L.muenze(opfer,-n,false,true)) return false; }
    if(opfer.m.isMe) await this.warte(.2);
    // zurück mit der Beute
    const zz = p.clone().add(V(1.7,.9,0)); s.copy(G.ort); G.dreh = Math.atan2(zz.x-s.x,zz.z-s.z); this.blickAuf = ()=>G.ort;
    if(!await this.fahre(.9+dist*.013, k=>{ G.ort.lerpVectors(s,zz,glatt(k)).y += sin(k*PI)*min(16,dist*.3); if(beute && random()<.4) this.funkeln.streu(G.ort,1,1,.5,F.gold); })) return false;
    this._schau(ch,14); const text = beute ? `${sparks(beute)} von ${opfer.m.name}. Danke, Geist!` : `${opfer.m.name} hatte einen Schutzschild.`;
    if(beute && !await this.L.muenze(ch,beute)) return false; if(!await this._hinweis(ch,'geist',text)) return false;
    const r = this.fahre(1.6, k=>{ G.an = 1-glatt(k); G.ort.y += .03; }); if(!await r) return false; G.an = 0; G.dreh = null; return true;
  }

  async kessel(ch, f){
    const trank = zufall(['gold','gold','pech','schild','wurf']), T = { gold:['#ffd23f',F.gold,'Goldtrank! 6 Sparks für dich.'], pech:['#ff4a4a',F.rot,'Igitt, Krötenschleim! Du verlierst 3 Sparks.'], schild:['#4fd8ff',F.blau,'Schutztrank! Ein Schild hält den nächsten Verlust ab.'], wurf:['#c07aff',F.lila,'Wirbeltrank! Du darfst nochmal würfeln.'] }[trank];
    const p = this._ort(ch), ort = p.clone().add(this._quer(f,2.1,true)); ort.y = max(this.g.board.heightAt(ort.x,ort.z), p.y-.4);
    const K = new THREE.Group(), eisen = new THREE.MeshStandardMaterial({ color:'#2c3058', roughness:.38, metalness:.55, side:THREE.DoubleSide }), saft = new THREE.MeshStandardMaterial({ color:'#5fe06a', emissive:'#3fd05a', emissiveIntensity:.8, roughness:.25 });
    const topf = new THREE.Mesh(new THREE.LatheGeometry([[.05,.18],[.5,.22],[.86,.55],[.92,.95],[.74,1.32],[.7,1.4],[.86,1.48],[.86,1.56],[.66,1.54],[.64,1.36]].map(([x,y])=>new THREE.Vector2(x,y)),40), eisen), brei = new THREE.Mesh(new THREE.CircleGeometry(.67,32), saft); brei.rotation.x = -PI/2; brei.position.y = 1.42; topf.castShadow = true; K.add(topf,brei);
    for(let i=0;i<3;i++){ const b = new THREE.Mesh(new THREE.ConeGeometry(.12,.4,8), eisen); b.position.set(cos(i*2.1)*.55,.16,sin(i*2.1)*.55); b.rotation.x = PI; K.add(b); }
    const blasen = Array.from({ length:7 },(_,i)=>{ const b = new THREE.Mesh(this._kugel(), saft); K.add(b); return { b, z:i/7, x:cos(i*2.4)*.4, y:sin(i*2.4)*.4, r:.07+i%3*.05 }; });
    K.position.copy(ort); this._ding(K); this._schau(ch,12); let alt = 0; const farbe = new THREE.Color(T[0]), vor = saft.color.clone();
    const koch = this._dauer(t=>blasen.forEach(o=>{ const k = (t*.9+o.z)%1; o.b.position.set(o.x,1.42+k*.75,o.y); o.b.scale.setScalar(o.r*sin(min(1,k*1.2)*PI)+.001); }));
    if(!await this.fahre(.6, k=>K.scale.setScalar(max(.01,raus(k)*(1+sin(k*PI)*.15))))) return false;
    if(!await this.fahre(1.7, k=>{ saft.color.copy(vor).lerp(farbe,glatt(k*1.3-.3)); saft.emissive.copy(saft.color); K.rotation.z = sin(k*46)*.03*k; if(k*9>alt){ alt++; this.klang.ton(140+random()*160,.12,.4,'sine',0,1.9); this.funkeln.streu(V(ort.x,ort.y+1.7,ort.z),3,1.8,.4,T[1]); } })) return false;
    this.klang.knall(); this.funkeln.streu(V(ort.x,ort.y+1.8,ort.z),50,7,.8,T[1]); this._ring(p.clone(),T[0],4); this._karte(ch,'kessel',{ text:T[2] }); trank==='pech' ? ch.c.wave() : ch.c.cheer();
    if(!await this.warte(1.1)) return false; const sch = this.fahre(.5, k=>K.scale.setScalar(max(.01,1-rein(k)))); if(!await sch) return false; koch.ende = true;
    let r = true; if(trank==='gold') r = await this.L.muenze(ch,6); if(trank==='pech') r = ch.schild ? await this._schutz(ch) : await this.L.muenze(ch,-3); if(trank==='schild') r = await this.gibSchild(ch); this._karteWeg();
    return r && (trank==='wurf' ? 'wurf' : true);
  }

  // ---------- Feuerberg ----------
  async drache(ch){
    const z = this._voraus(ch,8), D = this.g.board.helfer.drache, p = this._ort(ch), q = this.L.platz(ch, z.id, p), HANG = 3.1, haengt = V();
    this._bruell(); this._schau(ch,24,.42); const ueber = p.clone().setY(p.y+HANG), fern = V(p.x-35,0,p.z+55).normalize();
    // kommt vom Vulkan, sinkt über die Figur
    D.ort.copy(ueber).setY(ueber.y+7); if(!await this.fahre(2.5, k=>{ D.an = glatt(k); })) return false; D.an = 1;
    if(!await this.fahre(.8, k=>{ D.ort.y = ueber.y+7-glatt(k)*7; if(k>.5) this.funkeln.streu(p,1,4,.4,F.glut); })) return false;
    this.klang.zisch(260,.5,.8,.7); this.klang.klack(1); ch.c.cheer(); this._ring(p.clone(),'#ff7a3d',3.4);
    const hoch = 9+p.distanceTo(q)*.18, m = p.clone().lerp(q,.5).addScaledVector(fern,6), kurve = new THREE.CatmullRomCurve3([ueber, ueber.clone().lerp(m,.3).setY(p.y+hoch*.8), m.setY(max(p.y,q.y)+hoch), q.clone().lerp(m,.3).setY(q.y+hoch*.7), q.clone().setY(q.y+HANG)]);
    this.blickAuf = ()=>haengt.copy(ch.c.root.position).setY(ch.c.root.position.y+1.5); this._weite(23,.46); let schlag = 0;
    if(!await this.fahre(4, k=>{ kurve.getPoint(glatt(k),D.ort); ch.c.root.position.copy(D.ort).y -= HANG; ch.wirbel = sin(k*9)*.25; if(k*6>schlag){ schlag++; this.klang.zisch(170,.4,.7,.8,0,2); } })) return false;
    ch.wirbel = 0; ch.c.root.position.copy(q); this.L.setze(ch, z.id, z.vorher); this._ring(q.clone(),'#ff7a3d',3.6); this.klang.klack(1); ch.c.wave(); this._bruell();
    if(!await this.fahre(1.1, k=>{ D.ort.copy(q).y += HANG+rein(k)*9; D.ort.addScaledVector(fern,-rein(k)*5); })) return false;
    this._heim(D,2.6); this._schau(ch,15); return await this.warte(.4) && 'weiter';
  }
  _bruell(){ this.klang.ton(95,1.1,.9,'sawtooth',0,.55); this.klang.zisch(420,1.1,.9,.6,0,.45); }

  async vulkan(ch, f){
    const besetzt = new Set(this.g.chars.map(c=>c.feld)), l = mische(this.felder.filter(x=>x.area===3 && ['plus','boost','minus','spiel'].includes(x.type) && !besetzt.has(x.id))).slice(0,LAVA_FELDER), [kx,ky,kz] = this.g.board.helfer.krater, krater = V(kx,ky+1,kz);
    // Kamera zeigt den Berg, er bebt und spuckt
    const bebt = this._dauer(t=>{ this.g._beben = .10; }); this.blickAuf = ()=>V(36,6,-42); this._weite(48,.42,0); this.klang.ton(48,2.4,1.3,'sawtooth',0,.8); this.klang.zisch(120,2.4,1.1,.6,0,2);
    if(!await this.fahre(1.7, k=>{ if(random()<.3+k) this.funkeln.streu(krater,2,9,1.6,F.glut); })) return false;
    this.klang.knall(); this.funkeln.streu(krater,60,18,2.2,F.glut); this._ring(krater.clone(),'#ff7a1a',9);
    const stoff = new THREE.MeshStandardMaterial({ color:'#4a2a26', emissive:'#ff3a04', emissiveIntensity:.42, roughness:.9, flatShading:true }), steine = l.map((x,i)=>{ const s = new THREE.Mesh(this._klotz(), stoff); s.scale.setScalar(.95); s.visible = false; this._ding(s); return { s, x, ab:i*.16, da:false, hoch:14+random()*8 }; });
    const flug = 1.7, ganz = flug+steine.length*.16; let zeit = 0;
    const gut = await this.fahre(ganz, (k,dt)=>{ zeit = k*ganz; steine.forEach(e=>{ const u = (zeit-e.ab)/flug; if(u<0 || e.da) return; e.s.visible = true; const w = min(1,u); e.s.position.lerpVectors(krater,e.x.pos,w).y += sin(w*PI)*e.hoch; e.s.rotation.set(zeit*5+e.ab,zeit*4,0); this.funkeln.streu(e.s.position,1,1.4,1.1,F.glut);
      if(u>=1){ e.da = true; e.s.visible = false; this._lava(e.x); this._ring(e.x.pos.clone().setY(e.x.pos.y+.3),'#ff6a1a',4.4); this.funkeln.streu(e.x.pos,16,7,1,F.glut); this.klang.ton(80,.4,1,'sine',0,.4); this.klang.zisch(700,.4,.8,.6,0,.4); } }); });
    bebt.ende = true; steine.forEach(e=>{ if(!e.da && gut) this._lava(e.x); }); if(!gut) return false;
    if(!await this._hinweis(ch,'lava',`${l.length} Felder glühen, bis alle wieder dran waren. Wer darauf landet, verliert ${sparks(4)}.`, 2, 'Lava auf dem Weg!')) return false; this._schau(ch,15); return this.warte(.5);
  }
  _lava(f){ if(this.lava.some(l=>l.id===f.id)) return; this.lava.push({ id:f.id, alt:f.type, bis:this.zuege+LAVA_RUNDEN*this.g.chars.length }); f.type = 'lava'; this.g.board.zeigeFeld(f.id,'lava'); }

  // ---------- Schutzschild ----------
  async gibSchild(ch){ ch.schild = true; this._schildBild(ch); this.klang.ton(520,.5,.35,'triangle',0,2); this._funken(ch,24,F.blau); this._ring(this._ort(ch),'#4fd8ff',3); ch.c.cheer(); return this.warte(.9); }
  async _schutz(ch){ this.klang.ton(1400,.5,.4,'triangle',0,.5); this.klang.zisch(3000,.4,.4,2); this._funken(ch,40,F.blau); this._ring(this._ort(ch),'#4fd8ff',4.4); ch.schild = false; this._schildBild(ch); return this._hinweis(ch,null,'Der Schutzschild hat den Verlust abgehalten!',1.3); }
  _schildBild(ch){
    const alt = ch.tag.querySelector('.schild'); if(ch.schild && !alt){ const s = document.createElement('span'); s.className = 'schild'; s.innerHTML = SCHILD; ch.tag.append(s); } else if(!ch.schild) alt?.remove();
    let b = this.schilde.get(ch); if(ch.schild && !b){ b = new THREE.Mesh(this._kugel(), this._blase()); b.scale.set(1.15,1.35,1.15); b.position.y = 1.05; b.renderOrder = 5; ch.c.root.add(b); this.schilde.set(ch,b); } else if(!ch.schild && b){ b.removeFromParent(); this.schilde.delete(ch); }
  }

  // ---------- Hilfen: Orte und Kamera ----------
  _ort(ch){ return ch.c.root.position.clone(); }
  _wo(id){ const f = this.felder[id]; return f.area>=0 ? AREAS[f.area].name : f.type==='kompass' ? 'Himmelskompass' : 'Brücke'; }
  _naehe(x){ const l = [['beim Teich',-35.5,38],['beim Riesenrad',-67,18.5],['beim Karussell',-49.5,37],['bei der Windmühle',-42,25],['beim Startplatz',-48,49.5],['beim Portal',-15.4,15.4],['an der Brücke',-9,36],['an der Brücke',-36,9]]; return l.reduce((a,b)=>Math.hypot(a[1]-x.pos.x,a[2]-x.pos.z)<Math.hypot(b[1]-x.pos.x,b[2]-x.pos.z) ? a : b)[0]; }
  _bruecke(x){ return Math.abs(x.pos.x)<9 ? (x.pos.z>0 ? 'Canyon und Lullaby Valley' : 'Gruselwald und Feuerberg') : x.pos.x<0 ? 'Lullaby Valley und Gruselwald' : 'Feuerberg und Canyon'; }
  /** Feld n Schritte weiter; an Gabelungen zufällig, nie zurück */
  _voraus(ch, n){ let vor = ch.vorher, i = ch.feld; while(n--){ let l = this.felder[i].next.filter(x=>x!==vor); if(!l.length) l = this.felder[i].next; const z = zufall(l); vor = i; i = z; } return { id:i, vorher:vor }; }
  /** Versatz quer zum Weg. vorn: zur Kamera hin gesehen neben der Figur */
  _quer(f, weit, vorn){ if(vorn){ const y = this.g.orbit.wantYaw+PI/2-.25; return V(sin(y)*weit,0,cos(y)*weit); } const a = this.felder[f.next[0]].pos, b = this.felder[f.next[1] ?? f.next[0]].pos, r = V(b.z-a.z,0,a.x-b.x).normalize().multiplyScalar(weit); return r; }
  /** Kamera auf eine Figur. Nah dran gilt der geprüfte Blick des Felds (blick.js), weiter weg geht sie höher über Bäume und Dächer */
  _schau(ch, dist=15, pitch=.55){ this.blickAuf = ()=>ch.c.root.position; const f = BLICK[ch.feld], b = f && this.felder[ch.feld].pos.distanceTo(ch.c.root.position)<4 ? { yaw:f[0], pitch:max(pitch,f[1]+max(0,dist-15)*.03) } : this.L.blick(this._ort(ch), pitch, dist); this._weite(dist, b.pitch, b.yaw); }
  _weite(dist, pitch, yaw){ const o = this.g.orbit; o.wantDist = dist*(innerWidth<innerHeight ? 1.35 : 1); if(pitch!=null) o.wantPitch = pitch; if(yaw!=null) o.wantYaw = o.yaw+Math.atan2(sin(yaw-o.yaw),cos(yaw-o.yaw)); }
  async _huepfe(ch, nach, dauer=.5, hoch=1.6){ const von = this._ort(ch), d = V().subVectors(nach,von); if(Math.hypot(d.x,d.z)>.3) ch.richtung = Math.atan2(d.x,d.z); this.klang.ton(392,.2,.32,'triangle',0,1.6); const r = await this.fahre(dauer, k=>{ ch.c.root.position.lerpVectors(von,nach,k).y += sin(k*PI)*hoch; }); ch.richtung = null; if(r) this.klang.ton(300,.1,.3,'triangle',0,.6); return r; }

  // ---------- Hilfen: Zeit ----------
  /** Ruft fn(k 0–1, dt) in jedem Bild auf, dauer in Sekunden. false bei Abbruch */
  /** bis: endet schon vorher, sobald fn true zurückgibt */
  fahre(dauer, fn, bis=false){ return new Promise(ok=>{ this.laeufe.push({ t:0, dauer, fn, bis, ok }); }); }
  warte(s){ return this.fahre(s, ()=>{}); }
  /** Läuft nebenher, bis .ende gesetzt wird oder das Ereignis vorbei ist */
  _dauer(fn){ const d = { fn, ende:false, t:0 }; (this.nebenher ||= []).push(d); return d; }
  /** Drachen auf seine Runde zurückschicken, ohne darauf zu warten */
  _heim(ruf, s){ this.heim = { ruf, t:0, s }; }

  update(t, dt){
    if(!this.g.board) return;
    this.laeufe = this.laeufe.filter(l=>{ l.t += dt; const k = min(1,l.t/l.dauer); const fertig = l.fn(k,dt); if(k<1 && !(l.bis && fertig)) return true; l.ok(true); return false; });
    this.nebenher = (this.nebenher ?? []).filter(d=>{ if(d.ende) return false; d.t += dt; d.fn(d.t); return true; });
    if(this.heim){ const h = this.heim; h.t += dt; h.ruf.an = 1-glatt(h.t/h.s); if(h.t>=h.s){ h.ruf.an = 0; this.heim = null; } }
    if(this.blickAuf){ const p = this.blickAuf(); this.g.orbit.wantTarget.set(p.x,p.y+1.1,p.z); }
    this.ringe = this.ringe.filter(r=>{ r.t += dt; const k = r.t/.75; if(k>=1){ r.m.visible = false; return false; } const g = r.innen ? 1-raus(k) : raus(k); r.m.scale.setScalar(max(.05,g*r.gr)); r.m.material.opacity = (r.innen ? sin(k*PI) : 1-k)*.85; return true; });
    this.schilde.forEach(b=>{ b.material.uniforms.z.value = t; });
  }
  /** Laufendes Ereignis sofort beenden (Lobby, Menü): alles zurück an seinen Platz */
  abbruch(){
    const l = this.laeufe; this.laeufe = []; this._karteWeg(); this.slot.abbruch(); const w = this.offen; this.offen = null; this.hacken = null;
    this._aufraeumen(); l.forEach(x=>x.ok(false)); w?.(null);
    this.g.chars?.forEach(ch=>{ ch.skala = null; ch.wirbel = 0; ch.richtung = null; });
    if(l.length || w) this.g.chars?.forEach(ch=>{ if(ch.vorher>=0 || this.felder[ch.feld].type!=='start') ch.c.root.position.copy(this.L.platz(ch, ch.feld, ch.c.root.position)); });
    const H = this.g.board?.helfer; if(H){ H.zug.tempo = 1; [H.ballon,H.drache,...H.geister].forEach(r=>{ if(r!==this.heim?.ruf || l.length) r.an = 0; }); if(l.length) this.heim = null; }
  }
  _aufraeumen(){
    this._ausKabine(); this._wolke?.remove();
    this.blickAuf = null; this.nebenher = []; this._karteWeg(); this.dinge.forEach(d=>d.weg()); this.dinge = [];
    const H = this.g.board?.helfer; if(H) H.zug.tempo = 1;
  }

  // ---------- Hilfen: Effekte ----------
  _funken(ch, n, farben){ const p = this._ort(ch); p.y += 1.1; this.funkeln.obj.parent || this.g.scene.add(this.funkeln.obj); this.funkeln.streu(p,n,4.2,.5,farben); }
  _ring(ort, farbe, gr, innen=false){
    this.funkeln.obj.parent || this.g.scene.add(this.funkeln.obj);
    this.ringLager ||= Array.from({ length:12 },()=>{ const m = new THREE.Mesh(this._ringform(), new THREE.MeshBasicMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide })); m.visible = false; m.renderOrder = 5; return m; });
    const m = this.ringLager.find(x=>!x.visible) ?? this.ringLager[0]; this.g.scene.add(m); m.visible = true; m.material.color.set(farbe); m.position.copy(ort); m.position.y += .06; this.ringe = this.ringe.filter(r=>r.m!==m); this.ringe.push({ m, t:0, gr, innen });
  }
  _strahl(ort, farbe){ const m = new THREE.Mesh(this.g.beamGeo, new THREE.MeshBasicMaterial({ color:new THREE.Color(farbe).multiplyScalar(.8), transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide })); m.position.copy(ort); this._ding(m); this._dauer(t=>{ m.material.opacity = max(0,min(1,t*5)*.5*(1-t/1.3)); m.scale.set(1+t*.3,1,1+t*.3); }); }
  /** In die Szene stellen und am Ende des Ereignisses wieder wegräumen */
  _ding(o){ this.g.scene.add(o); this.dinge.push({ weg:()=>{ o.removeFromParent(); o.traverse(x=>{ if(x.geometry && !x.geometry.userData.bleibt) x.geometry.dispose(); }); } }); return o; }
  _form(name, bau){ const F = this.formen ||= {}; if(!F[name]){ F[name] = bau(); F[name].userData.bleibt = true; } return F[name]; }
  _kugel(){ return this._form('kugel',()=>new THREE.SphereGeometry(1,24,16)); }
  _klotz(){ return this._form('klotz',()=>{ const g = new THREE.IcosahedronGeometry(1,1), p = g.attributes.position; for(let i=0;i<p.count;i++){ const s = 1+.16*sin(p.getX(i)*13+p.getY(i)*9+p.getZ(i)*11); p.setXYZ(i,p.getX(i)*s,p.getY(i)*s,p.getZ(i)*s); } g.computeVertexNormals(); return g; }); }
  _ringform(){ return this._form('ring',()=>{ const g = new THREE.RingGeometry(.8,1,64); g.rotateX(-PI/2); return g; }); }
  _sternform(){ return this._form('stern',()=>{ const s = new THREE.Shape(); for(let i=0;i<10;i++){ const a = PI/2+i*PI/5, r = i%2 ? .42 : .9; i ? s.lineTo(cos(a)*r,sin(a)*r) : s.moveTo(cos(a)*r,sin(a)*r); } const g = new THREE.ExtrudeGeometry(s,{ depth:.18, bevelEnabled:true, bevelSize:.12, bevelThickness:.12, bevelSegments:4 }); g.center(); return g; }); }
  _blase(){ return new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:{ z:{ value:0 } },
    vertexShader:'varying float r; varying vec3 q; void main(){ q=position; vec4 p=modelViewMatrix*vec4(position,1.); r=1.-abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz))); gl_Position=projectionMatrix*p; }',
    fragmentShader:'varying float r; varying vec3 q; uniform float z; void main(){ float s=.5+.5*sin(q.y*9.-z*3.); gl_FragColor=vec4(vec3(.25,.75,1.)*(pow(r,2.6)*.85+.05+.10*s*r),1.); }' }); }
  /** Ein einzelnes Flugtaxi (Aero 07 in Taxilack), das einer Kurve folgt */
  _taxi(){
    if(this.taxiwagen) return this.taxiwagen;
    const ort = V(), dir = V(1,0,0), W = { ort };
    const bahn = [1,0,0,1,0], stoff = (m,key,mehr)=>{ m.customProgramCacheKey = ()=>'taxi-'+key; m.onBeforeCompile = s=>{ s.uniforms.uZeit = uhr; s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uZeit;'); mehr(s); }; return m; };
    const f = flieger([bahn], (b,t,w)=>{ w.x = ort.x; w.z = ort.z; w.vx = dir.x; w.vz = dir.z; }, this.g.scene.environment, stoff), v = V(); W.netze = f.netze;
    W.auf = (kurve,k)=>{ kurve.getPoint(klemm(k),ort); const s = .012, a = klemm(k)>1-s ? 1-s : klemm(k); v.copy(kurve.getPoint(a+s)).sub(kurve.getPoint(a)).setY(0); if(v.length()>.02) dir.lerp(v.normalize(),.16).normalize(); bahn[4] = ort.y; f.update(0,this.g.kamera.position,null); };
    return this.taxiwagen = W;
  }
  /** Zum Vorladen (siehe game.zeigeAlles): Dinge, die erst bei einem Ereignis auftauchen */
  muster(){
    const s = (g,m)=>new THREE.Mesh(g,m), w = this._taxi(); this._ring(V(0,-50,0),'#000',1);
    const l = [s(this._kugel(),this._blase()), s(this._sternform(),new THREE.MeshStandardMaterial({ color:'#ffc52a', emissive:'#ff9a12' })), s(this._klotz(),new THREE.MeshStandardMaterial({ flatShading:true, emissive:'#100' }))]; l.forEach(m=>{ m.scale.setScalar(.01); });
    const bunt = s(new THREE.PlaneGeometry(.01,.01), new THREE.MeshBasicMaterial({ vertexColors:true, transparent:true, side:THREE.DoubleSide })); bunt.geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(12),3));
    w.auf(new THREE.LineCurve3(V(0,30,0),V(1,30,0)),0); const st = this._stand().g.clone(); st.traverse(o=>{ o.visible = true; }); return [...l, bunt, ...w.netze, st];
  }

  // ---------- Karte am unteren Rand ----------
  /** bild: eigenes Bild statt des Feldbilds, z. B. ein Item. farbe: Rand */
  _karte(ch, art, { titel, text, bild, farbe }={}){
    const el = $('ereignis'), A = FELDER[art] ?? {}, f = this.felder[ch.feld]; el.innerHTML = ''; el.style.setProperty('--c', farbe ?? A.color ?? '#4fd8ff');
    const kopf = document.createElement('div'); kopf.className = 'kopf'; const img = document.createElement('img'); img.alt = ''; img.src = bild ?? feldBild(art==='welt' || art===f.type ? bildVon(f) : art ?? 'kompass'); if(!art) img.remove();
    const d = document.createElement('div'), kl = document.createElement('small'), b = document.createElement('h3'), s = document.createElement('span'); kl.textContent = ch.m.isMe ? 'Du' : ch.m.name; kl.style.setProperty('--s', ch.m.color); b.textContent = titel ?? A.name ?? 'Schutzschild'; s.textContent = text ?? A.text ?? ''; d.append(kl,b,s); if(art || bild) kopf.append(img); kopf.append(d); el.append(kopf);
    el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; return el;
  }
  _karteWeg(){ $('ereignis').classList.add('hidden'); }
  /** Karte zeigen, kurz stehen lassen, wieder weg */
  async karte(ch, art, o, s=1.5){ this._schau(ch,14); this._karte(ch,art,o); const r = await this.warte(s); this._karteWeg(); return r; }
  async _hinweis(ch, art, text, s=1.4, titel){ this._karte(ch,art,{ text, titel }); const r = await this.warte(s); this._karteWeg(); return r; }
  /** Auswahl auf der Karte. Du klickst (oder Tasten 1–9), Bots wählen selbst. Gibt den Wert der Wahl zurück, null bei Abbruch */
  /** o: Aussehen der Karte ohne Feldart ({ titel, bild, farbe }), bot: Wert, den ein Bot nimmt, oder nimm: gleich die ganze Wahl (sonst zufällig), art: zusätzliche CSS-Klasse der Knopfreihe */
  async waehle(ch, art, text, l, { bot, art:klasse='', ...o }={}, nimm){
    const el = this._karte(ch,art,{ ...o, text:ch.m.isMe ? text : ch.m.name+' überlegt …' }), reihe = document.createElement('div'); reihe.className = 'wahl '+klasse; this.klang.ton(660,.14,.3,'triangle');
    const knoepfe = l.map((w,i)=>{ const b = document.createElement('button'); b.type = 'button'; b.style.setProperty('--f', w.farbe ?? '#ffd15c'); if(w.bild){ const m = document.createElement('img'); m.src = feldBild(w.bild); m.alt = ''; b.append(m); } const s = document.createElement('span'), k = document.createElement('small'); s.textContent = w.text; k.textContent = w.klein ?? ''; s.append(k); b.append(s); b.disabled = !ch.m.isMe; b.addEventListener('click',()=>this.offen?.(w)); reihe.append(b); return b; });
    el.append(reihe); let w;
    if(ch.m.isMe) w = await new Promise(ok=>{ this.offen = ok; this.auswahl = l; }); else { w = nimm ?? l.find(x=>x.wert===bot) ?? zufall(l); if(!await this.warte(1.1)) return null; knoepfe[l.indexOf(w)].classList.add('an'); if(!await this.warte(.6)) return null; }
    this.offen = null; this.auswahl = null; if(!w) return null; this.klang.ton(880,.12,.35,'triangle'); this._karteWeg(); return w.wert;
  }
  _tasten(){
    // Dampflok: Maus oder Finger dreht den Kopf ein Stück
    addEventListener('pointermove', e=>{ if(this.kabine){ this.kabine.zielYaw = -(e.clientX/innerWidth-.5)*1.5; this.kabine.zielPitch = -(e.clientY/innerHeight-.5)*.45; } });
    const zu = ()=>document.querySelector('.panel:not(.hidden)');
    addEventListener('keydown', e=>{ if(zu()) return; if(this.hacken && e.code==='Space'){ e.preventDefault(); if(!e.repeat) this.hacken(); return; } const w = this.offen && this.auswahl?.[+e.key-1]; if(w) this.offen(w); });
    $('scene').addEventListener('pointerdown', ()=>{ if(!zu()) this.hacken?.(); });
  }
}
