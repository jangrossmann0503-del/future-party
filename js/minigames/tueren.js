// Minispiel „Türchaos“ (alle gegen alle, 2–8 Spieler, Jans Idee vom 25.12.2026): Jeder läuft allein durch seine eigenen Räume.
// Raum 1 hat zwei Türen, dann drei, vier und fünf. Nur eine führt weiter, hinter den anderen wartet Unsinn. Wer zuerst durch ist, gewinnt.
// In jedem Raum ist genau eine Tür richtig, und zwar für alle dieselbe. Jeder sieht nur seine eigene Bahn, rechts zeigt eine Skala, wie weit alle sind.
// Im Ziel treffen sich alle: Wer ankommt, läuft herein und stellt sich neben die anderen. Laufen geht von selbst, man wählt nur die Tür.
import * as THREE from 'three';
import { klemm, weich, istMensch, istTouch, zeitlupe } from './basis.js';
import { Schiene, zu } from './schiene.js';
import { mische } from './netz.js';
import { thumbUrl } from '../skins.js';
import { V, rnd, pick, TAU, himmel, neonstadt, verkehr, scheinwerfer, licht, neon, stoff, klotz, teil, fuege, mat4, leinwand, schild, rr, SCHRIFT } from './kulisse.js';

export const INFO = {
  id:'tueren', name:'Türchaos', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Haus der tausend Türen', akzent:'#ffb84a', musik:'tueren', runden:1,
  regeln:'Such in jedem Raum die richtige Tür. Erst zwei, dann drei, vier und fünf Türen. Wer zuerst durch ist, gewinnt.',
  springen:false, geist:null, stupsen:false, freieMaus:true, ausscheiden:false, finale:false, tod:-1e9, keinFall:true, nachlauf:3.4, flug:{ r:21, h:12, blick:2 },
  hilfe:'Tür anklicken · oder A/D und Leertaste · oder Zahl 1 bis 5', eigeneTasten:[['Maus','Tür anklicken'],['1 – 5','Tür direkt wählen'],['A / D','Tür wechseln'],['Leertaste','Hingehen']],
  anleitung:[ { title:'Tür wählen', text:'Klick auf eine Tür, deine Figur läuft von selbst hin. Nur eine ist richtig.' }, { title:'Falsch geraten?', text:'Dann passiert irgendein Unsinn, du läufst zurück und wählst neu.' }, { title:'Zuerst durch', text:'Raum für Raum kommt eine Tür dazu: zwei, drei, vier, fünf. Rechts siehst du, wie weit alle sind.' } ],
  css:`.mg.bs.tueren .mg-stick{display:none} .mg.bs .tc{position:absolute;right:82px;top:50%;transform:translateY(-50%);width:64px;height:min(56vh,460px)} .mg.bs .tc::before{content:"";position:absolute;left:28px;top:0;bottom:0;width:8px;border-radius:8px;background:rgba(10,10,38,.72);border:1px solid rgba(255,255,255,.25)}
  .mg.bs .tc u{position:absolute;left:32px;width:34px;height:34px;margin:-17px;border-radius:50%;display:grid;place-items:center;text-decoration:none;font:900 14px Unbounded,Rubik,sans-serif;background:#1a1746;border:2px solid var(--a);color:#fff} .mg.bs .tc u.z{background:var(--a);color:#241300;font-size:17px}
  .mg.bs .tc i{position:absolute;left:32px;width:40px;height:40px;margin:-20px 0 0 -52px;border-radius:50%;background:var(--c) center/cover;border:3px solid var(--c);box-shadow:0 3px 12px rgba(0,0,20,.6);transition:margin-left .25s} .mg.bs .tc i.ich{width:50px;height:50px;margin-top:-25px;border-color:#fff;box-shadow:0 0 0 3px var(--c),0 0 18px var(--c);z-index:9}
  .mg.bs.tueren .mg-banner{top:27%} @media(max-width:700px){.mg.bs .tc{right:4px;height:46vh;transform:translateY(-50%) scale(.8);transform-origin:right}}`,
};
const TUEREN = [2,3,4,5], P = 16, START = 4.5, VOR = -5.1, BAHN = 70, FRIST = 14;
const T_HIN = 1.05, T_AUF = 0.36, T_GAG = 1.75, T_ZUR = 0.95, T_DURCH = 0.95, T_REIHE = 0.8;
/** Platz in der Reihe im Ziel: Der Erste steht in der Mitte, die anderen abwechselnd rechts und links daneben */
const xZiel = rang=>(rang%2 ? -1 : 1)*Math.floor(rang/2)*1.65;
const xTuer = (r,d)=>{ const n = TUEREN[r]; return (d-(n-1)/2)*[0,0,6,5,4.1,3.45][n]; };
export const GAGS = ['BOING!','PLATSCH!','BONK!','QUAAAK!','BUH!','KAWUMM!','BRRRR!','BESETZT!'];
const WELT = [ { b:'#263a8a', b2:'#30489f', w:'#3f58c0', w2:'#2c3f92', l:'#4fe3ff', name:'Neonlabor' }, { b:'#a83a7c', b2:'#bd4a8d', w:'#f07ab6', w2:'#c24f8e', l:'#ffd23f', name:'Zuckerbad' }, { b:'#1d6a52', b2:'#247a5f', w:'#34a57c', w2:'#22785b', l:'#b6ff5a', name:'Dschungel' }, { b:'#6a2a3a', b2:'#7d3444', w:'#d2603a', w2:'#a0422e', l:'#ff5a4a', name:'Lavakeller' } ];
const TF = ['#ff5a6e','#3fa8ff','#ffc531','#4fd87a','#b06bff'];
const Q = (w,h,d)=>new THREE.BoxGeometry(w,h,d), K = (r,a=24,b=16)=>new THREE.SphereGeometry(r,a,b), Z = (o,u,h,s=24)=>new THREE.CylinderGeometry(o,u,h,s);

/** Die Räume, die ein Bildschirm zeigt. Reine Anzeige, liest nur den Stand von Spieler p */
class Bahn {
  constructor(sp){
    this.g = new THREE.Group(); this.sp = sp; this.p = null; this.raum = WELT.map((w,r)=>this._raum(w,r)); this.raum.push(this._ziel()); this.raum.forEach((q,r)=>{ q.g.position.z = -r*P; this.g.add(q.g); }); this._gags();
  }
  _raum(w, r){
    const sp = this.sp, g = new THREE.Group(), n = TUEREN[r], T = [], L = [], W = 18, xs = Array.from({ length:n },(_,d)=>xTuer(r,d)), O = 2.3, H = 4.1;
    // Boden mit Kacheln, dicke Platte mit Leuchtkante
    T.push(teil(klotz(W+1,1.2,16.4,0.3,0.12),w.w2,mat4(0,-1.26,-1.9))); L.push(teil(Q(W+1.1,0.12,0.12),w.l,mat4(0,-0.55,6.36),1.8)); for(const q of [-1,1]) L.push(teil(Q(0.12,0.12,16.4),w.l,mat4(q*(W/2+0.55),-0.55,-1.9),1.8));
    const bt = leinwand(1024,1024,(c,X)=>{ c.fillStyle = w.b; c.fillRect(0,0,X,X); const k = X/9; for(let y=0;y<9;y++) for(let x=0;x<9;x++){ c.fillStyle = (x+y)%2 ? w.b2 : w.b; rr(c,x*k+3,y*k+3,k-6,k-6,14); c.fill(); if((x*7+y*3)%11===0){ c.fillStyle = w.l+'30'; c.fill(); } } c.strokeStyle = w.l; c.lineWidth = 7; c.globalAlpha = 0.8; c.beginPath(); c.arc(X/2,X*0.83,86,0,TAU); c.stroke(); c.globalAlpha = 0.5; c.lineWidth = 5; for(const x of xs){ c.setLineDash([22,18]); c.beginPath(); c.moveTo(X/2,X*0.76); c.quadraticCurveTo(X/2+x/W*X*0.5,X*0.5,X/2+x/W*X,X*0.08); c.stroke(); } });
    const bo = new THREE.Mesh(new THREE.PlaneGeometry(W,14), new THREE.MeshStandardMaterial({ map:bt, roughness:0.32, metalness:0.15, emissive:'#ffffff', emissiveMap:bt, emissiveIntensity:0.16 })); bo.rotation.x = -Math.PI/2; bo.position.set(0,0.005,0.6); bo.receiveShadow = true; g.add(bo);
    T.push(teil(Q(W,0.06,4.6),w.w2,mat4(0,-0.03,-8.1)));
    // Türwand: Pfosten zwischen den Öffnungen, Sturz darüber
    const kanten = [-W/2,...xs.flatMap(x=>[x-O/2,x+O/2]),W/2]; for(let i=0;i<kanten.length;i+=2){ const b = kanten[i+1]-kanten[i]; T.push(teil(Q(b,6.6,0.5),w.w,mat4((kanten[i]+kanten[i+1])/2,3.3,-6.25))); if(b>1.4) T.push(teil(klotz(b-0.7,3.0,0.18,0.08),w.w2,mat4((kanten[i]+kanten[i+1])/2,0.7,-5.97))); }
    T.push(teil(Q(W,6.6-H,0.5),w.w,mat4(0,(6.6+H)/2,-6.25)), teil(klotz(W+0.6,0.34,0.95,0.1),w.w2,mat4(0,6.5,-6.2))); L.push(teil(Q(W,0.1,0.1),w.l,mat4(0,6.42,-5.7),2));
    // Seitenwände mit Paneelen und Lichtbändern
    for(const q of [-1,1]){ T.push(teil(Q(0.4,6.6,13),w.w,mat4(q*(W/2+0.2),3.3,-0.1)), teil(klotz(0.95,0.3,13.2,0.1),w.w2,mat4(q*(W/2+0.2),6.5,-0.1))); for(let i=0;i<4;i++){ T.push(teil(klotz(0.16,4.0,2.4,0.06),w.w2,mat4(q*(W/2-0.05),1.1,-4.6+i*3))); L.push(teil(Q(0.06,0.09,1.7),w.l,mat4(q*(W/2-0.16),4.65,-4.6+i*3),1.8)); } L.push(teil(Q(0.08,0.08,13),w.l,mat4(q*(W/2-0.08),0.12,-0.1),1.7)); }
    this._deko(r,w,T,L);
    // Türrahmen, Kammern dahinter
    xs.forEach((x,d)=>{ const f = TF[d]; for(const q of [-1,1]) T.push(teil(klotz(0.3,H+0.1,0.8,0.08),f,mat4(x+q*(O/2+0.13),0,-6.2)), teil(Q(0.16,H+0.6,3.4),w.w2,mat4(x+q*(O/2+0.3),(H+0.6)/2,-8.2))); T.push(teil(klotz(O+0.86,0.34,0.8,0.08),f,mat4(x,H,-6.2)), teil(Q(O+0.7,0.14,3.4),w.w2,mat4(x,H+0.62,-8.2))); L.push(teil(Q(O*0.8,0.07,0.07),f,mat4(x,H+0.17,-5.76),2.4)); });
    const M = new THREE.Mesh(fuege(T.map(t=>t.index ? t.toNonIndexed() : t)),sp.lm), N = new THREE.Mesh(fuege(L),sp.gm); M.receiveShadow = M.castShadow = true; g.add(M,N);
    const tuer = xs.map((x,d)=>{
      const an = new THREE.Group(); an.position.set(x-O/2+0.02,0,-6.12); const bl = new THREE.Mesh(sp.blattGeo(d),sp.lm); bl.castShadow = true; an.add(bl); const nr = new THREE.Mesh(sp.nrGeo,sp.nrMat[d]); nr.position.set(O/2,2.55,0.125); an.add(nr); const kreuz = new THREE.Mesh(sp.xGeo,sp.xMat); kreuz.position.set(O/2,2.0,0.16); kreuz.visible = false; an.add(kreuz); g.add(an);
      const wand = new THREE.Mesh(sp.kammerGeo,sp.kammerMat); wand.position.set(x,H/2+0.2,-9.75); g.add(wand);
      const klick = new THREE.Mesh(sp.klickGeo,sp.klickMat); klick.position.set(x,2.2,-5.8); klick.userData.d = d; g.add(klick); return { x, an, kreuz, wand, klick, auf:0, hell:0 };
    });
    const zeig = new THREE.Mesh(sp.zeigGeo,sp.zeigMat); zeig.visible = false; g.add(zeig);
    const sch = schild(5.4,1.15,`RAUM ${r+1}`,w.l,{ klein:`${n} Türen · ${w.name}` }); sch.position.set(0,5.42,-5.9); g.add(sch); return { g, tuer, zeig, w };
  }
  _deko(r, w, T, L){
    const s = q=>q*8.1;
    if(r===0) for(const q of [-1,1]) for(let i=0;i<2;i++){ const z = -3.6+i*5.4; T.push(teil(Z(0.62,0.72,0.5),'#e8ecff',mat4(s(q),0.25,z)), teil(Z(0.62,0.62,0.3),'#e8ecff',mat4(s(q),2.95,z))); L.push(teil(Z(0.46,0.46,2.3),i ? '#7cff9b' : '#4fe3ff',mat4(s(q),1.65,z),0.75)); for(let k=0;k<4;k++) L.push(teil(K(0.1,10,8),'#ffffff',mat4(s(q)+Math.sin(k*2.4)*0.2,0.9+k*0.5,z+0.42),1.6)); }
    if(r===1) for(const q of [-1,1]){ for(let i=0;i<3;i++){ const z = -4+i*3.6, f = ['#ff4f8a','#ffffff','#4fe0d8'][i]; T.push(teil(Z(0.09,0.09,2.4,10),'#ffffff',mat4(s(q),1.2,z)), teil(new THREE.TorusGeometry(0.42,0.2,12,28),f,mat4(s(q),2.7,z,0,q*0.5,0)), teil(K(0.32),'#ffd23f',mat4(s(q),2.7,z))); } for(let i=0;i<7;i++) T.push(teil(K(0.34+(i%3)*0.1,18,12),['#fff0fa','#ffd3ea','#ffffff'][i%3],mat4(s(q)+Math.sin(i*3)*0.3,0.25,-5+i*1.75))); }
    if(r===2) for(const q of [-1,1]) for(let i=0;i<3;i++){ const z = -4.2+i*3.9; T.push(teil(Z(0.5,0.36,0.7),'#d8743a',mat4(s(q),0.35,z))); for(let k=0;k<7;k++){ const a = k/7*TAU; T.push(teil(new THREE.ConeGeometry(0.24,1.9+(k%3)*0.5,6),k%2 ? '#3fd06a' : '#2aa552',mat4(s(q)+Math.cos(a)*0.4,1.5+(k%3)*0.15,z+Math.sin(a)*0.4,Math.sin(a)*0.5,0,-Math.cos(a)*0.5))); } T.push(teil(K(0.24,14,10),i%2 ? '#ff5fa2' : '#ffd23f',mat4(s(q)-q*0.3,1.9,z+0.3))); }
    if(r===3) for(const q of [-1,1]) for(let i=0;i<3;i++){ const z = -4.2+i*3.9; T.push(teil(new THREE.DodecahedronGeometry(0.75,0),'#4a2530',mat4(s(q),0.4,z,i,q,0,1.1,0.9,1)), teil(new THREE.DodecahedronGeometry(0.45,0),'#5d2f3a',mat4(s(q)-q*0.6,0.2,z+0.8,i,0,1))); L.push(teil(new THREE.ConeGeometry(0.34,1.5,7),'#ff8a2a',mat4(s(q),1.6,z),1.5), teil(new THREE.ConeGeometry(0.2,0.95,7),'#ffe05a',mat4(s(q)-q*0.12,1.5,z+0.16),1.8)); }
  }
  _ziel(){
    const sp = this.sp, g = new THREE.Group(), T = [], L = [], w = { l:'#ffd23f' }; T.push(teil(klotz(19,1.2,16.4,0.3,0.12),'#7a4ad0',mat4(0,-1.26,-1.9)), teil(klotz(18.2,0.05,15.4,0.2,0.01),'#5a35b0',mat4(0,-0.05,-1.9))); for(const q of [-1,1]) L.push(teil(Q(0.12,0.12,16.4),'#ffd23f',mat4(q*9.55,-0.55,-1.9),1.8));
    for(let i=0;i<11;i++){ const a = Math.PI*(1.02+i*0.096), x = Math.cos(a)*8.2, z = Math.sin(a)*7.4; T.push(teil(Z(0.3,0.36,5.4),'#fff4d8',mat4(x,2.7,z)), teil(Z(0.55,0.36,0.5),'#ffcf4a',mat4(x,5.5,z)), teil(Z(0.42,0.52,0.4),'#ffcf4a',mat4(x,0.2,z))); L.push(teil(K(0.42),['#ff5fa2','#4fe3ff','#ffd23f'][i%3],mat4(x,6.2,z),1.6)); }
    T.push(teil(Z(2.5,2.8,0.5,48),'#ffffff',mat4(0,0.25,-4.6)), teil(Z(1.7,1.9,0.55,48),'#ffcf4a',mat4(0,0.75,-4.6)), teil(new THREE.LatheGeometry([[0.01,0],[0.85,0],[0.7,0.24],[0.2,0.5],[0.18,1.0],[0.62,1.45],[0.98,2.1],[1.06,2.9],[0.95,2.9],[0.8,2.1],[0.01,1.5]].map(p=>new THREE.Vector2(...p)),40),'#ffc93a',mat4(0,1.02,-4.6)), ...[-1,1].map(q=>teil(new THREE.TorusGeometry(0.5,0.1,10,26),'#ffc93a',mat4(q*1.1,3.1,-4.6)))); L.push(teil(new THREE.TorusGeometry(2.72,0.07,8,60).rotateX(Math.PI/2),'#ffd23f',mat4(0,0.5,-4.6),2));
    for(let i=0;i<5;i++) L.push(teil(new THREE.TorusGeometry(1.2+i*0.0,0.05,8,50).rotateX(Math.PI/2),'#ffffff',mat4(0,0.02,1.4),0.9));
    const M = new THREE.Mesh(fuege(T),new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.24, metalness:0.45, side:THREE.DoubleSide })); M.castShadow = M.receiveShadow = true; const s = schild(7,1.7,'GESCHAFFT!','#ffd23f'); s.position.set(0,6.4,-6.4); g.add(M,new THREE.Mesh(fuege(L),sp.gm),s); return { g, tuer:[], w };
  }
  /** Alles, was hinter falschen Türen steckt: je ein Netz, wird an die Tür gestellt */
  _gags(){
    const sp = this.sp, m = (l,mat=sp.lm)=>{ const o = new THREE.Mesh(fuege(l.map(t=>t.index ? t.toNonIndexed() : t)),mat); o.castShadow = true; o.visible = false; this.g.add(o); return o; }, kap = (r,l)=>new THREE.CapsuleGeometry(r,l,6,16);
    const hand = m([teil(K(0.95,28,20),'#ff2f4c',mat4(0,0,0,0,0,0,1,0.92,1.05)), teil(kap(0.34,0.5),'#ff2f4c',mat4(-0.78,0.2,0.1,0.5,0,0.3)), teil(Z(0.62,0.7,0.5),'#ffffff',mat4(0,0,-1.0,Math.PI/2,0,0)), teil(new THREE.TorusGeometry(0.68,0.1,10,30),'#ffd23f',mat4(0,0,-1.2))]);
    this.feder = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length:73 },(_,i)=>V(Math.cos(i/72*TAU*8)*0.34,Math.sin(i/72*TAU*8)*0.34,i/72))),220,0.05,7), new THREE.MeshStandardMaterial({ color:'#dfe6ff', metalness:0.8, roughness:0.2 })); this.feder.visible = false; this.g.add(this.feder);
    const wasser = new THREE.Mesh(new THREE.SphereGeometry(1,40,26), new THREE.MeshStandardMaterial({ color:'#3fb4ff', roughness:0.05, transparent:true, opacity:0.78, emissive:'#1a6aff', emissiveIntensity:0.35 })); wasser.visible = false; this.g.add(wasser);
    const z = []; for(let y=0;y<9;y++) for(let x=-1;x<4;x++){ const b = 0.52, X = (x-1)*0.56+(y%2 ? 0.28 : 0); if(Math.abs(X)>1.05) continue; z.push(teil(klotz(b,0.4,0.4,0.06,0.03,2),['#d2553a','#c04a32','#dd6a48'][(x*3+y*5+9)%3],mat4(X,y*0.45,0))); } z.push(teil(Q(2.26,4.1,0.24),'#e8dccb',mat4(0,2.03,-0.02))); const mauer = m(z);
    const ente = m([teil(K(1.05,30,22),'#ffd21f',mat4(0,0.95,0,0,0,0,1,0.86,1.2)), teil(K(0.72,28,20),'#ffd21f',mat4(0,2.15,0.42)), teil(K(0.4,20,14),'#ff8a1f',mat4(0,2.05,1.12,0,0,0,1.05,0.34,0.95)), ...[-1,1].flatMap(q=>[teil(K(0.17,16,12),'#ffffff',mat4(q*0.32,2.4,0.98)), teil(K(0.1,12,10),'#14142a',mat4(q*0.32,2.41,1.12)), teil(K(0.5,20,14),'#ffbe10',mat4(q*0.92,1.05,-0.1,0,0,q*0.3,0.45,0.8,1.2))]), teil(Z(0.2,0.46,0.34),'#ff5fa2',mat4(0,2.95,0.36)), teil(Z(0.62,0.62,0.07),'#ff5fa2',mat4(0,2.8,0.36))]);
    const geist = m([teil(new THREE.LatheGeometry([[0.01,2.6],[0.45,2.48],[0.82,2.05],[0.95,1.4],[1.0,0.6],[1.12,0.05],[0.8,0.2],[0.01,0.25]].map(p=>new THREE.Vector2(...p)),32),'#eaf2ff'), ...[-1,1].flatMap(q=>[teil(K(0.17,16,12),'#1a1440',mat4(q*0.32,1.92,0.76,0,0,0,1,1.5,0.6)), teil(kap(0.18,0.7),'#eaf2ff',mat4(q*1.1,1.75,0.3,0.6,0,q*-1.1))]), teil(K(0.26,18,14),'#1a1440',mat4(0,1.4,0.86,0,0,0,1,1.4,0.5))],new THREE.MeshStandardMaterial({ vertexColors:true, emissive:'#9fc0ff', emissiveIntensity:0.45, transparent:true, opacity:0.92, side:THREE.DoubleSide, roughness:0.5 }));
    const bombe = m([teil(K(0.8,28,20),'#23233c',mat4(0,0.8,0)), teil(Z(0.26,0.3,0.26),'#5a5a80',mat4(0,1.62,0)), teil(new THREE.TorusGeometry(0.24,0.05,8,16,2.6),'#d8b070',mat4(0.2,1.85,0)), ...[-1,1].map(q=>teil(K(0.13,14,10),'#ffffff',mat4(q*0.26,0.95,0.7)))]);
    const eis = new THREE.Mesh(klotz(2.1,2.9,1.9,0.2,0.12), new THREE.MeshStandardMaterial({ color:'#a8e8ff', transparent:true, opacity:0.55, roughness:0.04, emissive:'#4fc0ff', emissiveIntensity:0.25 })); eis.visible = false; this.g.add(eis);
    const klo = m([teil(Z(0.55,0.4,0.8),'#ffffff',mat4(0,0.4,0.1)), teil(new THREE.TorusGeometry(0.46,0.13,12,30).rotateX(Math.PI/2),'#ffffff',mat4(0,0.84,0.1)), teil(klotz(1.2,1.0,0.42,0.12),'#ffffff',mat4(0,0.95,-0.62)), teil(kap(0.42,0.5),'#4fd8c8',mat4(0,1.5,0.05)), teil(K(0.46,24,18),'#f0f4ff',mat4(0,2.42,0.1)), teil(K(0.38,24,18),'#0d1230',mat4(0,2.44,0.22,0,0,0,1,0.62,1)), ...[-1,1].flatMap(q=>[teil(K(0.07,10,8),'#ff5a6a',mat4(q*0.15,2.47,0.6)), teil(kap(0.12,0.6),'#4fd8c8',mat4(q*0.3,0.95,0.6,1.4,0,0)), teil(kap(0.1,0.5),'#f0f4ff',mat4(q*0.55,1.55,0.45,1.1,0,q*0.4))]), teil(Q(1.3,0.85,0.05),'#fffbe8',mat4(0,1.62,0.95,-0.25,0,0)), teil(Q(1.05,0.1,0.06),'#3a3a5a',mat4(0,1.82,0.95,-0.25,0,0)), ...[0,1,2].map(i=>teil(Q(1.0,0.04,0.06),'#9a9ab0',mat4(0,1.66-i*0.13,0.99,-0.25,0,0)))]);
    this.gag = [hand,wasser,mauer,ente,geist,bombe,eis,klo];
  }
  optik(dt, p, t){
    const sp = this.sp, r = Math.min(p.r,4), ziel = p.st==='ziel'; this.g.visible = true; this.raum.forEach((q,i)=>q.g.visible = i===r || i===r+1 || p.st==='durch' && i===r+2 && p.tt>0.5);
    this.raum.forEach((q,i)=>q.tuer.forEach((d,k)=>{
      const an = p.r===i && p.tuer===k, offen = an && (p.st==='auf' || p.st==='gag' || p.st==='durch') ? 1 : 0; d.auf = zu(d.auf,offen,offen ? 13 : 9,dt); d.an.rotation.y = -d.auf*(p.gag===2 && p.st!=='durch' ? 2.2 : 1.95); d.wand.visible = k!==p.recht[i]; const weg = !!p.probiert[i]?.[k] || p.r===i && p.st==='durch' && k!==p.recht[i]; d.kreuz.visible = weg && !offen; d.klick.visible = i===p.r;
    }));
    const q = this.raum[r], me = p.m.human!=null, m = p.mark; if(q.zeig){ const an = me && p.st==='wahl' && sp.phase==='play' && m>=0; q.zeig.visible = an; if(an){ q.zeig.position.set(zu(q.zeig.position.x,xTuer(r,m),16,dt),4.95+Math.sin(t*6)*0.14,-5.4); q.zeig.rotation.y = t*2.4; } }
    // Unsinn hinter der Tür
    const G = this.gag, an = p.st==='gag' ? p.gag : -1, a = p.tt, x = an>=0 ? xTuer(r,p.tuer) : 0, zz = -r*P-7.6; G.forEach((o,i)=>o.visible = i===an || i===6 && an===6); this.feder.visible = an===0; if(an<0) return;
    const o = G[an], raus = weich(a/0.16), rein = 1-weich((a-1.15)/0.4);
    if(an===0){ const l = 0.4+4.6*raus*rein+Math.sin(a*26)*0.35*Math.exp(-a*4)*raus; o.position.set(x,1.9,zz-1.4+l); this.feder.position.set(x,1.9,zz-1.9); this.feder.scale.set(1,1,Math.max(0.1,l-0.7)); }
    else if(an===1){ const u = weich(a/0.55); o.position.set(x*(1-u*0.25),0.5,zz+u*7.5); o.scale.set(1.0+u*2.6,(1.9-u*0.7)*(1-weich((a-0.7)/0.6))+0.02,1.6+u*2.2); if(Math.random()<dt*50) sp.effekt.funken({ x:sp.bx(p)+o.position.x+rnd(-2,2), y:1, z:o.position.z+1.5 },['#8fd8ff','#ffffff'],3,{ v:3, hoch:4 }); }
    else if(an===2){ o.position.set(x,0.02,-r*P-6.75); o.rotation.z = a>0.1 && a<0.4 ? Math.sin(a*70)*0.02 : 0; }
    else if(an===3){ const k = raus*(1+0.18*Math.sin(a*17)*Math.exp(-a*3)); o.position.set(x,0,zz+0.2+raus*2.5*rein); o.scale.set(1.0+(1-k)*0.3,Math.max(0.05,k),1); }
    else if(an===4){ const k = raus; o.position.set(x+Math.sin(a*7)*0.3,0.2+Math.sin(a*9)*0.2,zz+0.2+k*3.4*rein); o.scale.setScalar(Math.max(0.05,k*(1.05+0.12*Math.sin(a*12)))); }
    else if(an===5){ const b = a<0.42; o.visible = b; o.position.set(x,0,zz+0.6); o.scale.setScalar(1+Math.max(0,a-0.1)*0.9+Math.sin(a*60)*0.05); }
    else if(an===6){ const F = p.fig; o.visible = a>0.16; o.position.set(F.x,0,F.z-0); o.scale.setScalar(a<1.3 ? 1 : 1+(a-1.3)*0.4); o.material.opacity = a<1.35 ? 0.55 : Math.max(0,0.55-(a-1.35)*2); if(Math.random()<dt*60) sp.effekt.hauch({ x:sp.bx(p)+x+rnd(-0.8,0.8), y:rnd(0.5,3), z:zz+1 },'#ffffff',2,{ gross:0.5, vz:9, a:0.8, leben:0.6 }); }
    else if(an===7){ o.position.set(x,0,zz-0.3+raus*0.35); o.scale.setScalar(1.05); o.rotation.z = Math.sin(a*30)*0.04*(a<1 ? 1 : 0); }
  }
  frei(){ this.g.visible = false; }
}

export class DoorChaos extends Schiene {
  constructor(o){ super(o, INFO); this.R = 9; this._welt(); }
  mitte(){ return { x:0, y:1.5, z:-4, r:10 }; }
  bx(p){ return p.i*BAHN; }
  blattGeo(d){ return (this._bl ||= [])[d] ||= (()=>{ const W = 2.24, l = [teil(klotz(W,4.02,0.2,0.05,0.03),TF[d],mat4(W/2,0,0)), teil(klotz(W-0.5,1.35,0.08,0.05,0.02),new THREE.Color(TF[d]).multiplyScalar(0.62),mat4(W/2,0.3,0.1)), teil(new THREE.TorusGeometry(0.66,0.07,10,36),'#ffffff',mat4(W/2,2.55,0.1)), teil(K(0.12,16,12),'#ffe08a',mat4(W-0.28,1.9,0.2)), teil(Z(0.045,0.045,0.2,10),'#ffe08a',mat4(W-0.28,1.9,0.12,Math.PI/2,0,0))]; return fuege(l.map(t=>t.index ? t.toNonIndexed() : t)); })(); }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#3a2270', 0.0022);
    this.himmel = himmel({ oben:'#120a44', mitte:'#5a2a9a', glut:'#ff9a5a', unten:'#2a1458', glutH:6, sterne:0.9, wolken:'#c86ad8', sonne:{ d:[-0.35,0.32,-0.9], r:0.13, farbe:'#ffd88a', farbe2:'#ff6a9a', streifen:true } }); s.add(this.himmel);
    this.L = licht(s, { oben:'#f0e6ff', unten:'#7a4ab0', hemi:1.65, sonne:'#fff0dc', stark:2.5, bereich:15, von:[-7,20,13], gegen1:'#ff8ad0', gegen2:'#5fd8ff' });
    w.add(this.ferne = new THREE.Group()); this.ferne.add(this.stadt = neonstadt({ farben:['#ffb84a','#ff5fb0','#5fd8ff'], haus:['#1c1048','#2a1250'], dunst:'#4a2a80' }), this.autos = verkehr({}), this.kegel = scheinwerfer([[4.1,'#ffb84a'],[4.9,'#ff5fb0'],[5.6,'#5fd8ff']]));
    this.lm = stoff('#ffffff',{ vertexColors:true, side:THREE.DoubleSide }); this.gm = new THREE.MeshBasicMaterial({ vertexColors:true });
    this.nrGeo = new THREE.CircleGeometry(0.62,32); this.nrMat = TF.map((f,i)=>new THREE.MeshBasicMaterial({ transparent:true, map:leinwand(128,128,g=>{ g.fillStyle = '#1a1440'; g.beginPath(); g.arc(64,64,62,0,TAU); g.fill(); g.fillStyle = '#fff'; g.font = `900 78px ${SCHRIFT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i+1,64,69); }) }));
    this.xGeo = new THREE.PlaneGeometry(1.9,1.9); this.xMat = new THREE.MeshBasicMaterial({ transparent:true, map:leinwand(256,256,g=>{ g.lineCap = 'round'; for(const [f,b] of [['#ffffff',62],['#ff2440',40]]){ g.strokeStyle = f; g.lineWidth = b; g.beginPath(); g.moveTo(46,46); g.lineTo(210,210); g.moveTo(210,46); g.lineTo(46,210); g.stroke(); } }) });
    this.kammerGeo = new THREE.PlaneGeometry(2.9,4.7); this.kammerMat = new THREE.MeshStandardMaterial({ roughness:0.6, map:leinwand(256,384,g=>{ g.fillStyle = '#4a3a8a'; g.fillRect(0,0,256,384); for(let i=0;i<8;i++){ g.fillStyle = i%2 ? '#54439a' : '#43347e'; g.fillRect(i*32,0,32,384); } g.fillStyle = '#ffd23f'; g.fillRect(0,340,256,8); g.fillRect(0,36,256,8); }) });
    this.klickGeo = Q(2.7,4.6,0.8); this.klickMat = new THREE.MeshBasicMaterial({ visible:false }); this.zeigGeo = new THREE.ConeGeometry(0.36,0.6,4).rotateX(Math.PI); this.zeigMat = neon('#ffffff',1.7);
    this.bahn = new Bahn(this); this.buehne.add(this.bahn.g); this.bahnen = [this.bahn];
  }
  hudBau(H){ const d = document.createElement('div'); d.className = 'tc'; [2,3,4,5,'★'].forEach((n,i)=>{ const u = document.createElement('u'); u.textContent = n; if(i===4) u.className = 'z'; u.style.top = (1-i/4)*100+'%'; d.append(u); }); H.extra.append(d); this.sk = d; }

  // ----- Ablauf -----
  statistik(){ return { falsch:0, erste:0 }; }
  auszeichnungen(){ return [ { title:'Goldener Riecher', stat:'erste', min:2, text:v=>`${v} Räume auf Anhieb geschafft` }, { title:'Türen-Tester', stat:'falsch', min:3, text:v=>`${v} falsche Türen geöffnet` } ]; }
  aufbau(){ this.rang = 0; this.frist = 0; this.sieger = null; }
  platz(i){ return { x:i*BAHN, z:START, y:0, face:Math.PI }; }
  bereitgestellt(){
    const recht = TUEREN.map(n=>(Math.random()*n)|0);
    for(const p of this.players){ Object.assign(p, { r:0, st:'wahl', tt:0, tuer:-1, gag:-1, mark:0, ankunft:0, probiert:TUEREN.map(()=>[]), recht, beutel:mische([0,1,2,3,4,5,6,7]), fig:{ x:0, z:START, y:0, rx:0, rz:0, sy:1, sz:1 }, wart:0, stand_:0 }); p.wart = this._denk(p); }
    this.sk.querySelectorAll('i').forEach(e=>e.remove()); for(const p of this.players){ const e = p.sk = document.createElement('i'); e.style.setProperty('--c',p.m.color); if(p.m.skin) e.style.backgroundImage = `url(${thumbUrl(p.m.skin)})`; if(p.m.human!=null) e.className = 'ich'; this.sk.append(e); }
    const zwei = this.players.filter(p=>p.m.human!=null); this.zeigt = zwei.length ? zwei.slice(0,2) : [this.players[0]]; if(this.zeigt.length>1 && !this.bahnen[1]){ const b = new Bahn(this); this.buehne.add(b.g); this.bahnen.push(b); }
  }
  _denk(p){ const L = this.level; return rnd(0.35,0.8)+L.denk*rnd(0.8,3.4); }
  weit(p){ if(p.st==='ziel') return 4; const u = p.st==='durch' ? klemm(p.tt/T_DURCH,0,1) : 0; return p.r+Math.min(0.98,p.probiert[p.r].filter(Boolean).length*0.0+u); }
  rundenPunkte(p){ return this.players.length-this._rangVon(p); }
  _rangVon(p){ return p.ankunft || 1+this.players.filter(o=>o.ankunft || o!==p && !o.ankunft && (this.weit(o)>this.weit(p)+1e-6)).length; }
  _werten(){ super._werten(); for(const p of this.players){ p.pkt.hidden = false; p.pkt.textContent = '#'+this._rangVon(p); } }
  rundeText(w){ return [w[0].m.name, 'ist zuerst durch alle Türen!']; }
  statusText(me){ const p = me || this.zeigt?.[0]; if(this.frist>0) return [`Noch ${Math.ceil(this.frist)} Sekunden für die anderen`,this.frist<5]; return p.st==='ziel' ? 'Geschafft!' : `Raum ${p.r+1} von 4 · ${TUEREN[p.r]} Türen, eine ist richtig`; }
  spannung(){ return klemm(Math.max(0,...this.players.map(p=>this.weit(p)))/4,0,1); }
  regie(dt){
    if(this.frist>0){ this.frist -= dt; } const fertig = this.players.filter(p=>p.st==='ziel'); if(fertig.length && (this.frist<=0 || fertig.length>=this.players.length)){ const s = fertig.find(p=>p.ankunft===1); if(this.players.every(p=>p.st!=='ziel' || p.tt>1.9)) this.rundeVorbei([s]); }
  }
  tat(p, w){ const d = parseInt(w,10), n = TUEREN[p.r]; if(this.phase!=='play' || p.st!=='wahl' || !(d>=0 && d<n) || p.probiert[p.r][d]) return; p.tuer = d; p.mark = d; p.st = 'hin'; p.tt = 0; p.vonX = p.fig.x; p.vonZ = p.fig.z; }
  zug(p, dt){
    const F = p.fig, zr = -p.r*P, spielt = this.phase==='play'; p.tt += dt; p.moving = false; let v = 0; Object.assign(F,{ y:0, rx:0, rz:0, sy:1, sz:1, dreh:0 });
    if(p.st==='wahl'){ F.x = zu(F.x,0,10,dt); F.z = zr+START; p.face = Math.PI; if(spielt && p.bot && p.r<4){ p.wart -= dt; if(p.wart<=0){ const l = []; for(let d=0;d<TUEREN[p.r];d++) if(!p.probiert[p.r][d]) l.push(d); this.tat(p,String(pick(l))); p.wart = this._denk(p); } } }
    else if(p.st==='hin'){ const x = xTuer(p.r,p.tuer), u = klemm(p.tt/T_HIN,0,1), k = u*u*(3-2*u)*0.5+u*0.5, ax = F.x, az = F.z; F.x = p.vonX+(x-p.vonX)*k; F.z = p.vonZ+(zr+VOR-p.vonZ)*k; p.face = Math.atan2(F.x-ax,F.z-az); v = 9; p.moving = true; if(u>=1){ p.st = 'auf'; p.tt = 0; if(this.da(p)) this.klang.ton(420,0.16,{ vol:0.1, zu:0.6 }); } }
    else if(p.st==='auf'){ p.face = Math.PI; p.armT = 0.1; if(p.tt>=T_AUF){ p.tt = 0; if(p.tuer===p.recht[p.r]){ p.st = 'durch'; p.vonX = F.x; p.vonZ = F.z; if(!p.probiert[p.r].some(Boolean)) p.stats.erste++; if(this.da(p)){ this.klang.gut(); this.banner('Richtig!','',650,'#8dffa8'); } } else { p.st = 'gag'; p.stats.falsch++; p.probiert[p.r][p.tuer] = true; if(!p.beutel.length) p.beutel = mische([0,1,2,3,4,5,6,7]); p.gag = p.beutel.pop(); this._gagTon(p); } } }
    else if(p.st==='gag'){ this._gagPos(p,F,zr); if(p.tt>=T_GAG){ p.st = 'zur'; p.tt = 0; p.vonX = F.x; p.vonZ = F.z; if(this.da(p)) this.klang.rausch(0.12,{ vol:0.2, f:500, bis:90 }); } }
    else if(p.st==='zur'){ const u = klemm(p.tt/T_ZUR,0,1), k = weich(u), ax = F.x, az = F.z; F.x = p.vonX*(1-k); F.z = p.vonZ+(zr+START-p.vonZ)*k; const l = Math.hypot(F.x-ax,F.z-az); if(l>0.02){ p.face = Math.atan2(F.x-ax,F.z-az); p.moving = true; v = 7; } if(u>=1){ p.st = 'wahl'; p.tt = 0; p.gag = -1; p.tuer = -1; const n = TUEREN[p.r]; for(let i=0;i<n && p.probiert[p.r][p.mark];i++) p.mark = (p.mark+1)%n; } }
    else if(p.st==='durch'){ const u = klemm(p.tt/T_DURCH,0,1), nz = zr-P+(p.r===3 ? 5.2 : START); F.z = p.vonZ+(nz-p.vonZ)*u; F.x = p.vonX*(1-weich((u-0.45)/0.55)); p.face = Math.PI+(p.vonX ? Math.sign(p.vonX)*0.5*Math.sin(weich((u-0.45)/0.55)*Math.PI) : 0); p.moving = true; v = 9; if(u>=1) this._weiter(p); }
    else if(p.st==='ziel'){ const u = klemm(p.tt/T_REIHE,0,1), k = u*(2-u), x = xZiel(p.ankunft), ax = F.x, az = F.z; F.x = p.vonX+(x-p.vonX)*k; F.z = p.vonZ+(zr+1.4-p.vonZ)*k; if(u<1){ p.face = Math.atan2(F.x-ax,F.z-az); p.moving = true; v = 7; } else { p.face = 0; F.y = Math.abs(Math.sin((p.tt-T_REIHE)*6))*0.5*Math.max(0.35,1-(p.tt-T_REIHE)*0.12); } }
    p.pos.x = this.bx(p)+F.x; p.pos.z = F.z; p.y = 0; p.vel.set(0,0,v);
  }
  _weiter(p){
    p.r++; p.tt = 0; p.tuer = -1; p.mark = 0; p.wart = this._denk(p)*0.8;
    if(p.r<4){ p.st = 'wahl'; return; } p.st = 'ziel'; p.ankunft = ++this.rang; p.vonX = p.fig.x; p.vonZ = p.fig.z; p.c.cheer(); p.pkt.hidden = false; this.stand(p,'#'+p.ankunft); this.feed(p.ankunft===1 ? `${p.m.name} ist als Erster durch!` : `${p.m.name} ist auf Platz ${p.ankunft}`,p.m.color); if(p.ankunft===1) this.frist = FRIST;
    const h = this._gastgeber(p); if(h && h!==p){ this.klang.gut(); this.effekt.konfetti({ x:this._ox(h)+p.fig.x, y:3, z:p.pos.z+(this.bahnen[this.zeigt.indexOf(h)]?.zz||0) },26); }
    if(this.da(p)){ this.klang.finale(); this.effekt.konfetti({ x:p.pos.x, y:3, z:p.pos.z },70); this.banner(p.ankunft===1 ? 'Erster!' : `Platz ${p.ankunft}`,p.ankunft===1 ? 'Durch alle Türen' : 'Geschafft',1800,p.ankunft===1 ? '#ffd23f' : ''); } else if(p.ankunft===1) this.klang.alarm();
  }
  /** In wessen Bahn ist p gerade zu sehen? In der eigenen, oder als Gast im Ziel eines Spielers, der schon dort steht. Nur für die Anzeige */
  _gastgeber(p){ if(this.zeigt.includes(p)) return p; if(p.st!=='ziel' && !(p.st==='durch' && p.r===3 && p.tt>T_DURCH*0.3)) return null; return this.zeigt.find(q=>q.st==='ziel') || null; }
  vorbei(sieger){ for(const p of sieger){ const h = this._gastgeber(p); if(h && h!==p) this.effekt.konfetti({ x:this._ox(h)+p.fig.x, y:2, z:p.pos.z },60); } }
  /** Wird diese Bahn gerade gezeigt? Nur für Töne und Effekte */
  da(p){ return !!this.zeigt?.includes(p); }
  _gagTon(p){
    if(!this.da(p)) return; const k = this.klang, g = p.gag, o = { x:p.pos.x, y:1.6, z:p.pos.z-0.6 }; this.banner(GAGS[g],'',1000,'#ffd98a');
    if(g===0){ k.boing(); k.treffer(0.6); this.effekt.funken(o,['#ffffff','#ff5a6e'],18,{ v:5 }); this.ruettel(0.6); } else if(g===1){ k.rausch(1.0,{ vol:0.35, f:1800, bis:160 }); this.ruettel(0.5); } else if(g===2){ k.ton(130,0.25,{ art:'square', vol:0.16, zu:0.6 }); k.ton(900,0.5,{ art:'sine', vol:0.06, nach:0.1 }); this.effekt.funken(o,['#ffd23f'],14,{ v:3 }); this.ruettel(0.5); }
    else if(g===3){ for(const n of [0,0.22]) k.ton(310,0.2,{ art:'sawtooth', vol:0.14, zu:0.72, nach:n }); } else if(g===4){ k.ton(180,0.9,{ art:'sine', vol:0.2, zu:2.4 }); k.ton(188,0.9,{ art:'triangle', vol:0.1, zu:2.2 }); } else if(g===5){ k.ton(1200,0.4,{ art:'square', vol:0.03, zu:1.3 }); p.knall = true; } else if(g===6){ k.rausch(1.2,{ vol:0.22, art:'bandpass', f:900, bis:3200 }); } else { k.ton(520,0.14,{ art:'square', vol:0.08 }); k.ton(390,0.3,{ art:'square', vol:0.08, nach:0.16 }); }
  }
  _gagPos(p, F, zr){
    const g = p.gag, a = p.tt, x = xTuer(p.r,p.tuer), z0 = zr+VOR, flug = (weit,h,t0=0.12,T=0.6)=>{ const u = klemm((a-t0)/T,0,1); F.z = z0+weit*(1-(1-u)*(1-u)); F.y = Math.sin(u*Math.PI)*h; return u; }; F.x = x; F.z = z0; p.face = Math.PI;
    if(g===0){ const u = flug(6.4,1.7); F.rx = u<1 ? u*TAU : -1.4*(1-weich((a-1.25)/0.35)); if(u>=1) F.y = 0.15; }
    else if(g===1){ const u = flug(6.6,0.9,0.08,0.8); F.rz = Math.sin(a*9)*0.8*(1-weich((a-1.1)/0.4)); F.rx = -0.9*(1-weich((a-1.1)/0.4))*Math.min(1,a*6); F.x = x*(1-u*0.25); }
    else if(g===2){ F.z = z0-0.55*weich(a/0.1)*(1-weich((a-0.4)/0.3)); F.sz = a<0.45 ? 0.4 : 0.4+0.6*weich((a-0.45)/0.3); F.sy = 1+(1-F.sz)*0.3; F.rx = -1.45*weich((a-0.5)/0.25)*(1-weich((a-1.3)/0.35)); }
    else if(g===3){ flug(3.8,0.8,0.14,0.4); F.rz = Math.sin(a*16)*0.25*Math.exp(-a*1.5); }
    else if(g===4){ flug(3.4,1.5,0.12,0.45); F.rz = Math.sin(a*60)*0.09; F.sy = a<0.5 ? 1.18 : 1; }
    else if(g===5){ if(a>0.42){ const u = flug(5.6,2.3,0.42,0.6); F.rx = u<1 ? -u*TAU : 0; } else F.rz = Math.sin(a*40)*0.05; }
    else if(g===6){ flug(5.2,0,0.3,1.0); }
    else if(g===7){ p.face = a<0.5 ? Math.PI : 0; F.z = z0+1.2*weich((a-0.3)/0.3); F.sy = 1-0.18*Math.sin(klemm((a-0.3)/0.5,0,1)*Math.PI); F.rz = a>0.7 ? Math.sin(a*8)*0.08 : 0; }
  }

  // ----- Eingaben -----
  druck(p, a){ if(p.st!=='wahl') return; const n = TUEREN[p.r]; if(a===0){ this.will(p,p.mark); return; } if(a!==1 && a!==-1) return; let m = p.mark; for(let i=0;i<n;i++){ m = (m+a+n)%n; if(!p.probiert[p.r][m]) break; } p.mark = m; this.klang.tick(0.9); }
  taste(e){ const z = /^(?:Digit|Numpad)([1-5])$/.exec(e.code), me = this._me(); if(z && me && this.phase==='play' && !this.zweiMenschen()){ const d = +z[1]-1; if(me.st==='wahl' && d<TUEREN[me.r] && !me.probiert[me.r][d]) this.will(me,d); return; } super.taste(e); }
  _unter(x, y, p){ const b = this.bahnen[this.zeigt.indexOf(p)], q = b?.raum[p.r]; if(!q?.tuer.length) return -1; return this.strahl(x,y,q.tuer.map(d=>d.klick))?.object.userData.d ?? -1; }
  klick(x, y, e){ const p = this._me(); if(!p || p.st!=='wahl') return; const d = e.isTrusted===false && !e.detail ? p.mark : this._unter(x,y,p); if(d>=0) this.will(p,d); }

  // ----- Anzeige -----
  optik(dt){
    const t = this.t; if(this.phase==='end' && this.sieger?.[0] && !this.zeigt.some(q=>q.st==='ziel') && this.phaseT>0.5){ this.zeigt = [this.sieger[0]]; this._kp = null; } const zwei = this.zeigt.length>1; this.bahnen.forEach((b,i)=>{ const p = this.zeigt[i]; if(!p) return b.frei(); if(b.p!==p){ b.p = p; b.zz = 0; } b.optik(dt,p,t); b.zz = zwei ? zu(b.zz,Math.min(p.r+(p.st==='durch' ? 1 : 0),4)*P,5,dt) : 0; b.g.position.set(this._ox(p),0,b.zz); });
    const me = this.zeigt[0]; if(me && me.m.human===0 && me.st==='wahl' && !zwei && !istTouch() && this.mouse.inside && this.phase==='play' && (this.mouse.x!==this._mx || this.mouse.y!==this._my)){ this._mx = this.mouse.x; this._my = this.mouse.y; const d = this._unter(this.mouse.x,this.mouse.y,me); if(d>=0 && !me.probiert[me.r][d] && d!==me.mark){ me.mark = d; this.klang.tick(0.9); } document.body.style.cursor = d>=0 ? 'pointer' : ''; }
    for(const p of this.zeigt) if(p.st==='gag' && p.gag===5 && p.tt>0.42 && p.knall){ p.knall = false; const o = { x:p.pos.x, y:1.4, z:p.pos.z-0.6 }; this.klang.knall(0.8); this.effekt.ausbruch(o,'#ff9a3a',1.5); this.effekt.hauch(o,'#2a2438',16,{ gross:1.7, v:3, hoch:2, leben:1.2, a:0.8 }); this.ruettel(0.9); } else if(p.st!=='gag' && p.gag===5 && p.st==='zur' && Math.random()<dt*22) this.effekt.hauch({ x:p.pos.x, y:1.6, z:p.pos.z },'#3a3448',1,{ gross:0.6, hoch:1.4, a:0.6, leben:0.8 });
    if(me){ const b = this.L.sonne, x = zwei ? 0 : this._ox(me), z = zwei ? 0 : this._zk ?? 0; b.position.set(x-7,20,z+13); b.target.position.set(x,0,z-2); this.ferne.position.set(x,0,z); this.himmel.position.set(x,0,z); }
    for(const p of this.players){ const h = this.weit(p), n = this.players.filter(o=>o.i<p.i && Math.abs(this.weit(o)-h)<0.2).length; p._h = zu(p._h ?? 0,h,7,dt); p.sk.style.top = (1-p._h/4)*100+'%'; p.sk.style.marginLeft = (p.m.human!=null ? -58 : -52)-n*24+'px'; }
    this.himmel.material.uniforms.uT.value = this.stadt.material.uniforms.uT.value = this.autos.material.uniforms.uT.value = t; this.kegel.userData.tick(t); this.uhr(this.phase==='play' && this.frist>0 ? this.frist : null,FRIST);
  }
  aufraeumen(){ document.body.style.cursor = ''; this._zk = null; this._kp = null; }
  _ox(p){ if(this.zeigt.length>1) return (this.zeigt.indexOf(p)-0.5)*20.5; return this.bx(p); }
  figur(p, dt){
    const F = p.fig, b = p.body, h = this._gastgeber(p); b.visible = !!h; p.ring.visible = !!h && p.st!=='gag'; if(!h) return; const q = this.bahnen[this.zeigt.indexOf(h)], dx = this._ox(h)-this.bx(p); b.position.x += dx; b.position.z += q?.zz||0; p.ring.position.x += dx; p.ring.position.z += q?.zz||0;
    if(!F) return; if(p.st==='gag' || p.st==='ziel'){ b.position.y += F.y+(Math.abs(F.rx)>1 ? 0.5*Math.min(1,Math.abs(Math.sin(F.rx))) : 0); b.rotation.x += F.rx; b.rotation.z += F.rz; b.scale.y *= F.sy; b.scale.z *= F.sz; }
  }
  _hudStep(){ super._hudStep(); for(const p of this.players) if(!this.zeigt || !this._gastgeber(p) || this.zeigt.length<2 && p.st!=='ziel') p.tag.style.opacity = 0; }
  kamera(dt, cam){
    const hk = cam.aspect<1.25 ? 1.25/cam.aspect : 1; if(this.zeigt.length>1){ this._fov(cam,44); cam.position.set(0,11*hk,22*hk); cam.lookAt(0,1.6,-3); return true; }
    const p = this.zeigt[0], F = p.fig, x = this.bx(p); this._fov(cam,52); const mx = this.mouse.inside && !istTouch() ? this.mouse.x : 0, zr = -p.r*P; let A, B, k = 4;
    if(p.st==='durch'){ const u = klemm(p.tt/T_DURCH,0,1); A = V(x+F.x,2.5,F.z+4.6); B = V(x+F.x*0.6,2.0,F.z-5); k = 9; }
    else if(p.st==='ziel'){ A = V(x+Math.sin(this.t*0.4)*2.2,3.0,zr+1.4+(this.players.length>5 ? 10.6 : 8.8)*hk); B = V(x,1.9,zr); k = 3; }
    else { const nah = p.st==='gag' || p.st==='auf' ? 1 : 0, tx = p.tuer>=0 && nah ? xTuer(p.r,p.tuer) : 0; A = V(x+mx*0.8+tx*0.45,3.7-nah*0.4,zr+START+(6.4-nah*2.2)*hk); B = V(x+mx*0.4+tx*0.6,2.3,zr-6); if(p.tt<0.6 && p.st==='wahl') k = 5; }
    const q = 1-Math.exp(-dt*k); this._kp = (this._kp||A.clone()).lerp(A,q); this._kl = (this._kl||B.clone()).lerp(B,q); this._zk = this._kl.z+4; cam.position.copy(this._kp); cam.lookAt(this._kl); return true;
  }
}
