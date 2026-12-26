// Party-Mix: Spiele, die von sich aus nur eine Partie haben (Hot Potato, Glass Bridge …), laufen hier über mehrere Runden.
// Ein Spiel ruft am Ende  if(this.serie && !(r = this.serie(r))) return;  auf. Vor der letzten Runde kommt null zurück: Dann zeigt
// die Serie den Punktestand und startet das Spiel neu. Nach der letzten Runde kommt die Gesamtwertung und das Spiel macht seine Siegerehrung.
// Läuft online auf allen Geräten im selben Rechenschritt, darum hier nur setTimeout und kein Zufall.
import { zeigeTafel, TAFEL_ZEIT } from './tafel.js';
import { helfer } from './common.js';

/** spiel: laufendes Minispiel, opts: wie bei spiel.start(), neuStart(f): führt den Start aus (online: Töne wieder als Anzeige markieren) */
export function serie(spiel, opts, runden, neuStart = f=>f()){
  const stand = new Map(), jaeger = []; let runde = 1, gesamt = null;
  const ich = r=>{
    if(gesamt) return gesamt;      // ich.fertig: Gesamtwertung steht, ein Gleichstand darf ausgewürfelt werden (wuerfeln.js)
    for(const e of r){ const z = stand.get(e.id) || { punkte:0, siege:0 }; z.vorher = z.punkte; z.plus = r.length-e.place; z.punkte += z.plus; if(e.place===1) z.siege++; z.platz = e.place; z.e = e; stand.set(e.id, z); }
    if(spiel.guard) jaeger.push(spiel.guard.m.id);      // Wächter und Schütze wechseln jede Runde
    const l = r.map(e=>stand.get(e.id)).sort((a,b)=>b.punkte-a.punkte || b.siege-a.siege || a.platz-b.platz);
    const wer = id=>spiel.players.find(p=>p.m.id===id).m;
    const tafel = zeigeTafel({ root:spiel.nx, titel:'Punktestand', runde, runden, farbe:opts.farbe || '#ffc233', zeilen:l.map(z=>({ id:z.e.id, name:z.e.name, color:z.e.color, skin:wer(z.e.id).skin, ich:wer(z.e.id).human===0, vorher:z.vorher, plus:z.plus, punkte:z.punkte })) });
    setTimeout(()=>{
      tafel.remove(); if(spiel.serie!==ich || !spiel.active) return;
      if(runde<runden){ runde++; helfer.schnell = { runde, runden }; neuStart(()=>spiel.start({ ...opts, nichtJaeger:jaeger })); return; }
      gesamt = l.map((z,i)=>({ id:z.e.id, name:z.e.name, color:z.e.color, skin:wer(z.e.id).skin, place:i+1, punkte:z.punkte })); ich.fertig = true;
      (spiel._showResult || spiel._ergebnis).call(spiel);
    }, (TAFEL_ZEIT+0.5)*1000);
    return null;
  };
  return ich;
}
