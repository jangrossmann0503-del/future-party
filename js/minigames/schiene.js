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

export class Schiene extends Basis {
  constructor(o, info){
    super(o, info);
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
  boden(){ return 0; }
  /** Was liegt unter dem Mauszeiger? objekte: Netze; Ergebnis: Treffer oder null */
  strahl(x, y, objekte){ const r = this._rc ||= new THREE.Raycaster(); this._xy ||= new THREE.Vector2(); r.setFromCamera(this._xy.set(x,y), this._cam); return r.intersectObjects(objekte, false)[0] || null; }
}
/** Zahl weich auf ein Ziel zu bewegen, unabhängig von der Bildrate */
export const zu = (a, b, k, dt)=>a+(b-a)*(1-Math.exp(-k*dt));
