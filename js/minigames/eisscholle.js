// Minispiel „Eisscholle“ (alle gegen alle, 2–8 Spieler).
// Alle stehen auf einer rutschigen Eisscholle in einem Kältebecken hoch über Neustadt und schubsen sich ins Wasser.
// Die Scholle bricht mit der Zeit vom Rand her ab, dazu kommen Ereignisse: Löcher, Schneesturm von wechselnden Seiten,
// rutschende Pinguine, Eiszapfen von oben und ein Wal, der die Scholle ankippt. Wer zuletzt noch steht, gewinnt.
//
// Benutzung (siehe eisscholle.html / js/eisscholle.js), gleiche Schnittstelle wie die anderen Minispiele:
//   const mg = new IceFloe({ getVolume:()=>0.6 });
//   renderPass.scene = mg.scene;
//   mg.start({ players, difficulty:'normal', onFinish:ranking=>…, onAgain, onExit });
//   jedes Frame: mg.update(dt, camera);
//   players: [{ id, name, color, skin, bot, human:0|1 }]
//   ranking: [{ id, name, color, skin, place }] – Platz 1 zuerst
//
// Die Spiellogik (_step) arbeitet nur mit Eingaben pro Spieler. Für den Online-Modus läuft sie später nur beim Host.
//
// Aufbau der Scholle: viele unregelmäßige Eisplatten (Voronoi-Zellen). Welche Platte unter einem Punkt liegt,
// ist einfach die mit der nächsten Mitte. So lassen sich beliebige Stücke und Löcher herausbrechen.
// Alles auf der Scholle (Figuren, Ringe, Warnzeichen) hängt in `deck`, damit es beim Kippen mitgeht.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCharacter } from '../characters.js';
import { showIntro, showPodium, announceOne, getFx, pickAwards, fuehrerKrone } from './common.js';
import { zeigeTafel, TAFEL_ZEIT } from './tafel.js';
import { mische, istMensch, eingabe, blickVon, kosmetik } from './netz.js';
import { neu, leise, spielZeit, zeitlupe, zeitlupeAus, nxRoot, geisterLeiste, geisterLook, geistTasten, geistFlugText, geistAktionText, createEmotes, istTouch } from './neu.js';
import { ActionMusik } from './actionmusik.js';
import { vibriere } from '../controller.js';
import { createZoom, hinterKopf, geistKamera, siegerKamera } from './kamera.js';

export const INFO = {
  id:'eisscholle', name:'Ice Punch', kategorie:'Alle gegen alle', spieler:[2,8],
  regeln:'Schubs die anderen von der Eisscholle. Sie wird immer kleiner, dazu kommen Löcher, Schneestürme und Pinguine. Wer länger steht, bekommt mehr Punkte. Nach drei Runden gewinnt, wer die meisten hat.',
};

const V = (x,y,z)=>new THREE.Vector3(x,y,z);
const rnd = (a,b)=>a + Math.random()*(b-a);
const pick = a=>a[(Math.random()*a.length)|0];
const winkel = d=>Math.atan2(Math.sin(d), Math.cos(d));

// ---------- Maße und Werte ----------
const floeR = n=>[8,8,8.4,9.2,10,10.8,11.5,12.2,12.8][n] ?? 12.8;     // Radius der Scholle je Spielerzahl
const dauer = n=>46 + n*4;               // nach so vielen Sekunden ist nur noch ein kleiner Rest übrig
const RUNDEN = 3;                        // Punkte je Runde: so viele, wie andere vor einem rausgeflogen sind
const ZELLE = 1.75;                      // ungefähre Größe einer Eisplatte
const MASKE = 18;                        // halbe Kantenlänge der Karte „wo ist Eis“ für Schaum und Uferfarbe
const WIND_V = 12;                       // Tempo der Flocken im Sturm (m/s): langsam genug, um die Richtung zu sehen
const WASSER = -0.85, BECKEN = 30;       // Wasserhöhe, Radius des Beckens
const CHAR_SCALE = 1.25, R_PLAYER = 0.5, STRIDE = 2.0;
let SPEED = 6, GRAV = 20; const JUMP = 6.6, JUMP_CD = 0.9;
let A_LAUF = 12, A_STEH = 4.5; const A_LUFT = 2.5;                          // Haftung auf dem Eis (m/s²): klein = rutschig
let PUSH = 6.8; const PUSH_R = 2.25, PUSH_W = 1.05, PUSH_CD = 0.9, STUN = 0.29;   // PUSH = Wucht des Stoßes
// Sonderregeln: Ab Runde 2 zieht jede Runde eine Karte, die ein paar Werte ändert
const KARTEN = [
  { name:'Doppelte Wucht', text:'Jeder Schubs fliegt viel weiter', PUSH:9.8 },
  { name:'Stollenschuhe', text:'Endlich Halt auf dem Eis', A_LAUF:30, A_STEH:24, SPEED:6.6 },
  { name:'Turbo', text:'Alle rutschen viel schneller', SPEED:8, A_LAUF:15 },
  { name:'Mondsprung', text:'Kaum Schwerkraft, alle springen riesig weit', GRAV:9.5 },
];
const setzeKarte = k=>{ ({ SPEED, GRAV, A_LAUF, A_STEH, PUSH } = { SPEED:6, GRAV:20, A_LAUF:12, A_STEH:4.5, PUSH:6.8, ...k }); return k; };
const SCHUTZ = 1.1;                      // nach einem Treffer wirken weitere Stöße kurz nur halb, damit niemand chancenlos durchgereicht wird
const WARN_RISS = 2.1;                   // so lange leuchten Risse, bevor eine Platte wegbricht
const STURM_KRAFT = 5.2, STURM_T = 6.5, STURM_WARN = 2;
const PINGU_V = 13, PINGU_STOSS = 8.5, PINGU_WARN = 1.7;
const ZAPFEN_WARN = 1.7, ZAPFEN_R = 2.5;
const WAL_WARN = 2.4, WAL_T = 3.2, KIPP = 0.062, KIPP_KRAFT = 4.6;
const GEIST_SPEED = 11, BALL_V = 19, BALL_G = 9, BALL_CD = 2.4, BALL_STOSS = 5;

const BOT_LEVEL = {
  easy:   { think:0.34, speed:0.84, lust:0.35, drauf:0.16, fehler:0.55, reflex:0.3 },
  normal: { think:0.22, speed:0.93, lust:0.6,  drauf:0.32, fehler:0.3,  reflex:0.55 },
  hard:   { think:0.13, speed:1.0,  lust:0.85, drauf:0.55, fehler:0.12, reflex:0.8 },
  pro:    { think:0.08, speed:1.0,  lust:1.0,  drauf:0.75, fehler:0.03, reflex:0.95 },
};

// ---------- Ton ----------
class Sfx {
  constructor(getVolume){ this.getVolume = getVolume || (()=>0.6); this.ctx = null; }
  _c(){
    if(!this.ctx){ try{
      const c = this.ctx = new (window.AudioContext||window.webkitAudioContext)(); this.out = c.createGain(); this.out.connect(c.destination);
      // Dauer-Rauschen für den Sturm
      const len = c.sampleRate*3, b = c.createBuffer(1, len, c.sampleRate), ch = b.getChannelData(0); let l = 0;
      for(let i=0;i<len;i++){ l = l*0.97 + (Math.random()*2-1)*0.03; ch[i] = l*5; }
      const s = c.createBufferSource(); s.buffer = b; s.loop = true; this.windF = c.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 500; this.windF.Q.value = 0.8;
      this.windG = c.createGain(); this.windG.gain.value = 0; s.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.out); s.start();
    }catch(e){ this.ctx = null; return null; } }
    if(this.ctx.state==='suspended') this.ctx.resume();
    this.out.gain.value = this.getVolume()*leise(0.32);
    return this.ctx;
  }
  tone(freq, dur, { type='triangle', vol=0.12, slide=0, delay=0 }={}){
    const c = this._c(); if(!c) return; const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq*slide), t+dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t+dur+0.02);
  }
  noise(dur, { vol=0.4, freq=900, type='lowpass', end=80, delay=0 }={}){
    const c = this._c(); if(!c) return; const t = c.currentTime + delay;
    const len = Math.floor(c.sampleRate*dur), b = c.createBuffer(1, len, c.sampleRate), ch = b.getChannelData(0);
    for(let i=0;i<len;i++) ch[i] = (Math.random()*2-1)*Math.pow(1-i/len, 2);
    const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(40,end), t+dur);
    const g = c.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(this.out); s.start(t);
  }
  wind(v){ if(!this.ctx) return; const t = this.ctx.currentTime; this.windG.gain.setTargetAtTime(v*0.7, t, 0.3); this.windF.frequency.setTargetAtTime(350 + v*700 + Math.sin(t*2.3)*120*v, t, 0.2); }
  jump(){ this.tone(260, 0.18, { vol:0.09, slide:2 }); }
  whiff(){ this.noise(0.16, { vol:0.14, freq:2600, type:'bandpass', end:700 }); }
  /** dumpfer Schlag, wenn es die eigene Figur trifft */
  wumms(k){ this.tone(88, 0.26, { type:'sine', vol:0.4*k, slide:0.4 }); this.noise(0.1, { vol:0.2*k, freq:700, end:90 }); }
  hit(k){ this.tone(150, 0.16, { type:'sine', vol:0.3+k*0.15, slide:0.5 }); this.noise(0.12, { vol:0.25+k*0.2, freq:1800, end:200 }); }
  crack(){ for(let i=0;i<4;i++) this.tone(1500+Math.random()*1800, 0.05, { type:'square', vol:0.035, delay:i*0.07+Math.random()*0.04 }); this.noise(0.25, { vol:0.16, freq:5000, type:'highpass', end:2000 }); }
  brk(){ this.noise(0.7, { vol:0.4, freq:900, end:70 }); this.tone(75, 0.6, { type:'sine', vol:0.28, slide:0.5 }); for(let i=0;i<5;i++) this.tone(1800+Math.random()*2200, 0.12, { type:'sine', vol:0.03, delay:Math.random()*0.3 }); }
  splash(){ this.noise(0.8, { vol:0.45, freq:3200, end:250 }); this.tone(420, 0.35, { type:'sine', vol:0.12, slide:0.25 }); [700,900,1150].forEach((f,i)=>this.tone(f, 0.08, { type:'sine', vol:0.05, slide:1.5, delay:0.35+i*0.1 })); }
  alarm(){ [660,880].forEach((f,i)=>this.tone(f, 0.16, { type:'square', vol:0.05, delay:i*0.17 })); }
  quak(){ this.tone(520, 0.14, { type:'sawtooth', vol:0.08, slide:0.7 }); this.tone(620, 0.2, { type:'sawtooth', vol:0.08, slide:0.6, delay:0.16 }); }
  wal(){ this.tone(140, 1.5, { type:'sine', vol:0.28, slide:2.1 }); this.tone(210, 1.2, { type:'sine', vol:0.14, slide:0.6, delay:0.5 }); }
  rumms(){ this.tone(60, 0.9, { type:'sine', vol:0.5, slide:0.5 }); this.noise(0.8, { vol:0.4, freq:500, end:60 }); }
  ball(){ this.noise(0.14, { vol:0.16, freq:3000, type:'bandpass', end:900 }); }
  puff(){ this.noise(0.22, { vol:0.28, freq:2200, end:300 }); }
  finale(){ [523,659,784,1046].forEach((f,i)=>this.tone(f, 0.3, { vol:0.13, delay:i*0.1 })); }
}

// ---------- Hilfen ----------
function canvasTex(w,h,draw){ const c=document.createElement('canvas'); c.width=w; c.height=h; draw(c.getContext('2d'),w,h); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t; }
const glowMat = (r,g,b,o={})=>new THREE.MeshBasicMaterial({ color:new THREE.Color(r,g,b), ...o });
/** Geometrie einfärben (Vertexfarben) und verschieben, zum Zusammenfügen */
function teil(geo, farbe, m){
  const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); if(m) g.applyMatrix4(m);
  const c = new THREE.Color(farbe), n = g.attributes.position.count, a = new Float32Array(n*3); for(let i=0;i<n;i++){ a[i*3]=c.r; a[i*3+1]=c.g; a[i*3+2]=c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const mat4 = (x,y,z, rx=0,ry=0,rz=0, sx=1,sy=sx,sz=sx)=>new THREE.Matrix4().compose(V(x,y,z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)), V(sx,sy,sz));

/** Pinguin (aufrecht, schaut nach +z, Füße bei y=0, ca. 1,5 m groß) mit großen Augen, Leuchtschal und Bommelmütze */
function pinguinGeo(schal='#ff3f98', muetze=false){
  const S = (r,w=20,h=14)=>new THREE.SphereGeometry(r,w,h), neon = new THREE.Color(schal).multiplyScalar(1.9);
  const t = [
    teil(S(0.5), '#182044', mat4(0,0.56,0, 0,0,0, 0.94,1.12,0.88)), teil(S(0.44,32,22), '#eef2ff', mat4(0,0.5,0.17, 0,0,0, 0.86,1.06,0.74)),
    teil(S(0.39), '#182044', mat4(0,1.2,0.02)), teil(S(0.17), '#ffffff', mat4(-0.145,1.27,0.26, 0,0,0, 0.95,1.1,0.8)), teil(S(0.17), '#ffffff', mat4(0.145,1.27,0.26, 0,0,0, 0.95,1.1,0.8)),
    teil(new THREE.ConeGeometry(0.12,0.28,12), '#ffa22e', mat4(0,1.1,0.48, Math.PI/2,0,0, 1.25,1,0.7)),
    teil(S(0.2), '#182044', mat4(-0.53,0.62,0, 0,0,-0.5, 0.4,1.7,0.9)), teil(S(0.2), '#182044', mat4(0.53,0.62,0, 0,0,0.5, 0.4,1.7,0.9)),
    teil(S(0.17,12,8), '#ffa22e', mat4(-0.2,0.05,0.18, 0,0,0, 1,0.4,1.5)), teil(S(0.17,12,8), '#ffa22e', mat4(0.2,0.05,0.18, 0,0,0, 1,0.4,1.5)),
    teil(new THREE.TorusGeometry(0.34,0.085,8,24), neon, mat4(0,0.92,0.02, Math.PI/2,0,0)), teil(new THREE.BoxGeometry(0.15,0.4,0.07), neon, mat4(0.2,0.7,0.42, -0.15,0,0.12)),
  ];
  for(const x of [-0.15,0.15]) t.push(teil(S(0.075,14,10), '#070914', mat4(x*0.9,1.26,0.365, 0,0,0, 1,1.15,0.7)), teil(S(0.024,8,6), '#ffffff', mat4(x*0.9+0.025,1.3,0.415)));
  if(muetze) t.push(teil(new THREE.SphereGeometry(0.4,20,10,0,Math.PI*2,0,Math.PI/2), new THREE.Color(schal).multiplyScalar(0.8), mat4(0,1.36,-0.05, -0.18,0,0)), teil(new THREE.TorusGeometry(0.375,0.06,8,24), '#ffffff', mat4(0,1.42,-0.03, Math.PI/2-0.18,0,0)), teil(S(0.12,12,8), '#ffffff', mat4(0,1.8,-0.12)));
  return mergeGeometries(t);
}
/** Dicker freundlicher Wal, schaut nach +z */
function walModell(){
  const g = new THREE.Group(), S = r=>new THREE.SphereGeometry(r,36,24), t = [
    teil(S(1), '#2a4aa8', mat4(0,0.1,0, 0,0,0, 2.6,2.0,4.6)), teil(S(1), '#2a4aa8', mat4(0,0.2,-3.4, 0.16,0,0, 1.35,1.05,2.8)), teil(S(1), '#d8ecff', mat4(0,-0.5,0.55, 0,0,0, 2.34,1.6,4.3)),
    teil(S(1), '#2a4aa8', mat4(-3.0,-0.5,0.9, 0,0.5,0.3, 1.5,0.22,0.8)), teil(S(1), '#2a4aa8', mat4(3.0,-0.5,0.9, 0,-0.5,-0.3, 1.5,0.22,0.8)) ];
  for(const x of [-1,1]) t.push(teil(S(0.42), '#0a0d22', mat4(x*1.93,0.35,2.75)), teil(S(0.14), '#ffffff', mat4(x*2.12,0.55,3.08)), teil(S(0.24), '#ff8fc0', mat4(x*2.0,-0.32,3.05, 0,0,0, 0.5,0.7,1)));
  g.add(new THREE.Mesh(mergeGeometries(t), new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.3, emissive:'#16307e', emissiveIntensity:0.5 })));
  for(const s of [-1,1]) for(let i=0;i<5;i++){ const l = new THREE.Mesh(new THREE.SphereGeometry(0.13-i*0.013,10,8), glowMat(0.4,2.2,3)); l.position.set(s*(2.42-i*i*0.09), 0.95-i*0.02, 1.3-i*1.05); g.add(l); }
  const fluke = new THREE.Group(); fluke.position.set(0,0.5,-5.8); const fm = new THREE.MeshStandardMaterial({ color:'#2a4aa8', roughness:0.3, emissive:'#16307e', emissiveIntensity:0.5 });
  for(const s of [-1,1]){ const f = new THREE.Mesh(S(1), fm); f.scale.set(1.6,0.18,0.75); f.position.set(s*1.2,0,-0.5); f.rotation.y = s*0.45; fluke.add(f); } g.add(fluke); g.userData.fluke = fluke; return g;
}

/** Nachthimmel als GLSL: Farbverlauf, Mond und Polarlicht. Der Himmel und die Spiegelung im Wasser nutzen dieselbe Funktion. */
const MOND = V(-0.62,0.34,-0.71).normalize();
const NACHT = `
  float nh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float nn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(nh(i),nh(i+vec2(1,0)),f.x),mix(nh(i+vec2(0,1)),nh(i+vec2(1,1)),f.x),f.y); }
  vec3 band(vec2 k,float h,float t,float z,float hoch,vec3 unten,vec3 oben){
    float b=z+.075*(nn(k*1.7+t*.05+z*9.)-.5)*4.*.5+.03*sin(k.x*7.+t*.3), d=h-b, m=smoothstep(.30,.62,nn(k*1.3-t*.03+z*21.));
    float s=.35+.65*nn(k*17.+vec2(t*.25,-t*.2)+z*5.)*(.6+.8*nn(k*46.+t*.4)); return mix(unten,oben,smoothstep(0.,hoch,d))*smoothstep(-.012,.02,d)*exp(-max(d,0.)/hoch*2.1)*s*m; }
  vec3 nacht(vec3 d,float t){
    float h=max(d.y,0.); vec3 c=mix(vec3(.085,.075,.24),vec3(.006,.014,.060),smoothstep(0.,.55,h)); c+=vec3(.30,.07,.30)*exp(-h*11.)*.62+vec3(.02,.16,.26)*exp(-h*5.)*.5;
    vec2 k=normalize(d.xz+1e-5); c+=band(k,h,t,.17,.26,vec3(.05,1.,.55),vec3(.30,.20,1.))*.95+band(k.yx,h,t*1.2+40.,.34,.34,vec3(.05,.75,.85),vec3(.75,.15,.9))*.65;
    float m=dot(d,vec3(${MOND.toArray().map(v=>v.toFixed(4)).join(',')})); c+=vec3(.42,.58,1.)*(pow(max(m,0.),90.)*.35+pow(max(m,0.),900.)*.5); return c; }`;

// ---------- Welt: Kältebecken über der Stadt ----------
function buildArena(){
  const scene = new THREE.Scene();
  const fogWarm = new THREE.Color('#2a3f86'), fogEis = new THREE.Color('#8fb4ea');
  scene.fog = new THREE.FogExp2(fogWarm.clone(), 0.0018);
  // Himmelskugel (nicht in world: bleibt sichtbar, wenn die Umgebungsspiegelung erzeugt wird)
  const himmel = new THREE.Mesh(new THREE.SphereGeometry(900,48,32), new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false, fog:false, uniforms:{ uT:{value:0} },
    vertexShader:`varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec3 vD; uniform float uT; ${NACHT}
      void main(){ vec3 d=normalize(vD), c=nacht(d,uT);
        // Sterne auf einem Würfelraster, damit sie überall gleich dicht sind
        vec3 a=abs(d); vec2 q=a.y>max(a.x,a.z) ? d.xz/a.y : a.x>a.z ? d.yz/a.x+7. : d.xy/a.z+13.; q*=46.; vec2 i=floor(q); float z=nh(i); vec2 o=vec2(nh(i+3.),nh(i+8.))*.7+.15; float f=length(fract(q)-o);
        c+=mix(vec3(.7,.85,1.),vec3(1.,.8,.95),nh(i+5.))*smoothstep(.10+.06*z,.0,f)*step(.80,z)*(.55+.45*sin(uT*(1.+z*3.)+z*90.))*smoothstep(.02,.2,d.y)*1.5;
        // Mond mit Kratern
        vec3 m=vec3(${MOND.toArray().map(v=>v.toFixed(4)).join(',')}), u=normalize(cross(vec3(0,1,0),m)), w=cross(m,u); vec2 p=vec2(dot(d,u),dot(d,w))/.085; float l=length(p);
        if(dot(d,m)>0.&&l<1.02){ float kr=nn(p*2.6+4.)*.6+nn(p*6.)*.4; vec3 mo=mix(vec3(.55,.66,.95),vec3(1.15,1.2,1.3),smoothstep(.25,.7,kr))*(.72+.28*sqrt(max(0.,1.-l*l))); c=mix(c,mo,smoothstep(1.02,.97,l)); }
        gl_FragColor=vec4(c,1.); }` })); himmel.renderOrder = -10; himmel.frustumCulled = false; scene.add(himmel);
  const world = new THREE.Group(); scene.add(world);

  // Mondlicht plus kräftige Neon-Gegenlichter: Nacht, aber die Figuren bleiben gut lesbar
  const hemi = new THREE.HemisphereLight('#c4dcff', '#3a4fc0', 1.55); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#eaf2ff', 2.5); sun.position.set(-15, 26, -17); sun.castShadow = true; sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera, { left:-16, right:16, top:16, bottom:-16, near:4, far:70 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun);
  const gegen = new THREE.DirectionalLight('#ff6fd0', 1.0); gegen.position.set(20, 9, 14); scene.add(gegen);
  const cyanL = new THREE.DirectionalLight('#4fe0ff', 0.9); cyanL.position.set(-10, 7, 24); scene.add(cyanL);

  // Neonstadt ringsum, tief unter der schwebenden Polarstation. Ein Instanz-Mesh, die Fenster macht der Shader.
  const tn = 230, stadtU = { uT:{value:0}, uHell:{value:1} }, haus = new THREE.BoxGeometry(1,1,1); haus.translate(0,0.5,0);
  const stadt = new THREE.InstancedMesh(haus, new THREE.ShaderMaterial({ uniforms:stadtU,
    vertexShader:`varying vec3 vP,vN,vG; varying float vH,vE; void main(){ vec3 g=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vG=g; vP=position*g; vN=normal; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vH=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*43758.5); vec4 mv=viewMatrix*w; vE=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader:`varying vec3 vP,vN,vG; varying float vH,vE; uniform float uT,uHell; float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){ vec3 grund=mix(vec3(.030,.045,.150),vec3(.075,.050,.200),vH), c=grund*(.75+.35*abs(vN.x)); vec3 neon=vH<.42 ? vec3(.15,1.1,1.5) : vH<.74 ? vec3(1.3,.25,1.05) : vec3(1.4,.75,.25); float vonOben=vG.y-vP.y;
        if(abs(vN.y)<.5){ float x=(abs(vN.x)>.5 ? vP.z : vP.x)+50.; vec2 q=vec2(x/2.3,vP.y/3.1), i=floor(q), f=fract(q); float z=h2(i+vH*77.), breit=step(.5,h2(vec2(i.y,vH*31.)));
          float w=step(.16,f.x)*step(f.x,.84)*step(.30,f.y)*step(f.y,.72); w=mix(w,step(.42,f.y)*step(f.y,.60),breit); float an=step(.52,z); vec3 fc=mix(vec3(.35,.75,1.05),mix(vec3(1.,.72,.42),neon*.7,step(.8,z)),step(.68,z)); float fern=smoothstep(.25,.7,max(fwidth(q.x),fwidth(q.y))); c+=fc*mix(w*an,.22,fern)*.55;
          float kante=(abs(vN.x)>.5 ? vG.z : vG.x)*.5-abs(abs(vN.x)>.5 ? vP.z : vP.x); c+=neon*smoothstep(.55,.25,kante)*.55*step(.55,fract(vH*7.)); }
        c+=neon*smoothstep(1.2,.7,vonOben)*1.0; float n=1.-exp(-vE*.0038); vec3 dunst=vec3(.060,.062,.190); c=mix(c,dunst,n*.86)*uHell; gl_FragColor=vec4(c,1.); }` }), tn); stadt.frustumCulled = false; world.add(stadt);
  { const m = new THREE.Matrix4(), q0 = new THREE.Quaternion(); for(let i=0;i<tn;i++){ const a = i*2.39996, u = i/tn, rr = 92+Math.pow(u,0.8)*210, b = rnd(9,20), top = -34+Math.pow(Math.random(),1.5)*105+u*22; q0.setFromAxisAngle(V(0,1,0), -a+rnd(-0.2,0.2)); stadt.setMatrixAt(i, m.compose(V(Math.cos(a)*rr,-150,Math.sin(a)*rr), q0, V(b,150+top,b*rnd(0.8,1.2)))); } }
  // Lichtkegel, die über den Himmel streichen
  const kegelM = new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, uniforms:{ uF:{value:new THREE.Color('#5fd8ff')} }, vertexShader:`varying float vY; varying vec3 vN,vV; void main(){ vY=uv.y; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`, fragmentShader:`varying float vY; varying vec3 vN,vV; uniform vec3 uF; void main(){ float k=pow(abs(dot(normalize(vN),normalize(vV))),2.); gl_FragColor=vec4(uF*k*pow(1.-vY,1.6)*.20,1.); }` });
  const kegelG = new THREE.CylinderGeometry(13,0.8,170,24,1,true); kegelG.translate(0,85,0);
  const kegel = [[0.5,'#5fd8ff'],[2.1,'#ff5fc8'],[3.9,'#5fd8ff'],[5.3,'#9a7bff']].map(([a,f],i)=>{ const mt = kegelM.clone(); mt.uniforms.uF.value = new THREE.Color(f); const m = new THREE.Mesh(kegelG, mt); m.position.set(Math.cos(a)*120,-30,Math.sin(a)*120); m.frustumCulled = false; world.add(m); return { m, i }; });

  const metall = new THREE.MeshStandardMaterial({ color:'#5a6cb4', metalness:0.4, roughness:0.35 });
  const dunkel = new THREE.MeshStandardMaterial({ color:'#1f2a5c', metalness:0.45, roughness:0.38 }), gold = glowMat(3,1.45,0.25), cyan = glowMat(0.35,2.0,2.9);
  // Schüssel unter dem Wasser und Beckenrand
  const schale = new THREE.Mesh(new THREE.SphereGeometry(BECKEN+1.2, 72, 24, 0, Math.PI*2, Math.PI/2, Math.PI/2), new THREE.MeshStandardMaterial({ color:'#27356f', metalness:0.4, roughness:0.4, side:THREE.DoubleSide }));
  schale.scale.y = 0.42; schale.position.y = WASSER; world.add(schale);
  const rand = new THREE.Mesh(new THREE.TorusGeometry(BECKEN+0.9, 0.85, 14, 120), metall); rand.rotation.x = Math.PI/2; rand.position.y = WASSER+0.35; rand.scale.z = 0.8; world.add(rand);
  { const m = new THREE.Mesh(new THREE.TorusGeometry(BECKEN+0.15, 0.06, 8, 120), cyan); m.rotation.x = Math.PI/2; m.position.y = WASSER+0.7; world.add(m); }
  // Leuchtsegmente auf dem Rand: laufen im Kreis und werden dort rot, wo gleich der Sturm herkommt
  const segN = 96, segM = new THREE.MeshBasicMaterial(), seg = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16,0.1,1.45), segM, segN), segC = new THREE.Color(); seg.frustumCulled = false; world.add(seg);
  { const m = new THREE.Matrix4(), q0 = new THREE.Quaternion(); for(let i=0;i<segN;i++){ const a = (i+0.5)/segN*Math.PI*2; seg.setMatrixAt(i, m.compose(V(Math.cos(a)*(BECKEN+0.36), WASSER+0.96, Math.sin(a)*(BECKEN+0.36)), q0.setFromAxisAngle(V(0,1,0), -a), V(1,1,1))); seg.setColorAt(i, segC.set('#fff')); } }

  // Wasser
  const wasser = new THREE.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ uT:{value:0}, uSturm:{value:0}, uWind:{value:new THREE.Vector2()}, uLauf:{value:new THREE.Vector2()}, uMaske:{value:null}, uSonne:{value:MOND.clone()} },
    vertexShader:`varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:`varying vec3 vW; uniform float uT,uSturm; uniform vec2 uWind,uLauf; uniform vec3 uSonne; uniform sampler2D uMaske; ${NACHT}
      vec2 h2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
      float wn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i).x,h2(i+vec2(1,0)).x,f.x),mix(h2(i+vec2(0,1)).x,h2(i+vec2(1,1)).x,f.x),f.y); }
      float zell(vec2 p){ vec2 i=floor(p), f=fract(p); float a=8.,b=8.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), o=.5+.45*sin(uT*.9+6.28*h2(i+g)); float d=length(g+o-f); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return b-a; }
      float hoehe(vec2 p){ vec2 q=p-uLauf*.35; return wn(q*.7+uT*.25)*.55+wn(q*1.9-uT*.4)*.3+wn(q*4.3+vec2(uT*.7,-uT*.5))*.15; }
      void main(){
        vec2 p=vW.xz; float d=length(p), nah=texture2D(uMaske,p/${(MASKE*2).toFixed(1)}+.5).r;
        float e=.12, h=hoehe(p); vec2 g=vec2(hoehe(p+vec2(e,0))-h,hoehe(p+vec2(0,e))-h)/e; g*=(.34+uSturm*.25)*mix(1.,.14,smoothstep(8.,36.,length(cameraPosition-vW))); vec3 n=normalize(vec3(-g.x,1.,-g.y));
        vec3 v=normalize(cameraPosition-vW); float fr=.03+.8*pow(1.-clamp(dot(n,v),0.,1.),4.);
        // unten tief und dunkel, rund um das Eis hell und türkis
        vec3 col=mix(vec3(.006,.055,.170),vec3(.008,.150,.300),smoothstep(30.,5.,d)); col=mix(col,vec3(.02,.52,.68),smoothstep(.02,.55,nah)*.85);
        // feine Neonringe, die von der Scholle nach außen wandern
        float rr=fract(d*.19-uT*.045); col+=vec3(.05,.55,.80)*smoothstep(.030,.0,abs(rr-.5))*smoothstep(29.,14.,d)*(1.-nah)*.42;
        float c=1.-smoothstep(0.,.15,zell(p*.42+g*.25+.25*sin(p.yx*.6+uT*.6))); col+=vec3(.10,.42,.52)*c*(.10+nah*.5);
        vec3 rf=reflect(-v,n); rf.y=abs(rf.y); col=mix(col,nacht(rf,uT)*1.5,min(1.,fr*1.25));
        float gl=max(dot(rf,uSonne),0.); col+=vec3(.75,.88,1.)*(pow(gl,260.)*.8+pow(gl,30.)*.05);
        // Schaumsaum am Eis, der langsam hin und her schwappt
        float r=wn(p*2.6+uT*.35)*.6+wn(p*6.-uT*.5)*.4, sch=smoothstep(.34,.50,nah+(r-.5)*.16+.025*sin(uT*1.4+p.x*.8+p.y*.6)); float ring=smoothstep(.035,.0,abs(nah-.17-.03*sin(uT*1.1+p.x*.5)+(r-.5)*.10))*.45;
        col=mix(col,vec3(.62,.93,1.),clamp(sch*.9+ring*smoothstep(.35,.65,r),0.,1.));
        col+=vec3(.05,.75,1.05)*smoothstep(26.5,30.,d)*.42;
        // Sturm: Schaumstreifen laufen mit dem Wind
        vec2 w=length(uWind)>.01 ? normalize(uWind) : vec2(1,0); vec2 q=vec2(dot(p-uLauf,w),dot(p,vec2(-w.y,w.x))); col=mix(col,vec3(.75,.88,.96),smoothstep(.62,.8,wn(vec2(q.x*.22,q.y*1.7)))*uSturm*.25);
        gl_FragColor=vec4(col,.985); }` });
  const wm = new THREE.Mesh(new THREE.CircleGeometry(BECKEN+0.4, 96), wasser); wm.rotation.x = -Math.PI/2; wm.position.y = WASSER; wm.renderOrder = 1; world.add(wm);

  // Kleine Eisberge, die ums Becken treiben
  const bergMat = new THREE.MeshStandardMaterial({ color:'#b8dcff', roughness:0.22, flatShading:true, emissive:'#1590e0', emissiveIntensity:0.3 });
  const berge = [];
  for(let i=0;i<11;i++){
    const g = new THREE.IcosahedronGeometry(rnd(0.7,1.9), 1), a = g.attributes.position, merk = new Map();
    for(let k=0;k<a.count;k++){ const key = [a.getX(k),a.getY(k),a.getZ(k)].map(x=>x.toFixed(2)).join(); if(!merk.has(key)) merk.set(key, rnd(0.72,1.2)); const s = merk.get(key); a.setXYZ(k, a.getX(k)*s, a.getY(k)*s*1.15, a.getZ(k)*s); }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, bergMat); world.add(m); berge.push({ m, r:rnd(20,28), a:i/11*Math.PI*2+rnd(-.2,.2), v:rnd(0.008,0.02), ph:rnd(0,6) });
  }

  // Vier Windmaschinen: sie machen den Schneesturm und zeigen vorher rot, aus welcher Richtung er kommt
  const turbinen = [[1,0],[-1,0],[0,1],[0,-1]].map(([x,z])=>{
    const g = new THREE.Group(); g.position.set(x*(BECKEN+1), WASSER+0.8, z*(BECKEN+1)); g.rotation.y = Math.atan2(-x,-z);
    const fuss = new THREE.Mesh(new THREE.CylinderGeometry(0.7,1.3,3.4,20), metall); fuss.position.y = 1.2; g.add(fuss);
    const gehaeuse = new THREE.Mesh(new THREE.CylinderGeometry(3.7,3.3,1.9,48,1,true), new THREE.MeshStandardMaterial({ color:'#3a4a94', metalness:0.4, roughness:0.35, side:THREE.DoubleSide })); gehaeuse.rotation.x = Math.PI/2; gehaeuse.position.y = 6.2; g.add(gehaeuse);
    const lm = glowMat(0.4,2.0,2.9); const ring = new THREE.Mesh(new THREE.TorusGeometry(3.7,0.16,10,64), lm); ring.position.set(0,6.2,0.95); g.add(ring);
    const rotor = new THREE.Group(); rotor.position.y = 6.2; g.add(rotor);
    const blatt = new THREE.BoxGeometry(0.85,3.1,0.12); blatt.translate(0,1.75,0);
    for(let i=0;i<5;i++){ const b = new THREE.Mesh(blatt, dunkel); b.rotation.set(0,0,i/5*Math.PI*2); const h = new THREE.Group(); b.rotation.y = 0.5; h.add(b); rotor.add(h); }
    rotor.add(new THREE.Mesh(new THREE.SphereGeometry(0.7,20,14), metall));
    world.add(g); return { x, z, rotor, lm, v:1.2, an:0 };
  });

  // Zuschauer-Pinguine auf dem Beckenrand, mit Schal, Mütze und Leuchtstab
  const pg = pinguinGeo(), pm = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.42 });
  const zuN = 45, SCHAL = ['#ff3f98','#a8ff3a','#ffb02e'], zus = SCHAL.map((f,i)=>{ const m = new THREE.InstancedMesh(pinguinGeo(f, i!==1), pm, zuN/3); m.frustumCulled = false; world.add(m); return m; });
  const stab = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.055,0.5,4,8), new THREE.MeshBasicMaterial(), zuN); stab.frustumCulled = false; world.add(stab);
  const zd = []; for(let i=0;i<zuN;i++){ let a; do a = rnd(0, Math.PI*2); while([0,1,2,3,4].some(k=>Math.abs(winkel(a-k*Math.PI/2))<0.17) || zd.some(d=>Math.abs(winkel(d.a-a))<0.05)); zd.push({ a, s:rnd(1.05,1.6), ph:rnd(0,6), v:rnd(2,4) }); stab.setColorAt(i, new THREE.Color(SCHAL[i%3]).multiplyScalar(2.6)); }

  // ---- Schwebende Polarinsel um das Becken: Schneeboden und Eisberge in einer Geometrie
  const T3 = (a,b,c,f)=>{ pos.push(...a,...b,...c); for(let i=0;i<3;i++) far.push(f.r,f.g,f.b); }, pos = [], far = [], F1 = new THREE.Color(), F2 = new THREE.Color();
  const misch = (a,b,t)=>F1.set(a).lerp(F2.set(b), t).clone();
  { const N = 84, RR = [31.2,33.5,37,42,48,54,58,53,40], H = [-0.75,-0.35,0.1,0.5,0.7,0.2,-2.2,-9,-24], pt = RR.map((r,j)=>Array.from({ length:N }, (_,i)=>{ const a = i/N*Math.PI*2, w = j>1 ? 1 : 0; const rr = r+w*rnd(-1.1,1.1), y = H[j]+w*rnd(-0.55,0.55)*(j>6 ? 4 : 1); return [Math.cos(a)*rr, y, Math.sin(a)*rr]; }));
    for(let j=0;j<RR.length-1;j++) for(let i=0;i<N;i++){ const k = (i+1)%N, A = pt[j][i], B = pt[j][k], C = pt[j+1][k], D = pt[j+1][i], f = j<5 ? misch('#c4dcff','#8fb8f4', Math.random()*0.8) : misch('#5a86d8','#2c4aa0', Math.random()); T3(A,B,C,f); T3(A,C,D,f); } }
  const berg = (x,z,R,Hh)=>{   // kantiger Eisberg mit zackigem Schneeband und Schneespitze
    const n = 7+(Math.random()*3|0), L = [[1,0],[0.8,0.2],[0.6,0.42],[0.44,0.58],[0.24,0.8],[0,1]], dr = rnd(0,6), kx = rnd(-0.14,0.14)*R, kz = rnd(-0.14,0.14)*R, P = L.map(([r,h],j)=>Array.from({ length:n }, (_,i)=>{ const a = dr+i/n*Math.PI*2+(j%2)*0.16, q = r*R*(j && j<5 ? rnd(0.86,1.14) : 1); return [x+kx*h+Math.cos(a)*q, h*Hh+(j===2||j===3 ? rnd(-0.06,0.06)*Hh : 0)-0.6, z+kz*h+Math.sin(a)*q]; }));
    for(let j=0;j<5;j++) for(let i=0;i<n;i++){ const k = (i+1)%n, f = j===2 || j===4 ? misch('#f4f9ff','#c6dcff', Math.random()*0.7) : misch(j<2 ? '#2f63c4' : '#4f8be6', j<2 ? '#4a86e4' : '#86b8ff', Math.random()); T3(P[j][i],P[j+1][k],P[j][k],f); if(j<4) T3(P[j][i],P[j+1][i],P[j+1][k],f); } };
  for(let c=0;c<8;c++){ const a = (c+0.5)/8*Math.PI*2+rnd(-0.04,0.04), nb = 5; for(let i=0;i<nb;i++){ const w = a+(i-(nb-1)/2)*0.105+rnd(-0.03,0.03), gross = i===1 || i===3, rr = gross ? rnd(46,50) : rnd(40.5,45); berg(Math.cos(w)*rr, Math.sin(w)*rr, gross ? rnd(4.2,5.6) : rnd(2.2,3.4), gross ? rnd(12,18) : rnd(4.5,8.5)); } }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('color', new THREE.Float32BufferAttribute(far,3)); g.computeVertexNormals(); world.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.55, flatShading:true, side:THREE.DoubleSide, emissive:'#12309a', emissiveIntensity:0.35 }))); }

  // ---- Eingangstore mit Leuchtringen und Namensschild
  const schild = canvasTex(1024,320,(g,w,h)=>{ g.fillStyle='#0b1230'; g.fillRect(0,0,w,h); g.textAlign='center'; g.textBaseline='middle'; g.shadowColor='#6fe8ff'; g.shadowBlur=26; g.fillStyle='#eafaff'; g.font='900 134px Unbounded, Rubik, Arial, sans-serif'; g.fillText('ICE PUNCH',w/2,128); g.shadowBlur=14; g.shadowColor=g.fillStyle='#2fe6ff'; g.font='700 50px Rubik, Arial, sans-serif'; g.fillText('KÄLTEBECKEN  //  7',w/2,248); });
  const tore = [Math.PI*0.25, Math.PI*1.25].map(a=>{
    const g = new THREE.Group(); g.position.set(Math.cos(a)*(BECKEN+4.6), -0.6, Math.sin(a)*(BECKEN+4.6)); g.lookAt(0,-0.6,0); world.add(g); const ku = [];
    for(const x of [-6.2,6.2]){ const p = new THREE.Mesh(new THREE.CylinderGeometry(0.95,1.2,9.6,24), dunkel); p.position.set(x,4.8,0); g.add(p);
      for(const y of [1.2,5.2,9.3]){ const q = new THREE.Mesh(new THREE.TorusGeometry(y>9 ? 1.25 : 1.2, 0.11, 8, 40), cyan); q.rotation.x = Math.PI/2; q.position.set(x,y,0); g.add(q); }
      const k = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62,1), gold); k.position.set(x,10.6,0); g.add(k); ku.push(k); }
    const b = new THREE.Mesh(new THREE.BoxGeometry(11.4,3.5,0.7), dunkel); b.position.set(0,7.2,0); g.add(b);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(10.4,3.25), new THREE.MeshBasicMaterial({ map:schild, color:new THREE.Color(1.35,1.35,1.35) })); f.position.set(0,7.2,0.37); g.add(f);
    for(const y of [5.42,8.98]){ const l = new THREE.Mesh(new THREE.BoxGeometry(11.4,0.09,0.09), cyan); l.position.set(0,y,0.37); g.add(l); } return ku; }).flat();

  // ---- Forscher-Iglu mit warmen Fenstern
  { const a = Math.PI*0.75, g = new THREE.Group(); g.position.set(Math.cos(a)*(BECKEN+6.5), -0.35, Math.sin(a)*(BECKEN+6.5)); g.lookAt(0,-0.35,0); world.add(g);
    const eis = new THREE.MeshStandardMaterial({ roughness:0.6, emissive:'#1b3aa0', emissiveIntensity:0.3, map:canvasTex(512,256,(c,w,h)=>{ c.fillStyle='#dcebff'; c.fillRect(0,0,w,h); c.strokeStyle='#86aee8'; c.lineWidth=4; for(let y=0;y<8;y++){ c.beginPath(); c.moveTo(0,y*32); c.lineTo(w,y*32); c.stroke(); for(let x=0;x<17;x++){ const q=x*32+(y%2)*16; c.beginPath(); c.moveTo(q,y*32); c.lineTo(q,y*32+32); c.stroke(); } } }) });
    const d = new THREE.Mesh(new THREE.SphereGeometry(4,36,16,0,Math.PI*2,0,Math.PI/2), eis); g.add(d); const tu = new THREE.Mesh(new THREE.CylinderGeometry(1.35,1.35,3,24,1,false,0,Math.PI), eis); tu.rotation.set(Math.PI/2,0,Math.PI/2,'YXZ'); tu.rotation.order='XYZ'; tu.rotation.set(-Math.PI/2,Math.PI/2,0); tu.position.set(0,0,4.2); g.add(tu);
    const warm = glowMat(3,1.5,0.45); const tuer = new THREE.Mesh(new THREE.CircleGeometry(1.0,24,0,Math.PI), warm); tuer.position.set(0,0.02,5.72); g.add(tuer);
    for(const w of [-0.75,0.75]){ const f = new THREE.Mesh(new THREE.CircleGeometry(0.55,24), warm); f.position.set(Math.sin(w)*3.5,1.95,Math.cos(w)*3.5); f.lookAt(g.localToWorld(V(Math.sin(w)*9,4.2,Math.cos(w)*9))); g.add(f); }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.12,3.4,8), dunkel); mast.position.set(-1.6,4.7,-0.6); g.add(mast); const sp = new THREE.Mesh(new THREE.SphereGeometry(1.1,24,10,0,Math.PI*2,0,0.9), metall); sp.position.set(-1.6,6.2,-0.4); sp.rotation.x = -2.0; g.add(sp); }

  // ---- Leuchtturm, dessen Strahl über die Insel kreist
  const strahl = new THREE.Group();
  { const a = Math.PI*1.75, g = new THREE.Group(); g.position.set(Math.cos(a)*(BECKEN+6.5), -0.4, Math.sin(a)*(BECKEN+6.5)); world.add(g); const weiss = new THREE.MeshStandardMaterial({ color:'#e6efff', roughness:0.5 }), pink = new THREE.MeshStandardMaterial({ color:'#ff3f98', roughness:0.45, emissive:'#ff2f88', emissiveIntensity:0.35 });
    for(let i=0;i<5;i++){ const m = new THREE.Mesh(new THREE.CylinderGeometry(1.75-(i+1)*0.16,1.75-i*0.16,2.1,24), i%2 ? pink : weiss); m.position.y = 1.05+i*2.1; g.add(m); }
    const kr = new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.3,0.35,24), dunkel); kr.position.y = 10.7; g.add(kr); const la = new THREE.Mesh(new THREE.CylinderGeometry(0.7,0.7,1.3,16), gold); la.position.y = 11.5; g.add(la); const da = new THREE.Mesh(new THREE.ConeGeometry(1.25,1.2,24), pink); da.position.y = 12.7; g.add(da);
    strahl.position.y = 11.5; g.add(strahl); const kg = new THREE.CylinderGeometry(3.4,0.5,46,20,1,true); kg.translate(0,23,0); for(const s of [0,Math.PI]){ const mt = kegelM.clone(); mt.uniforms.uF.value = new THREE.Color('#ffc46a'); const m = new THREE.Mesh(kg, mt); m.rotation.set(0,s,Math.PI/2-0.05,'YXZ'); m.frustumCulled = false; strahl.add(m); } }

  // ---- Bunte Lichterkette rund ums Becken
  const kN = 128, kette = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15,10,8), new THREE.MeshBasicMaterial(), kN), pfo = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06,0.08,3.2,8), metall, 16); kette.frustumCulled = pfo.frustumCulled = false; world.add(kette, pfo);
  { const m = new THREE.Matrix4(), LF = ['#ff3f98','#ffb02e','#37e8ff','#a8ff3a','#a07bff'], R0 = BECKEN+2.1; for(let i=0;i<16;i++){ const a = (i+0.5)/16*Math.PI*2; pfo.setMatrixAt(i, m.makeTranslation(Math.cos(a)*R0, 0.9, Math.sin(a)*R0)); }
    for(let i=0;i<kN;i++){ const u = (i%8+0.5)/8, a = ((i/8|0)+0.5+u)/16*Math.PI*2; kette.setMatrixAt(i, m.makeTranslation(Math.cos(a)*R0, 2.45-Math.sin(u*Math.PI)*0.85, Math.sin(a)*R0)); kette.setColorAt(i, new THREE.Color(LF[i%5]).multiplyScalar(2.3)); }
    const pk = []; for(let i=0;i<=256;i++){ const u = (i%16)/16, a = (i/16+0.5)/16*Math.PI*2; pk.push(V(Math.cos(a)*R0, 2.6-Math.sin(u*Math.PI)*0.85, Math.sin(a)*R0)); } world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pk), new THREE.LineBasicMaterial({ color:'#8fb0ff' }))); }

  // Kleine Eisbrocken, die zwischen Scholle und Beckenrand schaukeln
  const bn = 46, brocken = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0), new THREE.MeshStandardMaterial({ color:'#e4f4ff', roughness:0.3, flatShading:true, emissive:'#2a9fe0', emissiveIntensity:0.12 }), bn); brocken.frustumCulled = false; world.add(brocken);
  const bd = []; for(let i=0;i<bn;i++) bd.push({ a:rnd(0,6.28), r:rnd(15.5,27.5), s:rnd(0.12,0.42), v:rnd(-0.012,0.012), ph:rnd(0,6), f:rnd(0.35,0.6) });

  // Schnee: jede Flocke ist ein kleines Schild. Bei Ruhe rund und langsam, im Sturm in Flugrichtung gezogen,
  // damit man auf einen Blick sieht, wohin es weht. Direkt vor der Kamera blendet sie aus und stört die Sicht nicht.
  const BOX = V(50,13,50), su = { uOff:{value:V(0,0,0)}, uBox:{value:BOX}, uV:{value:V(0,-1.6,0)}, uA:{value:0}, uSeite:{value:1}, uT:{value:0}, uDir:{value:new THREE.Vector2(1,0)} };
  const fn = 1500, fg = new THREE.InstancedBufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3)); fg.setIndex([0,1,2,0,2,3]);
  fg.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(fn*4).map(()=>Math.random()),4)); fg.instanceCount = fn;
  const flocken = new THREE.Mesh(fg, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, uniforms:su,
    vertexShader:`attribute vec4 aP; uniform vec3 uOff,uBox,uV; uniform float uA,uT,uSeite; varying vec2 vQ; varying float vL,vA;
      void main(){ float tempo=.75+.5*aP.w; vec3 b=mod(aP.xyz*uBox+uOff*tempo,uBox); vec3 p=vec3(b.x-uBox.x*.5,b.y-1.,b.z-uBox.z*.5);
        p+=vec3(sin(uT*1.3+aP.x*40.),sin(uT*(1.7+aP.w)+aP.y*40.)*(.5+uA*.8),cos(uT*1.1+aP.z*40.))*.32;
        vec4 mv=viewMatrix*vec4(p,1.); vec3 vv=(viewMatrix*vec4(uV*tempo,0.)).xyz; float gr=(.035+.045*fract(aP.w*7.3))*(1.+uA*.35);
        vec2 ri=vv.xy-mv.xy/mv.z*vv.z; float l=length(ri); ri=l>.001 ? ri/l : vec2(1,0); float zug=min(l*.030,.42)*uA; vL=(gr+zug)/gr;
        mv.xy+=ri*position.x*(gr+zug)+vec2(-ri.y,ri.x)*position.y*gr; vQ=vec2(position.x*vL,position.y);
        float rand=min(min(b.x,uBox.x-b.x),min(b.z,uBox.z-b.z)); vA=smoothstep(2.2,5.,-mv.z)*smoothstep(0.,2.5,rand)*smoothstep(0.,1.5,uBox.y-b.y)*step(aP.x*.999,.4+uA*.6);
        gl_Position=projectionMatrix*mv; }`,
    fragmentShader:`varying vec2 vQ; varying float vL,vA; void main(){ float d=length(vec2(max(abs(vQ.x)-(vL-1.),0.),vQ.y)); float hinten=vL>1.01 ? smoothstep(-vL,vL*.4,vQ.x) : 1.;
      float k=smoothstep(.75,.35,d), a=smoothstep(1.,.45,d); gl_FragColor=vec4(mix(vec3(.10,.26,.50),vec3(1.05),k),a*mix(.45,1.,k)*vA*hinten*.95); }` })); flocken.frustumCulled = false; flocken.renderOrder = 4; world.add(flocken);

  // Sichtbare Windböen: geschwungene Bänder mit einem Kringel am Ende, die mit dem Sturm über die Scholle ziehen
  const wn = 11, WS = 44, wp = [], wi = []; for(let i=0;i<=WS;i++){ wp.push(i/WS,-1,0, i/WS,1,0); if(i<WS){ const a = i*2; wi.push(a,a+1,a+2, a+1,a+3,a+2); } }
  const wg = new THREE.InstancedBufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp,3)); wg.setIndex(wi); wg.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(wn*4).map((_,i)=>i%4===3 ? (i>>2)/wn : Math.random()),4)); wg.instanceCount = wn;
  const boen = new THREE.Mesh(wg, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, uniforms:su,
    vertexShader:`attribute vec4 aP; uniform vec2 uDir; uniform float uT,uA; varying float vU,vS,vA;
      float hh(float x){ return fract(sin(x)*43758.5453); }
      vec3 bahn(float u,float n,float z){ float L=5.5+3.5*aP.x, s=min(u,.7)/.7*L, q=(hh(n*7.1+aP.w*91.)-.5)*30., y=.7+hh(n*3.7+aP.w*17.)*3.6;
        float x=s, h=y+sin(s*.9+aP.y*6.28+uT*1.5)*.22, k=max(0.,u-.7)/.3*5.4, r=.62*(1.-.09*k); x+=sin(k)*r; h+=(1.-cos(k))*r; q+=sin(s*.55+aP.z*6.28)*.4;
        x+=z*30.-19.; return vec3(uDir.x*x-uDir.y*q,h,uDir.y*x+uDir.x*q); }
      void main(){ float c=uT*(.36+.08*aP.y)+aP.w, n=floor(c), z=c-n, u=position.x; vec3 p=bahn(u,n,z), p2=bahn(u+.01,n,z); vec4 mv=viewMatrix*vec4(p,1.); vec4 m2=viewMatrix*vec4(p2,1.);
        vec2 t=m2.xy/m2.z-mv.xy/mv.z; t=-t; t/=max(length(t),1e-5); mv.xy+=vec2(-t.y,t.x)*position.y*(.075+.03*aP.x)*smoothstep(0.,.35,u)*(1.-smoothstep(.86,1.,u)*.8);
        vU=u; vS=position.y; vA=uA*smoothstep(0.,.16,z)*smoothstep(1.,.8,z)*smoothstep(3.,6.,-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader:`varying float vU,vS,vA; void main(){ float k=smoothstep(1.,.5,abs(vS)); float a=smoothstep(0.,.45,vU)*vA; gl_FragColor=vec4(mix(vec3(.25,.48,.75),vec3(1.1),k),a*mix(.3,.7,k)); }` })); boen.frustumCulled = false; boen.renderOrder = 4; boen.visible = false; world.add(boen);

  // Der Wal: schwimmt gemütlich seine Runden und bläst Fontänen, bis er beim Ereignis angreift
  const wal = walModell(); wal.visible = false; world.add(wal); const freund = walModell(); world.add(freund);
  const fo = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16,8,6), glowMat(0.3,0.95,1.35), 26); fo.frustumCulled = false; world.add(fo); let walA = rnd(0,6), walTief = 0;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = V(0,0,0), s3 = V(1,1,1), e2 = new THREE.Euler(), wind = V(0,0,0), lauf = new THREE.Vector2();
  let sturmAn = 0; const platz = (x,z,nah,fern)=>THREE.MathUtils.smoothstep(Math.hypot(x-A.auge.x, A.auge.y*0.8, z-A.auge.z), nah, fern);
  const A = { scene, world, wal, pg, pm, jubel:0, wasser, sturm:su.uA, richtung:su.uDir, lauf, auge:V(0,60,0),   // auge: Kameraposition, davor machen Eisberge und Wal Platz
    /** w: Windvektor (Länge 0…1), warnung: Richtung {x,z} der Maschine, die gleich losgeht, oder null */
    update(t, dt, w, warnung){
      wasser.uniforms.uT.value = himmel.material.uniforms.uT.value = stadtU.uT.value = t; stadtU.uHell.value = 1-sturmAn*0.25;
      kegel.forEach(({ m, i })=>m.rotation.set(Math.sin(t*0.21+i*2)*0.42, 0, Math.cos(t*0.17+i*1.7)*0.42)); strahl.rotation.y = t*0.7; tore.forEach((k,i)=>{ k.rotation.y = t+i; k.scale.setScalar(1+Math.sin(t*2.4+i)*0.07); });
      for(let i=0;i<segN;i++){ const a = (i+0.5)/segN*Math.PI*2, rot = warnung ? Math.max(0, Math.cos(a)*warnung.x+Math.sin(a)*warnung.z-0.45)*(1.2+Math.sin(t*14)) : 0, l = A.jubel>0 ? 0.6+0.9*Math.max(0,Math.sin(i*0.8-t*14)) : 0.45+0.75*Math.pow(0.5+0.5*Math.sin(a*3-t*1.4),4); if(i%12>8) segC.setRGB(2.8*l,1.35*l,0.2*l); else segC.setRGB(0.3*l,1.9*l,2.7*l); if(rot>0) segC.lerp(F2.setRGB(4,0.25,0.12), Math.min(1,rot)); seg.setColorAt(i, segC); } seg.instanceColor.needsUpdate = true;
      walTief += ((wal.visible ? 1 : 1-platz(freund.position.x, freund.position.z, 10, 17))-walTief)*Math.min(1,dt*2.2); walA += dt*0.075; { const wr = 21.5, tauch = Math.max(0,Math.sin(t*0.16))*0.55; freund.position.set(Math.cos(walA)*wr, WASSER+0.55-tauch-walTief*6+Math.sin(t*0.9)*0.14, Math.sin(walA)*wr); freund.rotation.set(Math.sin(t*0.9)*0.05, -walA, Math.sin(t*0.6)*0.04); freund.visible = walTief<0.95; freund.userData.fluke.rotation.x = Math.sin(t*1.8)*0.35;
        const an = freund.visible && t%7<2.6 ? Math.sin(t%7/2.6*Math.PI) : 0; for(let i=0;i<26;i++){ const u = (t*0.9+i/26)%1, w = i*2.4, b = i%2 ? 1 : -1; p3.set(freund.position.x+b*u*1.1+Math.cos(w)*u*0.3, freund.position.y+2.1+(u*3.6-u*u*3.4)*1.9, freund.position.z+Math.sin(w)*u*0.4); fo.setMatrixAt(i, m4.compose(p3, q.identity(), s3.setScalar(an*(1-u*0.5)+0.0001))); } fo.instanceMatrix.needsUpdate = true; s3.setScalar(1); }
      const st = Math.hypot(w.x, w.z); sturmAn += (st-sturmAn)*Math.min(1, dt*2.5);
      wind.x += (w.x*WIND_V-wind.x)*Math.min(1, dt*3); wind.z += (w.z*WIND_V-wind.z)*Math.min(1, dt*3); if(st>0.05) su.uDir.value.set(w.x/st, w.z/st);
      su.uV.value.set(wind.x+Math.sin(t*0.6)*0.4, -1.5-sturmAn*0.9, wind.z+Math.cos(t*0.5)*0.4); su.uOff.value.addScaledVector(su.uV.value, dt); lauf.x += wind.x*dt; lauf.y += wind.z*dt;
      su.uA.value = sturmAn; su.uT.value = t; boen.visible = sturmAn>0.03;
      wasser.uniforms.uSturm.value = sturmAn; wasser.uniforms.uWind.value.set(wind.x/WIND_V, wind.z/WIND_V); wasser.uniforms.uLauf.value.copy(lauf).multiplyScalar(0.45);
      scene.fog.density = 0.0022 + sturmAn*0.0045; scene.fog.color.lerpColors(fogWarm, fogEis, Math.min(1, sturmAn*1.2));
      bd.forEach((b,i)=>{ b.a += (b.v+(wind.z*Math.cos(b.a)-wind.x*Math.sin(b.a))*0.0025)*dt; p3.set(Math.cos(b.a)*b.r, WASSER+Math.sin(t*1.1+b.ph)*0.07, Math.sin(b.a)*b.r); e.set(Math.sin(t*0.7+b.ph)*0.18, b.ph+t*0.05, Math.cos(t*0.8+b.ph)*0.18); q.setFromEuler(e); brocken.setMatrixAt(i, m4.compose(p3,q,s3.set(b.s,b.s*b.f,b.s*1.15))); }); brocken.instanceMatrix.needsUpdate = true;
      for(const T of turbinen){
        const blas = st>0.05 && (T.x*w.x + T.z*w.z) < -0.7*st, warn = warnung && T.x===warnung.x && T.z===warnung.z;
        T.v += ((blas ? 26 : warn ? 12 : 1.2)-T.v)*Math.min(1, dt*1.8); T.rotor.rotation.z += T.v*dt;
        const an = blas ? 1 : warn ? 0.55+0.45*Math.sin(t*14) : 0; T.lm.color.setRGB(0.4+an*3.2, 2.0-an*1.5, 2.9-an*2.5);
      }
      berge.forEach(b=>{ b.a += b.v*dt; b.m.scale.setScalar(0.001+platz(Math.cos(b.a)*b.r, Math.sin(b.a)*b.r, 6, 13)); b.m.position.set(Math.cos(b.a)*b.r, WASSER+Math.sin(t*0.8+b.ph)*0.12, Math.sin(b.a)*b.r); b.m.rotation.set(Math.sin(t*0.5+b.ph)*0.08, b.a*3+b.ph, Math.cos(t*0.6+b.ph)*0.08); });
      A.jubel = Math.max(0, A.jubel-dt);
      zd.forEach((d,i)=>{ const h = Math.max(0, Math.sin(t*d.v*(A.jubel>0 ? 2.6 : 1)+d.ph))*(A.jubel>0 ? 0.55 : 0.08), y = WASSER+1.0+h, c = Math.cos(d.a), s = Math.sin(d.a); p3.set(c*(BECKEN+1.0), y, s*(BECKEN+1.0)); e.set(0, Math.atan2(-c,-s), Math.sin(t*d.v+d.ph)*0.09); q.setFromEuler(e); m4.compose(p3,q,s3.setScalar(d.s)); zus[i%3].setMatrixAt(i/3|0, m4);
        const w = Math.sin(t*(A.jubel>0 ? 9 : 2.6)+d.ph)*0.55; p3.set(c*(BECKEN+0.8)-s*0.62*d.s+s*w*0.3, y+1.15*d.s, s*(BECKEN+0.8)+c*0.62*d.s-c*w*0.3); e2.set(-s*w,0,c*w*0+w*c); stab.setMatrixAt(i, m4.compose(p3, q.setFromEuler(e2), s3.setScalar(1))); });
      zus.forEach(z=>z.instanceMatrix.needsUpdate = true); stab.instanceMatrix.needsUpdate = true;
    } };
  return A;
}

// ---------- Eisscholle ----------
function buildFloe(R){
  // Mitten der Platten: gewackeltes Sechseckraster. Alles außerhalb einer welligen Küstenlinie ist Wasser.
  const sites = [], h = ZELLE*Math.sqrt(3)/2, N = Math.ceil(R/h)+3;
  const ph = [rnd(0,6),rnd(0,6),rnd(0,6)], kueste = a=>R*(1+0.045*Math.sin(a*3+ph[0])+0.03*Math.sin(a*5+ph[1])+0.02*Math.sin(a*9+ph[2]));
  for(let j=-N;j<=N;j++) for(let i=-N;i<=N;i++){
    const x = (i+(j&1)*0.5)*ZELLE + rnd(-0.4,0.4)*ZELLE, z = j*h + rnd(-0.4,0.4)*ZELLE, d = Math.hypot(x,z);
    if(d < R+ZELLE*2.4) sites.push({ x, z, eis:d < kueste(Math.atan2(z,x)) - 0.35 });
  }
  const cells = [];
  for(const s of sites){
    s.cell = null; if(!s.eis) continue;
    // Vieleck ausschneiden: Quadrat nacheinander an den Mittelsenkrechten zu allen Nachbarn abschneiden
    let P = [[-3,-3],[3,-3],[3,3],[-3,3]].map(([a,b])=>({ x:s.x+a, z:s.z+b, n:null })); s.nb = [];
    for(const o of sites){
      const dx = o.x-s.x, dz = o.z-s.z, dd = dx*dx+dz*dz; if(o===s || dd > 25) continue;
      const mx = (o.x+s.x)/2, mz = (o.z+s.z)/2, f = p=>(p.x-mx)*dx+(p.z-mz)*dz, Q = [];
      for(let i=0;i<P.length;i++){ const a = P[i], b = P[(i+1)%P.length], fa = f(a), fb = f(b);
        if(fa<=0) Q.push(a);
        if((fa<=0) !== (fb<=0)){ const t = fa/(fa-fb); Q.push({ x:a.x+(b.x-a.x)*t, z:a.z+(b.z-a.z)*t, n:fa<=0 ? o : a.n }); } }
      P = Q;
    }
    s.poly = P; P.forEach(p=>{ if(p.n && !s.nb.includes(p.n)) s.nb.push(p.n); });
    s.cell = { id:cells.length, x:s.x, z:s.z, s, zustand:0, t:0, warn:WARN_RISS, y:0, vy:0, kipp:0, tiefe:9, weg:rnd(0.6,1.2) }; cells.push(s.cell);
  }
  cells.forEach(c=>{ c.nb = c.s.nb.map(o=>o.cell).filter(Boolean); c.kueste = c.s.nb.some(o=>!o.cell); });

  // Eine einzige Geometrie, jede Platte bewegt sich über eine kleine Datentextur.
  // Kanten sind unterteilt und nach Ort verwackelt: Nachbarplatten passen genau ineinander, gebrochen sieht die Kante zackig aus.
  const pos = [], nor = [], mit = [], rnk = [];
  const tri = (a,b,c,n,k,ra,rb,rc)=>{ for(const p of [a,b,c]) pos.push(...p); for(let i=0;i<3;i++){ nor.push(...n); mit.push(k.x,k.z,k.id); } rnk.push(ra,rb,rc); };
  const zuf = (x,z,s)=>{ const v = Math.sin(x*127.1+z*311.7+s*74.7)*43758.5453; return v-Math.floor(v); };
  const wackel = (x,z)=>[x+0.13*Math.sin(x*3.1+z*5.3+1.3)+0.07*Math.sin(x*9.7-z*7.1), z+0.13*Math.sin(z*3.7-x*4.9+0.4)+0.07*Math.sin(z*8.9+x*8.3)];
  const REIHEN = [[-0.07,0],[-0.38,0.05],[-0.8,-0.05],[-1.25,0.1],[-1.8,0.3]];     // Höhe, Rücksprung nach innen: an der Wasserlinie ragt das Eis etwas vor
  const flach = (a,b,c,k,aus)=>{ const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2]; let n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx]; const l=Math.hypot(...n)||1, s=n[0]*aus[0]+n[1]*aus[1]+n[2]*aus[2]<0 ? -1/l : 1/l; tri(a,b,c,n.map(v=>v*s),k,1,1,1); };
  for(const c of cells){
    const P = c.s.poly, R2 = [];
    P.forEach((a,i)=>{ const b = P[(i+1)%P.length], l = Math.hypot(a.x-b.x,a.z-b.z); if(l<1e-4) return; const n = Math.max(1, Math.round(l/0.36)), frei = !a.n?.eis; for(let j=0;j<n;j++){ const [x,z] = wackel(a.x+(b.x-a.x)*j/n, a.z+(b.z-a.z)*j/n); R2.push({ x, z, frei }); } });
    const n = R2.length, zu = (p,d)=>[p.x+p.nx*d, p.z+p.nz*d];
    // Richtung nach innen, senkrecht zur Kante (an Ecken gemittelt)
    let dreh = 0; R2.forEach((p,i)=>{ const o = R2[(i+1)%n]; dreh += p.x*o.z-o.x*p.z; }); const vz = dreh>0 ? 1 : -1;
    R2.forEach((p,i)=>{ const a = R2[(i+n-1)%n], b = R2[(i+1)%n]; let x = 0, z = 0; for(const [q,o] of [[a,p],[p,b]]){ const l = Math.hypot(o.x-q.x,o.z-q.z)||1; x -= (o.z-q.z)/l*vz; z += (o.x-q.x)/l*vz; } const l = Math.hypot(x,z)||1; p.nx = x/l; p.nz = z/l; });
    R2.forEach((p,i)=>{ const k = p.frei || R2[(i+n-1)%n].frei; const [x,z] = zu(p, k ? 0.17 : 0.03); p.in = [x,0,z]; p.w = REIHEN.map(([y,d],r)=>{ const j = r ? (zuf(p.x,p.z,r)-0.5)*0.26 : 0, [x,z] = zu(p, d+j); return [x, r ? y+(zuf(p.z,p.x,r)-0.5)*0.12 : (k ? -0.12 : -0.05), z]; }); });
    for(let i=0;i<n;i++){
      const a = R2[i], b = R2[(i+1)%n]; let nx = b.z-a.z, nz = a.x-b.x; const l = Math.hypot(nx,nz)||1; nx/=l; nz/=l; if(nx*((a.x+b.x)/2-c.x)+nz*((a.z+b.z)/2-c.z)<0){ nx=-nx; nz=-nz; }
      tri([c.x,0,c.z], b.in, a.in, [0,1,0], c, 0,1,1);
      const k = a.frei ? 0.45 : 0.3, s = [nx*k,1-k*0.4,nz*k]; tri(a.in, b.in, b.w[0], s, c, 1,1,1); tri(a.in, b.w[0], a.w[0], s, c, 1,1,1);
      for(let r=0;r<REIHEN.length-1;r++){ const w = [nx,0,nz]; flach(a.w[r],b.w[r],b.w[r+1],c,w); flach(a.w[r],b.w[r+1],a.w[r+1],c,w); }
    }
    // Schneewehen auf den Randplatten (flach, nur Zierde)
    if(c.kueste) for(let m=0;m<2;m++){
      const p = R2[(Math.random()*n)|0]; if(!p.frei) continue; const [mx,mz] = zu(p, 0.42), rr = rnd(0.3,0.55), hh = rnd(0.07,0.15), rx = rnd(0.7,1.2), S = 12, ringe = [[1,0],[0.8,0.42],[0.45,0.84],[0,1]];
      const pt = (i,j)=>{ const w = j/S*6.2832; return [mx+Math.cos(w)*rr*ringe[i][0]*rx, ringe[i][1]*hh-0.01, mz+Math.sin(w)*rr*ringe[i][0]]; }, nn = (i,j)=>{ const w = j/S*6.2832, a = [0.55,0.5,0.32,0][i]; return [Math.cos(w)*a, 1, Math.sin(w)*a]; };
      const ecke = (i,j)=>{ pos.push(...pt(i,j)); nor.push(...nn(i,j)); mit.push(c.x,c.z,c.id); rnk.push(0); };
      for(let i=0;i<3;i++) for(let j=0;j<S;j++){ ecke(i,j); ecke(i+1,j+1); ecke(i,j+1); if(i<2){ ecke(i,j); ecke(i+1,j); ecke(i+1,j+1); } }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor,3));
  geo.setAttribute('aM', new THREE.Float32BufferAttribute(mit,3)); geo.setAttribute('aR', new THREE.Float32BufferAttribute(rnk,1));
  const data = new Float32Array(cells.length*4), tex = new THREE.DataTexture(data, cells.length, 1, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  // Karte „wo ist gerade Eis“, weichgezeichnet: daraus macht das Wasser Schaumsaum und helles Ufer
  const MN = 96, mId = new Int16Array(MN*MN), mSoll = new Float32Array(MN*MN), mIst = new Float32Array(MN*MN), mTmp = new Float32Array(MN*MN), mData = new Uint8Array(MN*MN), maske = new THREE.DataTexture(mData, MN, MN, THREE.RedFormat); maske.magFilter = maske.minFilter = THREE.LinearFilter;
  { const mitte = (x,z)=>{ let b = null, d0 = 1e9; for(const s of sites){ const d = (s.x-x)**2+(s.z-z)**2; if(d<d0){ d0 = d; b = s; } } return d0<6 ? b?.cell : null; }; for(let j=0;j<MN;j++) for(let i=0;i<MN;i++){ const c = mitte(((i+0.5)/MN*2-1)*MASKE, ((j+0.5)/MN*2-1)*MASKE); mId[j*MN+i] = c ? c.id : -1; } }
  let mStand = -1, mRest = 0;
  const maskeNeu = ()=>{
    for(let i=0;i<mId.length;i++) mSoll[i] = mId[i]>=0 && cells[mId[i]].zustand<2 ? 1 : 0;
    const B = 3; for(let g=0;g<2;g++){ for(const [a,b,sx,sy] of [[mSoll,mTmp,1,MN],[mTmp,mSoll,MN,1]]) for(let j=0;j<MN;j++){ let v = 0; const q = i=>a[j*sy+Math.min(MN-1,Math.max(0,i))*sx]; for(let i=-B;i<=B;i++) v += q(i); for(let i=0;i<MN;i++){ b[j*sy+i*sx] = v/(2*B+1); v += q(i+B+1)-q(i-B); } } }
  };
  const u = { uS:{value:tex}, uT:{value:0}, uSturm:{value:0}, uDir:{value:new THREE.Vector2(1,0)}, uLauf:{value:new THREE.Vector2()} };
  const mat = new THREE.MeshStandardMaterial({ color:'#ffffff', roughness:0.3, metalness:0, side:THREE.DoubleSide, envMapIntensity:1.5 });
  mat.onBeforeCompile = sh=>{
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aM; attribute float aR; uniform sampler2D uS; varying vec3 vP; varying vec4 vS; varying float vR; varying vec2 vZ;`)
      .replace('#include <begin_vertex>', `vec3 transformed=position; vP=position; vR=aR; vZ=vec2(fract(sin(aM.z*12.9898)*43758.5453),length(aM.xy)); vS=texelFetch(uS,ivec2(int(aM.z+.5),0),0);
      if(vS.x!=0.||vS.z!=0.){ vec3 m=vec3(aM.x,-.5,aM.y); vec3 r=transformed-m; float a=aM.z*2.4; vec3 k=vec3(cos(a),0.,sin(a)); float c=cos(vS.z), s=sin(vS.z); r=r*c+cross(k,r)*s+k*dot(k,r)*(1.-c); transformed=m+r; transformed.y+=vS.x; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec4 vS; varying float vR; varying vec2 vZ; uniform float uT,uSturm; uniform vec2 uDir,uLauf;
      vec2 eh2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
      float en(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(eh2(i).x,eh2(i+vec2(1,0)).x,f.x),mix(eh2(i+vec2(0,1)).x,eh2(i+vec2(1,1)).x,f.x),f.y); }
      float eriss(vec2 p){ vec2 i=floor(p),f=fract(p); float a=8.,b=8.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); float d=length(g+eh2(i+g)-f); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return b-a; }
      float ehoch(vec2 p){ float n=en(p*.55)*.6+en(p*1.7)*.28+en(p*5.)*.12; return smoothstep(.50,.70,n)*.16+n*.05+en(p*11.)*.012; }
      float eSchnee, eOben, eFunkel, eAder;`)
      .replace('#include <map_fragment>', `
      { vec2 p=vP.xz; float n=en(p*.55)*.6+en(p*1.7)*.28+en(p*5.)*.12; eOben=smoothstep(-.13,-.02,vP.y);
        eSchnee=max(smoothstep(.53,.70,n)*.92,smoothstep(.0,.05,vP.y))*eOben;
        // klares Eis: Risse und Blasen liegen sichtbar in der Tiefe und verschieben sich mit dem Blick
        vec3 b=normalize(cameraPosition-vP); vec2 tief=b.xz/max(b.y,.28);
        vec3 eis=mix(vec3(.025,.22,.62),vec3(.09,.50,.84),clamp(vZ.x*.75+en(p*.7+7.)*.35,0.,1.)); eis=mix(eis,vec3(.26,.74,.94),smoothstep(.45,.8,en((p-tief*.7)*.9+3.))*.4);
        float w=en(p)*.5; eAder=1.-smoothstep(0.,.055,eriss((p-tief*.55)*.42+w)); eis+=vec3(.30,.50,.55)*eAder*.4; eis+=vec3(.6,.75,.8)*(1.-smoothstep(0.,.022,eriss(p*.5+w+4.)))*.45;
        vec2 bp=(p-tief*.3)*3.2, bi=floor(bp); vec2 bh=eh2(bi); float bl=length(fract(bp)-.25-bh*.5); eis+=vec3(.35,.5,.55)*smoothstep(.09,.02,bl)*step(.72,eh2(bi+9.).x)*.45;
        vec3 schnee=mix(vec3(.40,.58,.88),vec3(.72,.82,.98),smoothstep(.45,.85,n+en(p*9.)*.12));
        vec3 seite=mix(vec3(.02,.16,.42),vec3(.16,.60,.95),smoothstep(-1.5,-.45,vP.y)); seite=mix(seite,vec3(.80,.92,1.),smoothstep(-.42,-.10,vP.y+en(p*4.)*.22-.11)); seite*=.82+.3*en(vec2(p.x+p.y,vP.y*3.)*3.);
        vec3 k=mix(eis,schnee,eSchnee); k=mix(k,k*vec3(.22,.36,.62),smoothstep(.955,.985,vR)*(.62+.38*vS.y)*step(vP.y,.001));
        // Sturm: Schneefahnen fegen mit dem Wind übers Eis
        vec2 f=vec2(dot(p-uLauf*.8,uDir),dot(p,vec2(-uDir.y,uDir.x))); float fahne=smoothstep(.52,.80,en(vec2(f.x*.34,f.y*2.1+sin(f.x*.5)*.6))*.7+en(vec2(f.x*.9,f.y*5.))*.3)*uSturm*eOben; k=mix(k,vec3(.97,.99,1.),fahne*.85); eSchnee=max(eSchnee,fahne*.8);
        k=mix(seite,k,eOben);
        float r=1.-smoothstep(0.,.09,eriss(p*1.9)); k=mix(k,vec3(.03,.05,.12),r*vS.y*.9*eOben*(1.-vS.w)); k=mix(k,vec3(.42,.015,.01),vS.w*.88); diffuseColor.rgb=k;
        // Glitzern im Schnee
        vec2 gp=p*26., gi=floor(gp), gh=eh2(gi); float fern=smoothstep(.9,.25,max(fwidth(gp.x),fwidth(gp.y))); eFunkel=smoothstep(.22,.05,length(fract(gp)-.3-gh*.4))*.6*step(.86,gh.x)*pow(.5+.5*sin(gh.y*80.+dot(b,vec3(31.,17.,27.))*3.+uT*.8),10.)*eSchnee*fern*(1.-vS.w); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=mix(mix(.55,.2,eOben),.85,eSchnee);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.directSpecular*=.28;   // Mondglanz soll nicht blenden`)
      .replace('#include <normal_fragment_maps>', `
      // Normalen zeigen immer nach außen, auch wenn ein verwackeltes Dreieck umgeklappt ist (sonst dunkle Splitter)
      normal=normalize(vNormal);
      { vec2 p=vP.xz; float e=.05, h=ehoch(p); vec2 g=vec2(ehoch(p+vec2(e,0.))-h,ehoch(p+vec2(0.,e))-h)/e; normal=normalize(normal-(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz*.95*eOben); }`)
      .replace('#include <emissivemap_fragment>', `
      { float mitte=exp(-vZ.y*vZ.y*.018), atem=.8+.2*sin(uT*1.3-vZ.y*.5); totalEmissiveRadiance+=(vec3(.01,.16,.30)*(1.-eOben)+vec3(.0,.17,.24)*eOben*(1.-eSchnee*.8)*(.25+mitte)*atem+vec3(.04,.62,.85)*eAder*eOben*(1.-eSchnee)*(.22+.5*mitte)*atem)*(1.-vS.w)+vec3(1.6,1.8,2.2)*eFunkel;
        float r=1.-smoothstep(0.,.14,eriss(vP.xz*1.9)); float rand=smoothstep(.72,1.,vR); float puls=.6+.4*sin(uT*(8.+vS.y*14.));
        totalEmissiveRadiance+=vec3(1.5,.10,.02)*vS.w*(r*1.1+rand*.35+.22)*puls; }`);
  };
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.frustumCulled = false;

  const F = {
    R, cells, mesh, start:cells.length, u, maske,
    /** Platte unter einem Punkt (egal ob noch da), oder null über offenem Wasser */
    unter(x, z){ let b = null, bd = 1e9; for(const s of sites){ const d = (s.x-x)**2+(s.z-z)**2; if(d<bd){ bd = d; b = s; } } return b && bd < 6 ? b.cell : null; },
    fest(x, z){ const c = F.unter(x,z); return !!c && c.zustand<2; },
    /** Hält das Eis eine Figur? Etwas großzügig, damit man an der Kante nicht unfair abstürzt */
    traegt(x, z){ return F.fest(x,z) || F.fest(x+0.24,z) || F.fest(x-0.24,z) || F.fest(x,z+0.24) || F.fest(x,z-0.24); },
    /** ohne Platten, die gerade brechen (für Bots) */
    sicher(x, z){ const c = F.unter(x,z); return !!c && c.zustand===0; },
    tiefe(x, z){ const c = F.unter(x,z); return c && c.zustand===0 ? c.tiefe : 0; },
    da(){ return cells.filter(c=>c.zustand===0); },
    anteil(){ let n = 0; for(const c of cells) if(c.zustand<2) n++; return n/cells.length; },
    /** Abstand jeder Platte zum nächsten Rand (in Platten) und Mittelpunkt des Rests neu berechnen */
    rechne(){
      let q = [], mx = 0, mz = 0, n = 0;
      for(const c of cells){ c.tiefe = 0; if(c.zustand!==0) continue; n++; mx += c.x; mz += c.z; if(c.kueste || c.nb.some(o=>o.zustand!==0)){ c.tiefe = 1; q.push(c); } }
      for(let i=0;i<q.length;i++) for(const o of q[i].nb) if(o.zustand===0 && !o.tiefe){ o.tiefe = q[i].tiefe+1; q.push(o); }
      F.mx = n ? mx/n : 0; F.mz = n ? mz/n : 0; F.n = n;
    },
    /** lose Inseln: alles, was nicht zum größten Stück gehört */
    inseln(){ const seen = new Set(), teile = []; for(const c of cells){ if(c.zustand!==0 || seen.has(c)) continue; const q = [c]; seen.add(c); for(let i=0;i<q.length;i++) for(const o of q[i].nb) if(o.zustand===0 && !seen.has(o)){ seen.add(o); q.push(o); } teile.push(q); } teile.sort((a,b)=>b.length-a.length); return teile.slice(1).flat(); },
    update(t, dt){
      u.uT.value = t;
      for(const c of cells){
        const k = c.id*4;
        if(c.zustand===1){ data[k] = Math.sin(t*38+c.id)*0.012*(c.t/c.warn); data[k+1] = Math.min(1, c.t/c.warn*1.3); data[k+3] = 1; }
        else if(c.zustand===0) data[k] = data[k+1] = data[k+3] = 0;
        else if(c.zustand===2){ c.sink = (c.sink||0)+dt; c.vy -= 3.2*dt; c.vy *= Math.exp(-dt*1.6); c.y += c.vy*dt; c.kipp += dt*c.weg*0.55; data[k] = c.y; data[k+1] = 1; data[k+2] = c.kipp; data[k+3] = Math.max(0, 1-c.sink*2); if(c.y<-9) c.zustand = 3; }
      }
      tex.needsUpdate = true;
      let n = 0; for(const c of cells) if(c.zustand<2) n++; if(n!==mStand){ if(mStand<0){ maskeNeu(); mIst.set(mSoll); } else maskeNeu(); mStand = n; mRest = 1.2; }
      if(mRest>0){ mRest -= dt; const k = mRest<=0 ? 1 : Math.min(1, dt*4); for(let i=0;i<mIst.length;i++){ mIst[i] += (mSoll[i]-mIst[i])*k; mData[i] = mIst[i]*255; } maske.needsUpdate = true; }
    },
    dispose(){ geo.dispose(); mat.dispose(); tex.dispose(); maske.dispose(); mesh.parent?.remove(mesh); },
  };
  F.rechne(); return F;
}

// ---------- CSS ----------
const CSS = `
.mg.es{position:fixed;inset:0;z-index:20;pointer-events:none;font-family:Rubik,system-ui,sans-serif;color:#f4f7ff}
.mg.es .hidden{display:none!important}
.mg.es.podium>*{display:none!important}
.mg.es.tafel>:not(.pt){visibility:hidden}
.mg.es .mg-top{position:absolute;top:14px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:8px;width:min(96vw,820px)}
.mg.es .mg-title{font-family:Unbounded,Rubik,sans-serif;font-weight:900;font-size:clamp(18px,3vw,28px);background:linear-gradient(180deg,#fff,#8ff0ff 50%,#4fb4ff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 14px rgba(80,180,255,.5))}
.mg.es .mg-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.mg.es .mg-chip{display:flex;align-items:center;gap:6px;padding:4px 10px;border-radius:99px;background:rgba(8,12,34,.6);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(6px);font-size:13px;font-weight:600;transition:opacity .3s}
.mg.es .mg-chip i{width:9px;height:9px;border-radius:50%;background:var(--c);box-shadow:0 0 8px var(--c)}
.mg.es .mg-chip.out{opacity:.5} .mg.es .mg-chip.out span{text-decoration:line-through}
.mg.es .mg-chip b{min-width:20px;padding:0 5px;border-radius:99px;background:rgba(255,255,255,.18);text-align:center;font-weight:800}
.mg.es .mg-status{font-weight:700;font-size:15px;padding:6px 16px;border-radius:99px;background:rgba(8,12,34,.6);border:1px solid rgba(255,255,255,.14)}
.mg.es .mg-status.warn{background:rgba(150,34,20,.85);border-color:#ff9a6b}
.mg.es .mg-banner{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);font-family:Unbounded,Rubik,sans-serif;font-weight:900;text-align:center;font-size:clamp(28px,6.5vw,78px);line-height:1.05;text-shadow:0 6px 30px rgba(0,0,0,.5);white-space:pre-line;width:96vw}
.mg.es .mg-banner small{display:block;font-family:Rubik,sans-serif;font-weight:700;font-size:clamp(14px,2.2vw,22px);margin-top:10px;opacity:.95}
.mg.es .mg-banner.pop{animation:esPop .45s cubic-bezier(.2,1.6,.4,1)}
@keyframes esPop{from{transform:translate(-50%,-50%) scale(.4);opacity:0}}
.mg.es .mg-tag{position:absolute;transform:translate(-50%,-100%);white-space:nowrap;font-weight:700;font-size:12px;padding:2px 9px;border-radius:99px;background:rgba(8,12,34,.62);border:1px solid rgba(255,255,255,.18)}
.mg.es .mg-tag::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--c);margin-right:6px;vertical-align:1px}
.mg.es .mg-tag.you{border-color:#ffd23f}
.mg.es .mg-help{position:absolute;left:14px;bottom:14px;font-size:12px;color:#c5d0ee;background:rgba(8,12,34,.55);padding:8px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.12)}
.mg.es .es-feed{position:absolute;left:14px;top:84px;display:grid;gap:5px;justify-items:start}
.mg.es .es-feed div{font-size:13px;font-weight:600;padding:5px 11px;border-radius:11px;background:rgba(8,12,34,.62);border-left:3px solid var(--c);animation:esFeed 5s both}
@keyframes esFeed{0%{opacity:0;transform:translateX(-14px)}6%,85%{opacity:1;transform:none}100%{opacity:0}}
.mg.es .es-pause{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);display:flex;gap:10px}
.mg.es .es-pause div{display:flex;align-items:center;gap:9px;padding:5px 12px;border-radius:99px;background:rgba(8,12,34,.68);border:1px solid rgba(190,225,255,.25);font-weight:700;font-size:12px;white-space:nowrap;color:#aebbe0}
.mg.es .es-pause i{display:block;width:130px;height:8px;border-radius:5px;background:rgba(255,255,255,.16);overflow:hidden}
.mg.es .es-pause i::before{content:"";display:block;height:100%;border-radius:5px;background:#7f93c9;transform-origin:left;transform:scaleX(var(--p,1))}
.mg.es .es-pause .an{color:#fff;border-color:var(--c);animation:esBereit .28s ease-out}
.mg.es .es-pause .an i::before{background:var(--c);box-shadow:0 0 10px var(--c)}
@keyframes esBereit{40%{transform:scale(1.1)}}
.mg.es .es-wind{position:absolute;left:50%;bottom:62px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:9px 18px;border-radius:16px;background:rgba(8,12,34,.68);border:1px solid rgba(190,225,255,.45);font-weight:700;font-size:15px}
.mg.es .es-wind svg{width:38px;height:38px}
.mg.es .es-wind.warn{border-color:#ff8a5c;color:#ffd0b8}
.mg.es .es-wucht{position:absolute;inset:0;opacity:0;pointer-events:none}
.mg.es .es-schnee{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(235,246,255,0) 62%,rgba(225,240,255,.6))}
.mg.es .es-ziel{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px;border-radius:50%;border:2px solid rgba(255,255,255,.85);box-shadow:0 0 8px rgba(0,20,60,.6)}
.mg.es .es-ziel::after{content:"";position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px;border-radius:50%;background:#fff}
.mg.es .mg-stick{position:absolute;left:24px;bottom:24px;width:130px;height:130px;border-radius:50%;background:rgba(8,12,34,.4);border:2px solid rgba(255,255,255,.2);pointer-events:auto;touch-action:none}
.mg.es .mg-stick b{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px;border-radius:50%;background:rgba(255,255,255,.35)}
.mg.es .mg-btn{position:absolute;width:98px;height:98px;border-radius:50%;border:2px solid rgba(255,255,255,.35);display:grid;place-items:center;font-family:Unbounded,sans-serif;font-weight:700;font-size:12px;pointer-events:auto;touch-action:none;color:#fff;user-select:none}
.mg.es .mg-btn.push{right:20px;bottom:20px;background:radial-gradient(circle at 50% 35%,rgba(255,150,90,.85),rgba(150,50,20,.85))}
.mg.es .mg-btn.jump{right:128px;bottom:26px;width:80px;height:80px;background:radial-gradient(circle at 50% 35%,rgba(110,220,255,.8),rgba(20,80,140,.85))}
@media (min-width:1301px) and (max-width:1480px){ .mg.es .es-pause:has(div+div){bottom:78px} .mg.es:has(.es-pause div+div) .es-wind{bottom:118px} }   /* zwei Balken: über der Tastenhilfe */
@media (max-width:700px){ .mg.es .mg-top{top:70px} .mg.es .mg-chip{font-size:11px;padding:3px 8px} .mg.es .mg-help{display:none} .mg.es .es-feed{top:190px} .mg.es .es-pause{bottom:160px} .mg.es .es-pause i{width:96px} .mg.es .es-wind{bottom:200px} }
@media (pointer:coarse){ .mg.es .mg-help{display:none} .mg.es .es-pause{bottom:160px} .mg.es .es-wind{bottom:200px} }
@media (pointer:coarse) and (orientation:landscape){ .mg.es .es-pause{bottom:14px} .mg.es .es-wind{bottom:52px} }
`;
const EREIGNIS = {
  loch:   { name:'Risse im Eis!',   text:'Weg von den roten Stellen' },
  sturm:  { name:'Schneesturm!',    text:'' },
  pingu:  { name:'Pinguin-Alarm!',  text:'Runter von der Bahn oder drüberspringen' },
  zapfen: { name:'Eiszapfen!',      text:'Raus aus den roten Kreisen' },
  wal:    { name:'Ein Wal!',        text:'Gleich kippt die Scholle' },
};

// ---------- Das Minispiel ----------
export class IceFloe {
  constructor({ getVolume }={}){
    this.arena = buildArena(); this.scene = this.arena.scene; this.sfx = new Sfx(getVolume); this.musik = new ActionMusik(getVolume, 'eis');
    this.deck = new THREE.Group(); this.arena.world.add(this.deck);
    kosmetik(this.arena, 'update'); kosmetik(this, '_kamera', '_wucht', '_hudStep', '_visuals', '_banner', '_feed', '_status', '_beam', '_funken', '_splitter', '_staub', '_welle', '_spritzer');
    this.players = []; this.fx = []; this.hz = []; this.balls = []; this.keys = new Set(); this.active = false;
    this.wind = { x:0, z:0 }; this.kipp = { x:0, z:0 }; this.kippIst = { x:0, z:0 };
    this.touch = { x:0, z:0, active:false, push:false, jump:false };
    this.mouse = { x:0, y:0, inside:false, down:false };
    this._v = V(0,0,0); this._w = V(0,0,0); this.shake = 0;
    this.ringGeo = new THREE.RingGeometry(0.62, 0.8, 40);
    this.zoom = createZoom({ key:'eisscholle', start:7, max:26, aktiv:()=>this.active && this._third() });
    this.floe = buildFloe(floeR(6)); this.deck.add(this.floe.mesh);   // fürs Menü im Hintergrund
    this._onMouse = e=>{
      if(!this.active) return;
      if(e.type==='mouseup'){ if(e.button===0) this.mouse.down = false; return; }
      if(e.target.closest?.('button,select,input,.mg-stick,.mg-btn,#setup,.mgc,.nx-emo')) return;
      if(e.type==='mousemove'){
        this.mouse.x = e.clientX/innerWidth*2-1; this.mouse.y = -(e.clientY/innerHeight*2-1); this.mouse.inside = true;
        const mx = THREE.MathUtils.clamp(e.movementX, -120, 120), my = THREE.MathUtils.clamp(e.movementY, -120, 120);
        this.camYaw -= mx*0.0028; this.camPitch = THREE.MathUtils.clamp(this.camPitch + my*0.0022, -0.5, 1.2); return;
      }
      if(e.button!==0) return;
      if(this._third() && !document.pointerLockElement){ try{ const el = document.body, r = el.requestPointerLock?.({ unadjustedMovement:true }); r?.catch?.(()=>{ try{ el.requestPointerLock()?.catch?.(()=>{}); }catch(e2){} }); }catch(err){} }
      this.mouse.down = this.mouse.klick = true;
    };
    this._onLeave = ()=>{ this.mouse.inside = false; };
    this._onBlur = ()=>{ this.mouse.inside = this.mouse.down = false; this.keys.clear(); };
    this._onKey = e=>{
      if(e.target.closest?.('input,select,textarea')) return;
      if(e.type==='keydown'){ this.keys.add(e.code); if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Slash'].includes(e.code) && this.active) e.preventDefault(); } else this.keys.delete(e.code);
    };
  }
  _me(){ return this.players.find(p=>p.m.human===0); }
  _third(){ return !!this._me() && !this.players.some(p=>p.m.human===1); }
  _camFwd(){ return { x:Math.sin(this.camYaw), z:Math.cos(this.camYaw) }; }
  _alive(){ return this.players.filter(p=>p.alive); }
  _welt(x,y,z,o=this._w){ return o.set(x,y,z).applyMatrix4(this.deck.matrixWorld); }

  // ---------- Start / Ende ----------
  start({ players, difficulty='normal', runden=RUNDEN, onFinish, onAgain, onExit }){
    this.stop();
    Object.assign(this, { onFinish, onAgain, onExit, active:true, t:0, spiel:0, phase:'intro', phaseT:0, _result:false, podium:null, runde:1, runden, karte:setzeKarte(null), _karten:mische([...KARTEN]) });
    this.level = BOT_LEVEL[difficulty] || BOT_LEVEL.normal;
    zeitlupeAus();
    const order = players.slice(0,8), n = order.length; this.T = dauer(n);
    this._buildHud(); this.nx = nxRoot(); this.geistBar = geisterLeiste(this.nx);
    this.emotes = createEmotes({ root:this.nx, spieler:()=>this.players, kamera:()=>this._cam, pos:p=>this._welt(p.body.position.x, p.body.position.y+2.9, p.body.position.z, V(0,0,0)), sichtbar:p=>p.alive || !!p.geist });
    this._aufstellen(order.map(m=>({ m, punkte:0, siege:0, vorher:0, plus:0, platz:0 })));
    addEventListener('keydown', this._onKey); addEventListener('keyup', this._onKey);
    for(const n of ['mousedown','mouseup','mousemove']) addEventListener(n, this._onMouse);
    document.addEventListener('mouseleave', this._onLeave); addEventListener('blur', this._onBlur);
    this.zoom.an();
    this._status('Gleich geht’s los …');
    this._abort = new AbortController();
    const humans = this.players.filter(p=>p.m.human!=null).map(p=>({ name:p.m.name, color:p.m.color, set:p.m.human })), zwei = humans.some(h=>h.set===1);
    showIntro({
      runden, title:'Ice Punch', accent:'#6fd8ff', signal:this._abort.signal, tagline:'Kältebecken 7 · Alle gegen alle',
      rules:[
        { title:'Schubsen', text:'Stoß die anderen ins Wasser. Es ist rutschig, also rechtzeitig gegenlenken!' },
        { title:'Rot = bricht', text:'Rot leuchtendes Eis bricht gleich weg. Die Scholle wird immer kleiner.' },
        { title:'Ereignisse', text:'Schneesturm, Pinguine, Eiszapfen, ein Wal: Es kommt immer etwas dazwischen.' },
        ...(runden>1 ? [{ title:`${runden} Runden`, text:'Wer länger steht, bekommt mehr Punkte. Die höchste Summe gewinnt.' }] : []),
      ],
      controls: zwei ? [['WASD','Laufen'],['Leertaste','Springen'],['F','Schubsen'],['Pfeile','Spieler 2'],['Enter','Springen 2'],['Rechte Umschalttaste','Schubsen 2']]
        : [['WASD','Laufen'],['Linksklick','Schubsen'],['Leertaste','Springen'],['Maus','Umschauen'],['Mausrad','Zoom bis Ego']],
      touchControls:[['Joystick','Laufen'],['SCHUBS','Andere wegstoßen'],['SPRUNG','Springen']],
      humans, botCount:this.players.length-humans.length,
      onCount:n=>{ if(n===0){ this.phase = 'play'; this.phaseT = 0; this.mouse.down = this.mouse.klick = false; announceOne(['Los geht’s!','Und los!']); } },
    }).catch(()=>{});
  }
  /** Neue Scholle und alle Figuren an den Start stellen (zu Beginn jeder Runde) */
  _aufstellen(liste){
    const n = liste.length;
    Object.assign(this, { spiel:0, out:[], hz:[], balls:[], finale:false, shake:0, tafel:null, gewertet:false, evT:6, evLetzt:null, evNr:0, kalbT:9, wucht:null, sturmSeite:Math.random()<0.5 ? 1 : -1 });
    this.wind.x = this.wind.z = this.kipp.x = this.kipp.z = 0; this.mouse.down = this.mouse.klick = false;
    this.floe.dispose(); this.floe = buildFloe(floeR(n)); this.deck.add(this.floe.mesh); this.hud.tags.replaceChildren(); this.hud.chips.replaceChildren(); this.hud.pause.replaceChildren(); this._pausen = null;
    const dreh = rnd(0, 6.28);
    this.players = liste.map(({ m, punkte, siege, vorher, plus, platz, stats },i)=>{
      const a = dreh + i/n*Math.PI*2, r = this.floe.R*0.6, x = Math.cos(a)*r, z = Math.sin(a)*r;
      const c = createCharacter(m.color), body = new THREE.Group(); body.rotation.order = 'YXZ'; body.scale.setScalar(CHAR_SCALE); body.add(c.root); body.position.set(x,0,z);
      const face = Math.atan2(-x,-z); body.rotation.y = face; c.setSkin(m.skin); this.deck.add(body);
      const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color:new THREE.Color(m.color).multiplyScalar(2), transparent:true, opacity:0.9, depthWrite:false })); ring.rotation.x = -Math.PI/2; ring.position.set(x,0.03,z); this.deck.add(ring);
      const tag = document.createElement('div'); tag.className = 'mg-tag'+(m.human!=null ? ' you' : ''); tag.style.setProperty('--c', m.color); tag.textContent = m.name; this.hud.tags.append(tag);
      const chip = document.createElement('div'); chip.className = 'mg-chip'; chip.style.setProperty('--c', m.color); const dot = document.createElement('i'), nm = document.createElement('span'); nm.textContent = m.name; const pkt = document.createElement('b'); pkt.textContent = punkte; if(this.runden<2) pkt.hidden = true; chip.append(dot,nm,pkt); this.hud.chips.append(chip);
      return { m, c, body, ring, tag, chip, pkt, punkte, siege, vorher, plus, platz, bot:!istMensch(m), pos:V(x,0,z), vel:V(0,0,0), y:0, vy:0, face, alive:true, faellt:false, geist:null, weg:0,
        druck:false, will:0, cd:0, jumpCd:0, stun:0, armT:0, schutz:0, von:null, vonT:0, moving:false, gen:0,
        stats:stats || { kicks:0, treffer:0, pingu:0, knapp:0, strecke:0, baelle:0, spruenge:0 }, ai:{ t:Math.random()*0.2, x:0, z:0, ziel:null, zielT:0, nah:99, los:false, jump:false } };
    });
    this.players.forEach((p,i)=>setTimeout(()=>{ if(!this.active || !this.players.includes(p)) return; p.c.show(); this._beam(p.pos, p.m.color); this.sfx.tone(300+i*60, 0.35, { type:'sine', vol:0.1, slide:3 }); }, 300+i*160));
    const me = this._me(); this.camYaw = me ? me.face : 0; this.camPitch = 0.42; this._head = null;
  }
  /** Figuren, Gefahren und Effekte der Runde wegräumen */
  _raeumen(){
    this.tafel?.remove(); this.tafel = null; this.hud?.root.classList.remove('tafel'); if(this.nx) this.nx.style.display = '';
    this.players.forEach(p=>{ p.body.parent?.remove(p.body); p.ring.parent?.remove(p.ring); p.ring.material.dispose(); p.geist?.mats.forEach(m=>m.dispose()); }); this.players = [];
    this.hz.forEach(h=>this._hzWeg(h)); this.hz = []; this.balls.forEach(b=>b.o.parent?.remove(b.o)); this.balls = [];
    this.fx.forEach(f=>{ f.obj.parent?.remove(f.obj); f.dispose?.(); }); this.fx = [];
    this.arena.wal.visible = false; this.wind.x = this.wind.z = this.kipp.x = this.kipp.z = 0;
  }
  /** Punkte der Runde: jeder bekommt so viele, wie andere vor ihm rausgeflogen sind */
  _werten(){
    this.gewertet = true; const folge = [...this._alive(), ...this.out.slice().reverse()], n = folge.length;
    folge.forEach((p,i)=>{ p.vorher = p.punkte; p.plus = n-1-i+(p.kopf||0); p.punkte += p.plus; p.platz = i+1; if(!i) p.siege++; p.pkt.textContent = p.punkte; });
  }
  /** Gesamtstand; bei Gleichstand zählen Rundensiege, dann die letzte Runde */
  _stand(){ return [...this.players].sort((a,b)=>b.punkte-a.punkte || b.siege-a.siege || a.platz-b.platz); }
  _zeigeStand(){
    clearTimeout(this._bannerT); this.hud.banner.classList.add('hidden'); const zwei = this.players.some(p=>p.m.human===1);
    this.hud.root.classList.add('tafel'); if(this.nx) this.nx.style.display = 'none';
    this.tafel = zeigeTafel({ root:this.hud.root, titel:'Punktestand', runde:this.runde, runden:this.runden, farbe:'#6fd8ff',
      zeilen:this._stand().map(p=>({ id:p.m.id, name:p.m.name, color:p.m.color, skin:p.m.skin, ich:p.m.human==null ? false : zwei ? 'P'+(p.m.human+1) : true, vorher:p.vorher, plus:p.plus, punkte:p.punkte })) });
  }
  _naechsteRunde(){
    const liste = this.players.map(p=>({ m:p.m, punkte:p.punkte, siege:p.siege, vorher:p.vorher, plus:p.plus, platz:p.platz, stats:p.stats }));
    this._raeumen(); this.geistBar?.weg(); this.runde++; this.phase = 'bereit'; this.phaseT = 0; this._zahl = 4;
    this.karte = setzeKarte(this._karten[(this.runde-2)%KARTEN.length]);
    this._aufstellen(liste); fuehrerKrone(this); this._banner(this.runde===this.runden ? 'Letzte Runde' : `Runde ${this.runde}`, `Sonderregel: ${this.karte.name}`, 0); this._status('');
  }
  /** Kurzer Countdown vor Runde 2 und 3 */
  _bereit(){
    const z = Math.ceil((3.7-this.phaseT)/0.75); if(z>=this._zahl) return; this._zahl = z; this.hud.banner.classList.toggle('karte', z>0 && !!this.karte);
    if(z>0){ this._banner(String(z), this.karte ? `${this.karte.name}: ${this.karte.text}` : '', 0); this.sfx.tone(440, 0.12, { type:'sine', vol:0.12 }); }
    else { this.phase = 'play'; this.phaseT = 0; this._banner('Los!', '', 700); if(this.koenig) this._feed(`Kopfgeld: +1 Punkt, wer ${this.koenig.m.name} ins Wasser schubst`, '#ffd23f'); this.sfx.tone(880, 0.3, { type:'sine', vol:0.14 }); }
  }
  stop(){
    this.active = false; this.musik.kill(); this._abort?.abort(); this.podium?.close(); this.podium = null; clearTimeout(this._bannerT);
    this.emotes?.dispose(); this.emotes = null; this.nx?.remove(); this.nx = null; document.body.classList.remove('nx-ohne-hilfe'); zeitlupeAus(); this.zoom.aus(); this.sfx.wind(0);
    removeEventListener('keydown', this._onKey); removeEventListener('keyup', this._onKey);
    for(const n of ['mousedown','mouseup','mousemove']) removeEventListener(n, this._onMouse);
    document.removeEventListener('mouseleave', this._onLeave); removeEventListener('blur', this._onBlur);
    try{ if(document.pointerLockElement) document.exitPointerLock(); }catch(e){}
    this._raeumen(); this.hud?.root.remove(); this.hud = null; this.keys.clear();
    Object.assign(this.touch, { x:0, z:0, active:false, push:false, jump:false });
  }

  // ---------- Oberfläche ----------
  _buildHud(){
    if(!document.getElementById('es-css')){ const s = document.createElement('style'); s.id = 'es-css'; s.textContent = CSS; document.head.append(s); }
    const root = document.createElement('div'); root.className = 'mg es';
    root.innerHTML = `<div class="es-schnee"></div><div class="es-wucht"></div><div class="mg-tags"></div>
      <div class="mg-top"><div class="mg-title">Ice Punch</div><div class="mg-chips"></div><div class="mg-status"></div></div>
      <div class="es-feed"></div><div class="mg-banner hidden"></div><div class="es-ziel hidden"></div><div class="es-pause"></div>
      <div class="es-wind hidden"><svg viewBox="0 0 24 24"><path d="M12 2l7 9h-4.5v11h-5V11H5z" fill="currentColor"/></svg><span></span></div>
      <div class="mg-help">Laufen: WASD · Schubsen: Linksklick oder F · Springen: Leertaste · Mausrad: Zoom<br>2. Spieler: Pfeiltasten · Springen: Enter · Schubsen: rechte Umschalttaste</div>`;
    document.body.append(root); const q = s=>root.querySelector(s);
    this.hud = { root, tags:q('.mg-tags'), chips:q('.mg-chips'), status:q('.mg-status'), banner:q('.mg-banner'), feed:q('.es-feed'), wind:q('.es-wind'), pfeil:q('.es-wind svg'), windT:q('.es-wind span'), schnee:q('.es-schnee'), wucht:q('.es-wucht'), ziel:q('.es-ziel'), pause:q('.es-pause') };
    if(istTouch()) this._buildTouch(root);
  }
  _buildTouch(root){
    const T = this.touch, stick = document.createElement('div'); stick.className = 'mg-stick'; const knob = document.createElement('b'); stick.append(knob); root.append(stick);
    let id = null;
    const move = e=>{ const r = stick.getBoundingClientRect(); let dx = (e.clientX-r.left-r.width/2)/(r.width/2), dy = (e.clientY-r.top-r.height/2)/(r.height/2); const l = Math.hypot(dx,dy); if(l>1){ dx/=l; dy/=l; } T.x = dx; T.z = dy; knob.style.transform = `translate(${dx*37}px,${dy*37}px)`; };
    stick.addEventListener('pointerdown', e=>{ id = e.pointerId; stick.setPointerCapture(id); T.active = true; move(e); });
    stick.addEventListener('pointermove', e=>{ if(e.pointerId===id) move(e); });
    const end = e=>{ if(e.pointerId!==id) return; id = null; T.x = T.z = 0; T.active = false; knob.style.transform = ''; };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    for(const [k,cls,text] of [['push','push','SCHUBS'],['jump','jump','SPRUNG']]){ const b = document.createElement('div'); b.className = 'mg-btn '+cls; b.textContent = text; root.append(b);
      b.addEventListener('pointerdown', e=>{ e.preventDefault(); b.setPointerCapture(e.pointerId); T[k] = true; }); for(const n of ['pointerup','pointercancel']) b.addEventListener(n, ()=>{ T[k] = false; }); }
  }
  _status(text, warn=false){ const s = this.hud?.status; if(!s) return; if(s.textContent!==text) s.textContent = text; s.classList.toggle('warn', warn); }
  _banner(big, small, ms=1800){
    if(!this.hud) return; const b = this.hud.banner; b.textContent = big; if(small){ const s = document.createElement('small'); s.textContent = small; b.append(s); }
    b.classList.remove('hidden','pop'); void b.offsetWidth; b.classList.add('pop'); clearTimeout(this._bannerT); if(ms) this._bannerT = setTimeout(()=>b.classList.add('hidden'), ms);
  }
  _feed(text, farbe){ const f = this.hud?.feed; if(!f) return; const d = document.createElement('div'); d.textContent = text; d.style.setProperty('--c', farbe); f.append(d); while(f.children.length>4) f.firstChild.remove(); setTimeout(()=>d.remove(), 5000); }

  // ---------- Ablauf ----------
  update(dt, camera){
    if(!this.active) return;
    dt = spielZeit(dt); this.t += dt; this.phaseT += dt;
    const warn = this.hz.find(h=>h.art==='sturm' && h.t<STURM_WARN);
    this.arena.update(this.t, dt, { x:this.wind.x/STURM_KRAFT, z:this.wind.z/STURM_KRAFT }, warn ? { x:-warn.dx, z:-warn.dz } : null);
    if(this.phase==='play'){ this.spiel += dt; this._regie(dt); }
    else if(this.phase==='bereit') this._bereit();
    else if(this.phase==='end' && !this._result){
      if(!this.gewertet) this._werten();
      const steht = this.phaseT-2.6; if(this.runden<2){ if(steht>0) this._showResult(); }
      else if(steht>TAFEL_ZEIT){ if(this.runde<this.runden){ this._naechsteRunde(); } else { this.tafel?.remove(); this.tafel = null; this._showResult(); } }
      else if(steht>0 && !this.tafel) this._zeigeStand();
    }
    this.musik.laufen(this.phase!=='intro' && !this._result, this.phase==='play' ? this.spiel/this.T : 0);   // läuft zwischen den Runden weiter
    this._ereignisse(dt); this._eis(dt);
    // Scholle schaukelt leicht, beim Wal kippt sie
    const k = 1-Math.exp(-dt*3); this.kippIst.x += (this.kipp.x-this.kippIst.x)*k; this.kippIst.z += (this.kipp.z-this.kippIst.z)*k;
    this.deck.rotation.set(Math.sin(this.t*0.7)*0.006 + this.kippIst.z, 0, Math.cos(this.t*0.55)*0.006 - this.kippIst.x); this.deck.position.y = Math.sin(this.t*0.9)*0.05; this.deck.updateMatrixWorld(true);
    this._step(dt); this._baelle(dt); this._visuals(dt);
    this._cam = camera; this.emotes?.update(dt);
    if(this.podium) this.podium.update(dt); else { this._kamera(dt, camera); siegerKamera(this, camera, dt, this.phase==='end' && this._alive().length===1 ? this._alive()[0] : null); }
    this._hudStep();
  }

  /** Regie: wann bricht der Rand ab, wann kommt welches Ereignis */
  _regie(dt){
    const F = this.floe, u = this.spiel/this.T;
    this.kalbT -= dt;
    if(this.kalbT<=0){
      const soll = Math.max(0, 1 - 0.93*Math.pow(u, 0.9))*F.start, zuviel = F.n - soll;
      if(u>=1){ this.kalbT = 1.7; const l = F.da().sort((a,b)=>a.tiefe-b.tiefe || Math.hypot(b.x-F.mx,b.z-F.mz)-Math.hypot(a.x-F.mx,a.z-F.mz)); this._brechen(l.slice(0, 1)); }
      else if(zuviel>=3){ this.kalbT = 3.2; this._kalben(Math.min(zuviel, Math.max(4, F.n*0.2))); }
      else this.kalbT = 0.8;
      const lose = F.inseln(); if(lose.length) this._brechen(lose, 3);
    }
    this.evT -= dt;
    if(this.evT<=0 && u<1.05){
      const laeuft = a=>this.hz.some(h=>h.art===a), moegl = ['sturm','pingu','loch','zapfen','wal'].filter(a=>a!==this.evLetzt && !laeuft(a) && !(a==='wal' && (this.evNr<2 || laeuft('sturm'))) && !(a==='sturm' && laeuft('wal')) && !(a==='loch' && F.n<18));
      // die ersten drei Ereignisse stellen Loch, Sturm und Pinguin einmal vor
      const erst = this.evNr===0 ? (this._erst = mische(['sturm','pingu','loch'])) : this._erst;
      const a = this.evNr<3 && moegl.includes(erst[this.evNr]) ? erst[this.evNr] : pick(moegl);
      if(a) this._ereignis(a); this.evLetzt = a; this.evNr++;
      this.evT = 7.5 - Math.min(1,u)*2.6 + Math.random();
    }
    if(!this.finale && this._alive().length===2 && this.players.length>2){ this.finale = true; this.sfx.finale(); this._banner('Finale!', this._alive().map(p=>p.m.name).join(' gegen '), 1800); announceOne(['Finale!']); }
  }
  _ereignis(art, o={}){
    const F = this.floe, E = EREIGNIS[art], opfer = this._alive(); if(!opfer.length) return; let text = E.text;
    const h = { art, t:0, objs:[], ...o };
    if(art==='loch'){
      // Löcher eher innen, nie genau unter allen gleichzeitig
      const l = F.da().filter(c=>c.tiefe>=2); if(!l.length) return; const n = 1+(this.spiel>this.T*0.35 ? 1 : 0)+(this.players.length>5 ? 1 : 0);
      for(let i=0;i<n;i++){ const c = pick(l); this._brechen([c, ...c.nb.filter(()=>Math.random()<0.6).slice(0,4)]); }
    } else if(art==='sturm'){
      // abwechselnd von einer Seite und der gegenüberliegenden, ab und zu dreht die Achse
      if(!this.sturmAchse || Math.random()<0.3) this.sturmAchse = Math.random()<0.5 ? 'x' : 'z';
      this.sturmSeite *= -1; h.dx = this.sturmAchse==='x' ? this.sturmSeite : 0; h.dz = this.sturmAchse==='z' ? this.sturmSeite : 0;
      text = this._seite(h.dx, h.dz); this.sfx._c();
    } else if(art==='pingu'){
      const n = this.spiel>this.T*0.6 ? 3 : this.spiel>this.T*0.3 ? 2 : 1; h.bahnen = [];
      for(let i=0;i<n;i++){
        const z = pick(opfer), a = rnd(0, Math.PI*2), dx = Math.cos(a), dz = Math.sin(a), px = z.pos.x+rnd(-0.7,0.7), pz = z.pos.z+rnd(-0.7,0.7), q = px*-dz+pz*dx, L = Math.sqrt(Math.max(4,(F.R+1)*(F.R+1)-q*q));   // q = Abstand der Bahn von der Mitte
        const o = new THREE.Mesh(this.arena.pg, this.arena.pm); o.castShadow = true; o.rotation.order = 'YXZ'; o.scale.setScalar(1.35); o.visible = false; this.deck.add(o);
        const bm = this._bahnMat(), b = new THREE.Mesh(new THREE.PlaneGeometry(1.9, L*2), bm); b.rotation.order = 'YXZ'; b.rotation.set(-Math.PI/2, Math.atan2(dx,dz)+Math.PI, 0); b.position.set(-dz*q, 0.035, dx*q); bm.uniforms.uL.value = L*2; this.deck.add(b);
        h.objs.push(o, b); h.bahnen.push({ dx, dz, cx:-dz*q, cz:dx*q, L, o, b, warte:i*0.55, s:-L-6, ab:new Set(), y:0 });
      }
      this.sfx.quak(); if(n>1) text = `${n} Pinguine rutschen über die Scholle`;
    } else if(art==='zapfen'){
      const n = 3+Math.round(this.spiel/this.T*3); h.liste = [];
      for(let i=0;i<n;i++){
        const z = i<2 ? pick(opfer).pos : pick(F.da()) || { x:0, z:0 };
        const ring = new THREE.Mesh(new THREE.RingGeometry(ZAPFEN_R*0.88, ZAPFEN_R, 48), glowMat(1.7,0.08,0.02,{ transparent:true, opacity:0.9, depthWrite:false })), voll = new THREE.Mesh(new THREE.CircleGeometry(ZAPFEN_R*0.88, 40), glowMat(1.1,0.03,0.01,{ transparent:true, opacity:0.55, depthWrite:false }));
        for(const m of [ring,voll]){ m.rotation.x = -Math.PI/2; m.position.set(z.x+rnd(-0.6,0.6), 0.04, z.z+rnd(-0.6,0.6)); m.visible = false; this.deck.add(m); } voll.position.copy(ring.position);
        const o = new THREE.Mesh(this._zapfGeo || (this._zapfGeo = new THREE.ConeGeometry(0.55, 3.2, 7).rotateX(Math.PI).translate(0,1.6,0)), this._zapfMat || (this._zapfMat = new THREE.MeshStandardMaterial({ color:'#bfe9ff', roughness:0.15, emissive:'#2f9fe8', emissiveIntensity:0.35, flatShading:true }))); o.castShadow = true; o.visible = false; this.deck.add(o);
        h.objs.push(ring, voll, o); h.liste.push({ x:ring.position.x, z:ring.position.z, ring, voll, o, warte:i*0.35, fertig:false });
      }
    } else if(art==='wal'){ const a = rnd(0, Math.PI*2); h.dx = Math.cos(a); h.dz = Math.sin(a); this.arena.wal.visible = true; this.sfx.wal(); }
    this.hz.push(h); this.sfx.alarm(); this._banner(E.name, text, 1900); h.text = text ? `${E.name} ${text}` : E.name;
  }
  /** Woher kommt der Wind, aus Sicht der Kamera? dx/dz = Richtung, in die er weht */
  _seite(dx, dz){
    if(!this._third()) return dx ? `von ${dx>0 ? 'links' : 'rechts'} nach ${dx>0 ? 'rechts' : 'links'}` : dz>0 ? 'von hinten nach vorn' : 'von vorn nach hinten';
    const f = this._camFwd(), v = dx*f.x+dz*f.z, r = dx*-f.z+dz*f.x;
    return Math.abs(r)>=Math.abs(v) ? (r>0 ? 'von links nach rechts' : 'von rechts nach links') : v>0 ? 'von hinten, stemm dich dagegen' : 'von vorn, lauf dagegen an';
  }
  _bahnMat(){ return new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, uniforms:{ uT:{value:0}, uL:{value:10}, uA:{value:0} }, vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 vUv; uniform float uT,uL,uA; void main(){ float x=abs(vUv.x-.5)*2.; float y=vUv.y*uL; float p=step(.5,fract((y+x*.7)*.55-uT*2.2))*smoothstep(.82,.76,x); float r=smoothstep(.86,.93,x); float e=smoothstep(0.,.08,vUv.y)*smoothstep(1.,.92,vUv.y); gl_FragColor=vec4(vec3(1.5,.09,.02),(p*.6+r*.95+.14)*uA*e); }` }); }
  _hzWeg(h){ h.objs.forEach(o=>{ o.parent?.remove(o); if(o.geometry!==this.arena.pg && o.geometry!==this._zapfGeo) o.geometry.dispose(); if(o.material!==this.arena.pm && o.material!==this._zapfMat) o.material.dispose(); }); }

  _ereignisse(dt){
    this.wind.x = this.wind.z = 0; this.kipp.x = this.kipp.z = 0;
    for(let i=this.hz.length-1;i>=0;i--){
      const h = this.hz[i]; h.t += dt; let fertig = false;
      if(h.art==='loch') fertig = h.t>WARN_RISS+0.4;
      else if(h.art==='sturm'){
        const s = h.t-STURM_WARN; if(s>0){ const k = Math.min(1, s/0.9)*Math.min(1, Math.max(0, STURM_T-s)/0.8)*(0.85+0.3*Math.sin(this.t*2.1)+0.12*Math.sin(this.t*5.3)); this.wind.x = h.dx*STURM_KRAFT*k; this.wind.z = h.dz*STURM_KRAFT*k; }
        fertig = s>STURM_T;
      } else if(h.art==='pingu') fertig = this._pinguine(h, dt);
      else if(h.art==='zapfen') fertig = this._zapfen(h, dt);
      else if(h.art==='wal') fertig = this._wal(h, dt);
      if(fertig){ this._hzWeg(h); this.hz.splice(i,1); if(h.art==='wal') this.arena.wal.visible = false; }
    }
    this.sfx.wind(Math.hypot(this.wind.x, this.wind.z)/STURM_KRAFT);
  }
  _pinguine(h, dt){
    let alle = true;
    for(const b of h.bahnen){
      const t = h.t-b.warte; b.b.material.uniforms.uT.value = this.t; b.b.material.uniforms.uA.value = t<0 ? 0 : Math.min(1, t*4)*(b.s>b.L*0.6 ? Math.max(0, 1-(b.s-b.L*0.6)/(b.L*0.4)) : 1);
      if(t<PINGU_WARN){ alle = false; continue; }
      if(b.s>b.L+7) { b.o.visible = false; continue; }
      alle = false; if(!b.o.visible){ b.o.visible = true; b.y = WASSER; this._spritzer(b.cx+b.dx*b.s, b.cz+b.dz*b.s, 0.7); this.sfx.quak(); }
      b.s += PINGU_V*dt; const x = b.cx+b.dx*b.s, z = b.cz+b.dz*b.s, eis = this.floe.fest(x,z);
      // springt aus dem Wasser aufs Eis, hüpft über Löcher und am Ende wieder hinein
      const aussen = Math.abs(b.s)-b.L, ziel = aussen>0 ? (b.s<0 ? Math.sin(Math.min(1, aussen/6)*Math.PI)*1.6 + WASSER*Math.min(1,aussen/6) : 0.5-aussen*0.42) : eis ? 0 : 0.6;
      b.y += (ziel-b.y)*Math.min(1, dt*14); if(b.s>b.L+3.2 && !b.platsch){ b.platsch = true; this._spritzer(x, z, 0.8); this.sfx.puff(); }
      b.o.position.set(x-b.dx*0.8, b.y+0.55, z-b.dz*0.8); b.o.rotation.set(Math.PI/2-(aussen>0 && b.s>0 ? -aussen*0.12 : 0), Math.atan2(b.dx,b.dz), 0); b.o.rotation.z = Math.sin(this.t*13)*0.12;
      if(eis && Math.random()<dt*26) this._staub(x-b.dx, z-b.dz, '#ffffff');
      for(const p of this.players){ if(!p.alive || p.faellt || b.ab.has(p) || p.y>b.y+0.85) continue; const rx = p.pos.x-x, rz = p.pos.z-z; if(rx*rx+rz*rz<1.25*1.25){ b.ab.add(p); const s = Math.sign(rx*-b.dz+rz*b.dx)||1; this._stoss(p, b.dx*PINGU_STOSS-b.dz*s*2.4, b.dz*PINGU_STOSS+b.dx*s*2.4, 0.36, 2.6); p.stats.pingu++; p.grund = 'pingu'; this.sfx.hit(0.8); this.sfx.quak(); this._funken(p.pos, '#ffffff', 12); if(p.m.human!=null) this.shake = 0.6; this.emotes?.bot(p, 2, 0.7); } }
    }
    return alle;
  }
  _zapfen(h, dt){
    let alle = true;
    for(const z of h.liste){
      if(z.fertig) continue; alle = false; const t = h.t-z.warte; if(t<0) continue;
      z.ring.visible = z.voll.visible = true; const u = Math.min(1, t/ZAPFEN_WARN); z.voll.scale.setScalar(Math.max(0.01,u)); z.ring.material.opacity = 0.6+0.35*Math.sin(this.t*(10+u*16));
      const f = t-(ZAPFEN_WARN-0.55); if(f>0){ z.o.visible = true; z.o.position.set(z.x, Math.max(0, 22*(1-f/0.55)), z.z); }
      if(t>=ZAPFEN_WARN){
        z.fertig = true; z.ring.visible = z.voll.visible = z.o.visible = false; this.sfx.rumms(); this.sfx.crack(); this._funken({ x:z.x, y:0, z:z.z }, '#bfe9ff', 22, 1.1); this._welle(z.x, z.z, '#bfe9ff', ZAPFEN_R);
        const c = this.floe.unter(z.x, z.z); if(c && c.zustand===0) this._brechen([c], 1.1); else if(!c || c.zustand>1) this._spritzer(z.x, z.z, 1);
        for(const p of this.players){ if(!p.alive || p.faellt || p.y>1.6) continue; const dx = p.pos.x-z.x, dz = p.pos.z-z.z, d = Math.hypot(dx,dz); if(d<ZAPFEN_R+0.2){ const k = d>0.05 ? 1/d : 0, s = 7.5-d*1.1; this._stoss(p, dx*k*s, dz*k*s, d<1 ? 0.6 : 0.3, 3); p.grund = 'zapfen'; if(p.m.human!=null) this.shake = 0.7; } }
        const me = this._me(); if(me && Math.hypot(me.pos.x-z.x, me.pos.z-z.z)<7) this.shake = Math.max(this.shake, 0.4);
      }
    }
    return alle;
  }
  _wal(h, dt){
    // schwimmt unter der Scholle durch und stößt von unten dagegen: alles rutscht in Schwimmrichtung
    const w = this.arena.wal, s = -26+h.t/WAL_WARN*23, nach = h.t-WAL_WARN, weg = nach>0 ? -3+nach*9 : s, y = nach>0 ? WASSER-3-nach*0.6 : WASSER-1.6-Math.max(0,1-Math.abs(s+15)/7)*-1.6 - Math.max(0,(s+12)/9)*1.5;
    w.position.set(h.dx*weg, y, h.dz*weg); w.rotation.set(Math.sin(this.t*2)*0.06, Math.atan2(h.dx,h.dz), 0); w.userData.fluke.rotation.x = Math.sin(this.t*5)*0.45;
    if(!h.pust && s>-16){ h.pust = true; this._spritzer(h.dx*s, h.dz*s, 1.6); this.sfx.puff(); }
    if(nach>0 && !h.bumm){ h.bumm = true; this.sfx.rumms(); this.shake = 0.8; for(const p of this.players) if(p.alive && !p.faellt && p.y<=0.01){ p.vy = 3.2; p.y = 0.02; } }
    if(nach>0){ const k = Math.sin(Math.min(1, nach/WAL_T)*Math.PI); this.kipp.x = h.dx*KIPP*k; this.kipp.z = h.dz*KIPP*k; }
    return nach>WAL_T+0.3;
  }

  // ---------- Eis ----------
  _brechen(liste, warn=WARN_RISS){ let neuR = false; for(const c of liste) if(c.zustand===0){ c.zustand = 1; c.t = 0; c.warn = warn; neuR = true; } if(neuR){ this.floe.rechne(); this.sfx.crack(); } }
  /** Ein zusammenhängendes Stück vom Rand abbrechen lassen */
  _kalben(n){
    const F = this.floe, rand = F.da().filter(c=>c.tiefe===1); if(!rand.length) return;
    // dort, wo die Scholle am weitesten herausragt, damit der Rest kompakt bleibt
    const w = c=>Math.hypot(c.x-F.mx, c.z-F.mz)+Math.random()*2.2; let start = rand[0], best = -1; for(const c of rand){ const v = w(c); if(v>best){ best = v; start = c; } }
    const l = [start]; let i = 0; while(l.length<n && i<l.length){ const nb = l[i++].nb.filter(o=>o.zustand===0 && !l.includes(o) && o.tiefe<=2).sort((a,b)=>a.tiefe-b.tiefe); for(const o of nb) if(l.length<n && (o.tiefe===1 || Math.random()<0.35)) l.push(o); }
    this._brechen(l);
  }
  /** Wind und Eiskarte zwischen Scholle und Wasser austauschen */
  _wetterAufsEis(){ const A = this.arena, u = this.floe.u; u.uSturm.value = A.sturm.value; u.uDir.value.copy(A.richtung.value); u.uLauf.value.copy(A.lauf); A.wasser.uniforms.uMaske.value = this.floe.maske; }
  _eis(dt){
    let weg = 0, mx = 0, mz = 0;
    for(const c of this.floe.cells) if(c.zustand===1){ c.t += dt; if(c.t>=c.warn){ c.zustand = 2; c.vy = -0.4; weg++; mx += c.x; mz += c.z; if(Math.random()<0.6) this._spritzer(c.x, c.z, 0.35); if(Math.random()<0.7) this._splitter(c.x, c.z); } }
    if(weg){ this.floe.rechne(); this.sfx.brk(); const me = this._me(); if(me && Math.hypot(me.pos.x-mx/weg, me.pos.z-mz/weg)<6) this.shake = Math.max(this.shake, 0.35); }
    this.floe.update(this.t, dt); this._wetterAufsEis();
  }

  // ---------- Eingaben ----------
  _mensch(p){
    const N = eingabe(p); if(!N) return this._tasten(p);
    return { x:N.x||0, z:N.z||0, push:!!N.d, jump:!!N.j, aim:N.a!=null ? { x:Math.sin(N.a), z:Math.cos(N.a) } : null, wurf:!!N.w, hoch:N.h||0 };
  }
  netzLies(){
    const p = this._me(); if(!p) return null; const i = this._tasten(p), g = !!p.geist;
    return { x:i.x, z:i.z, d:i.push, j:i.jump, a:i.aim && (i.push || p.armT>0) ? Math.atan2(i.aim.x, i.aim.z)||0.0001 : null, w:g && i.wurf, h:g && i.hoch, bk:g && i.wurf && this._cam && blickVon(this._cam) };
  }
  _tasten(p){
    const k = this.keys, T = this.touch, set = p.m.human, solo = !this.players.some(o=>o.m.human===1); let x = 0, z = 0, push = false, jump = false; const G = geistTasten(k, set, !solo);   // G: nur für Geister
    let wurf = G.aktion;
    if(set===0){
      if(k.has('KeyA')) x--; if(k.has('KeyD')) x++; if(k.has('KeyW')) z--; if(k.has('KeyS')) z++;
      jump = k.has('Space') || T.jump; push = this.mouse.down || this.mouse.klick || k.has('KeyF') || T.push; wurf = wurf || this.mouse.down || this.mouse.klick || T.push || T.jump;
      if(T.active){ x = T.x; z = T.z; } this.mouse.klick = false;
    }
    if(set===1 || solo){ if(k.has('ArrowLeft')) x--; if(k.has('ArrowRight')) x++; if(k.has('ArrowUp')) z--; if(k.has('ArrowDown')) z++; jump = jump || k.has('Enter') || k.has('NumpadEnter'); push = push || k.has('ShiftRight') || k.has('Numpad0'); }
    let aim = null;
    if(set===0 && this._third()){ const f = this._camFwd(), rx = -f.z, rz = f.x, a = -z*f.x+x*rx, b = -z*f.z+x*rz; x = a; z = b; if(!istTouch()) aim = f; }
    const l = Math.hypot(x,z); if(l>1){ x/=l; z/=l; }
    return { x, z, push, jump, aim, wurf, hoch:G.hoch };
  }
  _bot(p, dt){
    const ai = p.ai, L = this.level, F = this.floe; ai.t -= dt; ai.zielT -= dt;
    if(ai.t<=0){
      ai.t = L.think*rnd(0.7,1.3); const W = this.wind, fx = W.x+this.kipp.x/KIPP*KIPP_KRAFT, fz = W.z+this.kipp.z/KIPP*KIPP_KRAFT;
      // Gegner aussuchen: nah dran und möglichst zwischen mir und dem Wasser
      if(ai.zielT<=0 || !ai.ziel?.alive || ai.ziel.faellt){
        ai.zielT = rnd(1.5,3.5); ai.ziel = null; ai.lust = Math.random()<L.lust*(this.spiel<5 ? 0.35 : 0.8) || (this._alive().length<=2 && Math.random()<(this.spiel<20 ? 0.25 : 0.8));
        if(ai.lust){ let b = 1e9; for(const o of this.players){ if(o===p || !o.alive || o.faellt) continue; const d = Math.hypot(o.pos.x-p.pos.x, o.pos.z-p.pos.z)+F.tiefe(o.pos.x,o.pos.z)*0.9+rnd(0,3)-(o===this.koenig ? 1.8 : 0); if(d<b){ b = d; ai.ziel = o; } } }
      }
      let gx = F.mx-p.pos.x, gz = F.mz-p.pos.z, gw = 0.5, o = ai.ziel; const meine = F.tiefe(p.pos.x, p.pos.z);
      if(o && meine>=(F.n<25 ? 1 : 2)){
        // auf die Innenseite des Gegners, dann nach außen schubsen
        let ax = o.pos.x-F.mx, az = o.pos.z-F.mz; const al = Math.hypot(ax,az)||1; ax/=al; az/=al; const d = Math.hypot(o.pos.x-p.pos.x, o.pos.z-p.pos.z);
        const vor = Math.min(0.4, d*0.08), k = d>2.6 ? 1.5 : 0.6; gx = o.pos.x+o.vel.x*vor-ax*k-p.pos.x; gz = o.pos.z+o.vel.z*vor-az*k-p.pos.z; gw = 2.1;
        ai.nah = d;
      } else { ai.nah = 99; if(Math.hypot(gx,gz)<2.2){ gx = Math.sin(this.t*0.7+p.pos.x)*1; gz = Math.cos(this.t*0.6+p.pos.z)*1; gw = 0.25; } }
      const gl = Math.hypot(gx,gz)||1; gx/=gl; gz/=gl;
      // 16 Richtungen vorausdenken: wo lande ich, wenn ich so weiterlaufe (mit Rutschen und Wind)?
      let best = -1e9, bx = 0, bz = 0, gefahr = false;
      for(let i=-1;i<16;i++){
        const a = i/16*Math.PI*2, dx = i<0 ? 0 : Math.cos(a), dz = i<0 ? 0 : Math.sin(a); let s = (dx*gx+dz*gz)*gw + Math.random()*L.fehler*1.6, ab = false;
        for(const [T,w] of [[0.3,9],[0.65,6],[1.0,2.5]]){
          const A = i<0 ? 0 : A_LAUF*0.5*T*T*0.8, x = p.pos.x+p.vel.x*T*0.9+dx*A+fx*0.5*T*T, z = p.pos.z+p.vel.z*T*0.9+dz*A+fz*0.5*T*T, t = F.tiefe(x,z);
          s += t ? Math.min(t,4)*0.8*(w/6) : -w; if(!t && T<0.5) ab = true;
          for(const h of this.hz){
            if(h.art==='pingu') for(const b of h.bahnen){ if(h.t<b.warte || b.s>b.L) continue; const q = Math.abs((x-b.cx)*-b.dz+(z-b.cz)*b.dx), v = (p.pos.x-b.cx)*b.dx+(p.pos.z-b.cz)*b.dz; if(q<1.5 && b.s<v+1) s -= (1.5-q)*2.4*L.reflex; }
            else if(h.art==='zapfen') for(const c of h.liste){ if(c.fertig || h.t<c.warte) continue; const d = Math.hypot(x-c.x,z-c.z); if(d<ZAPFEN_R+0.4) s -= (ZAPFEN_R+0.4-d)*1.5*L.reflex; }
          }
        }
        if(s>best){ best = s; bx = dx; bz = dz; gefahr = ab; }
      }
      ai.x = bx; ai.z = bz;
      // Springen: über ein Loch, wenn es sonst abwärts geht und drüben Eis ist, oder über einen Pinguin
      ai.jump = gefahr && Math.random()<L.reflex && F.sicher(p.pos.x+p.vel.x*0.62, p.pos.z+p.vel.z*0.62);
      for(const h of this.hz) if(h.art==='pingu') for(const b of h.bahnen){ if(!b.o.visible) continue; const v = (p.pos.x-b.cx)*b.dx+(p.pos.z-b.cz)*b.dz-b.s, q = Math.abs((p.pos.x-b.cx)*-b.dz+(p.pos.z-b.cz)*b.dx); if(q<1.4 && v>1 && v<PINGU_V*0.36 && Math.random()<L.reflex*0.8) ai.jump = true; }
      // Schubsen, sobald jemand in Reichweite ist (schwächere Bots zögern länger)
      ai.los = p.cd<=0 && ai.nah<PUSH_R-0.25 && Math.random()<L.drauf; if(ai.los && Math.random()<0.6) ai.zielT = Math.min(ai.zielT, 0.2);
    }
    let aim = null; if(ai.ziel && ai.nah<5){ const a = Math.atan2(ai.ziel.pos.x+ai.ziel.vel.x*0.08-p.pos.x, ai.ziel.pos.z+ai.ziel.vel.z*0.08-p.pos.z)+(Math.sin(this.t*3+p.pos.x)*L.fehler*0.7); aim = { x:Math.sin(a), z:Math.cos(a) }; }
    const jump = ai.jump; ai.jump = false; const push = ai.los; ai.los = false;
    return { x:ai.x*L.speed, z:ai.z*L.speed, push, jump, aim, hoch:0 };
  }

  // ---------- Simulation ----------
  _stoss(p, jx, jz, stun, hoch=0){ this._wucht(p, jx, jz, true); p.vel.x += jx; p.vel.z += jz; const v = Math.hypot(p.vel.x,p.vel.z); if(v>16){ p.vel.x *= 16/v; p.vel.z *= 16/v; } p.stun = Math.max(p.stun, stun); if(hoch && p.y<=0.01){ p.vy = hoch; p.y = 0.02; } }
  _schubs(p){
    p.cd = PUSH_CD; p.armT = 0.3; p.will = 0;
    const fx = Math.sin(p.face), fz = Math.cos(p.face); let n = 0;
    p.vel.x += fx*2.2; p.vel.z += fz*2.2; this.sfx.whiff();
    for(const o of this.players){
      if(o===p || !o.alive || o.faellt || Math.abs(o.y-p.y)>1.3) continue;
      const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = Math.hypot(dx,dz); if(d>PUSH_R+0.1) continue;
      if(d>0.6 && Math.abs(winkel(Math.atan2(dx,dz)-p.face))>PUSH_W) continue;
      let ux = fx*1.5+dx/(d||1), uz = fz*1.5+dz/(d||1); const l = Math.hypot(ux,uz)||1, S = o.schutz>0 ? 0.5 : 1; ux*=S/l; uz*=S/l; o.schutz = SCHUTZ;
      this._stoss(o, ux*PUSH, uz*PUSH, STUN, 2); o.von = p; o.vonT = 4; o.grund = 'schubs'; n++; p.stats.treffer++;
      this._funken(o.pos, p.m.color, 14);
    }
    if(n){ this._wucht(p, fx*PUSH, fz*PUSH, false); this.sfx.hit(0.5); this._welle((p.pos.x+fx*1.2), p.pos.z+fz*1.2, p.m.color, 1.4); p.vel.x -= fx*1.6; p.vel.z -= fz*1.6; }
  }
  _step(dt){
    const F = this.floe, spielt = this.phase==='play', K = this.kippIst;
    for(const p of this.players){
      p.cd -= dt; p.jumpCd -= dt; p.stun -= dt; p.armT -= dt; p.vonT -= dt; p.schutz -= dt;
      if(p.geist){ this._geist(p, dt); continue; }
      if(!p.alive) { p.weg += dt; if(p.weg>1.5 && !p.geist && this.phase!=='end') this._werdeGeist(p); continue; }
      const frei = spielt && !p.faellt; let inp = { x:0, z:0, push:false, jump:false, aim:null };
      if(frei) inp = p.bot ? this._bot(p, dt) : this._mensch(p);
      // Blickrichtung
      if(p.stun<=0 && frei){ if(inp.aim && (inp.push || p.armT>0)) p.face = Math.atan2(inp.aim.x, inp.aim.z); else if(Math.hypot(inp.x,inp.z)>0.15) p.face = Math.atan2(inp.x, inp.z); }
      // Schubsen: ein Druck = ein Stoß; kurz zu früh gedrückt zählt noch
      if(inp.push && !p.druck) p.will = 0.18; p.druck = inp.push; p.will -= dt; if(frei && p.will>0 && p.cd<=0 && p.stun<=0) this._schubs(p);
      const boden = p.y<=0.001 && !p.faellt;
      if(inp.jump && boden && p.jumpCd<=0 && p.stun<=0){ p.vy = JUMP; p.y = 0.02; p.jumpCd = JUMP_CD; p.stats.spruenge++; this.sfx.jump(); this._staub(p.pos.x, p.pos.z, '#ffffff'); }
      // Rutschen: Tempo nähert sich nur langsam dem Wunschtempo
      const tempo = SPEED, geht = Math.hypot(inp.x,inp.z)>0.1; let ax = inp.x*tempo-p.vel.x, az = inp.z*tempo-p.vel.z; const al = Math.hypot(ax,az), A = (!boden ? A_LUFT : p.stun>0 ? 3.5 : geht ? A_LAUF : A_STEH)*dt;
      if(!p.faellt){ if(al>A){ ax *= A/al; az *= A/al; } p.vel.x += ax; p.vel.z += az; }
      if(this.phase!=='end' && !p.faellt){ p.vel.x += (this.wind.x + (boden ? K.x/KIPP*KIPP_KRAFT : 0))*dt; p.vel.z += (this.wind.z + (boden ? K.z/KIPP*KIPP_KRAFT : 0))*dt; }
      p.pos.x += p.vel.x*dt; p.pos.z += p.vel.z*dt; p.moving = geht && boden; if(boden) p.stats.strecke += Math.hypot(p.vel.x,p.vel.z)*dt;
      // Höhe
      if(p.y>0 || p.vy>0 || p.faellt){ p.vy -= GRAV*dt; p.y += p.vy*dt; if(p.y<=0 && !p.faellt){ if(F.traegt(p.pos.x,p.pos.z) || this.phase==='end'){ p.y = 0; p.vy = 0; } } }
      if(!p.faellt && p.y<=0 && !F.traegt(p.pos.x,p.pos.z) && this.phase!=='end'){ p.faellt = true; p.vy = Math.min(p.vy, -1); p.vel.multiplyScalar(0.75); }
      if(p.faellt && p.y<WASSER-0.25) this._raus(p);
      // knapp an der Kante gerettet
      if(!p.faellt && boden && F.tiefe(p.pos.x,p.pos.z)===1 && p.vonT>2.6 && !p.kn && !F.fest(p.pos.x+Math.sign(p.vel.x)*0.6, p.pos.z+Math.sign(p.vel.z)*0.6)){ p.kn = true; p.stats.knapp++; } if(p.vonT<=0) p.kn = false;
    }
    // Figuren stoßen gegeneinander
    const l = this.players.filter(p=>p.alive && !p.faellt);
    for(let i=0;i<l.length;i++) for(let j=i+1;j<l.length;j++){ const a = l[i], b = l[j]; if(Math.abs(a.y-b.y)>1.2) continue; let dx = b.pos.x-a.pos.x, dz = b.pos.z-a.pos.z, d = Math.hypot(dx,dz); const m = R_PLAYER*2; if(d<m){ if(d<1e-4){ dx = 1; dz = 0; d = 1; } dx/=d; dz/=d; const u = (m-Math.min(d,m))/2; a.pos.x -= dx*u; a.pos.z -= dz*u; b.pos.x += dx*u; b.pos.z += dz*u; const v = (a.vel.x-b.vel.x)*dx+(a.vel.z-b.vel.z)*dz; if(v>0){ const s = v*0.65; a.vel.x -= dx*s; a.vel.z -= dz*s; b.vel.x += dx*s; b.vel.z += dz*s; if(v>4){ this.sfx.hit(0); if(v>5.5){ b.von = a; b.vonT = 2.5; } } } } }
  }
  _raus(p){
    p.alive = false; p.weg = 0; this.out.push(p); this._spritzer(p.pos.x, p.pos.z, 1.3); this.sfx.splash(); p.c.hide(); p.ring.visible = false; p.chip.classList.add('out'); this.arena.jubel = 1.6;
    const k = p.vonT>0 && p.von && p.von!==p ? p.von : null;
    if(k){ k.stats.kicks++; this._feed(`${k.m.name} schubst ${p.m.name} ins Wasser`, k.m.color); if(p===this.koenig){ k.kopf = (k.kopf||0)+1; this._feed(`Kopfgeld: +1 Punkt für ${k.m.name}`, '#ffd23f'); } if(k.m.human!=null) this._banner('Platsch!', `Du hast ${p.m.name} erwischt`, 1300); this.emotes?.bot(k, 0, 0.6); }
    else this._feed(p.grund==='pingu' && p.stats.pingu ? `${p.m.name} wurde vom Pinguin abgeräumt` : `${p.m.name} ist ins Wasser gerutscht`, p.m.color);
    if(p.m.human!=null){ this._banner('Platsch!', k ? `${k.m.name} hat dich geschubst` : 'Du bist im Wasser', 1500); this.shake = 0.7; }
    const rest = this._alive(); if(rest.length<=1 && this.phase==='play'){
      zeitlupe(0.9, 0.3); this.phase = 'end'; this.phaseT = 0; const w = rest[0]; this.hz.forEach(h=>this._hzWeg(h)); this.hz = []; this.arena.wal.visible = false; this.arena.jubel = 6;
      for(const c of this.floe.cells) if(c.zustand===1) c.zustand = 0;   // nichts bricht mehr unter dem Sieger weg
      if(w && !this.floe.traegt(w.pos.x,w.pos.z)){ const c = this.floe.cells.filter(c=>c.zustand===0).sort((a,b)=>Math.hypot(a.x-w.pos.x,a.z-w.pos.z)-Math.hypot(b.x-w.pos.x,b.z-w.pos.z))[0]; if(c) w.pos.set(c.x,0,c.z); }
      if(w){ w.faellt = false; w.y = Math.max(0,w.y); w.vel.multiplyScalar(0.3); w.c.cheer(); this._banner(w.m.name, this.runden>1 ? `gewinnt Runde ${this.runde}` : 'hält sich auf dem Eis!', 0); announceOne(['{name} gewinnt!'], { name:w.m.name }); }
    }
  }

  // ---------- Geister: wer raus ist, fliegt frei und wirft Schneebälle ----------
  _werdeGeist(p){
    p.body.rotation.set(0,p.face,0); p.body.visible = true; p.vel.set(0,0,0); const r = Math.hypot(p.pos.x,p.pos.z)||1, R = this.floe.R+1.5; p.pos.x *= Math.min(1,R/r); p.pos.z *= Math.min(1,R/r); p.y = 0;
    p.geist = { cd:1.2, h:3.4, t:0, mats:geisterLook(p.c.root), a:Math.atan2(p.pos.z,p.pos.x), dreh:Math.random()<0.5 ? 1 : -1, held:true }; p.c.show(); p.tag.textContent = '👻 '+p.m.name; this._funken({ x:p.pos.x, y:2, z:p.pos.z }, '#9fe8ff', 12);
    if(p.m.human===0){ this._head = null; this.zoom.mindestens(6); this._banner('Du bist ein Geist!', istTouch() ? 'SCHUBS wirft Schneebälle' : `${geistFlugText()}. ${geistAktionText()}: Schneeball werfen`, 3200); }
    else if(p.m.human===1) this._banner(`${p.m.name} ist ein Geist!`, `${geistFlugText(1)}. ${geistAktionText(1)}: Schneeball werfen`, 3200);
  }
  _geist(p, dt){
    const g = p.geist; g.t += dt; g.cd -= dt; let x = 0, z = 0, wurf = null, hoch = 0;
    if(this.phase==='play'){
      if(p.bot){
        g.a += dt*0.3*g.dreh; const R = this.floe.R+2, zx = Math.cos(g.a)*R-p.pos.x, zz = Math.sin(g.a)*R-p.pos.z, l = Math.hypot(zx,zz); if(l>0.4){ x = zx/l*0.6; z = zz/l*0.6; }
        if(g.cd<-2.4 && Math.random()<dt*0.5){ const o = pick(this._alive()); if(o) wurf = this._zielWurf(p, g, o, 0.7); }
      } else {
        const i = this._mensch(p); x = i.x; z = i.z; hoch = i.hoch; const neuD = i.wurf && !g.held; g.held = i.wurf;
        if(neuD && g.cd<=0){
          // Wurf in Blickrichtung der Kamera, leicht zum nächsten Gegner gezogen
          const bk = eingabe(p) ? eingabe(p).bk : this._third() && this._cam && blickVon(this._cam); let d; if(bk) d = V(bk[3],bk[4],bk[5]); else d = V(Math.sin(p.face),-0.35,Math.cos(p.face)).normalize();
          let b = null, bw = 0.3; const von = bk ? V(bk[0],bk[1],bk[2]) : V(p.pos.x,g.h+1,p.pos.z); for(const o of this._alive()){ const r = V(o.pos.x,o.y+1,o.pos.z).sub(von).normalize(), w = r.angleTo(d); if(w<bw){ bw = w; b = o; } }
          wurf = b ? this._zielWurf(p, g, b, 0.12) : d.multiplyScalar(BALL_V).add(V(0,1.5,0));
        }
      }
    }
    if(wurf){ g.cd = BALL_CD; p.armT = 0.3; p.face = Math.atan2(wurf.x,wurf.z); const o = new THREE.Mesh(this._ballGeo || (this._ballGeo = new THREE.SphereGeometry(0.27,14,10)), this._ballMat || (this._ballMat = new THREE.MeshStandardMaterial({ color:'#ffffff', roughness:0.8, emissive:'#9fd8ff', emissiveIntensity:0.3 }))); o.position.set(p.pos.x,g.h+1,p.pos.z); this.deck.add(o); this.balls.push({ o, v:wurf, p, t:0 }); this.sfx.ball(); }
    const k = 1-Math.exp(-dt*(p.bot ? 6 : 16)); p.vel.x += (x*GEIST_SPEED-p.vel.x)*k; p.vel.z += (z*GEIST_SPEED-p.vel.z)*k; p.pos.x += p.vel.x*dt; p.pos.z += p.vel.z*dt; g.h = THREE.MathUtils.clamp(g.h+hoch*7*dt, 1.2, 12);
    const d = Math.hypot(p.pos.x,p.pos.z); if(d>24){ p.pos.x *= 24/d; p.pos.z *= 24/d; }
    if(p.armT<=0){ if(p.bot) p.face = Math.atan2(-p.pos.x,-p.pos.z); else if(p.vel.lengthSq()>0.6) p.face = Math.atan2(p.vel.x,p.vel.z); }
    p.body.rotation.y += winkel(p.face-p.body.rotation.y)*Math.min(1,dt*10); p.body.rotation.x = Math.min(0.45, Math.hypot(p.vel.x,p.vel.z)*0.04); p.body.position.set(p.pos.x, g.h*Math.min(1,g.t*1.6)+Math.sin(this.t*2.3+g.a)*0.15, p.pos.z);
    if(p.m.human===0){ if(this.phase==='end') this.geistBar?.weg(); else this.geistBar?.zeige('👻 Geist', g.cd>0 ? 'Schneeball wird gerollt …' : istTouch() ? 'SCHUBS: Schneeball werfen' : `${geistAktionText()}: Schneeball · ${geistFlugText()}`, 1-Math.max(0,g.cd)/BALL_CD); }
  }
  _zielWurf(p, g, o, streu){ const x = o.pos.x-p.pos.x, z = o.pos.z-p.pos.z, T = Math.max(0.25, Math.hypot(x,z,g.h)/BALL_V); return V((x+o.vel.x*T+rnd(-streu,streu))/T, (o.y+0.9-g.h-1+0.5*BALL_G*T*T)/T, (z+o.vel.z*T+rnd(-streu,streu))/T); }
  _baelle(dt){
    for(let i=this.balls.length-1;i>=0;i--){
      const b = this.balls[i], q = b.o.position; b.t += dt; b.v.y -= BALL_G*dt; q.addScaledVector(b.v, dt); let weg = b.t>4;
      for(const o of this.players){ if(!o.alive || o.faellt) continue; if(Math.hypot(q.x-o.pos.x, q.z-o.pos.z)<0.85 && q.y>o.y-0.2 && q.y<o.y+2.4){ const l = Math.hypot(b.v.x,b.v.z)||1; this._stoss(o, b.v.x/l*BALL_STOSS, b.v.z/l*BALL_STOSS, 0.2, 1); o.von = b.p; o.vonT = 3; b.p.stats.baelle++; this._funken(o.pos, '#ffffff', 10); this.sfx.puff(); if(b.p.m.human===0) this._banner('Treffer!', o.m.name, 800); weg = true; break; } }
      if(!weg && q.y<0.1 && this.floe.fest(q.x,q.z)){ weg = true; this._funken({ x:q.x,y:-0.5,z:q.z }, '#ffffff', 6, 0.5); } else if(!weg && q.y<WASSER){ weg = true; this._spritzer(q.x,q.z,0.3); }
      if(weg){ b.o.parent?.remove(b.o); this.balls.splice(i,1); }
    }
  }

  // ---------- Darstellung ----------
  _pose(p){
    let J = p.J; if(!J || !J.LegL || !J.LegL.parent){ J = p.J = {}; p.c.root.traverse(o=>{ if(/^(LegL|LegR|ArmL|ArmR|Spine)$/.test(o.name) && !J[o.name]) J[o.name] = o; }); if(!J.LegL) return; }
    const L = THREE.MathUtils.lerp, a = p.runAmt||0, s = Math.sin((p.schritt||0)*Math.PI*2);
    if(a>0.01){ J.LegL.rotation.x = L(J.LegL.rotation.x, s, a); J.LegR.rotation.x = L(J.LegR.rotation.x, -s, a); if(J.ArmL) J.ArmL.rotation.x = L(J.ArmL.rotation.x, -s*0.9, a); if(J.ArmR) J.ArmR.rotation.x = L(J.ArmR.rotation.x, s*0.9, a); }
    let arm = null; if(p.armT>0) arm = -1.6; else if(p.faellt || p.stun>0.05) arm = -2.6+Math.sin(this.t*22)*0.4;
    if(arm!=null) for(const n of ['ArmL','ArmR']) if(J[n]) J[n].rotation.x = arm;
  }
  _visuals(dt){
    const t = this.t;
    for(const p of this.players){
      p.c.update(t, dt);
      if(p.geist){ if(p.armT>0) this._pose(p); continue; } if(!p.alive) { p.body.position.y -= dt*2; continue; }
      const v = Math.hypot(p.vel.x,p.vel.z); p.body.rotation.y += winkel(p.face-p.body.rotation.y)*Math.min(1,dt*14);
      if(this.phase!=='end') p.c.run?.(p.moving, THREE.MathUtils.clamp(v/2.6, 0.7, 3));
      p.runAmt = THREE.MathUtils.lerp(p.runAmt||0, p.moving ? 1 : 0, Math.min(1,dt*12)); const alt = p.schritt||0; p.schritt = alt+Math.max(v, p.moving ? 3 : 0)*dt/STRIDE*p.runAmt; this._pose(p);
      if(p.runAmt>0.5 && Math.floor(alt*2)!==Math.floor(p.schritt*2)) this._staub(p.pos.x-Math.sin(p.face)*0.3, p.pos.z-Math.cos(p.face)*0.3, '#ffffff', 0.6);
      const taumel = p.stun>0 ? Math.sin(t*34)*0.16 : 0;
      p.body.position.set(p.pos.x, p.y+Math.abs(Math.sin(p.schritt*Math.PI*2))*0.13*p.runAmt, p.pos.z); p.body.rotation.x = 0.13*p.runAmt+(p.armT>0 ? 0.3 : 0)+(p.stun>0 ? -0.25 : 0)+(p.faellt ? 0.5 : 0); p.body.rotation.z = taumel+Math.sin(p.schritt*Math.PI*2)*0.06*p.runAmt;
      p.ring.visible = !p.faellt; p.ring.position.set(p.pos.x, 0.03, p.pos.z); p.ring.material.opacity = p.cd>0 ? 0.45 : 0.9;
    }
    for(let i=this.fx.length-1;i>=0;i--){ const f = this.fx[i]; f.t += dt; f.update(f, dt); if(f.t>f.life){ f.obj.parent?.remove(f.obj); f.dispose?.(); this.fx.splice(i,1); } }
  }
  _hudStep(){
    const H = this.hud; if(!H || !this._cam) return; const me = this._me();
    for(const p of this.players){
      if((!p.alive && !p.geist) || this.podium){ p.tag.style.opacity = 0; continue; } const w = this._welt(p.body.position.x, p.body.position.y+2.7, p.body.position.z).project(this._cam);
      p.tag.style.left = (w.x+1)/2*innerWidth+'px'; p.tag.style.top = (1-w.y)/2*innerHeight+'px'; p.tag.style.opacity = w.z>1 || this._ego===p || (p.geist && p.m.human===0) ? 0 : p.geist ? 0.6 : 1;
    }
    // Balken je Mensch an diesem Gerät: voll und farbig = der nächste Schubser geht. Er zählt die Pause nach dem Schubsen und das Taumeln nach einem Treffer
    if(!this._pausen){ const l = this.players.filter(p=>p.m.human!=null); this._pausen = l.map(p=>{ const e = document.createElement('div'); e.style.setProperty('--c', l.length>1 ? p.m.color : '#ffc93f'); e.append(l.length>1 ? p.m.name : 'Schubsen', document.createElement('i')); H.pause.append(e); return { p, e }; }); }
    for(const { p, e } of this._pausen){ const rest = Math.max(0, p.cd, p.stun), da = p.alive && !p.faellt && this.phase==='play'; e.classList.toggle('hidden', !da); e.classList.toggle('an', da && rest<=0); e.style.setProperty('--p', Math.max(0, 1-rest/PUSH_CD).toFixed(3)); }
    // Wind-Anzeige mit Pfeil aus Sicht der Kamera
    const s = this.hz.find(h=>h.art==='sturm'); H.wind.classList.toggle('hidden', !s || !this.players.some(p=>!p.bot && p.alive));
    if(s){ const c = this._cam.getWorldDirection(this._v), l = Math.hypot(c.x,c.z)||1, fx = c.x/l, fz = c.z/l, v = s.dx*fx+s.dz*fz, r = s.dx*-fz+s.dz*fx; H.pfeil.style.transform = `rotate(${Math.atan2(r,v)}rad)`; const w = s.t<STURM_WARN; H.wind.classList.toggle('warn', w); const T = w ? 'Sturm kommt!' : 'Schneesturm'; if(H.windT.textContent!==T) H.windT.textContent = T; }
    H.schnee.style.opacity = (Math.hypot(this.wind.x,this.wind.z)/STURM_KRAFT*(getFx().lights ? 0.3 : 0.2)).toFixed(2);
    H.ziel.classList.toggle('hidden', !(me?.geist && this._third() && this.phase==='play') || istTouch());
    if(this.phase==='play'){ const h = this.hz.filter(h=>h.art!=='sturm' || h.t<STURM_WARN).at(-1), c = me?.alive && this.floe.unter(me.pos.x,me.pos.z);
      if(c && c.zustand===1) this._status('Das Eis unter dir bricht!', true); else if(h && h.t<4) this._status(h.text, true); else this._status(`${this.runden>1 ? `Runde ${this.runde}/${this.runden} · ${this.karte ? this.karte.name+' · ' : ''}` : ''}Noch ${this._alive().length} im Spiel · Scholle ${Math.round(this.floe.anteil()*100)} %`); }
    else if(this.phase==='end') this._status(this.runde<this.runden ? `Runde ${this.runde} vorbei` : 'Spiel vorbei');
  }
  /**
   * Spürbarer Stoß für die Menschen an diesem Gerät. opfer: p wird gestoßen, sonst hat p selbst getroffen.
   * Die Kamera federt in Stoßrichtung weg, kippt zur Seite und zoomt kurz auf. Am Bildrand leuchtet es rot, am stärksten dort, wo der Stoß herkam.
   */
  _wucht(p, jx, jz, opfer){
    if(p.m.human==null || !p.alive || p.faellt) return;
    const l = Math.hypot(jx,jz)||1, x = jx/l, z = jz/l, k = Math.min(1.25, Math.max(0.35, l/PUSH)), W = this.wucht || (this.wucht = { x:0, z:0, vx:0, vz:0, roll:0, vr:0, fov:0, vf:0, licht:0 });
    this.shake = Math.max(this.shake, opfer ? 0.35+0.4*k : 0.32);
    vibriere(opfer ? k : 0.35); if(istTouch()) try{ navigator.vibrate?.(opfer ? [Math.round(60+60*k),30,40] : 25); }catch(e){}
    if(!this._third()) return;   // gemeinsame Kamera: nur wackeln, sonst wüsste niemand, wen es meint
    const f = this._camFwd(), vor = x*f.x+z*f.z, seite = x*-f.z+z*f.x, s = opfer ? 22*k : 9;
    W.vx += x*s; W.vz += z*s; W.vr += opfer ? -(seite+(Math.abs(seite)<0.25 ? 0.25 : 0))*2.6*k : 0; W.vf += opfer ? 330*k : -170;
    if(!opfer) return;
    this.sfx.wumms(k); W.licht = Math.min(1, 0.55+0.4*k);
    const bx = 50-seite*58, by = 50+vor*58;
    this.hud.wucht.style.background = `radial-gradient(ellipse 62% 78% at ${bx.toFixed(0)}% ${by.toFixed(0)}%, rgba(255,48,72,.95), transparent), radial-gradient(ellipse at 50% 50%, transparent 55%, rgba(255,48,72,.6))`;
  }
  /** Federn der Kamera weiterrechnen: schneller Ausschlag, nach rund einer halben Sekunde wieder ruhig */
  _federn(dt){
    const W = this.wucht; if(!W) return null;
    for(let t=Math.min(dt,0.1); t>1e-6; t-=1/120){ const h = Math.min(t,1/120), D = 1-Math.min(1,17*h); W.vx = (W.vx-190*W.x*h)*D; W.vz = (W.vz-190*W.z*h)*D; W.vr = (W.vr-190*W.roll*h)*D; W.vf = (W.vf-190*W.fov*h)*D; W.x += W.vx*h; W.z += W.vz*h; W.roll += W.vr*h; W.fov += W.vf*h; }
    W.licht = Math.max(0, W.licht-dt*2); this.hud.wucht.style.opacity = (W.licht*W.licht*(getFx().lights ? 1 : 0.5)).toFixed(3);
    return getFx().shake ? W : null;
  }
  _kamera(dt, camera){
    let ziel = this._third() ? this._me() : null; this._ego = null; const w = this._w;
    if(!ziel){
      // zwei Menschen an einem Gerät (oder nur Bots): gemeinsame Kamera über der ganzen Scholle
      if(Math.abs(camera.fov-40)>0.01){ camera.fov = 40; camera.updateProjectionMatrix(); }
      const l = this.players.filter(p=>p.m.human!=null && p.alive); let x = 0, z = 0; l.forEach(p=>{ x += p.pos.x/l.length; z += p.pos.z/l.length; });
      const d = (this.floe.R+1.5)*Math.max(2.5, 3.35/Math.min(1.6,camera.aspect)), P = this._cp || (this._cp = V(0,30,30)), k = 1-Math.exp(-dt*3); P.lerp(V(x*0.3, d*0.8, z*0.3+d*0.62), k); const Lk = this._cl || (this._cl = V(0,0,0)); Lk.lerp(V(x*0.3,0,z*0.3-1), k); camera.position.copy(P); camera.lookAt(Lk);
    } else {
      const me = ziel; this._raus3 = !me.alive && !me.geist;
      if(istTouch() && me.moving) this.camYaw += winkel(me.face-this.camYaw)*Math.min(1,dt*1.8);
      if(!document.pointerLockElement && this.mouse.inside && !istTouch() && this.phase!=='intro'){ const e = Math.abs(this.mouse.x)-0.85; if(e>0) this.camYaw -= Math.sign(this.mouse.x)*Math.min(1,e/0.15)*2.4*dt; }
      this._welt(me.pos.x, me.geist ? me.body.position.y+0.9 : Math.max(me.y,-0.6)+1.8, me.pos.z, w); const h = this._head || (this._head = w.clone()), k = 1-Math.exp(-dt*14); h.lerp(w, k);
      const pos = this._tp || (this._tp = V(0,0,0)), look = this._tl || (this._tl = V(0,0,0)); this.zoom.update(dt); this.zoom.zeigen(me.alive || me.geist ? me.body : null); this._ego = this.zoom.ego ? me : null; if(this._ego && !me.moving) me.face = this.camYaw;
      const K = { kopf:h, f:this._camFwd(), pitch:this.camPitch, seite:0.9, pos, look }, halt = q=>{ const r = Math.hypot(q.x,q.z), grenze = BECKEN-1.5+Math.min(1,Math.max(0,(q.y-7)/6))*7; if(r>grenze){ q.x *= grenze/r; q.z *= grenze/r; } if(q.y<WASSER+0.9) q.y = WASSER+0.9; };
      if(me.geist) geistKamera(this.zoom, K, halt); else { hinterKopf(this.zoom, K); halt(pos); }
      camera.position.copy(pos); camera.position.y += this.phase==='intro' ? Math.max(0,1-this.phaseT/2.6)*12 : 0; camera.lookAt(look);
      const W = this._federn(dt), fov = 62+(W ? W.fov : 0);
      if(W){ const n = this._ego ? 0.35 : 1; camera.position.x += W.x*n; camera.position.z += W.z*n; camera.rotateZ(W.roll); }
      if(Math.abs(camera.fov-fov)>0.01){ camera.fov = fov; camera.updateProjectionMatrix(); }
    }
    this.arena.auge.copy(camera.position);
    if(this.shake>0){ this.shake = Math.max(0,this.shake-dt*1.5); if(getFx().shake){ const s = this.shake*this.shake*0.5; camera.position.x += rnd(-.5,.5)*s; camera.position.y += rnd(-.5,.5)*s; } }
  }

  // ---------- Ergebnis ----------
  /** Gesamtwertung über alle Runden, Platz 1 zuerst */
  ranking(){ if(!this.gewertet) this._werten(); return this._stand().map((p,i)=>({ id:p.m.id, name:p.m.name, color:p.m.color, skin:p.m.skin, place:i+1, punkte:p.punkte })); }
  awards(){
    return pickAwards([
      { title:'Rausschmeißer', stat:'kicks', min:1, text:v=>`${v} ins Wasser geschubst` },
      { title:'Pinguin-Freund', stat:'pingu', min:1, text:v=>`${v}× vom Pinguin umgerutscht` },
      { title:'Schneeball-Profi', stat:'baelle', min:1, text:v=>`${v} Treffer als Geist` },
      { title:'Haarscharf', stat:'knapp', min:1, text:v=>`${v}× an der Kante gerettet` },
      { title:'Schlittschuhläufer', stat:'strecke', min:60, text:v=>`${v} m übers Eis gerutscht` },
    ], this.players.map(p=>({ id:p.m.id, name:p.m.name, color:p.m.color, ...p.stats, strecke:Math.round(p.stats.strecke) }))).slice(0,4);
  }
  _showResult(){
    this._result = true; const r = this.ranking(); this.onFinish?.(r); clearTimeout(this._bannerT); this.hud?.root.classList.add('podium'); if(this.nx) this.nx.style.display = 'none'; this.zoom.zeigen(null);
    this.players.forEach(p=>{ if(p.geist) p.c.hide(); }); try{ if(document.pointerLockElement) document.exitPointerLock(); }catch(e){}
    this.podium = showPodium({ scene:this.scene, camera:this._cam, title:INFO.name, ranking:r, awards:this.awards(), center:V(0,7.5,0), exit:this.onExit ? 'Zurück' : '', again:this.onAgain ? 'Nochmal' : '' });
    this.podium.done.then(c=>{ this.podium = null; if(c==='again') this.onAgain?.(); else this.onExit?.(); });
  }

  // ---------- Effekte (Koordinaten auf der Scholle) ----------
  _fx(obj, life, update, dispose){ this.deck.add(obj); this.fx.push({ obj, t:0, life, update, dispose }); }
  _beam(pos, farbe){ const m = new THREE.Mesh(new THREE.CylinderGeometry(0.9,0.9,20,24,1,true), new THREE.MeshBasicMaterial({ color:new THREE.Color(farbe).multiplyScalar(1.1), transparent:true, opacity:0, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending })); m.position.set(pos.x,10,pos.z); this._fx(m, 1.4, f=>{ const u = f.t/f.life; m.material.opacity = Math.sin(u*Math.PI)*0.6; m.scale.set(1-u*0.6,1,1-u*0.6); }, ()=>{ m.geometry.dispose(); m.material.dispose(); }); }
  _funken(pos, farbe, n=8, life=0.7){
    const g = this._fGeo || (this._fGeo = new THREE.IcosahedronGeometry(0.09,0)), mat = new THREE.MeshBasicMaterial({ color:new THREE.Color(farbe).multiplyScalar(1.7) }); n = Math.round(n); const im = new THREE.InstancedMesh(g, mat, n), P = []; im.frustumCulled = false;
    for(let i=0;i<n;i++) P.push({ p:V(pos.x, (pos.y||0)+0.8, pos.z), v:V(rnd(-3.2,3.2), rnd(2,5), rnd(-3.2,3.2)) }); const m4 = new THREE.Matrix4();
    const set = (dt,s)=>{ P.forEach((q,i)=>{ q.v.y -= 11*dt; q.p.addScaledVector(q.v,dt); im.setMatrixAt(i, m4.makeScale(s,s,s).setPosition(q.p)); }); im.instanceMatrix.needsUpdate = true; }; set(0,1); this._fx(im, life, (f,dt)=>set(dt, Math.max(0.01,1-f.t/f.life)), ()=>{ mat.dispose(); im.dispose(); });
  }
  /** Eissplitter, die beim Abbrechen hochfliegen */
  _splitter(x, z, n=7){
    const mat = this._eMat || (this._eMat = new THREE.MeshStandardMaterial({ color:'#dff3ff', roughness:0.25, flatShading:true, emissive:'#1f8fd8', emissiveIntensity:0.18 })), im = new THREE.InstancedMesh(this._eGeo || (this._eGeo = new THREE.TetrahedronGeometry(1,0)), mat, n), P = []; im.frustumCulled = false;
    for(let i=0;i<n;i++) P.push({ p:V(x+rnd(-.7,.7), -0.1, z+rnd(-.7,.7)), v:V(rnd(-1.6,1.6), rnd(1.8,4.4), rnd(-1.6,1.6)), s:rnd(0.09,0.24), a:rnd(0,6), d:rnd(3,9) }); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), ax = V(0.5,0.7,0.5).normalize(), s3 = V(1,1,1);
    const set = (dt,k)=>{ P.forEach((o,i)=>{ o.v.y -= 11*dt; o.p.addScaledVector(o.v,dt); o.a += o.d*dt; im.setMatrixAt(i, m4.compose(o.p, q.setFromAxisAngle(ax,o.a), s3.setScalar(o.s*k))); }); im.instanceMatrix.needsUpdate = true; }; set(0,1);
    this._fx(im, 1.1, (f,dt)=>set(dt, Math.max(0.01, Math.min(1, (f.life-f.t)*3))), ()=>im.dispose());
  }
  _staub(x, z, farbe, s=1){ const m = new THREE.Mesh(this._dGeo || (this._dGeo = new THREE.SphereGeometry(0.17,8,6)), new THREE.MeshBasicMaterial({ color:farbe, transparent:true, opacity:0.75, depthWrite:false })); m.position.set(x+rnd(-.15,.15),0.1,z+rnd(-.15,.15)); this._fx(m, 0.45, (f,dt)=>{ const u = f.t/f.life; m.scale.setScalar(s*(0.6+u*1.8)); m.position.y += dt*0.7; m.material.opacity = 0.75*(1-u); }, ()=>m.material.dispose()); }
  _welle(x, z, farbe, r){ const m = new THREE.Mesh(new THREE.RingGeometry(0.82,1,48), new THREE.MeshBasicMaterial({ color:new THREE.Color(farbe).multiplyScalar(1.8), transparent:true, depthWrite:false, side:THREE.DoubleSide })); m.rotation.x = -Math.PI/2; m.position.set(x,0.08,z); this._fx(m, 0.45, f=>{ const u = f.t/f.life; m.scale.setScalar(0.3+u*r); m.material.opacity = 1-u; }, ()=>{ m.geometry.dispose(); m.material.dispose(); }); }
  _spritzer(x, z, s=1){
    this._funken({ x, y:WASSER-0.8, z }, '#bfeaff', 6+s*14, 0.6+s*0.4);
    const m = new THREE.Mesh(new THREE.RingGeometry(0.8,1,48), new THREE.MeshBasicMaterial({ color:'#e8f8ff', transparent:true, depthWrite:false, side:THREE.DoubleSide })); m.rotation.x = -Math.PI/2; m.position.set(x,WASSER+0.06,z); m.renderOrder = 2; this._fx(m, 1.1, f=>{ const u = f.t/f.life; m.scale.setScalar(s*(0.5+u*3)); m.material.opacity = 0.8*(1-u); }, ()=>{ m.geometry.dispose(); m.material.dispose(); });
    if(s>0.6){ const c = new THREE.Mesh(this._sGeo || (this._sGeo = new THREE.CylinderGeometry(0.75,0.35,1,20,1,true).translate(0,0.5,0)), new THREE.MeshBasicMaterial({ color:'#dff5ff', transparent:true, side:THREE.DoubleSide, depthWrite:false })); c.position.set(x,WASSER,z); c.renderOrder = 2; this._fx(c, 0.6, f=>{ const u = f.t/f.life; c.scale.set(s*(0.6+u),Math.max(0.01,Math.sin(u*Math.PI)*2.3*s),s*(0.6+u)); c.material.opacity = 0.65*(1-u); }, ()=>c.material.dispose()); }
  }
}
