// Minispiel „Raketenhagel“ (alle gegen alle, 2–8 Spieler): Feuerwerksraketen schlagen auf einer schwebenden Wabenbühne ein.
// Rote Kreise zeigen, wo es kracht. Jeder Treffer kostet ein Herz, und jeder Einschlag beschädigt die Waben: Nach drei Treffern fallen sie heraus.
// Eigene Mechanik: der Energieschild. Er schützt kurz rundherum und lädt dann lange nach. Wer ihn erst im letzten Moment zündet, wirft die Rakete auf den nächsten Gegner zurück.
import * as THREE from 'three';
import { Basis, klemm, hyp, winkel, weich, besteRichtung } from './basis.js';
import { V, rnd, pick, TAU, himmel, neonstadt, verkehr, scheinwerfer, zuschauer, tribuene, schild, licht, neon, stoff, klotz, teil, fuege, mat4, feuerwerk } from './kulisse.js';

export const INFO = {
  karten:['turbo','mond','eis','mini','kopf','flummi'],
  id:'raketen', name:'Raketenhagel', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Feuerwerksbühne über dem Hafen', akzent:'#ff5a6a', musik:'raketen',
  regeln:'Feuerwerksraketen schlagen ein. Raus aus den roten Kreisen! Jeder Treffer kostet eins von drei Herzen, und die Bühne geht kaputt. Dein Schild fängt Raketen ab, muss danach aber lange laden.',
  tempo:7, sprung:8, schwer:21, zoom:{ start:9, max:24 }, flug:{ r:27, h:15, blick:1 }, neigung:0.5, geist:{ text:'Mini-Rakete', cd:3, kreis:15, weit:16.5 }, tod:-8, staub:'#ffb0c0',
  tasten:{ d:'Schild', D:'SCHILD' }, rundenText:'Wer länger durchhält, bekommt mehr Punkte.',
  anleitung:[ { title:'Weg vom Rot', text:'Der Kreis füllt sich. Ist er voll, kracht die Rakete rein. Drei Herzen hast du.' }, { title:'Schild', text:'Linksklick: Der Schild hält eine Sekunde und lädt dann sechs Sekunden. Zündest du ihn erst im letzten Moment, fliegt die Rakete zu jemand anderem.' }, { title:'Die Bühne bröckelt', text:'Rot glühende Waben fallen beim nächsten Treffer heraus. Spring über die Löcher!' } ],
  css:`.mg.bs .rk-h{letter-spacing:1px;color:#ff6a7a;font-size:12px;font-style:normal}`,
};
const R = 12.6, W = 1.55, MAX = 60, SCHILD = 1.0, LADEN = 6, FENSTER = 0.34;   // Schild: Dauer, Abklingzeit, Zeitfenster für den Konter
const FARBEN = ['#ff4f6a','#ffc93c','#4fe3ff','#7cff9b','#b98bff','#ff8a4a'];

export class RocketRain extends Basis {
  constructor(o){ super(o, INFO); this.R = R; this.w = []; this.r = []; this.such = []; this.kap = []; this._welt(); }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#101a4a', 0.0024);
    this.himmel = himmel({ oben:'#050a2c', mitte:'#1a2370', glut:'#ff5a7a', unten:'#0a1038', glutH:9, sterne:1, wolken:'#6a5ad0', sonne:{ d:[-0.5,0.42,0.75], r:0.06, farbe:'#fff6e0', farbe2:'#d8d0ff', mond:true } }); s.add(this.himmel);
    this.L = licht(s, { oben:'#c8d4ff', unten:'#5a3aa0', hemi:1.4, sonne:'#dfe6ff', stark:2.4, bereich:18, von:[-10,28,14], gegen1:'#ff4f7a', gegen2:'#4fb4ff' });
    w.add(this.stadt = neonstadt({ farben:['#4f8aff','#ff4f8a','#ffc24a'], haus:['#0a1238','#1c1244'], dunst:'#1c2468' }), this.autos = verkehr({}), this.kegel = scheinwerfer([[0.6,'#ff5a6a'],[2.4,'#4fb4ff'],[4.2,'#ffc24a'],[5.6,'#ff5a6a']]), this.feuer = feuerwerk({}));
    // Wabenbühne
    const pos = []; for(let r=-8;r<=8;r++) for(let q=-8;q<=8;q++){ const x = W*1.732*(q+r/2), z = W*1.5*r; if(hyp(x,z)<R-0.4) pos.push([x,z]); } this.w = pos.map(([x,z],i)=>({ x, z, hp:3, y:0, vy:0, i, blink:0 }));
    const h = new THREE.CylinderGeometry(W*0.965,W*0.86,0.62,6); h.translate(0,-0.31,0); this.wabe = new THREE.InstancedMesh(h, new THREE.MeshStandardMaterial({ roughness:0.36, metalness:0.3 }), pos.length); this.wabe.receiveShadow = this.wabe.castShadow = true;
    const k = new THREE.RingGeometry(W*0.84,W*0.93,6,1); k.rotateX(-Math.PI/2); k.rotateY(Math.PI/6); this.kante = new THREE.InstancedMesh(k, new THREE.MeshBasicMaterial(), pos.length); for(const m of [this.wabe,this.kante]){ m.frustumCulled = false; m.setColorAt(0,new THREE.Color()); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.buehne.add(m); }
    // Träger darunter: Ring mit Speichen und Triebwerken
    const T = [], G = []; T.push(teil(new THREE.TorusGeometry(R+1.1,0.5,12,72).rotateX(Math.PI/2), '#c9cff5', mat4(0,-1.7,0))); G.push(teil(new THREE.TorusGeometry(R+1.1,0.12,8,90).rotateX(Math.PI/2), '#ff5a6a', mat4(0,-1.16,0), 2.2)); for(let i=0;i<8;i++){ const a = i*Math.PI/4; T.push(teil(klotz(0.8,3.4,0.8,0.2), '#e8eaff', mat4(Math.cos(a)*(R+1.1),-3.0,Math.sin(a)*(R+1.1), 0,-a,0)), teil(new THREE.CylinderGeometry(0.55,0.9,1.2,18), '#30386e', mat4(Math.cos(a)*(R+1.1),-3.5,Math.sin(a)*(R+1.1)))); G.push(teil(new THREE.CylinderGeometry(0.62,0.4,0.3,18), '#4fb4ff', mat4(Math.cos(a)*(R+1.1),-4.15,Math.sin(a)*(R+1.1)), 2.4)); }
    const lm = this._leib = stoff('#ffffff',{ vertexColors:true }), gm = this._glut = new THREE.MeshBasicMaterial({ vertexColors:true }); const tr = new THREE.Mesh(fuege(T),lm); tr.castShadow = true; w.add(tr, new THREE.Mesh(fuege(G),gm));
    const tb = tribuene({ r:R+7, stufen:3, y:-2.4, bogen:[[0.15,1.42],[1.72,2.99],[3.29,4.56],[4.86,6.13]], farbe:'#2a2f7a', licht:'#ff5a6a' }); this.fans = zuschauer(tb.orte); w.add(tb.netz,this.fans); this.jubel = j=>this.fans.userData.jubel(j);
    // Große Raketenrampen am Rand
    for(let i=0;i<4;i++){ const a = i*Math.PI/2+0.02, x = Math.cos(a)*(R+7.5), z = Math.sin(a)*(R+7.5), f = FARBEN[i], g = new THREE.Mesh(fuege([teil(new THREE.CylinderGeometry(1.0,1.0,5,24), f, mat4(0,2.5,0)), teil(new THREE.ConeGeometry(1.35,2.2,24), '#ffffff', mat4(0,6.1,0)), teil(new THREE.CylinderGeometry(1.03,1.03,0.5,24), '#ffffff', mat4(0,3.4,0)), teil(new THREE.CylinderGeometry(1.03,1.03,0.5,24), '#ffffff', mat4(0,1.6,0)), ...[0,1,2,3].map(j=>teil(klotz(0.16,1.9,1.1,0.05), '#ffffff', mat4(Math.cos(j*1.571)*1.3,-0.2,Math.sin(j*1.571)*1.3, 0,-j*1.571+1.571,0))), teil(new THREE.CylinderGeometry(2.0,2.4,0.6,28), '#30386e', mat4(0,-0.6,0))]),lm); g.position.set(x,-1.4,z); g.castShadow = true; w.add(g); (this.deko ||= []).push(g); }
    this.tafeln = [0,1,2,3].map(i=>{ const a = i*Math.PI/2+Math.PI/4, m = schild(6,1.9,'RAKETENHAGEL','#ff6a7a',{ klein:'Bühne frei' }); m.position.set(Math.cos(a)*(R+13),6.4,Math.sin(a)*(R+13)); m.rotation.y = Math.atan2(-Math.cos(a),-Math.sin(a)); w.add(m); return m; });
    // Raketen, Warnkreise, Konterbogen, Kapseln
    const rg = fuege([teil(new THREE.CylinderGeometry(0.26,0.26,1.3,14), '#ffffff', mat4(0,0,0)), teil(new THREE.ConeGeometry(0.38,0.7,14), '#fff1c4', mat4(0,-0.98,0, Math.PI,0,0)), teil(new THREE.CylinderGeometry(0.275,0.275,0.2,14), '#3a2a5a', mat4(0,0.3,0)), ...[0,1,2].map(j=>teil(new THREE.BoxGeometry(0.06,0.5,0.4), '#ffffff', mat4(Math.cos(j*2.094)*0.32,0.55,Math.sin(j*2.094)*0.32, 0,-j*2.094+1.571,0)))]);
    this.rak = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.3, emissive:'#ffffff', emissiveIntensity:0.12 }), MAX); this.rak.castShadow = true; const q = new THREE.PlaneGeometry(2,2); q.rotateX(-Math.PI/2); q.setAttribute('u', new THREE.InstancedBufferAttribute(new Float32Array(MAX*2),2));
    this.ziel = new THREE.InstancedMesh(q, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ uT:{ value:0 } }, vertexShader:'attribute vec2 u; varying vec2 v; varying vec2 vU; void main(){ v=uv*2.-1.; vU=u; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader:'varying vec2 v; varying vec2 vU; uniform float uT; void main(){ float l=length(v), k=vU.x; float r=smoothstep(.90,.93,l)*smoothstep(1.,.97,l), f=smoothstep(k+.02,k-.02,l)*step(l,.92), x=smoothstep(.05,.03,min(abs(v.x),abs(v.y)))*step(.72,l)*step(l,1.); float nah=smoothstep(.55,1.,k); vec3 c=mix(vec3(.95,.14,.30),vec3(1.,.75,.2),max(vU.y,nah*.55)); float a=max(max(r,x)*(.85+.15*sin(uT*30.)),f*(.22+.5*nah)); a*=mix(.62,1.,smoothstep(.15,.6,k)); gl_FragColor=vec4(c*(1.+r*.7+nah*.5),a*step(l,1.)); }' }), MAX);
    for(const m of [this.rak,this.ziel]){ m.frustumCulled = false; m.count = 0; m.setColorAt(0,new THREE.Color()); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.buehne.add(m); } this.ziel.renderOrder = 2;
    // Schild: Kugel aus Sechsecken in Spielerfarbe. uA Stärke, uK Konterfenster, uW Zeit seit dem letzten Treffer, uZ woher er kam
    const kg = new THREE.IcosahedronGeometry(1.75,12); this.bogen = Array.from({ length:8 },()=>{ const m = new THREE.Mesh(kg, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, uniforms:{ uA:{ value:0 }, uK:{ value:0 }, uW:{ value:9 }, uT:{ value:0 }, uZ:{ value:new THREE.Vector3(0,0,1) }, uF:{ value:new THREE.Color() } },
      vertexShader:'varying vec3 vN; varying vec3 vP; varying vec3 vB; void main(){ vP=normalize(position); vec4 m=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vB=normalize(-m.xyz); gl_Position=projectionMatrix*m; }',
      fragmentShader:`varying vec3 vN; varying vec3 vP; varying vec3 vB; uniform float uA,uK,uW,uT; uniform vec3 uZ,uF;
        float hex(vec2 p){ const vec2 s=vec2(1.,1.732); vec2 a=mod(p,s)-s*.5, b=mod(p-s*.5,s)-s*.5, g=dot(a,a)<dot(b,b)?a:b; g=abs(g); return .5-max(dot(g,vec2(.5,.866)),g.x); }
        void main(){ vec3 n=abs(vP); vec2 q=n.y>.72?vP.xz*3.4:vec2(atan(vP.x,vP.z)*3.183,vP.y*3.6); float k=1.-smoothstep(.02,.075,hex(q)), rand=pow(1.-abs(dot(vN,vB)),2.2), w=acos(clamp(dot(vP,uZ),-1.,1.)), ring=smoothstep(.45,0.,abs(w-uW*7.))*exp(-uW*3.);
          vec3 c=mix(uF,vec3(1.),uK*.65+ring*.7); float a=(rand*.75+k*(.20+.25*rand)+.05+.10*uK+ring*(.35+.5*k))*uA; a*=.9+.1*sin(uT*14.+vP.y*6.); gl_FragColor=vec4(c*(1.1+ring+uK*.5),clamp(a,0.,.92)); }` })); m.visible = false; this.buehne.add(m); return m; });
    this.fad = Array.from({ length:4 },()=>{ const m = new THREE.Mesh(new THREE.TorusGeometry(0.95,0.09,8,40), neon('#ff3f5a',2.4)); for(let i=0;i<4;i++){ const b = new THREE.Mesh(new THREE.BoxGeometry(0.1,0.6,0.1), m.material); b.position.set(Math.sin(i*1.571)*0.95,Math.cos(i*1.571)*0.95,0); b.rotation.z = -i*1.571; m.add(b); } m.visible = false; this.buehne.add(m); return m; });
    const hz = new THREE.Shape(); hz.moveTo(0,-0.6); hz.bezierCurveTo(-0.9,0,-0.6,0.75,0,0.32); hz.bezierCurveTo(0.6,0.75,0.9,0,0,-0.6); this.herzG = new THREE.ExtrudeGeometry(hz,{ depth:0.24, bevelEnabled:true, bevelSize:0.09, bevelThickness:0.09, bevelSegments:4 }); this.herzG.center(); this.herzM = stoff('#ff3f6a',{ emissive:'#ff2a5a', emissiveIntensity:0.8, roughness:0.2 });
    this.herz = Array.from({ length:3 },()=>{ const o = new THREE.Mesh(this.herzG,this.herzM), f = new THREE.Mesh(new THREE.SphereGeometry(1.0,18,8,0,TAU,0,1.3), stoff('#ffffff',{ side:THREE.DoubleSide, emissive:'#ff9ab0', emissiveIntensity:0.4 })); f.position.y = 1.5; o.add(f); o.userData.f = f; o.castShadow = true; o.visible = false; this.buehne.add(o); return o; });
  }

  // ----- Runde -----
  statistik(){ return { konter:0, block:0, treffer:0, sek:0 }; }
  auszeichnungen(){ return [ { title:'Konterkönig', stat:'konter', min:1, text:v=>`${v} Raketen zurückgeschlagen` }, { title:'Schutzengel', stat:'block', min:2, text:v=>`${v} Raketen mit dem Schild abgefangen` }, { title:'Zielscheibe', stat:'treffer', min:2, text:v=>`${v}× getroffen` }, { title:'Dauerläufer', stat:'sek', min:20, text:v=>`${Math.round(v)} s überlebt` } ]; }
  aufbau(){ for(const w of this.w) Object.assign(w,{ hp:3, y:0, vy:0, blink:0 }); this.r = []; this.such = []; this.kap = []; this.naechste = 0.6; this.suchT = 9; this.herzT = 14; this.muster = ''; this.wv = 0; this._neuFarbe = true; }
  platz(i,n){ const a = this.dreh+i/n*TAU; return { x:Math.cos(a)*7, z:Math.sin(a)*7 }; }
  bereitgestellt(){ this.players.forEach(p=>{ p.hz = 3; p.kcd = 0; p.kon = 0; p.welle = 9; p.wart = 0; p.hEl = document.createElement('em'); p.hEl.className = 'rk-h'; p.chip.insertBefore(p.hEl,p.pkt); this._herzen(p); }); }
  _herzen(p){ if(p.hEl) p.hEl.textContent = '♥'.repeat(Math.max(0,p.hz)); }
  _wabe(x,z){ let b = null, d = 1e9; const r = Math.round(z/(W*1.5)); for(let k=r-1;k<=r+1;k++){ const q = Math.round(x/(W*1.732)-k/2), X = W*1.732*(q+k/2), Z = W*1.5*k, e = (x-X)*(x-X)+(z-Z)*(z-Z); if(e<d){ d = e; b = [X,Z]; } } if(!b) return null; this._karte ||= new Map(this.w.map(w=>[Math.round(w.x*10)+'/'+Math.round(w.z*10),w])); return this._karte.get(Math.round(b[0]*10)+'/'+Math.round(b[1]*10)) || null; }
  boden(x,z){ const w = this._wabe(x,z); if(w && w.hp>0) return 0; for(const [a,b] of [[0.32,0],[-0.32,0],[0,0.32],[0,-0.32]]){ const o = this._wabe(x+a,z+b); if(o && o.hp>0) return 0; } return -Infinity; }
  statusText(me){ const n = this.w.filter(w=>w.hp>0).length, s = `Noch ${this.lebende().length} im Spiel`; return this.such.some(q=>q.p===me && me?.alive) ? ['Eine Rakete jagt dich!',true] : this.muster ? `${s} · ${this.muster}` : `${s} · ${Math.round(n/this.w.length*100)} % Bühne`; }
  spannung(){ return klemm(this.spiel/55,0,1); }

  // ----- Raketen -----
  _rakete(x,z,T=1.6,rad=2.1,o={}){ if(this.r.length>=MAX-4) return; const d = hyp(x,z); if(d>R-0.5){ x *= (R-0.5)/d; z *= (R-0.5)/d; } const a = rnd(0,TAU); this.r.push({ x, z, t:0, T, rad, f:(this._fi = ((this._fi||0)+1)%6), nx:Math.cos(a)*rnd(1,5), nz:Math.sin(a)*rnd(1,5), ...o }); }
  _welle(){
    const S = this.spiel, k = klemm(S/60,0,1), T = 1.75-k*0.6, l = this.lebende(), a = rnd(0,TAU); this.wv++; this.muster = '';
    const w = this.wv%4===0 ? pick(S>16 ? ['ring','linie','spirale','kreuz','mitte'] : ['linie','ring']) : 'ziel';
    if(w==='ziel'){ for(const p of l) if(Math.random()<0.6+k*0.3) this._rakete(p.pos.x+p.vel.x*rnd(0,0.9)+rnd(-1,1),p.pos.z+p.vel.z*rnd(0,0.9)+rnd(-1,1),T); for(let i=0;i<1+k*4;i++){ const q = Math.sqrt(Math.random())*R, b = rnd(0,TAU); this._rakete(Math.cos(b)*q,Math.sin(b)*q,T+rnd(0,0.4),rnd(1.8,2.5)); } return 1.75-k*0.75; }
    this.klang.alarm();
    if(w==='ring'){ this.muster = 'Feuerkreis: ab in die Mitte!'; const r = 8.6; for(let i=0;i<14;i++) this._rakete(Math.cos(a+i/14*TAU)*r,Math.sin(a+i/14*TAU)*r,T+0.5,2.3); for(let i=0;i<8;i++) this._rakete(Math.cos(a+i/8*TAU)*(R-1),Math.sin(a+i/8*TAU)*(R-1),T+0.5,1.8); return 2.6; }
    if(w==='mitte'){ this.muster = 'Volltreffer: raus aus der Mitte!'; this._rakete(0,0,T+0.8,5.6,{ dick:1 }); return 2.7; }
    if(w==='linie'){ this.muster = 'Sturmreihe'; const c = Math.cos(a), s = Math.sin(a), luecke = (Math.random()*5)|0; for(let i=-4;i<=4;i++) for(let j=-2;j<=2;j++) if(j+2!==luecke) this._rakete(c*i*2.7-s*j*4.4,s*i*2.7+c*j*4.4,T+0.25+(i+4)*0.17,1.95); return 3.0; }
    if(w==='kreuz'){ this.muster = 'Kreuzfeuer'; for(let i=-4;i<=4;i++) for(const q of [0,1]) if(i||!q) this._rakete(Math.cos(a+q*Math.PI/2)*i*2.8,Math.sin(a+q*Math.PI/2)*i*2.8,T+0.35+Math.abs(i)*0.1,2.1); return 2.4; }
    this.muster = 'Spirale'; const dr = pick([-1,1]); for(let i=0;i<22;i++){ const r = 1.5+i*0.5; this._rakete(Math.cos(a+dr*i*0.62)*r,Math.sin(a+dr*i*0.62)*r,T+0.2+i*0.11,2.0); } return 3.4;
  }
  _suche(p, von){ if(this.such.length>=4) return; const a = von ? Math.atan2(von.z,von.x) : rnd(0,TAU); this.such.push({ p, x:von ? von.x : Math.cos(a)*18, z:von ? von.z : Math.sin(a)*18, y:von ? 1.4 : 9, a:von ? Math.atan2(p.pos.x-von.x,p.pos.z-von.z) : Math.atan2(-Math.cos(a),-Math.sin(a)), v:von ? 11 : 7.2+this.spiel*0.03, t:0, f:0, k:von ? 1 : 0, von:von?.p }); if(p.m.human===0) this.klang.alarm(); }
  _einschlag(x,z,rad,o={}){
    const f = FARBEN[o.f||0], P = { x, y:0.2, z }; this.klang.knall(o.dick ? 1.1 : 0.55); this.effekt.blitz({ x, y:1, z },f,rad*2.6); this.effekt.funken(P,[f,'#ffffff',FARBEN[((o.f||0)+2)%6]],o.dick ? 60 : 16,{ v:rad*3.4, hoch:rad*3.2, gross:0.15, leben:0.9 }); this.effekt.hauch(P,'#ffb890',o.dick ? 16 : 5,{ gross:rad*0.7, v:rad*1.4, hoch:1.6, leben:0.7, a:0.5 }); this.effekt.welle(P,f,rad*1.25,0.4); this.ruettel(o.dick ? 0.9 : 0.35,{ pos:{ x, z } });
    if(!o.sanft) for(const w of this.w) if(w.hp>0 && hyp(w.x-x,w.z-z)<rad*(o.dick ? 0.62 : 0.56)){ w.hp--; if(w.hp<=0){ w.vy = 0; this.effekt.staub({ x:w.x, y:0, z:w.z },'#ffb0a0',2,1.4); } }
    for(const p of this.players){ if(!p.alive || p.faellt || p.y>2.4) continue; const dx = p.pos.x-x, dz = p.pos.z-z, d = hyp(dx,dz); if(d>rad*1.45) continue; if(p.kon>0 || p.schild>0){ this._block(p,x,z,d<rad+0.1); continue; } const l = d>0.05 ? 1/d : 0; if(d<rad+0.1 && p.schutz<=0 && !o.sanft){ p.schutz = 1.5; p.hz--; p.stats.treffer++; this._herzen(p); this.effekt.funken({ x:p.pos.x, y:1.6, z:p.pos.z },'#ff4f7a',12); if(o.von){ p.von = o.von; p.vonT = 4; } if(p.m.human!=null){ this.zahl({ x:p.pos.x, y:p.y+2.6, z:p.pos.z },'−♥','#ff5a7a'); this.ruettel(0.9); } this.klang.schlecht(); if(p.hz<=0){ this.stoss(p,dx*l*9,dz*l*9,8,1); this.raus(p,'rakete'); continue; } this.stoss(p,dx*l*9,dz*l*9,6.5,0.45); } else this.stoss(p,dx*l*(o.sanft ? 7 : 5),dz*l*(o.sanft ? 7 : 5),3.5,0.22); if(o.von && o.sanft){ p.von = o.von; p.vonT = 3; } }
  }
  /** Der Schild fängt einen Einschlag ab */
  _block(p,x,z,voll){ p.welle = 0; p.wx = x-p.pos.x; p.wz = z-p.pos.z; if(!voll) return; p.stats.block++; this.klang.ton(520,0.3,{ art:'sine', vol:0.14, zu:0.5 }); this.klang.treffer(0.6); this.effekt.welle({ x:p.pos.x, y:p.y+0.1, z:p.pos.z },p.m.color,2.8); if(p.m.human!=null){ this.zahl({ x:p.pos.x, y:p.y+2.8, z:p.pos.z },'Geblockt','#8ff0ff'); this.ruettel(0.3); } }
  rausText(p,g,k){ return [k ? `${k.m.name} holt ${p.m.name} mit einer Rakete` : g==='sturz' ? `${p.m.name} ist durchs Loch gefallen` : `${p.m.name} hat keine Herzen mehr`, g==='sturz' ? 'Abgestürzt!' : 'Getroffen!']; }
  regie(dt){
    this.naechste -= dt; if(this.naechste<=0) this.naechste = this._welle(); const S = this.spiel;
    this.suchT -= dt; if(this.suchT<=0){ this.suchT = Math.max(4.5,11-S*0.09); const l = this.lebende(); if(l.length) this._suche(pick(l)); }
    this.herzT -= dt; if(this.herzT<=0){ this.herzT = rnd(15,22); const l = this.w.filter(w=>w.hp>0); if(l.length && this.kap.length<3){ const w = pick(l); this.kap.push({ x:w.x, z:w.z, y:13, t:0 }); } }
    for(const p of this.players){ p.welle += dt; if(p.kcd>0){ p.kcd -= dt; if(p.kcd<=0 && p.m.human===0) this.klang.ton(880,0.14,{ art:'sine', vol:0.08 }); } p.kon -= dt; if(p.alive){ p.stats.sek += dt; if(p.kon>SCHILD-FENSTER) this._konter(p); } }
    for(let i=this.r.length-1;i>=0;i--){ const r = this.r[i]; r.t += dt; if(r.t>=r.T){ this.r.splice(i,1); this._einschlag(r.x,r.z,r.rad,r); } }
    for(let i=this.such.length-1;i>=0;i--){ const q = this.such[i]; q.t += dt; if(!q.p.alive){ const l = this.lebende().filter(o=>o!==q.von); if(l.length) q.p = pick(l); else { this.such.splice(i,1); continue; } } const dx = q.p.pos.x-q.x, dz = q.p.pos.z-q.z, d = hyp(dx,dz), dr = winkel(Math.atan2(dx,dz)-q.a), m = (q.k ? 3.4 : 2.0)*dt; q.a += klemm(dr,-m,m); q.x += Math.sin(q.a)*q.v*dt; q.z += Math.cos(q.a)*q.v*dt; q.y += ((d<9 ? 1.1 : 3)-q.y)*Math.min(1,dt*2.5);
      if(d<1.0 && Math.abs(q.p.y+0.9-q.y)<1.7 || q.t>(q.k ? 3.2 : 6)){ this.such.splice(i,1); this._einschlag(q.x,q.z,2.2,{ f:q.k ? 2 : 0, von:q.von }); } }
    for(let i=this.kap.length-1;i>=0;i--){ const k = this.kap[i]; k.t += dt; k.y = Math.max(1.1,k.y-dt*3.6); let weg = k.t>13; if(k.y<2.4) for(const p of this.players) if(p.alive && hyp(p.pos.x-k.x,p.pos.z-k.z)<1.2){ weg = true; if(p.hz<3) p.hz++; else p.schild = 5; this._herzen(p); this.klang.gut(); this.effekt.ausbruch({ x:k.x, y:0.4, z:k.z },'#ff5a8a',0.8); if(p.m.human!=null) this.zahl({ x:k.x, y:2.6, z:k.z },'+♥','#ff8ab0'); break; } if(weg) this.kap.splice(i,1); }
  }
  immer(dt){ for(const w of this.w) if(w.hp<=0 && w.y>-40){ w.vy -= 16*dt; w.y += w.vy*dt; } if(this.phase==='end'){ this.r = []; this.such = []; } }
  aktion(p){ if(p.kcd>0) return false; p.kcd = LADEN; p.kon = SCHILD; p.welle = 9; p.armT = 0.3; this.klang.wusch(); this.klang.ton(300,0.3,{ art:'sine', vol:0.12, zu:2 }); this._konter(p); }
  _konter(p){
    const ziel = ()=>{ let b = null, bd = 1e9; for(const o of this.lebende()) if(o!==p){ const d = hyp(o.pos.x-p.pos.x,o.pos.z-p.pos.z)*(1-0.4*Math.cos(winkel(Math.atan2(o.pos.x-p.pos.x,o.pos.z-p.pos.z)-p.face))); if(d<bd){ bd = d; b = o; } } return b; };
    let i = this.such.findIndex(q=>q.von!==p && hyp(q.x-p.pos.x,q.z-p.pos.z)<2.7 && q.y<3.2), e = null; if(i>=0){ e = this.such[i]; this.such.splice(i,1); } else { i = this.r.findIndex(r=>r.T-r.t<0.32 && hyp(r.x-p.pos.x,r.z-p.pos.z)<Math.min(2.6,r.rad+0.2)); if(i<0) return; e = this.r[i]; this.r.splice(i,1); }
    p.welle = 0; p.wx = e.x-p.pos.x; p.wz = e.z-p.pos.z; p.schutz = Math.max(p.schutz,0.6); p.stats.konter++; const o = ziel(); if(o) this._suche(o,{ x:p.pos.x+Math.sin(p.face)*1.2, z:p.pos.z+Math.cos(p.face)*1.2, p }); this.klang.gut(); this.klang.treffer(1); this.effekt.ausbruch({ x:p.pos.x, y:0.6, z:p.pos.z },'#8ff0ff',1); if(p.m.human!=null){ this.banner('Konter!',o ? `Rakete jagt ${o.m.name}` : '',900,'#8ff0ff'); this.ruettel(0.5); } this.emotes?.bot(p,3,0.4);
  }
  geistTat(p,z){ this.r.push({ x:z.x, z:z.z, t:0, T:1.0, rad:1.9, f:2, nx:p.pos.x-z.x, nz:p.pos.z-z.z, sanft:1, von:p }); this.klang.wusch(); }

  // ----- Bots -----
  _gefahr(x,z,e){ let s = 0; for(const r of this.r){ const rest = r.T-r.t; if(rest>1.5+e || r.sanft) continue; const d = hyp(x-r.x,z-r.z); if(d<r.rad+0.6) s += (r.rad+0.7-d)*(2.2-Math.min(1.5,rest)); } for(const q of this.such){ const d = hyp(x-q.x,z-q.z); if(d<3.4) s += (3.4-d)*0.8; } return s; }
  bot(p,dt){
    const ai = p.ai, L = this.level; ai.t -= dt; let akt = false;
    if(p.kcd<=0){ const nah = this.such.some(q=>q.von!==p && hyp(q.x-p.pos.x,q.z-p.pos.z)<2.5) || this.r.some(r=>r.T-r.t<0.26 && hyp(r.x-p.pos.x,r.z-p.pos.z)<r.rad); if(nah){ ai.kw ??= Math.random()<L.reflex*0.55; akt = ai.kw; } else ai.kw = undefined; }
    if(ai.t<=0){ ai.t = L.denk*rnd(0.6,1.1); const g0 = this._gefahr(p.pos.x,p.pos.z,0.2); let k = null, kd = 7; for(const c of this.kap){ const d = hyp(c.x-p.pos.x,c.z-p.pos.z); if(d<kd && c.y<6){ kd = d; k = c; } } ai.w = (ai.w||0)-1; if(ai.w<=0){ ai.w = 4+Math.random()*6; const l = this.w.filter(w=>w.hp>0 && hyp(w.x,w.z)<9); const q = l.length ? pick(l) : { x:0, z:0 }; ai.gx = q.x; ai.gz = q.z; }
      const gx = (k ? k.x : ai.gx)-p.pos.x, gz = (k ? k.z : ai.gz)-p.pos.z, gl = hyp(gx,gz)||1; let spr = false;
      const w = besteRichtung((x,z,i)=>{ let s = i<0 ? (gl<1 ? 0.6 : 0) : (x*gx+z*gz)/gl*(k ? 0.9 : 0.35); for(const e of [1.2,2.6]) s -= this._gefahr(p.pos.x+x*e,p.pos.z+z*e,e/7)*(1-L.fehler*0.6)*(e<2 ? 0.8 : 1); const a = this.boden(p.pos.x+x*1.1,p.pos.z+z*1.1)>-1, b = this.boden(p.pos.x+x*2.4,p.pos.z+z*2.4)>-1, c = this.boden(p.pos.x+x*3.8,p.pos.z+z*3.8)>-1; if(!a && !b && !c) s -= 40; else if(!a || !b) s -= c ? 1.6 : 9; return s; });
      ai.x = w.x; ai.z = w.z; }
    let spr = false; if(p.am && hyp(ai.x,ai.z)>0.3 && this.boden(p.pos.x+ai.x*0.75,p.pos.z+ai.z*0.75)<-1){ if(this.boden(p.pos.x+ai.x*4,p.pos.z+ai.z*4)>-1 || this.boden(p.pos.x+ai.x*3,p.pos.z+ai.z*3)>-1) spr = true; else { ai.t = 0; return { x:-ai.x, z:-ai.z, aktion:akt }; } }
    return { x:ai.x, z:ai.z, sprung:spr, aktion:akt };
  }

  // ----- Anzeige -----
  optik(dt){
    const t = this.t, M = this._M ||= new THREE.Matrix4(), Q = this._Q ||= new THREE.Quaternion(), E = this._E ||= new THREE.Euler(), P = this._P ||= V(), S = this._S ||= V(), c = this._c ||= new THREE.Color(), hoch = this._h ||= V(0,1,0), D = this._D ||= V();
    for(const w of this.w){ const da = w.hp===1, ri = w.hp===2, wackel = da ? Math.sin(t*22+w.i)*0.015 : 0, s = w.hp>0 ? 1 : klemm(1+w.y/30,0.01,1); E.set(w.hp<=0 ? w.y*0.06 : wackel,0,w.hp<=0 ? w.y*0.05 : wackel); M.compose(P.set(w.x,w.y,w.z),Q.setFromEuler(E),S.setScalar(s)); this.wabe.setMatrixAt(w.i,M); P.y += 0.012; M.compose(P,Q,S); this.kante.setMatrixAt(w.i,M); const r = hyp(w.x,w.z); this.wabe.setColorAt(w.i,c.set(da ? '#8a2a3a' : ri ? '#6a4398' : (w.i%3===0 ? '#4a55c0' : w.i%3===1 ? '#3f49ae' : '#5560d0'))); c.set(da ? '#ff4a3a' : ri ? '#ffb04a' : r>9 ? '#ff5fa2' : '#5a8aff').multiplyScalar(da ? 1.5+Math.sin(t*9+w.i)*0.6 : 0.8+0.5*Math.max(0,Math.sin(t*2-r*0.6))); this.kante.setColorAt(w.i,c); }
    for(const m of [this.wabe,this.kante]){ m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    let n = 0, z = 0; const U = this.ziel.geometry.attributes.u; for(const r of this.r){ const u = r.t/r.T, v = (1-u)*r.T*17, k = r.dick ? 3.2 : r.sanft ? 0.6 : 1; U.setXY(z,u,r.sanft ? 1 : 0); this.ziel.setMatrixAt(z++,M.compose(P.set(r.x,0.05,r.z),Q.identity(),S.setScalar(r.rad))); D.set(r.nx*0.2,4,r.nz*0.2).normalize(); P.set(r.x+D.x*v,D.y*v+0.6,r.z+D.z*v); if(P.y<34){ this.rak.setMatrixAt(n,M.compose(P,Q.setFromUnitVectors(hoch,D),S.setScalar(k*1.25))); this.rak.setColorAt(n++,c.set(FARBEN[r.f])); if(Math.random()<dt*28) this.effekt.hauch({ x:P.x+D.x*1.2*k, y:P.y+D.y*1.2*k, z:P.z+D.z*1.2*k },'#ffc060',1,{ gross:0.55*k, add:1, leben:0.35, v:0.4 }); } }
    this.such.forEach(q=>{ D.set(-Math.sin(q.a),0,-Math.cos(q.a)); this.rak.setMatrixAt(n,M.compose(P.set(q.x,q.y,q.z),Q.setFromUnitVectors(hoch,D),S.setScalar(1.5))); this.rak.setColorAt(n++,c.set(q.k ? '#8ff0ff' : '#ff3f5a')); if(Math.random()<dt*55) this.effekt.hauch({ x:q.x+D.x*1.4, y:q.y, z:q.z+D.z*1.4 },q.k ? '#8ff0ff' : '#ff7a4a',1,{ gross:0.8, add:1, leben:0.5, v:0.3 }); });
    this.fad.forEach((m,i)=>{ const q = this.such[i]; m.visible = !!q && q.p.alive; if(m.visible){ m.position.set(q.p.pos.x,q.p.y+1.3,q.p.pos.z); if(this._cam) m.quaternion.copy(this._cam.quaternion); m.scale.setScalar(1.5+Math.sin(t*9)*0.12); } });
    this.rak.count = n; this.ziel.count = z; this.rak.instanceMatrix.needsUpdate = this.ziel.instanceMatrix.needsUpdate = U.needsUpdate = true; this.rak.instanceColor.needsUpdate = true; this.ziel.material.uniforms.uT.value = t;
    this.players.forEach((p,i)=>{ const b = this.bogen[i], u = b.material.uniforms, k = p.kon>0, ziel = k || p.schild>0 ? 1 : 0, alt = SCHILD-p.kon; u.uA.value += (ziel-u.uA.value)*Math.min(1,dt*(k ? 30 : 10)); b.visible = u.uA.value>0.02 && p.alive; if(b.visible){ const auf = k ? weich(alt/0.12) : 1, eng = p.duckV>0.5 ? 0.85 : 1; b.position.set(p.pos.x,p.y+1.1*(p.gross||1),p.pos.z); b.scale.setScalar((p.gross||1)*eng*(0.55+0.45*auf+(k ? 0.12*Math.sin(Math.PI*klemm(alt/0.24,0,1)) : 0)+(p.welle<0.2 ? 0.07*Math.sin(p.welle/0.2*Math.PI) : 0))); u.uK.value += ((k && alt<FENSTER ? 1 : 0)-u.uK.value)*Math.min(1,dt*22); u.uW.value = p.welle; u.uT.value = t; u.uF.value.set(p.m.color).lerp(this._sf ||= new THREE.Color('#7fe8ff'),0.45); if(p.welle<0.05) u.uZ.value.set(p.wx||0,0.9,p.wz||0.1).normalize(); } });
    this.herz.forEach((o,i)=>{ const k = this.kap[i]; o.visible = !!k && (k.t<10 || Math.sin(t*16)>-0.2); if(k){ o.position.set(k.x,k.y+Math.sin(t*3)*0.1,k.z); o.rotation.y = t*2; o.userData.f.visible = k.y>1.3; } });
    this.himmel.material.uniforms.uT.value = this.stadt.material.uniforms.uT.value = this.autos.material.uniforms.uT.value = this.feuer.material.uniforms.uT.value = t; this.kegel.userData.tick(t); this.fans.userData.tick(t,dt); this.deko.forEach((g,i)=>{ g.position.y = -1.4+Math.sin(t*0.9+i)*0.2; });
    const l = this.lebende(); this.tafeln.forEach(m=>m.userData.set(this.muster && this.phase==='play' ? this.muster.split(':')[0] : 'RAKETENHAGEL','#ff6a7a',this.phase==='play' ? `Noch ${l.length} auf der Bühne` : 'Bühne frei'));
    const me = this._me(), an = me?.alive && this.phase==='play'; this.koennen('k',an ? (me.kcd>0 ? `Schild lädt ${Math.ceil(me.kcd)} s` : 'Schild') : null,1-Math.max(0,me?.kcd||0)/LADEN,'Klick'); if(an) this.koennen('h','♥'.repeat(me.hz)+'♡'.repeat(Math.max(0,3-me.hz)),me.hz/3,'','#ff4f7a'); else this.koennen('h',null);
    let g = 0; if(an) for(const r of this.r) if(!r.sanft && hyp(r.x-me.pos.x,r.z-me.pos.z)<r.rad+0.2) g = Math.max(g,r.t/r.T); this.rand(g*0.75);
  }
  rettung(){ const w = this.w.find(w=>w.hp>0) || { x:0, z:0 }; return { x:w.x, z:w.z, y:0 }; }
}
