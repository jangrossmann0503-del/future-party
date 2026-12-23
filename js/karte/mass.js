// Maße der Karte an einer Stelle. Die Kartendaten (daten-*.js) sind dafür gebaut: GR, KOPF, STEG stehen genauso in karte/basis.py.
export const GR = 84;                       // halbe Breite des Bretts bis zum goldenen Ring
export const MEER = GR+8;                   // so weit reicht das Wasser
export const KUPPEL_R = 108;                // Glaskuppel am Boden
export const PLATZ = KUPPEL_R-80;           // so viel weiter außen steht die Stadt als bei der ersten, kleineren Karte
export const KOPF = 9;                      // Brückenköpfe: Abstand zur Achse
const STEG = [9.5,19.2];                    // Stahlstege vom Kompass zu den Inseln: Radius von, bis

/** Gefälle [x,z] unter einem Feld, damit Felder auf den gewölbten Brücken schräg liegen */
export function gefaelle(x, z){
  const holz = a=>-1.05*Math.PI/(2*KOPF)*Math.cos(Math.PI*(KOPF-a)/(2*KOPF)), r = Math.hypot(x,z);
  if(Math.abs(x)<KOPF-.1 && Math.abs(z)>30) return [holz(x),0];
  if(Math.abs(z)<KOPF-.1 && Math.abs(x)>30) return [0,holz(z)];
  if(r>STEG[0] && r<STEG[1]){ const L = STEG[1]-STEG[0], k = .34*Math.PI/L*Math.cos(Math.PI*(r-STEG[0])/L); return [x/r*k, z/r*k]; }
  return [0,0];
}
