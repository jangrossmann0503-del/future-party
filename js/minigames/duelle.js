// Gemeinsames für 1-gegen-1-Spiele: Alle Paare spielen gleichzeitig, jede Runde trifft man jemand anderen. Bei ungerader Zahl übernimmt ein Roboter den freien Platz.
//
//   class X extends mitPaaren(Schiene)   super(o, INFO)
//   paarBereit(q)       ein Paar vorbereiten: q = { i, x, d:[A,B], s:[0,0], zu }, A = { p, seite, …eigene Werte } (p === null: Roboter)
//   duell(q, dt)        Ablauf eines Paars, nur solange es läuft
//   punkt(q, seite)     Punkt für eine Seite; bei this.I.bis Punkten ist das Duell entschieden
//   p.q / p.a / p.g     Paar, eigener Platz und Gegner
import * as THREE from 'three';
import { klemm } from './basis.js';
import { stoff, neon, teil, fuege, mat4 } from './kulisse.js';
import { mische, istMensch } from './netz.js';

export const DF = ['#2fd8ff','#ff4f9a'];
const CSS = `body .mg.bs.zd .mg-banner{top:34%!important} .mg.bs.zd .mg-chips{display:none} .mg.bs.zd .mg-top{flex-flow:row wrap;justify-content:center;gap:12px} .mg.bs.zd .mg-title{flex-basis:100%;text-align:center}
.mg.bs .dl{display:flex;align-items:center;gap:12px;padding:6px 20px;border-radius:16px;background:rgba(10,10,38,.82);border:2px solid var(--a);font:900 15px Unbounded,Rubik,sans-serif} .mg.bs .dl b{font-size:28px;line-height:1.1;font-variant-numeric:tabular-nums} .mg.bs .dl .l{color:${DF[0]}} .mg.bs .dl .r{color:${DF[1]}} .mg.bs .dl i{opacity:.6;font-style:normal} .mg.bs .dl b.plop{animation:bsPlop .3s} @media(max-width:700px){.mg.bs .dl{font-size:11px;padding:3px 11px} .mg.bs .dl b{font-size:20px}}`;
let rg = null;
/** Roboter für den freien Platz */
export function roboter(f=DF[1]){
  rg ||= fuege([teil(new THREE.CapsuleGeometry(0.42,0.5,8,20),'#e8ecff',mat4(0,0.85,0)),teil(new THREE.SphereGeometry(0.44,22,16),'#ffffff',mat4(0,1.72,0,0,0,0,1.05,0.86,1)),teil(new THREE.SphereGeometry(0.37,20,14),'#141a44',mat4(0,1.72,0.14,0,0,0,1,0.72,0.95)),teil(new THREE.CylinderGeometry(0.03,0.03,0.3,8),'#8a92c8',mat4(0,2.2,0)),...[-1,1].map(q=>teil(new THREE.CapsuleGeometry(0.12,0.42,6,12),'#aab2e8',mat4(q*0.56,0.92,0,0,0,q*0.25))),...[-1,1].map(q=>teil(new THREE.CapsuleGeometry(0.14,0.2,6,12),'#aab2e8',mat4(q*0.2,0.22,0)))]);
  const g = new THREE.Group(), m = new THREE.Mesh(rg,stoff('#ffffff',{ vertexColors:true, roughness:0.3, metalness:0.3 })), n = neon(f,2.2); m.castShadow = true; g.add(m); for(const q of [-1,1]){ const a = new THREE.Mesh(new THREE.SphereGeometry(0.07,12,8),n); a.position.set(q*0.14,1.76,0.46); g.add(a); } const k = new THREE.Mesh(new THREE.SphereGeometry(0.08,12,8),n); k.position.y = 2.38; g.add(k); return g;
}
export const mitPaaren = B => class extends B {
  constructor(o, info){ super(o, { modus:'1 gegen 1', kopfgeld:false, ausscheiden:false, finale:false, siegerkamera:false, ...info, css:CSS+(info.css || '') }); this.paare = []; }
  _aufstellen(liste){
    if(this.runde===1 || !this._reihe){ const n = [...mische(liste.filter(l=>istMensch(l.m))),...mische(liste.filter(l=>!istMensch(l.m)))].map(l=>l.m.id); if(n.length%2) n.push(null); const R = []; n.forEach((id,j)=>{ R[j%2 ? n.length-1-(j>>1) : j>>1] = id; }); this._reihe = R; }
    // Menschen treffen zuerst aufeinander
    const R = this._reihe, n = R.length, r = this.runde-1, L = [R[0],...R.slice(1).map((_,i)=>R[1+(i+r)%(n-1)])];
    this._p = []; for(let i=0;i<n/2;i++){ let a = L[i], b = L[n-1-i]; if(a==null || b!=null && r%2) [a,b] = [b,a]; this._p.push([a,b]); } super._aufstellen(liste);
  }
  _wo(id){ for(let i=0;i<this._p.length;i++) for(const s of [0,1]) if(this._p[i][s]===id) return [i,s]; return [0,0]; }
  platz(){ return this.paarPlatz(null,0); }   // den richtigen Platz setzt bereitgestellt()
  mitteX(i){ return (i-(this._p.length-1)/2)*this.I.abstand; }
  bereitgestellt(){
    this.rb?.removeFromParent(); this.rb = new THREE.Group(); this.buehne.add(this.rb);   // alles, was nur eine Runde lang steht
    this.paare = this._p.map((_,i)=>({ i, x:this.mitteX(i), d:[null,null], s:[0,0], zu:false, sieger:undefined })); for(const p of this.players){ const [i,s] = this._wo(p.m.id); this.paare[i].d[s] = { p, seite:s }; }
    for(const q of this.paare){ for(const s of [0,1]) if(!q.d[s]){ const a = q.d[s] = { p:null, seite:s, rob:roboter(DF[s]) }; this.rb.add(a.rob); } q.d.forEach((a,s)=>{ if(a.p){ a.p.q = q; a.p.a = a; a.p.gg = q.d[1-s]; const f = DF[s]; a.p.ring.material.color.set(f).multiplyScalar(2); a.p.tag.style.setProperty('--c',f); } const o = this.paarPlatz(q,s); a.x = o.x; a.z = o.z; a.face = o.face; if(a.p){ a.p.pos.set(o.x,0,o.z); a.p.y = o.y||0; a.p.face = o.face; } else { a.rob.position.set(o.x,o.y||0,o.z); a.rob.rotation.y = o.face; } }); this.paarBereit(q); } this._dlHud();
  }
  name(a){ return a?.p ? a.p.m.name : 'Roboter'; }
  _dlHud(){ if(!this.hud) return; let e = this.hud.root.querySelector('.dl'); if(!e){ e = document.createElement('div'); e.className = 'dl'; this.hud.root.classList.add('zd'); this.hud.chips.after(e); } this._dl = e; e._q = null; this._dlNeu(); }
  _schau(){ const me = this._me(); let q = me?.q || this.paare[0]; if(q?.zu && this.phase==='play') q = this._blick && !this._blick.zu ? this._blick : (this._blick = this.paare.find(x=>!x.zu) || q); return q; }
  _dlNeu(){ const e = this._dl, q = this._schau(); if(!e || !q) return; if(e._q!==q){ e._q = q; const T = (k,t,c)=>{ const x = document.createElement(k); x.textContent = t; if(c) x.className = c; return x; }, me = this._me(), s = me?.q===q ? me.a.seite : 0; e._s = s; e.replaceChildren(T('span',me?.q===q && !this.zweiMenschen?.() ? 'Du' : this.name(q.d[s]),s ? 'r' : 'l'),T('b','0',s ? 'r' : 'l'),T('i',':'),T('b','0',s ? 'l' : 'r'),T('span',this.name(q.d[1-s]),s ? 'l' : 'r')); } [e.children[1],e.children[3]].forEach((b,i)=>{ const t = String(q.s[i ? 1-e._s : e._s]); if(b.textContent!==t){ b.textContent = t; b.classList.remove('plop'); void b.offsetWidth; b.classList.add('plop'); } }); }
  punkt(q, s){ if(q.zu) return; q.s[s]++; q.letzt = s; const me = this._me(); if(me?.q===q) me.a.seite===s ? this.klang.gut() : this.klang.schlecht(); if(q.s[s]>=this.I.bis) this._zu(q,s); }
  _zu(q, s){ q.zu = true; q.sieger = s; const me = this._me(), a = q.d[s ?? 0]; if(s!=null){ this.effekt.konfetti({ x:a.p ? a.p.pos.x : a.x, y:2.5, z:a.p ? a.p.pos.z : a.z },60); a.p?.c.cheer(); } if(me?.q===q && this.paare.some(x=>!x.zu)) this.banner(s==null ? 'Unentschieden' : s===me.a.seite ? 'Duell gewonnen!' : 'Duell verloren','Die anderen spielen noch',1900,s===me.a.seite ? '#7cff9b' : '#ffd23f'); }
  immer(dt){ if(this.phase==='bereit' || this.phase==='intro' || !this.paare.length) return; for(const q of this.paare) if(!q.zu || this.weiterDanach) this.duell(q,dt,this.phase==='play' && !q.zu); }
  regie(){ if(this.spiel>=this.I.zeit) for(const q of this.paare) if(!q.zu) this._zu(q,q.s[0]===q.s[1] ? null : q.s[0]>q.s[1] ? 0 : 1); if(this.paare.every(q=>q.zu)){ this._endT = (this._endT??0.7)-1/60; if(this._endT<=0){ this._endT = undefined; this.rundeVorbei(this.players.filter(p=>p.q.sieger===p.a.seite)); } } }
  rundenPunkte(p){ return p.q.sieger===p.a.seite ? 3 : p.q.sieger==null ? 1 : 0; }
  rundeText(){ const me = this._me(), q = me?.q; if(!q) return ['Runde vorbei','']; const s = me.a.seite; return [q.sieger==null ? 'Unentschieden' : q.sieger===s ? 'Gewonnen!' : 'Verloren', `${q.s[s]} zu ${q.s[1-s]} gegen ${this.name(me.gg)}`]; }
  spannung(){ return klemm(this.spiel/this.I.zeit,0,1); }
  statusText(me){ return `Erster mit ${this.I.bis} gewinnt`; }
};
