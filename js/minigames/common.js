// Gemeinsame Bausteine für alle Minispiele von Blame Your Friends:
//   showIntro()   – Titelbildschirm mit Regeln, Steuerung, Bereit-Knöpfen und einheitlichem Countdown
//   showPodium()  – Siegerehrung auf eigener Show-Bühne: Treppchen, Krone, Konfetti, Ergebniskarte mit Sparks und Auszeichnungen
//   createYouMarker() – Pfeil über der eigenen Figur
//   announce()    – Kommentator (Sprachausgabe auf Deutsch, sonst nur Einblendung)
//   getFx()/setFx() – Einstellungen für Kamerawackeln und Lichteffekte
//   COINS, coinsFor() – Sparks (Währung) je Platz
//
// Alle Oberflächen liegen in einem eigenen Element mit Klasse "mgc" und stören das jeweilige Minispiel-HUD nicht.
import * as THREE from 'three';
import { createCharacter } from '../characters.js';
import { gemeinsameLautstaerke, serieEintragen, zeitlupeAus } from './neu.js';
import { netzLauf, befehl, nurAnzeige } from './netz.js';
import { KURZ } from './kurz.js';

// ---------- Sparks (die Währung) ----------
/** Kleines Bild des Spark, gleiche Zeichnung wie bilder/spark.svg; hier fest drin, damit die Einzelseiten es auch haben */
const SPARK_BILD = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E%3Ccircle cx='24' cy='24' r='23' fill='%23ffc531' stroke='%23a85c08' stroke-width='2'/%3E%3Ccircle cx='24' cy='24' r='20.6' fill='none' stroke='%23ffeaa0' stroke-width='1.6'/%3E%3Ccircle cx='24' cy='24' r='19' fill='%23111538' stroke='%23b86a0a' stroke-width='1.4'/%3E%3Cg fill='none' stroke-width='3.6'%3E%3Cpath d='M27.77 8.863A15.6 15.6 0 0 1 39.14 20.23' stroke='%23ff4636'/%3E%3Cpath d='M39.14 27.77A15.6 15.6 0 0 1 27.77 39.14' stroke='%23ffae26'/%3E%3Cpath d='M20.23 39.14A15.6 15.6 0 0 1 8.863 27.77' stroke='%23ff7fe0'/%3E%3Cpath d='M8.863 20.23A15.6 15.6 0 0 1 20.23 8.863' stroke='%232ff0ac'/%3E%3C/g%3E%3Cpath fill='%23ffb52e' d='M24 24L24 19L31.42 16.58z'/%3E%3Cpath fill='%23c26a0c' d='M24 24L29 24L31.42 16.58z'/%3E%3Cpath fill='%23ffb52e' d='M24 24L29 24L31.42 31.42z'/%3E%3Cpath fill='%23c26a0c' d='M24 24L24 29L31.42 31.42z'/%3E%3Cpath fill='%23ffb52e' d='M24 24L24 29L16.58 31.42z'/%3E%3Cpath fill='%23c26a0c' d='M24 24L19 24L16.58 31.42z'/%3E%3Cpath fill='%23ffb52e' d='M24 24L19 24L16.58 16.58z'/%3E%3Cpath fill='%23c26a0c' d='M24 24L24 19L16.58 16.58z'/%3E%3Cpath fill='%23fff0b4' d='M24 24L20.18 20.18L24 5.4z'/%3E%3Cpath fill='%23f0a21c' d='M24 24L27.82 20.18L24 5.4z'/%3E%3Cpath fill='%23fff0b4' d='M24 24L27.82 20.18L42.6 24z'/%3E%3Cpath fill='%23f0a21c' d='M24 24L27.82 27.82L42.6 24z'/%3E%3Cpath fill='%23fff0b4' d='M24 24L27.82 27.82L24 42.6z'/%3E%3Cpath fill='%23f0a21c' d='M24 24L20.18 27.82L24 42.6z'/%3E%3Cpath fill='%23fff0b4' d='M24 24L20.18 27.82L5.4 24z'/%3E%3Cpath fill='%23f0a21c' d='M24 24L20.18 20.18L5.4 24z'/%3E%3Cpath d='M24 16.8L31.2 24L24 31.2L16.8 24z' fill='%2327e4f2' stroke='%23111538' stroke-width='1.8'/%3E%3Cpath d='M24 18.4V24H18.4z' fill='%23eaffff'/%3E%3C/svg%3E";
export const COINS = [10, 7, 5];
/** Sparks für einen Platz (1 = Sieger). Ab Platz 4 gibt es 2 Sparks. */
export const coinsFor = place => COINS[place-1] ?? 2;

// ---------- Einstellungen ----------
const FX_KEY = 'skynest-fx';
const FX_DEFAULT = { shake:true, lights:true, voice:true };
let fxCache = null;
/** { shake, lights, voice } – shake: Kamerawackeln, lights: volle Lichteffekte, voice: Kommentator-Stimme */
export function getFx(){
  if(fxCache) return fxCache;
  fxCache = { ...FX_DEFAULT };
  try{ Object.assign(fxCache, JSON.parse(localStorage.getItem(FX_KEY)||'{}')); }catch(e){}
  return fxCache;
}
export function setFx(patch){
  fxCache = { ...getFx(), ...patch };
  try{ localStorage.setItem(FX_KEY, JSON.stringify(fxCache)); }catch(e){}
  return fxCache;
}

// ---------- Ton ----------
let actx = null;
function ctx(){
  if(!actx){ try{ actx = new (window.AudioContext||window.webkitAudioContext)(); }catch(e){ return null; } }
  if(actx.state==='suspended') actx.resume();
  return actx;
}
function tone(freq, dur, { type='triangle', vol=0.18, slide=0, delay=0 }={}){
  const c = ctx(); if(!c) return; const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq*slide), t+dur);
  vol *= gemeinsameLautstaerke(); if(vol<0.0002) return;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
  o.connect(g); g.connect(c.destination); o.start(t); o.stop(t+dur+0.02);
}
export const sounds = {
  count(go){ tone(go?880:440, go?0.45:0.18, { vol:0.2 }); if(go) tone(1320, 0.4, { vol:0.1, delay:0.05 }); },
  ready(){ tone(660, 0.12, { vol:0.15 }); tone(990, 0.16, { vol:0.12, delay:0.08 }); },
  fanfare(){ [523,659,784,1046,784,1046].forEach((f,i)=>tone(f, i>3?0.5:0.22, { vol:0.16, delay:i*0.13 })); },
  punkt(i=0){ tone(620+i*62, 0.1, { type:'triangle', vol:0.075 }); tone(1240+i*124, 0.13, { type:'sine', vol:0.04, delay:0.02 }); },
  coin(i=0){ tone(1200+i*40, 0.09, { type:'square', vol:0.05, delay:i*0.05 }); tone(1800+i*40, 0.12, { type:'square', vol:0.04, delay:i*0.05+0.05 }); },
  stufe(i=0){ tone(130+i*45, 0.32, { type:'sine', vol:0.16, slide:1.9 }); tone(520+i*130, 0.18, { vol:0.05, delay:0.12 }); },
  knaller(i=0){ tone(170+i*9, 0.4, { type:'triangle', vol:0.07, slide:0.3 }); tone(1500+i*70, 0.22, { type:'square', vol:0.012, slide:0.4, delay:0.05 }); },
  wirbel(){ tone(95+Math.random()*25, 0.06, { type:'triangle', vol:0.07, slide:0.6 }); },
  perfect(){ tone(1500, 0.08, { type:'square', vol:0.08 }); tone(2400, 0.25, { type:'sine', vol:0.12, slide:0.7, delay:0.04 }); },
};

// ---------- Kommentator ----------
// Der Sprecher nutzt fertig aufgenommene Zeilen (Game-Master-Stimme wie im Hauptspiel, MP3).
// Solange für einen Satz keine Aufnahme hinterlegt ist, bleibt er stumm – die Spiele zeigen ihr eigenes Banner.
// Aufnahmen eintragen: registerVoice({ 'Finale!':'audio/minispiele/finale.mp3', ... })
const voiceLines = new Map();
const voiceCache = new Map();
export function registerVoice(map){ for(const [text, url] of Object.entries(map)){ voiceLines.set(text, url); } }
/** Spielt die Aufnahme zu diesem Satz, falls vorhanden. Gibt true zurück, wenn etwas abgespielt wird. */
export function announce(text){
  if(!getFx().voice) return false;
  const url = voiceLines.get(text); if(!url) return false;
  try{
    let a = voiceCache.get(url);
    if(!a){ a = new Audio(url); a.preload = 'auto'; voiceCache.set(url, a); }
    a.currentTime = 0; a.volume = Math.min(1, 0.95*Math.max(0.0, gemeinsameLautstaerke()*1.6)); a.play().catch(()=>{});
    return true;
  }catch(e){ return false; }
}
/** Zufällige Zeile aus einer Liste ansagen (nur Zeilen mit Aufnahme). {name} wird ersetzt. */
export function announceOne(lines, vars={}){ return nurAnzeige(()=>ansagen(lines, vars)); }
function ansagen(lines, vars){
  const have = lines.filter(l=>voiceLines.has(l));
  const l = have[(Math.random()*have.length)|0]; if(!l) return false;
  return announce(l.replace(/\{(\w+)\}/g, (_,k)=>vars[k] ?? ''));
}

// ---------- Pfeil über der eigenen Figur ----------
export function createYouMarker(color='#ffd23f'){
  const s = new THREE.Shape(); s.moveTo(0,0); s.lineTo(0.34,0.42); s.lineTo(0.13,0.42); s.lineTo(0.13,0.8); s.lineTo(-0.13,0.8); s.lineTo(-0.13,0.42); s.lineTo(-0.34,0.42); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth:0.12, bevelEnabled:true, bevelSize:0.04, bevelThickness:0.04, bevelSegments:2 });
  geo.translate(0,0,-0.06);
  const mat = new THREE.MeshBasicMaterial({ color:new THREE.Color(color).multiplyScalar(2.2), transparent:true, opacity:0.95, depthTest:false });
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 10;
  return {
    mesh,
    /** pos: Fußpunkt der Figur, h: Höhe über dem Fußpunkt */
    update(t, pos, h=3.2, visible=true){
      mesh.visible = visible; if(!visible) return;
      mesh.position.set(pos.x, pos.y + h + Math.sin(t*4)*0.15, pos.z);
      mesh.rotation.y = t*2.2;
    },
    dispose(){ geo.dispose(); mat.dispose(); mesh.parent?.remove(mesh); }
  };
}

// ---------- CSS ----------
const CSS = `
.mgc{position:fixed;inset:0;z-index:40;font-family:Rubik,system-ui,sans-serif;color:#f4f7ff;pointer-events:none}
.mgc .hidden{display:none!important}
.mgc-intro{position:absolute;inset:0;display:grid;place-items:safe center;overflow:auto;padding:16px 0;pointer-events:auto;
  background:radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--a) 30%,transparent),rgba(6,8,24,.82) 70%);backdrop-filter:blur(3px);animation:mgcFade .35s}
@keyframes mgcFade{from{opacity:0}}
.mgc-box{width:min(94vw,700px);display:grid;gap:14px;justify-items:center;text-align:center}
.mgc-title{font-family:Unbounded,Rubik,sans-serif;font-weight:900;font-size:clamp(34px,8vw,64px);line-height:1;margin:0;
  background:linear-gradient(180deg,#fff,var(--a));-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 6px 24px color-mix(in srgb,var(--a) 60%,transparent));animation:mgcTitle .8s cubic-bezier(.2,1.5,.4,1)}
@keyframes mgcTitle{from{transform:scale(.3) rotate(-6deg);opacity:0}}
.mgc-tag{font-weight:700;font-size:clamp(14px,2.4vw,18px);color:#dfe6ff;margin:-6px 0 0}
.mgc-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;width:100%}
.mgc-step{background:rgba(16,22,48,.85);border:1px solid rgba(170,200,255,.2);border-radius:16px;padding:12px;text-align:left;opacity:0;animation:mgcStep .5s forwards}
.mgc-step b{display:block;font-family:Unbounded,sans-serif;font-size:13px;color:var(--a);margin-bottom:4px}
.mgc-step span{font-size:13px;line-height:1.35;color:#dfe6ff}
@keyframes mgcStep{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
.mgc-keys{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 14px;font-size:13px;color:#c8d2f0}
.mgc-keys kbd{font:700 12px Rubik,sans-serif;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.25);border-bottom-width:3px;border-radius:7px;padding:2px 7px;margin-right:5px;color:#fff}
.mgc-kurz{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);width:min(94vw,960px);gap:0;text-align:left;border-radius:28px;overflow:hidden;background:rgba(12,16,42,.92);border:2px solid color-mix(in srgb,var(--a) 60%,transparent);box-shadow:0 24px 80px rgba(0,0,0,.5),0 0 60px color-mix(in srgb,var(--a) 28%,transparent);animation:mgcKarte .5s cubic-bezier(.2,1.3,.4,1)}
@keyframes mgcKarte{from{transform:translateY(30px) scale(.94);opacity:0}}
.mgc-foto{position:relative;min-height:340px;overflow:hidden;background:color-mix(in srgb,var(--a) 40%,#10143a)} .mgc-foto img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;animation:mgcFoto 9s ease-in-out infinite alternate} @keyframes mgcFoto{from{transform:scale(1.02)}to{transform:scale(1.14)}}
.mgc-foto::after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,rgba(8,10,30,.9),transparent 55%)}
.mgc-foto h1{position:absolute;left:22px;right:16px;bottom:18px;z-index:1;margin:0;font:900 clamp(24px,3.6vw,42px)/1.05 Unbounded,Rubik,sans-serif;color:#fff;text-shadow:0 3px 18px rgba(0,0,0,.6);text-wrap:balance;hyphens:auto;overflow-wrap:break-word}
.mgc-marken{position:absolute;left:16px;top:16px;z-index:1;display:flex;flex-wrap:wrap;gap:6px} .mgc-marken span{padding:5px 11px;border-radius:99px;background:rgba(8,10,30,.78);font:700 13px Rubik,sans-serif;color:#fff}
.mgc-was{padding:24px 26px 22px;display:grid;gap:18px;align-content:center}
.mgc-ziel{margin:0;font:900 clamp(20px,2.7vw,30px)/1.2 Unbounded,Rubik,sans-serif;color:#fff;text-wrap:balance}
.mgc-zusatz{margin:-8px 0 0;font:700 15px Rubik,sans-serif;color:var(--a)}
.mgc-tipps{display:grid;gap:8px} .mgc-tipps div{display:flex;align-items:center;gap:12px;font:600 18px/1.2 Rubik,sans-serif;color:#eef2ff;opacity:0;animation:mgcStep .4s forwards} .mgc-tipps i{flex:none;width:42px;height:42px;display:grid;place-items:center;border-radius:13px;font-size:23px;font-style:normal;background:color-mix(in srgb,var(--a) 24%,rgba(255,255,255,.08))}
.mgc-caps{display:flex;flex-wrap:wrap;gap:12px 18px;padding-top:16px;border-top:1px solid rgba(255,255,255,.14)} .mgc-cap{display:grid;justify-items:center;align-content:end;gap:6px;font:600 14px Rubik,sans-serif;color:#dfe6ff}
.mgc-cap>span{display:flex;gap:3px;align-items:flex-end;min-height:44px} .mgc-cap kbd{box-sizing:border-box;min-width:30px;height:30px;padding:0 8px;display:grid;place-items:center;border-radius:8px;background:linear-gradient(#fff,#d5dcf4);color:#141a3c;font:900 14px Rubik,sans-serif;box-shadow:0 3px 0 #8390c0} .mgc-cap kbd.lang{min-width:92px}
.mgc-wasd{display:grid;grid-template-columns:repeat(3,22px);gap:3px} .mgc-wasd kbd{min-width:0;width:22px;height:21px;padding:0;font-size:11px;border-radius:6px;box-shadow:0 2px 0 #8390c0} .mgc-wasd kbd:first-child{grid-column:2} .mgc-wasd kbd:nth-child(2){grid-column:1}
.mgc-cap svg{height:44px;width:auto;display:block} .mgc-zwei{font:600 13px Rubik,sans-serif;color:#c8d2f0}
@media (max-width:640px){.mgc-kurz{grid-template-columns:1fr} .mgc-foto{min-height:150px} .mgc-was{padding:16px;gap:12px}}
@media (max-height:520px) and (min-width:641px){.mgc-box{gap:8px} .mgc-foto{min-height:220px} .mgc-was{padding:12px 18px;gap:9px} .mgc-ziel{font-size:19px} .mgc-tipps{gap:4px} .mgc-tipps div{font-size:15px} .mgc-tipps i{width:30px;height:30px;font-size:17px;border-radius:9px} .mgc-caps{padding-top:8px;gap:6px 14px} .mgc-cap{font-size:12px;gap:3px} .mgc-foto h1{font-size:24px}}
@media (min-width:1500px) and (min-height:820px){.mgc-kurz{zoom:1.22}}
@media (prefers-reduced-motion:reduce){.mgc-foto img{animation:none}}
.mgc-ready{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.mgc-ready button{min-height:48px;min-width:170px;padding:0 18px;border-radius:14px;border:2px solid var(--c);background:rgba(16,22,48,.9);color:#fff;font:700 15px Rubik,sans-serif;cursor:pointer}
.mgc-ready button small{display:block;font-weight:500;font-size:11px;opacity:.75}
.mgc-ready button.on{background:var(--c);color:#111;box-shadow:0 0 20px var(--c)}
.mgc-bots{font-size:12px;color:#aab6dd}
.mgc-count{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);font-family:Unbounded,sans-serif;font-weight:900;font-size:clamp(70px,16vw,170px);
  color:#fff;text-shadow:0 0 40px var(--a),0 8px 30px rgba(0,0,0,.5);animation:mgcCount .9s cubic-bezier(.2,1.6,.4,1)}
@keyframes mgcCount{from{transform:translate(-50%,-50%) scale(2.2);opacity:0}}
.mgc-wisch{position:absolute;inset:-2px;z-index:3;background:linear-gradient(105deg,#070a20 0 46%,var(--a) 46% 50%,#fff 50% 50.6%,var(--a) 50.6% 54%,#070a20 54%);background-size:260% 100%;animation:mgcWisch .95s cubic-bezier(.6,0,.3,1) both}
@keyframes mgcWisch{0%{clip-path:polygon(0 0,0 0,-20% 100%,-20% 100%);background-position:100% 0}40%,48%{clip-path:polygon(0 0,120% 0,100% 100%,-20% 100%)}100%{clip-path:polygon(120% 0,120% 0,100% 100%,100% 100%);background-position:0 0}}
.mgc-held{position:absolute;left:0;top:max(18px,3.2vh);width:var(--frei,100%);text-align:center;padding:0 76px;box-sizing:border-box;transition:width .8s cubic-bezier(.4,0,.2,1)}
.mgc-held small{display:block;font:700 clamp(12px,1.9vh,15px)/1.3 Rubik,sans-serif;color:rgba(236,241,255,.92);text-shadow:0 1px 6px rgba(4,6,24,.8)}
.mgc-held b{display:block;margin-top:4px;font:900 clamp(24px,5.6vh,54px)/1.08 Unbounded,Rubik,sans-serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:2px 0 6px;
  background:linear-gradient(180deg,#fffbe6 10%,#ffd23f 55%,#ff9d2e);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 18px rgba(255,176,40,.45));animation:mgcHeld .6s cubic-bezier(.2,1.5,.4,1) both}
@keyframes mgcHeld{from{transform:scale(1.7);opacity:0}}
.mgc-held::before{content:"";position:absolute;inset:-60px 10% -26px;z-index:-1;background:radial-gradient(closest-side,rgba(6,8,28,.62),transparent)}
.mgc-skip{position:absolute;white-space:nowrap;left:50%;bottom:20px;transform:translateX(-50%);padding:7px 14px;border-radius:99px;background:rgba(8,11,34,.7);font:600 13px Rubik,sans-serif;color:rgba(236,241,255,.85)}
.mgc-pod{position:absolute;right:max(16px,2.6vw);top:50%;transform:translateY(-50%);width:min(92vw,384px);max-height:94vh;display:flex;flex-direction:column;pointer-events:auto;overflow:hidden;box-sizing:border-box;
  background:linear-gradient(165deg,rgba(36,40,92,.94),rgba(11,15,42,.96) 55%);border-radius:28px;box-shadow:0 26px 80px rgba(3,5,24,.6),inset 0 1px 0 rgba(255,255,255,.16);animation:mgcKarte .65s cubic-bezier(.2,1.1,.3,1) both}
.mgc-pod *{box-sizing:border-box}
@keyframes mgcKarte{from{opacity:0;transform:translate(60px,-50%)}}
.mgc-pod::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:2px;pointer-events:none;z-index:2;background:linear-gradient(130deg,var(--a),rgba(255,255,255,.12) 32%,rgba(255,255,255,.05) 70%,var(--a));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.mgc-roll{overflow:auto;padding:18px 16px 4px;min-height:0;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.25) transparent}
.mgc-pod h2{margin:0 4px 12px;font:900 19px/1.2 Unbounded,Rubik,sans-serif}
.mgc-pod ol{list-style:none;margin:0 0 12px;padding:0;display:grid;gap:5px}
.mgc-pod li{position:relative;display:grid;grid-template-columns:28px 36px minmax(0,1fr) auto;align-items:center;gap:9px;height:42px;padding:0 12px 0 7px;border-radius:14px;overflow:hidden;font-weight:700;font-size:15px;
  background:linear-gradient(90deg,color-mix(in srgb,var(--c) 34%,transparent),rgba(255,255,255,.06) 62%);animation:mgcZeile .45s cubic-bezier(.2,1.1,.4,1) both;animation-delay:calc(.2s + var(--i)*.06s)}
@keyframes mgcZeile{from{opacity:0;transform:translateX(34px)}}
.mgc-pod li.p1{height:54px;font-size:17px;background:linear-gradient(90deg,rgba(255,200,50,.55),rgba(255,160,50,.12) 75%)}
.mgc-pod li.kopf{display:block;height:auto;padding:4px 6px 0;background:none;overflow:visible;font:900 14px/1.3 Unbounded,Rubik,sans-serif;color:#ffd94f} .mgc-pod li.kopf.aus{margin-top:6px;color:#b9c3ea}
.mgc-pod li.ich{box-shadow:inset 0 0 0 2px rgba(255,255,255,.8)}
.mgc-pod li>b{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font:900 13px/1 Unbounded,Rubik,sans-serif;color:rgba(255,255,255,.8)}
.mgc-pod li.p1>b{background:linear-gradient(160deg,#fff3b0,#ffc21f);color:#2a1c00}
.mgc-pod li.p2>b{background:linear-gradient(160deg,#fff,#aebbdc);color:#1d2442}
.mgc-pod li.p3>b{background:linear-gradient(160deg,#ffd9b0,#d9803f);color:#2d1300}
.mgc-bild{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;overflow:hidden;background:color-mix(in srgb,var(--c) 55%,#12183c);font:900 15px Unbounded,Rubik,sans-serif}
.mgc-pod li.p1 .mgc-bild{height:44px;border-radius:13px}
.mgc-bild img{width:112%;height:112%;object-fit:contain}
.mgc-pod li span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mgc-pod li em{font-style:normal;font-weight:800;color:#ffd94f;display:flex;align-items:center;gap:6px;font-variant-numeric:tabular-nums}
.mgc-pod li em::before{content:"";width:1.45em;height:1.45em;background:url("${SPARK_BILD}") center/contain no-repeat}
.mgc-aw{display:grid;gap:5px;margin:0 0 12px}
.mgc-aw div{display:grid;grid-template-columns:30px minmax(0,1fr);gap:0 9px;align-items:center;padding:7px 10px 7px 7px;border-radius:14px;background:rgba(255,255,255,.06);font-size:13px;line-height:1.3;color:#dbe3ff}
.mgc-aw div svg{grid-row:span 2;width:30px;height:30px}
.mgc-aw div i{grid-row:span 2;width:30px;font-style:normal;font-size:21px;line-height:1;text-align:center}
.mgc-aw div b{color:#fff;font:700 12.5px/1.3 Unbounded,Rubik,sans-serif}
.mgc-pod li em.pkt{color:#fff} .mgc-pod li em.pkt::before{display:none}
.mgc-pod h3{margin:0 4px 8px;font:700 13px/1.3 Unbounded,Rubik,sans-serif}
.mgc-spiele{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:7px;margin:0 0 12px}
.mgc-spiele div{position:relative;overflow:hidden;border-radius:13px;background:rgba(255,255,255,.07);border-bottom:3px solid var(--c);animation:mgcZeile .45s cubic-bezier(.2,1.1,.4,1) both;animation-delay:calc(.7s + var(--i)*.08s)}
.mgc-spiele img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover} .mgc-spiele b,.mgc-spiele span{display:block;padding:0 7px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 11px/1.4 Rubik,sans-serif;color:#cfd8ff} .mgc-spiele b{padding-top:4px} .mgc-spiele span{padding-bottom:5px;font-weight:800;font-size:13px;color:#fff}
.mgc-warte{flex:1;margin:0;min-height:50px;display:grid;place-items:center;padding:8px 14px;border-radius:16px;background:rgba(255,255,255,.08);font:600 15px/1.35 Rubik,sans-serif;text-align:center;color:#e6ecff}
.mgc-frage{animation:mgcFrage 1s ease-in-out infinite alternate} @keyframes mgcFrage{from{opacity:.55;transform:scale(.97)}}
.mgc-held.gross b{font-size:clamp(28px,7.2vh,68px);animation:mgcChamp .8s cubic-bezier(.2,1.7,.35,1) both} @keyframes mgcChamp{from{opacity:0;transform:scale(2.6) rotate(-5deg);filter:blur(8px)}}
.mgc-serie{margin:0 0 12px;padding:10px 12px;border-radius:14px;background:rgba(120,160,255,.1);font-size:13px;display:grid;gap:5px}
.mgc-serie>b{font:700 12.5px Unbounded,Rubik,sans-serif}
.mgc-serie>div{display:grid;grid-template-columns:78px 1fr auto;gap:8px;align-items:center}
.mgc-serie span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mgc-serie i{height:7px;border-radius:4px;background:linear-gradient(90deg,var(--c) var(--w),rgba(255,255,255,.12) var(--w))}
.mgc-serie em{font-style:normal;font-weight:700;color:#ffd23f}
.mgc-btns{display:flex;gap:10px;flex:none;padding:10px 16px 16px}
.mgc-btns button{flex:1;min-height:50px;border-radius:16px;border:0;background:rgba(255,255,255,.12);font:700 16px Rubik,sans-serif;color:#fff;cursor:pointer;transition:transform .12s,filter .12s}
.mgc-btns button:hover{filter:brightness(1.12);transform:translateY(-1px)} .mgc-btns button:active{transform:translateY(1px)}
.mgc-btns button:focus-visible{outline:3px solid #fff;outline-offset:2px}
.mgc-btns button.main,.mgc-btns button:only-child{background:linear-gradient(180deg,#ffdc55,#ff9a3d);color:#2a1300}
@media (max-width:760px) and (orientation:portrait){ .mgc-pod{top:auto;bottom:10px;right:50%;transform:translateX(50%);max-height:50vh;border-radius:24px} @keyframes mgcKarte{from{opacity:0;transform:translate(50%,60px)}} .mgc-roll{padding-top:14px} .mgc-held{padding:0 64px} }
@media (max-height:520px) and (orientation:landscape){ .mgc-pod{width:min(44vw,360px);right:10px} .mgc-roll{padding:12px 12px 2px} .mgc-pod li,.mgc-pod li.p1{height:36px;font-size:14px} .mgc-bild,.mgc-pod li.p1 .mgc-bild{height:32px;width:32px} .mgc-btns{padding:8px 12px 12px} .mgc-btns button{min-height:44px} .mgc-held{top:8px} }
@media (prefers-reduced-motion:reduce){ .mgc *,.mgc *::before{animation:none!important;transition:none!important} .mgc-wisch{display:none} }
`;
function root(){
  if(!document.getElementById('mgc-css')){ const st = document.createElement('style'); st.id = 'mgc-css'; st.textContent = CSS; document.head.append(st); }
  const r = document.createElement('div'); r.className = 'mgc'; document.body.append(r); return r;
}
const el = (tag, cls, text)=>{ const e = document.createElement(tag); if(cls) e.className = cls; if(text!=null) e.textContent = text; return e; };

// ---------- Intro ----------
/** Zeichnet eine Taste oder Maus für die Kurzerklärung (Kürzel siehe kurz.js) */
function kappe(k){
  const s = el('span'), kbd = (t,c)=>{ const e = el('kbd',c,t); s.append(e); return e; };
  if(k==='WASD'){ const g = el('div','mgc-wasd'); for(const t of 'WASD') g.append(el('kbd',null,t)); s.append(g); }
  else if(['LMB','RMB','MAUS'].includes(k)){ s.innerHTML = `<svg viewBox="0 0 34 48" aria-hidden="true"><rect x="2" y="2" width="30" height="44" rx="15" fill="#fff"/>${k==='LMB' ? '<path d="M16 2.2A14 14 0 0 0 2 17v4h14z" fill="var(--a)"/>' : k==='RMB' ? '<path d="M18 2.2A14 14 0 0 1 32 17v4H18z" fill="var(--a)"/>' : '<path d="M17 25v14M10 32h14M17 25l-3 3M17 25l3 3M17 39l-3-3M17 39l3-3M10 32l3-3M10 32l3 3M24 32l-3-3M24 32l-3 3" stroke="#3a4478" stroke-width="2" stroke-linecap="round" fill="none"/>'}<path d="M2 21h30M17 2v19" stroke="#8390c0" stroke-width="1.6"/><rect x="2" y="2" width="30" height="44" rx="15" fill="none" stroke="#8390c0" stroke-width="2"/></svg>`; s.setAttribute('role','img'); s.setAttribute('aria-label',{ LMB:'Linksklick', RMB:'Rechtsklick', MAUS:'Maus bewegen' }[k]); }
  else if(k==='LEER') kbd('Leertaste','lang'); else if(k==='LEER LEER') kbd('2× Leertaste','lang'); else if(k==='SHIFT') kbd('Shift ⇧','lang'); else if(k==='0-9') kbd('0 – 9'); else if(/^[A-Z]{2}$/.test(k)) for(const t of k) kbd(t); else kbd(k); return s;
}
/** Die Karte vor dem Spiel: Bild, ein Satz, kurze Tipps, Tasten */
function kurzKarte(K, info, touch){
  const k = info.rolle && K.rolle || K, c = el('div','mgc-kurz'), f = el('div','mgc-foto'), b = document.createElement('img'), w = el('div','mgc-was'), m = el('div','mgc-marken'); b.src = `bilder/minispiele/${helfer.spiel.id}.webp`; b.alt = ''; b.onerror = ()=>b.remove();
  for(const t of [helfer.spiel.gruppe, info.runden>1 && `${info.runden} Runden`]) if(t) m.append(el('span',null,t)); f.append(b,m,el('h1',null,info.title)); w.append(el('p','mgc-ziel',k.ziel)); if(info.zusatz) w.append(el('p','mgc-zusatz',info.zusatz));
  const T = el('div','mgc-tipps'); k.tipps.forEach(([i,t],n)=>{ const d = el('div'); d.style.animationDelay = 0.25+n*0.12+'s'; d.append(el('i',null,i),el('span',null,t)); T.append(d); }); w.append(T);
  const C = el('div','mgc-caps'); if(touch) (info.touchControls||[]).forEach(([a,t])=>{ const d = el('div','mgc-cap'); d.append(kappe(a),el('b',null,t)); C.append(d); }); else k.tasten.forEach(([a,t])=>{ const d = el('div','mgc-cap'); d.append(kappe(a),el('b',null,t)); C.append(d); }); if(C.children.length) w.append(C);
  if(!touch && info.humans?.some(h=>h.set===1)){ const l = (info.controls||[]).filter(([,t])=>/ 2$/.test(t)).map(([a,t])=>t==='Spieler 2' ? a : `${a} ${t.replace(/ 2$/,'')}`); if(l.length) w.append(el('div','mgc-zwei','Spieler 2: '+l.join(' · '))); }
  c.append(f,w); return c;
}
/**
 * Titelbildschirm + Bereit + Countdown. Gibt ein Promise zurück, das bei „Los!“ erfüllt wird.
 * info: { title, tagline, accent, rules:[{title,text}] oder [text], controls:[[taste, text]], humans:[{name,color,set}],
 *         onCount?(n) – wird bei 3,2,1,0 aufgerufen (0 = Los), signal?: AbortSignal }
 * set: 0 = Spieler 1 (Leertaste), 1 = Spieler 2 (Enter). Ohne Menschen startet es nach 2,5 s von selbst.
 */
let letztesIntro = {};   // Titel, Akzentfarbe und Menschen des laufenden Spiels, für die Siegerehrung
export function showIntro(info){
  const netz = netzLauf(), alle = netz && netz.personen.map(m=>({ id:m.id, name:m.name, color:m.color, ich:m.id===netz.ich }));
  letztesIntro = { title:info.title, accent:info.accent, humans:netz ? alle.filter(h=>h.ich) : info.humans };
  const accent = info.accent || '#ff8a3d', schnell = helfer.schnell; helfer.schnell = null;
  if(schnell) info = { ...info, title:schnell.runde===schnell.runden ? 'Letzte Runde' : `Runde ${schnell.runde}`, tagline:`${info.title} · Runde ${schnell.runde} von ${schnell.runden}`, rules:null, controls:null, touchControls:null };
  const r = root(); r.style.setProperty('--a', accent);
  const wrap = el('div', 'mgc-intro'); r.append(wrap);
  const box = el('div', 'mgc-box'); wrap.append(box);
  const touch = matchMedia('(pointer:coarse)').matches, K = !schnell && KURZ[helfer.spiel?.id]; if(K){ box.style.width = 'min(94vw,960px)'; box.append(kurzKarte(K,info,touch)); info = { ...info, tagline:null, rules:null, controls:null, touchControls:null }; }
  else box.append(el('h1', 'mgc-title', info.title||'Minispiel'));
  if(info.tagline) box.append(el('p', 'mgc-tag', info.tagline));
  if(info.rules?.length){
    const steps = el('div', 'mgc-steps');
    info.rules.forEach((x,i)=>{
      const s = el('div', 'mgc-step'); s.style.animationDelay = (0.35 + i*0.35)+'s';
      const t = typeof x==='string' ? { title:`${i+1}.`, text:x } : x;
      s.append(el('b', null, t.title), el('span', null, t.text)); steps.append(s);
    });
    box.append(steps);
  }
  const ctrl = touch ? (info.touchControls||[]) : (info.controls||[]);
  if(ctrl.length){
    const k = el('div', 'mgc-keys');
    ctrl.forEach(([key, text])=>{ const s = el('span'); s.append(el('kbd', null, key), document.createTextNode(text)); k.append(s); });
    box.append(k);
  }
  const humans = schnell ? [] : alle || info.humans || [];
  const ready = new Set();
  const btns = el('div', 'mgc-ready'); box.append(btns);
  const keyFor = h => h.set===1 ? 'Enter' : (touch ? 'Tippen' : 'Leertaste');
  const bmap = humans.map(h=>{
    const b = el('button'); b.type = 'button'; b.style.setProperty('--c', h.color||'#ffd23f');
    const upd = ()=>{ b.textContent = ready.has(h) ? `${h.name} ist bereit` : `${h.name}: Bereit?`; const s = el('small', null, ready.has(h) ? 'Warte auf die anderen …' : netz && !h.ich ? 'noch nicht bereit' : `${keyFor(h)} oder klicken`); b.append(s); b.classList.toggle('on', ready.has(h)); };
    if(netz && !h.ich) b.disabled = true; b.addEventListener('click', ()=>druecke(h)); upd(); btns.append(b); return { h, b, upd };
  });
  const druecke = h=>{ if(!netz) mark(h); else if(h.ich && !ready.has(h)) befehl('bereit'); };
  let mark = ()=>{};   // wird unten gesetzt, sobald der Titelbildschirm läuft
  const bots = netz ? netz.spieler.length-humans.length : info.botCount ?? 0;
  if(bots && !schnell) box.append(el('div', 'mgc-bots', `${bots} Bot${bots>1?'s':''} sind bereit`));

  const ablauf = resolve=>{
    let started = false, timer = null;
    const cleanup = ()=>{ removeEventListener('keydown', onKey, true); clearTimeout(timer); };
    const go = ()=>{
      if(started) return; started = true; cleanup();
      wrap.style.transition = 'opacity .3s'; wrap.style.opacity = '0'; setTimeout(()=>wrap.remove(), 320);
      let n = 3;
      const tick = ()=>{
        if(info.signal?.aborted){ r.remove(); return; }
        r.querySelector('.mgc-count')?.remove();
        const c = el('div', 'mgc-count', n>0 ? String(n) : 'Los!'); r.append(c);
        sounds.count(n===0); info.onCount?.(n);
        if(n===0){ setTimeout(()=>r.remove(), 700); resolve(); return; }
        n--; setTimeout(tick, 800);
      };
      setTimeout(tick, 300);
    };
    mark = h=>{
      if(started || ready.has(h)) return;
      ready.add(h); sounds.ready(); bmap.forEach(x=>x.upd());
      if(ready.size>=humans.length) timer = setTimeout(go, 450);
    };
    function onKey(e){
      if(e.repeat) return;
      if(e.code==='Space'){ const h = humans.find(x=>netz ? x.ich : x.set!==1); if(h){ e.preventDefault(); e.stopPropagation(); druecke(h); } }
      if(e.code==='Enter' || e.code==='NumpadEnter'){ const h = netz ? humans.find(x=>x.ich) : humans.find(x=>x.set===1) || (humans.length===1 ? humans[0] : null); if(h){ e.preventDefault(); e.stopPropagation(); druecke(h); } }
    }
    addEventListener('keydown', onKey, true);
    info.signal?.addEventListener('abort', ()=>{ cleanup(); r.remove(); });
    if(!humans.length) timer = setTimeout(go, schnell ? 1300 : 2500);
    else setTimeout(()=>(netz ? bmap.find(x=>x.h.ich) : bmap[0])?.b.focus({ preventScroll:true }), 50);
    if(netz){
      const wer = id=>humans.find(h=>h.id===id);
      netz.intro = {
        bereit(id){ const h = wer(id); if(!h) return; mark(h); if(id===netz.wirt && !started && ready.size<humans.length) setTimeout(go, 15000); },      // ist der Host bereit, geht es spätestens 15 Sekunden später los
        weg(id){ const h = wer(id); if(!h) return; const i = bmap.findIndex(x=>x.h===h); bmap[i].b.remove(); bmap.splice(i,1); humans.splice(humans.indexOf(h),1); if(!started && humans.length && ready.size>=humans.length) timer = setTimeout(go, 450); },
      };
    }
  };
  if(!netz) return new Promise(ablauf);
  // Online muss es im selben Rechenschritt weitergehen. Ein Promise würde erst danach antworten
  let da = false; const danach = [], kette = { then(f){ da ? f() : danach.push(f); return kette; }, catch(){ return kette; } };
  ablauf(()=>{ da = true; danach.forEach(f=>f()); }); return kette;
}

// ---------- Siegerehrung ----------
let podiumActive = false;
/** true, solange die Siegerehrung die Kamera steuert – das Minispiel sollte dann seine eigene Kamera nicht setzen. */
export const isPodiumActive = ()=>podiumActive;

const METALL = { 1:'#ffc93c', 2:'#c3cfee', 3:'#e8935a' };
const HOEHE = { 1:2.3, 2:1.5, 3:0.95 };

function rechteck(w, d, r){
  const s = new THREE.Shape(), x = w/2, y = d/2;
  s.moveTo(-x+r,-y); s.lineTo(x-r,-y); s.quadraticCurveTo(x,-y,x,-y+r); s.lineTo(x,y-r); s.quadraticCurveTo(x,y,x-r,y);
  s.lineTo(-x+r,y); s.quadraticCurveTo(-x,y,-x,y-r); s.lineTo(-x,-y+r); s.quadraticCurveTo(-x,-y,-x+r,-y); return s;
}
/** Abgerundeter Quader, steht auf y=0 */
function klotz(w, h, d, r=0.28, fase=0.05){
  const geo = new THREE.ExtrudeGeometry(rechteck(w-fase*2, d-fase*2, r), { depth:h-fase*2, bevelEnabled:true, bevelSize:fase, bevelThickness:fase, bevelSegments:3, curveSegments:10 });
  geo.rotateX(-Math.PI/2); geo.translate(0, fase, 0); return geo;
}
function leinwand(w, h, male, srgb=true){
  const c = document.createElement('canvas'); c.width = w; c.height = h; male(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if(srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const SCHRIFT = 'Unbounded, Rubik, sans-serif';
/** Anzeige vorne am Treppchen: große Platzzahl und darunter der Name */
function schildTex(w, h, platz, name, farbe){
  return leinwand(512, Math.round(512*h/w), (g, W, H)=>{
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const nameH = 62, zahl = Math.min(330, (H-nameH-20)*1.12, W*1.25/String(platz).length), v = g.createLinearGradient(0, (H-nameH)/2-zahl*0.4, 0, (H-nameH)/2+zahl*0.4);
    v.addColorStop(0, '#ffffff'); v.addColorStop(0.45, farbe); v.addColorStop(1, new THREE.Color(farbe).multiplyScalar(0.6).getStyle());
    g.fillStyle = v; g.font = `900 ${zahl}px ${SCHRIFT}`; g.fillText(String(platz), W/2, (H-nameH)/2+zahl*0.05);
    let px = 46; do{ g.font = `700 ${px}px Rubik, sans-serif`; px -= 2; } while(px>22 && g.measureText(name).width>W-30);
    g.fillStyle = '#f4f7ff'; g.fillText(name, W/2, H-nameH/2-4, W-20);
  });
}
/** Studiolicht als Spiegelung: gleiche Beleuchtung in jedem Minispiel, egal wie die Map aussieht */
function studioTex(akzent){
  const t = leinwand(512, 256, (g, W, H)=>{
    const v = g.createLinearGradient(0,0,0,H); v.addColorStop(0,'#4a5490'); v.addColorStop(0.5,'#232a58'); v.addColorStop(1,'#0a0d22'); g.fillStyle = v; g.fillRect(0,0,W,H);
    g.filter = 'blur(6px)'; g.fillStyle = '#ffffff'; g.fillRect(60,34,110,34); g.fillRect(300,24,150,30);
    g.fillStyle = akzent; g.fillRect(12,70,16,110); g.fillRect(236,60,16,120); g.fillRect(484,70,16,110);
  });
  t.mapping = THREE.EquirectangularReflectionMapping; return t;
}
function krone(){
  const s = new THREE.Shape(), n = 5, b = Math.PI*2*0.34;
  s.moveTo(0,0); s.lineTo(b,0); for(let i=n;i>0;i--){ s.lineTo(b*i/n, 0.42); s.lineTo(b*(i-0.5)/n, 0.2); } s.lineTo(0,0.42); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth:0.045, bevelEnabled:true, bevelSize:0.012, bevelThickness:0.012, bevelSegments:2, curveSegments:4, steps:1 });
  // flaches Band zum Ring biegen (vorher fein unterteilen, damit es rund wird)
  const p = geo.index ? geo.toNonIndexed() : geo, a = p.attributes.position, out = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Vector3();
  const teile = (x,y,z,k)=>{ const lx = Math.max(x.x,y.x,z.x)-Math.min(x.x,y.x,z.x); if(k<=0 || lx<0.12){ for(const q of [x,y,z]) out.push(q.x,q.y,q.z); return; }
    const e = [[x,y,z],[y,z,x],[z,x,y]].sort((u,w)=>Math.abs(w[0].x-w[1].x)-Math.abs(u[0].x-u[1].x))[0]; const m = M.clone().addVectors(e[0],e[1]).multiplyScalar(0.5); teile(e[0],m,e[2],k-1); teile(m,e[1],e[2],k-1); };
  for(let i=0;i<a.count;i+=3) teile(A.fromBufferAttribute(a,i).clone(), B.fromBufferAttribute(a,i+1).clone(), C.fromBufferAttribute(a,i+2).clone(), 7);
  for(let i=0;i<out.length;i+=3){ const w = out[i]/b*Math.PI*2, r = 0.34+out[i+2]+(out[i+1]*0.16); out[i] = Math.sin(w)*r; out[i+2] = Math.cos(w)*r; }
  geo.dispose(); p.dispose();
  const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); f.computeVertexNormals(); return f;
}
let _kGeo, _kMat;
/** Ab Runde 2 trägt, wer nach Punkten allein führt, eine Krone (auf der Figur und am Namensschild oben). Ergebnis steht in spiel.koenig. */
export function fuehrerKrone(spiel){
  spiel.koenig = null; spiel._krone?.removeFromParent(); if(spiel.runde<2) return null;
  const max = Math.max(...spiel.players.map(p=>p.punkte)), l = spiel.players.filter(p=>p.punkte===max); if(l.length!==1 || max<=0) return null; const p = spiel.koenig = l[0];
  const o = spiel._krone ||= new THREE.Mesh(_kGeo ||= krone(), _kMat ||= new THREE.MeshStandardMaterial({ color:'#ffd357', metalness:0.6, roughness:0.25, emissive:'#c98a10', emissiveIntensity:0.9, side:THREE.DoubleSide }));
  o.position.set(0,1.92,0); o.rotation.set(0.1,0,0.14); o.scale.setScalar(0.95); p.c.root.add(o); p.chip.classList.add('fuehrt');
  if(!document.getElementById('mg-css-krone')){ const s = document.createElement('style'); s.id = 'mg-css-krone'; s.textContent = '.mg .mg-chip.fuehrt{position:relative;border-color:#ffd23f} .mg .mg-chip.fuehrt::after{content:"";position:absolute;left:-3px;top:-9px;width:18px;height:13px;transform:rotate(-14deg);background:#ffd23f;clip-path:polygon(0 100%,0 25%,25% 60%,50% 0,75% 60%,100% 25%,100% 100%)}'; document.head.append(s); }
  return p;
}
const weich = x=>{ x = Math.min(1, Math.max(0, x)); return x*x*(3-2*x); };
const federn = x=>x<=0 ? 0 : x>=1 ? 1 : 1 + 2.2*Math.pow(x-1,3) + 1.2*Math.pow(x-1,2);

/** Hilfen vom Hauptspiel: uebersetze(teil, kamera, szene) bereitet Shader im Hintergrund vor. Auf den Testseiten leer. */
export const helfer = { uebersetze:null, nochmal:null, gast:null, schnell:null };   // nochmal: im Party-Mix heißt der Knopf auf dem Podium „Nächstes Spiel“ · gast: Hinweis statt der Knöpfe, weil der Host entscheidet · schnell: { runde, runden } nur Countdown statt Titelbild (serie.js)

/**
 * Siegerehrung am Spielende: eigene Show-Bühne in der Szene des Minispiels (die Map wird so lange ausgeblendet) und Ergebniskarte.
 * Ablauf: Wischblende, Platz 3, Platz 2, Trommelwirbel, Sieger mit Krone und Konfetti, dann die Karte. Klick oder Taste überspringt.
 * opts: { scene, camera, ranking:[{id,name,kurz?,color,skin,place}], awards:[{title,text,name?,color?}],
 *         again?:'Nochmal', exit?:'Zurück', title?, accent? }  – Titel und Akzentfarbe kommen sonst aus dem letzten showIntro().
 * Gibt { done:Promise<'again'|'exit'>, update(dt), close() } zurück. update(dt) jeden Frame aufrufen (bewegt Kamera, Figuren, Konfetti).
 * Ohne Aufruf von update läuft eine eigene Schleife (requestAnimationFrame), die die Kamera nach dem Spiel-Update setzt.
 */
export function showPodium(opts){ return nurAnzeige(()=>podium(opts)); }
function podium(opts){
  const { scene, camera } = opts;
  zeitlupeAus();
  const titel = opts.title || letztesIntro.title || 'Ergebnis';
  const akzent = opts.accent || letztesIntro.accent || '#59d8ff';
  const ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const voll = getFx().lights;
  const kurz = e=>e.kurz || e.name;
  const ranking = [...opts.ranking].sort((a,b)=>a.place-b.place);
  const sieger = ranking.filter(e=>e.place===1);
  // Teamspiele: kein 1., 2., 3., sondern ein Siegerteam zusammen auf einer breiten Stufe und ein Verliererteam unten davor
  const team = ranking.some(e=>e.team!=null) && sieger.length<ranking.length, teamName = team && sieger[0].teamName || 'Das Team';
  const center = opts.center ? opts.center.clone() : new THREE.Vector3(0, 7, 0);
  const g = new THREE.Group(); g.position.copy(center); g.visible = false; scene.add(g);
  const disposables = [];
  const keep = x=>{ disposables.push(x); return x; };
  const farbe = (c, k=1)=>new THREE.Color(c).multiplyScalar(k);
  const leucht = (c, k, extra)=>keep(new THREE.MeshBasicMaterial({ color:farbe(c,k), fog:false, ...extra }));
  const mesh = (geo, mat, x=0, y=0, z=0, wo=g)=>{ const m = new THREE.Mesh(keep(geo), mat); m.position.set(x,y,z); wo.add(m); return m; };

  // ----- Hintergrund: Verlauf in der Farbe des Spiels -----
  const himmel = mesh(new THREE.SphereGeometry(60, 48, 24), keep(new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false, fog:false, uniforms:{ a:{ value:farbe(akzent) }, t:{ value:0 }, gold:{ value:0 } },
    vertexShader:'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`uniform vec3 a; uniform float t, gold; varying vec3 p;
      float h(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); }
      void main(){
        vec3 f = mix(a, vec3(1.,.62,.16), gold*.12);
        vec3 c = mix(vec3(.012,.016,.05), vec3(.028,.032,.10), smoothstep(.9,-.1,p.y));
        c += f*.075*exp(-pow((p.y-.02)*4.2,2.))*(.35+.65*smoothstep(.2,-1.,p.z));
        c += f*.04*smoothstep(.75,1.,-p.z);
        vec2 q = vec2(atan(p.x,-p.z)*26., p.y*30.), i = floor(q); float r = h(i);
        float s = smoothstep(.16*r+.03, 0., length(fract(q)-.5-.3*vec2(h(i+3.)-.5,h(i+7.)-.5)));
        c += mix(vec3(.8,.88,1.),f,.5)*s*step(.86,r)*(.22+.16*sin(t*(1.+r*2.)+r*40.))*smoothstep(-.05,.2,p.y);
        gl_FragColor = vec4(c,1.);
      }` })));
  himmel.renderOrder = -10;

  // ----- Bühne: oben für die ersten drei, unten davor für alle anderen -----
  const lack = keep(new THREE.MeshPhysicalMaterial({ color:'#1b2150', metalness:0.35, roughness:0.28, clearcoat:1, clearcoatRoughness:0.12, fog:false }));
  const bodenTex = keep(leinwand(1024, 1024, (c, W)=>{
    const m = W/2; c.fillStyle = '#20265a'; c.fillRect(0,0,W,W);
    const v = c.createRadialGradient(m,m,0,m,m,m); v.addColorStop(0,'rgba(255,255,255,.28)'); v.addColorStop(0.6,'rgba(255,255,255,.04)'); v.addColorStop(1,'rgba(0,0,0,.4)'); c.fillStyle = v; c.fillRect(0,0,W,W);
    c.strokeStyle = akzent; [[0.93,5,.9],[0.78,2,.45],[0.62,2,.3]].forEach(([r,b,al])=>{ c.globalAlpha = al; c.lineWidth = b; c.beginPath(); c.arc(m,m,m*r,0,7); c.stroke(); });
    c.globalAlpha = 0.5; c.lineWidth = 4; for(let i=0;i<72;i++){ const w = i/72*Math.PI*2, r1 = i%6 ? .87 : .83; c.beginPath(); c.moveTo(m+Math.cos(w)*m*r1, m+Math.sin(w)*m*r1); c.lineTo(m+Math.cos(w)*m*.9, m+Math.sin(w)*m*.9); c.stroke(); }
  }));
  const boden = keep(new THREE.MeshPhysicalMaterial({ map:bodenTex, metalness:0.3, roughness:0.32, clearcoat:0.8, clearcoatRoughness:0.2, fog:false }));
  const scheibe = (r, y, h)=>{ const m = mesh(new THREE.CylinderGeometry(r, r, h, 96), lack, 0, y-h/2, 0); const o = mesh(new THREE.CircleGeometry(r-0.02, 96), boden, 0, y+0.004, 0); o.rotation.x = -Math.PI/2; m.receiveShadow = o.receiveShadow = true;
    const led = mesh(new THREE.TorusGeometry(r+0.01, 0.045, 8, 128), leucht(akzent, 0.95), 0, y-0.1, 0); led.rotation.x = Math.PI/2; };
  scheibe(4.6, 0, 0.8); scheibe(8.8, -0.8, 0.5);

  // ----- Kulisse: großer Lichtring, Strahlenkranz, LED-Säulen -----
  const RING = new THREE.Vector3(0, 2.9, -3.4);
  const ringMat = leucht(akzent, 1.1); mesh(new THREE.TorusGeometry(3.25, 0.06, 10, 128), ringMat, RING.x, RING.y, RING.z);
  mesh(new THREE.TorusGeometry(3.42, 0.14, 12, 128), lack, RING.x, RING.y, RING.z-0.12);
  const BALKEN = 72, eqMat = leucht('#ffffff', 1), eq = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.1, 1, 0.06)), eqMat, BALKEN); eq.frustumCulled = false; g.add(eq);
  const strahlMat = keep(new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, fog:false, uniforms:{ t:{ value:0 }, k:{ value:0 }, c:{ value:farbe(akzent).lerp(farbe('#ffe2a0'), 0.35) } },
    vertexShader:'varying vec2 u; void main(){ u = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`uniform float t,k; uniform vec3 c; varying vec2 u; void main(){ float r = length(u), w = atan(u.y,u.x);
      float s = smoothstep(.1,.9,.5+.5*sin(w*14.+t*.5))*.7 + smoothstep(.3,1.,.5+.5*sin(w*9.-t*.35))*.5;
      gl_FragColor = vec4(c*(s*.045+.09*exp(-r*r*7.))*smoothstep(1.,.12,r)*k,1.); }` }));
  mesh(new THREE.PlaneGeometry(17, 17), strahlMat, RING.x, RING.y, RING.z-0.6);
  [-1,1].forEach(s=>[[5.8,-1.6,4.6],[7.2,-0.2,3.1]].forEach(([x,z,h])=>{
    mesh(klotz(0.7,h,0.7,0.16), lack, s*x, -0.8, z).castShadow = true;
    mesh(new THREE.PlaneGeometry(0.1, h-0.5), leucht(akzent, 0.6), s*x, -0.8+h/2, z+0.36);
  }));

  // ----- Lichter (die der Map sind ausgeblendet) -----
  g.add(new THREE.HemisphereLight('#cdd8ff', '#2a2350', 1.1));
  const haupt = new THREE.SpotLight('#fff3df', 420, 40, 0.5, 0.6, 2); haupt.position.set(4, 11, 12); haupt.target.position.set(0, 1, 0.5); haupt.castShadow = true; haupt.shadow.mapSize.set(1024,1024); haupt.shadow.bias = -0.0004; haupt.shadow.normalBias = 0.03; g.add(haupt, haupt.target);
  const kante = [-1,1].map(s=>{ const l = new THREE.DirectionalLight(farbe(akzent).lerp(farbe('#ffffff'), 0.55), 1.4); l.position.set(s*7, 6, -7); g.add(l, l.target); return l; });
  const goldLicht = new THREE.PointLight('#ffb52e', 0, 9, 1.6); goldLicht.position.set(0, 5.6, 2.2); g.add(goldLicht);
  const kegelMat = [], kegel = (voll ? [-5,5] : []).map((x,i)=>{
    const m = keep(new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, fog:false, uniforms:{ c:{ value:farbe(akzent) }, k:{ value:1 } },
      vertexShader:'varying float v; varying vec3 n,e; void main(){ v = uv.y; vec4 q = modelViewMatrix*vec4(position,1.); n = normalize(normalMatrix*normal); e = normalize(-q.xyz); gl_Position = projectionMatrix*q; }',
      fragmentShader:'uniform vec3 c; uniform float k; varying float v; varying vec3 n,e; void main(){ gl_FragColor = vec4(c*pow(abs(dot(normalize(n),normalize(e))),2.2)*v*v*.15*k,1.); }' })); kegelMat.push(m);
    const geo = new THREE.CylinderGeometry(0.12, 1.5, 13, 32, 1, true); geo.translate(0,-6.5,0);
    const k = mesh(geo, m, x, 10.5, -2.4); k.userData.i = i; return k;
  });

  // ----- Treppchen: Mitte, links, rechts nach Rang. Bei Gleichstand gleich hoch und gleiche Farbe -----
  const PLAETZE = [{ x:0, w:2.35 }, { x:-2.5, w:2.2 }, { x:2.5, w:2.2 }];
  const oben = team ? sieger : ranking.slice(0,3), unten = ranking.filter(e=>!oben.includes(e)), eng = Math.min(1.5, 5.2/oben.length);
  const stufen = (team ? [oben[0]] : oben).map((e,i)=>{
    const p = team ? { x:0, w:Math.max(2.35, eng*oben.length+0.7) } : PLAETZE[i], pl = Math.min(3, e.place), h = HOEHE[pl], f = METALL[pl], s = new THREE.Group(); s.position.set(p.x, 0, 0); g.add(s);
    const m = mesh(klotz(p.w, h, 2.1), lack, 0, 0, 0, s); m.castShadow = m.receiveShadow = true;
    mesh(klotz(p.w+0.05, 0.09, 2.15, 0.29, 0.03), leucht(f, 1.05), 0, h-0.2, 0, s);
    const o = mesh(klotz(p.w-0.1, 0.06, 2.0, 0.26, 0.025), keep(new THREE.MeshStandardMaterial({ color:f, metalness:0.35, roughness:0.35, fog:false })), 0, h, 0, s); o.receiveShadow = true;
    const sw = p.w-0.35, sh = h-0.34; mesh(new THREE.PlaneGeometry(sw, sh), keep(new THREE.MeshBasicMaterial({ map:keep(schildTex(sw, sh, team ? 'SIEGER' : e.place, team ? teamName : kurz(e), f)), transparent:true, fog:false })), 0, sh/2+0.06, 1.056, s);
    return { e, g:s, h:h+0.06, x:p.x, von:-h-0.2 };
  });

  // ----- Zeitplan (Sekunden nach der Blende) -----
  const SCHNITT = ruhig ? 0 : 0.4;
  const n3 = stufen.length, tSieg = 0.45 + (n3-1)*0.9 + 0.35, tKnall = tSieg + 0.55, tKarte = tKnall + 1.35;
  stufen.forEach((s,i)=>{ s.t = i===0 ? tSieg : 0.45 + (n3-1-i)*0.9; });

  // ----- Figuren -----
  const chars = ranking.map((e,i)=>{
    const c = createCharacter(e.color); c.setSkin(e.skin);
    const holder = new THREE.Group(); holder.add(c.root); const s = team ? oben.includes(e) && stufen[0] : stufen[i]; let da;
    if(s){ s.g.add(holder); holder.position.y = s.h; if(team) holder.position.x = (i-(oben.length-1)/2)*eng; holder.scale.setScalar(i===0 ? 1.2 : 1.12); da = s.t+0.1; }
    else { const n = unten.length, w = (unten.indexOf(e)-(n-1)/2)*Math.min(0.3, 1.15/Math.max(1,n-1)); g.add(holder); holder.position.set(Math.sin(w)*5.35, -0.8, Math.cos(w)*5.35); holder.rotation.y = w*0.5; holder.scale.setScalar(0.86); da = 0.05 + unten.indexOf(e)*0.07; }
    return { e, c, holder, da, an:false, next:da + 1.1 + Math.random() };
  });
  const kr = mesh(krone(), keep(new THREE.MeshStandardMaterial({ color:'#ffd357', metalness:0.6, roughness:0.25, emissive:'#c98a10', emissiveIntensity:0.5, side:THREE.DoubleSide, fog:false })), 0, 0, 0, stufen[0]?.g || g); kr.visible = false;
  const kronen = [kr]; if(team) oben.forEach((e,i)=>{ if(i){ const k = kr.clone(); stufen[0].g.add(k); kronen.push(k); } });

  // ----- Konfetti: zwei Kanonen beim Sieg, danach rieselt es weiter -----
  const confN = voll ? 220 : 80;
  const conf = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.11, 0.19)), leucht('#ffffff', 1, { side:THREE.DoubleSide }), confN);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), sc = new THREE.Vector3(1,1,1), p3 = new THREE.Vector3(), z3 = new THREE.Vector3(0,0,1);
  const bunt = ['#ffd23f','#ffffff',akzent,'#ff5fa2','#3fd0ff',akzent];
  const cd = Array.from({ length:confN }, (_,i)=>{ const s = i%2 ? 1 : -1; conf.setColorAt(i, farbe(bunt[i%bunt.length], 1.15));
    return { x:s*5.2, y:0.2, z:-0.5+Math.random()*1.5, vx:-s*(1.5+Math.random()*7), vy:8+Math.random()*8, vz:(Math.random()-0.6)*4, r:Math.random()*6, s:2+Math.random()*5, ph:Math.random()*6 }; });
  conf.frustumCulled = false; conf.visible = false; g.add(conf);

  // ----- Party-Mix: Feuerwerk über der Bühne, solange die Ehrung läuft -----
  const FW = opts.mix && !ruhig ? (voll ? 9 : 4) : 0, FN = 70, fwGeo = FW && keep(new THREE.BufferGeometry()), fwP = new Float32Array(FW*FN*3), fwC = new Float32Array(FW*FN*3), raketen = [];
  if(FW){
    fwGeo.setAttribute('position', new THREE.BufferAttribute(fwP,3)); fwGeo.setAttribute('color', new THREE.BufferAttribute(fwC,3));
    const punkt = keep(leinwand(64, 64, c=>{ const v = c.createRadialGradient(32,32,0,32,32,32); v.addColorStop(0,'#fff'); v.addColorStop(.25,'rgba(255,255,255,.75)'); v.addColorStop(1,'rgba(255,255,255,0)'); c.fillStyle = v; c.fillRect(0,0,64,64); }));
    const pts = new THREE.Points(fwGeo, keep(new THREE.PointsMaterial({ size:0.52, map:punkt, vertexColors:true, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, fog:false }))); pts.frustumCulled = false; g.add(pts);
    for(let i=0;i<FW;i++) raketen.push({ t:-0.15-i*0.32, v:Array.from({ length:FN }, ()=>{ const w = Math.random()*Math.PI*2, z = Math.random()*2-1, r = Math.sqrt(1-z*z), k = 0.75+Math.random()*0.35; return [Math.cos(w)*r*k, z*k, Math.sin(w)*r*k]; }) });
  }
  function feuerwerk(dt){
    raketen.forEach((R,i)=>{
      const vor = R.t; R.t += dt; if(vor<0 && R.t>=0 || !R.o){ R.o = [(i%2 ? 1 : -1)*(2.5+Math.random()*6.5), 5+Math.random()*4.6, -7-Math.random()*5]; R.f = farbe(bunt[(Math.random()*bunt.length)|0], 2.4); R.g = 2.6+Math.random()*2; if(R.t>=0 && t<SCHNITT+tKarte+9) sounds.knaller(i); }
      const u = R.t/1.9, a = u<0 || u>1 ? 0 : (1-u)*(1-u), weg = u<0 ? 0 : 1-Math.pow(1-Math.min(1,u),3);
      for(let k=0;k<FN;k++){ const j = (i*FN+k)*3, v = R.v[k], fl = a*(u>0.5 && (k+(R.t*24|0))%3===0 ? 0.2 : 1); fwP[j] = R.o[0]+v[0]*weg*R.g; fwP[j+1] = R.o[1]+v[1]*weg*R.g-u*u*1.5; fwP[j+2] = R.o[2]+v[2]*weg*R.g; fwC[j] = R.f.r*fl; fwC[j+1] = R.f.g*fl; fwC[j+2] = R.f.b*fl; }
      if(u>1) R.t = -0.3-Math.random()*1.5;
    });
    fwGeo.attributes.position.needsUpdate = fwGeo.attributes.color.needsUpdate = true;
  }

  // ----- Map ausblenden: kurz vor jedem Zeichnen, damit auch später erzeugte Effekte und Nebel wegbleiben -----
  const alt = { bg:scene.background, env:scene.environment, envI:scene.environmentIntensity, vorher:scene.onBeforeRender, nebel:scene.fog && { d:scene.fog.density, n:scene.fog.near, f:scene.fog.far } };
  const studio = keep(studioTex(akzent)), nacht = new THREE.Color('#05071a'), versteckt = new Set(); let gezeigt = false;
  function mapWeg(){
    for(const o of scene.children) if(o!==g && o.visible){ o.visible = false; versteckt.add(o); }
    scene.background = nacht; scene.environment = studio; scene.environmentIntensity = 0.75;
    const f = scene.fog; if(f){ if(f.isFogExp2) f.density = 0; else { f.near = 1e5; f.far = 1e6; } }
  }
  function mapDa(){
    if(!gezeigt) return;
    scene.onBeforeRender = alt.vorher; versteckt.forEach(o=>o.visible = true); versteckt.clear();
    scene.background = alt.bg; scene.environment = alt.env; scene.environmentIntensity = alt.envI;
    const f = scene.fog; if(f && alt.nebel){ if(f.isFogExp2) f.density = alt.nebel.d; else { f.near = alt.nebel.n; f.far = alt.nebel.f; } }
  }

  // ----- Oberfläche -----
  const r = root(); r.style.setProperty('--a', akzent);
  if(!ruhig) r.append(el('div', 'mgc-wisch'));
  const held = el('div', 'mgc-held'); r.append(held); held.append(el('small', null, titel)); if(opts.mix) held.append(el('b', 'mgc-frage', 'Und gewonnen hat …'));
  const skip = el('div', 'mgc-skip', matchMedia('(pointer:coarse)').matches ? 'Tippen zum Überspringen' : 'Klick oder Leertaste zum Überspringen'); r.append(skip);
  const serie = opts.mix ? null : serieEintragen(titel, ranking, coinsFor);   // Sparks und Siege über mehrere Runden mit denselben Leuten
  let resolveDone; const done = new Promise(res=>resolveDone = res);
  let card = null;
  function zeigeKarte(){
    skip.remove(); card = el('div', 'mgc-pod'); r.append(card);
    const roll = el('div', 'mgc-roll'); card.append(roll); roll.append(el('h2', null, opts.mix ? `Endstand nach ${opts.mix.spiele.length} Spielen` : 'Ergebnis'));
    const ich = new Set((letztesIntro.humans||[]).map(h=>h.name)), ol = el('ol'); roll.append(ol);
    ranking.forEach((e,i)=>{
      if(team && (!i || i===oben.length)){ const k = el('li', 'kopf' + (i ? ' aus' : ''), i ? 'Verloren' : 'Gewonnen'); k.style.setProperty('--i', i); ol.append(k); }
      const li = el('li', `p${team ? (e.place===1 ? 1 : 9) : e.place}${ich.has(kurz(e)) ? ' ich' : ''}`); li.style.setProperty('--c', e.color); li.style.setProperty('--i', i);
      const bild = el('div', 'mgc-bild', (kurz(e)[0]||'').toUpperCase());
      if(e.skin){ const im = new Image(); im.alt = ''; im.onload = ()=>bild.replaceChildren(im); im.src = `skins/thumbs/${e.skin}.webp`; }
      li.append(el('b', null, team ? (e.place===1 ? '★' : '–') : e.place), bild, el('span', null, e.name + (e.wurf && !team ? ` 🎲 ${e.wurf}` : '')), opts.mix ? el('em', 'pkt', `${e.punkte} Punkte`) : el('em', null, '+'+coinsFor(e.place))); ol.append(li); sounds.coin(i);
    });
    if(opts.mix){
      const s = el('div', 'mgc-spiele'); s.style.setProperty('--n', Math.min(5, opts.mix.spiele.length));
      opts.mix.spiele.forEach((x,i)=>{ const d = el('div'), im = new Image(), k = el('span', null, x.sieger.map(w=>w.name).join(' & ')); im.alt = x.name; im.src = x.bild; d.title = x.name; d.style.setProperty('--c', x.sieger[0]?.color || akzent); d.style.setProperty('--i', i); d.append(im, el('b', null, x.name), k); s.append(d); });
      roll.append(el('h3', null, 'Wer hat was gewonnen?'), s);
    }
    if(opts.awards?.length){
      const aw = el('div', 'mgc-aw');
      opts.awards.forEach(a=>{ const d = el('div'), [, zeichen, name] = a.title.match(/^([^\p{L}\d\s]+)\s+(.+)$/u) || [null, '', a.title];   // Emoji am Anfang wird zum Symbol, sonst Medaille
        d.innerHTML = zeichen ? `<i>${zeichen}</i>` : '<svg viewBox="0 0 30 30" aria-hidden="true"><path d="M9 3h5l3 8h-5zM21 3h-5l-3 8h5z" fill="#6f7fd6"/><circle cx="15" cy="19" r="8.5" fill="#ffc93c"/><path d="M15 13.6l1.6 3.4 3.7.4-2.8 2.5.8 3.7-3.3-1.9-3.3 1.9.8-3.7-2.8-2.5 3.7-.4z" fill="#8a5200"/></svg>';
        d.append(el('b', null, name), el('span', null, a.name ? `${a.name}: ${a.text}` : a.text)); aw.append(d); });
      roll.append(aw);
    }
    if(serie){
      const s = el('div', 'mgc-serie'); s.append(el('b', null, `Sparks nach ${serie.spiele} Spielen`));
      const hs = Math.max(1, serie.leute[0].muenzen);
      serie.leute.slice(0, 5).forEach(l=>{ const z = el('div'); const n = el('span', null, l.name); const bar = el('i'); bar.style.setProperty('--c', l.color); bar.style.setProperty('--w', (l.muenzen/hs*100)+'%');
        z.append(n, bar, el('em', null, l.muenzen + (l.siege ? ` · ${'👑'.repeat(Math.min(3,l.siege))}${l.siege>3 ? '×'+l.siege : ''}` : ''))); s.append(z); });
      roll.append(s);
    }
    const btns = el('div', 'mgc-btns'); card.append(btns);
    if(helfer.gast){ btns.append(el('p', 'mgc-warte', helfer.gast)); return; }
    [['exit', opts.exit ?? 'Zurück'], ['again', opts.again==='' ? '' : helfer.nochmal || opts.again || 'Nochmal']].forEach(([id, label])=>{
      if(!label) return;
      const b = el('button', id==='again' ? 'main' : '', label); b.type = 'button';
      b.addEventListener('click', ()=>{ close(); resolveDone(id); }); btns.append(b);
    });
    // Erst nach kurzer Zeit fokussieren: wer noch auf die Leertaste hämmert, startet sonst aus Versehen neu
    setTimeout(()=>btns.querySelector('.main')?.focus({ preventScroll:true }), 900);
  }

  // ----- Überspringen -----
  const ueberspringen = ev=>{
    if(card || zu || t<SCHNITT+0.5 || ev.repeat) return;
    if(ev.type==='keydown' && !['Space','Enter','NumpadEnter'].includes(ev.code)) return;
    if(ev.type==='pointerdown' && ev.target.closest?.('button,select,input')) return;
    ev.preventDefault(); t = Math.max(t, SCHNITT+tKarte-0.05);
  };
  addEventListener('keydown', ueberspringen, true); addEventListener('pointerdown', ueberspringen, true);

  // ----- Ablauf -----
  let t = 0, zu = false, gesiegt = false, wirbel = 0;
  const kam = { x:0, y:1.6, d:0, sx:0, sy:0 }; let kamDa = false;
  podiumActive = true;

  function kamera(T, dt){
    if(Math.abs(camera.fov-34)>0.01){ camera.fov = 34; camera.updateProjectionMatrix(); }
    const W = innerWidth, H = innerHeight, tan = Math.tan(17*Math.PI/180), asp = camera.aspect;
    // freie Fläche neben bzw. über der Karte
    let fx = 1, fy = 1;
    if(card){ const b = card.offsetLeft + (card.offsetWidth>W*0.7 ? card.offsetWidth : 0); if(card.offsetWidth>W*0.7) fy = Math.max(0.3, (H-card.offsetHeight-14)/H); else fx = Math.max(0.35, b/W); }
    r.style.setProperty('--frei', (fx*100)+'%');
    const oben = Math.max(0.15, Math.min(0.32, (held.offsetTop+held.offsetHeight+6)/(H*fy))), hoch = fy*(1-oben);                     // oben bleibt Platz für den Namen des Siegers
    const breit = 8.6, hoehe = team ? 9.8 : 8.7;
    let ziel = { x:0, y:team ? 0.95 : 1.38, d:Math.max(breit/2/(tan*asp*fx), hoehe/2/(tan*hoch)), sx:(1-fx)/2, sy:0.5-(oben*fy+hoch/2) };
    if(!ruhig && T<tKnall+0.75){                                 // Fahrt: erst zu Platz 3, dann 2, dann nah an den Sieger
      const s = [...stufen].reverse().filter(s=>T>=s.t-0.25).pop();
      if(s) ziel = { ...ziel, x:s.x*0.55, y:s.h+0.35, d:ziel.d*(s===stufen[0] ? 0.78 : 0.7) }; else ziel.d *= 0.85;
    }
    const k = kamDa ? 1-Math.exp(-dt*3.4) : 1; kamDa = true;
    for(const i in kam) kam[i] += (ziel[i]-kam[i])*k;
    const w = ruhig ? 0 : Math.sin(T*0.28)*0.09, x = kam.x + kam.sx*2*tan*asp*kam.d*Math.cos(w), y = kam.y - kam.sy*2*tan*kam.d, z = -kam.sx*2*tan*asp*kam.d*Math.sin(w);
    camera.position.set(center.x + x + Math.sin(w)*kam.d, center.y + y + kam.d*0.16, center.z + z + Math.cos(w)*kam.d);
    camera.lookAt(center.x + x, center.y + y, center.z + z);
  }

  function update(dt){
    t = bereit ? t+dt : Math.min(t+dt, SCHNITT*.5); const T = t-SCHNITT;
    if(T<0 || !bereit) return;                                              // die Blende läuft noch, die Map ist noch zu sehen
    if(!gezeigt){ gezeigt = true; g.visible = true; scene.onBeforeRender = function(...a){ alt.vorher.apply(this, a); mapWeg(); }; mapWeg(); }
    stufen.forEach((s,i)=>{ const u = federn((T-s.t)/0.6); s.g.position.y = s.von*(1-u); s.g.visible = T>=s.t; if(T>=s.t && !s.an){ s.an = true; if(T<tKarte-0.2) sounds.stufe(n3-1-i); } });
    chars.forEach(ch=>{
      if(!ch.an && T>=ch.da){ ch.an = true; ch.c.show(); if(ch.holder.parent===g) ch.c.root.traverse(o=>{ o.castShadow = false; }); }
      ch.c.update(t, dt);
      if(team && ch.holder.parent===g && gesiegt){ const k = weich((T-tKnall)/0.8); ch.holder.rotation.x = 0.13*k; ch.holder.rotation.z = Math.sin(T*1.1+ch.da*9)*0.05*k; }      // Verlierer lassen den Kopf hängen
      if(T>ch.next){ ch.next = T + 2.4 + Math.random()*1.4; const pl = ch.e.place; if(pl===1) ch.c.dance(); else if(team) ; else if(ch.holder.parent!==g) ch.c.cheer(); else if(Math.random()<0.6) Math.random()<0.5 ? ch.c.wave() : ch.c.cheer(); }
    });
    // Trommelwirbel bis zum Sieger
    if(T>tSieg-0.7 && T<tKnall-0.05){ wirbel -= dt; if(wirbel<=0){ wirbel = 0.055; sounds.wirbel(); } }
    if(T>=tKnall && !gesiegt){
      gesiegt = true; conf.visible = true; kronen.forEach(k=>k.visible = team || sieger.length===1); sounds.fanfare();
      const w = sieger[0]; if(w) announceOne(['{name} gewinnt!','Und der Sieg geht an {name}!','{name} holt sich die Krone!'], { name:team ? teamName : kurz(w) });
      held.firstChild.textContent = `${titel} · ${sieger.length>1 && !team ? 'Gleichstand' : 'Sieg'}`;
      held.querySelector('.mgc-frage')?.remove(); if(opts.mix) held.classList.add('gross');
      held.append(el('b', null, team ? `${teamName} gewinnt!` : sieger.length>3 ? `${sieger.length} Sieger` : sieger.map(kurz).join(' & ')));
    }
    if(T>=tKarte && !card) zeigeKarte();
    const seit = Math.max(0, T-tKnall), sieg = gesiegt ? 1 : 0, gl = weich(seit/0.5);
    // Krone fällt herunter, federt und schwebt dann über dem Kopf
    if(kr.visible){ const u = Math.min(1, seit/0.55), b = 1-Math.abs(Math.cos(u*Math.PI*1.5))*(1-u); kr.position.y = stufen[0].h + 2.34 + (1-b)*2.6 + Math.sin(T*2)*0.05; kr.rotation.y = T*0.9; kr.position.x = 0; if(team) kronen.forEach((k,i)=>{ k.position.set((i-(oben.length-1)/2)*eng, kr.position.y, kr.position.z); k.rotation.y = kr.rotation.y+i; }); }
    const blitz = voll && !ruhig ? Math.exp(-seit*5)*sieg : 0;
    goldLicht.intensity = gl*7 + blitz*10; strahlMat.uniforms.k.value = gl; strahlMat.uniforms.t.value = T;
    himmel.material.uniforms.t.value = T; himmel.material.uniforms.gold.value = gl;
    ringMat.color.copy(farbe(akzent, 1.1)).lerp(farbe('#ffc23a', 1.15), gl*0.85).multiplyScalar(1+blitz*0.35);
    // Balkenkranz um den Ring
    for(let i=0;i<BALKEN;i++){ const w = i/BALKEN*Math.PI*2, l = 0.18 + 0.55*(0.5+0.5*Math.sin(i*0.9+T*(ruhig ? 0.4 : 1.6)))*(0.45+0.55*Math.sin(i*0.37-T*0.9)**2)*(0.55+gl*0.6), rr = 3.7+l/2;
      m4.compose(p3.set(RING.x+Math.sin(w)*rr, RING.y+Math.cos(w)*rr, RING.z), q.setFromAxisAngle(z3, -w), sc.set(1,l,1)); eq.setMatrixAt(i, m4); }
    sc.set(1,1,1); eq.instanceMatrix.needsUpdate = true; eqMat.color.copy(farbe(akzent, 0.55)).lerp(farbe('#ffc23a', 0.6), gl*0.6);
    // Scheinwerfer: suchen erst, zielen dann auf den Sieger
    kegel.forEach((m,i)=>{ const zu0 = Math.atan2(-m.position.x, 7), such = Math.sin(T*1.7+i*1.9)*0.5; m.rotation.z = -(such*(1-gl) + (zu0*0.9+Math.sin(T*0.5+i)*0.05)*gl); m.rotation.x = -0.12; kegelMat[i].uniforms.c.value.copy(farbe(akzent)).lerp(farbe('#ffcf70'), gl*0.7); });
    if(conf.visible){
      for(let i=0;i<confN;i++){
        const d = cd[i], f = Math.exp(-dt*1.5); d.vx *= f; d.vz *= f; d.vy = Math.max(-1.1-d.s*0.1, d.vy-dt*13); d.x += d.vx*dt; d.y += d.vy*dt; d.z += d.vz*dt; d.r += d.s*dt;
        if(d.y<-0.9){ d.x = (Math.random()-0.5)*13; d.y = 7.5+Math.random()*4; d.z = -2.5+Math.random()*6; d.vx = d.vz = 0; d.vy = -1; }
        p3.set(d.x + Math.sin(T*1.3+d.ph)*0.3, d.y, d.z); q.setFromEuler(e3.set(d.r, d.r*0.7, d.ph)); conf.setMatrixAt(i, m4.compose(p3, q, sc));
      }
      conf.instanceMatrix.needsUpdate = true;
    }
    if(FW && gesiegt) feuerwerk(dt);
    kamera(T, dt);
  }

  // Shader schon übersetzen, solange die Map noch zu sehen ist. Erst danach blendet es um, sonst stockt der Wechsel.
  let bereit = !helfer.uebersetze;
  if(!bereit){
    const vorher = g.visible, stufenDa = stufen.map(s=>s.g.visible), kleb = [conf,kr].map(o=>o.visible); mapWeg(); g.visible = conf.visible = kr.visible = true; stufen.forEach(s=>s.g.visible = true);
    let p; scene.remove(g); try{ p = helfer.uebersetze(g, camera, scene); }catch(e){} scene.add(g);
    versteckt.forEach(o=>o.visible = true); versteckt.clear(); g.visible = vorher; stufen.forEach((s,i)=>s.g.visible = stufenDa[i]); [conf.visible,kr.visible] = kleb;
    scene.background = alt.bg; scene.environment = alt.env; scene.environmentIntensity = alt.envI; const f = scene.fog; if(f && alt.nebel){ if(f.isFogExp2) f.density = alt.nebel.d; else { f.near = alt.nebel.n; f.far = alt.nebel.f; } }
    Promise.race([p, new Promise(r=>setTimeout(r,2500))]).catch(()=>{}).then(()=>bereit = true);
  }

  // eigene Schleife, falls das Spiel update() nicht aufruft
  let external = false, raf = 0, last = performance.now();
  const loop = now=>{ if(zu || external) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now-last)/1000)); last = now; update(dt); };
  raf = requestAnimationFrame(loop);

  function close(){
    if(zu) return; zu = true;
    podiumActive = false; cancelAnimationFrame(raf);
    removeEventListener('keydown', ueberspringen, true); removeEventListener('pointerdown', ueberspringen, true);
    chars.forEach(ch=>ch.c.hide?.()); mapDa();
    scene.remove(g); haupt.dispose(); disposables.forEach(d=>d.dispose?.()); conf.dispose(); eq.dispose(); r.remove();
  }

  return {
    done, close,
    update(dt){ external = true; if(!zu) update(dt); },
  };
}

// ---------- Auszeichnungen ----------
/**
 * Wählt Auszeichnungen aus Statistiken. defs: [{ title, text, stat, min?, low? }]
 * stats: Map/Objekt id -> { name, color, ...werte }. Höchster Wert gewinnt (low:true = niedrigster). Gleichstand: keiner.
 */
export function pickAwards(defs, players){
  const out = [];
  for(const d of defs){
    let best = null, bv = d.low ? Infinity : -Infinity, tie = false;
    for(const p of players){
      const v = p[d.stat]; if(v==null || (d.min!=null && v<d.min)) continue;
      if(d.low ? v<bv : v>bv){ bv = v; best = p; tie = false; } else if(v===bv) tie = true;
    }
    if(best && !tie) out.push({ title:d.title, text:typeof d.text==='function' ? d.text(bv) : d.text, name:best.name, color:best.color, id:best.id });
  }
  return out;
}
