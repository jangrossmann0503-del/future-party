// Gemeinsame Punkteanzeige zwischen den Runden.
// Ablauf: alter Stand → die Punkte fliegen als Funken aus der Kugel über der Karte in die Balken, jeder Treffer zählt hoch →
// alle Plätze sortieren sich um, Überholer springen nach vorn → die Krone fällt auf den Führenden.
// const t = zeigeTafel({ root, titel, runde, runden, farbe, zeilen:[{ id, name, color, skin, ich, vorher, plus, punkte }], weniger:false, format, einheit }); t.remove();

import { nurAnzeige } from './netz.js';
import { sounds } from './common.js';

const CSS = `
.pt{position:absolute;inset:0;z-index:5;display:grid;place-items:center;pointer-events:none;font-family:Rubik,system-ui,sans-serif;color:#f4f7ff;background:radial-gradient(ellipse at 50% 50%,rgba(8,10,34,.62),rgba(8,10,34,.18) 70%,transparent);animation:ptAuf .3s both}
.pt *{box-sizing:border-box}
.pt-karte{position:relative;width:min(94vw,620px);padding:clamp(12px,2.4vh,22px) clamp(12px,2.4vw,24px) clamp(12px,2.2vh,20px);border-radius:28px;background:linear-gradient(165deg,rgba(38,40,96,.95),rgba(12,16,46,.96) 60%);box-shadow:0 24px 70px rgba(4,6,26,.6),inset 0 1px 0 rgba(255,255,255,.18);animation:ptKarte .5s cubic-bezier(.2,1.25,.4,1) both}
.pt-karte::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:2px;background:linear-gradient(120deg,var(--f),rgba(255,255,255,.12) 35%,rgba(255,255,255,.06) 65%,var(--f));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.pt-kopf{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:clamp(8px,1.8vh,16px)}
.pt-kopf b{font:900 clamp(17px,3vh,25px)/1.1 Unbounded,Rubik,sans-serif;letter-spacing:.01em}
.pt-kopf small{display:block;margin-top:5px;font:600 13px Rubik,sans-serif;letter-spacing:0;color:rgba(214,224,255,.72)}
.pt-runden{display:flex;align-items:center;gap:6px;flex:none}
.pt-runden i{width:11px;height:11px;border-radius:50%;background:rgba(255,255,255,.16)}
.pt-runden i.fertig{background:var(--f)} .pt-runden i.jetzt{width:28px;border-radius:8px;background:var(--f);box-shadow:0 0 14px var(--f)}
.pt-liste{position:relative;height:calc(var(--n)*(var(--h) + 6px) - 6px)}
.pt{--h:clamp(22px,calc((100vh - 130px)/var(--n) - 6px),52px)}
.pt-zeile{position:absolute;left:0;right:0;top:0;height:var(--h);transform:translateY(calc(var(--p)*(var(--h) + 6px)));transition:transform .7s cubic-bezier(.45,-.12,.2,1.08)}
.pt-innen{position:relative;height:100%;display:grid;grid-template-columns:30px var(--h) minmax(0,1fr) auto minmax(54px,auto);align-items:center;gap:clamp(6px,1.4vw,12px);padding:0 14px 0 10px;border-radius:15px;overflow:hidden;background:rgba(255,255,255,.07);animation:ptRein .4s cubic-bezier(.2,1.2,.4,1) both;animation-delay:calc(.12s + var(--i)*.05s)}
.pt-innen::before{content:"";position:absolute;inset:0;transform-origin:left;transform:scaleX(var(--b,0));transition:transform .16s ease-out;background:linear-gradient(90deg,color-mix(in srgb,var(--c) 62%,transparent),color-mix(in srgb,var(--c) 24%,transparent));border-radius:15px}
.pt-innen>*{position:relative}
.pt-zeile.ich .pt-innen{box-shadow:inset 0 0 0 2px rgba(255,255,255,.85)}
.pt-platz{font:900 clamp(14px,2.4vh,18px) Unbounded,Rubik,sans-serif;text-align:center;color:rgba(255,255,255,.72)}
.pt-zeile.gold .pt-platz,.pt-zeile.silber .pt-platz,.pt-zeile.bronze .pt-platz{--m:min(28px,calc(var(--h) - 3px));width:var(--m);height:var(--m);line-height:var(--m);border-radius:50%;font-size:14px;color:#2a1c00;background:linear-gradient(160deg,#fff3b0,#ffc21f)}
.pt-zeile.silber .pt-platz{background:linear-gradient(160deg,#fff,#aebbdc);color:#1d2442} .pt-zeile.bronze .pt-platz{background:linear-gradient(160deg,#ffd9b0,#d9803f);color:#2d1300}
.pt-bild{width:calc(var(--h) - 6px);height:calc(var(--h) - 6px);border-radius:12px;display:grid;place-items:center;overflow:hidden;background:color-mix(in srgb,var(--c) 55%,#12183c);font:900 16px Unbounded,Rubik,sans-serif}
.pt-bild img{width:112%;height:112%;object-fit:contain}
.pt-name{display:flex;align-items:center;gap:7px;min-width:0;font-weight:700;font-size:clamp(14px,2.3vh,17px);text-shadow:0 1px 4px rgba(6,8,30,.6)}
.pt-name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pt-name small{flex:none;padding:2px 7px;border-radius:7px;background:#fff;color:#141a40;font-weight:800;font-size:11px;text-shadow:none}
.pt-name u{flex:none;text-decoration:none;font-size:12px;font-weight:800;opacity:0;transition:opacity .3s} .pt-name u.an{opacity:1} .pt-name u.hoch{color:#8dffab} .pt-name u.runter{color:#ff9fb0}
.pt-plus{padding:3px 9px;border-radius:9px;background:rgba(10,14,42,.55);color:#8dffab;font-weight:800;font-size:clamp(12px,2vh,15px);white-space:nowrap;font-variant-numeric:tabular-nums;opacity:0;scale:.5;transition:opacity .2s,scale .3s cubic-bezier(.2,1.8,.4,1)}
.pt-plus.an{opacity:1;scale:1} .pt-plus.leer{color:rgba(226,233,255,.72)}
.pt-punkte{font:900 clamp(16px,2.9vh,22px) Unbounded,Rubik,sans-serif;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;text-shadow:0 1px 5px rgba(6,8,30,.6)}
.pt-punkte small{margin-left:4px;font:700 11px Rubik,sans-serif;opacity:.75}
.pt-karte{will-change:transform} .pt-funken{position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none}
.pt-topf{position:absolute;left:50%;top:0;z-index:2;width:clamp(46px,9vh,74px);aspect-ratio:1;margin:0;translate:-50% -50%;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 36% 30%,#fff,color-mix(in srgb,var(--f) 70%,#fff) 26%,var(--f) 58%,color-mix(in srgb,var(--f) 45%,#0a0d2c));box-shadow:0 0 0 5px rgba(12,16,46,.95),0 0 0 7px color-mix(in srgb,var(--f) 70%,transparent),0 0 46px var(--f);animation:ptTopf .6s .12s cubic-bezier(.2,1.8,.4,1) both}
.pt-topf svg{width:54%;height:54%;fill:#fff;filter:drop-shadow(0 2px 5px rgba(8,10,34,.55));animation:ptStern 2.4s linear infinite}
.pt-topf.los{animation:ptBeben .09s linear infinite alternate} .pt-topf.leer{scale:0;opacity:0;transition:scale .35s cubic-bezier(.6,-.5,.7,.5),opacity .3s}
.pt-karte.topf{margin-top:clamp(14px,4vh,34px)}
.pt-innen::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(100deg,transparent 35%,rgba(255,255,255,.75) 50%,transparent 65%);transform:translateX(-110%)}
.pt-zeile.fuehrt .pt-innen{box-shadow:inset 0 0 0 2px #ffd34d,0 0 26px rgba(255,194,51,.45)} .pt-zeile.fuehrt .pt-innen::after{animation:ptGlanz .8s .1s ease-out both}
.pt-zeile.ich.fuehrt .pt-innen{box-shadow:inset 0 0 0 2px #fff,0 0 26px rgba(255,194,51,.55)}
.pt-zeile.springt{z-index:4} .pt-zeile.springt .pt-innen{animation:ptSprung .72s cubic-bezier(.3,.1,.3,1) both}
.pt-zeile.faellt .pt-innen{animation:ptSinkt .7s ease both}
.pt-krone{position:absolute!important;z-index:2;left:calc(46px + var(--h)*.5);top:0;width:calc(var(--h)*.56);translate:-50% -34%;rotate:-9deg;filter:drop-shadow(0 3px 4px rgba(6,8,30,.6));animation:ptKrone .55s cubic-bezier(.3,1.5,.5,1) both}
.pt-punkte span{display:inline-block} @keyframes ptTopf{from{opacity:0;scale:0}} @keyframes ptStern{to{rotate:360deg}} @keyframes ptBeben{from{transform:translate(-1px,1px) scale(1.04)}to{transform:translate(1px,-1px) scale(1.1)}}
@keyframes ptGlanz{to{transform:translateX(110%)}} @keyframes ptKrone{from{opacity:0;translate:-50% -190%;rotate:24deg}}
@keyframes ptSprung{0%{transform:none}35%,65%{transform:scale(1.045);box-shadow:0 14px 34px rgba(4,6,26,.75),0 0 30px color-mix(in srgb,var(--c) 70%,transparent)}100%{transform:none}} @keyframes ptSinkt{40%{transform:scale(.965);opacity:.6}}
@keyframes ptAuf{from{opacity:0}} @keyframes ptKarte{from{opacity:0;transform:translateY(26px) scale(.94)}} @keyframes ptRein{from{opacity:0;transform:translateX(-22px)}}
@media (max-width:520px){ .pt-krone{left:calc(44px + var(--h)*.5)} .pt-innen{grid-template-columns:28px var(--h) minmax(0,1fr) auto minmax(38px,auto);padding-right:10px} .pt-plus{padding:3px 6px} }
@media (prefers-reduced-motion:reduce){ .pt,.pt *{animation:none!important;transition:none!important} }
`;
const el = (tag, cls, text)=>{ const e = document.createElement(tag); if(cls) e.className = cls; if(text!=null) e.textContent = text; return e; };

/** So lange braucht die Anzeige, bis alles gezählt und sortiert ist (Sekunden). Danach noch kurz stehen lassen. */
export const TAFEL_ZEIT = 5.6;
const STERN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.6l2.9 6.6 7.1.7-5.4 4.7 1.6 7L12 16.9l-6.2 3.7 1.6-7L2 8.9l7.1-.7z"/></svg>';
const KRONE = '<svg viewBox="0 0 32 24" width="100%" aria-hidden="true"><path d="M3 21L1 6l8 5 7-10 7 10 8-5-2 15z" fill="#ffc93c" stroke="#a86400" stroke-width="1.6" stroke-linejoin="round"/><circle cx="16" cy="15.5" r="2.3" fill="#ff4f7b"/></svg>';

/** Nur Anzeige: verbraucht online keinen Spielzufall und keine Spieluhr */
export function zeigeTafel(o){ return nurAnzeige(()=>tafel(o)); }
function tafel({ root, titel, runde, runden, farbe='#59d8ff', zeilen, weniger=false, format=v=>String(Math.round(v)), einheit='' }){
  if(!document.getElementById('pt-css')){ const st = el('style'); st.id = 'pt-css'; st.textContent = CSS; document.head.append(st); }
  const n = zeilen.length, sort = k=>[...zeilen].map((z,i)=>({ z, i })).sort((a,b)=>(weniger ? a.z[k]-b.z[k] : b.z[k]-a.z[k]) || a.i-b.i).map(x=>x.z);
  // zeilen kommen schon in der richtigen neuen Reihenfolge (mit den Gleichstand-Regeln des Spiels)
  const neu = [...zeilen], alt = zeilen.every(z=>!z.vorher) ? neu : sort('vorher');
  const max = Math.max(1e-6, ...zeilen.map(z=>z.punkte)), anteil = v=>weniger ? Math.max(0.05, 1 - v/max*0.95) : Math.max(0, v/max);   // langer Balken = gut
  const wrap = el('div', 'pt'); wrap.style.setProperty('--f', farbe); wrap.style.setProperty('--n', n); wrap.setAttribute('role', 'status');
  const karte = el('div', 'pt-karte'), kopf = el('div', 'pt-kopf'), rd = el('div', 'pt-runden'); rd.setAttribute('aria-label', `Runde ${runde} von ${runden}`);
  for(let i=1;i<=runden;i++) rd.append(el('i', i<runde ? 'fertig' : i===runde ? 'jetzt' : ''));
  const text = el('b', '', titel); text.append(el('small', '', `Nach Runde ${runde} von ${runden}${weniger ? ' · weniger ist besser' : ''}`)); kopf.append(text, rd); const liste = el('div', 'pt-liste'); karte.append(kopf, liste); wrap.append(karte);
  const R = zeilen.map(z=>{
    const e = el('div', 'pt-zeile' + (z.ich ? ' ich' : '')), inn = el('div', 'pt-innen'); e.style.setProperty('--c', z.color); e.style.setProperty('--i', alt.indexOf(z)); e.style.setProperty('--p', alt.indexOf(z));
    const platz = el('div', 'pt-platz', alt===neu ? '' : alt.indexOf(z)+1), bild = el('div', 'pt-bild', z.name[0]?.toUpperCase());
    if(z.skin){ const im = new Image(); im.alt = ''; im.onload = ()=>bild.replaceChildren(im); im.src = `skins/thumbs/${z.skin}.webp`; }
    const name = el('div', 'pt-name'), pfeil = el('u'); name.append(el('span', '', z.name)); if(z.ich) name.append(el('small', '', z.ich===true ? 'Du' : z.ich)); name.append(pfeil);
    const plus = el('div', 'pt-plus' + (z.plus && !weniger ? '' : ' leer'), (z.plus>=0 ? '+' : '') + format(z.plus)), pkt = el('div', 'pt-punkte'), zahl = el('span', '', format(z.vorher)); pkt.append(zahl); if(einheit) pkt.append(el('small', '', einheit));
    inn.append(platz, bild, name, plus, pkt); e.append(inn); liste.append(e); inn.style.setProperty('--b', z.vorher ? anteil(z.vorher) : 0);
    return { z, e, inn, platz, pfeil, plus, zahl };
  });
  const ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches, topf = el('div', 'pt-topf'), fl = el('canvas', 'pt-funken');
  if(!ruhig){ topf.innerHTML = STERN; karte.classList.add('topf'); karte.append(topf); wrap.append(fl); }
  root.append(wrap);

  // ----- Funken: je Zeile 3 bis 12, wer mehr bekommt, bekommt mehr. Der beste Zugewinn kommt zuletzt an -----
  const uhren = [], um = (s, f)=>uhren.push(setTimeout(f, s*1000)), los = performance.now(); let raf = 0, zu = false, ton = 0;
  const c = fl.getContext('2d'), funken = [], splitter = [], dpr = Math.min(1.5, devicePixelRatio || 1); let W = 0, H = 0, fertigGezaehlt = false;
  const meist = Math.max(1e-6, ...zeilen.map(z=>Math.abs(z.plus))), folge = [...R].sort((a,b)=>weniger ? b.z.plus-a.z.plus : a.z.plus-b.z.plus), abstand = Math.min(0.13, 0.75/Math.max(1,n-1));
  folge.forEach((r,k)=>{ r.start = 0.95+k*abstand; r.zahlF = r.z.plus ? 3+Math.round(9*Math.abs(r.z.plus)/meist) : 0; r.da = 0; });
  const ort = (e, x=0.5)=>{ const a = e.getBoundingClientRect(), b = wrap.getBoundingClientRect(); return [a.left-b.left+a.width*x, a.top-b.top+a.height/2]; };
  const blitz = (x, y, farbe, zahl, kraft)=>{ for(let i=0;i<zahl;i++){ const w = Math.random()*Math.PI*2, v = kraft*(0.35+Math.random()*0.65); splitter.push({ x, y, vx:Math.cos(w)*v, vy:Math.sin(w)*v-kraft*0.3, t:0, d:0.4+Math.random()*0.5, farbe, g:kraft*1.6, r:1.5+Math.random()*2.5 }); } };
  const stand = (r, k)=>{ r.zahl.textContent = format(r.z.vorher + (r.z.punkte-r.z.vorher)*k); const v = r.z.vorher ? anteil(r.z.vorher) : 0; r.inn.style.setProperty('--b', v + (anteil(r.z.punkte)-v)*k); };
  const treffer = (r, x, y)=>{
    r.da++; stand(r, r.da/r.zahlF); r.plus.classList.add('an'); blitz(x, y, r.z.color, 5, 130);
    r.zahl.animate?.([{ transform:'scale(1.38)', color:'#fff6c8' }, { transform:'none' }], { duration:190, easing:'ease-out' });
    if(performance.now()-ton>45){ ton = performance.now(); sounds.punkt(r.da); }
  };
  let vorher = los;
  const bild = ()=>{
    if(zu) return; raf = requestAnimationFrame(bild);
    const jetzt = performance.now(), t = (jetzt-los)/1000, dt = Math.min(0.05, (jetzt-vorher)/1000); vorher = jetzt;
    if(W!==wrap.clientWidth || H!==wrap.clientHeight){ W = wrap.clientWidth; H = wrap.clientHeight; fl.width = W*dpr; fl.height = H*dpr; }
    c.setTransform(dpr,0,0,dpr,0,0); c.clearRect(0,0,W,H); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    if(!fertigGezaehlt) for(const r of R){ const v = r.gestartet || 0, soll = Math.min(r.zahlF, Math.floor((t-r.start)/0.075)+1); for(let i=v;i<soll;i++){ const a = ort(topf), z = ort(r.inn, 0.3+0.6*anteil(r.z.punkte)*(i+1)/r.zahlF); funken.push({ r, a, z, t:0, d:0.5+Math.random()*0.12, seite:(Math.random()-0.5)*Math.min(W,760)*0.9, hoch:-30-Math.random()*70 }); } r.gestartet = Math.max(v, soll); }
    for(let i=funken.length-1;i>=0;i--){
      const f = funken[i]; f.t += dt/f.d; const an = u=>{ u = Math.max(0, Math.min(1,u)); const e = u*u*(1.6-0.6*u), mx = (f.a[0]+f.z[0])/2+f.seite, my = f.a[1]+f.hoch; return [(1-e)*(1-e)*f.a[0]+2*(1-e)*e*mx+e*e*f.z[0], (1-e)*(1-e)*f.a[1]+2*(1-e)*e*my+e*e*f.z[1]]; };
      if(f.t>=1){ funken.splice(i,1); treffer(f.r, f.z[0], f.z[1]); continue; }
      let p = an(f.t); const kopfP = p; for(let k=1;k<=6;k++){ const q = an(f.t-k*0.035); c.globalAlpha = 0.75*(1-k/7); c.strokeStyle = f.r.z.color; c.lineWidth = 7*(1-k/8); c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke(); p = q; }
      c.globalAlpha = 0.35; c.fillStyle = f.r.z.color; c.beginPath(); c.arc(...kopfP, 11, 0, 7); c.fill(); c.globalAlpha = 1; c.fillStyle = '#fff'; c.beginPath(); c.arc(...kopfP, 4, 0, 7); c.fill();
    }
    for(let i=splitter.length-1;i>=0;i--){ const s = splitter[i]; s.t += dt/s.d; if(s.t>=1){ splitter.splice(i,1); continue; } s.vy += s.g*dt; s.x += s.vx*dt; s.y += s.vy*dt; c.globalAlpha = 1-s.t; c.fillStyle = s.farbe; c.beginPath(); c.arc(s.x, s.y, s.r, 0, 7); c.fill(); }
    c.globalAlpha = 1;
  };
  if(!ruhig){ raf = requestAnimationFrame(bild); um(0.8, ()=>topf.classList.add('los')); um(2.5, ()=>topf.classList.replace('los', 'leer')); }
  um(ruhig ? 1.2 : 2.95, ()=>{ fertigGezaehlt = true; funken.length = 0; R.forEach(r=>{ stand(r, 1); r.plus.classList.add('an'); }); });
  // Umsortieren: Wer Plätze gutmacht, hebt ab und zieht über die anderen
  um(3.1, ()=>R.forEach(r=>{ const p = neu.indexOf(r.z), d = alt.indexOf(r.z)-p; r.e.style.setProperty('--p', p); r.platz.textContent = p+1; if(p<3) r.e.classList.add(['gold','silber','bronze'][p]);
    if(d){ r.pfeil.textContent = (d>0 ? '▲' : '▼') + Math.abs(d); r.pfeil.className = 'an ' + (d>0 ? 'hoch' : 'runter'); r.e.classList.add(d>0 ? 'springt' : 'faellt'); } }));
  // Krone für den Führenden. Bei Gleichstand an der Spitze bekommen sie alle Führenden
  um(3.85, ()=>{ R.filter(r=>r.z.punkte===neu[0].punkte).forEach(r=>{ const k = el('div', 'pt-krone'); k.innerHTML = KRONE; r.inn.parentNode.append(k); r.e.classList.add('fuehrt'); if(!ruhig){ const [x,y] = ort(r.inn); for(const f of [r.z.color, '#ffd23f', '#ffffff']) blitz(x, y, f, 16, 420); } }); sounds.perfect(); });
  return { el:wrap, remove(){ if(zu) return; zu = true; uhren.forEach(clearTimeout); cancelAnimationFrame(raf); wrap.remove(); } };
}
