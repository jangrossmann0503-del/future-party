// Controller (Xbox, PlayStation und alles mit der Standard-Belegung des Browsers).
//
// Die Spiele kennen nur Tasten und Maus. Darum übersetzt diese Datei den Controller einfach in dieselben Ereignisse:
//   linker Stick → WASD      rechter Stick → Kamera (Mausbewegung)      A → Leertaste      X oder RT → Linksklick
//   B → E    Y → F, R, Q    LB → Shift     RB → C     LT → Rechtsklick     Steuerkreuz → Emotes 1–4     Start → Menü/Pause
// In Menüs wandert der Rahmen mit Stick oder Steuerkreuz von Knopf zu Knopf, A drückt ihn, B geht zurück.
//
//   const pad = new Controller({ spielt:()=>…, menue:()=>…, zurueck:()=>…, gefunden:()=>… });   pad.lies(dt) einmal je Bild
const TASTEN = { 0:['Space'], 1:['KeyE'], 3:['KeyF','KeyR','KeyQ'], 4:['ShiftLeft'], 5:['KeyC'], 12:['Digit1'], 15:['Digit2'], 13:['Digit3'], 14:['Digit4'] };
const MAUS = { 2:0, 7:0, 6:2 };
const NAMEN = { Klick:'X', Leertaste:'A', E:'B', F:'Y', Q:'Y', R:'Y', Shift:'LB', C:'RB' };
const TOT = 0.16, AN = 0.42, AUS = 0.32;          // Stick: Totzone der Kamera, ab hier zählt eine Richtung, ab hier nicht mehr
const zustand = { an:false, pad:null };
/** Beschriftung einer Taste, passend zu dem, womit gerade gespielt wird */
export const tastenName = t => zustand.an && NAMEN[t] || t;
/** Kurz rütteln, k = 0…1 */
export function vibriere(k){ if(!zustand.an || !(k>0.12)) return; try{ zustand.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration:80+k*160, strongMagnitude:Math.min(1,k), weakMagnitude:Math.min(1,k*0.7) })?.catch?.(()=>{}); }catch(e){} }

export class Controller {
  constructor(o){
    Object.assign(this, o); this.gedrueckt = new Map(); this.vor = []; this.wieder = 0; this.lock = false;
    // Mit dem Controller gibt es keine gefangene Maus. Die Spiele fragen aber genau danach, ob die Kamera frei drehen darf
    const echt = Object.getOwnPropertyDescriptor(Document.prototype, 'pointerLockElement');
    if(echt?.get) Object.defineProperty(document, 'pointerLockElement', { configurable:true, get:()=>echt.get.call(document) || (this.lock ? document.body : null) });
    addEventListener('gamepadconnected', ()=>this.gefunden?.());
    // Wer wieder zur Maus oder Tastatur greift, bekommt deren Beschriftung zurück
    for(const n of ['keydown','mousedown','mousemove']) addEventListener(n, e=>{ if(e.isTrusted && zustand.an && (n!=='mousemove' || Math.abs(e.movementX)+Math.abs(e.movementY)>6)) this._weg(); }, true);
    addEventListener('blur', ()=>this._los());
  }
  _weg(){ this._los(); zustand.an = this.lock = false; document.body.classList.remove('mit-controller'); }
  _los(){ for(const [,f] of this.gedrueckt) f(); this.gedrueckt.clear(); }
  _taste(code, an){ const el = document.activeElement?.closest?.('input,select,textarea') ? document.body : document.activeElement || document.body; el.dispatchEvent(new KeyboardEvent(an ? 'keydown' : 'keyup', { code, key:{ Space:' ', Enter:'Enter' }[code] || code.replace(/^(Key|Digit)/,'').toLowerCase(), bubbles:true, cancelable:true })); }
  _maus(typ, o={}){ const e = { bubbles:true, cancelable:true, clientX:innerWidth/2, clientY:innerHeight/2, ...o }; (document.getElementById('scene') || document.body).dispatchEvent(new MouseEvent(typ, e)); }
  /** Etwas gedrückt halten, bis an wieder false ist */
  _halte(id, an, druck, los){ const da = this.gedrueckt.has(id); if(an===da) return; if(an){ this.gedrueckt.set(id, los); druck(); } else { this.gedrueckt.delete(id); los(); } }

  lies(dt){
    const g = [...(navigator.getGamepads?.() || [])].find(p=>p?.connected && p.mapping==='standard'); if(!g){ if(zustand.an) this._weg(); return; }
    const [lx=0, ly=0, rx=0, ry=0] = g.axes, dr = g.buttons.map(b=>b.pressed || b.value>0.5), neu = i=>dr[i] && !this.vor[i];
    if(dr.some(Boolean) || Math.hypot(lx,ly)>AN || Math.hypot(rx,ry)>AN){ if(!zustand.an){ zustand.an = true; document.body.classList.add('mit-controller'); } }
    zustand.pad = g; if(!zustand.an){ this.vor = dr; return; }
    const spielt = this.spielt() && !this._knoepfe().length; this.lock = spielt;
    if(neu(9)){ this._los(); this.menue(); this.vor = dr; return; }
    if(spielt!==this._spielte){ this._los(); if(this._spielte!==undefined) this._sperr = new Set(dr.map((d,i)=>d ? i : -1)); this._spielte = spielt; }      // was beim Wechsel noch gedrückt ist, zählt erst nach dem Loslassen
    dr.forEach((d,i)=>{ if(!d) this._sperr?.delete(i); else if(this._sperr?.has(i)) dr[i] = false; });
    if(spielt) this._spiel(dr, lx, ly, rx, ry, dt); else this._menue(dr, neu, lx, ly, dt);
    this.vor = g.buttons.map(b=>b.pressed || b.value>0.5);
  }
  _spiel(dr, lx, ly, rx, ry, dt){
    // Acht Richtungen aus dem Winkel, damit schräg genauso leicht geht wie gerade
    const l = Math.hypot(lx,ly), da = this._geht ? l>AUS : l>AN; this._geht = da; const a = Math.round(Math.atan2(ly,lx)/(Math.PI/4)), x = da ? Math.round(Math.cos(a*Math.PI/4)) : 0, y = da ? Math.round(Math.sin(a*Math.PI/4)) : 0;
    for(const [c,an] of [['KeyA',x<0],['KeyD',x>0],['KeyW',y<0],['KeyS',y>0]]) this._halte(c, an, ()=>this._taste(c,true), ()=>this._taste(c,false));
    for(const i in TASTEN) for(const c of TASTEN[i]) this._halte(i+c, dr[i], ()=>this._taste(c,true), ()=>this._taste(c,false));
    for(const i in MAUS) this._halte('m'+i, dr[i], ()=>this._maus('mousedown',{ button:MAUS[i], buttons:MAUS[i] ? 2 : 1 }), ()=>this._maus('mouseup',{ button:MAUS[i] }));
    const r = Math.hypot(rx,ry); if(r>TOT){ const k = (r-TOT)/(1-TOT), v = k*k*1050*dt/r; this._maus('mousemove', { movementX:Math.round(rx*v), movementY:Math.round(ry*v*0.75) }); }
  }
  /** Knöpfe, die gerade oben liegen und zum Drücken gedacht sind */
  _knoepfe(){
    const sichtbar = b=>{ if(b.disabled) return false; const r = b.getBoundingClientRect(); if(r.width<4 || r.bottom<0 || r.top>innerHeight+1500) return false; const s = getComputedStyle(b); return s.visibility!=='hidden' && s.pointerEvents!=='none'; };
    const panel = document.querySelector('.panel:not(.hidden)'); if(panel) return [...panel.querySelectorAll('button,select,input')].filter(sichtbar);
    if(this.spielt()) return [...document.querySelectorAll('.mgc-btns button')].filter(sichtbar);
    return [...document.querySelectorAll('button')].filter(b=>!b.closest('#boardTags,.mg,.rl') && sichtbar(b));
  }
  _menue(dr, neu, lx, ly, dt){
    const l = this._knoepfe(); let x = (dr[15]||0)-(dr[14]||0), y = (dr[13]||0)-(dr[12]||0); if(!x && !y && Math.hypot(lx,ly)>AN){ if(Math.abs(lx)>Math.abs(ly)) x = Math.sign(lx); else y = Math.sign(ly); }
    if(!x && !y) this.wieder = 0; else { this.wieder -= dt; if(this.wieder<=0){ this.wieder = this._lief===`${x}${y}` ? 0.13 : 0.34; this._geh(l, x, y); } } this._lief = x || y ? `${x}${y}` : '';
    if(neu(0) && !this._sperr?.has(0)){ const f = document.activeElement, w = l.find(b=>b.matches('#btnWuerfeln'));
      if(l.some(b=>b.matches('.hau'))){ this._taste('Space',true); this._taste('Space',false); return; } if(w && !l.includes(f)){ w.click(); return; } if(l.includes(f)){ if(f.type==='checkbox' || f.tagName==='BUTTON') f.click(); } else if(l.length) (l.find(b=>b.matches('.start,.main,#btnWuerfeln')) || l[0]).focus(); else { this._taste('Space',true); this._taste('Space',false); } }
    if(neu(1) && !this._sperr?.has(1)) this.zurueck();
  }
  _geh(l, x, y){
    const f = document.activeElement; if(!l.length) return; if(!l.includes(f)){ (l.find(b=>b.matches('.start,.main,.haupt,#btnWuerfeln')) || l[0]).focus(); return; }
    if(x && f.type==='range'){ f.value = +f.value + x*5; f.dispatchEvent(new Event('input',{ bubbles:true })); f.dispatchEvent(new Event('change',{ bubbles:true })); return; }
    if(x && f.tagName==='SELECT'){ const i = Math.max(0, Math.min(f.options.length-1, f.selectedIndex+x)); if(i!==f.selectedIndex){ f.selectedIndex = i; f.dispatchEvent(new Event('change',{ bubbles:true })); } return; }
    const r = f.getBoundingClientRect(), cx = r.left+r.width/2, cy = r.top+r.height/2; let best = null, bs = 1e9;
    for(const b of l){ if(b===f) continue; const q = b.getBoundingClientRect(), dx = q.left+q.width/2-cx, dy = q.top+q.height/2-cy, vor = dx*x+dy*y; if(vor<8) continue; const s = vor+Math.abs(x ? dy : dx)*2.2; if(s<bs){ bs = s; best = b; } }
    if(best){ best.focus({ preventScroll:true }); best.scrollIntoView({ block:'nearest', behavior:'smooth' }); }
  }
}
