// Minispiel „Farbe erobern“ (zwei Teams, 2–8 Spieler, Jans Liste): Jedes Team färbt den Boden in seiner Farbe ein, die größte Fläche gewinnt.
// Laufen färbt eine Spur, Linksklick halten lädt die Farbbombe auf (je länger, desto weiter), Loslassen wirft. Flugbahn und Ziel sind am Boden zu sehen. Auf eigener Farbe rennt man schneller, auf fremder langsamer.
import * as THREE from 'three';
import { Basis, klemm, hyp, klotzBoden, klotzWand } from './basis.js';
import { V, rnd, pick, TAU, neon, stoff, klotz } from './kulisse.js';
import { weltBau, Sammler, kacheln } from './welt.js';
import { mitTeams, leibchen, TEAM } from './teams.js';

export const INFO = {
  id:'erobern', name:'Farbe erobern', kategorie:'2 gegen 2', spieler:[2,8], ort:'Farbfabrik', akzent:'#ff8ad0', musik:'erobern', karten:['turbo','mini','mond'],
  regeln:'Färbt den Boden in eurer Farbe. Wem am Ende mehr Fläche gehört, der gewinnt.',
  tempo:7.6, sprung:8, schwer:22, keinFall:true, tod:-1e9, geist:null, neigung:0.62, sicht:66, zoom:{ start:10, max:24 }, flug:{ r:26, h:19, blick:0 }, staub:'#ffffff',
  tasten:{ d:'Farbbombe', D:'BOMBE' }, hilfe:'Laufen: WASD (färbt den Boden) · Farbbombe: Linksklick halten und loslassen', rundenText:'Jede Runde eine andere Halle. Das Siegerteam bekommt drei Punkte je Kopf.',
  anleitung:[ { title:'Laufen färbt', text:'Hinter dir bleibt eine breite Spur in eurer Farbe.' }, { title:'Farbbombe', text:'Linksklick halten: Je länger, desto weiter. Der Kreis am Boden zeigt, wo sie landet. Loslassen wirft!' }, { title:'Riesenrolle', text:'Hol dir die leuchtende Kiste: Deine Spur wird dreimal so breit.' } ],
};
const X = 17, Z = 11.5, C = 0.5, NX = X*2/C, NZ = Z*2/C, ZEIT = 60, NAH = 3, WEIT = 17, LADE = 0.95, FALL = 17;
const HALLEN = [ [[0,0,5,1.6,1.3],[-8,5,1.6,4,1.3],[8,-5,1.6,4,1.3],[-8,-6,3,1.6,1.3],[8,6,3,1.6,1.3]], [[-5,0,1.6,8,1.3],[5,0,1.6,8,1.3],[0,7.4,4,1.6,1.3],[0,-7.4,4,1.6,1.3],[-12,0,1.8,1.8,2.4],[12,0,1.8,1.8,2.4]], [[0,0,3,3,2.4],[-9,0,4,1.5,1.3],[9,0,4,1.5,1.3],[-4.5,7,1.5,3.6,1.3],[4.5,-7,1.5,3.6,1.3],[4.5,7,1.5,3.6,1.3],[-4.5,-7,1.5,3.6,1.3]] ];

export class PaintWar extends mitTeams(Basis) {
  constructor(o){ super(o, INFO); this.R = X; this.klotze = []; this.wuerfe = []; this._welt(); }
  mitte(){ return { x:0, y:0, z:0, r:14 }; }
  kameraGrenze(p){ p.y = Math.max(p.y,0.6); }
  _welt(){
    weltBau(this, { farben:[TEAM[0].f,TEAM[1].f,'#ffd23f'], nebel:'#2f2a78', himmel:{ oben:'#141050', mitte:'#4a46b8', glut:'#ff9ad0', unten:'#241a60', wolken:'#a0a0ff' }, licht:{ oben:'#ffffff', unten:'#8a7ae0', hemi:1.9, stark:2.2, bereich:24, von:[-12,28,12] }, fans:{ r:25, y:-1, bogen:[[0.35,2.79],[3.49,5.93]], farbe:'#3d3590', licht:'#ffffff' }, kegel:{ stark:0.14 } });
    this.feld = new Uint8Array(NX*NZ); this.tex = new THREE.DataTexture(new Uint8Array(NX*NZ*4),NX,NZ); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.flipY = false;
    const col = h=>{ const c = new THREE.Color(h); return `vec3(${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)})`; }, m = new THREE.MeshStandardMaterial({ map:this.tex, roughness:0.3, metalness:0.05 });
    m.onBeforeCompile = s=>{ s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>',`vec2 q=vMapUv*vec2(${X*2}.,${Z*2}.); vec2 wob=vec2(sin(q.y*2.3+q.x),cos(q.x*2.1-q.y))*.004; vec4 fa=texture2D(map,vMapUv+wob); vec2 k=abs(fract(q/2.)-.5); float li=smoothstep(.47,.495,max(k.x,k.y)); float ka=mod(floor(q.x/2.)+floor(q.y/2.),2.); vec3 gr=mix(vec3(.72,.72,.9),vec3(.62,.62,.83),ka)-li*.12; float a=smoothstep(.42,.52,fa.r), b=smoothstep(.42,.52,fa.g); float gl=.9+.12*sin(q.x*3.+sin(q.y*2.)*2.)*sin(q.y*2.7); float ra=max(smoothstep(.36,.46,fa.r)-smoothstep(.54,.66,fa.r),smoothstep(.36,.46,fa.g)-smoothstep(.54,.66,fa.g)); gr=mix(gr,${col(TEAM[0].f)}*gl,a); gr=mix(gr,${col(TEAM[1].f)}*gl,b); diffuseColor.rgb=gr-ra*.12;`); };
    const p = new THREE.Mesh(new THREE.PlaneGeometry(X*2,Z*2).rotateX(-Math.PI/2),m); p.receiveShadow = true; const uv = p.geometry.attributes.uv; for(let i=0;i<uv.count;i++) uv.setY(i,1-uv.getY(i)); this.world.add(p); this.bodenM = m;
    const S = new Sammler(); S.kiste(0,-1.7,0,X*2+2.4,1.65,Z*2+2.4,'#efeaff',0.8).kiste(0,-3,0,X*2-2,1.6,Z*2-2,'#5a4cc0',0.8); for(const q of [-1,1]){ S.kiste(0,-0.05,q*(Z+0.5),X*2+2,0.85,0.7,'#dcd6ff').kiste(q*(X+0.5),-0.05,0,0.7,0.85,Z*2+0.6,'#dcd6ff'); S.neon(0,0.84,q*(Z+0.5),X*2+1.6,0.08,0.16,'#ffd23f',1.6).neon(q*(X+0.5),0.84,0,0.16,0.08,Z*2+0.6,q<0 ? TEAM[0].f : TEAM[1].f,2);
      for(const r of [-1,1]){ const f = TEAM[q<0 ? 0 : 1].f; S.rohr(q*(X+0.9),0,r*(Z-2),0.95,2.6,'#e6e2ff',0.95,30).rohr(q*(X+0.9),0.3,r*(Z-2),0.99,1.7,f,0.99,30).glut(new THREE.TorusGeometry(0.97,0.06,8,34).rotateX(Math.PI/2),f,new THREE.Matrix4().makeTranslation(q*(X+0.9),2.62,r*(Z-2))); } } this.world.add(S.netz());
    this.bombG = new THREE.SphereGeometry(0.34,18,14); this.bombM = TEAM.map(t=>new THREE.MeshStandardMaterial({ color:t.f, emissive:t.f, emissiveIntensity:0.5, roughness:0.2 }));
    // Zielhilfe: Kreis, Punkte am Boden und Bogen in der Luft, für alle Bomben zusammen je ein Netz
    const hell = o=>new THREE.MeshBasicMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, ...o }); this.zh = { ring:kacheln(20,new THREE.RingGeometry(2.05,2.35,48).rotateX(-Math.PI/2),hell({ opacity:0.95 })), flaeche:kacheln(20,new THREE.CircleGeometry(2.05,40).rotateX(-Math.PI/2),hell({ opacity:0.3 })), punkt:kacheln(420,new THREE.CircleGeometry(0.17,14).rotateX(-Math.PI/2),hell({ opacity:0.85 })), bogen:kacheln(60,new THREE.SphereGeometry(0.1,10,8),hell({ opacity:0.9 })) }; for(const m of Object.values(this.zh)){ m.count = 0; m.renderOrder = 2; this.buehne.add(m); }
    const k = this.kiste = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,1.1,24).rotateZ(Math.PI/2),new THREE.MeshStandardMaterial({ color:'#ffd23f', emissive:'#ffb000', emissiveIntensity:0.6, roughness:0.4 })), b = new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,0.9,10).translate(0,-0.7,0),stoff('#ffffff')), r = new THREE.Mesh(new THREE.TorusGeometry(0.95,0.07,8,40).rotateX(Math.PI/2),neon('#ffd23f',2.2)); r.position.y = -1.2; k.add(a,b,r); this.buehne.add(k);
  }
  statistik(){ return { feld:0, treffer:0, rolle:0 }; }
  auszeichnungen(){ return [ { title:'Malermeister', stat:'feld', min:200, text:v=>`${Math.round(v*C*C)} m² gestrichen` }, { title:'Klecksschütze', stat:'treffer', min:2, text:v=>`${v} Gegner getroffen` }, { title:'Rollenkönig', stat:'rolle', min:1, text:v=>`${v}× die Riesenrolle` } ]; }
  aufbau(){
    this.klotze = HALLEN[(this.runde-1)%3].map(([x,z,w,d,h])=>({ x, z, w, d, h })); this.bau?.traverse(o=>o.geometry?.dispose()); this.bau?.removeFromParent(); const S = new Sammler(); for(const k of this.klotze){ S.kiste(k.x,0,k.z,k.w,k.h,k.d,'#7466dc',0.14).kiste(k.x,k.h-0.12,k.z,k.w+0.12,0.14,k.d+0.12,'#f4f0ff',0.14); for(const q of [-1,1]) S.neon(k.x,k.h*0.45,k.z+q*(k.d/2+0.01),k.w-0.3,0.08,0.03,'#ffd23f',1.5).neon(k.x+q*(k.w/2+0.01),k.h*0.45,k.z,0.03,0.08,k.d-0.3,'#ffd23f',1.5); } this.bau = S.netz(); this.buehne.add(this.bau);
    this.feld.fill(0); this.zahlT = [0,0]; this.frei = NX*NZ; for(const k of this.klotze) for(let i=0;i<NX*NZ;i++){ const [x,z] = this._ort(i); if(this.feld[i]!==9 && Math.abs(x-k.x)<k.w/2 && Math.abs(z-k.z)<k.d/2){ this.feld[i] = 9; this.frei--; } } this.neuTex = true; for(const w of this.wuerfe) w.o.removeFromParent(); this.wuerfe = []; this.ki = { x:0, z:0, t:7, da:false };
  }
  _ort(i){ return [(i%NX+0.5)*C-X,(Math.floor(i/NX)+0.5)*C-Z]; }
  aufraeumen(){ this.wuerfe = []; }
  teamPlatz(t, k, von){ const z = (k-(von-1)/2)*Math.min(4,18/von); return { x:(t ? 1 : -1)*(X-2), z, y:0, face:t ? -Math.PI/2 : Math.PI/2 }; }
  teamBereit(){ for(const p of this.players){ p.cd = 0; p.rolle = 0; p.lad = 0; p.ai.wurf = null; leibchen(p); } }
  boden(x, z, p){ return klotzBoden(this.klotze,x,z,p.y); }
  waende(p){ klotzWand(p,this.klotze); p.pos.x = klemm(p.pos.x,-X+0.4,X-0.4); p.pos.z = klemm(p.pos.z,-Z+0.4,Z-0.4); }
  _male(x, z, r, t, p){ const x0 = Math.max(0,Math.floor((x-r+X)/C)), x1 = Math.min(NX-1,Math.floor((x+r+X)/C)), z0 = Math.max(0,Math.floor((z-r+Z)/C)), z1 = Math.min(NZ-1,Math.floor((z+r+Z)/C)); let n = 0; for(let j=z0;j<=z1;j++) for(let i=x0;i<=x1;i++){ const k = j*NX+i, f = this.feld[k]; if(f===9 || f===t+1) continue; const dx = (i+0.5)*C-X-x, dz = (j+0.5)*C-Z-z; if(dx*dx+dz*dz>r*r) continue; if(f) this.zahlT[f-1]--; this.feld[k] = t+1; this.zahlT[t]++; n++; } if(n){ this.neuTex = true; if(p) p.stats.feld += n; } return n; }
  /** Abwurf mit Ladung 0…1: Startpunkt und Geschwindigkeit so, dass die Bombe auf ebenem Boden genau in dieser Weite landet */
  _abwurf(p, l){ const x = Math.sin(p.face), z = Math.cos(p.face), d = NAH+(WEIT-NAH)*l, T = 0.5+d*0.04, h = p.y+1.1; return { x:p.pos.x+x*0.6, y:p.y+1.3, z:p.pos.z+z*0.6, vx:x*(d-0.6)/T, vy:FALL*T/2-h/T, vz:z*(d-0.6)/T }; }
  _trifft(w){ return w.y<0.2 || Math.abs(w.x)>X+0.3 || Math.abs(w.z)>Z+0.3 || w.y<klotzBoden(this.klotze,w.x,w.z,99); }
  /** Bahn vorausrechnen (nur Anzeige): Punkte und Landeplatz */
  _bahn(w){ const o = { ...w }, l = []; for(let i=0;i<150;i++){ o.vy -= FALL/60; o.x += o.vx/60; o.y += o.vy/60; o.z += o.vz/60; if(i%3===0) l.push([o.x,o.y,o.z]); if(this._trifft(o)) break; } return { l, x:klemm(o.x,-X,X), z:klemm(o.z,-Z,Z) }; }
  /** Halten lädt, Loslassen wirft */
  _laden(p, dt){
    const an = this.phase==='play' && p.stun<=0 && !!p.inp?.aktion; if(!(p.lad>0)){ if(an && p.cd<=0){ p.lad = 0.001; if(p.m.human!=null) this.klang.tick(0.8); } return; }
    if(this.phase!=='play' || p.stun>0){ p.lad = 0; return; } if(an){ p.lad = Math.min(1,p.lad+dt/LADE); p.armT = 0.1; return; }
    const w = this._abwurf(p,p.lad), o = new THREE.Mesh(this.bombG,this.bombM[p.team]); p.lad = 0; p.cd = 2/this.ausgleich(p.team); p.armT = 0.25; o.castShadow = true; this.buehne.add(o); this.wuerfe.push({ ...w, o, p }); this.klang.wusch();
  }
  immer(dt){
    for(const p of this.players){ p.cd -= dt; p.rolle -= dt; this._laden(p,dt); if(this.phase==='play' && p.am && p.y<0.2){ const i = Math.floor((p.pos.z+Z)/C)*NX+Math.floor((p.pos.x+X)/C), f = this.feld[i]; if(f===p.team+1){ p.tempoT = 0.1; p.tempoK = 1.14; } else if(f===2-p.team){ p.tempoT = 0.1; p.tempoK = 0.74; } this._male(p.pos.x,p.pos.z,(p.rolle>0 ? 2.1 : 0.86)*(1+(this.ausgleich(p.team)-1)*1.2),p.team,p); } }
    for(let i=this.wuerfe.length-1;i>=0;i--){ const w = this.wuerfe[i]; w.vy -= FALL*dt; w.x += w.vx*dt; w.y += w.vy*dt; w.z += w.vz*dt; w.o.position.set(w.x,w.y,w.z); let hit = this._trifft(w); for(const p of this.players) if(p.team!==w.p.team && hyp(p.pos.x-w.x,p.pos.z-w.z)<0.95 && Math.abs(p.y+0.9-w.y)<1.2) hit = true; if(!hit) continue; w.o.removeFromParent(); this.wuerfe.splice(i,1); if(this.phase!=='play') continue;
      const f = TEAM[w.p.team].f; this._male(w.x,w.z,2.35,w.p.team,w.p); for(const [a,r] of [[0.6,1.1],[2.3,0.9],[3.9,1.2],[5.2,0.8]]) this._male(w.x+Math.cos(a+w.x)*2.4,w.z+Math.sin(a+w.x)*2.4,r,w.p.team,w.p); this.effekt.funken({ x:w.x, y:0.4, z:w.z },f,30,{ v:7, hoch:6, gross:0.2, hell:1.1 }); this.effekt.welle({ x:w.x, y:0, z:w.z },f,3); this.klang.rausch(0.25,{ vol:0.25, f:1400, bis:200 }); this.klang.ton(190,0.16,{ vol:0.12, zu:0.5 });
      for(const p of this.players) if(p.team!==w.p.team){ const dx = p.pos.x-w.x, dz = p.pos.z-w.z, d = hyp(dx,dz); if(d<2.3 && p.y<2 && !(p.schutz>0)){ this.stoss(p,dx/(d||1)*8,dz/(d||1)*8,5,0.5); p.schutz = 1.6; w.p.stats.treffer++; if(p.m.human!=null) this.ruettel(0.5); } } }
    if(this.phase==='play'){ const k = this.ki; k.t -= dt; if(!k.da && k.t<=0){ k.da = true; let v = 0; do { k.x = rnd(-9,9); k.z = rnd(-Z+2,Z-2); } while(++v<20 && this.klotze.some(q=>Math.abs(q.x-k.x)<q.w/2+1 && Math.abs(q.z-k.z)<q.d/2+1)); this.klang.item(); } if(k.da) for(const p of this.players) if(hyp(p.pos.x-k.x,p.pos.z-k.z)<1.2 && p.y<1){ k.da = false; k.t = rnd(9,13); p.rolle = 6; p.stats.rolle++; this.klang.item(); this.feed(`${p.m.name} rollt los`,TEAM[p.team].f); if(p.m.human!=null) this.banner('Riesenrolle!','',800,'#ffd23f'); break; } }
  }
  regie(){ const g = this.zahlT[0]+this.zahlT[1] || 1; for(const t of [0,1]) this.teamStand(t,Math.round(this.zahlT[t]/this.frei*100)+'%'); if(this.spiel>=ZEIT) this.teamVorbei(this.zahlT[0]===this.zahlT[1] ? null : this.zahlT[0]>this.zahlT[1] ? 0 : 1); }
  rundeText(w){ const [a,b] = super.rundeText(w); return [a, this.sieg==null ? b : `färbt ${(this.zahlT[this.sieg]/this.frei*100).toFixed(1).replace('.',',')} % der Halle`]; }
  spannung(){ return klemm(this.spiel/ZEIT,0,1); }
  bot(p, dt){
    const A = p.ai, L = this.level; A.t -= dt; const d0 = A.z_ ? hyp(A.z_.x-p.pos.x,A.z_.z-p.pos.z) : 0; if(A.t<=0 || !A.z_ || d0<1){ A.t = rnd(1.4,2.6); let b = null, m = -1e9; if(this.ki.da && hyp(this.ki.x-p.pos.x,this.ki.z-p.pos.z)<11 && Math.random()<L.lust) b = { x:this.ki.x, z:this.ki.z }; else for(let i=0;i<14;i++){ const x = rnd(-X+1,X-1), z = rnd(-Z+1,Z-1); let s = -hyp(x-p.pos.x,z-p.pos.z)*0.32; for(let k=0;k<6;k++){ const u = (k+1)/6, f = this.feld[klemm(Math.floor((p.pos.z+(z-p.pos.z)*u+Z)/C),0,NZ-1)*NX+klemm(Math.floor((p.pos.x+(x-p.pos.x)*u+X)/C),0,NX-1)]; s += f===p.team+1 ? -0.6 : f===9 ? -3 : f ? 1.5 : 1; } for(const o of this.team(p.team)) if(o!==p) s += Math.min(4,hyp(o.pos.x-x,o.pos.z-z))*0.2; if(s>m){ m = s; b = { x, z }; } } A.z_ = b; A.b = Math.random()<L.lust; }
    let x = A.z_.x-p.pos.x, z = A.z_.z-p.pos.z; const d = hyp(x,z)||1; x /= d; z /= d; let sprung = false; for(const k of this.klotze) if(Math.abs(p.pos.x+x*1.3-k.x)<k.w/2+0.4 && Math.abs(p.pos.z+z*1.3-k.z)<k.d/2+0.4 && p.y<k.h-0.4){ if(k.h<1.6) sprung = true; else A.t = 0; }
    let ziel = null, akt = false; if(p.cd<=0 && A.b){ const g = this.team(1-p.team).find(o=>{ const e = hyp(o.pos.x-p.pos.x,o.pos.z-p.pos.z); return e<14 && e>3.5; }); if(g) A.wurf = { g, f:rnd(-1.4,1.4)*(0.3+L.fehler*2) }; else if(Math.random()<dt*0.7) A.wurf = { x, z, d:rnd(5,14) }; }
    if(A.wurf){ const w = A.wurf; if(w.g){ const u = w.g.pos.x+w.g.vel.x*0.6-p.pos.x, v = w.g.pos.z+w.g.vel.z*0.6-p.pos.z, e = hyp(u,v)||1; ziel = { x:u/e, z:v/e }; w.d = e+w.f; } else ziel = { x:w.x, z:w.z }; akt = !(p.lad>0) || p.lad<klemm((w.d-NAH)/(WEIT-NAH),0.02,0.99); if(!akt || p.stun>0 || !(p.lad>0) && p.cd>0) A.wurf = null; } return { x, z, sprung, ziel, aktion:akt };
  }
  optik(dt){
    this.weltTick(dt); if(this.neuTex){ this.neuTex = false; const d = this.tex.image.data; for(let i=0;i<this.feld.length;i++){ const f = this.feld[i]; d[i*4] = f===1 ? 255 : 0; d[i*4+1] = f===2 ? 255 : 0; d[i*4+3] = 255; } this.tex.needsUpdate = true; }
    const k = this.ki, t = this.t; this.kiste.visible = k.da; this.kiste.position.set(k.x,1.3+Math.sin(t*3)*0.12,k.z); this.kiste.rotation.y = t*1.6; for(const p of this.players){ if(p.leib) p.leib.scale.setScalar(p.rolle>0 ? 1.5+Math.sin(t*12)*0.1 : 1); if(p.rolle>0 && Math.random()<dt*24) this.effekt.funken({ x:p.pos.x, y:0.3, z:p.pos.z },TEAM[p.team].f,2,{ v:3, hoch:3, hell:1.1 }); }
    const me = this._me(); this._zielhilfe(me); if(me) this.koennen('b',this.phase==='play' ? me.lad>0 ? 'Weite: loslassen!' : 'Farbbombe (halten)' : null,me.lad>0 ? me.lad : 1-Math.max(0,me.cd)/2,'Linksklick',me.lad>0 ? '#ffd23f' : TEAM[me.team].f); this.uhr(this.phase==='play' ? ZEIT-this.spiel : null,ZEIT);
  }
  /** Zeigt für fliegende Bomben und für den eigenen Wurf beim Aufladen, was unter der Bahn liegt und wo es klatscht */
  _zielhilfe(me){
    const Q = this.zh, n = { ring:0, flaeche:0, punkt:0, bogen:0 }, t = this.t, set = (k,x,y,z,s,f)=>{ const m = Q[k]; if(n[k]>=m.instanceMatrix.count) return; m.setMatrixAt(n[k],_m.makeScale(s,s,s).setPosition(x,y,z)); m.setColorAt(n[k]++,_c.set(f)); }, bo = (x,z)=>Math.max(0,klotzBoden(this.klotze,x,z,99));
    const zeig = (b,f,eigen,ab=0)=>{ const y = bo(b.x,b.z)+0.05, s = 1+Math.sin(t*10)*0.04; set('ring',b.x,y+0.01,b.z,s,f); set('flaeche',b.x,y,b.z,1,f); b.l.forEach(([x,,z],i)=>{ if(i<ab || i%2) return; const l = 0.75+0.35*Math.sin(t*14-i*0.8); set('punkt',x,bo(x,z)+0.06,z,l,eigen ? '#ffffff' : f); }); if(eigen) b.l.forEach(([x,h,z],i)=>i%2 || set('bogen',x,h,z,1,f)); };
    if(this.phase==='play') for(const p of this.players) if(p.lad>0 && p.m.human!=null) zeig(this._bahn(this._abwurf(p,p.lad)),TEAM[p.team].f,true);
    for(const w of this.wuerfe){ const b = w.bahn ||= this._bahn(w); zeig(b,TEAM[w.p.team].f,false,Math.max(0,b.l.findIndex(q=>hyp(q[0]-b.l[0][0],q[2]-b.l[0][2])>=hyp(w.x-b.l[0][0],w.z-b.l[0][2])))); set('flaeche',w.x,bo(w.x,w.z)+0.07,w.z,0.24,'#20184a'); }
    for(const k in n){ const m = Q[k]; m.count = n[k]; m.visible = n[k]>0; m.instanceMatrix.needsUpdate = true; if(m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}
const _m = new THREE.Matrix4(), _c = new THREE.Color();
