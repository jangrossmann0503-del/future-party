// Freies Umschauen auf dem Spielbrett, bedient wie die Minispiele (js/minigames/kamera.js):
// Maus bewegen dreht den Blick, am linken und rechten Bildrand dreht er weiter, Mausrad geht rein und raus bis in die Ego-Perspektive.
// Klick ins Bild fängt die Maus, noch ein Klick oder Esc gibt sie frei. Ziehen geht immer. Handy: ein Finger dreht, zwei Finger zoomen.
import * as THREE from 'three';

const { clamp } = THREE.MathUtils;
const NAH = 1.8;                               // näher gibt es nicht: dann springt der Zoom auf Ego
export const EGO = 1.25;                       // ab hier ist die eigene Figur ausgeblendet
export const FLACH = .06;                       // tiefste Neigung, solange man die Figur von außen sieht
const TIEF = -.5, HOCH = 1.45;          // Neigung: von schräg unten bis fast senkrecht von oben
const U0 = Math.log(NAH*.9), WEIT = 170;       // ganz nah … über dem ganzen Brett
const ABSICHT = .12;                           // ab so viel Drehung gilt der Blick als selbst gewählt

export class Umschauen {
  /** spiel: Game mit `orbit`, `view`, `laeufer`. orbit.eigen: 0 die Kamera führt, 1 mit der Maus gedreht, 2 gezogen oder Maus gefangen */
  constructor(spiel){
    this.g = spiel; this.cv = document.getElementById('scene');
    this.zeiger = new Map(); this.ruhe = 9; this.weg = 0; this.rand = 0; this.pinch = 0; this.wieder = false;
    this.hinweis = document.createElement('p'); this.hinweis.id = 'umschauHinweis'; document.getElementById('boardHud').append(this.hinweis);
    this._binde();
  }
  get gefangen(){ return document.pointerLockElement===this.cv; }
  /** Darf gerade umgeschaut werden? (nicht im Intro, in einem Menü, in einem Minispiel oder während ein Ereignisfeld die Kamera führt) */
  get darf(){ return this.g.active && this.g.mode==='free' && !this.g.ereignisse.fuehrt && !document.getElementById('boardHud').classList.contains('hidden') && !document.querySelector('.panel:not(.hidden)'); }

  dreh(dx, dy, fest){
    const o = this.g.orbit;
    o.wantYaw -= dx; o.wantPitch = clamp(o.wantPitch+dy, this.g.view==='mine' && o.wantDist<=EGO ? TIEF : FLACH, HOCH); this.ruhe = 0;
    this.weg += Math.abs(dx)+Math.abs(dy);
    if(fest) o.eigen = 2; else if(this.weg>ABSICHT) o.eigen ||= 1;
  }
  zoom(du){
    const o = this.g.orbit, meine = this.g.view==='mine', d = Math.exp(clamp(Math.log(Math.max(o.wantDist, NAH*.9))+du, meine ? U0 : Math.log(6), Math.log(WEIT)));
    o.wantDist = d<NAH ? 0 : d; this.ruhe = 0;
    if(meine) o.eigenDist = o.wantDist;
  }
  /** Der Knopf „Würfeln“ liegt unten: der Mausweg dorthin war kein Umschauen, die Kamera darf wieder führen */
  knopf(){ const o = this.g.orbit; if(o.eigen===1) o.eigen = 0; this.weg = 0; }

  fange(){ try{ const p = this.cv.requestPointerLock?.({ unadjustedMovement:true }); p?.catch?.(()=>{ try{ this.cv.requestPointerLock()?.catch?.(()=>{}); }catch(e){} }); }catch(e){} }
  frei(){ if(this.gefangen) document.exitPointerLock(); this.zeiger.clear(); this.pinch = 0; this.rand = 0; this.wieder = false; }
  zeige(text, s){ this.hinweis.textContent = text; this.hinweis.classList.add('an'); clearTimeout(this._uhr); this._uhr = setTimeout(()=>this.hinweis.classList.remove('an'), s*1000); }

  /** Jedes Bild: Rand weiterdrehen und die Maus freigeben, sobald sie für Knöpfe gebraucht wird */
  update(dt){
    this.ruhe += dt;
    const wahl = !!this.g.laeufer.wahl || this.g.ereignisse.fuehrt;
    if(this.gefangen && (wahl || !this.darf)){ document.exitPointerLock(); this.wieder = wahl; }
    else if(this.wieder && !wahl){ this.wieder = false; if(this.darf) this.fange(); }
    if(this.rand && !this.gefangen && !wahl && !this.zeiger.size && this.darf) this.dreh(this.rand*dt*2.4, 0);
    if(!this.begruesst && this.darf){ this.begruesst = true;
      this.zeige(matchMedia('(pointer:coarse)').matches ? 'Umschauen: mit einem Finger ziehen, mit zwei Fingern zoomen' : 'Umschauen: Maus bewegen. Mausrad: rein und raus. Klick ins Bild fängt die Maus.', 7); }
  }

  _binde(){
    const cv = this.cv, z = this.zeiger;
    const spanne = ()=>{ const [a,b] = [...z.values()]; return Math.hypot(a.x-b.x, a.y-b.y); };
    cv.addEventListener('pointerdown', e=>{
      if(!this.darf || this.gefangen) return;
      z.set(e.pointerId, { x:e.clientX, y:e.clientY, weit:0, wahl:!!this.g.laeufer.wahl }); this.pinch = z.size===2 ? spanne() : 0;
      try{ cv.setPointerCapture(e.pointerId); }catch(err){}
    });
    cv.addEventListener('pointermove', e=>{
      if(!this.darf) return;
      const p = z.get(e.pointerId);
      if(p){      // ziehen
        const dx = e.clientX-p.x, dy = e.clientY-p.y; p.x = e.clientX; p.y = e.clientY; p.weit += Math.abs(dx)+Math.abs(dy);
        if(z.size===2){ const s = spanne(); if(this.pinch && s) this.zoom(Math.log(this.pinch/s)*1.3); this.pinch = s; }
        else if(z.size===1) this.dreh(dx*.006, dy*.004, p.weit>9);
        return;
      }
      if(e.pointerType==='touch' || (this.g.laeufer.wahl && !this.gefangen)) return;      // an der Gabelung zeigt die Maus auf den Weg
      const x = e.clientX/innerWidth; this.rand = x<.03 ? (x-.03)/.03 : x>.97 ? (x-.97)/.03 : 0;
      this.dreh(clamp(e.movementX,-120,120)*.0028, clamp(e.movementY,-120,120)*.0022, this.gefangen);
    });
    cv.addEventListener('pointerleave', ()=>{ this.rand = 0; });
    const ende = e=>{
      const p = z.get(e.pointerId); z.delete(e.pointerId); this.pinch = 0;
      if(!this.darf || e.type!=='pointerup' || e.pointerType!=='mouse' || e.button!==0) return;
      if(this.gefangen){ this.frei(); return; }
      if(p && p.weit<=9 && !p.wahl) this.fange();
    };
    cv.addEventListener('pointerup', ende); cv.addEventListener('pointercancel', ende);
    cv.addEventListener('contextmenu', e=>{ if(this.darf) e.preventDefault(); });      // auch mit der rechten Taste ziehen
    document.addEventListener('pointerlockchange', ()=>{ if(this.gefangen){ this.rand = 0; this.zeige('Klick oder Esc: Maus wieder frei', 3); } });
    document.addEventListener('mouseleave', ()=>{ this.rand = 0; }); addEventListener('blur', ()=>{ this.rand = 0; z.clear(); });
    addEventListener('wheel', e=>{
      if(!this.darf) return;
      e.preventDefault();
      const d = e.deltaY*(e.deltaMode===1 ? 33 : e.deltaMode===2 ? 300 : 1);
      this.zoom(clamp(d,-120,120)*(e.ctrlKey ? .008 : .0018));
    }, { passive:false });
  }
}
