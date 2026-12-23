// Zugreihenfolge und Runden: Alle Figuren sind nacheinander dran, auch die Bots, bis das Rundenlimit erreicht ist. Danach gibt es die Endwertung.
// Eine Runde ist vorbei, wenn jede Figur einmal gewürfelt hat. Ab rund 60 % der Runden zählen Plus- und Minusfelder doppelt.
import * as THREE from 'three';
import { FELDER, stelleDoppelt } from './karte/felder.js';
import { AREAS } from './board.js';
import { sparks } from './spark.js';
import { CORES } from './powercores.js';

const $ = id=>document.getElementById(id);
/** Ab diesem Anteil der Runden geben Plusfelder 6 statt 3 Sparks, Minusfelder kosten 6 statt 3 */
const DOPPELT_AB = .6;
const EILE = 2.2;                 // so viel schneller laufen die Züge der anderen, wenn „Schneller“ an ist

/** Kürzeste Wege auf dem Brett. Gelaufen wird nie zurück, darum zählt, woher man kommt. */
export class Wegweiser {
  constructor(spiel){ this.g = spiel; }
  get felder(){ return this.g.board.spaces; }
  /** Wohin geht es von Feld id weiter, wenn man von Feld von kommt? */
  weiter(von, id){ const l = this.felder[id].next, z = l.filter(i=>i!==von); return z.length ? z : l; }
  /** Felder von id (betreten von Feld von, −1: egal) bis ziel; Infinity, wenn es nicht geht. ziel: Nummer oder Funktion (Feld) → true */
  schritte(von, id, ziel){
    const da = typeof ziel==='function' ? i=>ziel(this.felder[i]) : i=>i===ziel; if(da(id)) return 0;
    const N = this.felder.length+1, war = new Set([(von+1)*N+id]); let l = [[von,id]];
    for(let n=1;l.length;n++){ const neu = []; for(const [v,i] of l) for(const z of this.weiter(v,i)){ if(da(z)) return n; const k = (i+1)*N+z; if(!war.has(k)){ war.add(k); neu.push([i,z]); } } l = neu; }
    return Infinity;
  }
  /** Felder, die eine Figur noch bis ziel laufen muss */
  vonFigur(ch, ziel){ return this.schritte(ch.vorher, ch.feld, ziel); }
}

export class Runden {
  constructor(spiel){
    this.g = spiel; this.runde = 0; this.limit = 0; this.dran = null; this.lauf = null; this.klick = null;
    try{ this.schnell = localStorage.getItem('skynest-schneller')==='1'; }catch(e){ this.schnell = false; }
    $('btnSchneller').addEventListener('click', ()=>{ this.schnell = !this.schnell; try{ localStorage.setItem('skynest-schneller', this.schnell ? '1' : '0'); }catch(e){} this._schneller(); });
    $('btnEndeLobby').addEventListener('click', ()=>$('btnBackLobby').click());
    this._schneller();
  }
  get laeuft(){ return !!this.lauf; }
  /** Bin ich dran und habe noch nicht gewürfelt? */
  get meinZug(){ return !!this.klick; }
  /** Zeitfaktor für game.update: Züge der anderen laufen auf Wunsch schneller */
  get tempo(){ return this.schnell && this.lauf && this.dran && this.dran.m!==this.g.me ? EILE : 1; }
  get doppelt(){ return this.runde>this.doppeltNach; }
  /** Nach dieser Runde zählt alles doppelt */
  get doppeltNach(){ return Math.round(this.limit*DOPPELT_AB); }
  /** Runden, die noch kommen, die laufende mitgezählt */
  get uebrig(){ return this.limit-this.runde+1; }

  /** Neues Spiel vorbereiten (vor dem Intro) */
  neu(limit){ this.stopp(); this.limit = limit; this.runde = 1; this._stand(); }
  stopp(){
    this.lauf = null; this.dran = null; this.g.imBlick = null; const k = this.klick; this.klick = null; k?.();
    stelleDoppelt(false); this.g.board && this._felderNeu();
    $('boardHud').classList.remove('warten'); $('ansage').className = ''; $('ende').classList.add('hidden');
    document.querySelectorAll('#hudPlayers .dran').forEach(e=>e.classList.remove('dran'));
  }
  /** Nach dem Intro: Spiel läuft los */
  los(){ if(!this.lauf) this._spiel(this.lauf = {}).catch(e=>console.error(e)); }

  async _spiel(lauf){
    const da = ()=>this.lauf===lauf, g = this.g;
    if(!await this._pause(lauf,.6)) return;
    for(this.runde=1; this.runde<=this.limit; this.runde++){
      if(!await this._rundenstart(lauf)) return;
      for(const ch of g.chars){
        if(!await this._zug(lauf, ch)) return;
        const letzter = this.runde===this.limit && ch===g.chars[g.chars.length-1];
        if(!letzter && !await g.cores.zugEnde()) if(!da()) return;
      }
    }
    this.runde = this.limit; if(da()) await this._ende(lauf);
  }

  /** Wartet s Sekunden Spielzeit und bis das Brett frei ist. false: Spiel vorbei */
  async _pause(lauf, s=0){
    do { const vor = this.lauf===lauf; if(!vor) return false; await this.g.laeufer.warte(s); s = .1; } while(this.lauf===lauf && (this.g.mode!=='free' || this.g.imZug));
    return this.lauf===lauf;
  }

  async _rundenstart(lauf){
    const r = this.runde, neuDoppelt = r===this.doppeltNach+1 && r>1; this._stand();
    if(neuDoppelt){ stelleDoppelt(true); this._felderNeu(); }
    const k = this.g.buehne.klang; [[523,0],[784,.12]].forEach(([f,t])=>k.ton(f,.3,.35,'triangle',t));
    if(neuDoppelt){
      k.fanfare(); this.g.zeige('all'); this.g.orbit.eigen = 0;
      this.ansage(`Runde ${r}`, 'Doppelte Felder! Plusfelder geben 6 Sparks, Minusfelder kosten 6.', 'doppelt'); return this._pause(lauf, 3.6);
    }
    this.ansage(r===this.limit ? 'Letzte Runde' : `Runde ${r}`, r===this.limit ? 'Jetzt zählt jeder Schritt!' : `von ${this.limit}`); return this._pause(lauf, r===1 ? 1.7 : 1.3);
  }

  async _zug(lauf, ch){
    const g = this.g, ich = ch.m===g.me;
    if(!await this._pause(lauf)) return false;
    this.dran = g.imBlick = ch; g.chars.forEach(c=>c.zeile?.li.classList.toggle('dran', c===ch)); this._stand();
    $('boardHud').classList.toggle('warten', !ich); $('wartetName').textContent = `${ch.m.name} ist dran`; $('wartet').style.setProperty('--c', ch.m.color);
    if(!ich) g.umschau.frei();
    g.orbit.eigen = 0; g.umschau.weg = 0; g.zeige('mine');
    for(const f of g.vorZug){ await f(ch); if(this.lauf!==lauf) return false; }
    if(ich){
      g._standort(ch); $('boardMsgKicker').textContent = 'Du bist dran · '+$('boardMsgKicker').textContent;
      const k = g.buehne.klang; [[659,0],[880,.1],[1175,.2]].forEach(([f,t])=>k.ton(f,.28,.35,'triangle',t));
    } else if(!await this._pause(lauf,.55)) return false;
    for(let versuch=0; this.lauf===lauf; versuch++){
      const feld = ch.feld, o = { id:ch.m.id, sofort:!ich };
      if(ich){ await new Promise(ok=>this.klick = ok); if(this.lauf!==lauf) return false; o.sofort = false; }
      const vorgabe = ch.vorgabe; ch.vorgabe = null;
      const r = await g.zug({ ...o, ...vorgabe }); if(this.lauf!==lauf) return false;
      if(r || ch.feld!==feld || versuch>20) break;
      ch.vorgabe ??= vorgabe; if(!await this._pause(lauf,.2)) return false;      // gar nicht erst losgelaufen (z. B. Menü dazwischen): noch einmal
    }
    return this._pause(lauf, ich ? .5 : .35);
  }
  /** Knopf „Würfeln“ gedrückt. true, wenn man wirklich dran ist */
  wuerfle(){ const k = this.klick; if(!k) return false; this.klick = null; k(); return true; }

  // ---------- Bots ----------
  /** Weg eines Bots an der Gabelung: zum Power Core, wenn er ihn (fast) bezahlen kann, sonst oft zum nächsten Shop oder irgendwohin */
  botWeg(ch, ziele, rest){
    const c = this.g.cores.aktiv, zufall = this.g.laeden.botZiel(ch, ziele) ?? ziele[(Math.random()*ziele.length)|0]; if(!c) return zufall;
    const l = ziele.map(id=>({ id, n:this.g.wegweiser.schritte(ch.feld, id, c.feld.id) })).sort((a,b)=>a.n-b.n), weit = l[0].n;
    const fehlt = this.g.cores.preis-ch.muenzen, lust = { easy:.5, normal:.8, hard:.95, pro:1 }[this.g.rules.difficulty] ?? .8;
    return fehlt<=weit*.55 && Math.random()<lust ? l[0].id : zufall;
  }

  // ---------- Anzeige ----------
  _schneller(){ $('btnSchneller').setAttribute('aria-pressed', this.schnell); }
  _stand(){ $('hudRound').textContent = `Runde ${Math.max(1,this.runde)} / ${this.limit}`; $('hudDoppelt').classList.toggle('hidden', !this.doppelt); }
  /** Bilder der Plus- und Minusfelder (3 oder 6) neu setzen */
  _felderNeu(){ this.g.board.spaces.forEach(f=>{ if(f.type==='plus' || f.type==='minus') this.g.board.zeigeFeld(f.id); }); this.g.legendeNeu(); }
  /** Große Ansage in der Mitte */
  ansage(titel, text='', art=''){ const e = $('ansage'); e.className = ''; e.innerHTML = '<b></b><span></span>'; e.firstChild.textContent = titel; e.lastChild.textContent = text; void e.offsetWidth; e.className = 'an '+art; }

  // ---------- Schluss ----------
  /** Wertung: erst Power Cores, dann Sparks */
  wertung(){ const l = [...this.g.chars].sort((a,b)=>b.cores.length-a.cores.length || b.muenzen-a.muenzen); l.forEach((ch,i)=>{ const v = l[i-1]; ch.platz = v && v.cores.length===ch.cores.length && v.muenzen===ch.muenzen ? v.platz : i+1; }); return l; }
  async _ende(lauf){
    const g = this.g, l = this.wertung(), erste = l.filter(c=>c.platz===1), k = g.buehne.klang;
    this.dran = null; $('boardHud').classList.add('warten','vorbei'); g.umschau.frei(); this.ansage('Das Spiel ist aus!', 'Wer hat die meisten Power Cores?'); k.fanfare();
    g.imBlick = erste[0]; g.orbit.eigen = 0; g.orbit.eigenDist = null; g.zeige('mine'); if(!await this._pause(lauf, 2.4)) return;
    const ol = $('endeListe'); ol.innerHTML = '';
    l.forEach((ch,i)=>{ const li = document.createElement('li'); li.style.setProperty('--c', ch.m.color); li.style.setProperty('--i', l.length-1-i); if(ch.platz===1) li.className = 'sieger';
      const p = document.createElement('b'), n = document.createElement('span'), c = document.createElement('i'), s = document.createElement('em'); p.textContent = ch.platz+'.'; n.textContent = ch.m.name+(ch.m===g.me ? ' (du)' : '');
      ch.cores.forEach(w=>{ const b = document.createElement('img'); b.src = CORES[w].bild; b.alt = CORES[w].name; c.append(b); }); s.className = 'geld'; s.textContent = ch.muenzen; li.append(p,n,c,s); ol.append(li); });
    $('endeTitel').textContent = erste.length>1 ? 'Unentschieden!' : erste[0].m===g.me ? 'Du gewinnst!' : `${erste[0].m.name} gewinnt!`;
    $('ende').classList.remove('hidden'); k.fanfare();
    while(this.lauf===lauf){ erste.forEach(c=>{ c.c.cheer(); g.ereignisse._funken(c, 34, [[1,.3,.4],[1,.85,.3],[.3,.9,.5],[.35,.65,1],[.7,.4,1]]); }); await g.laeufer.warte(2.6); }
  }
}
