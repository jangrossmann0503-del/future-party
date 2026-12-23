// Einkaufen in den zwei Läden auf dem Brett. Man kommt beim Vorbeilaufen oder Landen hinein; die Schritte laufen danach weiter.
// Gebäude und Standorte: js/karte/laden.js. Waren und Preise: js/items.js.
import * as THREE from 'three';
import { itemBild, feldBild } from './karte/feldbilder.js';
import { ladenVon } from './karte/laden.js';
import { ITEMS, TASCHE } from './items.js';
import { sparks } from './spark.js';

const $ = id=>document.getElementById(id);
const el = (art, klasse='', text='')=>{ const e = document.createElement(art); if(klasse) e.className = klasse; if(text) e.textContent = text; return e; };

export class Laeden {
  constructor(spiel){
    this.g = spiel; this.kasten = el('div','hidden'); this.kasten.id = 'laden'; $('boardHud').append(this.kasten);
    spiel.unterwegs.push((ch, feld, rest)=>rest>0 && ladenVon(feld.id) ? this.besuch(ch) : true);      // rest 0 = gelandet, das löst ereignisse.js aus
    spiel.wegHinweise.push((ch, id, rest, ziele)=>this._hinweis(ch, id, ziele));
  }
  /** „Shop: 5 Felder“ auf dem Knopf des Wegs, der am schnellsten zu einem Laden führt, solange es nicht zu weit ist */
  _hinweis(ch, id, ziele){
    const n = i=>1+this.g.wegweiser.schritte(ch.feld, i, f=>f.type==='laden'), weit = n(id); if(weit>14 || ziele.some(i=>n(i)<weit)) return null;
    const e = el('small','zumCore','Shop: '+weit+(weit===1 ? ' Feld' : ' Felder')); e.style.backgroundImage = `url("${feldBild('laden')}")`; return e;
  }
  /** Weg eines Bots zum nächsten Laden, wenn er Geld und Platz hat; sonst null */
  botZiel(ch, ziele){
    if(ch.muenzen<12 || this.g.items.voll(ch) || Math.random()<.25) return null;
    const l = ziele.map(id=>({ id, n:this.g.wegweiser.schritte(ch.feld, id, f=>f.type==='laden') })).sort((a,b)=>a.n-b.n); return l[0].n<30 ? l[0].id : null;
  }
  get E(){ return this.g.ereignisse; }

  /** Eine Figur steht vor dem Laden. true = fertig, false = Zug abgebrochen */
  async besuch(ch){
    const l = ladenVon(ch.feld), L = this.g.board.helfer.laeden.find(x=>x.id===l?.id); if(!L) return true;
    const ich = ch.m.isMe, will = ich ? null : this.g.items.wunsch(ch, L.welt); if(!ich && !will) return true;      // Bots ohne Kaufwunsch laufen einfach weiter
    const o = this.g.orbit, war = { dist:o.wantDist, pitch:o.wantPitch, yaw:o.wantYaw };
    if(!await this.g.laeufer.halt(ch)) return false; ch.richtung = L.yaw+Math.PI;
    const hoch = innerWidth<innerHeight, p = this.g.board.spaces[L.feld].pos, mitte = L.mitte.clone().lerp(p,.42).setY(L.mitte.y+(ich ? hoch ? -3.3 : -2.0 : .3)); this.E.blickAuf = ()=>mitte; this.E._weite(ich ? 12.5 : 13, .3, L.yaw+L.blick);
    L.wirt.wave(); this.E.klang.ton(1319,.5,.3,'sine'); this.E.klang.ton(1047,.7,.3,'sine',.16);      // Türglocke
    try{ return ich ? await this._einkauf(ch, L) : await this._bot(ch, L, will); }
    finally { this.kasten.classList.add('hidden'); this.E.blickAuf = null; ch.richtung = null; Object.assign(o,{ wantDist:war.dist, wantPitch:war.pitch, wantYaw:war.yaw }); }
  }

  /** Bezahlen und einpacken; gibt das Versprechen zurück, das endet, wenn die Sparks geflogen sind */
  _kaufe(ch, L, id){
    const r = this.g.laeufer.muenze(ch, -ITEMS[id].preis); this.g.items.gib(ch, id); L.wirt.cheer();
    this.E.klang.ton(1175,.09,.4,'square',.05); this.E.klang.ton(1568,.35,.4,'square',.14); this.E._funken(ch, 18, [[1,.78,.25],[1,.92,.6]]); return r;
  }
  async _bot(ch, L, id){
    if(!await this.E.warte(.5)) return false;
    this.E._karte(ch, null, { titel:L.name, text:`${ch.m.name} kauft: ${ITEMS[id].name} für ${sparks(ITEMS[id].preis)}.`, bild:itemBild(id) });
    const r = await this._kaufe(ch, L, id); this.E._karteWeg(); return r;
  }

  async _einkauf(ch, L){
    const K = this.kasten, waren = Object.keys(ITEMS).filter(id=>ITEMS[id].welt.includes(L.welt)); K.style.setProperty('--c', L.farbe); K.innerHTML = ''; let zahlt = Promise.resolve(true);
    const kopf = el('header'), geld = el('b','geld'), tasche = el('span','plaetze'), reihe = el('div','waren'), fuss = el('footer'), hinweis = el('p'), weiter = el('button','weiter','Weitergehen');
    kopf.append(el('h3','',L.name), geld, tasche); weiter.type = 'button'; fuss.append(hinweis, weiter); K.append(kopf, reihe, fuss);
    const knoepfe = waren.map((id,i)=>{ const A = ITEMS[id], b = el('button'), m = el('img'), pr = el('span','geld preis',''+A.preis); b.type = 'button'; b.style.setProperty('--f',A.farbe); m.src = itemBild(id); m.alt = ''; b.append(m, el('b','',A.name), el('small','',A.text), pr); b.addEventListener('click',()=>this.E.offen?.({ wert:id })); reihe.append(b); return b; });
    weiter.addEventListener('click',()=>this.E.offen?.({ wert:'weiter' }));
    const warum = id=>this.g.items.voll(ch) ? 'Deine Tasche ist voll. Setz erst ein Item ein.' : ch.muenzen<ITEMS[id].preis ? `Dafür fehlen dir noch ${sparks(ITEMS[id].preis-ch.muenzen)}.` : '';
    const stand = ()=>{ geld.textContent = ch.muenzen; tasche.innerHTML = ''; tasche.title = 'Deine Tasche'; for(let i=0;i<TASCHE;i++){ const id = this.g.items.tasche(ch)[i], s = el('i'); if(id) s.style.backgroundImage = `url("${itemBild(id)}")`; s.classList.toggle('da',!!id); tasche.append(s); } knoepfe.forEach((b,i)=>b.classList.toggle('zu',!!warum(waren[i]))); };
    hinweis.textContent = this.g.items.voll(ch) ? 'Deine Tasche ist voll.' : 'Such dir etwas aus. Einsetzen kannst du es vor deinem nächsten Wurf.'; stand();
    K.classList.remove('hidden'); K.style.animation = 'none'; void K.offsetWidth; K.style.animation = '';
    for(;;){
      this.E.auswahl = [...waren,'weiter'].map(id=>({ wert:id })); const w = await new Promise(ok=>{ this.E.offen = ok; }); this.E.offen = null; this.E.auswahl = null;
      if(!w) return false; if(w.wert==='weiter') break;
      const nein = warum(w.wert), b = knoepfe[waren.indexOf(w.wert)];
      if(nein){ hinweis.textContent = nein; this.E.klang.ton(196,.2,.35,'square'); b.classList.remove('wackel'); void b.offsetWidth; b.classList.add('wackel'); continue; }
      zahlt = this._kaufe(ch, L, w.wert); hinweis.textContent = `${ITEMS[w.wert].name} gekauft!`; b.classList.remove('gekauft'); void b.offsetWidth; b.classList.add('gekauft'); stand();
    }
    K.classList.add('hidden'); L.wirt.wave(); return zahlt;      // erst weiterlaufen, wenn bezahlt ist
  }
}
