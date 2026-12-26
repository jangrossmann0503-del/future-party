// Gleichstand auswürfeln: Wer am Ende gleich viele Punkte hat, würfelt einmal per Linksklick. Die höhere Zahl bekommt den besseren Platz.
// Zwei Leute derselben Gruppe können nie dieselbe Zahl werfen, die Zahlen werden vorher ohne Doppelte gezogen.
//
//   haengeStechen(spiel, farbe)   vor jedem Start: klinkt sich vor die Siegerehrung (_showResult oder _ergebnis). Gilt für alle Spiele, auch künftige.
//                                 Voraussetzung: ranking() liefert punkte (oder gleiche place bei Gleichstand). Teams (Feld team) würfeln je einmal.
//   zeigeStechen({ … })           nur die Anzeige, benutzt auch die Siegerehrung vom Party-Mix in main.js
//
// Online rechnen alle Geräte die Zahlen selbst aus (gemeinsamer Zufall), übertragen wird nur der Klick: befehl('stechen').
import { mische, istMensch, befehl, nurAnzeige } from './netz.js';
import { sounds } from './common.js';

export const WARTE = 9000, ROLLT = 1500, STEHT = 2100;      // ms: wer nicht klickt, würfelt nach WARTE von selbst
const WUERFE = n => mische(Array.from({ length:Math.max(6,n) }, (_,i)=>i+1)).slice(0, n);

/** Gruppen mit Gleichstand: [{ platz, leute:[{ id, ids, name, color, skin, zahl }] }]. r ist nach Plätzen sortiert */
export function gleichstand(r, teamName){
  const g = [];
  if(r.some(e=>e.team!=null)){
    const T = [0,1].map(t=>r.filter(e=>e.team===t)); if(!T[0].length || !T[1].length || T[0][0].place!==T[1][0].place) return g;
    g.push({ platz:1, team:true, leute:T.map((l,t)=>({ id:'team'+t, team:t, ids:l.map(e=>e.id), name:teamName?.(t)?.name || `Team ${t+1}`, color:teamName?.(t)?.f || l[0].color, skin:l[0].skin })) });
  } else for(let i=0;i<r.length;){
    let j = i+1; while(j<r.length && (r[i].punkte!=null ? r[j].punkte===r[i].punkte : r[j].place===r[i].place)) j++;
    if(j-i>1) g.push({ platz:i+1, leute:r.slice(i,j).map(e=>({ id:e.id, ids:[e.id], name:e.kurz || e.name, color:e.color, skin:e.skin })) });
    i = j;
  }
  for(const x of g){ const z = WUERFE(x.leute.length); x.leute.forEach((l,i)=>l.zahl = z[i]); }
  return g;
}
/** Plätze nach den Würfen vergeben. Ändert r an Ort und Stelle */
export function ordneNachWurf(r, g){
  for(const x of g){
    if(x.team){ const [a,b] = [...x.leute].sort((a,b)=>b.zahl-a.zahl); for(const e of r){ const s = e.team===a.team; e.place = s ? 1 : 1+a.ids.length; e.wurf = (s ? a : b).zahl; } continue; }
    [...x.leute].sort((a,b)=>b.zahl-a.zahl).forEach((l,i)=>{ const e = r.find(e=>e.id===l.id); e.place = x.platz+i; e.wurf = l.zahl; });
  }
  return r.sort((a,b)=>a.place-b.place);
}

export function haengeStechen(spiel, farbe){
  const name = spiel._showResult ? '_showResult' : '_ergebnis'; delete spiel[name]; delete spiel.ranking; spiel.stechen?.weg(); spiel.stechen = null;
  const zeigen = spiel[name], rang = spiel.ranking; if(!zeigen || !rang) return; let dran = 0;      // 1: es wird gewürfelt, 2: fertig
  spiel[name] = function(...a){
    if(dran===1) return; if(dran===2 || spiel.serie && !spiel.serie.fertig) return zeigen.apply(spiel, a);
    const r = spiel.serie ? spiel.serie() : rang.call(spiel), g = gleichstand(r, spiel.teamInfo); if(!g.length){ dran = 2; return zeigen.apply(spiel, a); }
    dran = 1; for(const x of g) for(const l of x.leute) l.skin ||= spiel.players.find(p=>p.m.id===l.id)?.m.skin;
    wuerfle(spiel, g, farbe, ()=>{ dran = 2; ordneNachWurf(r, g); if(!spiel.serie) spiel.ranking = ()=>r; zeigen.apply(spiel, a); });
  };
}
function wuerfle(spiel, g, farbe, fertig){
  const alle = g.flatMap(x=>x.leute), da = new Set(), m = id=>spiel.players.find(p=>p.m.id===id)?.m, lokal = l=>l.ids.map(m).filter(x=>x?.human!=null && istMensch(x));
  let rest = alle.length, zu = false;
  const S = spiel.stechen = {
    wurf(id){ const l = alle.find(l=>l.id===id || l.ids.includes(id)); if(!l || da.has(l.id) || zu || !spiel.active) return; da.add(l.id); nurAnzeige(()=>A.wurf(l.id)); if(!--rest) setTimeout(()=>{ if(zu || !spiel.active) return; S.weg(); fertig(); }, ROLLT+STEHT); },
    weg(){ if(zu) return; zu = true; A.weg(); },
  };
  const klick = nr=>{ const l = alle.find(l=>!da.has(l.id) && lokal(l).some(x=>x.human===nr)); if(!l) return; const x = lokal(l).find(x=>x.human===nr); if(!befehl('stechen', 1)) S.wurf(x.id); };
  const A = nurAnzeige(()=>zeigeStechen({ gruppen:g, farbe, klick, ich:l=>{ const h = lokal(l); return !h.length ? null : h.some(x=>x.human===0) ? 0 : 1; } }));
  if(spiel.nx) spiel.nx.style.visibility = 'hidden'; const weg = S.weg; S.weg = ()=>{ if(spiel.nx) spiel.nx.style.visibility = ''; weg(); };
  for(const l of alle) setTimeout(()=>S.wurf(l.id), l.ids.some(id=>istMensch(m(id) || {})) ? WARTE : 1100+Math.random()*1700);
}

// ---------- Anzeige ----------
const CSS = `
.wu{position:fixed;inset:0;z-index:41;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(8px,2.6vh,26px);color:#f4f7ff;font-family:Rubik,system-ui,sans-serif;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation;background:radial-gradient(ellipse at 50% 45%,color-mix(in srgb,var(--f) 26%,rgba(9,11,38,.9)),rgba(6,8,28,.95) 68%);animation:wuAuf .35s both}
.wu *{box-sizing:border-box} @keyframes wuAuf{from{opacity:0}}
.wu h2{margin:0;font:900 clamp(26px,6.4vh,58px)/1 Unbounded,Rubik,sans-serif;text-shadow:0 0 34px var(--f);animation:wuTitel .55s cubic-bezier(.2,1.7,.4,1) both} @keyframes wuTitel{from{opacity:0;transform:scale(1.7)}}
.wu p{margin:0;font-size:clamp(14px,2.5vh,20px);font-weight:600;color:#d5ddff;text-align:center}
.wu-g{display:grid;gap:clamp(6px,1.4vh,12px);justify-items:center} .wu-g>b{font:900 clamp(13px,2.3vh,19px) Unbounded,Rubik,sans-serif;color:#ffd94f}
.wu-l{display:flex;flex-wrap:wrap;justify-content:center;gap:clamp(8px,1.6vw,20px)}
.wu-k{--w:calc(var(--s)*1px);position:relative;width:calc(var(--w)*1.9);padding:calc(var(--w)*.14) 8px calc(var(--w)*.13);border-radius:calc(var(--w)*.24);display:grid;justify-items:center;gap:calc(var(--w)*.1);background:linear-gradient(170deg,color-mix(in srgb,var(--c) 48%,#141a48),rgba(12,16,46,.95) 72%);box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--c) 60%,transparent),0 16px 40px rgba(4,6,26,.55);transition:transform .45s cubic-bezier(.2,1.6,.4,1),opacity .4s,box-shadow .3s;animation:wuKarte .5s cubic-bezier(.2,1.3,.4,1) both} @keyframes wuKarte{from{opacity:0;transform:translateY(50px)}}
.wu-k.ich{box-shadow:inset 0 0 0 3px #fff,0 0 34px color-mix(in srgb,var(--c) 70%,transparent)}
.wu-n{display:flex;align-items:center;gap:7px;max-width:100%;font-weight:800;font-size:clamp(13px,calc(var(--w)*.17),20px)} .wu-n span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .wu-n img{height:calc(var(--w)*.4);margin:calc(var(--w)*-.06) 0}
.wu-t{min-height:1.5em;font:900 clamp(12px,calc(var(--w)*.16),18px)/1.5 Unbounded,Rubik,sans-serif;color:#cfd8ff;text-align:center} .wu-k.ich:not(.da) .wu-t{color:#fff;animation:wuPuls .5s ease-in-out infinite alternate} @keyframes wuPuls{to{transform:scale(1.1);color:#ffe36b}}
.wu-b{width:var(--w);height:var(--w);perspective:calc(var(--w)*4.5);margin:calc(var(--w)*.1) 0 calc(var(--w)*.2)} .wu-w{position:relative;width:100%;height:100%;transform-style:preserve-3d;transform:rotateX(-20deg) rotateY(28deg);animation:wuDreh 5s linear infinite} @keyframes wuDreh{from{transform:rotateX(-22deg) rotateY(0) rotateZ(6deg)}to{transform:rotateX(-22deg) rotateY(360deg) rotateZ(6deg)}}
.wu-k.da .wu-w{animation:none}
.wu-s{position:absolute;inset:0;border-radius:16%;padding:13%;display:grid;grid-template:repeat(3,1fr)/repeat(3,1fr);background:radial-gradient(circle at 32% 24%,color-mix(in srgb,var(--c) 45%,#fff),var(--c) 62%,color-mix(in srgb,var(--c) 70%,#0a0d2c));box-shadow:inset 0 0 calc(var(--w)*.08) rgba(255,255,255,.55);backface-visibility:hidden} .wu-s i{place-self:center;width:76%;height:76%;border-radius:50%;background:#fff;box-shadow:0 0 calc(var(--w)*.07) rgba(255,255,255,.8),inset 0 -2px 3px rgba(30,40,90,.35)}
.wu-k.sieg{transform:translateY(-3%) scale(1.07);box-shadow:inset 0 0 0 3px #ffd34d,0 0 60px rgba(255,200,60,.6)} .wu-k.sieg .wu-t{color:#ffd94f} .wu-k.nach{opacity:.72}
.wu-z{position:absolute;right:-6px;top:-10px;min-width:calc(var(--w)*.44);height:calc(var(--w)*.44);padding:0 6px;border-radius:99px;display:grid;place-items:center;font:900 calc(var(--w)*.24) Unbounded,Rubik,sans-serif;background:linear-gradient(160deg,#fff3b0,#ffc21f);color:#2a1c00;animation:wuTitel .4s cubic-bezier(.2,1.8,.4,1) both}
@media (prefers-reduced-motion:reduce){ .wu,.wu *{animation:none!important;transition:none!important} }`;
const PUNKTE = [[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8],[0,2,3,4,5,6,8],[0,1,2,3,5,6,7,8],[0,1,2,3,4,5,6,7,8]];
const el = (tag, cls, text)=>{ const e = document.createElement(tag); if(cls) e.className = cls; if(text!=null) e.textContent = text; return e; };

/** ich(person) → 0 (Linksklick), 1 (zweiter Spieler am selben Gerät, Enter) oder null. klick(0|1) wird bei einer Eingabe gerufen */
export function zeigeStechen({ gruppen, farbe='#ffc233', klick, ich }){
  if(!document.getElementById('wu-css')){ const st = el('style'); st.id = 'wu-css'; st.textContent = CSS; document.head.append(st); }
  try{ if(document.pointerLockElement) document.exitPointerLock(); }catch(e){}
  const ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(pointer:coarse)').matches, W = el('div','wu'); W.style.setProperty('--f', farbe); W.setAttribute('role','status');
  const viel = Math.max(...gruppen.map(g=>g.leute.length)), s = Math.max(38, Math.min(150, innerWidth*0.86/(Math.min(viel, innerWidth<700 ? 3 : 8)*2.15), (innerHeight*0.66-gruppen.length*26)/(gruppen.length*2.05*(innerWidth<700 && viel>3 ? 2 : 1))));
  W.style.setProperty('--s', s); const mein = gruppen.some(g=>g.leute.some(l=>ich(l)!=null)), team = gruppen[0].team;
  W.append(el('h2', null, 'Gleichstand!'), el('p', null, mein ? `${touch ? 'Tippen' : 'Linksklick'} zum Würfeln. Die höhere Zahl gewinnt.` : 'Der Würfel entscheidet. Die höhere Zahl gewinnt.'));
  const K = new Map(), uhren = [];
  for(const g of gruppen){
    const G = el('div','wu-g'), L = el('div','wu-l'); if(!team) G.append(el('b', null, `Um Platz ${g.platz}`)); G.append(L); W.append(G); g.offen = g.leute.length;
    g.leute.forEach((l,i)=>{
      const k = el('div','wu-k'), n = el('div','wu-n'), b = el('div','wu-b'), w = el('div','wu-w'), t = el('div','wu-t'), h = ich(l); k.style.setProperty('--c', l.color); k.style.animationDelay = i*0.08+'s'; if(h!=null) k.classList.add('ich');
      if(l.skin && !g.team){ const im = new Image(); im.alt = ''; im.src = `skins/thumbs/${l.skin}.webp`; n.append(im); } n.append(el('span', null, l.name));
      const andere = [1,2,3,4,5,6,7,8,9].filter(z=>z!==l.zahl), H = `translateZ(${s/2}px)`;
      ['','rotateY(180deg)','rotateY(90deg)','rotateY(-90deg)','rotateX(90deg)','rotateX(-90deg)'].forEach((r,j)=>{ const f = el('div','wu-s'), z = j ? andere[(j*2+i)%5] : l.zahl; for(let q=0;q<9;q++){ const c = PUNKTE[z].includes(q) ? el('i') : el('u'); f.append(c); } f.style.transform = r+' '+H; w.append(f); });
      t.textContent = h==null ? 'wartet …' : h ? 'Enter drücken!' : touch ? 'Tippen!' : 'Linksklick!'; b.append(w); k.append(n,b,t); L.append(k); K.set(l.id, { k, b, w, t, l, g });
    });
  }
  document.body.append(W); sounds.ready();
  const maus = e=>{ if(e.button || e.target.closest?.('button,select,input,a,dialog,.panel')) return; klick(0); };
  const taste = e=>{ if(e.repeat || e.key==='Escape') return; if(e.code==='Enter' || e.code==='NumpadEnter'){ e.stopImmediatePropagation(); e.preventDefault(); klick(1); klick(0); } else if(e.code==='Space'){ e.stopImmediatePropagation(); e.preventDefault(); klick(0); } };
  const T = setTimeout(()=>{ addEventListener('mousedown', maus, true); W.addEventListener('pointerdown', maus); addEventListener('keydown', taste, true); }, 450); uhren.push(T);      // wer noch vom Spiel her klickt, würfelt nicht aus Versehen
  return {
    el:W,
    wurf(id){
      const K0 = K.get(id); if(!K0 || K0.da) return; K0.da = true; const { k, b, w, t, l, g } = K0; k.classList.add('da'); t.textContent = '…'; const ziel = 'rotateX(-14deg) rotateY(-18deg) rotateZ(0deg)', d = ruhig ? 1 : ROLLT;
      w.style.transform = ziel; w.animate?.([{ transform:'rotateX(-742deg) rotateY(1062deg) rotateZ(-360deg)' }, { transform:'rotateX(-194deg) rotateY(222deg) rotateZ(-90deg)', offset:.6 }, { transform:ziel }], { duration:d, easing:'cubic-bezier(.25,.6,.35,1)' });
      b.animate?.([{ transform:'none' }, { transform:'translateY(-62%) scale(1.12)', offset:.3, easing:'ease-in' }, { transform:'none', offset:.6, easing:'ease-out' }, { transform:'translateY(-17%)', offset:.75, easing:'ease-in' }, { transform:'none', offset:.88 }, { transform:'none' }], { duration:d, easing:'ease-out' });
      sounds.wirbel(); [.6,.88].forEach((u,i)=>uhren.push(setTimeout(()=>sounds.stufe(i), d*u)));
      uhren.push(setTimeout(()=>{ k.append(el('div','wu-z', l.zahl)); t.textContent = ''; sounds.punkt(l.zahl);
        if(!--g.offen){ [...g.leute].sort((a,b)=>b.zahl-a.zahl).forEach((o,i)=>{ const x = K.get(o.id); x.t.textContent = g.team ? (i ? 'verliert' : 'gewinnt!') : `Platz ${g.platz+i}`; x.k.classList.add(i ? 'nach' : 'sieg'); }); sounds.perfect(); } }, d));
    },
    weg(){ uhren.forEach(clearTimeout); removeEventListener('keydown', taste, true); removeEventListener('mousedown', maus, true); W.remove(); },
  };
}
