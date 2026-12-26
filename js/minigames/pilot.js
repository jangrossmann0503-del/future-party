// Minispiel „Blinder Pilot“ (zwei Teams, 2–8 Spieler, Jans Liste): Eine Person sieht die Strecke, die andere fliegt blind und folgt nur den Pfeilsignalen.
// Der Lotse hält WASD gedrückt, beim Piloten leuchten dann die Pfeile. Durch das Loch jeder Wand, sonst kracht es. Allein im Team: Sicht nur auf kurze Entfernung.
import * as THREE from 'three';
import { klemm, hyp } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { V, rnd, pick, TAU, neon, stoff, klotz, schild, mat4, teil, fuege } from './kulisse.js';
import { eingabe, istMensch } from './netz.js';
import { weltBau, Sammler, rennLeiste, weltMit } from './welt.js';
import { mitTeams, rollenKarte, TEAM } from './teams.js';
import { modellTeil, teilGeo } from './modell.js';
import SWIFT from './flieger-modell.js';

export const INFO = {
  id:'pilot', name:'Blinder Pilot', kategorie:'2 gegen 2', spieler:[2,8], ort:'Flugschneise', akzent:'#6ae0ff', musik:'pilot', runden:3,
  regeln:'Der Lotse sieht die Strecke, der Pilot nur die Pfeile. Fliegt durch die Löcher!',
  handy:{ stick:true, t:[] }, springen:false, geist:null, stupsen:false, freieMaus:true, tod:-1e9, keinFall:true, flug:{ r:22, h:12, blick:5 }, nachlauf:3, siegerkamera:false,
  hilfe:'Lotse: WASD zeigt dem Piloten die Richtung · Pilot: WASD fliegt', rundenText:'Nach jeder Runde tauschen Lotse und Pilot.', eigeneTasten:[['WASD als Lotse','Pfeile zeigen'],['WASD als Pilot','fliegen'],['Pfeile','Spieler 2']],
  anleitung:[ { title:'Lotse', text:'Du siehst die Wände. Halt W, A, S oder D, dann sieht dein Pilot den Pfeil.' }, { title:'Pilot', text:'Du fliegst blind. Folge den leuchtenden Pfeilen, bis sie ausgehen.' }, { title:'Krach!', text:'Wer die Wand trifft, wird langsam. Jeder Treffer durchs Loch macht euch schneller.' } ],
  css:`.mg.bs .pf{position:absolute;left:50%;top:56%;width:min(56vh,460px);height:min(56vh,460px);transform:translate(-50%,-50%)} .mg.bs .pf::before{content:'';position:absolute;inset:8%;border-radius:50%;border:2px solid color-mix(in srgb,var(--c) 55%,transparent);box-shadow:inset 0 0 40px color-mix(in srgb,var(--c) 22%,transparent)} .mg.bs .pf::after{content:'';position:absolute;inset:38%;border-radius:50%;border:2px dashed color-mix(in srgb,var(--c) 60%,transparent)} .mg.bs .pf:not(.blind)::before,.mg.bs .pf:not(.blind)::after{display:none} .mg.bs .pf i{position:absolute;width:27%;height:27%;display:grid;place-items:center;font:900 min(10vh,84px) Rubik,sans-serif;font-style:normal;color:rgba(255,255,255,.13);transition:transform .08s} .mg.bs .pf i.an{color:#fff;text-shadow:0 0 18px var(--c),0 0 50px var(--c);transform:scale(1.35)} .mg.bs .pf i:nth-child(1){left:36.5%;top:0} .mg.bs .pf i:nth-child(2){left:0;top:36.5%} .mg.bs .pf i:nth-child(3){left:36.5%;bottom:0} .mg.bs .pf i:nth-child(4){right:0;top:36.5%}`,
};
const TX = [-17,17], CW = 4.6, CH = 3.3, HX = CW*1.5, HY = CH*3, AB = 23, MASS = 0.44;

export class BlindPilot extends mitTeams(Schiene) {
  constructor(o){ super(o, INFO); this.R = 14; this.g = []; this._welt(); }
  mitte(){ return { x:TX[this._me()?.team ?? 0], y:5, z:6, r:13 }; }
  _welt(){
    weltBau(this, { welt:'inseln', weltFarben:{ innen:70, y:-40, tief:'#3a2a8a', schatten:'#5a3fa8', wolke:'#d88ac0', dunst:'#7a4ab0', fels:'#5a4690', gras:'#3fae8a' }, farben:['#6ae0ff',TEAM[0].f,TEAM[1].f], nebel:'#6a4ab0', dichte:0.0018, himmel:{ oben:'#10145a', mitte:'#4a2f9e', glut:'#ff8a5a', unten:'#8a4aa8', wolken:'#e08ac0', sterne:0.8 }, licht:{ oben:'#d8dcff', unten:'#7a5ac0', hemi:1.05, sonne:'#ffc890', stark:1.9, bereich:24, von:[-8,24,-10] } });
    // Jans Swift-02 (flieger-modell.js): zwei drehende Triebwerke, Schub leuchtet je nach Tempo
    const O = SWIFT.orte, sg = teilGeo(SWIFT,'schub','licht');
    this.flieger = [0,1].map(t=>{
      const g = new THREE.Group(), m = new THREE.Group(), f = TEAM[t].f; m.scale.setScalar(MASS); m.position.y = -1.8*MASS; m.add(modellTeil(SWIFT,'rumpf',f,2.2)); g.add(m);
      const D = g.userData; D.rad = ['fan0','fan2'].map(k=>{ const r = modellTeil(SWIFT,k,f,2); r.position.set(...O[k]); m.add(r); return r; });
      D.schub = new THREE.Mesh(sg,new THREE.MeshBasicMaterial({ color:new THREE.Color(f).multiplyScalar(2.4), transparent:true, opacity:0.75, depthWrite:false, blending:THREE.AdditiveBlending })); D.schub.position.set(...O.schub); m.add(D.schub);
      D.spur = [-1,1].map(q=>{ const l = new THREE.Mesh(new THREE.PlaneGeometry(0.07,5).rotateX(-Math.PI/2).translate(0,0,-2.5),new THREE.MeshBasicMaterial({ color:new THREE.Color(f).multiplyScalar(1.6), transparent:true, opacity:0.35, depthWrite:false, side:THREE.DoubleSide })); l.position.set(q*1.68,0.02,-0.35); g.add(l); return l; });
      this.buehne.add(g); return g;
    });
    // Rotoren in den Turbinenwänden, eine Form für alle
    const rg = []; for(let i=0;i<7;i++) rg.push(teil(new THREE.BoxGeometry(0.34,1.1,0.06).rotateY(0.5).translate(0,0.68,0),i%2 ? '#dfe6ff' : '#9aa6e0',mat4(0,0,0,0,0,i/7*TAU))); rg.push(teil(new THREE.CylinderGeometry(0.24,0.3,0.26,20).rotateX(Math.PI/2),'#ffffff',mat4(0,0,0))); this.rotorG = fuege(rg); this.rotorM = stoff('#ffffff',{ vertexColors:true, roughness:0.3, metalness:0.5 });
    this.laserM = [0,1].map(t=>neon(t ? '#ff5a8a' : '#ff6a4a',1.7,{ transparent:true, opacity:0.32, side:THREE.DoubleSide, depthWrite:false }));
    // Gitterboden, den auch der blinde Pilot sieht
    this.gitter = [0,1].map(t=>{ const S = new Sammler(); for(let i=0;i<30;i++) S.neon(TX[t],-0.3,(i-4)*4,HX*2,0.02,0.05,'#4a7aff',0.7); for(let i=0;i<=6;i++) S.neon(TX[t]+(i-3)*HX/3,-0.3,56,0.05,0.02,124,'#4a7aff',0.7); const g = S.netz(); g.visible = false; this.buehne.add(g); return g; });
  }
  hudBau(H){ this.leiste = rennLeiste(H); const e = this.pf = document.createElement('div'); e.className = 'pf hidden'; for(const z of ['▲','◀','▼','▶']){ const i = document.createElement('i'); i.textContent = z; e.append(i); } H.extra.append(e); }
  statistik(){ return { krach:0, durch:0 }; }
  auszeichnungen(){ return [ { title:'Nadelöhr', stat:'durch', min:8, text:v=>`${v} Löcher getroffen` }, { title:'Wandkontakt', stat:'krach', min:3, text:v=>`${v}× in die Wand` } ]; }
  aufbau(){
    const n = this.zahlW = [18,21,24][Math.min(2,this.runde-1)]; this.lang = 30+n*AB; let c = [1,1]; this.w = Array.from({ length:n },(_,i)=>{ let q; do q = [Math.floor(rnd(0,3)),Math.floor(rnd(0,3))]; while(q[0]===c[0] && q[1]===c[1]); c = q; return { z:30+i*AB, x:(q[0]-1)*CW, y:(q[1]+0.5)*CH, c:q }; });
    this.bau?.traverse(o=>o.geometry?.dispose()); this.bau?.removeFromParent(); this.wand?.forEach(l=>l.forEach(o=>{ o.traverse(q=>{ if(q.geometry && q.geometry!==this.rotorG) q.geometry.dispose(); }); o.removeFromParent(); }));
    this._kanal(); this.wand = [0,1].map(t=>this.w.map((w,i)=>{ const o = this._wand(t,w,Math.floor(i/3)%3); this.buehne.add(o); return o; }));
    this.g = [0,1].map(()=>({ x:0, y:HY/2, vx:0, vy:0, z:0, v:9, i:0, ziel:0, krach:0, nx:0, ny:0 })); this.fertig = 0; this.rest = null;
  }
  /** Die Flugröhre: weiße Ringtore, Leuchtschienen, Glasboden mit Pfeilen, am Ende das Zieltor */
  _kanal(){
    const S = new Sammler(), L = this.lang, W = HX+0.35;
    for(const t of [0,1]){
      const x = TX[t], f = TEAM[t].f;
      for(const [a,b] of [[-1,0],[1,0],[-1,1],[1,1]]){ S.neon(x+a*W,b*HY,L/2,0.12,0.12,L+20,f,1.9); S.kiste(x+a*(W+0.32),b*HY-0.16,L/2,0.42,0.34,L+20,'#2a3270',0.08); }
      for(let i=0,z=-8;z<L+8;z+=AB/2,i++){
        const dick = i%2 ? 0.34 : 0.62, c = i%2 ? '#8a9ae8' : '#f4f6ff';
        for(const a of [-1,1]){ S.kiste(x+a*(W+0.5),0.9,z,dick,HY-1.8,dick*1.5,c,0.12); for(const b of [0,1]) S.geo(klotz(1.75,dick,dick*1.5,0.12,0.05),c,mat4(x+a*(W+0.02),b ? HY+0.25 : -0.25,z,0,0,(b ? -a : a)*Math.PI/4)); if(!(i%2)) S.neon(x+a*(W+0.17),HY/2,z,0.08,HY-3.4,0.2,f,2.3); }
        S.kiste(x,HY+0.62,z,HX*2-0.4,dick,dick*1.5,c,0.12); S.kiste(x,-0.95,z,HX*2-0.4,dick,dick*1.5,c,0.12);
        if(!(i%2)){ S.neon(x,HY+0.6,z-0.5,HX*1.5,0.1,0.06,f,2.3); for(const q of [-1,1]) S.geo(new THREE.CylinderGeometry(0.5,0.16,2.2,12),'#5a68c8',mat4(x+q*4.6,-2.2,z)).glut(new THREE.CylinderGeometry(0.42,0.1,1.6,12,1,true),'#8af0ff',mat4(x+q*4.6,-3.9,z),1.6); }
      }
      for(let z=4;z<L-4;z+=5.75) for(const q of [-1,1]) S.glut(new THREE.PlaneGeometry(1.5,0.24).rotateX(-Math.PI/2),f,mat4(x+q*0.48,-0.52,z,0,q*0.75,0),1.3);
      // Zieltor
      for(const a of [-1,1]) S.kiste(x+a*(W+1.2),-1.5,L,1.5,HY+4.5,1.8,'#ffffff',0.3).neon(x+a*(W+0.4),HY/2,L-0.8,0.14,HY,0.14,'#ffd84a',2.4); S.kiste(x,HY+0.9,L,HX*2+4,2.6,1.8,'#ffffff',0.3);
      for(let i=0;i<16;i++) for(const q of [0,1]) S.glut(new THREE.PlaneGeometry(HX*2/16,0.95).rotateY(Math.PI),(i+q)%2 ? '#ffffff' : '#141c50',mat4(x+(i-7.5)*HX*2/16,HY+1.75+q*0.95,L-0.95),1);
      // Landedeck hinter dem Ziel
      S.kiste(x,-2.4,L+27,HX*2+5,1.3,48,'#3a448e',0.6); for(const a of [-1,1]) S.neon(x+a*(HX+2.2),-1.05,L+27,0.16,0.1,46,f,2.2); for(let i=0;i<8;i++) S.neon(x,-1.05,L+7+i*5.4,0.5,0.06,2.6,'#ffffff',1.2);
    }
    this.bau = S.netz(); this.buehne.add(this.bau);
    const boden = new THREE.Mesh(new THREE.PlaneGeometry(HX*2,L+20).rotateX(-Math.PI/2),this._glas ||= new THREE.MeshStandardMaterial({ color:'#7ab0ff', transparent:true, opacity:0.16, roughness:0.08, metalness:0.4, depthWrite:false })); for(const t of [0,1]){ const b = t ? boden.clone() : boden; b.position.set(TX[t],-0.56,L/2); this.bau.add(b); }
  }
  /** Eine Wand aus acht Feldern: 0 Panzerplatten, 1 Turbinen, 2 Laserfelder. Das Loch hat immer den hellen Rahmen */
  _wand(t, w, art){
    const P = new Sammler(), x0 = TX[t], rot = art===2 ? (t ? '#ff5a8a' : '#ff6a4a') : '#ffb03a', out = [];
    for(let a=0;a<3;a++) for(let b=0;b<3;b++){
      if(a===w.c[0] && b===w.c[1]) continue; const x = x0+(a-1)*CW, y = b*CH, m = y+CH/2, z = w.z;
      if(art===0){ P.kiste(x,y+0.05,z,CW-0.1,CH-0.1,0.7,(a+b)%2 ? '#b8c2f0' : '#98a4e0',0.3); P.kiste(x,y+0.42,z-0.36,CW-0.95,CH-0.84,0.2,'#39439a',0.25); for(const q of [-1,1]){ P.geo(new THREE.CylinderGeometry(0.1,0.1,0.1,10).rotateX(Math.PI/2),'#8a94d8',mat4(x+q*1.98,m+1.33,z-0.38)); P.geo(new THREE.CylinderGeometry(0.1,0.1,0.1,10).rotateX(Math.PI/2),'#8a94d8',mat4(x+q*1.98,m-1.33,z-0.38)); for(const r of [-1,1]) P.glut(new THREE.BoxGeometry(1.9,0.26,0.04),rot,mat4(x,m,z-0.48,0,0,q*r>0 ? 0.62 : -0.62,1),q>0 ? 1.5 : 1.5); } }
      else if(art===1){ P.kiste(x,y+0.05,z,CW-0.1,CH-0.1,0.6,'#2c3580',0.35); P.geo(new THREE.TorusGeometry(1.36,0.17,10,32),'#eef1ff',mat4(x,m,z-0.34)); P.glut(new THREE.TorusGeometry(1.16,0.05,6,32),rot,mat4(x,m,z-0.36),2); P.geo(new THREE.CircleGeometry(1.3,28).rotateY(Math.PI),'#0e1440',mat4(x,m,z-0.31)); for(const q of [-1,1]) P.neon(x+q*1.85,m,z-0.33,0.1,1.7,0.06,rot,1.8); out.push([x,m,z-0.42]); }
      else { for(const q of [-1,1]){ P.kiste(x+q*(CW/2-0.16),y+0.05,z,0.22,CH-0.1,0.6,'#eef1ff',0.08); P.kiste(x,q>0 ? y+CH-0.27 : y+0.05,z,CW-0.1,0.22,0.6,'#eef1ff',0.08); } for(let i=0;i<5;i++) P.neon(x,y+0.55+i*0.55,z,CW-0.5,0.09,0.09,rot,1.7); }
    }
    for(const [dx,dy,b,h] of [[0,-CH/2,CW+0.2,0.2],[0,CH/2,CW+0.2,0.2],[-CW/2,0,0.2,CH],[CW/2,0,0.2,CH]]) P.neon(x0+w.x+dx,w.y+dy,w.z-0.1,b,h,1.1,'#7dffb0',1.7);
    for(const q of [-1,1]) for(const r of [-1,1]){ P.geo(klotz(0.85,0.3,1.3,0.08,0.04),'#ffffff',mat4(x0+w.x+q*(CW/2-0.2),w.y+r*(CH/2+0.03),w.z-0.12)); P.geo(klotz(0.3,0.85,1.3,0.08,0.04),'#ffffff',mat4(x0+w.x+q*(CW/2+0.03),w.y+r*(CH/2-0.2),w.z-0.12)); }
    const o = P.netz(); if(art===2){ const l = new THREE.Mesh(fuege([0,1,2].flatMap(a=>[0,1,2].filter(b=>a!==w.c[0] || b!==w.c[1]).map(b=>new THREE.PlaneGeometry(CW-0.5,CH-0.5).translate(x0+(a-1)*CW,(b+0.5)*CH,w.z)))),this.laserM[t]); o.add(l); }
    o.userData.rot = out.map(q=>{ const r = new THREE.Mesh(this.rotorG,this.rotorM); r.position.set(...q); o.add(r); return r; }); return o;
  }
  teamPlatz(t, k, von){ return { x:TX[t]+(k-(von-1)/2)*1.6, z:-3, y:0, face:0 }; }
  teamBereit(){ for(const p of this.players){ const n = this.groesse[p.team], r = (p.nr+this.runde-1)%n; p.pilot = r===0; p.lotse = n===1 || r>0; p.sitz = r; p.solo = n===1; p.nx = p.ny = 0; } }
  zug(p, dt){
    const G = this.g[p.team]; p.moving = false; p.vel.set(0,0,0); p.face = 0; p.pos.x = TX[p.team]+G.x+(p.sitz===0 ? 0 : (p.sitz%2 ? 1 : -1)*1.05); p.pos.z = G.z+(p.sitz ? -0.25 : 0.1); p.y = G.y; if(this.phase!=='play' || G.ziel) return; const L = this.level, w = this.w[G.i], A = p.ai; let x = 0, y = 0;
    if(p.bot){ A.t -= dt; if(A.t<=0){ A.t = L.denk*0.5; if(p.lotse){ const s = p.solo && w && w.z-G.z>17, dx = w && !s ? w.x-G.x : 0, dy = w && !s ? w.y-G.y : 0; A.x = Math.abs(dx)>0.55 ? Math.sign(dx) : 0; A.y = Math.abs(dy)>0.45 ? Math.sign(dy) : 0; if(Math.random()<L.fehler*0.12) A.x = pick([-1,0,1]); } } if(p.lotse){ x = A.x||0; y = A.y||0; } if(p.pilot && !p.solo){ A.r = (A.r||0)-dt; if(A.r<=0){ A.r = 0.05+L.denk*0.35; A.px = G.nx; A.py = G.ny; } x = A.px||0; y = A.py||0; } } else { const N = eingabe(p), i = N ? { x:N.x||0, z:N.z||0 } : this._roh(p); x = i.x; y = -i.z; }
    if(p.lotse && !p.solo){ p.nx = x; p.ny = y; } if(p.pilot){ G.ix = x; G.iy = y; }
  }
  _roh(p){ const r = this._rohB(p); r.x = -r.x; return r; }   // Blick geht nach +z, darum liegt rechts bei −x
  _rohB(p){ const k = this.keys, h = p.m.human, T = this.touch, zwei = this.zweiMenschen(), a = h===1 ? ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'] : ['KeyA','KeyD','KeyW','KeyS'], an = (q,i)=>k.has(q) || h===0 && !zwei && k.has(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'][i]); if(h===0 && T.active) return { x:Math.abs(T.x)>0.35 ? Math.sign(T.x) : 0, z:Math.abs(T.z)>0.35 ? Math.sign(T.z) : 0 }; return { x:(an(a[1],1) ? 1 : 0)-(an(a[0],0) ? 1 : 0), z:(an(a[3],3) ? 1 : 0)-(an(a[2],2) ? 1 : 0) }; }
  netzLies(){ const p = this._me(); return p && this._roh(p); }
  immer(dt){
    if(this.phase==='bereit' || this.phase==='intro' || !this.players.length) return; for(const t of [0,1]){ const G = this.g[t], l = this.team(t); if(!l.length) continue; G.nx = Math.sign(l.reduce((a,p)=>a+(p.lotse && !p.solo ? p.nx : 0),0)); G.ny = Math.sign(l.reduce((a,p)=>a+(p.lotse && !p.solo ? p.ny : 0),0)); G.krach -= dt; const zv = 15+Math.min(7,G.folge||0)*1.1+this.runde; G.v += klemm(zv-G.v,-dt*20,dt*7); if(G.ziel) G.v *= Math.exp(-dt*2.5); const k = 1-Math.exp(-dt*7), an = this.phase==='play' && !G.ziel; G.vx += ((an ? G.ix||0 : 0)*8.4-G.vx)*k; G.vy += ((an ? G.iy||0 : 0)*7.2-G.vy)*k; G.x = klemm(G.x+G.vx*dt,-HX+1,HX-1); G.y = klemm(G.y+G.vy*dt,0.7,HY-0.7); G.z += G.v*dt; if(!an) continue;
      const w = this.w[G.i]; if(w && G.z>=w.z-0.6){ G.i++; const q = { x:TX[t]+G.x, y:G.y, z:w.z }, gut = Math.abs(G.x-w.x)<CW/2-0.25 && Math.abs(G.y-w.y)<CH/2-0.2; if(gut){ G.folge = (G.folge||0)+1; for(const p of l) p.stats.durch++; this.effekt.funken(q,['#ffffff',TEAM[t].f],16,{ v:5, hoch:3 }); if(this._me()?.team===t) this.klang.ton(440+Math.min(9,G.folge)*60,0.2,{ vol:0.1, zu:1.5 }); } else { G.folge = 0; G.v = 3; G.krach = 0.7; for(const p of l) p.stats.krach++; this.klang.knall(0.7); this.effekt.ausbruch(q,'#ff8a5a',1.3); this.effekt.funken(q,['#7e6ef0','#ff8a5a'],30,{ v:8, hoch:5, gross:0.3 }); if(this._me()?.team===t){ this.ruettel(0.9); this.banner('Krach!','',600,'#ff9a8a'); } } }
      if(G.z>=this.lang){ G.ziel = ++this.fertig; this.effekt.konfetti({ x:TX[t]+G.x, y:G.y+1, z:G.z },80); l.forEach(p=>p.c.cheer()); if(G.ziel===1) this.rest = 0.6; } }
  }
  regie(dt){ [0,1].forEach(t=>this.teamStand(t,this.g[t].ziel ? 'ZIEL' : `${this.g[t].i}/${this.zahlW}`)); if(this.rest!=null){ this.rest -= dt; if(this.rest<=0) this.teamVorbei(this.g[0].ziel===1 ? 0 : 1); } else if(this.spiel>110) this.teamVorbei(this.g[0].z>this.g[1].z ? 0 : 1); }
  rundeText(w){ const [a,b] = super.rundeText(w); return [a, this.sieg==null ? b : 'landet zuerst']; }
  spannung(){ return klemm(Math.max(this.g[0].z,this.g[1].z)/this.lang,0,1); }
  statusText(me){ return me ? `Wand ${Math.min(this.zahlW,this.g[me.team].i+1)} von ${this.zahlW}` : 'Blindflug'; }
  _blind(){ const me = this._me(); return this.phase==='play' && me && me.pilot && !me.solo && !this.zweiMenschen() && !this.g[me.team].ziel; }
  figur(p){ const G = this.g[p.team], b = p.body, J = p.J; b.visible = !(this._blind() && p.team!==this._me().team); p.ring.visible = false; b.scale.setScalar(0.62); b.position.y = G.y+(p.sitz ? 0.12 : 0.3); b.position.x = TX[p.team]+G.x+(p.sitz===0 ? 0 : (p.sitz%2 ? 1 : -1)*1.15); if(p.sitz>2) b.position.z -= 0.9; b.rotation.z = -G.vx*0.05; if(J?.LegL){ J.LegL.rotation.x = J.LegR.rotation.x = -1.4; if(J.ArmL) J.ArmL.rotation.x = J.ArmR.rotation.x = p.sitz ? -0.5 : -1.3; } }
  optik(dt){
    this.weltTick(dt); const me = this._me(), t = me?.team ?? 0, G = this.g[t], blind = this._blind(), solo = me?.solo && this.phase==='play' && !this.zweiMenschen(); this.flieger.forEach((f,i)=>{ const g = this.g[i]; f.visible = this.groesse?.[i]>0 && !(blind && i!==t); f.position.set(TX[i]+g.x,g.y+Math.sin(this.t*3+i)*0.05,g.z); f.rotation.set(-g.vy*0.05,0,-g.vx*0.06+(g.krach>0 ? Math.sin(this.t*50)*0.3 : 0)); const D = f.userData; D.rad.forEach((r,k)=>r.rotation.z = this.t*(k ? -1 : 1)*(12+g.v)); D.schub.scale.set(1,1,0.55+g.v*0.055+Math.sin(this.t*47+i)*0.1); D.spur.forEach(l=>{ l.scale.z = klemm(g.v/14,0.1,1.7); l.material.opacity = blind ? 0.12 : 0.35; }); });
    this.wand.forEach((l,i)=>l.forEach((o,j)=>{ const d = this.w[j].z-this.g[i].z; o.visible = blind ? i===t && d<0.6 && d>-0.9 : d<(solo && i===t ? 18 : 130) && d>-0.5; if(o.visible) o.userData.rot.forEach((r,k)=>r.rotation.z = this.t*(k%2 ? -2.2 : 2.2)); })); this.laserM.forEach(m=>m.opacity = 0.3+Math.sin(this.t*7)*0.08); this.gitter.forEach((o,i)=>{ o.visible = blind && i===t; o.position.z = Math.floor(this.g[i].z/4)*4; }); this.ferne.visible = this.himmel.visible = !blind; this.bau.visible = !blind; this.scene.background = blind ? (this._sw ||= new THREE.Color('#050a26')) : null; this.scene.fog.density = blind ? 0.03 : 0.0026;
    if(this.pf){ this.pf.classList.toggle('hidden',!(this.phase==='play' && me && !me.solo && !this.zweiMenschen() && !G.ziel)); this.pf.classList.toggle('blind',!!me?.pilot); this.pf.style.setProperty('--c',TEAM[t].f); this.pf.style.opacity = me?.pilot ? 1 : 0.45; const an = [G.ny>0,G.nx>0,G.ny<0,G.nx<0]; [...this.pf.children].forEach((e,i)=>e.classList.toggle('an',an[i])); const s = an.map(Number).join(''); if(blind && s!==this._pfA && s!=='0000') this.klang.tick(1.3); this._pfA = s; }
    for(const p of this.players) p.farbe_ = TEAM[p.team].f; this.leiste?.setze(this.players.filter(p=>p.sitz===0),p=>this.g[p.team].z/this.lang); if(this.hud) if(me && this.phase==='play' && !G.ziel) rollenKarte(this.hud,me.solo ? 'DU FLIEGST ALLEIN' : me.pilot ? 'PILOT (BLIND)' : 'LOTSE',me.solo ? 'WASD durch die Löcher, die Sicht ist schlecht' : me.pilot ? 'WASD: Folge den leuchtenden Pfeilen' : 'WASD: Zeig dem Piloten, wohin er muss',TEAM[t].f); else rollenKarte(this.hud,'');
  }
  kamera(dt, cam){ const me = this._me(), zwei = this.zweiMenschen(), e = this.phase==='end' && this.sieg!=null, t = e ? this.sieg : me?.team ?? 0, G = this.g[t], a = cam.aspect<1.3 ? 1.35/cam.aspect : 1; if(zwei && !e && this.groesse[0] && this.groesse[1] && this.players.filter(p=>p.m.human!=null).some(p=>p.team!==t)){ const z = Math.min(this.g[0].z,this.g[1].z); weltMit(this,0,z); this._fov(cam,64); cam.position.set(0,12,z-26); cam.lookAt(0,4,z+14); return true; }
    weltMit(this,TX[t],G.z); this._e = zu(this._e||0,e ? 1 : 0,e ? 2.5 : 60,dt); const k = this._e; this._cx = zu(this._cx??G.x,G.x,7,dt); this._cy = zu(this._cy??G.y,G.y,7,dt); this._fov(cam,58+G.v*0.4); cam.position.set(TX[t]+this._cx*0.8+3*k,this._cy*0.75+2.6,G.z-8.6*a*(1-k)+7*k); cam.lookAt(TX[t]+this._cx*0.75*(1-k)+G.x*k,this._cy*0.75*(1-k)+G.y*k+1.1,(G.z+10)*(1-k)+G.z*k); return true; }
}
