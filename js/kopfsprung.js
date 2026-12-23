// Kopfsprung: Wer an einer anderen Figur vorbeiläuft, springt ihr auf den Kopf und klaut ihr einen Spark.
// Wer genau auf ihrem Feld landet, klaut drei. Ein Schutzschild hält den Diebstahl ab.
import * as THREE from 'three';

export const KLAU = { vorbei:1, gelandet:3 };
const KOPF = 1.62;               // so hoch über den Füßen landet man (die Figur wird dabei gestaucht)
const HOCH = 1.5;

export class Kopfsprung {
  constructor(spiel){ this.g = spiel; }
  /** Wer steht auf dem Feld und kann getroffen werden? In Teams beklaut man sich nicht. */
  opfer(ch, id){ return this.g.chars.filter(c=>c!==ch && c.feld===id && !(this.g.rules.mode==='teams' && c.area===ch.area)); }

  /** Springt nacheinander auf alle Köpfe. letztes: hier endet der Lauf, danach geht es neben die Figur auf das Feld. false bei Abbruch */
  async springe(ch, opfer, id, letztes, neben){
    const L = this.g.laeufer, k = this.g.buehne.klang;
    for(const [i,o] of opfer.entries()){
      const ziel = o.c.root.position.clone(); ziel.y += KOPF;
      if(!await L.sprung(ch, ziel, .42, HOCH)) return false;
      L.setze(ch, id, i ? ch.vorher : ch.feld);
      // Treffer: Figur wird platt, federt zurück
      k.ton(190,.26,.7,'square',0,3.2); k.ton(95,.2,.8,'sine',0,.6); this.g.ereignisse._ring(ziel, '#fff3b0', 1.7);
      o.stauch = 0; o.c.wave(); const n = letztes ? KLAU.gelandet : KLAU.vorbei;
      if(o.schild){ if(!await this.g.ereignisse._schutz(o)) return false; continue; }
      const beute = Math.min(n, o.muenzen);
      if(beute) neben.push(L.muenze(o, -beute, true), L.muenze(ch, beute, true));
      k.ton(1175,.09,.35,'square',.1); if(beute>1) k.ton(1568,.16,.35,'square',.2);
      if(!await L.warte(.13)) return false;
    }
    if(!letztes) return true;
    return this.runter(ch);
  }
  /** Vom Kopf herunter auf den eigenen Platz */
  runter(ch){ const L = this.g.laeufer; ch.aufKopf = false; return L.sprung(ch, L.platz(ch, ch.feld, ch.c.root.position), .42, .9); }

  update(dt){
    for(const c of this.g.chars) if(c.stauch!=null){ c.stauch += dt; const t = c.stauch; c.platt = Math.exp(-t*5.5)*Math.cos(t*19)*.95; if(t>.95){ c.stauch = null; c.platt = 0; } }
  }
}
