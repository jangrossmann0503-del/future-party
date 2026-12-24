// Slotmaschine: lost auf dem Spielbrett das nächste Minispiel aus. Eine senkrechte Walze mit den Bildern der Spiele dreht sich nach unten,
// wird langsamer, bleibt unter der roten Linie stehen, und das Bild wächst auf den ganzen Bildschirm. Darüber legt sich der Ladebildschirm.
// Aussehen: style.css, Abschnitt „Slotmaschine“. Aufruf: `minispiel()` in js/ereignisse.js, weggeräumt wird sie in js/main.js (game.onMinispiel).
import { MINISPIELE } from './minigames/index.js';

const DREH = 3.7, SCHAU = 1.5, RUNDEN = 30;      // Sekunden fürs Drehen, Sekunden zum Anschauen, so viele Kacheln laufen mindestens durch
const WINKEL = 49*Math.PI/180;                   // Abstand der Kacheln auf der Walze
export const spielbild = id=>`bilder/minispiele/${id}.webp`;
const { sin, cos, exp, PI, min, max, floor, random } = Math;
const mische = l=>{ l = [...l]; for(let i=l.length-1;i>0;i--){ const j = (random()*(i+1))|0; [l[i],l[j]] = [l[j],l[i]]; } return l; };
const neu = (tag, klasse, ...kinder)=>{ const e = document.createElement(tag); if(klasse) e.className = klasse; e.append(...kinder); return e; };

/** Weg der Walze (0…1): kurz anfahren, dann lange ausrollen. Einmal aufaddiert, damit nichts springt. */
const WEG = (()=>{ const n = 240, l = [0]; for(let i=1;i<=n;i++){ const k = (i-.5)/n; l.push(l[i-1]+min(1,k/.1)*(1-k)**1.5); } return l.map(x=>x/l[n]); })();
const weg = k=>{ const x = max(0,min(1,k))*(WEG.length-1), i = min(WEG.length-2,floor(x)); return WEG[i]+(WEG[i+1]-WEG[i])*(x-i); };

export class Slotmaschine {
  constructor(){
    this.el = neu('div','hidden'); this.el.id = 'slot'; this.el.setAttribute('role','status'); document.body.append(this.el);
    this.bilder = new Map(MINISPIELE.map(m=>{ const b = new Image(); b.src = spielbild(m.id); return [m.id,b]; }));      // vorladen, damit beim Drehen nichts fehlt
  }

  /**
   * Dreht die Walze bis zum Spiel id. Rückgabe: false bei Abbruch. Danach füllt das Bild den Bildschirm, bis `weg()` kommt.
   * auswahl: Kennungen der Spiele auf der Walze, wer: { name, ich, farbe }, titel und icon: das Feld, farbe: Farbe des Felds
   * zusatz: Satz hinter der Beschreibung, klang: Geräusche der Würfelbühne, fahre(s,fn) und warte(s): Uhr des Spiels
   */
  async dreh({ id, auswahl, wer, titel, icon, farbe, zusatz='', klang, fahre, warte }){
    const M = i=>MINISPIELE.find(m=>m.id===i), ring = mische(new Set([id,...auswahl])); while(ring.length<8) ring.push(...ring);
    const n = ring.length, nr = ring.indexOf(id), ziel = nr+Math.max(1,Math.ceil((RUNDEN-nr)/n))*n;
    const { kacheln, walze, hebel, name, text, fenster } = this._baue({ ring, M, wer, titel, icon, farbe });
    const hoch = kacheln[0].el.offsetHeight, radius = hoch*1.17;
    const stelle = (pos, tempo)=>kacheln.forEach((k,i)=>{
      let d = (pos-i)%n; if(d>n/2) d -= n; if(d<-n/2) d += n;
      const a = d*WINKEL, da = Math.abs(a)<PI*.52; k.el.style.visibility = da ? 'visible' : 'hidden'; if(!da) return;
      k.el.style.transform = `translateZ(${-radius}px) rotateX(${-a}rad) translateZ(${radius}px)`;
      k.schatten.style.opacity = min(.85,(1-cos(a))*1.5).toFixed(3); k.schliere.style.opacity = tempo.toFixed(3);
    });
    stelle(0,0);
    if(!await warte(.45)) return false;
    // Hebel ziehen
    klang.zisch(900,.22,.5,1.4,0,.45);
    if(!await fahre(.2, k=>hebel.style.setProperty('--zug',k*k))) return false;
    klang.klack(.8); this.el.classList.add('dreht');
    const ende = ziel+.2; let alt = 0, letzter = -1, gezogen = 1;
    if(!await fahre(DREH, k=>{
      const p = weg(k)*ende, v = max(0,(weg(k+.004)-weg(k-.004))/.008*ende/DREH);      // Kacheln je Sekunde
      stelle(p, max(0,min(1,(v-3)/7)));
      gezogen = max(0,1-k*DREH/.45); hebel.style.setProperty('--zug',gezogen*gezogen);
      const t = floor(p+.5); if(t!==alt && k*DREH-letzter>.05){ letzter = k*DREH; const ruhig = 1-min(1,v/14); klang.ton(300+ruhig*260,.05,.2+.25*ruhig,'triangle'); klang.zisch(2200,.03,.16+.3*ruhig,2); } alt = t;
    })) return false;
    // Einrasten: ein Stück zu weit, dann zurück
    klang.klack(1); this.el.classList.remove('dreht');
    if(!await fahre(.34, k=>stelle(ziel+.2*exp(-5*k)*cos(k*9)*(1-k),0))) return false;
    stelle(ziel,0);
    const treffer = kacheln[ring.indexOf(id)]; treffer.el.classList.add('treffer');
    this.el.classList.add('fest'); name.textContent = M(id).name; text.textContent = M(id).text+(zusatz ? ' '+zusatz : ''); klang.fanfare();
    if(!await warte(SCHAU)) return false;
    // Hinein: das Bild wächst aus dem Fenster auf den ganzen Bildschirm
    const r = treffer.el.getBoundingClientRect(), voll = neu('div','slot-voll'); voll.append(this.bilder.get(id).cloneNode()); voll.firstChild.alt = ''; this.el.append(voll);
    klang.zisch(260,.6,.7,.8,0,7);
    const wachse = k=>{ const e = k*k*(3-2*k), s = voll.style; s.left = r.left*(1-e)+'px'; s.top = r.top*(1-e)+'px'; s.width = r.width+(innerWidth-r.width)*e+'px'; s.height = r.height+(innerHeight-r.height)*e+'px'; s.borderRadius = 22*(1-e)+'px'; };
    wachse(0); if(!await fahre(.55, wachse)) return false;
    voll.removeAttribute('style'); this.bleibt = true; return true;
  }

  _baue({ ring, M, wer, titel, icon, farbe }){
    const el = this.el; this.weg(); el.style.setProperty('--c', farbe);
    const kacheln = ring.map(id=>{
      const bild = this.bilder.get(id), b = bild.cloneNode(); b.alt = '';
      // Schlieren bei Tempo: dasselbe Bild auf wenige Zeilen gestaucht und wieder auseinandergezogen
      const schliere = neu('canvas','slot-schliere'); schliere.width = 96; schliere.height = 5; if(bild.naturalWidth) schliere.getContext('2d').drawImage(bild,0,0,96,5);
      const schatten = neu('i','slot-schatten'), k = neu('div','slot-kachel', b, neu('b','',M(id).name), schliere, schatten); return { el:k, schatten, schliere };
    });
    const walze = neu('div','slot-walze', ...kacheln.map(k=>k.el)), fenster = neu('div','slot-fenster', walze, neu('i','slot-glas'));
    const pfeile = ()=>neu('div','slot-pfeile', ...[0,1].map(i=>{ const p = neu('i'); p.style.setProperty('--i',i); return p; }));
    // Lämpchen rings um den Kasten
    const lampen = neu('div','slot-lampen'), L = (x,y)=>{ const i = neu('i', lampen.children.length%2 ? 'b' : ''); i.style.left = x+'%'; i.style.top = y+'%'; lampen.append(i); };
    for(let i=0;i<14;i++) L(i/14*100,0); for(let i=0;i<10;i++) L(100,i/10*100); for(let i=0;i<14;i++) L(100-i/14*100,100); for(let i=0;i<10;i++) L(0,100-i/10*100);
    const bild = neu('img'); bild.src = icon; bild.alt = ''; const kl = neu('small','',wer.ich ? 'Du' : wer.name); kl.style.setProperty('--s', wer.farbe);
    const name = neu('b','','Welches Spiel kommt dran?'), text = neu('span','','Alle spielen mit.'), hebel = neu('div','slot-hebel', neu('i','stange'), neu('i','kugel'));
    el.append(neu('div','slot-maschine',
      neu('div','slot-schild', bild, neu('div','', kl, neu('h3','',titel))),
      neu('div','slot-kasten', lampen, pfeile(), fenster, pfeile(), neu('i','slot-linie'), hebel),
      neu('div','slot-info', name, text)));
    el.classList.remove('hidden'); return { kacheln, walze, hebel, name, text, fenster };
  }
  /** Zug abgebrochen (Lobby, Menü). Wächst das Bild gerade in den Ladebildschirm hinüber, bleibt es noch stehen. */
  abbruch(){ if(!this.bleibt) this.weg(); }
  weg(){ this.bleibt = false; this.el.className = 'hidden'; this.el.replaceChildren(); }
}
