// Spielstart: baut das Spielbrett, spielt die Intro-Kamerafahrt mit Sprecher und lässt die Spieler
// an den vier Startplätzen erscheinen. Danach bleibt das Spiel vorerst stehen (Spielzüge folgen später).
import * as THREE from 'three';
import { buildBoard, ladeKarte, AREAS, FELDER } from './board.js';
import { createCharacter } from './characters.js';
import { ruleLabel } from './rules.js';
import { Wuerfelbuehne, wurfArt, zufallsWurf } from './wuerfel.js';
import { WUERFEL } from './wuerfel-modell.js';
import { WurfAnzeige } from './wurf-anzeige.js';
import { BLICK } from './karte/blick.js';
import { Laeufer } from './laufen.js';
import { Ereignisse } from './ereignisse.js';
import { feldBild } from './karte/feldbilder.js';
import { bildVon, textVon } from './karte/felder.js';
import { Items } from './items.js';
import { Laeden } from './laeden.js';
import { Umschauen, EGO, FLACH } from './umschauen.js';
import { sparks } from './spark.js';
import { ANFLUG, ZEIT } from './karte/anflug.js';
import { Runden, Wegweiser } from './runden.js';
import { Kopfsprung } from './kopfsprung.js';
import { PowerCores } from './powercores.js';
import { Introton } from './karte/introton.js';
import { glas } from './karte/umgebung.js';

const V = (x,y,z)=>new THREE.Vector3(x,y,z);
const $ = id=>document.getElementById(id);

// Sprecher-Zeilen (ElevenLabs, Stimme „Charlie“) mit gemessener Länge in Sekunden
const LINES = {
  willkommen:  { file:'01_willkommen',  dur:1.95,text:'Willkommen bei Blame Your Friends!' },
  kuppel:      { file:'02_kuppel',      dur:7.5, text:'Hier, unter der riesigen Glaskuppel, liegt euer Spielbrett. Vier Welten, getrennt von Flüssen und verbunden durch Brücken.' },
  western:     { file:'03_western',     dur:6.2, text:'Im Goldgräber-Canyon herrscht Wildwest-Stimmung: Staub, Kakteen und jede Menge Gold.' },
  grusel:      { file:'04_grusel',      dur:4.6, text:'Im Gruselwald knarzen die Bäume. Und im alten Spukhaus brennt noch Licht.' },
  lullaby:     { file:'05_lullaby',     dur:4.7, text:'Im Lullaby Valley ist alles weich und verträumt. Aber schlaft bloß nicht ein!' },
  vulkan:      { file:'06_vulkan',      dur:3.9, text:'Und am Feuerberg brodelt der Vulkan. Hier wird es richtig heiß!' },
  drehscheibe: { file:'07_drehscheibe', dur:4.4, text:'In der Mitte dreht sich die große Drehscheibe. Sie verbindet alle vier Welten.' },
  start:       { file:'08_start',       dur:5.4, text:'In jeder Ecke warten zwei Startplätze. Alle Spieler auf ihre Positionen. Macht euch bereit!' },
};

/** Startplatz für einen Party-Platz: Spieler 1–4 je ein Gebiet, Spieler 5–8 daneben. */
export function startSpot(slot){ return { area: slot%4, spot: Math.floor(slot/4)%2 }; }

export class Game {
  constructor({ renderer, env, music, getVolume }){
    this.renderer = renderer; this.env = env; this.music = music; this.getVolume = getVolume;
    this.board = null; this.chars = []; this.tags = [];
    this.audio = {};
    this.active = false; this._boden = 0;
    this.camPos = V(0,0,0); this.camLook = V(0,0,0);
    this.orbit = { yaw:0, pitch:0.55, dist:26, wantYaw:0, wantPitch:0.55, wantDist:26, target:V(0,0,0), wantTarget:V(0,0,0), eigen:0, eigenDist:null };
    this.buehne = new Wuerfelbuehne({ renderer, env, getVolume });
    this.anzeige = new WurfAnzeige($('wurf'));
    this.laeufer = new Laeufer(this);
    this.ereignisse = new Ereignisse(this);
    /** Nach jedem gelaufenen Feld: async (figur, feld, rest) → true, false bei Abbruch. rest 0 = hier endet der Lauf. Wer anhält, ruft zuerst `await game.laeufer.halt(figur)`. */
    this.unterwegs = [];
    /** Zu Beginn jedes Zugs, vor dem Würfeln: async figur → egal */
    this.vorZug = [];
    /** Zeilen auf den Knöpfen der Wegwahl: (figur, feldnummer, rest, alle) → Element oder null */
    this.wegHinweise = [];
    this.wegweiser = new Wegweiser(this); this.kopfsprung = new Kopfsprung(this); this.runden = new Runden(this); this.cores = new PowerCores(this);
    this.onMinispiel = null;      // (id, { faktor }) → Rangliste; setzt main.js, für die Minispielfelder
    this.items = new Items(this); this.laeden = new Laeden(this);
    this.introton = new Introton(getVolume);
    this.umschau = new Umschauen(this); this._bindWuerfel();
  }
  get scene(){ return this.board?.scene; }

  /** Baut beim ersten Mal das Brett (dauert einen Moment). */
  prepare(){ return this._bau ||= this._baue().catch(e=>{ this._bau = null; throw e; }); }
  async _baue(){
    this.board = await buildBoard(this.renderer); await this.cores.lade();
    // Strahl, mit dem die Figuren erscheinen
    this.beamGeo = new THREE.CylinderGeometry(1.1,1.1,26,24,1,true); this.beamGeo.translate(0,13,0); this.beamGeo.userData.bleibt = true;
    Object.values(LINES).forEach(l=>{
      const a = new Audio(`audio/intro/${l.file}.mp3`); a.preload = 'auto'; this.audio[l.file] = a;
    });
  }

  /** Alles, was später erst auftaucht (Figuren, Würfel aller Welten, Spark, Pfeil, Lichtstrahl), einmal sichtbar machen. Gibt die Funktion zurück, die es wieder versteckt. */
  zeigeAlles(){
    const L = this.laeufer, g = new THREE.Group(), warWeg = this.chars.filter(ch=>!ch.c.root.visible), weg = this.buehne.zeigeAlles(this.rules.dice);
    g.add(new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ transparent:true, opacity:.01, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide })),
      ...L.sparkFlug.muster(), ...this.ereignisse.muster(), ...this.cores.muster(), ...this.items.muster(), new THREE.Mesh(L.pfeilGeo,L.pfeilStoff), new THREE.Mesh(L.pfeilGeo,L.pfeilHell));
    this.scene.add(g); warWeg.forEach(ch=>ch.c.root.visible = true);
    return ()=>{ this.scene.remove(g); warWeg.forEach(ch=>ch.c.root.visible = false); weg(); };
  }

  /** Kartendaten schon in der Lobby laden, damit der Start nicht wartet */
  vorladen(){ ladeKarte().catch(()=>{}); }

  /** prepare() muss vorher fertig sein */
  start(rules, members){
    this.rules = rules; this.members = members;
    this.active = true;
    this._clearChars(); this.ereignisse.neu();
    const sc = this.board.scene;
    this.me = members.find(m=>m.isMe) || members[0];
    members.forEach(m=>{
      const { area, spot } = startSpot(m.slot);
      const pad = this.board.pads[area];
      const c = createCharacter(m.color);
      c.root.position.copy(pad.spots[spot].pos);
      c.root.lookAt(0, c.root.position.y, 0);
      c.setSkin(m.skin);
      sc.add(c.root);
      const tag = document.createElement('div'); tag.className = 'tag'; tag.style.setProperty('--c', m.color);
      tag.textContent = m.name; tag.classList.toggle('you', !!m.isMe); tag.style.opacity = 0;
      $('boardTags').append(tag);
      // feld: Nummer in board.spaces, vorher: woher die Figur kam, welt: letzte betretene Welt (bestimmt den Würfel)
      this.chars.push({ m, c, area, spot, tag, beam:null, feld:pad.space.id, vorher:-1, welt:area, muenzen:rules.coins, yaw:c.root.rotation.y, heim:c.root.position.clone(), cores:[], vorgabe:null });
    });
    this.runden.neu(rules.rounds); this._renderHud(); this.cores.neu();
    this.buildTimeline();
    $('boardHud').classList.remove('hidden','warten','vorbei');
    $('boardHud').classList.toggle('intro', true);
    $('boardMsg').classList.add('hidden');
    if(rules.intro===false) this.skip();
  }

  stop(){
    this.active = false; this.runden.stopp(); this.cores.weg(); this.umschau.frei(); this.orbit.eigen = 0; this.orbit.eigenDist = null; this.umschau.hinweis.classList.remove('an');
    this.wurfAbbrechen();
    this._stopAudio();
    this.music?.duck(1);
    this._clearChars();
    $('boardHud').classList.add('hidden');
    $('caption').classList.add('hidden');
  }

  _clearChars(){
    this.chars.forEach(ch=>{ ch.c.root.parent?.remove(ch.c.root); ch.tag.remove(); if(ch.beam) ch.beam.parent?.remove(ch.beam); });
    this.chars = [];
  }
  _stopAudio(){ this.introton.stopp(); $('introTitel').classList.add('hidden'); glas.da.value = 0; glas.welle.value = -1; Object.values(this.audio).forEach(a=>{ try{ a.pause(); a.currentTime = 0; }catch(e){} }); }

  // ---------- Intro-Ablauf ----------
  buildTimeline(){
    const keys = [], events = [];
    const key = (t,pos,look,roll=0,fov=55)=>keys.push({ t, pos, look, roll, fov });
    const say = (t,id,title,sub)=>events.push({ t, fn:()=>this._say(id,title,sub) });
    const ev = (t,fn)=>events.push({ t, fn });

    // 1) Sturzflug durch die Stadt, durchs Tor, einmal um die Kuppel und von oben hinein (Bahn in karte/anflug.js)
    ANFLUG.forEach(k=>key(k.t, k.pos, k.look, k.roll, k.fov));
    const ton = teil=>()=>this.introton.spiele(teil, this.music?.enabled!==false);
    ev(-.4, ()=>{ this.music?.duck(0); }); ev(0, ton('anlauf'));
    ev(ZEIT.tor, ()=>{ ton('los')(); this._ruck = 1; this._titel(); });
    say(ZEIT.tor+.35, 'willkommen', null, null);
    say(ZEIT.tor+2.5, 'kuppel', 'Die Glaskuppel', null);
    ev(ZEIT.sturz, ton('sturz')); ev(ZEIT.rein, ()=>{ this._ruck = .8; }); ev(ZEIT.ende+1, ()=>this.music?.duck(.3));
    // 2) Rundflug: jede Welt erst ganz von oben, dann tief am Wahrzeichen vorbei
    let t = ZEIT.ende-.1;
    const flug = {
      western: { von:[26,28,76],   bis:[61,11.5,51], blick:[38,2,38],    blick2:[40,3.4,38] },
      lullaby: { von:[-5,30,70],   bis:[-41,13,47],  blick:[-37,2,36],   blick2:[-59,7,21] },
      grusel:  { von:[-62,28,-5],  bis:[-20,13,-31], blick:[-38,2,-36],  blick2:[-36,10.5,-54] },
      vulkan:  { von:[7,28,-13],   bis:[61,13,-28],  blick:[36,3,-37],   blick2:[35,10,-55] },
    };
    [['western',0],['lullaby',1],['grusel',2],['vulkan',3]].forEach(([id,ai])=>{
      const A = AREAS[ai], F = flug[id], dur = Math.max(5.4, LINES[id].dur + 1.2);
      const neige = ai%2 ? .09 : -.09;
      key(t+0.9, V(...F.von), V(...F.blick), neige, 60);
      say(t+0.7, id, A.name, null);
      key(t+0.9+dur*.55, V(...F.von).lerp(V(...F.bis),.5).add(V(0,-.6,0)), V(...F.blick).lerp(V(...F.blick2),.5), neige*.4, 50);
      key(t+0.9+dur, V(...F.bis), V(...F.blick2), -neige, 56);
      const N = flug[AREAS[ai+1]?.id];                     // dazwischen in einem Bogen über die Baumkronen
      if(N) key(t+0.9+dur+1.3, V((F.bis[0]+N.von[0])/2*1.02, 25, (F.bis[2]+N.von[2])/2*1.02), V((F.blick2[0]+N.blick[0])/2, 4, (F.blick2[2]+N.blick[2])/2), -neige*2.2, 66);
      t += dur + 2.6;
    });
    // 3) Himmelskompass
    const hubLook = V(0,3.6,0);
    key(t+0.6, V(16,9.5,-11), hubLook);
    say(t+0.4, 'drehscheibe', 'Der Himmelskompass', null);
    key(t+6.2, V(12.5,9.5,16), hubLook);
    t += 7.4;
    // 4) Übersicht – alle erscheinen an ihren Startplätzen
    key(t+1.8, V(3,80,84), V(0,0,6));
    say(t+0.4, 'start', 'Startplätze', null);
    const order2 = [...this.chars].sort((a,b)=>a.m.slot-b.m.slot);
    order2.forEach((ch,i)=>ev(t+1.6+i*0.45, ()=>this._spawn(ch)));
    const tEnd = t + 1.6 + order2.length*0.45 + 2.2;
    key(tEnd, V(-3,76,82), V(0,0,6));
    ev(tEnd, ()=>this._endIntro());
    this.keys = keys; this.events = events.sort((a,b)=>a.t-b.t); this.evIdx = 0; this.tEnd = tEnd; this.t = -.9; this._ruck = 0; glas.da.value = 1;
    this.mode = 'intro';
  }

  _say(id, title, sub){
    const l = LINES[id];
    const a = this.audio[l.file];
    if(a){ try{ a.currentTime = 0; a.volume = Math.min(1, this.getVolume()*1.4); a.play().catch(()=>{}); }catch(e){} }
    const cap = $('caption');
    cap.querySelector('b').textContent = title || '';
    cap.querySelector('span').textContent = sub || l.text; cap.classList.toggle('klein', !title);
    cap.classList.remove('hidden');
    cap.style.animation = 'none'; void cap.offsetWidth; cap.style.animation = '';
    clearTimeout(this._capTimer);
    this._capTimer = setTimeout(()=>cap.classList.add('hidden'), (l.dur+0.8)*1000);
  }

  /** Großer Schriftzug, wenn die Kamera durchs Tor schießt */
  _titel(){ const e = $('introTitel'); e.classList.add('hidden'); void e.offsetWidth; e.classList.remove('hidden'); clearTimeout(this._titelTimer); this._titelTimer = setTimeout(()=>e.classList.add('hidden'), 2700); }

  _spawn(ch){
    if(ch.spawned) return;
    ch.spawned = true;
    ch.c.show();
    const mat = new THREE.MeshBasicMaterial({ color:new THREE.Color(ch.m.color).multiplyScalar(.8), transparent:true, opacity:0.0, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide });
    const beam = new THREE.Mesh(this.beamGeo, mat);
    beam.position.copy(ch.c.root.position);
    beam.userData.life = 0;
    this.board.scene.add(beam);
    ch.beam = beam;
    this.board.pads[ch.area].spots[ch.spot].circle.material.color.set(ch.m.color);
  }

  _endIntro(){
    this.mode = 'free';
    this.chars.forEach(ch=>this._spawn(ch));
    $('boardHud').classList.remove('intro');
    // Kamera schaut auf die eigene Figur
    const mine = this.chars.find(ch=>ch.m.isMe) || this.chars[0];
    this.focusMine(mine, true);
    const A = AREAS[mine?.area ?? 0];
    $('boardMsgBild').classList.add('hidden'); $('boardMsgKicker').textContent = 'Alle stehen bereit'; $('boardMsgText').textContent = 'Du startest im';
    $('boardMsgArea').textContent = A.name;
    $('boardMsgArea').style.color = A.color;
    $('boardMsg').classList.remove('hidden');
    this.music?.duck(1);
    if(mine && !this._amStart(mine)) this._standort(mine);      // Intro nochmal angesehen, nachdem man schon gelaufen ist
    this._zeigeWuerfelart();
    setTimeout(()=>{ if(this.active) this.buehne.vorbereiten(mine?.welt ?? 0, this.rules.dice); }, 600);
    this.runden.los();
  }

  skip(){
    if(this.mode!=='intro') return;
    this._stopAudio();
    $('caption').classList.add('hidden');
    this.evIdx = this.events.length;
    this.t = this.tEnd;
    this._endIntro();
    this.camPos.copy(this.orbitPos()); this.camLook.copy(this.orbit.target);
  }

  replay(){
    if(this.imZug) return;
    this.orbit.eigen = 0;
    this.chars.forEach(ch=>{ ch.spawned=false; ch.c.hide(); ch.tag.style.opacity=0; const pad=this.board.pads[ch.area].spots[ch.spot]; pad.circle.material.color.set(AREAS[ch.area].color); });
    this.buildTimeline();
    $('boardHud').classList.add('intro'); $('boardMsg').classList.add('hidden');
  }

  // ---------- Würfeln ----------
  /**
   * Ein ganzer Zug: würfeln, bei Pasch ein Extra-Spark, dann laufen, dann das Feld auslösen (js/ereignisse.js), am Ende vielleicht ein Minispiel. Ergebnis: { werte, summe, pasch, feld } oder null bei Abbruch.
   * id: Spieler (Standard: du). weg: Funktion (Nummern der möglichen Felder) → gewählte Nummer; ohne sie wählst du selbst, Bots wählen zufällig.
   */
  async zug(o={}){
    const r = await this._zug(o); if(!r?.spiel) return r;
    r.rangliste = await this.onMinispiel?.(r.spiel, { faktor:r.faktor }); return r;
  }
  async _zug({ id, werte, sofort, weg }){
    if(this.imZug || !this.active || this.mode!=='free') return null;
    const ch = this.chars.find(c=>id ? c.m.id===id : c.m.isMe) || this.chars[0]; if(!ch) return null;
    const lauf = this.imZug = {};
    $('boardHud').classList.add('zug');
    try{
      this.ereignisse.zugBeginn();
      for(let n=0;;n++){      // „Nochmal würfeln“ darf höchstens zweimal hintereinander kommen
        const w = await this.wuerfle({ id:ch.m.id, werte:n ? undefined : werte, sofort:n>0 || sofort });
        if(!w || this.imZug!==lauf) return null;
        if(w.pasch && !await this.laeufer.muenze(ch, 1)) return null;
        const weite = await this.items.schritte(ch, w.summe); if(!weite || this.imZug!==lauf) return null;
        if(!await this.laeufer.laufe(ch, weite, weg)) return null;
        if(ch.m.isMe) this._standort(ch);
        const e = await this.ereignisse.loese(ch);
        if(!e || this.imZug!==lauf) return null;
        if(ch.m.isMe) this._standort(ch);
        if(!e.wurf || n>1) return { ...w, ...e, feld:this.board.spaces[ch.feld] };
      }
    } finally { if(this.imZug===lauf){ this.imZug = null; $('boardHud').classList.remove('zug'); } }
  }
  /** Zahlt mehreren Figuren gleichzeitig Sparks aus, z. B. nach einem Minispiel. lohn: Map Spieler-id → Anzahl; wer nicht auf dem Brett ist, wird übergangen */
  async auszahlen(lohn){
    this.imBlick = null;
    const l = this.chars.filter(ch=>lohn.get(ch.m.id)); if(!l.length || this.imZug || !this.active || this.mode!=='free') return;
    const lauf = this.imZug = {}; $('boardHud').classList.add('zug'); this.zeige('mine');
    try{ if(await this.laeufer.warte(.6)) await Promise.all(l.map(ch=>this.laeufer.muenze(ch, lohn.get(ch.m.id), ch.m!==this.me))); }      // erst muss die Blende weg sein
    finally { if(this.imZug===lauf){ this.imZug = null; $('boardHud').classList.remove('zug'); } }
  }
  /** Text im Kasten unten: wo die eigene Figur steht */
  _standort(ch){
    const f = this.board.spaces[ch.feld], art = FELDER[f.type];
    $('boardMsgKicker').textContent = f.area>=0 ? AREAS[f.area].name : f.type==='kompass' ? 'In der Mitte' : 'Auf der Brücke';
    $('boardMsgText').textContent = 'Du stehst auf:'; { const b = $('boardMsgBild'); b.src = feldBild(art ? bildVon(f) : f.type); b.classList.remove('hidden'); } $('boardMsgArea').textContent = art?.name ?? (f.type==='kompass' ? 'Himmelskompass' : 'Startplatz');
    $('boardMsgArea').style.color = art ? 'color-mix(in srgb,'+art.color+' 62%,#fff)' : '#ffd15c';
    this._zeigeWuerfelart(); this.zeige('mine');
  }
  /** Der Würfel gehört zur Welt, in der man steht. Auf Brücken und Kompass gilt die letzte Welt. */
  _zeigeWuerfelart(){
    const w = WUERFEL[(this.chars.find(c=>c.m.isMe) || this.chars[0])?.welt ?? 0], b = $('wuerfelJetzt');
    b.style.setProperty('--c', w.farbe); b.style.setProperty('--p', '#'+w.platte.getHexString()); b.querySelector('span').textContent = w.name;
  }
  /**
   * Eine Figur würfelt. Ergebnis: { werte:[3,3], summe:6, pasch:true } oder null, wenn abgebrochen wurde.
   * id: Spieler (Standard: du). werte: fest vorgeben, z. B. online vom Host. sofort: sofort werfen (Bots, Mitspieler)
   *   const wurf = await game.wuerfle({ id:bot.id, sofort:true });
   */
  wuerfle({ id, werte, sofort=true }={}){
    if(!this.active || this.mode!=='free' || this.buehne.aktiv) return Promise.resolve(null);
    const ch = this.chars.find(c=>id ? c.m.id===id : c.m.isMe) || this.chars[0]; if(!ch) return Promise.resolve(null);
    const { seiten } = wurfArt(this.rules.dice);
    werte ||= zufallsWurf(this.rules.dice);
    const summe = werte.reduce((a,b)=>a+b), pasch = werte.length===2 && werte[0]===werte[1];
    const p = ch.c.root.position.clone().setY(ch.c.root.position.y+1.6).project(this.kamera), da = p.z<1;
    const wer = { name:ch.m.name, ich:!!ch.m.isMe, farbe:ch.m.color }, art = ch.welt;
    this.anzeige.aus(); delete ch.tag.dataset.wurf;
    $('boardHud').classList.add('wuerfelt');
    ch.c.wave();
    return new Promise(ok=>{
      this._wurfEnde = ok;
      const von = { x:da ? THREE.MathUtils.clamp(p.x,-.9,.9) : 0, y:da ? THREE.MathUtils.clamp(p.y,-.9,.9) : -.8 };
      this.buehne.start({ werte, seiten, art, sofort, von,
        onErgebnis:(w,voll,punkte)=>this.anzeige.zeige({ art, werte:w, punkte, wer, voll }),
        onKnall:(w,name)=>{ this.anzeige.zeige({ art, werte:w, wer, pasch:name }); ch.c.cheer(); },
        onWeg:()=>this.anzeige.flieg(von),
        fertig:()=>{ this.anzeige.aus(); ch.tag.dataset.wurf = summe; if(!pasch) ch.c.cheer();
          $('boardHud').classList.remove('wuerfelt'); this._wurfEnde = null; ok({ werte, summe, pasch }); } });
    });
  }
  /** Laufenden Zug sofort beenden (Lobby, Minispiel); die Figur bleibt auf dem zuletzt erreichten Feld */
  wurfAbbrechen(){ this.umschau.frei(); this.imZug = null; $('boardHud').classList.remove('zug'); this.laeufer.abbruch(); this.ereignisse.abbruch(); this.buehne.abbruch(); this.anzeige.aus(); $('boardHud').classList.remove('wuerfelt'); this._wurfEnde?.(null); this._wurfEnde = null; }

  _bindWuerfel(){
    const b = $('btnWuerfeln'), los = ()=>{ if(this._haelt){ this._haelt = false; this.buehne.los(); } };
    const an = ()=>{ if(this.imZug || document.querySelector('.panel:not(.hidden)')) return; if(this.active && this.mode==='free' && this.runden.wuerfle()) this._haelt = true; };
    // Drücken = Würfel liegen bereit, loslassen = werfen. Leertaste genauso, Enter auf dem Knopf wirft direkt.
    b.addEventListener('pointerdown', e=>{ if(e.button===0){ this.umschau.knopf(); an(); } });
    addEventListener('pointerup', los); addEventListener('pointercancel', los); addEventListener('blur', los);
    b.addEventListener('click', e=>{ if(e.detail===0 && !this.imZug){ an(); los(); } });
    addEventListener('keydown', e=>{ if(e.code!=='Space' || !this.active || this.mode!=='free' || $('boardHud').classList.contains('hidden') || document.querySelector('.panel:not(.hidden)')) return; e.preventDefault(); if(!e.repeat) an(); });
    addEventListener('keyup', e=>{ if(e.code!=='Space' || !this.active || $('boardHud').classList.contains('hidden')) return; if(document.activeElement===b) e.preventDefault(); los(); });
  }
  /** Figur, um die sich die Kamera dreht: wer gerade dran ist, sonst die eigene */
  get fokus(){ return this.imBlick ?? this.chars.find(c=>c.m.isMe) ?? this.chars[0]; }
  focusMine(ch, instant){ this.orbit.eigen = 0; this.orbit.eigenDist = null; this.zeige(ch ? 'mine' : 'all', instant); }
  toggleView(){ this.waehle(this.view==='mine' ? 'all' : 'mine'); }
  /** Ansicht über einen Knopf gewählt: der selbst gedrehte Blick gilt nicht mehr, ein naher Zoom auf die eigene Figur schon */
  waehle(ziel){ const o = this.orbit; o.eigen = 0; if(o.eigenDist>40) o.eigenDist = null; this.umschau.weg = 0; this.zeige(ziel); }
  /** Freie Kamera ausrichten: 'mine' eigene Figur, 'all' ganzes Brett, 'mitte' Himmelskompass, 0–3 eine der Welten. Hat man sich um die eigene Figur selbst umgeschaut, bleiben Drehung und Zoom. */
  /** Steht die Figur noch auf ihrem Startplatz? vorher<0 allein reicht nicht: das gilt auch nach Taxi, Lok oder Portal */
  _amStart(ch){ return !ch || (ch.vorher<0 && ch.c.root.position.distanceTo(ch.heim)<2); }
  zeige(ziel, instant){
    if(this.mode!=='free') return;
    const o = this.orbit, hoch = innerWidth<innerHeight ? 1.45 : 1;
    if(ziel==='mine'){
      const ch = this.fokus, A = AREAS[ch?.area ?? 0];
      const amStart = this._amStart(ch), p = amStart ? A.start : ch.c.root.position;
      o.wantTarget.copy(p).setY(p.y+1.2);
      const behalten = o.eigen && this.view==='mine' && !instant, blick = behalten ? { yaw:o.wantYaw, pitch:o.wantPitch } : amStart ? { yaw:Math.atan2(A.dir.x, A.dir.z), pitch:.46 } : BLICK[ch.feld] ? { yaw:BLICK[ch.feld][0], pitch:BLICK[ch.feld][1] } : this.laeufer.blick(p, .5, 14*hoch);
      o.wantYaw = blick.yaw; o.wantPitch = blick.pitch; o.wantDist = o.eigenDist ?? 14*hoch; if(!behalten) o.eigen = 0;
    } else if(ziel==='all'){ o.wantTarget.set(0,0,3); o.wantYaw = 0; o.wantPitch = 0.80; o.wantDist = 128*hoch; }
    else if(ziel==='mitte'){ o.wantTarget.set(0,2.6,0); o.wantYaw = 0.5; o.wantPitch = 0.42; o.wantDist = 25*hoch; }
    else if(ziel==='core' && this.cores.aktiv){ const p = this.cores.aktiv.feld.pos; o.wantTarget.set(p.x, p.y+3, p.z); const f = BLICK[this.cores.aktiv.feld.id], b = f ? { yaw:f[0], pitch:Math.max(.3,f[1]-.12) } : this.laeufer.blick(p, .42, 12*hoch); o.wantYaw = b.yaw; o.wantPitch = b.pitch; o.wantDist = 12*hoch; }
    else { const A = AREAS[ziel] ?? AREAS[0];
      o.wantTarget.set(A.sx*38, 3.5, A.sz*39); o.wantYaw = [0.18,-0.18,0.12,-0.12][ziel]; o.wantPitch = 0.66; o.wantDist = 60*hoch; }
    // kürzester Weg für die Drehung
    o.wantYaw = o.yaw + Math.atan2(Math.sin(o.wantYaw-o.yaw), Math.cos(o.wantYaw-o.yaw));
    if(ziel!=='mine') o.eigen = 0;
    this.view = ziel;
    $('boardHud').classList.toggle('fern', ziel!=='mine');
    if(instant){ o.target.copy(o.wantTarget); o.yaw = o.wantYaw; o.pitch = o.wantPitch; o.dist = o.wantDist; this.tempo = {}; }
    $('btnView').textContent = ziel==='mine' ? 'Ganzes Brett' : 'Meine Figur';
    document.querySelectorAll('#boardViews button').forEach(b=>b.setAttribute('aria-pressed', b.dataset.ziel===String(ziel)));
  }

  /** Gedämpfte Feder: läuft dem Ziel ohne Knick in der Geschwindigkeit nach, egal wie viele Bilder pro Sekunde */
  _feder(name, x, ziel, T, dt){ const v = this.tempo ||= {}, w = 2/T, d = x-ziel, e = Math.exp(-w*dt), h = ((v[name]||0)+w*d)*dt; v[name] = ((v[name]||0)-w*h)*e; return ziel+(d+h)*e; }

  /** Kamera ohne Fahrt an ihr Ziel setzen, z. B. hinter einer Blende */
  orbitSofort(){ const o = this.orbit; if(this.ereignisse.blickAuf){ const p = this.ereignisse.blickAuf(); o.wantTarget.set(p.x,p.y+1.1,p.z); } o.target.copy(o.wantTarget); o.yaw = o.wantYaw; o.pitch = o.wantPitch; o.dist = o.wantDist; this.tempo = {}; this.camPos.copy(this.orbitPos()); this.camLook.copy(o.target); }
  /** Tiefster Punkt für die Kamera: knapp über Boden und Wasser, auch rundherum, damit kein Hang ins Bild ragt */
  _grund(x, z){ let h = 0; for(const [a,b] of [[0,0],[.7,0],[-.7,0],[0,.7],[0,-.7]]) h = Math.max(h, this.board.heightAt(x+a,z+b)); return h+.35; }
  orbitPos(){
    const o = this.orbit;
    return V(o.target.x + Math.sin(o.yaw)*Math.cos(o.pitch)*o.dist, o.target.y + Math.sin(o.pitch)*o.dist, o.target.z + Math.cos(o.yaw)*Math.cos(o.pitch)*o.dist);
  }

  /** Beim eigenen Blick auf die Figur: so weit weg wie gewünscht, aber kein Hügel, Haus oder Baum dazwischen */
  _freieSicht(d){
    const o = this.orbit; if(d>45) return d;
    const c = Math.cos(o.pitch), s = Math.sin(o.pitch);
    for(let r=2.2;r<=d+.4;r+=.5){ const x = o.target.x+Math.sin(o.yaw)*c*r, y = o.target.y+s*r, z = o.target.z+Math.cos(o.yaw)*c*r;
      if(this.board.heightAt(x,z)+.3 > y || this.board.imWeg(x,y,z)) return Math.min(d, Math.max(2, r-.7)); }
    return d;
  }

  /** Schräglage und Bildwinkel zwischen den Keyframes, weich überblendet */
  _zahl(t, which){
    const k = this.keys; if(t<=k[0].t) return k[0][which]; if(t>=k[k.length-1].t) return k[k.length-1][which];
    let i = 0; while(i<k.length-2 && t>k[i+1].t) i++;
    const u = THREE.MathUtils.smoothstep(t, k[i].t, k[i+1].t); return k[i][which]+(k[i+1][which]-k[i][which])*u;
  }
  /** Zustand der Glaskuppel: im Anflug spiegelt sie, nach dem Tor laufen zwei Lichtringe hoch, innen ist sie wieder klar */
  _kuppelGlanz(t){
    glas.da.value = 1-THREE.MathUtils.smoothstep(t, ZEIT.sturz-.4, ZEIT.rein+.3);
    const w = t-ZEIT.tor; glas.welle.value = w<0 || w>5.6 ? -1 : (w%2.8)/2.5;
  }

  // Kamera-Position aus den Keyframes (Hermite-Spline, zeitlich gleichmäßig)
  _sample(t, out, which){
    const k = this.keys;
    if(t<=k[0].t) return out.copy(k[0][which]);
    if(t>=k[k.length-1].t) return out.copy(k[k.length-1][which]);
    let i = 0; while(i<k.length-2 && t>k[i+1].t) i++;
    const a=k[i], b=k[i+1], dt=b.t-a.t, u=(t-a.t)/dt;
    const tan = j=>{ const p=k[Math.max(0,j-1)], n=k[Math.min(k.length-1,j+1)]; if(n.t===p.t) return V(0,0,0); return n[which].clone().sub(p[which]).multiplyScalar(dt/(n.t-p.t)); };
    const m0 = tan(i), m1 = tan(i+1);
    const u2=u*u, u3=u2*u;
    out.set(0,0,0)
      .addScaledVector(a[which], 2*u3-3*u2+1)
      .addScaledVector(m0, u3-2*u2+u)
      .addScaledVector(b[which], -2*u3+3*u2)
      .addScaledVector(m1, u3-u2);
    return out;
  }

  update(t, dt, camera){
    if(!this.active) return;
    dt = Math.min(.1, dt*this.runden.tempo);
    this.kamera = camera;
    this.board.update(t, dt, camera);
    this.buehne.update(dt, t);
    const sc = this.board.scene;
    if(this.mode==='intro'){
      this.t += dt;
      while(this.evIdx<this.events.length && this.events[this.evIdx].t<=this.t){ this.events[this.evIdx++].fn(); }
      if(this.mode==='intro'){
        this._sample(this.t, this.camPos, 'pos');
        this._sample(this.t, this.camLook, 'look');
        this._ruck *= Math.exp(-dt*4.2); const r = this._ruck, z = this.t*47;      // kurzes Rütteln beim Tor und beim Eintauchen
        camera.position.copy(this.camPos); camera.lookAt(this.camLook);
        camera.rotateZ(this._zahl(this.t,'roll')+Math.sin(z)*.012*r); camera.rotateX(Math.sin(z*1.31+1)*.010*r);
        this._kuppelGlanz(this.t);
      }
      const f = this._zahl(this.t,'fov')*(camera.aspect<1 ? 1.32 : 1);
      if(Math.abs(camera.fov-f)>0.01){ camera.fov = f; camera.updateProjectionMatrix(); }
    }
    let ausAugen = null;      // Figur, durch deren Augen man schaut: sie selbst ist dann nicht im Bild
    if(this.mode==='free'){
      this.laeufer.update(t, dt); this.ereignisse.update(t, dt); this.cores.update(t, dt);
      const o = this.orbit, ich = this.fokus, beiMir = this.view==='mine';
      this.umschau.update(dt);
      if(this.ereignisse.fuehrt) o.eigen = 0;      // Drache, Lok, Ballon …: die Kamera fährt mit, danach darf man wieder selbst schauen
      if(!o.eigen && this.view!=='all' && !(beiMir && !this._amStart(ich))) o.wantYaw += dt*0.025;      // unterwegs steht der Blick still, sonst wandern Bäume vor die Figur
      if(beiMir && o.eigen && o.wantDist>EGO) o.wantPitch = Math.max(o.wantPitch, FLACH);      // von außen nie von unten schauen, nur aus den eigenen Augen nach oben
      const k = 1-Math.exp(-dt*3.2), selbst = this.umschau.ruhe<.6, T = selbst ? .09 : .30;
      for(const a of ['x','y','z']) o.target[a] = this._feder(a, o.target[a], o.wantTarget[a], .30, dt);
      o.yaw = this._feder('yaw', o.yaw, o.wantYaw, T, dt); o.pitch = this._feder('pitch', o.pitch, o.wantPitch, T, dt);
      const wahl = this.laeufer.wahl ? Math.max(o.wantDist, 9) : o.wantDist;      // an der Gabelung muss man die Pfeile sehen
      o.dist = Math.max(0, this._feder('dist', o.dist, o.eigen && beiMir ? this._freieSicht(wahl) : wahl, selbst ? .16 : .30, dt));
      // nah dran wird aus dem Kreisen um die Figur ein Blick aus ihren Augen
      const nah = beiMir ? 1-THREE.MathUtils.smoothstep(o.dist, 0, 4) : 0;
      if(beiMir && o.dist<EGO && !this.laeufer.wahl) ausAugen = ich;
      const pos = this.orbitPos(), look = V(0,0,0); pos.y += nah*.5;
      if(o.dist>3) look.copy(o.target); else look.set(-Math.sin(o.yaw)*Math.cos(o.pitch), -Math.sin(o.pitch), -Math.cos(o.yaw)*Math.cos(o.pitch)).multiplyScalar(3).add(pos);
      const folgt = 1-Math.exp(-dt*(selbst || nah ? 30 : 14));
      this.camPos.lerp(pos, folgt); this.camLook.lerp(look, folgt);
      // nie in Berge oder Boden eintauchen
      if(this.camPos.y>20) this._boden = 0;
      else this._boden = this.board.heightAt(this.camPos.x, this.camPos.z) + THREE.MathUtils.lerp(.4, 1.2, THREE.MathUtils.smoothstep(o.dist, 2, 14));
      if(this.camPos.y < this._boden) this.camPos.y += (this._boden-this.camPos.y)*Math.min(1,dt*10);
      this.camPos.y = Math.max(this.camPos.y, this._grund(this.camPos.x, this.camPos.z));      // harte Grenze: unter die Karte geht es nie
      camera.position.copy(this.camPos); camera.lookAt(this.camLook);
      if(this.ereignisse.kamera(camera, dt)) ausAugen = ich;      // Führerstand der Lok
      if(this._beben>.001){ this._beben *= Math.exp(-dt*3.5); camera.rotateZ(Math.sin(t*41)*.05*this._beben); camera.rotateX(Math.sin(t*53+1)*.06*this._beben); }      // Vulkanausbruch
      const f = (camera.aspect<1 ? 72 : 50)+nah*(camera.aspect<1 ? 4 : 14);
      if(Math.abs(camera.fov-f)>0.01){ camera.fov += (f-camera.fov)*k; camera.updateProjectionMatrix(); }
    }
    // Figuren & Strahlen
    const v = new THREE.Vector3();
    this.chars.forEach(ch=>{
      ch.c.update(t, dt); if(ch===ausAugen) ch.c.root.visible = false;
      const R = ch.c.root, z = this.mode==='free' ? camera.position : v.set(0,0,0);      // läuft: Blick nach vorn, sonst zur Kamera
      const soll = ch.richtung ?? (this.mode==='free' && ch===this.fokus && this.orbit.eigen && this.view==='mine' ? ch.yaw : null) ?? Math.atan2(z.x-R.position.x, z.z-R.position.z);
      ch.yaw += Math.atan2(Math.sin(soll-ch.yaw), Math.cos(soll-ch.yaw))*(1-Math.exp(-dt*14)); R.rotation.set(0, ch.yaw+(ch.wirbel || 0), 0);
      if(ch.skala!=null) R.scale.setScalar(ch.skala);      // Ereignisse lassen Figuren schrumpfen (Portal, Tausch, Taxi)
      if(ch.platt) R.scale.set(R.scale.x*(1+ch.platt*.28), R.scale.y*(1-ch.platt*.5), R.scale.z*(1+ch.platt*.28));      // Kopfsprung
      if(ch.beam){
        const L = ch.beam.userData.life += dt;
        ch.beam.material.opacity = L<0.25 ? L/0.25*0.55 : Math.max(0, 0.55 - (L-0.25)*0.45);
        ch.beam.scale.set(1+L*0.3, 1, 1+L*0.3);
        if(L>1.6){ sc.remove(ch.beam); ch.beam.material.dispose(); ch.beam = null; }
      }
      // Namensschild
      if(ch.spawned){
        v.copy(ch.c.root.position).setY(ch.c.root.position.y+2.35).project(camera);
        const vis = v.z<1 && Math.abs(v.x)<0.97 && Math.abs(v.y)<0.95;
        ch.tag.style.left = ((v.x+1)/2*innerWidth)+'px';
        ch.tag.style.top = ((1-v.y)/2*innerHeight)+'px';
        ch.tag.style.opacity = vis && ch!==ausAugen ? 1 : 0;
      }
    });
  }

  /** Legende „Felder“; ändert sich, wenn die Felder doppelt zählen */
  legendeNeu(){
    const leg = $('boardLegend');
    leg.innerHTML = ''; { let gruppe = null; Object.entries(FELDER).forEach(([art,f])=>{
      if(f.gruppe!==gruppe){ gruppe = f.gruppe; const h = document.createElement('li'); h.className = 'gruppe'; h.textContent = gruppe; h.style.color = AREAS.find(a=>a.name===gruppe)?.color ?? '#ffd15c'; leg.append(h); }
      const li = document.createElement('li'), i = document.createElement('img'), d = document.createElement('span'), b = document.createElement('b'), t = document.createElement('small'); i.alt = ''; i.src = feldBild(art==='welt' ? 'welt0' : bildVon({ type:art })); b.textContent = f.name; t.textContent = textVon(art); d.append(b,t); li.append(i,d); leg.append(li); }); }
  }
  _renderHud(){
    const views = $('boardViews');
    if(!views.children.length) [['all','Ganzes Brett','#9fd8ff'],...AREAS.map((A,i)=>[i,A.name,A.color]),['mitte','Himmelskompass','#ffd15c']].forEach(([z,name,farbe])=>{
      const b = document.createElement('button'); b.type = 'button'; b.dataset.ziel = z; b.style.setProperty('--c', farbe); b.textContent = name;
      b.addEventListener('click', ()=>this.waehle(z)); views.append(b); });
    this.legendeNeu();
    const r = this.rules;
    const chips = $('hudRules'); chips.innerHTML = '';
    [['dice',r.dice],['difficulty',r.difficulty],['mode',r.mode],['coins',r.coins+'']].forEach(([k,v])=>{
      const li = document.createElement('li');
      li.textContent = k==='coins' ? sparks(r.coins) : ruleLabel(k, v);
      chips.append(li);
    });
    const ul = $('hudPlayers'); ul.innerHTML = '';
    this.members.forEach(m=>{
      const ch = this.chars.find(c=>c.m===m), area = ch.welt;
      const li = document.createElement('li');
      const dot = document.createElement('i'); dot.style.background = m.color; dot.style.color = m.color;
      const name = document.createElement('span'); name.textContent = m.name + (m.isMe?' (du)':'');
      const where = document.createElement('small'); where.textContent = AREAS[area].short; where.style.color = AREAS[area].color;
      const geld = document.createElement('b'); geld.className = 'geld'; geld.textContent = ch.muenzen; geld.title = 'Sparks';
      const cores = document.createElement('u'); li.append(dot,name,cores,where,geld); ul.append(li);
      if(m===this.me) $('hudGeld').textContent = ch.muenzen;
      ch.zeile = { li, where, geld, cores }; this.items.zeige(ch);
    });
  }
}
