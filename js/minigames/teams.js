// Zwei Teams für alle Spiele auf basis.js/schiene.js:  class Fussball extends mitTeams(Basis) { … }
//
// Teams werden einmal am Anfang gelost und bleiben für alle Runden gleich, Menschen werden möglichst gleich verteilt. Auch 3 gegen 2 oder 1 gegen 1 geht.
//   p.team            0 oder 1, this.team(t) = Spieler von Team t, this.groesse[t] = wie viele
//   this.tp[t]        Teampunkte der Runde (Anzeige oben: teamStand(t, text))
//   this.teamVorbei(t)  Runde beenden, t gewinnt (null = unentschieden). Sieger bekommen je 3 Punkte, bei Gleichstand alle 1.
//   ausgleich(t)      Bonus fürs kleinere Team (1 = kein Nachteil, 1.5 = drei gegen zwei)
import * as THREE from 'three';
import { mische } from './netz.js';
import { istMensch } from './netz.js';

export const TEAM = [ { name:'Team Türkis', kurz:'Türkis', f:'#2fd8ff', d:'#0e6fae' }, { name:'Team Pink', kurz:'Pink', f:'#ff4f9a', d:'#a81e62' } ];
const CSS = `body .mg.bs.zt .mg-banner{top:39%!important}
.mg.bs .tm{display:flex;align-items:center;justify-content:center;gap:10px;font-family:Unbounded,Rubik,sans-serif;font-weight:900}
.mg.bs .tm div{display:flex;align-items:center;gap:10px;padding:5px 16px;border-radius:14px;background:color-mix(in srgb,var(--c) 32%,rgba(10,10,38,.86));border:2px solid var(--c);font-size:14px} .mg.bs .tm div.wir{box-shadow:0 0 18px var(--c)} .mg.bs .tm b{font-size:26px;line-height:1.1;font-variant-numeric:tabular-nums} .mg.bs .tm i{font-style:normal;opacity:.7;font-size:14px}
.mg.bs .tm b.plop{animation:bsPlop .3s} @media(max-width:700px){.mg.bs .tm div{font-size:11px;padding:3px 9px} .mg.bs .tm b{font-size:19px}}`;

export const mitTeams = B => class extends B {
  constructor(o, info){ super(o, { modus:'Zwei Teams', kopfgeld:false, ausscheiden:false, finale:false, siegerkamera:false, ...info, css:CSS+(info.css || '') }); }
  _aufstellen(liste){
    const n = liste.length;
    if(this.runde===1 || !this._teamVon){ const M = mische(liste.filter(l=>istMensch(l.m))), C = mische(liste.filter(l=>!istMensch(l.m))); this._teamVon = new Map(); [...M,...C].forEach((l,i)=>this._teamVon.set(l.m.id, (i+(this._erst ||= 0))%2));
      // Ungerade Zahl: das kleine Team wechselt jede Runde durch, damit niemand die ganze Partie in Unterzahl spielt
      const ids = [...this._teamVon.keys()]; this._reihum = n%2 && n>2 ? [...ids.filter((_,i)=>i%2),...ids.filter((_,i)=>!(i%2))] : null; }
    if(this._reihum){ const R = this._reihum, k = (n-1)/2; R.forEach(id=>this._teamVon.set(id,0)); for(let i=0;i<k;i++) this._teamVon.set(R[((this.runde-1)*k+i)%n],1); }
    // Startplätze: Team 0 bekommt i = 0,1,2 …, dann Team 1 (teamPlatz(t, k, von))
    const T = liste.map(l=>this._teamVon.get(l.m.id)); this.groesse = [0,1].map(t=>T.filter(x=>x===t).length); const z = [0,0]; this._slot = T.map(t=>({ t, k:z[t]++ })); this.tp = [0,0]; this.sieg = undefined;
    super._aufstellen(liste); this.players.forEach((p,i)=>{ this._faerbe(p); }); this._teamHud();
  }
  _faerbe(p){ const f = TEAM[p.team].f; p.ring.material.color.set(f).multiplyScalar(2); p.tag.style.setProperty('--c', f); p.chip.style.setProperty('--c', f); }
  platz(i, n){ const s = this._slot[i]; return this.teamPlatz(s.t, s.k, this.groesse[s.t], i, n); }
  bereitgestellt(){ this.players.forEach((p,i)=>{ p.team = this._slot[i].t; p.nr = this._slot[i].k; }); this.players.length && this.teamBereit?.(); const me = this._me(); if(me && (this.runde===1 || this._reihum)) this._hinweis = TEAM[me.team].name; }
  _aufTeamEbene(){ return this.players; }
  team(t){ return this.players.filter(p=>p.team===t); }
  meinTeam(){ return this._me()?.team ?? 0; }
  ausgleich(t){ const a = this.groesse[t], b = this.groesse[1-t]; return a && b && a<b ? b/a : 1; }
  _teamHud(){
    if(!this.hud) return; let e = this.hud.root.querySelector('.tm'); if(!e){ e = document.createElement('div'); e.className = 'tm'; this.hud.root.classList.add('zt'); this.hud.chips.after(e); }
    e.replaceChildren(); this._tb = [0,1].map(t=>{ if(t){ const x = document.createElement('i'); x.textContent = 'gegen'; e.append(x); } const d = document.createElement('div'), s = document.createElement('span'), b = document.createElement('b'); d.style.setProperty('--c', TEAM[t].f); s.textContent = TEAM[t].kurz; b.textContent = '0'; if(t) d.append(b,s); else d.append(s,b); if(this._me()?.team===t) d.classList.add('wir'); e.append(d); return b; });
  }
  teamStand(t, text){ const b = this._tb?.[t]; text = String(text); if(!b || b.textContent===text) return; b.textContent = text; b.classList.remove('plop'); void b.offsetWidth; b.classList.add('plop'); }
  teamVorbei(t){ if(this.phase!=='play') return; this.sieg = t; this.rundeVorbei(t==null ? [] : this.team(t)); }
  rundeText(){ const t = this.sieg; return t==null ? ['Unentschieden','Beide Teams bekommen einen Punkt'] : [TEAM[t].name, this.runden>1 ? `gewinnt Runde ${this.runde}` : 'gewinnt!']; }
  rundenPunkte(p){ return this.sieg==null ? 1 : p.team===this.sieg ? 3 : 0; }
  /** Wer im selben Team gleich viele Punkte hat, teilt sich den Platz */
  ranking(){ const r = super.ranking(); for(const e of r) e.place = 1+r.filter(o=>o.punkte>e.punkte).length; return r; }
  spannung(){ return Math.min(1, this.spiel/60); }
  statusText(me){ return me ? TEAM[me.team].name : 'Zwei Teams'; }
  _los(){ super._los(); const me = this._me(); if(me && (this.runde===1 || this._reihum)) this.banner((this.runde>1 ? 'Neu gemischt: ' : '')+TEAM[me.team].name, this.team(me.team).filter(p=>p!==me).map(p=>p.m.name).join(', ').replace(/^(.+)$/,'mit $1') || 'Du spielst allein', 1900, TEAM[me.team].f); }
};
/** Große Rollenkarte unten links: Was ist meine Aufgabe, welche Taste */
export function rollenKarte(hud, titel, tasten, farbe){
  let e = hud.root.querySelector('.rk'); if(!titel){ e?.remove(); return; } if(!e){ e = document.createElement('div'); e.className = 'rk'; e.append(document.createElement('b'),document.createElement('span')); e.style.cssText = (document.documentElement.classList.contains('hy') || matchMedia('(pointer:coarse)').matches ? 'width:max-content;max-width:88vw;text-align:center;bottom:172px;' : 'bottom:20px;')+'position:absolute;left:50%;transform:translateX(-50%);display:grid;gap:3px;justify-items:center;padding:10px 26px;border-radius:18px;background:rgba(10,10,38,.82);border:2px solid var(--c)'; e.firstChild.style.cssText = 'font:900 21px Unbounded,Rubik,sans-serif'; e.lastChild.style.cssText = 'font-size:15px;font-weight:700;opacity:.92'; hud.root.append(e); }
  e.style.setProperty('--c',farbe); if(e.firstChild.textContent!==titel) e.firstChild.textContent = titel; if(e.lastChild.textContent!==tasten) e.lastChild.textContent = tasten;
}
/** Farbiges Leibchen: ein Band in Teamfarbe um den Bauch, damit man Freund und Gegner sofort erkennt */
export function leibchen(p){ const m = new THREE.Mesh(new THREE.TorusGeometry(0.44,0.075,8,28).rotateX(Math.PI/2), new THREE.MeshBasicMaterial({ color:new THREE.Color(TEAM[p.team].f).multiplyScalar(1.5) })); m.position.y = 0.72; p.body.add(m); p.leib = m; return m; }
