// Minispiel „Russisch Roulette“ (alle gegen alle, 2–8 Spieler): Der Boden ist eine riesige Revolvertrommel mit sechs Kammern, draußen in der Neonwüste.
// Alle spielen gleichzeitig: Die Trommel dreht sich, ein paar Kammern sind geladen, jeder rennt in eine. Glasröhren zu, der Zeiger geht herum:
// Klick heißt Glück gehabt, Bumm heißt Abflug. Eigene Mechanik: Einmal je Durchgang darf man in die Kammer schauen, in der man steht. Das Ergebnis
// sieht nur man selbst, dass man geschaut hat, sehen alle. Bleiben, gehen oder bluffen? Die goldene Kammer bringt einen Extrapunkt, ist aber öfter geladen.
import * as THREE from 'three';
import { Basis, klemm, hyp, winkel, weich, zeitlupe } from './basis.js';
import { mische } from './netz.js';
import { V, rnd, pick, TAU, himmel, zuschauer, tribuene, schild, licht, neon, stoff, klotz, teil, fuege, mat4, leinwand, SCHRIFT } from './kulisse.js';

export const INFO = {
  id:'roulette', name:'Russisch Roulette', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Neonwüste', akzent:'#ff6a4a', musik:'roulette',
  regeln:'Ihr steht auf einer riesigen Revolvertrommel. Einige der sechs Kammern sind geladen. Renn in eine Kammer, bevor die Zeit abläuft. Klick heißt Glück, Bumm heißt Abflug.',
  tempo:7.6, sprung:7.6, schwer:21, zoom:{ start:9.5, max:24 }, flug:{ r:25, h:13, blick:0.5 }, neigung:0.5, tod:-14, keinFall:true, nachlauf:3, staub:'#ffd9a0',
  geist:{ text:'Wasserbombe', cd:4, kreis:10, weit:12, wucht:5 }, rundenText:'Wer länger übrig bleibt, bekommt mehr Punkte. Gold bringt je einen dazu.',
  tasten:{ d:'Schubsen', D:'SCHUBS', b:'Reinschauen', B:'SCHAUEN' },
  anleitung:[ { title:'Such dir eine Kammer', text:'Oben steht, wie viele geladen sind. In jede Kammer passen höchstens zwei.' }, { title:'Reinschauen', text:'Mit E siehst du einmal, ob deine Kammer geladen ist. Nur du siehst es, also bluff ruhig.' }, { title:'Gold', text:'Die goldene Kammer bringt einen Extrapunkt, ist aber doppelt so oft geladen.' } ],
  css:`.mg.bs .ro{position:absolute;left:50%;top:126px;transform:translateX(-50%);display:flex;align-items:center;gap:14px;padding:8px 20px 8px 10px;border-radius:20px;background:rgba(28,12,30,.86);border:2px solid rgba(255,190,110,.45);box-shadow:0 10px 34px rgba(10,2,24,.5)}
  .mg.bs .ro svg{width:74px;height:74px;flex:none} .mg.bs .ro b{display:block;font:900 clamp(18px,2.2vw,26px)/1.1 Unbounded,Rubik,sans-serif;color:#fff} .mg.bs .ro span{display:block;margin-top:3px;font-weight:600;font-size:14px;color:#ffd9b0} body .mg.bs.roulette .mg-banner{top:41%!important}
  @media(max-width:700px){.mg.bs .ro{top:172px;padding:6px 14px 6px 8px} .mg.bs .ro svg{width:54px;height:54px}}`,
};
const R = 10, RING = 6.1, KR = 1.95, RAND = 8.75, NABE = 1.95, K = 6, LADEN = 1.7, ZU = 0.8, SPAEH = 1, STOSS = 2.2;
const ROT = '#ff4a3a', GRUEN = '#5dff9a', GOLD = '#ffc94f', BLASS = '#ffe6c0';
const LADUNG = [2,3,3,4,4,5], ZEIT = [7.5,7,6.5,6,5.5,5];

export class Roulette extends Basis {
  constructor(o){ super(o, INFO); this.R = R; this.z = null; this.dw = 0; this.k = Array.from({ length:K },(_,i)=>({ i, x:0, z:0, scharf:false, gold:false, st:0 })); this._welt(); }
  mitte(){ return { x:0, y:0, z:0, r:R }; }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#5a2a5e', 0.0048);
    this.himmel = himmel({ oben:'#140a38', mitte:'#5a2470', glut:'#ff8a4a', unten:'#7a3a4a', glutH:5, sterne:1, wolken:'#c05a90', sonne:{ d:[-0.35,0.3,0.9], r:0.17, farbe:'#fff0cc', farbe2:'#ffb07a', mond:true } }); s.add(this.himmel);
    this.L = licht(s, { oben:'#ffd8d0', unten:'#7a3a50', hemi:1.35, sonne:'#ffe2b8', stark:2.6, bereich:15, von:[-10,26,12], gegen1:'#ff5f9a', gegen2:'#4fc8ff' });
    const M = stoff('#ffffff',{ vertexColors:true, metalness:0.1, roughness:0.6 }), G = new THREE.MeshBasicMaterial({ vertexColors:true }), T = [], N = [];
    // Wüste: Sand, Tafelberge, Kakteen
    const sand = leinwand(512,512,(g)=>{ g.fillStyle = '#d98a5a'; g.fillRect(0,0,512,512); for(let i=0;i<34;i++){ g.strokeStyle = i%2 ? 'rgba(255,200,150,.30)' : 'rgba(120,50,60,.22)'; g.lineWidth = 5; g.beginPath(); for(let x=0;x<=512;x+=16) g.lineTo(x,i*15.06+Math.sin(x/512*TAU*2+i*0.7)*5); g.stroke(); } }); sand.wrapS = sand.wrapT = THREE.RepeatWrapping; sand.repeat.set(26,26);
    const bo = new THREE.Mesh(new THREE.CircleGeometry(230,60), new THREE.MeshStandardMaterial({ map:sand, roughness:0.95 })); bo.rotation.x = -Math.PI/2; bo.position.y = -1.5; bo.receiveShadow = true; w.add(bo);
    for(let i=0;i<13;i++){ const a = i/13*TAU+0.2, r = 95+(i*37)%55, h = 16+(i*23)%26, b = 11+(i*17)%15, x = Math.cos(a)*r, z = Math.sin(a)*r, f = ['#b0506a','#a04468','#c0605e'][i%3]; T.push(teil(new THREE.CylinderGeometry(b*0.82,b*1.25,h,9),f,mat4(x,h/2-3,z,0,i,0)), teil(new THREE.CylinderGeometry(b*0.86,b*0.84,h*0.14,9),'#ffa07a',mat4(x,h*0.72-3,z,0,i,0)), teil(new THREE.CylinderGeometry(b*0.66,b*0.8,h*0.2,9),f,mat4(x,h*1.08-3,z,0,i,0))); }
    for(let i=0;i<26;i++){ const a = i*2.4, r = 27+(i*13)%38, x = Math.cos(a)*r, z = Math.sin(a)*r, g = 0.9+(i*7)%8/9; if(Math.abs(a%TAU-Math.PI/2)<0.35) continue; const kk = (px,py,h,rz=0)=>T.push(teil(new THREE.CapsuleGeometry(0.62*g,h*g,5,12),'#2f9a72',mat4(x+Math.cos(i)*px*g,-1.5+py*g,z+Math.sin(i)*px*g,0,-i,rz))); kk(0,2.2,4.2); kk(1.25,2.3,0.7,Math.PI/2); kk(1.8,3.2,1.3); kk(-1.2,3.1,0.6,Math.PI/2); kk(-1.7,3.9,1.1); T.push(teil(new THREE.SphereGeometry(0.42*g,10,8),'#ff5fa2',mat4(x,-1.5+5.0*g,z))); }
    // Saloon mit Leuchtschild, Wasserturm, Planwagen
    const sx = 0, sz = 30, holz = '#a8623a', dun = '#6a3444'; T.push(teil(klotz(24,9,9,0.3),holz,mat4(sx,-1.5,sz+4)), teil(klotz(27,5.6,0.8,0.2),'#c07a48',mat4(sx,6.4,sz-0.8)), teil(klotz(17,2.4,0.8,0.2),'#c07a48',mat4(sx,11.7,sz-0.8)), teil(klotz(28,0.5,5,0.15),dun,mat4(sx,3.6,sz-2.4)), teil(klotz(28,0.5,5,0.15),dun,mat4(sx,-1.5,sz-2.4)));
    for(let i=0;i<7;i++) T.push(teil(klotz(0.45,5,0.45,0.1),'#f0d8b8',mat4(sx-13+i*4.33,-1.3,sz-4.5))); for(let i=0;i<9;i++) T.push(teil(klotz(0.14,5.2,0.1,0.03),dun,mat4(sx-12+i*3,6.6,sz-1.24)));
    for(const x of [-8.5,-4.5,4.5,8.5]) N.push(teil(new THREE.PlaneGeometry(2.1,2.3),'#ffc870',mat4(sx+x,1.4,sz-0.56,0,Math.PI,0),1.5)); N.push(teil(new THREE.PlaneGeometry(3.4,3.6),'#ff9a4a',mat4(sx,0.7,sz-0.56,0,Math.PI,0),1.4)); for(const q of [-1,1]) T.push(teil(klotz(1.5,2,0.2,0.1),'#d3543a',mat4(sx+q*0.85,-0.6,sz-0.7,0,q*0.3,0)));
    for(const y of [6.3,12]) N.push(teil(new THREE.BoxGeometry(y>8 ? 17 : 27,0.14,0.14),'#ff5f8a',mat4(sx,y,sz-1.3),2.2));
    { const x = 26, z = 16; for(const q of [[-2,-2],[2,-2],[-2,2],[2,2]]) T.push(teil(klotz(0.5,11,0.5,0.1),dun,mat4(x+q[0],-1.5,z+q[1]))); T.push(teil(new THREE.CylinderGeometry(4,3.7,5.4,20),holz,mat4(x,12,z)), teil(new THREE.ConeGeometry(4.7,2.6,20),'#d3543a',mat4(x,16,z))); for(const y of [10.4,13.4]) T.push(teil(new THREE.TorusGeometry(4.0,0.12,8,40).rotateX(Math.PI/2),'#f0d8b8',mat4(x,y,z))); }
    { const x = -25, z = 17; T.push(teil(klotz(8,1.4,4,0.2),holz,mat4(x,0.2,z,0,0.5,0)), teil(new THREE.CylinderGeometry(2.7,2.7,7.6,24,1,false,0,Math.PI).rotateZ(Math.PI/2).rotateX(Math.PI),'#fff0dc',mat4(x,1.6,z,0,0.5,0))); for(const q of [-1,1]) for(const p of [-1,1]) T.push(teil(new THREE.TorusGeometry(1.4,0.2,10,26),'#f0d8b8',mat4(x+Math.cos(0.5)*q*2.7+Math.sin(0.5)*p*2.2,-0.1,z-Math.sin(0.5)*q*2.7+Math.cos(0.5)*p*2.2,0,0.5,0))); }
    // Rahmen der Trommel und Lichterketten
    T.push(teil(new THREE.TorusGeometry(R+0.75,0.55,14,90).rotateX(Math.PI/2),'#8a4a5e',mat4(0,-0.55,0)), teil(new THREE.CylinderGeometry(R+1.6,R+2.6,1.2,64),'#6a3444',mat4(0,-1.3,0))); N.push(teil(new THREE.TorusGeometry(R+0.75,0.1,8,120).rotateX(Math.PI/2),'#ff6a4a',mat4(0,0.02,0),2.2));
    const kette = []; for(let i=0;i<8;i++){ const a = (i+0.5)*Math.PI/4, b = (i+1.5)*Math.PI/4, Q = R+4.2; T.push(teil(klotz(0.42,9.5,0.42,0.12),'#f0d8b8',mat4(Math.cos(a)*Q,-1.5,Math.sin(a)*Q))); for(let k=1;k<9;k++){ const u = k/9; kette.push([Math.cos(a)*Q*(1-u)+Math.cos(b)*Q*u,7.7-Math.sin(u*Math.PI)*1.5,Math.sin(a)*Q*(1-u)+Math.sin(b)*Q*u]); } }
    this.kette = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17,10,8), new THREE.MeshBasicMaterial(), kette.length); kette.forEach((p,i)=>{ this.kette.setMatrixAt(i,mat4(...p)); this.kette.setColorAt(i,new THREE.Color(GOLD)); }); w.add(this.kette);
    const m = new THREE.Mesh(fuege(T),M); m.castShadow = m.receiveShadow = true; w.add(m, new THREE.Mesh(fuege(N),G));
    const Tb = tribuene({ r:R+6.4, stufen:3, y:-1.4, bogen:[[2.05,3.0],[3.28,4.58],[4.84,6.14],[0.14,1.08]], farbe:'#8a4a3e', licht:'#ffb04a' }); this.fans = zuschauer(Tb.orte,['#ffc94f','#ff6a4a','#ffffff','#5fd8ff','#ff7ab8']); w.add(Tb.netz,this.fans); this.jubel = k=>this.fans.userData.jubel(k);
    this.tafel_ = schild(13,2.5,'RUSSISCH ROULETTE',ROT,{ klein:'Neon-Saloon' }); this.tafel_.position.set(sx,9.2,sz-1.6); this.tafel_.rotation.y = Math.PI; w.add(this.tafel_);
    this._trommel();
  }
  /** Die Trommel: Stahlscheibe mit sechs Löchern und den typischen Kerben am Rand. In den Löchern sitzen Patronenböden aus Messing */
  _trommel(){
    const d = this.trom = new THREE.Group(); this.buehne.add(d); const F = new THREE.Shape(), n = 6, ra = 1.55, ab = Math.asin(ra*0.92/R); for(let i=0;i<n;i++){ const a = (i+0.5)/n*TAU, c = [Math.cos(a)*(R+0.55),Math.sin(a)*(R+0.55)], b = (i+1.5)/n*TAU; const p0 = [Math.cos(a+ab)*R,Math.sin(a+ab)*R]; if(i===0) F.moveTo(...p0); F.absarc(0,0,R,a+ab,b-ab,false); const e = [Math.cos(b)*(R+0.55),Math.sin(b)*(R+0.55)], w0 = Math.atan2(Math.sin(b-ab)*R-e[1],Math.cos(b-ab)*R-e[0]), w1 = Math.atan2(Math.sin(b+ab)*R-e[1],Math.cos(b+ab)*R-e[0]); F.absarc(e[0],e[1],hyp(Math.cos(b-ab)*R-e[0],Math.sin(b-ab)*R-e[1]),w0,w1,true); }
    for(let i=0;i<K;i++){ const a = i/K*TAU, h = new THREE.Path(); h.absarc(Math.cos(a)*RING,Math.sin(a)*RING,KR+0.08,0,TAU,true); F.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(F,{ depth:1.1, bevelEnabled:true, bevelSize:0.09, bevelThickness:0.09, bevelSegments:3, curveSegments:26 }); g.rotateX(Math.PI/2); g.translate(0,-0.09,0);
    const st = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color:'#77809c', metalness:0.62, roughness:0.34, emissive:'#2a3050', emissiveIntensity:0.5 })); st.castShadow = st.receiveShadow = true; d.add(st);
    const ringe = new THREE.Mesh(new THREE.RingGeometry(3.05,3.18,64).rotateX(-Math.PI/2), neon(GOLD,1.3)); ringe.position.y = 0.012; const r2 = new THREE.Mesh(new THREE.RingGeometry(8.95,9.05,90).rotateX(-Math.PI/2), neon(GOLD,1.1)); r2.position.y = 0.012; d.add(ringe,r2);
    const messing = new THREE.MeshStandardMaterial({ color:'#e2a848', metalness:0.7, roughness:0.28, emissive:'#8a5410', emissiveIntensity:0.45 }), boden = fuege([teil(new THREE.CylinderGeometry(KR,KR,0.5,48),'#ffffff',mat4(0,-0.27,0))]), rille = new THREE.TorusGeometry(KR*0.8,0.045,8,52).rotateX(Math.PI/2), zu = new THREE.CylinderGeometry(0.52,0.56,0.07,30);
    this.kam = this.k.map((q,i)=>{ const a = i/K*TAU, o = new THREE.Group(); o.position.set(Math.cos(a)*RING,0,-Math.sin(a)*RING); const b = new THREE.Mesh(boden,messing.clone()), r = new THREE.Mesh(rille,messing), z = new THREE.Mesh(zu,stoff('#c47a3a',{ metalness:0.6, roughness:0.3 })), l = new THREE.Mesh(new THREE.TorusGeometry(KR+0.06,0.085,10,64).rotateX(Math.PI/2),new THREE.MeshBasicMaterial()); b.receiveShadow = true; r.position.y = -0.01; l.position.y = 0.03;
      const t = new THREE.Mesh(new THREE.PlaneGeometry(1.15,1.15).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ map:leinwand(128,128,c=>{ c.fillStyle = '#ffe6c0'; c.font = `900 96px ${SCHRIFT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i+1),64,70); }), transparent:true, depthWrite:false })); const u = (i/K)*TAU; t.position.set(-Math.cos(u)*(RING-2.55-0.98),0.02,Math.sin(u)*(RING-2.55-0.98)); t.rotation.y = u+Math.PI/2; t.position.multiplyScalar(1);
      // Glasröhre
      const gl = new THREE.Mesh(new THREE.CylinderGeometry(KR+0.02,KR+0.02,4.4,44,1,true).translate(0,2.2,0), new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, uniforms:{ uF:{ value:new THREE.Color(BLASS) }, uA:{ value:0 }, uT:{ value:0 } }, vertexShader:'varying vec2 v; varying vec3 n; varying vec3 b; void main(){ v=uv; vec4 m=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); b=normalize(-m.xyz); gl_Position=projectionMatrix*m; }', fragmentShader:'varying vec2 v; varying vec3 n; varying vec3 b; uniform vec3 uF; uniform float uA,uT; void main(){ float r=pow(1.-abs(dot(n,b)),2.), k=smoothstep(.03,.0,v.y)+smoothstep(.97,1.,v.y), s=smoothstep(.06,0.,abs(fract(v.y*1.-uT*.35)-.5)); gl_FragColor=vec4(uF*(1.+k*1.4),clamp((r*.55+k*.8+.05+s*.10)*uA,0.,1.)); }' })); gl.visible = false; gl.renderOrder = 3;
      const mu = schild(1.9,0.75,'+1',GOLD,{}); mu.position.y = 2.6; mu.visible = false; const au = new THREE.Mesh(new THREE.CircleGeometry(KR*0.96,44).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ transparent:true, opacity:0, depthWrite:false })); au.position.y = 0.035;
      o.add(b,r,z,l,t,gl,mu,au); d.add(o); return { o, b, l, gl, mu, au }; });
    // Nabe mit Zeiger: schlägt bei jeder Kammer zu
    const S = stoff('#ffffff',{ vertexColors:true, metalness:0.55, roughness:0.3 }); const na = new THREE.Mesh(fuege([teil(new THREE.CylinderGeometry(1.55,1.75,0.55,44),'#6a7492',mat4(0,0.27,0)), teil(new THREE.CylinderGeometry(1.15,1.4,0.35,40),'#e2a848',mat4(0,0.7,0)), teil(new THREE.SphereGeometry(0.95,30,18),'#d3402f',mat4(0,0.95,0,0,0,0,1,0.7,1))]),S); na.castShadow = true; this.buehne.add(na);
    const z = this.zeiger = new THREE.Group(), arm = this.arm = new THREE.Group(); arm.position.y = 1.35; z.add(arm); const am = new THREE.Mesh(fuege([teil(klotz(0.5,0.42,3.7,0.14),'#e2a848',mat4(0,-0.2,1.7)), teil(klotz(0.95,1.0,1.1,0.2),'#d3402f',mat4(0,-0.5,3.7)), teil(new THREE.CylinderGeometry(0.34,0.44,0.8,20),'#f4efff',mat4(0,-0.75,3.7)), teil(new THREE.SphereGeometry(0.5,20,14),'#6a7492',mat4(0,0,0))]),S); am.castShadow = true; arm.add(am); this.lampe = new THREE.Mesh(new THREE.SphereGeometry(0.2,14,10), neon(ROT,2)); this.lampe.position.set(0,0.6,3.7); arm.add(this.lampe); this.buehne.add(z);
  }
  hudBau(H){ const d = document.createElement('div'); d.className = 'ro hidden'; d.innerHTML = `<svg viewBox="-50 -50 100 100"><circle r="47" fill="#3c4460" stroke="${GOLD}" stroke-width="3"/>${this.k.map((_,i)=>`<g transform="translate(${(Math.cos(i/K*TAU)*29).toFixed(1)} ${(-Math.sin(i/K*TAU)*29).toFixed(1)})"><circle r="12"/><text y="5" text-anchor="middle" font-size="14" font-weight="800" fill="#2a1420">${i+1}</text></g>`).join('')}<circle r="8" fill="#d3402f"/></svg><div><b></b><span></span></div>`; H.extra.append(d); this.ro = { d, k:[...d.querySelectorAll('g circle')], b:d.querySelector('b'), s:d.querySelector('span') }; }

  // ----- Runde -----
  statistik(){ return { klicks:0, gold:0, geschaut:0 }; }
  auszeichnungen(){ return [ { title:'Glückspilz', stat:'klicks', min:3, text:v=>`${v}× Klick statt Bumm` }, { title:'Goldgräber', stat:'gold', min:1, text:v=>`${v}× die goldene Kammer überlebt` }, { title:'Spürnase', stat:'geschaut', min:3, text:v=>`${v}× reingeschaut` } ]; }
  aufbau(){ this.nr = 0; this.dw = rnd(0,TAU); this.dv = 0; this.zeig = 0; this.schlag = 0; this._orte(); for(const q of this.k) Object.assign(q,{ scharf:false, gold:false, st:0 }); this.z = null; this.pause = 0.4; }
  platz(i,n){ const a = this.dreh+i/n*TAU; return { x:Math.cos(a)*3.4, z:Math.sin(a)*3.4, face:Math.atan2(Math.cos(a),Math.sin(a)) }; }
  bereitgestellt(){ this.players.forEach(p=>{ p.cd = 0; p.bonus = 0; p.kin = -1; p.kinT = 0; p.schau = 0; p.weiss = null; p.guck = 0; p.flug = false; p.slot = null; p.ai.n = -1; }); }
  _orte(){ for(const q of this.k){ const a = q.i/K*TAU+this.dw; q.x = Math.cos(a)*RING; q.z = -Math.sin(a)*RING; } }
  _in(x,z){ for(const q of this.k) if(hyp(x-q.x,z-q.z)<KR) return q.i; return -1; }
  _voll(){ return this.lebende().length>3 ? 2 : 1; }
  boden(x,z,p){ return p?.flug ? -Infinity : 0; }
  waende(p){ if(p.flug) return; const d = hyp(p.pos.x,p.pos.z); if(d>RAND){ const s = RAND/d, nx = p.pos.x/d, nz = p.pos.z/d, v = p.vel.x*nx+p.vel.z*nz; p.pos.x *= s; p.pos.z *= s; if(v>0){ p.vel.x -= nx*v; p.vel.z -= nz*v; } } else if(d<NABE && p.y<1.2){ const s = NABE/Math.max(0.01,d); p.pos.x = d<0.01 ? NABE : p.pos.x*s; p.pos.z *= s; } }
  rundenPunkte(p){ return super.rundenPunkte(p)+p.bonus; }
  spannung(){ const s = this.z?.st; return s==='lauf' ? 1 : s==='wahl' ? 0.4+0.4*this.z.t/this.z.T : 0.3; }
  _anzahl(){ return this.k.filter(q=>q.scharf).length; }
  statusText(me){ const z = this.z, l = `Noch ${this.lebende().length} auf der Trommel`; if(!z || z.st==='laden') return `${l} · Trommel dreht`; if(z.st==='wahl') return me?.alive && me.kin<0 && z.T-z.t<3 ? ['Rein in eine Kammer!',true] : l; return z.st==='zu' ? 'Röhren zu …' : z.st==='lauf' ? 'Klick oder Bumm?' : l; }
  _start(){
    const nr = this.nr++, l = this.lebende().length; let n = Math.min(l<=2 ? 4 : 5, LADUNG[Math.min(LADUNG.length-1,nr)]+(this.runde===this.runden && this.runden>1 && nr<4 ? 1 : 0)); const gold = (Math.random()*K)|0; for(const q of this.k) Object.assign(q,{ scharf:false, gold:q.i===gold, st:0 });
    const topf = mische([0,1,2,3,4,5,gold,gold]); for(const i of topf) if(n>0 && !this.k[i].scharf){ this.k[i].scharf = true; n--; }
    this.z = { st:'laden', t:0, T:ZEIT[Math.min(ZEIT.length-1,nr)], n:this._anzahl(), i:0, nr }; this.dz = pick([-1,1])*(1+Math.random()*0.8); for(const p of this.players){ p.schau = SPAEH; p.weiss = null; p.slot = null; p.fest = false; p.ai.n = -1; }
    this.klang.rausch(1.6,{ vol:0.12, art:'bandpass', f:900, bis:2600 }); for(let i=0;i<10;i++) this.klang.ton(1200,0.03,{ art:'square', vol:0.035, nach:0.1+i*i*0.017 }); if(nr===0) this.banner('Such dir eine Kammer','Mit E schaust du heimlich hinein',1800,'#ffd98a');
  }
  regie(dt){
    for(const p of this.players){ p.cd -= dt; p.guck -= dt; if(!p.alive || p.geist) continue; if(p.flug && p.y<-0.6 && p.vy<0){ p.flug = false; this.effekt.staub({ x:p.pos.x, y:-1.4, z:p.pos.z },'#ffd0a0',8,1.6); this.raus(p,'bumm'); continue; } if(!p.fest){ const k = this._in(p.pos.x,p.pos.z); if(k!==p.kin){ p.kin = k; p.kinT = this.spiel; } } }
    const z = this.z; if(this.phase!=='play') return; if(!z){ this.pause -= dt; if(this.pause<=0) this._start(); return; } z.t += dt; this.dv = 0;
    if(z.st==='laden'){ const u = klemm(z.t/(LADEN-0.3),0,1); this.dv = this.dz*(1-u)*1.75; for(const p of this.players) if(p.alive && p.am && !p.flug) p.mit = { x:p.pos.z*this.dv, z:-p.pos.x*this.dv }; this.dw += this.dv*dt; this._orte(); if(z.t>=LADEN){ this._neuSt('wahl'); for(const p of this.players) p.mit = null; } }
    else if(z.st==='wahl'){ const r = z.T-z.t; if(r<3 && Math.ceil(r)!==Math.ceil(r+dt)) this.klang.tick(1+0.2*(3-Math.ceil(r))); if(r<=0) this._schliessen(); }
    else if(z.st==='zu'){ for(const p of this.players) if(p.slot){ const k = Math.min(1,dt*10); p.pos.x += (p.slot.x-p.pos.x)*k; p.pos.z += (p.slot.z-p.pos.z)*k; } if(z.t>=ZU){ this._neuSt('lauf'); z.w = 0; z.dran = z.folge[0]; this.zeigT = this._winkel(z.dran); } }
    else if(z.st==='lauf') this._zeigen(z,dt);
    else if(z.st==='aus' && z.t>1.5 && !this.players.some(p=>p.flug)){ for(const p of this.players) p.fest = false; this.z = null; this.pause = 0.25; }
  }
  _neuSt(s){ this.z.st = s; this.z.t = 0; }
  _winkel(i){ const q = this.k[i]; return Math.atan2(q.x,q.z); }
  /** Zeit um: Röhren zu. Wer draußen steht oder zu viel ist, wird in die nächste freie Kammer gezogen */
  _schliessen(){
    const z = this.z, voll = this._voll(), in_ = this.k.map(()=>[]), l = this.lebende().filter(p=>!p.flug), rest = []; for(const p of [...l].sort((a,b)=>a.kinT-b.kinT || a.i-b.i)){ if(p.kin>=0 && in_[p.kin].length<voll) in_[p.kin].push(p); else rest.push(p); }
    for(const p of rest){ let b = -1, bd = 1e9; for(const q of this.k) if(in_[q.i].length<voll){ const d = hyp(q.x-p.pos.x,q.z-p.pos.z)+in_[q.i].length*2; if(d<bd){ bd = d; b = q.i; } } p.zog = p.kin>=0 ? 'Zu voll!' : 'Zu langsam!'; p.kin = b; in_[b].push(p); if(p.m.human!=null) this.banner(p.zog,'Ab in die nächste freie Kammer',1000,'#ffb0a0'); }
    this.k.forEach(q=>in_[q.i].forEach((p,n)=>{ const a = Math.atan2(q.z,q.x)+Math.PI/2, o = in_[q.i].length>1 ? (n ? 0.8 : -0.8) : 0; p.slot = { x:q.x+Math.cos(a)*o, z:q.z+Math.sin(a)*o }; p.fest = true; p.vel.set(0,0,0); p.stun = 0; }));
    // Alle Verbliebenen getroffen? Dann klemmt der Abzug, sonst gäbe es keinen Sieger
    z.klemmt = l.length>0 && l.every(p=>this.k[p.kin].scharf); z.in_ = in_.map(a=>a.map(p=>p.i)); const s = (Math.random()*K)|0, dr = pick([-1,1]), rund = Array.from({ length:K },(_,i)=>(s+dr*i+K*6)%K); z.folge = rund.filter(i=>in_[i].length); this._neuSt('zu'); this.klang.ton(160,0.5,{ art:'sine', vol:0.18, zu:2.2 }); this.klang.wusch();
  }
  _zeigen(z,dt){
    const i = z.folge[z.i]; if(i==null){ this._neuSt('aus'); if(z.klemmt){ this.banner('Ladehemmung!','Alle noch mal',1500,'#8ff0ff'); this.klang.gut(); } return; }
    const T = z.i===z.folge.length-1 && z.folge.length>1 ? 1.15 : 0.62; if(z.t<T) return; const q = this.k[i], l = z.in_[i].map(n=>this.players[n]); this.schlag = 1; z.i++; z.t = 0; if(z.folge[z.i]!=null){ z.dran = z.folge[z.i]; this._weiter = 0.32; }
    if(!q.scharf || z.klemmt){ q.st = 1; this.klang.ton(1500,0.05,{ art:'square', vol:0.1 }); this.klang.ton(900,0.05,{ art:'square', vol:0.08, nach:0.05 }); for(const p of l){ p.stats.klicks++; this.zahl({ x:p.pos.x, y:2.9, z:p.pos.z },'Klick',GRUEN); if(q.gold){ p.bonus++; p.stats.gold++; this.stand(p,p.punkte+p.bonus); this.zahl({ x:p.pos.x, y:3.7, z:p.pos.z },'+1',GOLD); this.klang.muenze(2); } p.c.cheer(); if(p.m.human===0) this.klang.gut(); } this.effekt.funken({ x:q.x, y:0.3, z:q.z },[GRUEN,'#ffffff'],10,{ v:2, hoch:4, gross:0.12 }); return; }
    q.st = 2; this.klang.knall(1); this.ruettel(0.8,{ pos:{ x:q.x, z:q.z } }); this.jubel(1.3); if(l.some(p=>p.m.human!=null)) zeitlupe(0.6,0.4,true); const P = { x:q.x, y:0.4, z:q.z }; this.effekt.konfetti({ ...P, y:1.5 },70,{ v:6, hoch:13 }); this.effekt.blitz({ ...P, y:1.5 },'#ffb060',9,0.3); this.effekt.hauch(P,'#ffd0a0',16,{ gross:1.7, v:3, hoch:5, leben:0.9, a:0.6 }); this.effekt.welle(P,ROT,4);
    for(const p of l){ const d = hyp(q.x,q.z)||1; p.fest = false; p.flug = true; p.slot = null; p.vel.set(q.x/d*10+rnd(-2,2),0,q.z/d*10+rnd(-2,2)); p.vy = 17; p.y += 0.1; p.am = false; p.stun = 9; this.emotes?.menge(0,p,0.4); if(p.m.human!=null) this.banner('BUMM!','Guten Flug!',1500,'#ffd98a'); }
  }
  aktion(p){ if(p.cd>0 || this.z && this.z.st!=='wahl' && this.z.st!=='laden') return false; p.cd = STOSS; p.armT = 0.3; this.klang.wusch(); this.effekt.welle({ x:p.pos.x, y:0.05, z:p.pos.z },p.m.color,2); for(const o of this.players){ if(o===p || !o.alive || o.geist || o.flug || Math.abs(o.y-p.y)>1.4) continue; const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz); if(d>2 || d<0.02) continue; if(this.stoss(o,dx/d*6.2,dz/d*6.2,2,0.22)){ this.klang.treffer(0.4); this.effekt.funken({ x:o.pos.x, y:1, z:o.pos.z },[p.m.color,'#fff'],8); if(o.m.human!=null) this.ruettel(0.3); } } }
  /** Reinschauen: einmal je Durchgang, nur in der eigenen Kammer */
  extra(p){ const z = this.z; if(z?.st!=='wahl' || p.schau<=0) return; const k = this._in(p.pos.x,p.pos.z); if(k<0){ if(p.m.human===0) this.banner('Stell dich in eine Kammer','',800); return; } p.schau--; p.stats.geschaut++; p.guck = 0.7; p.weiss = { k, scharf:this.k[k].scharf }; for(const o of this.players) if(o!==p && o.bot) o.ai.sah = { p:p.i, k, t:this.spiel }; this.effekt.welle({ x:this.k[k].x, y:0.05, z:this.k[k].z },'#8ff0ff',2.4); this.zahl({ x:p.pos.x, y:p.y+3, z:p.pos.z },'schaut rein','#8ff0ff'); if(p.m.human===0){ this.banner(p.weiss.scharf ? 'Geladen!' : 'Leer!',p.weiss.scharf ? 'Raus hier, oder bluffen' : 'Hier bist du sicher',1300,p.weiss.scharf ? '#ff8a7a' : '#8dffa8'); if(p.weiss.scharf) this.klang.schlecht(); else this.klang.gut(); } }
  rausText(p){ return [`${p.m.name} hat den Knaller erwischt`,'Abflug!']; }
  ausgeschieden(p){ p.fest = false; }
  vorbei(){ this.z = null; for(const p of this.players){ p.fest = false; p.mit = null; } }

  // ----- Bots -----
  bot(p,dt){
    const ai = p.ai, L = this.level, z = this.z; let akt = false, ex = false, zl = null; const still = { x:0, z:0 }; if(!z) return still;
    if(z.st==='laden'){ ai.w = (ai.w||0)-dt; if(ai.w<=0){ ai.w = rnd(0.5,1.2); const a = rnd(0,TAU); ai.gx = Math.cos(a)*4.2; ai.gz = Math.sin(a)*4.2; } } else if(z.st!=='wahl') return still;
    else {
      const rest = z.T-z.t, voll = this._voll(), leute = i=>this.players.filter(o=>o!==p && o.alive && !o.geist && o.kin===i).length;
      if(ai.n!==z.nr){ ai.n = z.nr; ai.ziel = -1; ai.meide = []; ai.r = L.denk*rnd(0.4,2); ai.sah = null; ai.bluff = Math.random()<0.3; ai.mut = Math.random()<L.lust*0.35; ai.los = 0; } ai.r -= dt;
      const wahl = ()=>{ let b = -1, bd = 1e9; for(const q of this.k){ if(ai.meide.includes(q.i)) continue; const n = leute(q.i), d = hyp(q.x-p.pos.x,q.z-p.pos.z)+(n>=voll ? 30 : n*2.5)+rnd(0,5)+(q.gold ? (ai.mut ? -6 : 5) : 0); if(d<bd){ bd = d; b = q.i; } } ai.ziel = b<0 ? (Math.random()*K)|0 : b; };
      if(ai.ziel<0 && ai.r<=0) wahl(); if(ai.ziel>=0){ const q = this.k[ai.ziel]; ai.gx = q.x+((p.i%3)-1)*0.6; ai.gz = q.z+((p.i%2)-0.5)*0.9; if(p.kin!==ai.ziel && leute(ai.ziel)>=voll && rest>0.8) wahl();
        if(p.kin===ai.ziel){ if(p.schau>0 && rest>1 && Math.random()<dt*(1+L.reflex*2.2)) ex = true; if(p.weiss?.k===ai.ziel && p.weiss.scharf && !ai.meide.includes(ai.ziel) && (!ai.bluff || rest<2.1)){ ai.meide.push(ai.ziel); wahl(); } }
        const s = ai.sah; if(s && s.k===ai.ziel && this.spiel-s.t>0.5){ const o = this.players[s.p]; if(o.alive && o.kin!==s.k && Math.random()<L.reflex){ ai.meide.push(s.k); if(!(p.weiss?.k===s.k && !p.weiss.scharf)) wahl(); } ai.sah = null; } }
      else { ai.gx = p.pos.x; ai.gz = p.pos.z; }
      if(p.cd<=0 && rest<2.6 && Math.random()<dt*1.6*L.lust) for(const o of this.players) if(o!==p && o.alive && !o.geist){ const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz); if(d<1.7){ akt = true; zl = { x:dx/d, z:dz/d }; break; } }
    }
    let dx = (ai.gx||0)-p.pos.x, dz = (ai.gz||0)-p.pos.z; const d = hyp(dx,dz), v = d<0.2 ? 0 : Math.min(1,d/0.7);
    // um die Nabe herum
    if(d>2.5){ const a = Math.atan2(p.pos.x,p.pos.z), b = Math.atan2(ai.gx||0,ai.gz||0), w = winkel(b-a); if(Math.abs(w)>0.9 && hyp(p.pos.x,p.pos.z)<8.5){ const s = Math.sign(w), r = klemm((4.4-hyp(p.pos.x,p.pos.z))*0.5,-0.6,0.8); dx = Math.cos(a)*s+Math.sin(a)*r; dz = -Math.sin(a)*s+Math.cos(a)*r; } }
    const l = hyp(dx,dz)||1; return { x:dx/l*v, z:dz/l*v, aktion:akt, extra:ex, ziel:zl };
  }

  // ----- Anzeige -----
  optik(dt){
    const t = this.t, z = this.z, me = this._me(), c = this._c ||= new THREE.Color(), c2 = this._c2 ||= new THREE.Color(); this.trom.rotation.y = this.dw; this.himmel.material.uniforms.uT.value = t; this.fans.userData.tick(t,dt);
    const zu = z && (z.st==='zu' || z.st==='lauf' || z.st==='aus' && z.t<0.5), weiss = me?.alive ? me.weiss : null, puls = 0.5+0.5*Math.sin(t*6);
    this.kam.forEach((o,i)=>{ const q = this.k[i], dran = z?.st==='lauf' && z.dran===i, kenn = weiss?.k===i, f = q.st===2 ? ROT : q.st===1 ? GRUEN : kenn ? (weiss.scharf ? ROT : GRUEN) : q.gold && z ? GOLD : BLASS, drauf = me?.alive && me.kin===i && z?.st==='wahl'; o.l.material.color.lerp(c.set(f).multiplyScalar(dran ? 2.2+puls : q.st ? 2 : kenn || drauf ? 1.9 : q.gold && z ? 1.6 : 0.85),Math.min(1,dt*12));
      o.b.material.emissive.lerp(c2.set(q.gold && z ? '#e09a10' : '#8a5410'),Math.min(1,dt*6)); o.mu.visible = !!q.gold && !!z && !q.st && z.st!=='laden'; if(o.mu.visible && this._cam){ o.mu.position.y = 0.95+Math.sin(t*2.4)*0.08; o.mu.position.set(0,o.mu.position.y,0); const a = Math.atan2(q.z,-q.x)+Math.PI; o.mu.position.x = Math.cos(i/K*TAU)*(KR+0.5); o.mu.position.z = -Math.sin(i/K*TAU)*(KR+0.5); o.mu.rotation.y = Math.atan2(this._cam.position.x-q.x,this._cam.position.z-q.z)-this.dw; }
      o.au.material.color.set(f); o.au.material.opacity += ((q.st===2 ? 0.7 : q.st===1 ? 0.35 : kenn ? 0.42 : drauf ? 0.14+0.1*puls : 0)-o.au.material.opacity)*Math.min(1,dt*10);
      const U = o.gl.material.uniforms, be = zu && z.in_?.[i]?.length && q.st!==2 ? 1 : 0; U.uA.value += (be-U.uA.value)*Math.min(1,dt*(q.st===2 ? 30 : 9)); U.uT.value = t; U.uF.value.lerp(c.set(q.st===1 ? GRUEN : dran ? '#ff9a5a' : '#bfe8ff'),Math.min(1,dt*10)); o.gl.visible = U.uA.value>0.02; o.gl.scale.y = Math.max(0.02,weich(U.uA.value)); });
    // Zeiger
    if(this._weiter>0) this._weiter -= dt; const soll = z?.st==='lauf' || z?.st==='zu' && z.folge?.length ? this._winkel(z.st==='zu' || !(this._weiter>0) ? (z.dran ?? z.folge[0]) : this._zl ?? z.dran) : this.zeig+dt*(z?.st==='laden' ? this.dv*3 : 0.5); if(!(this._weiter>0)) this._zl = z?.dran; this.zeig += winkel(soll-this.zeig)*Math.min(1,dt*(z?.st==='lauf' ? 11 : 6)); this.zeiger.rotation.y = this.zeig; this.schlag = Math.max(0,this.schlag-dt*3.2); const heb = z?.st==='lauf' && !(this._weiter>0) ? 0.24*weich(z.t/0.6) : 0.1; this.arm.rotation.x = -heb+(this.schlag>0 ? 0.42*Math.sin(Math.min(1,this.schlag*1.4)*Math.PI*0.5) : 0); this.lampe.material.color.set(z?.st==='lauf' ? ROT : GOLD).multiplyScalar(z?.st==='lauf' ? 1.4+puls*1.6 : 1.3);
    if(!this._bt || t-this._bt>0.12){ this._bt = t; const n = this.kette.count, k = (t*7)|0, wild = z?.st==='lauf'; for(let i=0;i<n;i++) this.kette.setColorAt(i,c.set((i+k)%3===0 ? (wild ? ROT : '#ffe2a0') : wild ? '#7a2a2a' : '#ffb04a').multiplyScalar((i+k)%3===0 ? 2 : 1.1)); this.kette.instanceColor.needsUpdate = true; }
    if(Math.random()<dt*7) this.effekt.hauch({ x:rnd(-24,24), y:rnd(-1,2), z:rnd(-24,24) },'#ffc890',1,{ gross:0.16, hoch:0.6, v:1.2, leben:2.2, a:0.6 });
    this.tafel_.userData.set('RUSSISCH ROULETTE',ROT,z ? `${z.n} von 6 geladen` : 'Neon-Saloon'); this._leiste(z,weiss);
    const an = me?.alive && !me.flug && this.phase==='play' && z?.st==='wahl'; this.koennen('d',an ? 'Schubsen' : null,1-Math.max(0,me?.cd||0)/STOSS,'Klick'); this.koennen('e',an ? (me.schau>0 ? 'Reinschauen' : 'Schon geschaut') : null,me?.schau>0 ? 1 : 0,'E','#4fc8ff');
    if(this.phase==='play' && z?.st==='wahl') this.uhr(z.T-z.t,z.T); else this.uhr(null); const kr = me?.alive && z?.st==='lauf' && z.dran===me.kin && !this.k[me.kin]?.st; this.rand(kr ? 0.35+0.35*puls : an && me.kin<0 && z.T-z.t<2.5 ? 0.5*puls : 0);
  }
  _leiste(z,weiss){
    const o = this.ro; if(!o) return; const an = this.phase==='play' && !!z; o.d.classList.toggle('hidden',!an); if(!an) return; this.k.forEach((q,i)=>{ const f = q.st===2 ? ROT : q.st===1 ? GRUEN : weiss?.k===i ? (weiss.scharf ? ROT : GRUEN) : q.gold ? GOLD : '#c9b8a8'; if(o.k[i].getAttribute('fill')!==f) o.k[i].setAttribute('fill',f); });
    const b = `${z.n} von 6 geladen`, s = weiss ? `Kammer ${weiss.k+1} ist ${weiss.scharf ? 'geladen' : 'leer'}` : `Kammer ${this.k.findIndex(q=>q.gold)+1}: +1 Punkt, doppelt riskant`; if(o.b.textContent!==b) o.b.textContent = b; if(o.s.textContent!==s) o.s.textContent = s;
  }
  figur(p){ if(p.guck>0){ p.body.rotation.x = 0.55*Math.sin(Math.min(1,p.guck/0.7)*Math.PI); } if(p.flug){ p.body.rotation.x = this.t*9; } else if(p.alive && p.slot && this.z?.st==='lauf' && this.z.dran===p.kin && !this.k[p.kin].st){ p.body.position.x += Math.sin(this.t*60)*0.04; p.body.scale.y *= 0.95; for(const n of ['ArmL','ArmR']) if(p.J?.[n]) p.J[n].rotation.x = -2.7; } }
  kameraGrenze(pos){ if(pos.y<0.6) pos.y = 0.6; const y = (hyp(pos.x,pos.z)-R-4.4)*1.2; if(pos.y<y) pos.y = y; }
}
