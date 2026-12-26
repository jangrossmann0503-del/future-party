// Unterbau für Spiele, in denen die Figuren nicht frei laufen, sondern „auf Schienen“ (Türchaos, Nah dran, Muskelprobe, Rundlauf).
// Erbt alles von Basis (Runden, Anzeige, Kamera, Online), ersetzt aber das Laufen: Das Spiel setzt in zug(p,dt) Ort und Haltung selbst.
//
//   zug(p, dt)           Ort (p.pos, p.y), Blick (p.face), p.moving und p.vel (nur für die Beine) setzen
//   druck(p, a)          Taste an DIESEM Gerät: a = -1 (A/links), 1 (D/rechts), 0 (Leertaste/Enter), 2 (W/hoch), 3 (S/runter)
//   klick(x, y, e)       Mausklick oder Tippen an diesem Gerät, x/y in -1…1 (Rechtsklick nur mit INFO.rechtsklick, e.button===2)
//   will(p, w)           schickt eine Aktion (Text) an alle Geräte, sie kommt überall im selben Schritt in tat(p, w) an
import * as THREE from 'three';
import { Basis } from './basis.js';
import { befehl } from './netz.js';

const LINKS = { KeyA:-1, KeyD:1, KeyW:2, KeyS:3, Space:0, KeyF:0 }, RECHTS = { ArrowLeft:-1, ArrowRight:1, ArrowUp:2, ArrowDown:3, Enter:0, NumpadEnter:0 };
const HUD = 'button,select,input,.mg-stick,.mg-btn,#setup,.mgc,.nx-emo,.bs-klick';

const HCSS = `.mg.bs .hd{position:absolute;left:12px;right:12px;bottom:22px;display:flex;justify-content:center;gap:10px;pointer-events:none} .mg.bs .hd.re{left:auto;right:18px} .mg.bs .hd button{pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;flex:0 1 92px;height:76px;min-width:66px;border-radius:20px;border:2px solid rgba(255,255,255,.4);background:color-mix(in srgb,var(--a) 28%,rgba(10,10,38,.8));color:#fff;font:900 19px Unbounded,Rubik,sans-serif} .mg.bs .hd.re button{height:92px;width:92px;flex:none;border-radius:50%;font-size:12px} .mg.bs .hd button:active{background:var(--a);color:#101030}
`;
export class Schiene extends Basis {
  constructor(o, info){
    super(o, info.handy ? { ...info, css:HCSS+(info.css || '') } : info);
    this._onTipp = e=>{ if(e.type==='pointerdown'){ if(e.pointerType!=='touch') return; this._tippT = performance.now(); } else if(performance.now()-(this._tippT||-1e4)<900) return;   // Finger zählen sofort, der nachgereichte Mausklick nicht noch mal
      if(!this.active || this.phase!=='play' || (e.button!==0 && !(e.button===2 && this.I.rechtsklick)) || e.target.closest?.(HUD)) return; this.klick?.(e.clientX/innerWidth*2-1, -(e.clientY/innerHeight*2-1), e); };
  }
  start(o){ super.start(o); for(const n of ['mousedown','pointerdown']) addEventListener(n, this._onTipp); }
  stop(){ for(const n of ['mousedown','pointerdown']) removeEventListener(n, this._onTipp); super.stop(); }
  zweiMenschen(){ return this.players.some(p=>p.m.human===1); }
  /** Welche Taste gehört zu welchem Menschen an diesem Gerät? null = keine */
  tasteVon(p, code){ const h = p.m.human; if(h==null) return null; const T = h===1 ? RECHTS : this.zweiMenschen() ? LINKS : { ...RECHTS, ...LINKS }; return T[code] ?? null; }
  taste(e){ if(this.phase!=='play') return; for(const p of this.players){ const a = this.tasteVon(p, e.code); if(a!=null) this.druck?.(p, a, e); } }
  will(p, w){ if(!befehl('tat', String(w))) this.tat(p, String(w)); }
  netzBefehl(p, name, w){ if(name==='tat' && typeof w==='string' && this.phase==='play') this.tat(p, w); }
  tat(){} zug(){}
  _schritt(dt){
    for(const p of this.players){
      p.armT -= dt; p.stun -= dt; p.vonT -= dt; p.starr -= dt; p.starrFrei -= dt; if(p.geist){ this._geist(p, dt); continue; }
      if(!p.alive){ p.weg += dt; if(this.I.geist && p.weg>1.4 && this.phase==='play') this._werdeGeist(p); continue; }
      p.h = this.boden(p.pos.x, p.pos.z, p); this.zug(p, dt);
    }
  }
  /** Handy: INFO.handy = { stick:true|false, t:[[Aufschrift, a], …] }. a = Zahl wie in druck(p,a) oder ein Tastencode, der gehalten wird */
  _touchBau(root, akt){
    const H = this.I.handy; if(!H) return super._touchBau(root, akt); super._touchBau(root, {}); root.classList.add('handy'); if(!H.stick) root.querySelector('.mg-stick')?.remove(); const e = document.createElement('div'); e.className = 'hd'+(H.stick ? ' re' : ''); const n = H.t.length; if(!n) return;
    for(const [text,a] of H.t){ const b = document.createElement('button'); b.className = 'bs-klick'; b.textContent = text; b.addEventListener('pointerdown',ev=>{ ev.preventDefault(); if(typeof a==='string') this.keys.add(a); else { const p = this._me(); if(p && this.phase==='play') this.druck?.(p,a); } }); if(typeof a==='string') for(const w of ['pointerup','pointercancel','pointerleave']) b.addEventListener(w,()=>this.keys.delete(a)); e.append(b); } root.append(e);
  }
  boden(){ return 0; }
  /** Was liegt unter dem Mauszeiger? objekte: Netze; Ergebnis: Treffer oder null */
  strahl(x, y, objekte){ const r = this._rc ||= new THREE.Raycaster(); this._xy ||= new THREE.Vector2(); r.setFromCamera(this._xy.set(x,y), this._cam); return r.intersectObjects(objekte, false)[0] || null; }
}
/** Zahl weich auf ein Ziel zu bewegen, unabhängig von der Bildrate */
export const zu = (a, b, k, dt)=>a+(b-a)*(1-Math.exp(-k*dt));
