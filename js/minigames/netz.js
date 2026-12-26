// Online-Minispiele: Alle Geräte rechnen dasselbe Spiel, Bild für Bild.
//
// Idee: Der Host gibt den Takt vor (60 Schritte pro Sekunde) und verschickt je Schritt, was jeder Mensch gerade drückt.
// Jedes Gerät rechnet damit selbst. Weil Zufall, Uhr und Winkelfunktionen überall gleich sind, kommt überall dasselbe heraus.
// Übertragen werden also nur Eingaben, keine Positionen. Neue Spiele brauchen dafür nur zwei Dinge:
//
//   netzLies()               → Eingabe dieses Geräts als kleines Objekt (Richtung schon in Weltachsen, Tasten als true/false)
//   eingabe(p)               → in der Simulation statt der Tasten benutzen: die Eingabe von Spieler p, offline null
//
// Regeln für den Spielcode:
//   - istMensch(p.m) statt p.m.human!=null, wenn es den Spielverlauf betrifft. human===0 heißt nur noch „sitzt an diesem Gerät“.
//   - Alles, was nur auf einem Gerät passiert (Kamera, Effekte, Anzeige), darf keinen Spielzufall verbrauchen: mit kosmetik() einpacken.
//   - Einmalige Aktionen (Schuss, Wurf …) aus einem Klick heraus: befehl('name', wert), das Spiel bekommt sie in netzBefehl(p, name, wert).
//   - Nie sort(()=>Math.random()-0.5): Browser vergleichen verschieden oft. Dafür gibt es mische(liste).
//   - Keine Potenz mit **, sondern Math.pow oder ausmultiplizieren.
export const SCHRITT = 1/60;

let lauf = null;            // der laufende Online-Lauf
let sim = false;            // wird gerade gerechnet (und nicht nur angezeigt)?
export const netzAn = ()=>!!lauf;
/** Sitzt irgendwo ein Mensch an dieser Figur? (online auch an einem anderen Gerät) */
export const istMensch = m => m.mensch ?? m.human!=null;
/** Eingabe von p in diesem Schritt; offline null, dann liest das Spiel wie bisher die Tasten */
export const eingabe = p => lauf ? (lauf.stand.get(p.m.id) || LEER) : null;
const LEER = Object.freeze({ x:0, z:0 });
/** Einmalige Aktion dieses Geräts an alle schicken. Gibt offline false zurück, dann führt das Spiel sie selbst aus. */
export function befehl(name, wert){ if(!lauf) return false; lauf.befehl(name, wert); return true; }

/** Liste zufällig mischen, in jedem Browser mit gleich vielen Würfen */
export function mische(l){ for(let i=l.length-1;i>0;i--){ const j = Math.random()*(i+1)|0; [l[i],l[j]] = [l[j],l[i]]; } return l; }
/** Offline wie geladen.then(f). Online sind die Modelle beim Start schon da, dann geht es im selben Schritt weiter */
export const sobald = (geladen, f) => lauf ? f() : geladen.then(f);

// ---------- Zufall ----------
let s0 = 1;
function saat(a, b){ let h = Math.imul(a^0x9e3779b9, 0x85ebca6b) ^ Math.imul(b+0x7f4a7c15|0, 0xc2b2ae35); h ^= h>>>13; h = Math.imul(h, 0x5bd1e995); s0 = (h^(h>>>15))|0; }
function wuerfel(){ s0 = s0+0x6d2b79f5|0; let t = Math.imul(s0^s0>>>15, 1|s0); t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }

// ---------- Winkelfunktionen: in jedem Browser bis aufs letzte Bit gleich (nur + − × ÷ und Wurzel) ----------
const PIO2_1 = 1.57079632673412561417, PIO2_1T = 6.07710050650619224932e-11, DPI = 0.63661977236758134308;
const kSin = (x,y)=>{ const z = x*x, v = z*x, r = 8.33333333332248946124e-3+z*(-1.98412698298579493134e-4+z*(2.75573137070700676789e-6+z*(-2.50507602534068634195e-8+z*1.58969099521155010221e-10))); return x-((z*(0.5*y-v*r)-y)-v*-1.66666666666666324348e-1); };
const kCos = (x,y)=>{ const z = x*x, r = z*(4.16666666666666019037e-2+z*(-1.38888888888741095749e-3+z*(2.48015872894767294178e-5+z*(-2.75573143513906633035e-7+z*(2.08757232129817482790e-9+z*-1.13596475577881948265e-11))))), h = 0.5*z, w = 1-h; return w+(((1-w)-h)+(z*r-x*y)); };
function wink(x, q0){ if(!Number.isFinite(x)) return NaN; const n = Math.floor(x*DPI+0.5), r = x-n*PIO2_1, w = n*PIO2_1T, a = r-w, b = (r-a)-w; switch(((n%4+4)%4+q0)&3){ case 0: return kSin(a,b); case 1: return kCos(a,b); case 2: return -kSin(a,b); default: return -kCos(a,b); } }
const AT = [3.33333333333329318027e-1,-1.99999999998764832476e-1,1.42857142725034663711e-1,-1.11111104054623557880e-1,9.09088713343650656196e-2,-7.69187620504482999495e-2,6.66107313738753120669e-2,-5.83357013379057348645e-2,4.97687799461593236017e-2,-3.65315727442169155270e-2,1.62858201153657823623e-2];
const AH = [4.63647609000806093515e-1,7.85398163397448278999e-1,9.82793723247329054082e-1,1.57079632679489655800], AL = [2.26987774529616870924e-17,3.06161699786838301793e-17,1.39033110312309984516e-17,6.12323399573676603587e-17];
function atan(x){
  if(x!==x) return NaN; const neg = x<0 || Object.is(x,-0); let a = neg ? -x : x, i = -1; if(a>1e19) return neg ? -AH[3] : AH[3];
  if(a>=0.4375){ if(a<0.6875){ i = 0; a = (2*a-1)/(2+a); } else if(a<1.1875){ i = 1; a = (a-1)/(a+1); } else if(a<2.4375){ i = 2; a = (a-1.5)/(1+1.5*a); } else { i = 3; a = -1/a; } }
  const z = a*a, w = z*z, s1 = z*(AT[0]+w*(AT[2]+w*(AT[4]+w*(AT[6]+w*(AT[8]+w*AT[10]))))), s2 = w*(AT[1]+w*(AT[3]+w*(AT[5]+w*(AT[7]+w*AT[9]))));
  const r = i<0 ? a-a*(s1+s2) : AH[i]-((a*(s1+s2)-AL[i])-a); return neg ? -r : r;
}
const PI = Math.PI;
function atan2(y, x){
  if(x!==x || y!==y) return NaN; const yn = y<0 || Object.is(y,-0), xn = x<0 || Object.is(x,-0);
  if(y===0) return xn ? (yn ? -PI : PI) : y; if(x===0) return yn ? -PI/2 : PI/2;
  if(!Number.isFinite(x)) return Number.isFinite(y) ? (xn ? (yn ? -PI : PI) : yn ? -0 : 0) : (yn ? -1 : 1)*(xn ? 0.75*PI : 0.25*PI);
  const a = atan(Math.abs(y/x)), r = xn ? PI-a : a; return yn ? -r : r;
}
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer), LN2H = 6.93147180369123816490e-01, LN2L = 1.90821492927058770002e-10;
const zwei = n => { if(n>1023) return zwei(n-1023)*8.98846567431158e307; if(n<-1022) return zwei(n+1022)*2.2250738585072014e-308; u32[0] = 0; u32[1] = (n+1023)<<20; return f64[0]; };
function exp(x){
  if(x!==x) return NaN; if(x>709.78) return Infinity; if(x<-745.13) return 0; if(x===0) return 1;
  const k = Math.floor(x*1.44269504088896338700+0.5), hi = x-k*LN2H, lo = k*LN2L, r = hi-lo, t = r*r, c = r-t*(1.66666666666666019037e-01+t*(-2.77777777770155933842e-03+t*(6.61375632143793436117e-05+t*(-1.65339022054652515390e-06+t*4.13813679705723846039e-08))));
  return (1-((lo-(r*c)/(2-c))-hi))*zwei(k);
}
function log(x){
  if(x!==x || x<0) return NaN; if(x===0) return -Infinity; if(x===Infinity) return x; if(x===1) return 0; let k = 0; if(x<2.2250738585072014e-308){ x *= 18014398509481984; k -= 54; }
  f64[0] = x; let h = u32[1]; k += (h>>20)-1023; h &= 0xfffff; const i = (h+0x95f64)&0x100000; u32[1] = h|(i^0x3ff00000); k += i>>20; const f = f64[0]-1, s = f/(2+f), z = s*s, w = z*z;
  const R = w*(3.999999999940941908e-01+w*(2.222219843214978396e-01+w*1.531383769920937332e-01))+z*(6.666666666666735130e-01+w*(2.857142874366239149e-01+w*(1.818357216161805012e-01+w*1.479819860511658591e-01))), hf = 0.5*f*f;
  return k*LN2H-((hf-(s*(hf+R)+k*LN2L))-f);
}
function pow(x, y){
  if(y===0) return 1; if(y!==y || x!==x) return NaN; if(y===0.5) return x===-Infinity ? Infinity : Math.sqrt(x);
  if(Number.isInteger(y)){ if(Math.abs(y)<=64){ let n = Math.abs(y), b = x, r = 1; while(n){ if(n&1) r *= b; b *= b; n >>= 1; } return y<0 ? 1/r : r; } if(x<0) return (y%2 ? -1 : 1)*pow(-x,y); }
  if(x<0) return NaN; if(x===0) return y<0 ? Infinity : 0; return exp(y*log(x));
}
const ERSATZ = {
  sin:x=>wink(x,0), cos:x=>wink(x,1), tan:x=>wink(x,0)/wink(x,1), atan, atan2, exp, log, pow,
  asin:x=>atan2(x, Math.sqrt((1-x)*(1+x))), acos:x=>2*atan2(Math.sqrt(1-x), Math.sqrt(1+x)),
  hypot:(...a)=>{ let s = 0; for(const v of a) s += v*v; return Math.sqrt(s); }, log2:x=>log(x)/0.6931471805599453, log10:x=>log(x)/2.302585092994046, exp2:x=>exp(x*0.6931471805599453),
  sinh:x=>(exp(x)-exp(-x))/2, cosh:x=>(exp(x)+exp(-x))/2, tanh:x=>{ if(x>20) return 1; if(x<-20) return -1; const e = exp(2*x); return (e-1)/(e+1); }, cbrt:x=>x<0 ? -pow(-x,1/3) : pow(x,1/3), expm1:x=>exp(x)-1, log1p:x=>log(1+x),
};
export const _pruefe = ERSATZ;      // für den Test gegen Math

// ---------- Umgebung: Zufall, Uhr und Wecker gehen während der Rechnung nach dem Takt ----------
const echt = { random:Math.random, setTimeout:window.setTimeout, clearTimeout:window.clearTimeout, setInterval:window.setInterval, now:performance.now, date:Date.now, mathe:{} };
let simT = 0, wecker = [], weckNr = 1e9, eingerichtet = false;
function einrichten(){
  if(eingerichtet) return; eingerichtet = true; simT = 0; wecker = [];
  for(const [k,f] of Object.entries(ERSATZ)) if(Math[k]){ echt.mathe[k] = Math[k]; Math[k] = f; }
  Math.random = ()=>{ if(!sim) return echt.random(); _test.spur?.(); return wuerfel(); };
  window.setTimeout = (f, ms, ...a)=>{ if(!sim) return echt.setTimeout.call(window, f, ms, ...a); const id = ++weckNr; wecker.push({ id, t:simT+Math.max(0, ms||0), f, a }); return id; };
  window.clearTimeout = id=>{ if(id>1e9){ const i = wecker.findIndex(w=>w.id===id); if(i>=0) wecker.splice(i,1); } else echt.clearTimeout.call(window, id); };
  performance.now = ()=>sim ? simT : echt.now.call(performance);
}
function abbauen(){
  if(!eingerichtet) return; eingerichtet = false; sim = false; wecker = [];
  Object.assign(Math, echt.mathe); Math.random = echt.random; window.setTimeout = echt.setTimeout; window.clearTimeout = echt.clearTimeout; delete performance.now;
}
const imSpiel = f => { const v = sim; sim = true; try{ return f(); } finally { sim = v; } };
/** f läuft nur zur Anzeige: verbraucht keinen Spielzufall, benutzt die echte Uhr */
export const nurAnzeige = f => { if(!sim) return f(); sim = false; try{ return f(); } finally { sim = true; } };
/** Methoden eines Objekts dauerhaft als reine Anzeige markieren. Ohne Namen: alle */
export function kosmetik(o, ...namen){
  if(!o) return o;
  if(!namen.length) for(let k = o; k && k!==Object.prototype; k = Object.getPrototypeOf(k)) namen.push(...Object.getOwnPropertyNames(k).filter(n=>n!=='constructor' && typeof Object.getOwnPropertyDescriptor(k,n).value==='function'));
  for(const n of new Set(namen)){ const f = o[n]; if(typeof f!=='function'){ console.warn('kosmetik: fehlt', n); continue; } if(f._nur) continue;
    const g = function(...a){ if(!sim) return f.apply(this, a); sim = false; try{ return f.apply(this, a); } finally { sim = true; } }; g._nur = true; o[n] = g; }
  return o;
}

// ---------- Der Lauf ----------
// + 0 macht aus −0 eine 0: JSON verschickt −0 als 0, und atan2(−0, −1) ist −π statt π. Sonst dreht sich eine Figur beim Host anders herum
const rund = v => typeof v==='number' ? Math.round(v*1e4)/1e4 + 0 : Array.isArray(v) ? v.map(rund) : v;
const gleich = (a,b)=>{ if(!a || !b) return a===b; const k = Object.keys(a); if(k.length!==Object.keys(b).length) return false; return k.every(n=>Array.isArray(a[n]) ? Array.isArray(b[n]) && a[n].length===b[n].length && a[n].every((v,i)=>v===b[n][i]) : a[n]===b[n]); };
/** opts: { host, ich:Kennung, spieler:[…], saat, sende(msg), warnung? }. sende geht beim Host an alle, sonst an den Host. */
export class NetzLauf {
  constructor(o){
    Object.assign(this, o); this.n = 0; this.stand = new Map(); this.schlange = new Map(); this.befehle = []; this.puffer = []; this.paket = []; this.acc = 0; this.ziel = 3; this.los = false; this.fertig = false; this.spiel = null; this.intro = null; this._alt = null; this._ruhig = 0; this.summen = new Map();
    lauf?.ende(); lauf = this; einrichten(); saat(this.saat, 0);
  }
  get personen(){ return this.spieler.filter(m=>m.mensch); }
  /** Rechnet f mit gemeinsamem Zufall (Bauen der Map, Start des Spiels) */
  rechne(f){ return imSpiel(f); }
  /** Töne und Zoom sind immer nur Anzeige */
  leise(spiel){ for(const k of ['sfx','snd','ton','audio','sound','musik','music','zoom','begleit']) if(spiel[k] && typeof spiel[k]==='object') kosmetik(spiel[k]); }
  starte(spiel, f, cam){ this.spiel = spiel; this.leise(spiel);
    saat(this.saat, 1); imSpiel(()=>{ f(); spiel.update(0, cam); }); }
  /** Browser halten verdeckte Tabs an. Damit das Spiel für die anderen weiterläuft, taktet dann ein Worker */
  hintergrund(an){
    if(!an){ this.takt?.terminate(); this.takt = null; return; }
    if(this.takt) return; const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'])); let alt = echt.now.call(performance);
    this.takt = new Worker(url); URL.revokeObjectURL(url);
    this.takt.onmessage = ()=>{ if(lauf!==this) return; const n = echt.now.call(performance), dt = Math.min(0.1, (n-alt)/1000); alt = n; if(this._cam) this.bild(dt, this._cam); };
  }
  ende(){ if(lauf!==this) return; lauf = null; abbauen(); this.takt?.terminate(); this.takt = null; }

  // --- Eingaben dieses Geräts ---
  befehl(name, wert){ const b = [this.ich, name, wert ?? null]; if(this.host) this.befehle.push(JSON.parse(JSON.stringify(b))); else this.sende({ t:'b', b:[name, wert ?? null] }); }
  _lies(){
    if(!this.spiel?.active) return; const r = this.sperre?.() ? {} : (nurAnzeige(()=>this.spiel.netzLies?.()) || {}), e = {}; for(const k in r) if(r[k]) e[k] = rund(r[k]);
    if(gleich(e, this._alt)) return; this._alt = e; if(this.host) this._rein(this.ich, e); else this.sende({ t:'e', e });
  }
  _rein(id, e){ const q = this.schlange.get(id) || []; q.push(e); this.schlange.set(id, q); }

  // --- Host: Nachrichten der anderen ---
  vonGast(id, m){
    if(!this.spieler.some(s=>s.id===id && s.mensch)) return;
    if(m.t==='e' && m.e && typeof m.e==='object') this._rein(id, m.e);
    else if(m.t==='b' && Array.isArray(m.b) && typeof m.b[0]==='string' && m.b[0]!=='weg') this.befehle.push([id, m.b[0], m.b[1]]);
  }
  /** Jemand ist gegangen: ab jetzt spielt ein Bot weiter */
  gegangen(id){ if(this.host && this.spieler.some(s=>s.id===id && s.mensch)) this.befehle.push([id, 'weg', null]); }
  vonHost(m){ if(m.t==='k' && Array.isArray(m.d)){ this.los = true; for(const d of m.d) this.puffer.push(d); } }

  // --- Takt ---
  /** Einmal je Bild aufrufen */
  bild(dt, cam){
    this._cam = cam; if(!this.spiel?.active) return;
    if(this.host){
      if(!this.los) return; this.acc += dt*60; if(Math.abs(this.acc-Math.round(this.acc))<0.12) this.acc = Math.round(this.acc);
      let k = Math.min(6, Math.floor(this.acc)); this.acc = Math.min(6, this.acc-k); while(k-->0 && lauf===this && this.spiel?.active) this._hostSchritt(cam);
    } else {
      const l = this.puffer.length; this._lies();
      if(!l){ if(this.los && !this._leer){ this._leer = true; this.ziel = Math.min(10, this.ziel+1.5); this._ruhig = 0; } this.acc = 0; return; }
      if(this._leer){ if(l<this.ziel && (this._wart = (this._wart||0)+dt)<0.3) return; this._leer = false; this._wart = 0; }
      this._ruhig += dt; if(this._ruhig>6){ this._ruhig = 0; this.ziel = Math.max(2, this.ziel-0.5); }
      const zu = l-this.ziel, tempo = zu>20 ? 8 : 1+Math.max(-0.12, Math.min(0.6, zu*0.03)); this.acc += dt*60*tempo; if(zu<=20 && Math.abs(zu)<2 && Math.abs(this.acc-Math.round(this.acc))<0.12) this.acc = Math.round(this.acc);
      let k = Math.min(l, 10, Math.floor(this.acc)); this.acc = Math.min(1, this.acc-Math.floor(this.acc)); while(k-->0 && lauf===this && this.spiel?.active) this.schritt(this.puffer.shift(), cam);
    }
  }
  _hostSchritt(cam){
    this._lies(); const d = {}; let e = null;
    for(const [id,q] of this.schlange){ if(!q.length) continue; let x = q.shift(); while(q.length>3){ const y = q.shift(), m = { ...y }; for(const k in x) if(x[k]===true) m[k] = true; x = m; } (e ||= {})[id] = x; }
    if(e) d.e = e; if(this.befehle.length){ d.b = this.befehle; this.befehle = []; }
    if(this.n%60===0 && this.n && !this.fertig) d.h = this.summe();
    this.paket.push(d); if(this.paket.length>=2 || d.b){ this.sende({ t:'k', d:this.paket }); this.paket = []; }
    this.schritt(d, cam);
  }
  schritt(d, cam){
    if(!this.host && d.h!=null && !this.fertig && d.h!==this.summe() && !this.krumm){ this.krumm = this.n; console.warn('Online-Minispiel: Geräte rechnen verschieden ab Schritt', this.n); this.warnung?.(); }
    this.n++; simT += 1000/60; saat(this.saat, this.n+1);
    const tun = ()=>{
      if(d.e) for(const id in d.e) this.stand.set(id, { x:0, z:0, ...d.e[id] });      // Nullen werden nicht mitgeschickt

      for(;;){ let w = null; for(const x of wecker) if(x.t<=simT && (!w || x.t<w.t || x.t===w.t && x.id<w.id)) w = x; if(!w) break; wecker.splice(wecker.indexOf(w),1); try{ w.f(...w.a); }catch(err){ console.error(err); } }
      if(d.b) for(const [id,name,wert] of d.b) this._tue(id, name, wert);
      if(this.spiel?.active) this.spiel.update(SCHRITT, cam);
    };
    if(this.fertig) tun(); else imSpiel(tun);
  }
  _tue(id, name, wert){
    const m = this.spieler.find(s=>s.id===id), g = this.spiel; if(!m || !g) return; const p = g.players?.find(q=>q.m.id===id);
    if(name==='weg'){ m.mensch = false; this.stand.delete(id); this.schlange.delete(id); for(const q of g.players||[]) if(q.m.id===id){ q.m.mensch = false; q.bot = true; } g.netzWeg?.(p); this.intro?.weg(id); g.stechen?.wurf(id); }
    else if(name==='bereit') this.intro?.bereit(id);
    else if(name==='stechen') g.stechen?.wurf(id);      // Gleichstand auswürfeln (wuerfeln.js)
    else if(name==='emote'){ if(p && wert>=0 && wert<4) nurAnzeige(()=>g.emotes?.zeige(p, wert|0)); }
    else if(p) g.netzBefehl?.(p, name, wert);
  }
  /** Prüfsumme über das, was zählt: Orte und Punkte der Figuren */
  summe(){ let h = 7; const mix = v=>{ f64[0] = +v||0; h = Math.imul(h^u32[0], 16777619); h = Math.imul(h^u32[1], 16777619); h ^= h>>>15; }; for(const p of this.spiel?.players||[]){ mix(p.pos ? p.pos.x : p.x); mix(p.pos ? p.pos.z : p.s ?? p.z); mix(p.alive ? 1 : 0); mix(p.punkte); } return h|0; }
}
export const netzLauf = ()=>lauf;
/** Blick eines Menschen: [Kamera x,y,z, Richtung x,y,z], fürs Zielen. Für netzLies() */
export const blickVon = cam => { const e = cam.matrixWorld.elements; return [cam.position.x, cam.position.y, cam.position.z, -e[8], -e[9], -e[10]]; };
/** Nur für den Test: Zustand des Zufalls und jeden Wurf mitlesen */
export const _test = { stand:()=>s0, spur:null };
