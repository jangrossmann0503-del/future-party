// Alle Minispiele an einer Stelle: Liste + Starter fürs Hauptspiel (js/main.js).
//
// Neues Minispiel hinzufügen: Klasse mit start({players,difficulty,onFinish,onAgain,onExit}), update(dt,camera), stop()
// und .scene schreiben und unten in MINISPIELE eintragen. Geladen wird ein Spiel erst, wenn es gestartet wird.
import * as THREE from 'three';
import { getFx, helfer } from './common.js';
import { NetzLauf } from './netz.js';
import { serie } from './serie.js';
import { istTouch } from './neu.js';

const kulisse = g=>g.arena.world;
// einzeln: Das Spiel hat von sich aus nur eine Partie. Mit runden (Party-Mix) läuft es über serie.js mehrmals.
export const MINISPIELE = [
  { id:'kartoffel', einzeln:true, name:'Hot Potato', min:2, max:8, text:'Gib die Kartoffel weiter, bevor sie knallt.',
    lade:()=>import('./kartoffel.js').then(m=>m.HotPotato) },
  { id:'jerusalem', einzeln:true, name:'Reise nach Jerusalem', min:2, max:8, text:'Musik aus? Schnapp dir einen Platz!',
    lade:()=>import('./jerusalem.js').then(m=>m.MusicalSeats) },
  { id:'glasbruecke', einzeln:true, name:'Glass Bridge', min:2, max:8, text:'Nur eine von zwei Platten hält.',
    lade:()=>import('./glasbruecke.js').then(m=>m.GlassBridge), ausblenden:g=>[g.bridge?.group, kulisse(g)] },
  { id:'rotlicht', einzeln:true, name:'Red Light, Green Light', min:2, max:8, text:'Lauf bei Grün, steh bei Rot. Der Wächter zielt.',
    lade:()=>import('./rotlicht.js').then(m=>m.RedLightGuard), ausblenden:g=>[g.w?.world] },
  { id:'bikeline', name:'Bike Cut', min:2, max:8, text:'Schneide den anderen mit deiner Lichtspur den Weg ab.',
    lade:()=>import('./bikeline.js').then(m=>m.BikeLine), ausblenden:g=>[kulisse(g)], hoehe:6 },
  { id:'huetchen', name:'Guess the Ball', min:2, max:8, text:'Unter welchem Becher liegt die Plasmakugel?',
    lade:()=>import('./huetchen.js').then(m=>m.ShellGame), ausblenden:g=>[kulisse(g)] },
  { id:'buzzershot', name:'Buzzer Shot', min:2, max:8, text:'Stopp die Zeit im Kopf, der Timer verschwindet.',
    lade:()=>import('./buzzershot.js').then(m=>m.BuzzerShot), ausblenden:g=>[kulisse(g)] },
  { id:'eisscholle', name:'Ice Punch', min:2, max:8, text:'Schubs die anderen vom schmelzenden Eis.',
    lade:()=>import('./eisscholle.js').then(m=>m.IceFloe), ausblenden:g=>[kulisse(g)] },
  { id:'lavarun', name:'Lava Run', min:2, max:8, text:'Spring nach oben, bevor die Lava dich holt.',
    lade:()=>import('./lavarun.js').then(m=>m.LavaRun), ausblenden:g=>[kulisse(g)], hoehe:60 },
  { id:'treppenlauf', name:'Treppenlauf', min:2, max:8, text:'Renn die Treppe hoch, weich Fässern und Sofas aus und bleib im Bild.',
    lade:()=>import('./treppenlauf.js').then(m=>m.StairRun), ausblenden:g=>[kulisse(g)] },
  { id:'sniperrun', einzeln:true, name:'Sniper Run', min:2, max:8, text:'Von Deckung zu Deckung. Oben zielt der Scharfschütze.',
    lade:()=>import('./sniperrun.js').then(m=>m.SniperRun), hoehe:6 },
  // ---- seit 24.12.2026, alle auf basis.js und kulisse.js aufgebaut ----
  { id:'sparkregen', name:'Spark-Regen', min:2, max:8, text:'Es regnet Sparks! Sammel mehr als alle anderen.',
    lade:()=>import('./sparkregen.js').then(m=>m.SparkRain), ausblenden:g=>[kulisse(g)] },
  { id:'parcours', name:'Hindernislauf', min:2, max:8, text:'Vier Welten, neun Hindernisse pro Strecke. Wer im Ziel ist, spukt den anderen hinterher.',
    lade:()=>import('./parcours.js').then(m=>m.Parcours), ausblenden:g=>[kulisse(g)] },
  { id:'raketen', name:'Raketenhagel', min:2, max:8, text:'Raus aus den roten Kreisen! Zur Not hilft dein Schild, aber der lädt lange.',
    lade:()=>import('./raketen.js').then(m=>m.RocketRain), ausblenden:g=>[kulisse(g)] },
  { id:'boxen', name:'Boxhandschuh', min:2, max:8, text:'Federhandschuh ausfahren und alle von der Bühne boxen.',
    lade:()=>import('./boxen.js').then(m=>m.BoxingArena), ausblenden:g=>[kulisse(g)] },
  { id:'farben', name:'Farbboden', min:2, max:8, text:'Schnell auf die richtige Farbe, der Rest fällt weg!',
    lade:()=>import('./farben.js').then(m=>m.ColorFloor), ausblenden:g=>[kulisse(g)] },
  { id:'wasfehlt', name:'Was fehlt?', min:2, max:8, text:'Gut merken, Vorhang zu, und dann: Was ist weg?',
    lade:()=>import('./wasfehlt.js').then(m=>m.MissingThing), ausblenden:g=>[kulisse(g)] },
  { id:'wand', name:'Hole in the Wall', min:2, max:8, text:'Durchs Loch laufen, springen oder ducken, bevor dich die Wand schiebt.',
    lade:()=>import('./wand.js').then(m=>m.HoleWall), ausblenden:g=>[kulisse(g)] },
  { id:'autochaos', name:'Autochaos', min:2, max:8, text:'Schubs die anderen vor die Autos und lass dich selbst nicht erwischen.',
    lade:()=>import('./autochaos.js').then(m=>m.CarChaos), ausblenden:g=>[kulisse(g)] },
  { id:'tueren', name:'Türchaos', min:2, max:8, text:'Zwei, drei, vier, fünf Türen, und immer nur eine ist richtig. Wer ist zuerst durch?',
    lade:()=>import('./tueren.js').then(m=>m.DoorChaos), ausblenden:g=>[kulisse(g)] },
  { id:'nah', name:'Nah dran', min:2, max:8, text:'Riesig vergrößert, die Kamera zoomt heraus: Was ist das?',
    lade:()=>import('./nah.js').then(m=>m.CloseUp), ausblenden:g=>[kulisse(g)] },
  { id:'strecke', name:'Blindlauf', min:2, max:8, text:'50 Meter laufen, aber die Markierungen hören bei 15 auf. Wer hat das beste Gefühl?',
    lade:()=>import('./strecke.js').then(m=>m.BlindRun), ausblenden:g=>[kulisse(g)] },
  { id:'hantel', name:'Muskelprobe', min:2, max:8, text:'Halte die Hantel oben, sie wird immer schwerer! Reaktion, Rhythmus, Power.',
    lade:()=>import('./hantel.js').then(m=>m.DumbbellHold), ausblenden:g=>[kulisse(g)] },
  { id:'rundlauf', name:'Rundlauf', min:2, max:8, text:'Schlagen, um den Tisch rennen, anstellen. Wer den Ball verfehlt, ist raus!',
    lade:()=>import('./rundlauf.js').then(m=>m.RoundTheTable), ausblenden:g=>[kulisse(g)] },
  { id:'verstecken', name:'Verstecken', min:2, max:8, text:'Einer sucht, alle anderen verstecken sich. Aber der Sucher hat nur wenige Versuche!',
    lade:()=>import('./verstecken.js').then(m=>m.HideAndSeek), ausblenden:g=>[kulisse(g)] },
  { id:'parkour', name:'Parkour', min:2, max:8, text:'Über die Dächer der Neonstadt: Doppelsprung, Seilrutsche, Trampolin. Wer ist zuerst im Ziel?',
    lade:()=>import('./parkour.js').then(m=>m.Parkour), ausblenden:g=>[kulisse(g)] },
  { id:'memory', name:'Memory', min:2, max:8, text:'Muster einprägen und nachtippen. Und dann dreht sich auch noch die Wand!',
    lade:()=>import('./memory.js').then(m=>m.PatternMemory), ausblenden:g=>[kulisse(g)] },
  { id:'draht', name:'Heißer Draht', min:2, max:8, text:'Führ deine Kugel durchs Labyrinth. Berührst du die Wand, macht es bzzt!',
    lade:()=>import('./draht.js').then(m=>m.HotWire), ausblenden:g=>[kulisse(g)] },
  { id:'krone', name:'Krone klauen', min:2, max:8, text:'Schnapp dir die Krone und lauf! Alle anderen jagen dich.',
    lade:()=>import('./krone.js').then(m=>m.CrownGrab), ausblenden:g=>[kulisse(g)] },
  { id:'geister', name:'Geisterjäger', min:2, max:8, text:'Lösch mit der Taschenlampe Geister aus und sammle Punkte.',
    lade:()=>import('./geister.js').then(m=>m.GhostHunt), ausblenden:g=>[kulisse(g)] },
  { id:'schaetzen', name:'König der Wahrheit', min:2, max:8, text:'Wie viele Eulen sind im Bild? Wer am besten schätzt, gewinnt.',
    lade:()=>import('./schaetzen.js').then(m=>m.TruthKing), ausblenden:g=>[kulisse(g)] },
  { id:'erobern', name:'Farbe erobern', min:2, max:8, text:'Zwei Teams färben den Boden. Die größte Fläche gewinnt.',
    lade:()=>import('./erobern.js').then(m=>m.PaintWar), ausblenden:g=>[kulisse(g)] },
  { id:'fussball', name:'Fußball', min:2, max:8, text:'Schießt Tore! Mit Feuerball, Riesentor und Grätsche.',
    lade:()=>import('./fussball.js').then(m=>m.NeonSoccer), ausblenden:g=>[kulisse(g)] },
  { id:'kanonen', name:'Kanonen-Festung', min:2, max:8, text:'Ein Team schießt die Festung ab, das andere fängt die Kugeln.',
    lade:()=>import('./kanonen.js').then(m=>m.CannonFort), ausblenden:g=>[kulisse(g)] },
  { id:'dreibein', name:'Dreibein-Lauf', min:2, max:8, text:'Zusammengebunden ins Ziel: Alle drücken gleichzeitig dieselbe Taste.',
    lade:()=>import('./dreibein.js').then(m=>m.ThreeLegged), ausblenden:g=>[kulisse(g)] },
  { id:'rad', name:'Fahrradrennen', min:2, max:8, text:'Links, rechts, links! Staffel auf dem Rad mit Turbofeldern.',
    lade:()=>import('./rad.js').then(m=>m.BikeRelay), ausblenden:g=>[kulisse(g)] },
  { id:'huckepack', name:'Huckepack-Rennen', min:2, max:8, text:'Einer läuft, einer lenkt. Nur zusammen schafft ihr die Kurven.',
    lade:()=>import('./huckepack.js').then(m=>m.PiggyBack), ausblenden:g=>[kulisse(g)] },
  { id:'rhythmus', name:'Rhythmus', min:2, max:8, text:'Jeder im Team spielt eigene Tasten. Haltet die Serie!',
    lade:()=>import('./rhythmus.js').then(m=>m.RhythmDuel), ausblenden:g=>[kulisse(g)] },
  { id:'kochen', name:'Kochduell', min:2, max:8, text:'Zutaten in der richtigen Reihenfolge in den Topf werfen.',
    lade:()=>import('./kochen.js').then(m=>m.CookOff), ausblenden:g=>[kulisse(g)] },
  { id:'pilot', name:'Blinder Pilot', min:2, max:8, text:'Der Lotse sieht die Wände, der Pilot nur die Pfeile.',
    lade:()=>import('./pilot.js').then(m=>m.BlindPilot), ausblenden:g=>[kulisse(g)] },
  { id:'unterschied', name:'Finde den Unterschied', min:2, max:8, text:'Zwei Bilder, viele Fehler. Welches Team findet sie zuerst?',
    lade:()=>import('./unterschied.js').then(m=>m.SpotDiff), ausblenden:g=>[kulisse(g)] },
  { id:'pizza', name:'Pizza-Bäckerei', min:2, max:8, text:'Nur einer kennt die Bestellung. Belegt sie trotzdem richtig!',
    lade:()=>import('./pizza.js').then(m=>m.PizzaBakery), ausblenden:g=>[kulisse(g)] },
  { id:'hockey', name:'Neon-Hockey', min:2, max:8, text:'Airhockey eins gegen eins. Wer schießt zuerst fünf Tore?',
    lade:()=>import('./hockey.js').then(m=>m.NeonHockey), ausblenden:g=>[kulisse(g)] },
  { id:'duell', name:'Neon-Duell', min:2, max:8, text:'Wer drückt schneller? Rot ist eine Falle.',
    lade:()=>import('./duell.js').then(m=>m.NeonDuel), ausblenden:g=>[kulisse(g)] },
  { id:'sumo', name:'Kugel-Sumo', min:2, max:8, text:'Ramm deinen Gegner mit der Riesenkugel von der Scheibe.',
    lade:()=>import('./sumo.js').then(m=>m.BallSumo), ausblenden:g=>[kulisse(g)] },
  { id:'stapel', name:'Stapelturm', min:2, max:8, text:'Lass die Etagen genau fallen. Wer hat zuerst zwanzig?',
    lade:()=>import('./stapel.js').then(m=>m.StackTower), ausblenden:g=>[kulisse(g)] },
  { id:'panzer', name:'Prallpanzer', min:2, max:8, text:'Panzerduell im Labyrinth. Die Kugeln prallen ab!',
    lade:()=>import('./panzer.js').then(m=>m.BounceTanks), ausblenden:g=>[kulisse(g)] },
];
/** Gruppen der Spielauswahl, sortiert wie in Jans Liste. Was in keiner Teamgruppe steht, ist „Alle gegen alle“. */
const TEAMGROESSE = {
  1:['hockey','duell','sumo','stapel','panzer'],
  2:['rhythmus','kochen','huckepack','pilot','pizza','erobern','unterschied','rad'],
  3:['kanonen','dreibein','fussball'],
};
export const GRUPPEN = [{ id:0, name:'Alle gegen alle' }, { id:1, name:'1 gegen 1' }, { id:2, name:'2 gegen 2' }, { id:3, name:'3 gegen 3' }];
export const gruppeVon = id => +(Object.keys(TEAMGROESSE).find(k=>TEAMGROESSE[k].includes(id)) || 0);
/** Pausiert: taucht nirgends auf und wird nie ausgelost, der Code bleibt aber da. Zum Zurückholen die Zeilen nach MINISPIELE verschieben. (Russisch Roulette: Jan, 25.12.2026) */
export const PAUSIERT = [
  { id:'roulette', name:'Russisch Roulette', min:2, max:8, text:'Renn in eine Kammer der Riesentrommel. Klick heißt Glück, Bumm heißt Abflug.',
    lade:()=>import('./roulette.js').then(m=>m.Roulette), ausblenden:g=>[kulisse(g)] },
];
export const minispiel = id => MINISPIELE.find(m=>m.id===id) || PAUSIERT.find(m=>m.id===id);

/** Hält immer nur ein Minispiel im Speicher. */
export class MinispielStarter {
  constructor({ renderer, getVolume, uebersetze }){ helfer.uebersetze = uebersetze; this.renderer = renderer; this.getVolume = getVolume; this.spiel = null; this.pause = false; this._merkeShader();
    this._frei = false; addEventListener('keydown', e=>this._mausFang(e)); addEventListener('mousedown', ()=>{ this._frei = false; }, true);
    document.addEventListener('pointerlockchange', ()=>{ if(!document.pointerLockElement) this._frei = true; });
  }
  /**
   * Viele Effekte (Knall, Funken, Schilder) legen ihr Material neu an und werfen es weg. Mit dem letzten verschwindet auch der Shader,
   * und beim nächsten Mal wird er neu übersetzt: ein Ruckler. Darum bleibt je Shader ein Material bis zum Ende des Spiels am Leben.
   */
  _merkeShader(){
    const weg = THREE.Material.prototype.dispose, R = this.renderer, halt = this.halt = new Map();
    THREE.Material.prototype.dispose = function(){ const p = R.properties.has(this) && R.properties.get(this).currentProgram; if(p && (!halt.has(p.cacheKey) || halt.get(p.cacheKey)===this)){ halt.set(p.cacheKey,this); return; } weg.call(this); };
    this._loslassen = ()=>{ const l = [...halt.values()]; halt.clear(); l.forEach(m=>weg.call(m)); };
  }
  /**
   * Maus einfangen, sobald man losläuft. Sonst stößt der Zeiger beim Umschauen an den Bildrand,
   * und man kann sich weder als Spieler noch als Geist ganz umdrehen. Nach Esc bleibt sie frei, bis man klickt.
   */
  _mausFang(e){
    const g = this.spiel; if(!g?.active || this.pause || e.repeat || document.pointerLockElement || this._frei || istTouch() || !/^(Key[WASD]|Space|Arrow)/.test(e.code)) return;
    if(e.target?.closest?.('input,textarea') || document.querySelector('dialog[open]')) return;
    if(g.I?.freieMaus || g.pod || g.podium || !g.camYaw && g.camYaw!==0 || ['intro','bereit','end','ende','tafel'].includes(g.phase) || g._ichSchuetze?.() || !(g._third || g._thirdActive)?.call(g)) return;
    try{ const el = document.body, r = el.requestPointerLock?.({ unadjustedMovement:true }); r?.catch?.(()=>{ try{ el.requestPointerLock()?.catch?.(()=>{}); }catch(x){} }); }catch(x){}
  }
  get scene(){ return this.spiel?.scene; }
  get glow(){ return getFx().lights ? 0.35 : 0.15; }

  /** online: Angaben für den NetzLauf (siehe netz.js). Dann rechnen alle Geräte dasselbe Spiel */
  async lade(id, online){
    const def = this.def = minispiel(id);
    if(!def) throw new Error('Unbekanntes Minispiel: '+id);
    const Klasse = await def.lade();
    this.weg();
    const netz = this.netz = online ? new NetzLauf(online) : null, bau = ()=>new Klasse({ getVolume:this.getVolume });
    const g = this.spiel = netz ? netz.rechne(bau) : bau();
    if(netz) await g.geladen;
    if(this.spiel!==g) return;
    // Umgebungslicht für glänzende Materialien. Manche Kulissen machen es schwarz und werden dafür kurz ausgeblendet.
    const hide = (def.ausblenden?.(g) || []).filter(Boolean); hide.forEach(o=>o.visible = false);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.env = pm.fromScene(g.scene, 0.04, 0.5, 3000, { position:new THREE.Vector3(0, def.hoehe||0, 0) });
    pm.dispose(); hide.forEach(o=>o.visible = true);
    g.scene.environment = this.env.texture; g.scene.environmentIntensity = 0.4;
  }
  /** opts: { players, difficulty, runden?, onFinish, onAgain?, onExit }. Ohne onAgain gibt es am Ende kein „Nochmal“. */
  start(opts, camera){
    const g = this.spiel, netz = this.netz; helfer.schnell = null;
    g.serie = opts.runden>1 && this.def.einzeln ? serie(g, opts, opts.runden, f=>{ f(); netz?.leise(g); }) : null;
    this.pausiere(false); this._frei = false;
    // Die Spiele benutzen teils gleiche Klassennamen: nur das CSS des laufenden Spiels darf aktiv sein
    document.querySelectorAll('style[id^="mg-css"],#rl-css,#es-css,#sr-css').forEach(s=>s.remove());
    if(this.netz) this.netz.starte(this.spiel, ()=>this.spiel.start(opts), camera); else this.spiel.start(opts);
  }
  update(dt, camera){ if(this.netz) this.netz.bild(dt, camera); else if(!this.pause) this.spiel?.update(dt, camera); }
  _toene(){ return Object.values(this.spiel || {}).map(x=>x?.ctx).filter(c=>c instanceof AudioContext); }
  /** Online gibt es keine Pause, das Spiel läuft für die anderen weiter */
  pausiere(an){
    if(this.netz){ if(an) try{ document.exitPointerLock?.(); }catch(e){} return; }
    // Buzzer Shot misst mit der echten Uhr: Die Pause wird danach herausgerechnet
    if(an && !this.pause) this._seit = performance.now();
    if(!an && this.pause && typeof this.spiel?._start==='number') this.spiel._start += performance.now() - this._seit;
    this.pause = an;
    if(an) try{ document.exitPointerLock?.(); }catch(e){}
    this._toene().forEach(c=>(an ? c.suspend() : c.resume()).catch(()=>{}));
  }
  /** Spiel beenden und Grafikspeicher freigeben */
  weg(){
    const g = this.spiel; if(!g) return;
    this.pause = false; g.stop(); this.netz?.ende(); this.netz = null;
    this._toene().forEach(c=>c.close().catch(()=>{}));
    document.body.classList.remove('nx-ohne-hilfe');
    g.scene.traverse(o=>{
      o.geometry?.dispose?.(); o.shadow?.map?.dispose?.();
      [].concat(o.material || []).forEach(m=>{ Object.values(m).forEach(t=>t?.isTexture && t.dispose()); m.dispose?.(); });
      if(o.isInstancedMesh) o.dispose();
    });
    this._loslassen();
    this.env?.dispose(); this.env = null; this.spiel = null;
  }
}
