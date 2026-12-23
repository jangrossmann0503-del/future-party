// Anzeige des Wurfs: Die Zahlen springen aus den Würfeln, krachen zusammen und werden zur großen Zahl auf dem Wappen der Welt.
// Alles läuft über CSS-Animationen (style.css, Abschnitt „Wurf-Anzeige“). Der Inhalt wird für jeden Wurf neu gebaut.
const kreis = (n,f)=>Array.from({ length:n },(_,i)=>f(i/n*Math.PI*2-Math.PI/2,i)).join('');
const P = (a,r)=>`${(130+Math.cos(a)*r).toFixed(1)},${(100+Math.sin(a)*r).toFixed(1)} `;
const stern = (x,y,r,f)=>`<polygon fill="${f}" points="${Array.from({ length:10 },(_,i)=>{ const a = -Math.PI/2+i*Math.PI/5, q = i%2 ? r*.45 : r; return `${(x+Math.cos(a)*q).toFixed(1)},${(y+Math.sin(a)*q).toFixed(1)}`; }).join(' ')}"/>`;
const verlauf = (id,...f)=>`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${f.map((c,i)=>`<stop offset="${i/(f.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const fleder = (x,y,s,d)=>`<path transform="translate(${x} ${y}) rotate(${d}) scale(${s})" fill="#0b2b33" stroke="#3dffbe" stroke-width="2" stroke-linejoin="round" d="M0 -6L4 -12L7 -5C16 -16 28 -16 40 -8C32 -7 29 -2 28 5C22 0 17 2 14 8C9 4 4 7 0 14C-4 7 -9 4 -14 8C-17 2 -22 0 -28 5C-29 -2 -32 -7 -40 -8C-28 -16 -16 -16 -7 -5L-4 -12Z"/>`;

/** Wappen je Welt: Canyon, Lullaby Valley, Gruselwald, Feuerberg (Zeichenfläche 260 × 200, Mitte 130/100) */
const WAPPEN = [
  `<defs>${verlauf('wa1','#fff0a8','#ffc02e','#b96a06')}${verlauf('wa2','#8a3d14','#3c1508')}</defs>
   <polygon points="${kreis(16,(a,i)=>P(a,i%2 ? 80 : 98))}" fill="url(#wa1)" stroke="#5a2605" stroke-width="5" stroke-linejoin="round"/>
   ${kreis(8,a=>`<circle cx="${(130+Math.cos(a)*90).toFixed(1)}" cy="${(100+Math.sin(a)*90).toFixed(1)}" r="4.5" fill="#fff6cf"/>`)}
   <circle cx="130" cy="100" r="71" fill="url(#wa2)" stroke="#5a2605" stroke-width="4"/><circle cx="130" cy="100" r="63" fill="none" stroke="#ffc94a" stroke-width="2.5" stroke-dasharray="7 6"/>`,
  `<defs>${verlauf('wa1','#ffffff','#ffd3f2','#c99bff')}${verlauf('wa2','#7a3fd0','#36167a')}</defs>
   <path d="M62 168a34 34 0 0 1-16-64a36 36 0 0 1 26-46a62 62 0 0 1 116 0a36 36 0 0 1 26 46a34 34 0 0 1-16 64q-16 14-34 5q-34 16-68 0q-18 9-34-5z" fill="url(#wa1)" stroke="#4a2391" stroke-width="5" stroke-linejoin="round"/>
   <path d="M72 156a24 24 0 0 1-12-44a28 28 0 0 1 22-38a52 52 0 0 1 96 0a28 28 0 0 1 22 38a24 24 0 0 1-12 44z" fill="url(#wa2)"/>
   <path transform="rotate(-18 216 44)" d="M226 16a30 30 0 1 0 8 48a25 25 0 0 1-8-48z" fill="#ffe58a" stroke="#4a2391" stroke-width="4" stroke-linejoin="round"/>${stern(40,42,15,'#ffe58a')}${stern(66,22,8,'#fff')}${stern(236,92,7,'#fff')}`,
  `<defs>${verlauf('wa1','#d8fff0','#3dffbe','#0a7d6c')}${verlauf('wa2','#0d5a5c','#04191f')}</defs>
   <polygon points="${kreis(26,(a,i)=>P(a+(i%2 ? .05 : 0),i%2 ? 78 : 90+(i%4 ? 7 : 0)))}" fill="url(#wa1)" stroke="#04252b" stroke-width="5" stroke-linejoin="round"/>
   <circle cx="130" cy="100" r="71" fill="url(#wa2)" stroke="#04252b" stroke-width="4"/><path d="M72 118q18-14 34-2t34-2t34 2t16-4M80 138q16-10 30 0t32-2t36 0" fill="none" stroke="#3dffbe" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/>
   ${fleder(38,60,1,-14)}${fleder(224,46,.86,16)}${fleder(216,158,.6,-8)}`,
  `<defs>${verlauf('wa1','#ffe27a','#ff7a1f','#d3210c')}${verlauf('wa2','#5b1420','#1a0710')}</defs>
   <path d="M58 92C50 62 66 52 62 26C82 36 86 50 88 60C92 38 108 32 106 4C128 16 136 34 134 50C142 40 150 34 150 16C170 32 172 46 170 62C178 54 186 48 188 32C206 54 208 74 202 94z" fill="url(#wa1)" stroke="#4a0a0a" stroke-width="5" stroke-linejoin="round"/>
   <polygon points="130,34 178,48 204,84 200,130 170,170 126,186 84,172 56,132 58,82 86,46" fill="#3a2430" stroke="#1a0710" stroke-width="5" stroke-linejoin="round"/>
   <polygon points="130,46 171,58 192,88 188,127 163,159 126,173 91,161 68,129 70,86 93,57" fill="url(#wa2)" stroke="#ff5a2a" stroke-width="4" stroke-linejoin="round"/>
   <path d="M86 46l10 20l-8 12M204 84l-20 8l-6 14M170 170l-8-20l6-10M56 132l22-4l8 8" fill="none" stroke="#ffb02e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
];

export class WurfAnzeige {
  constructor(el){ this.el = el; }

  /**
   * Zeigt das Ergebnis.
   * art: Welt, werte: Zahlen in der Reihenfolge auf dem Bildschirm, punkte: wo die Würfel stehen (−1…1), daraus springen die Zahlen
   * wer: { name, ich, farbe }, voll: höchste Zahl gewürfelt, pasch: Name des Paschs
   */
  zeige({ art, werte, punkte=[], wer, voll=false, pasch='' }){
    const el = this.el, summe = werte.reduce((a,b)=>a+b), fliegen = werte.length>1 && !pasch, titel = pasch ? 'PASCH!' : voll ? 'VOLLTREFFER!' : '';
    el.className = `welt${art}${fliegen ? ' fusion' : ''}${pasch ? ' pasch' : voll ? ' voll' : ''}`;
    el.innerHTML = `<div class="schild" aria-hidden="true"><i class="strahl"></i><i class="ring"></i><svg viewBox="0 0 260 200">${WAPPEN[art]}</svg>
      ${fliegen ? werte.map(w=>`<b class="ziffer" data-z="${w}"></b>`).join('') : ''}<b class="zahl" data-z="${summe}"></b>
      ${titel ? `<p class="titel">${[...titel].map((z,i)=>`<b data-z="${z}" style="--i:${i}"></b>`).join('')}</p>` : ''}${pasch ? '<span class="extra">+1</span>' : ''}</div>
      <p class="band"><i></i><span></span></p>`;
    const band = el.querySelector('.band');
    band.querySelector('i').style.background = wer.farbe;
    band.querySelector('span').textContent = `${pasch ? pasch.replace(/!?$/,'! ') : ''}${wer.ich ? 'Du läufst' : wer.name+' läuft'} ${summe} ${summe===1 ? 'Feld' : 'Felder'}`;
    const m = this._mitte();
    el.querySelectorAll('.ziffer').forEach((z,i)=>{ const p = punkte[i] || { x:0, y:0 }; z.style.setProperty('--x', (p.x+1)/2*innerWidth-m.x+'px'); z.style.setProperty('--y', (1-p.y)/2*innerHeight-m.y+'px'); });
    el.classList.add('an');
  }
  _mitte(){ const r = this.el.querySelector('.schild').getBoundingClientRect(); return { x:r.left+r.width/2, y:r.top+r.height/2 }; }
  /** Die Zahl fliegt zur Figur, dort zählt das Namensschild die Schritte herunter */
  flieg(von){
    if(!this.el.classList.contains('an')) return;
    const m = this._mitte(); this.el.style.setProperty('--zx', (von.x+1)/2*innerWidth-m.x+'px'); this.el.style.setProperty('--zy', (1-von.y)/2*innerHeight-m.y+'px');
    this.el.classList.add('flug');
  }
  aus(){ this.el.className = ''; this.el.textContent = ''; }
}
