// Minispiel „Glasbrücke“ (alle gegen alle, 2–8 Spieler).
// Eine Brücke aus Glasplatten spannt sich hoch über Neustadt von einem Startturm zu einem Zielturm.
// Jede Reihe hat zwei Platten: eine aus Hartglas (hält), eine aus Zuckerglas (zerbricht).
// Man springt Reihe für Reihe nach vorn. Wer auf Zuckerglas landet, stürzt ganz tief in die Stadt.
// Die Zeit läuft: Wenn sie abgelaufen ist, löst sich die Brücke auf.
// Je mehr Spieler, desto mehr Reihen (2 Spieler: 5 Reihen, 8 Spieler: 13 Reihen).
//
// Jan (20.12.): kein Schubsen und kein Scan – nur Springen und Raten. Sounds leise.
//
// Benutzung (siehe bruecke.html / js/bruecke.js):
//   const mg = new GlassBridge({ getVolume:()=>0.6 });
//   renderPass.scene = mg.scene;
//   mg.start({ players, difficulty:'normal', view:'third', onFinish:ranking=>… });
//   jedes Frame: mg.update(dt, camera);
//   players: [{ id, name, color, skin, bot, human:0|1 }]
//   ranking: [{ id, name, color, place }] – Platz 1 zuerst
//
// Die Spiellogik (_step) arbeitet nur mit Eingaben pro Spieler. Für den Online-Modus läuft sie später nur beim Host:
// der Host würfelt die Platten aus und schickt Sprünge/Brüche an alle.
import * as THREE from 'three';
import { istMensch, netzAn, eingabe, befehl, kosmetik } from './netz.js';
import { createCharacter } from '../characters.js';
import { neu, spielZeit, zeitlupe, zeitlupeAus, nxRoot, geisterLeiste, createEmotes, istTouch, geisterLook, geistTasten, geistFlugText, geistAktionText } from './neu.js';
import { createZoom, hinterKopf } from './kamera.js';
import { Begleitmusik } from './musik.js';
import { showIntro, showPodium, isPodiumActive, pickAwards, getFx, announce } from './common.js';
// Ansagen laufen über announce() aus common.js: nur hinterlegte Aufnahmen (registerVoice), sonst stumm.
// Jan liefert dafür die Game-Master-Stimme (dieselbe wie die Spielansage im Hauptspiel).

export const INFO = {
  id:'glasbruecke', name:'Glass Bridge', kategorie:'Alle gegen alle', spieler:[2,8],
  regeln:'Spring Reihe für Reihe über die Glasbrücke. Nur eine der zwei Platten hält. Wer auf die falsche springt, stürzt ab. Wer zuerst im Ziel ist, gewinnt.',
};

const V = (x,y,z)=>new THREE.Vector3(x,y,z);
// ---------- Maße ----------
const PW = 1.5;            // Plattenbreite (x)
const PD = 1.5;            // Plattentiefe (z)
const GAP = 1.0;           // Lücke zwischen den Reihen
const PITCH = PD + GAP;    // Abstand Reihe zu Reihe
const LANE = 1.0;          // Mitte der linken/rechten Platte (x = ±1)
const PLAT_W = 3.0;        // halbe Breite der Türme oben
const PLAT_D = 7.0;        // Tiefe der Turm-Plattformen
const MARGIN = 0.12;       // Toleranz am Plattenrand
const CHAR_SCALE = 0.92;
const R_PLAYER = 0.3;
const WALK = 3.6;
const GRAV = 22;
const JUMP_T = 0.6;        // Flugzeit eines Sprungs
const HOP_MAX = 3.4;       // weiter kommt man nicht (also nie zwei Reihen auf einmal)
const rowZ = i => GAP + i*PITCH;                 // Vorderkante (kleines z) der Reihe i
const rowsFor = n => [5,5,5,6,8,9,10,12,13][Math.max(2, Math.min(8, n))];
const timeFor = rows => Math.round(18 + rows*4.4);
const SCHRECK_T = 0.55;                          // Schreck-Sekunde (G3): so lange knistert eine unbekannte Platte
const MUEDE_WARN = 6.5, MUEDE_T = 10, KIPP_T = 1.5;   // Müdes Glas (G2): Warnung / Kippen nach … Sekunden, so lange ist die Platte dann weg
const GEIST_SPEED = 13, GEIST_H = 2.4, GEIST_HMAX = 14, GEIST_X = 16, GEIST_AB = 1.3;   // Geist (G1): Tempo, Starthöhe, größte Höhe, seitlicher Platz, so lange nach dem Absturz
const TIPP_EHRLICH = 0.6, TIPP_GLAUBEN = 0.65;      // Geister-Tipps (G1): Bots sagen meistens die Wahrheit, Bots glauben meistens daran

const BOT_LEVEL = {
  easy:   { patience:[2.5,5.5], think:[0.7,1.3], speed:0.8 },
  normal: { patience:[1.8,4.2], think:[0.45,0.9], speed:0.9 },
  hard:   { patience:[1.2,3.2], think:[0.3,0.6], speed:1.0 },
  pro:    { patience:[0.8,2.4], think:[0.2,0.45],  speed:1.0 },
};

// ---------- Ton ----------
class Sfx {
  constructor(getVolume){ this.getVolume = getVolume || (()=>0.6); this.ctx = null; }
  _c(){
    if(!this.ctx){ try{ this.ctx = new (window.AudioContext||window.webkitAudioContext)(); this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination); }catch(e){ return null; } }
    if(this.ctx.state==='suspended') this.ctx.resume();
    this.out.gain.value = this.getVolume()*0.3;   // Jan: deutlich leiser
    return this.ctx;
  }
  tone(freq, dur, { type='square', vol=0.12, slide=0, delay=0 }={}){
    const c=this._c(); if(!c) return; const t=c.currentTime+delay;
    const o=c.createOscillator(), g=c.createGain(); o.type=type; o.frequency.setValueAtTime(freq,t);
    if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,freq*slide), t+dur);
    g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t+dur+0.02);
  }
  noise(dur, { vol=0.4, freq=900, type='lowpass', end=80, delay=0 }={}){
    const c=this._c(); if(!c) return; const t=c.currentTime+delay;
    const len=Math.floor(c.sampleRate*dur), b=c.createBuffer(1,len,c.sampleRate), ch=b.getChannelData(0);
    for(let i=0;i<len;i++) ch[i]=(Math.random()*2-1)*Math.pow(1-i/len,2);
    const s=c.createBufferSource(); s.buffer=b; const f=c.createBiquadFilter(); f.type=type; f.frequency.setValueAtTime(freq,t); f.frequency.exponentialRampToValueAtTime(Math.max(40,end),t+dur);
    const g=c.createGain(); g.gain.value=vol; s.connect(f); f.connect(g); g.connect(this.out); s.start(t);
  }
  jump(){ this.tone(240,0.2,{type:'triangle',vol:0.1,slide:2.2}); this.noise(0.18,{vol:0.08,freq:2500,type:'bandpass',end:900}); }
  landSafe(){ this.tone(1320,0.35,{type:'sine',vol:0.12}); this.tone(1980,0.5,{type:'sine',vol:0.06,delay:0.03}); this.tone(110,0.12,{type:'triangle',vol:0.18,slide:0.6}); }
  landKnown(){ this.tone(880,0.12,{type:'sine',vol:0.06}); this.tone(110,0.1,{type:'triangle',vol:0.14,slide:0.6}); }
  crack(){ for(let i=0;i<4;i++) this.tone(2400+Math.random()*1800,0.05,{type:'square',vol:0.05,delay:i*0.04}); this.noise(0.15,{vol:0.25,freq:6000,type:'highpass',end:3000}); }
  shatter(){
    this.noise(0.7,{vol:0.55,freq:9000,type:'highpass',end:1500});
    this.noise(0.4,{vol:0.3,freq:1200,end:100});
    for(let i=0;i<14;i++) this.tone(2600+Math.random()*3400,0.12+Math.random()*0.2,{type:'sine',vol:0.04,delay:0.03+Math.random()*0.6});
  }
  fall(){ this.tone(900,2.2,{type:'sine',vol:0.09,slide:0.12}); this.noise(2.0,{vol:0.12,freq:500,type:'bandpass',end:200}); }
  goal(){ [659,784,988,1319].forEach((f,i)=>this.tone(f,0.22,{type:'triangle',vol:0.15,delay:i*0.09})); }
  knister(){ for(let i=0;i<3;i++) this.tone(1500+Math.random()*1500,0.04,{type:'square',vol:0.03,delay:i*0.11+Math.random()*0.05}); this.tone(180,0.5,{type:'sine',vol:0.07,slide:1.5}); }
  tipp(){ this.tone(980,0.16,{type:'sine',vol:0.08}); this.tone(1470,0.2,{type:'sine',vol:0.06,delay:0.09}); }
  tick(urgent){ this.tone(urgent?1500:1000,0.06,{type:'square',vol:urgent?0.07:0.04}); }
  collapse(){ this.noise(1.6,{vol:0.4,freq:300,end:60}); this.tone(70,1.5,{type:'sawtooth',vol:0.1,slide:0.5}); }
}

// ---------- Hilfen ----------
function canvasTex(w,h,draw){ const c=document.createElement('canvas'); c.width=w; c.height=h; draw(c.getContext('2d'),w,h); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t; }
const glowMat = (r,g,b,o={})=>new THREE.MeshBasicMaterial({ color:new THREE.Color(r,g,b), ...o });
function signTex(text, { w=1024, h=256, color='#7fe8ff', sub='', fs=0.46 }={}){
  return canvasTex(w, h, (g)=>{
    g.clearRect(0,0,w,h);
    g.font = `900 ${Math.round(h*fs)}px Unbounded, Rubik, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = color; g.shadowBlur = 30; g.fillStyle = color; g.fillText(text, w/2, sub ? h*0.4 : h/2);
    g.shadowBlur = 0; g.fillStyle = '#ffffff'; g.globalAlpha = 0.85; g.fillText(text, w/2, sub ? h*0.4 : h/2);
    if(sub){ g.globalAlpha = 1; g.font = `700 ${Math.round(h*0.16)}px Rubik, Arial, sans-serif`; g.fillStyle = color; g.fillText(sub, w/2, h*0.8); }
  });
}

// Glas: durchsichtig mit Fresnel-Rand, Rahmenleuchten und Rissen (Voronoi). Zuckerglas und Hartglas sehen gleich aus.
const GLASS_VERT = `varying vec2 vUv; varying vec3 vW; varying vec3 vN;
  void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
const GLASS_FRAG = `varying vec2 vUv; varying vec3 vW; varying vec3 vN;
  uniform float uTime, uCrack, uScan, uKnown, uHit, uSeed, uDim; uniform vec3 uHitCol;
  vec2 h2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p+uSeed)*43758.5453); }
  float cracks(vec2 uv){
    // Risse strahlen von einem Einschlagpunkt aus + Voronoi-Kanten
    vec2 p = uv*5.0; vec2 i = floor(p), f = fract(p); float d1=8., d2=8.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=h2(i+g); vec2 r=g+o-f; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; } else if(d<d2) d2=d; }
    float vor = 1.-smoothstep(0.0,0.07,sqrt(d2)-sqrt(d1));
    vec2 c = uv-0.5+ (h2(vec2(uSeed))-0.5)*0.3; float a = atan(c.y, c.x + 1e-4); float ray = pow(abs(sin(a*7.+uSeed)),40.)*smoothstep(0.65,0.0,length(c));
    return clamp(vor*0.9+ray, 0., 1.);
  }
  void main(){
    vec3 v = normalize(vW-cameraPosition + vec3(1e-5));
    float fr = clamp(1.-abs(dot(v,normalize(vN))),0.,1.); fr = fr*fr;
    vec2 e = min(vUv, 1.-vUv); float edge = 1.-smoothstep(0.0,0.06,min(e.x,e.y));
    float sheen = smoothstep(.985,1.,sin((vUv.x+vUv.y)*6.-uTime*0.7))*0.5;
    vec3 glass = vec3(.42,.85,1.0);
    vec3 col = glass*(0.34+fr*0.5+sheen*0.4);
    vec3 frameCol = mix(vec3(.45,1.2,1.7), vec3(.5,1.9,.75), uKnown);
    col += frameCol*edge*(0.65+0.35*sin(uTime*2.+uSeed));
    float cr = cracks(vUv);
    col += vec3(1.6,1.7,1.9)*cr*uCrack;
    col += vec3(2.4,.25,.2)*cr*uScan;
    col += uHitCol*uHit*(1.-length(vUv-.5)*1.2);
    float a = clamp(0.34 + fr*0.4 + edge*0.6 + cr*(uCrack+uScan)*0.8 + sheen*0.2 + uHit*0.3, 0., 1.);
    gl_FragColor = vec4(col*uDim, a*uDim);
  }`;

// ---------- Welt (Neon-Stadt bei Nacht, Türme, Licht) ----------
// Map nach Jans Vorlage (22.12.): Synthwave-Nacht über Neustadt, Hochhäuser mit Fensterlichtern rund um die Brücke,
// Startturm mit Cyan-Ringen, Zielturm mit goldenem Flügeltor und Stern, Leuchtseile, Werbetafeln, Flugtaxis.
const SKY_SUN = new THREE.Vector3(-0.32, 0.11, 1).normalize();
const FOG_COL = new THREE.Color('#3a2668');
function makeNightSky(){
  const lin = FOG_COL.clone();   // Farbe unten = Nebelfarbe, damit die Stadt nahtlos im Dunst verschwindet
  const mat = new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false, fog:false,
    uniforms:{ uSun:{value:SKY_SUN}, uTime:{value:0}, uFog:{value:new THREE.Vector3(lin.r, lin.g, lin.b)} },
    vertexShader:`varying vec3 vP; void main(){ vP=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader:`varying vec3 vP; uniform vec3 uSun, uFog; uniform float uTime;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
      void main(){
        vec3 d = normalize(vP + vec3(0.,1e-4,0.)); float h = d.y;
        vec3 col = mix(uFog, vec3(.42,.08,.30), smoothstep(-.06,.03,h));
        col = mix(col, vec3(.10,.04,.30), smoothstep(.03,.24,h));
        col = mix(col, vec3(.008,.01,.06), smoothstep(.2,.6,h));
        // Polarlicht: zwei weiche Bänder hoch oben
        float az = atan(d.z, d.x + 1e-4);
        float au = smoothstep(.25,.4,h)*smoothstep(.75,.45,h)*(0.5+0.5*sin(az*3.+uTime*.07+h*9.));
        col += vec3(.05,.35,.30)*au*0.35;
        // Retro-Sonne mit Streifen
        float r = distance(d, uSun);
        col += vec3(.55,.08,.05)*exp(-r*5.5)*0.9;
        if(r < .13){
          float s = (d.y - uSun.y)/.13;   // -1 unten … 1 oben
          float stripe = s < .15 ? step(.3 + (-s)*.25, fract(s*9.)) : 1.;
          vec3 sc = mix(vec3(1.,.08,.35), vec3(1.,.82,.3), smoothstep(-.9,.8,s));
          col = mix(col, sc*1.25, stripe*smoothstep(.13,.124,r));
        }
        // Sterne
        vec2 g = floor(vec2(az*190., h*190.));
        float st = step(.9965, hash(g))*smoothstep(.12,.45,h);
        col += st*(.5+.5*sin(uTime*2.+hash(g+3.)*40.))*vec3(.8,.8,1.);
        gl_FragColor = vec4(col, 1.);
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  return sky;
}

// Hochhäuser: ein Instanz-Mesh, Fenster und Neonkanten kommen aus dem Shader (in Metern, unabhängig von der Größe)
const HOUSE_VERT = `varying vec3 vL; varying vec3 vS; varying vec3 vN; varying float vSeed;
  #include <fog_pars_vertex>
  void main(){
    vL = position; vN = normal;
    vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898,78.233)))*43758.5453);
    vec4 mvPosition = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const HOUSE_FRAG = `varying vec3 vL; varying vec3 vS; varying vec3 vN; varying float vSeed; uniform float uTime;
  #include <fog_pars_fragment>
  float hash(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
  void main(){
    vec3 base = mix(vec3(.055,.045,.15), vec3(.11,.075,.25), vSeed);
    vec3 neon = vSeed>.7 ? vec3(1.7,.3,.9) : vSeed>.4 ? vec3(.3,1.3,2.) : vec3(.85,.5,2.1);
    vec3 col;
    if(vN.y > .5){ col = base*.75; }
    else {
      bool sx = abs(vN.x) > .5;
      float w = sx ? vS.z : vS.x;
      float u = (sx ? vL.z : vL.x)*w;
      float top = (1. - vL.y)*vS.y;                 // Meter unter dem Dach
      float shade = .78 + .22*vN.x + .08*vN.z;
      vec2 q = vec2((u + w*.5)/1.6, top/2.2);
      vec2 c = floor(q), f = fract(q);
      float win = step(.22,f.x)*step(f.x,.78)*step(.28,f.y)*step(f.y,.74);
      float edge = w*.5 - abs(u);
      win *= step(.45, edge)*step(1., top);
      float r = hash(c + vSeed*91. + vN.x*7. + vN.z*13.);
      float lit = step(.55, r);
      vec3 wc = r>.9 ? vec3(1.2,.4,.7) : r>.76 ? vec3(.4,1.,1.3) : vec3(1.25,.8,.45);
      col = base*shade + wc*win*lit*1.25 + vec3(.05,.05,.12)*win*(1.-lit);
      col += neon*(1.-smoothstep(0.,.1,edge))*step(.45, fract(vSeed*7.3))*.9;      // senkrechte Neonkanten
      col += neon*(1.-smoothstep(0.,.18,abs(top-.7)))*.8;                          // Leuchtband am Dach
    }
    gl_FragColor = vec4(col, 1.);
    #include <fog_fragment>
  }`;

function buildNeonCity(world, rnd){
  const R = (a,b)=>a+(b-a)*rnd();
  const geo = new THREE.BoxGeometry(1,1,1).translate(0,0.5,0);
  const mat = new THREE.ShaderMaterial({ vertexShader:HOUSE_VERT, fragmentShader:HOUSE_FRAG, fog:true,
    uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime:{value:0} }]) });
  const cells = [], BASE = -210, STEP = 11;
  for(let x=-143; x<=143; x+=STEP) for(let z=-120; z<=170; z+=STEP){
    const cx = x + R(-1.5,1.5), cz = z + R(-1.5,1.5), w = R(5,9), d = R(5,9);
    if(Math.abs(cx) - w/2 < 6) continue;                       // Schlucht unter der Brücke bleibt frei
    const dist = Math.abs(cx);
    const top = dist < 30 ? R(-48,-11) : dist < 70 ? R(-34,4) : R(-16,38);
    cells.push({ cx, cz, w, d, top });
  }
  const houses = new THREE.InstancedMesh(geo, mat, cells.length); houses.frustumCulled = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(1,1,1), p = V(0,0,0);
  cells.forEach((c,i)=>{ p.set(c.cx, BASE, c.cz); s.set(c.w, c.top-BASE, c.d); m4.compose(p, q, s); houses.setMatrixAt(i, m4); });
  world.add(houses);
  // farbige Dachflächen und Antennen mit Blinklicht
  const roofs = cells.filter(()=>rnd()<0.5), roofCols = ['#ff5f8f','#3fd6ff','#8a6bff','#ff9a4a'];
  const roofMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1,0.25,1), new THREE.MeshBasicMaterial({ color:'#ffffff' }), roofs.length);
  roofs.forEach((c,i)=>{ p.set(c.cx, c.top+0.12, c.cz); s.set(c.w*0.5, 1, c.d*0.5); m4.compose(p, q, s); roofMesh.setMatrixAt(i, m4);
    roofMesh.setColorAt(i, new THREE.Color(roofCols[(rnd()*roofCols.length)|0]).multiplyScalar(0.38)); });
  world.add(roofMesh);
  const ant = cells.filter(()=>rnd()<0.3);
  const antMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12,1,0.12).translate(0,0.5,0), new THREE.MeshBasicMaterial({ color:'#1a1838' }), ant.length);
  const blinkMat = new THREE.MeshBasicMaterial({ color:new THREE.Color(3,0.25,0.3) });
  const blink = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 6), blinkMat, ant.length);
  ant.forEach((c,i)=>{ const h = R(3,8), ox = R(-c.w*0.3, c.w*0.3), oz = R(-c.d*0.3, c.d*0.3);
    p.set(c.cx+ox, c.top, c.cz+oz); s.set(1,h,1); m4.compose(p, q, s); antMesh.setMatrixAt(i, m4);
    p.y += h; s.set(1,1,1); m4.compose(p, q, s); blink.setMatrixAt(i, m4); });
  world.add(antMesh, blink);
  return { update(t){ mat.uniforms.uTime.value = t; blinkMat.color.setRGB(0.4 + 2.6*(Math.sin(t*2.4)>0.2 ? 1 : 0.15), 0.25, 0.3); } };
}

let _glowTex = null;
function glowTex(){
  if(_glowTex) return _glowTex;
  _glowTex = canvasTex(96, 96, (g,w,h)=>{ const gr = g.createRadialGradient(48,48,0,48,48,48); gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(0.25,'rgba(255,255,255,.35)'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0,0,w,h); });
  return _glowTex;
}
function glowSprite(color, size, opacity){
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex(), color, blending:THREE.AdditiveBlending, opacity, depthWrite:false, fog:false }));
  sp.scale.setScalar(size); return sp;
}
function checkerTex(nx, ny){
  const t = canvasTex(nx*32, ny*32, (g)=>{ for(let y=0;y<ny;y++) for(let x=0;x<nx;x++){ g.fillStyle = (x+y)%2 ? '#151634' : '#e9ecff'; g.fillRect(x*32,y*32,32,32); } });
  t.magFilter = THREE.NearestFilter; return t;
}
function starShape(ro, ri){
  const sh = new THREE.Shape();
  for(let i=0;i<10;i++){ const r = i%2 ? ri : ro, a = Math.PI/2 + i*Math.PI/5; i ? sh.lineTo(Math.cos(a)*r, Math.sin(a)*r) : sh.moveTo(Math.cos(a)*r, Math.sin(a)*r); }
  return sh;
}

function buildWorld(){
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG_COL.clone(), 0.0125);
  const sky = makeNightSky(); scene.add(sky);      // nicht in world: bleibt beim Erzeugen der Umgebungsspiegelung sichtbar
  const world = new THREE.Group(); scene.add(world);
  const anim = [];
  let seed = 2099; const rnd = ()=>{ seed = (seed*16807) % 2147483647; return (seed-1)/2147483646; };
  const city = buildNeonCity(world, rnd);

  // Licht: Nacht, aber die Figuren müssen gut lesbar bleiben
  const hemi = new THREE.HemisphereLight('#cdbcff', '#3a2266', 1.7); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0f6', 2.4);   // Hauptlicht von hinten (Kamera-Seite)
  sun.castShadow = true; sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera, { left:-12, right:12, top:30, bottom:-30, near:5, far:90 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const rimL = new THREE.DirectionalLight('#ff6fae', 1.3); scene.add(rimL);     // pinkes Gegenlicht von der Retro-Sonne
  const fill = new THREE.DirectionalLight('#5fd8ff', 0.6); fill.position.set(30, 8, 10); scene.add(fill);

  const darkMat = new THREE.MeshStandardMaterial({ color:'#22244e', metalness:0.45, roughness:0.45 });
  const steelMat = new THREE.MeshStandardMaterial({ color:'#3a3f78', metalness:0.5, roughness:0.35 });
  const goldMat = new THREE.MeshStandardMaterial({ color:'#ffd25a', metalness:0.7, roughness:0.3, emissive:'#a86a00', emissiveIntensity:0.9 });
  const CYAN = [0.35,1.9,2.8], GOLD = [2.8,1.75,0.35];

  function tower(goal){
    const g = new THREE.Group();
    const zc = (goal?1:-1)*PLAT_D/2, col = goal ? GOLD : CYAN, glow = glowMat(...col), css = goal ? '#ffd23f' : '#5fe6ff';
    const top = new THREE.Mesh(new THREE.BoxGeometry(PLAT_W*2+0.4, 0.6, PLAT_D+0.2), darkMat);
    top.position.set(0, -0.3, (goal?1:-1)*(PLAT_D/2+0.1)); top.receiveShadow = true; top.castShadow = true; g.add(top);
    // Boden: dunkle Kacheln mit Leuchtfugen, am Start Pfeile Richtung Brücke, am Ziel ein Goldkreis
    const floorTex = canvasTex(256, 300, (c,w,h)=>{
      c.fillStyle = '#000'; c.fillRect(0,0,w,h);
      c.strokeStyle = '#fff'; c.globalAlpha = 0.22; c.lineWidth = 2;
      for(let i=0;i<=8;i++){ c.beginPath(); c.moveTo(i*32,0); c.lineTo(i*32,h); c.stroke(); }
      for(let i=0;i<=10;i++){ c.beginPath(); c.moveTo(0,i*30); c.lineTo(w,i*30); c.stroke(); }
      c.globalAlpha = 1; c.lineWidth = 6; c.lineCap = 'round';
      if(!goal) for(let k=0;k<3;k++){ const y = 40 + k*34; c.globalAlpha = 0.5 + k*0.2; c.beginPath(); c.moveTo(w/2-34, y+22); c.lineTo(w/2, y); c.lineTo(w/2+34, y+22); c.stroke(); }
      else { c.lineWidth = 8; c.beginPath(); c.arc(w/2, h*0.6, 62, 0, Math.PI*2); c.stroke(); c.globalAlpha = 0.5; c.lineWidth = 4; c.beginPath(); c.arc(w/2, h*0.6, 80, 0, Math.PI*2); c.stroke(); }
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(PLAT_W*2, PLAT_D), new THREE.MeshStandardMaterial({ color:'#2a2d62', metalness:0.3, roughness:0.5,
      emissive:css, emissiveIntensity:0.7, emissiveMap:floorTex }));
    floor.rotation.x = -Math.PI/2; if(!goal) floor.rotation.z = Math.PI; floor.position.set(0, 0.005, zc); floor.receiveShadow = true; g.add(floor);
    // Zielflagge-Muster an der Brückenkante
    const chk = new THREE.Mesh(new THREE.PlaneGeometry(PLAT_W*2, 0.7), new THREE.MeshStandardMaterial({ map:checkerTex(16,2), roughness:0.6 }));
    chk.rotation.x = -Math.PI/2; chk.position.set(0, 0.01, goal ? 0.4 : -0.4); chk.receiveShadow = true; g.add(chk);
    // Leuchtkanten der Plattform
    for(const s of [-1,1]){
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, PLAT_D+0.2), glow); e.position.set(s*(PLAT_W+0.2), 0.0, top.position.z); g.add(e);
      const e2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, PLAT_D+0.2), glow); e2.position.set(s*(PLAT_W+0.2), -0.6, top.position.z); g.add(e2);
    }
    const eb = new THREE.Mesh(new THREE.BoxGeometry(PLAT_W*2+0.4, 0.08, 0.08), glow); eb.position.set(0, 0, goal ? PLAT_D+0.2 : -PLAT_D-0.2); g.add(eb);
    // Turm darunter bis tief in die Stadt, mit Leuchtringen und Lichtstreifen
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 3.2, 260, 20, 1, true), darkMat); body.position.set(0, -133, zc); g.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 2.3, 3, 20), steelMat); neck.position.set(0, -2.1, zc); g.add(neck);
    for(const y of [-4.2, -6.4, -10, -15, -22, -32, -46]){
      const rr = 2.3 + (-y-3)*0.0035*0;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rr + 0.08, y>-7 ? 0.09 : 0.06, 8, 40), glow);
      ring.rotation.x = Math.PI/2; ring.position.set(0, y, zc); g.add(ring);
    }
    for(let k=0;k<6;k++){ const a = k/6*Math.PI*2 + 0.3; const st = new THREE.Mesh(new THREE.BoxGeometry(0.07, 60, 0.07), glow); st.position.set(Math.cos(a)*2.38, -34, zc + Math.sin(a)*2.38); g.add(st); }
    const halo = glowSprite(new THREE.Color().setRGB(...col).multiplyScalar(0.4), 9, 0.35); halo.position.set(0, -4.5, zc); g.add(halo);
    // Geländer (Leuchtlinien) an den Seiten und hinten
    const z0 = goal?0:-PLAT_D, z1 = goal?PLAT_D:0;
    for(const s of [-1,1]){
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, PLAT_D), glow); r.position.set(s*PLAT_W, 1.0, (z0+z1)/2); g.add(r);
      for(let k=0;k<=4;k++){ const post = new THREE.Mesh(new THREE.BoxGeometry(0.09,1,0.09), steelMat); post.position.set(s*PLAT_W, 0.5, z0 + k*PLAT_D/4); g.add(post);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16,0.12,0.16), glow); cap.position.set(s*PLAT_W, 1.04, z0 + k*PLAT_D/4); g.add(cap); }
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(PLAT_W*2, 0.06, 0.06), glow); back.position.set(0, 1.0, goal?PLAT_D:-PLAT_D); g.add(back);
    let sign, star = null;
    if(!goal){
      // Start: zwei Leuchtsäulen mit Holo-Schild hinten auf der Plattform
      for(const s of [-1,1]){ const post = new THREE.Mesh(new THREE.BoxGeometry(0.16,2.7,0.16), darkMat); post.position.set(s*2.55, 1.35, -PLAT_D+0.35); g.add(post);
        const pl = new THREE.Mesh(new THREE.BoxGeometry(0.05,2.5,0.05), glow); pl.position.set(s*2.55, 1.35, -PLAT_D+0.26); g.add(pl); }
      sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), new THREE.MeshBasicMaterial({ map:signTex('START', { color:'#5fe6ff' }), transparent:true, depthWrite:false, side:THREE.DoubleSide }));
      sign.position.set(0, 2.45, -PLAT_D+0.3); g.add(sign);
    } else {
      // Ziel: goldenes Flügeltor mit Stern im Ring
      const gate = new THREE.Group(); gate.position.set(0, 0, 0.35); g.add(gate);
      for(const s of [-1,1]){
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.3, 0.32), goldMat); pil.position.set(s*2.45, 1.65, 0); pil.castShadow = true; gate.add(pil);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.55), darkMat); foot.position.set(s*2.45, 0.15, 0); gate.add(foot);
        const light = new THREE.Mesh(new THREE.BoxGeometry(0.25,0.18,0.25), glowMat(3,1.6,0.3)); light.position.set(s*2.45, 0.4, -0.2); gate.add(light);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.5), new THREE.MeshStandardMaterial({ map:checkerTex(2,7), side:THREE.DoubleSide, roughness:0.6 }));
        flag.position.set(s*2.85, 2.2, 0); flag.rotation.y = Math.PI/2; gate.add(flag);
        for(let k=0;k<3;k++){   // Flügel: drei Federn je Seite, schräg nach oben
          const f = new THREE.Mesh(new THREE.BoxGeometry(2.2 - k*0.45, 0.24, 0.16), goldMat);
          f.position.set(s*(3.35 - k*0.1), 3.05 + k*0.34, 0); f.rotation.z = s*(0.32 + k*0.08); gate.add(f);
        }
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.36, 0.36), goldMat); beam.position.set(0, 3.25, 0); gate.add(beam);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.9, 0.18), darkMat); panel.position.set(0, 3.3, -0.1); gate.add(panel);
      sign = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.8), new THREE.MeshBasicMaterial({ map:signTex('ZIEL', { color:'#ffd23f' }), transparent:true, depthWrite:false, side:THREE.DoubleSide }));
      sign.position.set(0, 3.3, -0.2); sign.rotation.y = Math.PI; gate.add(sign);
      for(const s of [-1,1]){ const dia = new THREE.Mesh(new THREE.BoxGeometry(0.18,0.18,0.05), glowMat(3,1.8,0.3)); dia.rotation.z = Math.PI/4; dia.position.set(s*1.2, 3.3, -0.21); gate.add(dia); }
      star = new THREE.Group(); star.position.set(0, 4.75, 0); gate.add(star);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.07, 10, 48), goldMat); star.add(ring);
      const st = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(0.62, 0.27), { depth:0.18, bevelEnabled:true, bevelSize:0.05, bevelThickness:0.05, bevelSegments:2 }), goldMat);
      st.position.z = -0.09; star.add(st);
      const sg = glowSprite(new THREE.Color(1,0.7,0.25), 4.2, 0.45); star.add(sg);
      anim.push(t=>{ star.rotation.y = t*0.9; star.position.y = 4.75 + Math.sin(t*1.6)*0.08; });
    }
    return { group:g, arch:null, sign, star };
  }
  const startT = tower(false); world.add(startT.group);
  const goalT = tower(true); world.add(goalT.group);

  // Zuschauer-Drohnen: dunkler Körper, Visier mit zwei Leuchtaugen
  const drones = [];
  const droneGeo = new THREE.SphereGeometry(0.42, 18, 12), visorGeo = new THREE.BoxGeometry(0.5, 0.22, 0.1), eyeGeo = new THREE.BoxGeometry(0.07, 0.12, 0.02);
  const visorMat = new THREE.MeshStandardMaterial({ color:'#0b0c1e', metalness:0.6, roughness:0.2 });
  for(let i=0;i<6;i++){
    const d = new THREE.Group();
    const b = new THREE.Mesh(droneGeo, steelMat); b.scale.set(1.15, 0.75, 1); d.add(b);
    const vis = new THREE.Mesh(visorGeo, visorMat); vis.position.z = 0.36; d.add(vis);
    const ec = i%2 ? [2.6,0.5,1.4] : CYAN;
    for(const s of [-1,1]){ const e = new THREE.Mesh(eyeGeo, glowMat(...ec)); e.position.set(s*0.1, 0, 0.42); d.add(e); }
    for(const s of [-1,1]){
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4,0.05,0.05), steelMat); arm.position.set(s*0.55, 0.12, 0); d.add(arm);
      const rotor = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.025, 6, 24), glowMat(...ec)); rotor.rotation.x = Math.PI/2; rotor.position.set(s*0.75, 0.16, 0); d.add(rotor);
    }
    world.add(d); drones.push({ d, ph:i*1.7, side:i%2?1:-1 });
  }

  // Flugtaxis auf Bahnen unter der Brücke
  const taxis = [], taxiCols = ['#ff4f8b','#3fd6ff','#ffb23f','#9a7bff'];
  const taxiBody = new THREE.BoxGeometry(0.95, 0.42, 2.0), cabGeo = new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI*2, 0, Math.PI/2);
  const cabMat = new THREE.MeshStandardMaterial({ color:'#7fe8ff', metalness:0.2, roughness:0.1, emissive:'#1b6a8a', emissiveIntensity:0.6 });
  for(let i=0;i<10;i++){
    const t = new THREE.Group();
    const b = new THREE.Mesh(taxiBody, new THREE.MeshStandardMaterial({ color:taxiCols[i%4], metalness:0.4, roughness:0.35 })); t.add(b);
    const cab = new THREE.Mesh(cabGeo, cabMat); cab.scale.set(1, 0.8, 1.5); cab.position.set(0, 0.2, -0.1); t.add(cab);
    const head = glowSprite(new THREE.Color(1,0.95,0.85), 1.4, 0.8); head.position.set(0, 0, 1.05); t.add(head);
    const tail = glowSprite(new THREE.Color(1,0.15,0.2), 1.0, 0.8); tail.position.set(0, 0, -1.05); t.add(tail);
    const under = glowSprite(new THREE.Color().set(taxiCols[i%4]), 2.2, 0.35); under.position.set(0, -0.35, 0); t.add(under);
    const dir = i%2 ? 1 : -1;
    t.rotation.y = dir>0 ? 0 : Math.PI;
    world.add(t);
    taxis.push({ t, dir, x:(i%4<2?-1:1)*(8.5 + rnd()*9), y:-5 - rnd()*16, z:rnd(), v:7 + rnd()*7 });
  }

  // Werbetafeln links und rechts
  function billboard(text, sub, color, side){
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(8.4, 2.8, 0.25), darkMat); g.add(frame);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.0, 0.12), glowMat(...(new THREE.Color(color).toArray().map(v=>v*1.8)))); edge.position.z = -0.08; g.add(edge);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(8.1, 2.5), new THREE.MeshBasicMaterial({ map:signTex(text, { color, sub, w:2048, h:632, fs:0.3 }), transparent:true, depthWrite:false }));
    face.position.z = 0.14; g.add(face);
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 40, 0.3), darkMat); pole.position.set(0, -21, -0.1); g.add(pole);
    g.rotation.y = side<0 ? Math.PI/2 - 0.35 : -Math.PI/2 + 0.35;
    world.add(g); return g;
  }
  const boardL = billboard('2099', 'NEUSTADT', '#ff5f9f', -1);
  const board = billboard('GLASS BRIDGE', 'FUTURE PARTY', '#5fe6ff', 1);

  // Windschlieren (dezent)
  const streakN = 50, streakGeo = new THREE.PlaneGeometry(2.4, 0.03);
  const streakMat = new THREE.MeshBasicMaterial({ color:new THREE.Color(1.2,1.3,1.9), transparent:true, opacity:0.16, depthWrite:false, side:THREE.DoubleSide });
  const streaks = new THREE.InstancedMesh(streakGeo, streakMat, streakN); streaks.frustumCulled = false; world.add(streaks);
  const sd = []; for(let i=0;i<streakN;i++) sd.push({ x:(Math.random()-0.5)*40, y:-6+Math.random()*14, z:Math.random(), s:6+Math.random()*8 });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI/2, 0)), one = V(1,1,1), p3 = V(0,0,0);

  let span = 30;   // Länge der Brücke (wird bei start gesetzt)
  function layout(len){
    span = len;
    goalT.group.position.z = len;
    boardL.position.set(-11.5, 3.2, len*0.62);
    board.position.set(11.5, 3.6, len*0.32);
    // Hauptlicht von hinten (Startseite): von hinten gesehen sind die Figuren gut beleuchtet. Pinkes Gegenlicht von der Sonne vorn.
    sun.position.set(-10, 32, len/2 - 26); sun.target.position.set(0, 0, len/2);
    rimL.position.set(-8, 6, len + 40); rimL.target.position.set(0, 0, len/2); scene.add(rimL.target);
    const r = len/2 + 12;
    Object.assign(sun.shadow.camera, { left:-r, right:r, top:r, bottom:-r, near:1, far:120 }); sun.shadow.camera.updateProjectionMatrix();
  }
  layout(30);

  function update(t, dt){
    sky.material.uniforms.uTime.value = t;
    city.update(t);
    drones.forEach((o)=>{
      const z = span*(0.15 + 0.7*((Math.sin(t*0.13 + o.ph)+1)/2));
      o.d.position.set(o.side*(6 + Math.sin(t*0.7+o.ph)*1.2), 2.5 + Math.sin(t*1.1+o.ph)*0.8, z);
      o.d.lookAt(0, 0.5, z);
    });
    for(const o of taxis){
      o.z += dt*o.v/(span+90); if(o.z>1) o.z -= 1;
      const z = o.dir>0 ? -45 + o.z*(span+90) : span+45 - o.z*(span+90);
      o.t.position.set(o.x, o.y + Math.sin(t*1.3 + o.x)*0.25, z);
    }
    for(let i=0;i<streakN;i++){
      const s = sd[i]; s.z += dt*s.s/(span+30); if(s.z>1){ s.z -= 1; s.x = (Math.random()-0.5)*40; s.y = -6+Math.random()*14; }
      p3.set(s.x, s.y, -15 + s.z*(span+30)); m4.compose(p3, q, one); streaks.setMatrixAt(i, m4);
    }
    streaks.instanceMatrix.needsUpdate = true;
    anim.forEach(f=>f(t,dt));
  }
  return { scene, world, update, layout, startT, goalT, anim };
}

// ---------- Brücke (je Spiel neu) ----------
const sharedGeo = {};
function bridgeGeos(){
  if(sharedGeo.panel) return sharedGeo;
  sharedGeo.panel = new THREE.BoxGeometry(PW, 0.07, PD);
  sharedGeo.frameX = new THREE.BoxGeometry(PW+0.1, 0.1, 0.07);
  sharedGeo.frameZ = new THREE.BoxGeometry(0.07, 0.1, PD);
  sharedGeo.corner = new THREE.BoxGeometry(0.13, 0.17, 0.13);
  sharedGeo.shard = (()=>{ const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, 0.22,0,0.05, 0.08,0,0.26], 3)); g.computeVertexNormals(); return g; })();
  return sharedGeo;
}
function buildBridge(rows){
  const G = bridgeGeos();
  const group = new THREE.Group();
  const zEnd = rowZ(rows-1) + PD + GAP;     // Beginn der Ziel-Plattform
  const metal = new THREE.MeshStandardMaterial({ color:'#2a2d5e', metalness:0.5, roughness:0.4 });
  const frameMat = new THREE.MeshStandardMaterial({ color:'#d9e0ff', metalness:0.35, roughness:0.25 });
  const cornerMat = glowMat(0.6, 2.0, 2.8);
  const ropeMat = glowMat(0.4, 1.7, 2.7);
  // Mittelsteg (dunkel mit Goldstreifen) und seitliche Träger mit Leuchtpunkten – liegen tiefer, darauf kann man nicht stehen
  const mid = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, zEnd), metal); mid.position.set(0, -0.22, zEnd/2); mid.castShadow = true; group.add(mid);
  const midLine = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, zEnd), glowMat(2.6,1.6,0.3)); midLine.position.set(0, -0.095, zEnd/2); group.add(midLine);
  for(const s of [-1,1]){
    const girder = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, zEnd), metal); girder.position.set(s*1.9, -0.3, zEnd/2); girder.castShadow = true; group.add(girder);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, zEnd), glowMat(0.3,1.4,2.4)); glow.position.set(s*2.04, -0.3, zEnd/2); group.add(glow);
  }
  // Lichtseile mit leichtem Durchhang, Pfosten bis ans Seil
  const ropeY = z => 1.2 - 0.28*Math.sin(Math.PI*z/zEnd);
  for(const s of [-1,1]){
    const pts = []; for(let i=0;i<=24;i++){ const z = zEnd*i/24; pts.push(V(s*2.0, ropeY(z), z)); }
    const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.03, 6, false), ropeMat); group.add(rope);
    const pts2 = pts.map(p=>V(p.x, p.y - 0.45, p.z));
    const rope2 = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 48, 0.02, 6, false), ropeMat); group.add(rope2);
    for(let z=0; z<=zEnd+0.01; z+=PITCH){ const zz = Math.min(z, zEnd), h = ropeY(zz) + 0.45;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.07), metal); post.position.set(s*2.0, ropeY(zz) - h/2 + 0.02, zz); group.add(post); }
  }
  const panels = [];
  for(let r=0;r<rows;r++){
    const z0 = rowZ(r);
    // Querträger unter jeder Lücke, außen Leuchtpunkte
    const cross = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.16, 0.16), metal); cross.position.set(0, -0.42, z0 - GAP/2); group.add(cross);
    for(const s of [-1,1]){ const sp = glowSprite(new THREE.Color(0.25,0.75,1), 1.7, 0.35); sp.position.set(s*2.15, -0.2, z0 + PD/2); group.add(sp); }
    const safeLane = Math.random()<0.5 ? 0 : 1;
    const row = [];
    for(let lane=0; lane<2; lane++){
      const cx = lane===0 ? -LANE : LANE, cz = z0 + PD/2;
      const mat = new THREE.ShaderMaterial({ transparent:true, depthWrite:false, vertexShader:GLASS_VERT, fragmentShader:GLASS_FRAG,
        uniforms:{ uTime:{value:0}, uCrack:{value:0}, uScan:{value:0}, uKnown:{value:0}, uHit:{value:0}, uHitCol:{value:new THREE.Color(1,1,1)}, uSeed:{value:Math.random()*100}, uDim:{value:1} } });
      const mesh = new THREE.Mesh(G.panel, mat); mesh.position.set(cx, -0.035, cz); mesh.renderOrder = 2; group.add(mesh);
      // Metallrahmen mit Leuchtecken (bleibt stehen, auch wenn das Glas bricht)
      const frame = new THREE.Group(); frame.position.set(cx, -0.06, cz);
      for(const s of [-1,1]){
        const a = new THREE.Mesh(G.frameX, frameMat); a.position.z = s*PD/2; frame.add(a);
        const b = new THREE.Mesh(G.frameZ, frameMat); b.position.x = s*PW/2; frame.add(b);
        for(const t of [-1,1]){ const c = new THREE.Mesh(G.corner, cornerMat); c.position.set(s*(PW/2+0.01), 0.05, t*(PD/2+0.01)); frame.add(c); }
      }
      group.add(frame);
      const p = { id:r*2+lane, row:r, lane, cx, cz, x0:cx-PW/2, x1:cx+PW/2, z0, z1:z0+PD, safe:lane===safeLane,
        mesh, mat, frame, broken:false, known:false, crackT:-1, testT:-1, kippT:0, hit:0, knownA:0, dim:1 };
      row.push(p); panels.push(p);
    }
    row[0].other = row[1]; row[1].other = row[0];
  }
  const keep = new Set([G.panel, G.frameX, G.frameZ, G.corner]);
  return { group, panels, rows, zEnd, rowsArr:Array.from({length:rows}, (_,r)=>[panels[r*2], panels[r*2+1]]),
    dispose(){ group.traverse(o=>{ if(o.isMesh && !keep.has(o.geometry)) o.geometry.dispose(); if(o.material && o.material!==frameMat && o.material!==cornerMat) o.material.dispose?.(); }); frameMat.dispose(); cornerMat.dispose(); } };
}

function keyTex(label){
  return canvasTex(256, 96, (g,w,h)=>{
    g.fillStyle = 'rgba(10,14,40,.85)'; g.strokeStyle = '#ffffff'; g.lineWidth = 6;
    g.beginPath(); g.roundRect(6,6,w-12,h-12,22); g.fill(); g.stroke();
    g.fillStyle = '#ffffff'; g.font = '800 40px Rubik, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, w/2, h/2+2);
  });
}

// ---------- CSS ----------
const CSS = `
.mg .hidden{display:none!important}
.mg{position:fixed;inset:0;z-index:20;pointer-events:none;font-family:Rubik,system-ui,sans-serif;color:#f4f7ff}
.mg .mg-top{position:absolute;top:14px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:8px;width:min(96vw,820px)}
.mg .mg-title{font-family:Unbounded,Rubik,sans-serif;font-weight:900;font-size:clamp(18px,3vw,28px);
  background:linear-gradient(180deg,#ffffff,#7fe8ff 55%,#4aa8ff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 14px rgba(80,200,255,.5))}
.mg .mg-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.mg .mg-chip{display:flex;align-items:center;gap:6px;padding:4px 10px;border-radius:99px;background:rgba(8,12,34,.6);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(6px);font-size:13px;font-weight:600;transition:opacity .3s,transform .3s,border-color .2s}
.mg .mg-chip i{width:9px;height:9px;border-radius:50%;background:var(--c);box-shadow:0 0 8px var(--c)}
.mg .mg-chip.goal{border-color:#ffd23f;background:rgba(80,60,10,.7)}
.mg .mg-chip.goal span::after{content:" 🏁"}
.mg .mg-chip.out{opacity:.4;text-decoration:line-through}
.mg .mg-row{display:flex;gap:8px;align-items:center}
.mg .mg-status{font-weight:700;font-size:15px;padding:6px 16px;border-radius:99px;background:rgba(8,12,34,.55);border:1px solid rgba(255,255,255,.14)}
.mg .mg-timer{font-family:Unbounded,sans-serif;font-weight:900;font-size:20px;padding:4px 14px;border-radius:12px;background:rgba(8,12,34,.65);border:1px solid rgba(127,232,255,.4);min-width:84px;text-align:center}
.mg .mg-timer.low{color:#ff6b6b;border-color:#ff6b6b;animation:mgPulse .5s infinite alternate}
@keyframes mgPulse{to{transform:scale(1.08)}}
.mg .mg-banner{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);font-family:Unbounded,Rubik,sans-serif;font-weight:900;text-align:center;
  font-size:clamp(28px,6.5vw,78px);line-height:1.05;text-shadow:0 6px 30px rgba(0,0,0,.5);white-space:pre-line;width:96vw}
.mg .mg-banner small{display:block;font-family:Rubik,sans-serif;font-weight:700;font-size:clamp(14px,2.2vw,22px);margin-top:10px;opacity:.9}
.mg .mg-banner.pop{animation:mgPop .5s cubic-bezier(.2,1.6,.4,1)}
@keyframes mgPop{from{transform:translate(-50%,-50%) scale(.4);opacity:0}}
.mg .mg-tag{position:absolute;transform:translate(-50%,-100%);white-space:nowrap;font-weight:700;font-size:12px;padding:2px 9px;border-radius:99px;
  background:rgba(8,12,34,.62);border:1px solid rgba(255,255,255,.18)}
.mg .mg-tag::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--c);margin-right:6px;vertical-align:1px}
.mg .mg-tag.you{border-color:#ffd23f}
.mg .mg-flash{position:absolute;inset:0;opacity:0;box-shadow:inset 0 0 180px 50px var(--fc,#ff3d3d)}
.mg .mg-flash.on{animation:mgFlash 1s ease-out}
@keyframes mgFlash{0%{opacity:1}100%{opacity:0}}
.mg .mg-help{position:absolute;left:14px;bottom:14px;font-size:12px;color:#b9c4e6;background:rgba(8,12,34,.5);padding:8px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.12)}
.mg .mg-btn{position:absolute;width:92px;height:92px;border-radius:50%;border:2px solid rgba(255,255,255,.35);display:grid;place-items:center;font-family:Unbounded,sans-serif;font-weight:700;font-size:12px;pointer-events:auto;touch-action:none;color:#fff}
.mg .mg-btn:active{transform:scale(.94)}
.mg .mg-btn.jump{right:20px;bottom:20px;width:110px;height:110px;background:radial-gradient(circle at 50% 35%,rgba(110,220,255,.8),rgba(20,80,140,.85))}
.mg .mg-stick{position:absolute;left:24px;bottom:24px;width:130px;height:130px;border-radius:50%;background:rgba(8,12,34,.4);border:2px solid rgba(255,255,255,.2);pointer-events:auto;touch-action:none}
.mg .mg-stick b{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px;border-radius:50%;background:rgba(255,255,255,.35)}
@media (max-width:700px){ .mg .mg-top{top:70px} .mg .mg-chip{font-size:11px;padding:3px 8px} .mg .mg-help{display:none} }
@media (pointer:coarse){ .mg .mg-help{display:none} }
`;

// ---------- Das Minispiel ----------
export class GlassBridge {
  constructor({ getVolume }={}){
    this.arena = buildWorld();
    this.scene = this.arena.scene;
    kosmetik(this.arena, 'update'); kosmetik(this, '_updateVisuals', '_updateCamera', '_status', '_banner', '_flash', '_gruenZeigen', '_shards', '_beam', '_sparkle');
    this.sfx = new Sfx(getVolume);
    this.music = new Begleitmusik(getVolume, 'glas');
    this.players = []; this.fx = []; this.bridge = null;
    this.keys = new Set(); this.presses = [];
    this.tipps = [];
    this.touch = { x:0, z:0, active:false };
    this.camPos = V(0, 26, -20); this.camLook = V(0, 0, 10);
    this._v = V(0,0,0); this._w = V(0,0,0);
    this.camYaw = 0; this.camPitch = 0.42;
    this._onKey = e=>{
      if(e.target.closest?.('input,select,textarea')) return;
      if(this.phase==='end' && e.target.closest?.('button')) return;
      const k = e.code;
      if(e.type==='keydown'){
        if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter','Slash'].includes(k) && this.active) e.preventDefault();
        if(!e.repeat){
          const two = this.players.some(o=>o.m.human===1);
          if(k==='Space') this.presses.push({ set:0, act:'jump' });
          if(k==='Enter' || k==='NumpadEnter') this.presses.push({ set:two?1:0, act:'jump' });
          if(k==='KeyF') this.presses.push({ set:0, act:'tipp' });
          if(k==='Slash' || k==='Numpad0') this.presses.push({ set:1, act:'tipp' });
        }
        this.keys.add(k);
      } else this.keys.delete(k);
    };
    // Maus: Third Person dreht die Kamera (Zeiger wird beim ersten Klick gefangen).
    // Mausrad (Handy: zwei Finger): von der Ego-Perspektive bis 24 m hinter der Figur
    this.zoom = createZoom({ key:'glasbruecke', start:5.8, max:24, aktiv:()=>this.active && this._thirdActive() });
    this._onMouse = e=>{
      if(!this.active || e.target.closest?.('button,select,input,.mgc-pod,.mgc-intro,.mg-stick,.mg-btn,#setup')) return;
      if(e.type==='contextmenu'){ e.preventDefault(); return; }
      if(e.type==='mousemove'){
        this._mx = e.clientX/innerWidth; this._my = e.clientY/innerHeight;
        // Umschauen mit der Maus: klappt auch ohne Klick/Zeigerfang (z. B. in der Vorschau)
        {
          const mx = THREE.MathUtils.clamp(e.movementX, -120, 120), my = THREE.MathUtils.clamp(e.movementY, -120, 120);
          this.camYaw -= mx*0.0028; this.camPitch = THREE.MathUtils.clamp(this.camPitch + my*0.0022, -0.5, 1.25);
        }
        return;
      }
      if(e.button!==0) return;
      this.presses.push({ set:0, act:'tipp' });   // wirkt nur als Geist
      if(this._thirdActive() && !document.pointerLockElement){ try{ const el = document.body; const r = el.requestPointerLock?.({ unadjustedMovement:true }); r?.catch?.(()=>{ try{ el.requestPointerLock(); }catch(e2){} }); }catch(err){} }
    };
    this.active = false;
    this._demoBridge();
  }
  /** Brücke als Kulisse fürs Menü (ohne Spiel) */
  _demoBridge(){
    if(this.bridge) return;
    this.rows = 8; this.bridge = buildBridge(this.rows); this.zGoal = this.bridge.zEnd;
    this.scene.add(this.bridge.group); this.arena.layout(this.zGoal);
  }

  _me(){ return this.players.find(q=>q.m.human===0); }
  _thirdActive(){ return !this.players.some(q=>q.m.human===1) && !!this._me(); }
  /** Wem die Kamera folgt: der eigenen Figur (auch als Geist), sonst einem, der noch unterwegs ist */
  _ziel(){
    const me = this._me(); if(me.alive || me.geist && this.phase!=='end' || me.outT < GEIST_AB+0.1) return me;
    if(!this._folge || !this._folge.alive){ const l = this.players.filter(q=>q.alive); if(l.length) this._folge = l.sort((a,b)=>b.pos.z-a.pos.z)[0]; }
    return this._folge || me;
  }
  _camFwd(){ return { x:Math.sin(this.camYaw), z:Math.cos(this.camYaw) }; }

  // ---------- Start / Ende ----------
  start({ players, difficulty='normal', onFinish, onAgain, onExit }){
    this.stop();
    this.onFinish = onFinish; this.onAgain = onAgain; this.onExit = onExit;
    this.level = BOT_LEVEL[difficulty] || BOT_LEVEL.normal; this.diff = difficulty;
    this.active = true; this.t = 0; this.phase = 'intro'; this.phaseT = 0; this._resultShown = false;
    this.places = []; this.out = []; this._lastTick = -1; this._ended = false;
    document.activeElement?.blur?.();
    this._buildHud();
    const order = players.slice(0, 8);
    this.nx = nxRoot(); this.leiste = geisterLeiste(this.nx); zeitlupeAus(); this.tipps = []; this._head = null; this._tippReihe = -1; 
    this.emotes = createEmotes({ root:this.nx, spieler:()=>this.players, kamera:()=>this._cam, pos:p=>({ x:p.pos.x, y:p.pos.y+2.3, z:p.pos.z }), sichtbar:p=>p.alive || p.done || !!p.geist });
    if(this.bridge){ this.bridge.group.parent?.remove(this.bridge.group); this.bridge.dispose(); this.bridge = null; }
    this.rows = rowsFor(order.length);
    this.timeTotal = timeFor(this.rows); this.timeLeft = this.timeTotal;
    this.bridge = buildBridge(this.rows);
    this.scene.add(this.bridge.group);
    this.zGoal = this.bridge.zEnd;
    this.arena.layout(this.zGoal);
    // Aufstellung auf dem Startturm: zwei Reihen
    this.players = order.map((m,i)=>{
      const col = i%4, line = (i/4)|0;
      const pos = V((col-1.5)*1.2, 0, -1.6 - line*1.5);
      const c = createCharacter(m.color);
      const body = new THREE.Group(); body.scale.setScalar(CHAR_SCALE); body.add(c.root);
      body.position.copy(pos); c.setSkin(m.skin); this.scene.add(body);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 36), new THREE.MeshBasicMaterial({ color:new THREE.Color(m.color).multiplyScalar(2.2), transparent:true, opacity:0.85, depthWrite:false }));
      ring.rotation.x = -Math.PI/2; this.scene.add(ring);
      const tag = document.createElement('div'); tag.className = 'mg-tag' + (m.human!=null ? ' you' : ''); tag.style.setProperty('--c', m.color); tag.textContent = m.name; this.hud.tags.append(tag);
      const chip = document.createElement('div'); chip.className = 'mg-chip'; chip.style.setProperty('--c', m.color);
      const dot = document.createElement('i'); const nm = document.createElement('span'); nm.textContent = m.name; chip.append(dot, nm); this.hud.chips.append(chip);
      const L = this.level;
      return {
        m, c, body, ring, tag, chip, bot:!istMensch(m),
        alive:true, done:false, state:'ground', pos, vel:V(0,0,0), face:0, moving:false, runSpeed:1,
        sup:null, maxRow:-1, outT:0, outAt:0, stunT:0, tumble:V(0,0,0),
        ai:{ think:0, waitT:0, patience:L.patience[0] + Math.random()*(L.patience[1]-L.patience[0]), goal:null, spot:V((Math.random()-0.5)*3.6, 0, 1.5+Math.random()*4) },
        st:{ tested:0, finishT:null, serie:0, best:0, engel:0, luege:0 }, standT:0, standAuf:null,
      };
    });
    for(const p of this.players) p.sup = this._support(p.pos.x, p.pos.z);
    // Sprung-Vorschau für Menschen: Ring auf dem Ziel des nächsten Sprungs
    for(const p of this.players) if(p.m.human!=null){
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.4, 40), new THREE.MeshBasicMaterial({ color:new THREE.Color(p.m.color).multiplyScalar(2.2), transparent:true, opacity:0.7, depthWrite:false, depthTest:false }));
      ring.rotation.x = -Math.PI/2; ring.renderOrder = 9; ring.visible = false; this.scene.add(ring);
      p.aim = ring;
    }
    this.players.forEach((p,i)=>setTimeout(()=>{ if(!this.active) return; this._beam(p.pos, p.m.color); p.c.show(); }, 250 + i*160));
    // Titelbildschirm mit Countdown
    this._abort = new AbortController();
    const humans = this.players.filter(p=>p.m.human!=null).map(p=>({ name:p.m.name, color:p.m.color, set:p.m.human }));
    showIntro({
      title:'Glass Bridge', tagline:`${this.rows} Reihen · ${this.timeTotal} Sekunden · nur eine Platte pro Reihe hält`, accent:'#7fe8ff',
      rules:[
        { title:'🪟 Zwei Platten', text:'Jede Reihe hat zwei Glasplatten. Eine hält, die andere zerbricht.' },
        { title:'🦘 Springen', text:'Leertaste springt eine Reihe weiter. Mit A/D wählst du links oder rechts.' },
        { title:'🟢 Merken', text:'Sichere Platten leuchten grün, sobald jemand darauf gelandet ist. Lass anderen den Vortritt – aber die Zeit läuft.' },
        { title:'⏱️ Zeit', text:'Wenn die Zeit um ist, löst sich die Brücke auf. Wer zuerst im Ziel ist, gewinnt.' },
      ],
      controls:[['WASD','Laufen'],['Leertaste','Springen'],['Mausrad','Zoom bis Ego'],['Pfeile + Enter','Spieler 2']],
      touchControls:[['Stick','Laufen'],['SPRUNG','Springen']],
      humans, botCount:this.players.length - humans.length,
      signal:this._abort.signal,
    }).then(()=>{ if(this.active && this.phase==='intro') this._go(); });
    addEventListener('keydown', this._onKey); addEventListener('keyup', this._onKey);
    addEventListener('mousedown', this._onMouse); addEventListener('mousemove', this._onMouse); addEventListener('contextmenu', this._onMouse);
    this.zoom.an(); this.music.start();
    this.camYaw = 0; this.camPitch = 0.42;
    this._status(`${this.players.length} Spieler · ${this.rows} Reihen`);
  }

  stop(){
    this.music.kill();
    this._gruenWeg(); this.players.forEach(p=>p.geist?.forEach?.(m=>m.dispose()));
    this.emotes?.dispose(); this.emotes = null; this.tipps.forEach(t=>t.el.remove()); this.tipps = []; this.nx?.remove(); this.nx = null; zeitlupeAus();
    if(!this.active && !this.players.length) return;
    this.active = false;
    this.zoom.aus(); this._folge = null;
    removeEventListener('keydown', this._onKey); removeEventListener('keyup', this._onKey);
    removeEventListener('mousedown', this._onMouse); removeEventListener('mousemove', this._onMouse); removeEventListener('contextmenu', this._onMouse);
    try{ if(document.pointerLockElement) document.exitPointerLock(); }catch(e){}
    this._abort?.abort(); this.pod?.close(); this.pod = null;
    this.players.forEach(p=>{ p.body.parent?.remove(p.body); p.ring.parent?.remove(p.ring); p.ring.geometry.dispose(); p.ring.material.dispose();
      if(p.aim){ p.aim.parent?.remove(p.aim); p.aim.geometry.dispose(); p.aim.material.dispose(); } });
    this.players = [];
    if(this.bridge){ this.bridge.group.parent?.remove(this.bridge.group); this.bridge.dispose(); this.bridge = null; }
    this.fx.forEach(f=>{ f.obj.parent?.remove(f.obj); f.dispose?.(); }); this.fx = [];
    this.hud?.root.remove(); this.hud = null;
    clearTimeout(this._bannerT);
    this.keys.clear(); this.presses = [];
    this._demoBridge();
  }

  // ---------- Oberfläche ----------
  _buildHud(){
    if(!document.getElementById('mg-css-glasbruecke')){ const st = document.createElement('style'); st.id = 'mg-css-glasbruecke'; st.textContent = CSS; document.head.append(st); }
    const root = document.createElement('div'); root.className = 'mg';
    root.innerHTML = `<div class="mg-tags"></div>
      <div class="mg-top"><div class="mg-title">Glass Bridge</div><div class="mg-chips"></div><div class="mg-row"><div class="mg-timer">--</div><div class="mg-status"></div></div></div>
      <div class="mg-flash"></div>
      <div class="mg-banner hidden"></div>
      <div class="mg-help">Laufen: WASD · Springen: Leertaste (Richtung mit WASD) · Mausrad: Zoom<br>2. Spieler: Pfeiltasten · Springen: Enter</div>`;
    document.body.append(root);
    const q = s=>root.querySelector(s);
    this.hud = { root, tags:q('.mg-tags'), chips:q('.mg-chips'), status:q('.mg-status'), timer:q('.mg-timer'), banner:q('.mg-banner'), flash:q('.mg-flash') };
    if(matchMedia('(pointer:coarse)').matches) this._buildTouch(root);
  }
  _buildTouch(root){
    const mk = (cls, label, act)=>{ const b = document.createElement('div'); b.className = 'mg-btn '+cls; b.textContent = label; b.addEventListener('pointerdown', e=>{ e.preventDefault(); this.presses.push({ set:0, act, touch:true }); }); root.append(b); return b; };
    mk('jump', 'SPRUNG', 'jump');
    const stick = document.createElement('div'); stick.className = 'mg-stick'; const knob = document.createElement('b'); stick.append(knob);
    let id = null;
    const move = e=>{
      const r = stick.getBoundingClientRect(); const cx = r.left+r.width/2, cy = r.top+r.height/2;
      let dx = (e.clientX-cx)/(r.width/2), dy = (e.clientY-cy)/(r.height/2); const l = Math.hypot(dx,dy); if(l>1){ dx/=l; dy/=l; }
      this.touch.x = dx; this.touch.z = dy; knob.style.transform = `translate(${dx*37}px,${dy*37}px)`;
    };
    stick.addEventListener('pointerdown', e=>{ id = e.pointerId; stick.setPointerCapture(id); this.touch.active = true; move(e); });
    stick.addEventListener('pointermove', e=>{ if(e.pointerId===id) move(e); });
    const end = e=>{ if(e.pointerId!==id) return; id=null; this.touch.x=this.touch.z=0; this.touch.active=false; knob.style.transform=''; };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    root.append(stick);
  }
  _status(text){ if(this.hud && this.hud.status.textContent!==text) this.hud.status.textContent = text; }
  _banner(big, small, ms=0){
    if(!this.hud) return;
    const b = this.hud.banner; b.textContent = big;
    if(small){ const s = document.createElement('small'); s.textContent = small; b.append(s); }
    b.classList.remove('hidden','pop'); void b.offsetWidth; b.classList.add('pop');
    clearTimeout(this._bannerT);
    if(ms) this._bannerT = setTimeout(()=>b.classList.add('hidden'), ms);
  }
  _hideBanner(){ this.hud?.banner.classList.add('hidden'); }
  _flash(color){ const f = this.hud?.flash; if(!f) return; f.style.setProperty('--fc', color); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }

  // ---------- Geometrie ----------
  /** Worauf steht man an dieser Stelle? { kind:'start'|'goal'|'panel', panel?, row } oder null */
  _support(x, z){
    if(z <= MARGIN && z >= -PLAT_D && Math.abs(x) <= PLAT_W) return { kind:'start', row:-1 };
    if(z >= this.zGoal - MARGIN && z <= this.zGoal + PLAT_D && Math.abs(x) <= PLAT_W) return { kind:'goal', row:this.rows };
    if(!this.bridge) return null;
    const r = Math.floor((z - GAP + GAP/2) / PITCH);
    for(const rr of [r-1, r, r+1]){
      if(rr<0 || rr>=this.rows) continue;
      for(const p of this.bridge.rowsArr[rr]){
        if(p.broken || p.kippT>0) continue;
        if(z >= p.z0-MARGIN && z <= p.z1+MARGIN && x >= p.x0-MARGIN && x <= p.x1+MARGIN) return { kind:'panel', panel:p, row:rr };
      }
    }
    return null;
  }
  /** Rechteck eines Sprungziels (etwas verkleinert, damit man sicher landet) */
  _rectOf(t){
    const s = 0.32;
    if(t.kind==='start') return [-PLAT_W+0.5, -PLAT_D+0.5, PLAT_W-0.5, -0.3];
    if(t.kind==='goal') return [-PLAT_W+0.5, this.zGoal+0.35, PLAT_W-0.5, this.zGoal+PLAT_D-0.5];
    const p = t.panel; return [p.x0+s, p.z0+s, p.x1-s, p.z1-s];
  }
  _targets(){
    const list = [{ kind:'start', row:-1 }, { kind:'goal', row:this.rows }];
    for(const p of this.bridge.panels) if(!p.broken && !(p.kippT>0)) list.push({ kind:'panel', panel:p, row:p.row });
    return list;
  }
  /** Sprunghilfe: bestes Ziel in Richtung (dx,dz). Liefert { t, x, z } oder null. */
  _aimJump(p, dx, dz){
    const lx = p.pos.x + dx*2.5, lz = p.pos.z + dz*2.5;
    let best = null, bd = 1.7;
    for(const t of this._targets()){
      if(p.sup && t.kind===p.sup.kind && t.panel===p.sup.panel) continue;
      if(Math.abs(t.row - (p.sup?.row ?? -1)) > 1) continue;
      const [x0,z0,x1,z1] = this._rectOf(t);
      const x = THREE.MathUtils.clamp(lx, x0, x1), z = THREE.MathUtils.clamp(lz, z0, z1);
      const d = Math.hypot(x-lx, z-lz);
      const reach = Math.hypot(x-p.pos.x, z-p.pos.z);
      if(reach > HOP_MAX) continue;
      if(d < bd){ bd = d; best = { t, x, z }; }
    }
    if(best && best.t.kind==='panel'){
      // etwas zur Plattenmitte hinziehen
      best.x = THREE.MathUtils.lerp(best.x, best.t.panel.cx, 0.45); best.z = THREE.MathUtils.lerp(best.z, best.t.panel.cz, 0.45);
    }
    return best;
  }

  // ---------- Ablauf ----------
  _go(){
    this.phase = 'run'; this.phaseT = 0; this._goAt = this.t;
    this._banner('Los!', 'Spring über die Brücke', 1100);
    announce('Los!');
  }

  update(dt, camera){
    if(!this.active) return;
    dt = spielZeit(dt);
    this.t += dt; this.phaseT += dt;
    this.arena.update(this.t, dt);
    const P = this.phase;
    if(P==='intro') this.music.update(0);
    if(P==='run'){
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      const urg = THREE.MathUtils.clamp(1 - this.timeLeft/Math.min(this.timeTotal, 40), 0, 1);
      this.music.update(urg*urg);
      const s = Math.ceil(this.timeLeft);
      if(s<=10 && s!==this._lastTick && s>0){ this._lastTick = s; this.sfx.tick(s<=5); }
      if(this.timeLeft<=0){ this._collapse(); }
      else if(this._unfinished().length===0) this._end();
      const lead = Math.max(...this.players.filter(p=>p.alive && !p.done).map(p=>p.maxRow), -1);
      this._status(this._unfinished().length ? `Vorderste Reihe: ${Math.max(0, lead+1)} von ${this.rows}` : 'Alle fertig!');
    } else if(P==='collapse'){
      this._collapseStep(dt);
      if(this.phaseT>3.2 && !this._ended) this._end();
    } else if(P==='end'){
      if(this.phaseT>2.6 && !this._resultShown) this._showResult();
    }
    if(this.hud){
      const s = Math.ceil(this.timeLeft); const tx = this.phase==='intro' ? `${this.timeTotal}s` : `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
      if(this.hud.timer.textContent!==tx) this.hud.timer.textContent = tx;
      this.hud.timer.classList.toggle('low', this.phase==='run' && this.timeLeft<=10);
    }
    this._handlePresses();
    this._step(dt);
    this._updatePanels(dt);
    this._muedesGlas(dt);
    this._geister(dt);
    this._updateVisuals(dt);
    this.emotes?.update(dt);
    if(this.pod) this.pod.update(dt);
    if(!this.pod || !isPodiumActive()) this._updateCamera(dt, camera);
  }

  _unfinished(){ return this.players.filter(p=>p.alive && !p.done); }

  _collapse(){
    this.phase = 'collapse'; this.phaseT = 0; this._colRow = 0; this._colT = 0;
    this.music.stop(); this.sfx.collapse();
    this._banner('Zeit um!', 'Die Brücke löst sich auf …', 2200); this._flash('#ff3d3d');
    announce('Zeit um!');
    // wer noch auf dem Startturm steht, wird rausgebeamt
    for(const p of this.players) if(p.alive && !p.done && p.sup?.kind==='start'){ this._out(p, 'zeit'); p.state = 'beam'; this._beam(p.pos, p.m.color); }
  }
  _collapseStep(dt){
    this._colT -= dt;
    while(this._colT<=0 && this._colRow < this.rows){
      for(const pn of this.bridge.rowsArr[this._colRow]) if(!pn.broken) this._break(pn, true);
      this._colRow++; this._colT += 0.14;
    }
  }
  _end(){
    if(this._ended) return; this._ended = true;
    this.phase = 'end'; this.phaseT = 0; this.music.stop();
    const w = this.ranking()[0]; const wp = this.players.find(p=>p.m.id===w?.id);
    if(wp?.done){ this._banner(`${wp.m.name} gewinnt!`, 'Als Erste(r) über die Brücke', 2400); }
    else if(wp){ this._banner(`${wp.m.name} gewinnt!`, `Kam am weitesten: Reihe ${wp.maxRow+1}`, 2400); }
    for(const p of this.players) if(p.done) (p===wp ? p.c.dance() : p.c.cheer());
  }

  _out(p, why){
    if(!p.alive) return;
    p.alive = false; p.outT = 0; p.outAt = this.t; p.why = why;
    this.out.push(p);
    p.chip.classList.add('out'); p.tag.style.display = 'none';
    if(p.m.human!=null){ try{ if(document.pointerLockElement && why!=='fall') document.exitPointerLock(); }catch(e){} }
  }
  _finish(p){
    if(p.done) return;
    p.done = true; p.st.finishT = this.t;
    this.places.push(p);
    p.chip.classList.add('goal');
    this.sfx.goal(); this._sparkle(p.pos, '#ffd23f', 16); p.c.cheer();
    if(this.places.length===1) zeitlupe(0.6, 0.35);
    const n = this.places.length;
    if(p.m.human!=null || n===1) this._banner(n===1 ? `🏁 ${p.m.name} ist zuerst im Ziel!` : `🏁 ${p.m.name}: Platz ${n}`, null, 1600);
  }

  // ---------- Eingaben ----------
  _handlePresses(){
    if(netzAn()) return;      // kommt über netzLies und netzBefehl
    if(this.phase!=='run'){ this.presses.length = 0; return; }
    for(const pr of this.presses){
      const p = this.players.find(q=>q.m.human===pr.set); if(p?.geist){ if(pr.act==='tipp' || pr.touch) this._geistTipp(p); continue; } if(pr.act==='tipp' || !p || !p.alive || p.done && pr.act!=='jump') continue;
      if(pr.act==='jump') this._humanJump(p);
    }
    this.presses.length = 0;
  }
  netzLies(){
    const p = this._me(), l = this.presses.splice(0); if(!p) return null;
    if(this.phase==='run') for(const pr of l) if(pr.act==='jump' ? !p.geist || pr.touch : p.geist) befehl(p.geist ? 'tipp' : 'sprung');
    const d = this._tasten(p); return { x:d.x, z:d.z, h:p.geist && geistTasten(this.keys, 0).hoch };
  }
  netzBefehl(p, name){
    if(this.phase!=='run') return;
    if(name==='tipp' && p.geist) this._geistTipp(p); else if(name==='sprung' && !p.geist && p.alive) this._humanJump(p);
  }
  _humanDir(p){ const N = eingabe(p); return N ? { x:N.x||0, z:N.z||0 } : this._tasten(p); }
  _tasten(p){
    const k = this.keys, set = p.m.human;
    let x=0, z=0;
    const two = this.players.some(o=>o.m.human===1);
    if(set===0){
      if(k.has('KeyA')) x-=1; if(k.has('KeyD')) x+=1; if(k.has('KeyW')) z-=1; if(k.has('KeyS')) z+=1;
      if(!two){ if(k.has('ArrowLeft')) x-=1; if(k.has('ArrowRight')) x+=1; if(k.has('ArrowUp')) z-=1; if(k.has('ArrowDown')) z+=1; }
      if(this.touch.active){ x = this.touch.x; z = this.touch.z; }
    } else {
      if(k.has('ArrowLeft')) x-=1; if(k.has('ArrowRight')) x+=1; if(k.has('ArrowUp')) z-=1; if(k.has('ArrowDown')) z+=1;
    }
    const l = Math.hypot(x,z); if(l>1){ x/=l; z/=l; }
    // Eingabe → Welt
    if(set===0 && this._thirdActive()){
      const f = this._camFwd(), rx = -f.z, rz = f.x;
      return { x:-z*f.x + x*rx, z:-z*f.z + x*rz };
    }
    // Zwei Menschen am Gerät: gemeinsame Kamera links neben der Brücke, das Ziel ist rechts
    return { x:-z, z:x };
  }
  /** Wer auf Zuckerglas gelandet ist, klebt fest, bis es bricht (kein Wegspringen per Schnellklick) */
  _stuck(p){ const pn = p.sup?.panel; return !!(pn && (pn.testT >= 0 || !pn.safe && (pn.crackT >= 0 || pn.broken))); }
  _humanJump(p){
    if(p.state!=='ground' || p.done || this._stuck(p)) return;
    const d = this._humanDir(p); let dx = d.x, dz = d.z;
    if(Math.hypot(dx,dz) < 0.2){ dx = 0; dz = 1; }       // ohne Richtung: nach vorn Richtung Ziel
    const l = Math.hypot(dx,dz); dx/=l; dz/=l;
    const aim = this._aimJump(p, dx, dz);
    this._jump(p, aim ? aim.x : p.pos.x + dx*0.4, aim ? aim.z : p.pos.z + dz*0.4);
  }
  _jump(p, tx, tz, forced=false){
    if(this._stuck(p)) return;
    p.state = 'air';
    p.vel.set((tx - p.pos.x)/JUMP_T, GRAV*JUMP_T/2, (tz - p.pos.z)/JUMP_T);
    p.jumpFrom = p.sup; p.forced = forced;
    if(Math.hypot(p.vel.x, p.vel.z) > 0.3) p.face = Math.atan2(p.vel.x, p.vel.z);
    this.sfx.jump();
  }
  // ---------- Bots ----------
  _frontier(){ return Math.max(-1, ...this._unfinished().filter(p=>p.state==='ground').map(p=>p.sup?.row ?? -1)); }
  _safeIn(p, row){
    if(row >= this.rows) return { kind:'goal' };
    const pair = this.bridge.rowsArr[row];
    for(const pn of pair){ if(pn.broken) return pair.find(x=>x!==pn && !x.broken) || null; }
    for(const pn of pair){ if(pn.known && pn.safe) return pn; }
    return null;
  }
  _botThink(p, dt){
    const ai = p.ai, L = this.level;
    ai.think -= dt;
    if(p.state!=='ground'){ ai.goal = null; return { x:0, z:0 }; }
    const row = p.sup?.row ?? -1;
    if(p.done){
      // im Ziel: zu einem freien Platz laufen
      const g = V(ai.spot.x, 0, this.zGoal + ai.spot.z);
      return this._walkTo(p, g, 0.3);
    }
    const nextRow = row + 1;
    const safe = this._safeIn(p, nextRow);
    const front = row >= this._frontier();
    const rowsLeft = this.rows - row;
    const pressure = this.timeLeft < rowsLeft*2.4 + 3;
    // Wohin springen?
    let target = null;
    if(safe?.kippT>0) return { x:0, z:0 };   // Platte ist gerade weggekippt: kurz warten
    if(safe) target = safe.kind==='goal' ? { kind:'goal' } : { kind:'panel', panel:safe };
    // Startpunkt für den Sprung: vorn auf der aktuellen Fläche, in Höhe der Zielspur
    const front0 = row<0 ? -0.35 : this.bridge.rowsArr[row][0].z1 - 0.35;
    const laneX = target?.panel ? target.panel.cx : (ai.guess!=null ? (ai.guess===0 ? -LANE : LANE) : (p.pos.x<0 ? -LANE : LANE));
    let stand = V(row<0 ? THREE.MathUtils.clamp(laneX*1.1 + (ai.spot.x*0.25), -2.4, 2.4) : (p.sup.panel ? p.sup.panel.cx : laneX), 0, front0);
    if(row>=0 && p.sup?.panel) stand.x = THREE.MathUtils.clamp(laneX, p.sup.panel.x0+0.35, p.sup.panel.x1-0.35);
    if(target){
      ai.waitT = 0; ai.guess = null;
      const mv = this._walkTo(p, stand, 0.5);
      const reach = this._hopPoint(p, target);
      if(reach && ai.think<=0){ this._jump(p, reach.x, reach.z); ai.think = L.think[0] + Math.random()*(L.think[1]-L.think[0]); }
      return reach ? { x:0, z:0 } : mv;
    }
    // Unbekannte Reihe: warten, bis man vorne ist und die Geduld aufgebraucht ist (oder die Zeit drängt)
    if(!front){ return this._walkTo(p, stand, 0.6); }
    // Springt oder testet gerade schon jemand? Erst zuschauen, nicht hinterher (G5)
    if(neu('G5') && (this.bridge.rowsArr[nextRow].some(x=>x.testT>=0 || x.crackT>=0 && !x.broken) || this.players.some(o=>o!==p && o.state==='air' && o.zielReihe===nextRow))){ ai.guess = null; ai.waitT = Math.min(ai.waitT, ai.patience*0.6); return this._walkTo(p, stand, 0.6); }
    ai.waitT += dt;
    const pat = pressure || (neu('G2') && p.standT>MUEDE_WARN-1.5) ? ai.patience*0.15 : ai.patience;
    if(ai.waitT < pat) return this._walkTo(p, stand, 0.6);
    // raten
    if(ai.guess==null){ const tp = this.tipps.find(t=>t.row===nextRow); ai.guess = tp && Math.random()<TIPP_GLAUBEN ? tp.lane : Math.random()<0.5 ? 0 : 1; ai.think = L.think[0] + Math.random()*(L.think[1]-L.think[0]); }
    const pn = this.bridge.rowsArr[nextRow][ai.guess];
    if(pn.broken){ ai.guess = 1-ai.guess; return { x:0, z:0 }; }
    const mv = this._walkTo(p, stand, 0.5);
    const reach = this._hopPoint(p, { kind:'panel', panel:pn });
    if(reach && ai.think<=0){ p.st.tested++; this._jump(p, reach.x, reach.z); p.zielReihe = nextRow; ai.guess = null; ai.waitT = 0; ai.think = 0.5; }
    return reach ? { x:0, z:0 } : mv;
  }
  _hopPoint(p, t){
    const [x0,z0,x1,z1] = this._rectOf(t);
    let x, z;
    if(t.kind==='panel'){ x = t.panel.cx + (Math.random()-0.5)*0.25; z = t.panel.cz + (Math.random()-0.5)*0.25; }
    else { x = THREE.MathUtils.clamp(p.pos.x, x0, x1); z = z0 + 0.6; }
    return Math.hypot(x-p.pos.x, z-p.pos.z) <= HOP_MAX - 0.1 ? { x, z } : null;
  }
  _walkTo(p, g, tol){
    const dx = g.x-p.pos.x, dz = g.z-p.pos.z, d = Math.hypot(dx,dz);
    if(d < tol) return { x:0, z:0 };
    const s = Math.min(1, d/0.8)*this.level.speed;
    return { x:dx/d*s, z:dz/d*s };
  }

  // ---------- Physik ----------
  _step(dt){
    const canMove = this.phase==='run' || this.phase==='collapse' || this.phase==='end';
    for(const p of this.players){
      p.stunT -= dt;
      if(p.state==='geist'){ this._geistFlug(p, dt); continue; }
      if(p.state==='beam'){
        p.outT += dt; p.pos.y += dt*(2 + p.outT*6); p.body.rotation.y += dt*10;
        if(p.outT>0.6) p.c.hide();
        continue;
      }
      if(p.state==='fall'){
        p.outT += dt;
        p.vel.y = Math.max(-55, p.vel.y - GRAV*dt);
        p.pos.addScaledVector(p.vel, dt);
        p.vel.x *= Math.exp(-dt*0.8); p.vel.z *= Math.exp(-dt*0.8);
        if(istMensch(p.m) && p.outT>GEIST_AB && this.phase==='run' && neu('G1')){ this._werdeGeist(p); continue; }
        if(p.pos.y < -90 && p.c.visible) p.c.hide();
        continue;
      }
      if(p.state==='air'){
        p.vel.y -= GRAV*dt;
        p.pos.addScaledVector(p.vel, dt);
        if(p.pos.y <= 0 && p.vel.y < 0){
          const s = this._support(p.pos.x, p.pos.z);
          if(s){ p.pos.y = 0; this._land(p, s); }
          else if(p.pos.y < -0.25){ this._startFall(p); }
        }
        p.moving = false;
        continue;
      }
      // am Boden
      let inp = { x:0, z:0 };
      if(canMove && p.stunT<=0 && (p.alive || p.done)){
        if(p.bot) inp = this._botThink(p, dt);
        else if(this.phase!=='intro') inp = this._humanDir(p);
      }
      if(p.state!=='ground') continue;   // Bot ist gerade abgesprungen
      if(this._stuck(p)){ inp = { x:0, z:0 }; p.vel.set(0,0,0); }
      const want = this._w.set(inp.x*WALK, 0, inp.z*WALK);
      p.vel.x += (want.x - p.vel.x)*(1-Math.exp(-dt*14)); p.vel.z += (want.z - p.vel.z)*(1-Math.exp(-dt*14)); p.vel.y = 0;
      this._moveClamped(p, p.vel.x*dt, p.vel.z*dt);
      const sp = Math.hypot(p.vel.x, p.vel.z);
      p.moving = sp > 0.4; p.runSpeed = 0.6 + sp/WALK*0.6;
      if(sp > 0.4) p.face = Math.atan2(p.vel.x, p.vel.z);
      // Platte unter einem weg (Zuckerglas oder Zeit um)?
      const s = this._support(p.pos.x, p.pos.z);
      if(!s){ p.state = 'air'; p.vel.y = 0; p.pos.y = -0.01; }
      else p.sup = s;
    }
    // Spieler drücken sich auseinander – aber niemand wird dadurch von der Platte geschoben
    const ps = this.players;
    for(let i=0;i<ps.length;i++) for(let j=i+1;j<ps.length;j++){
      const a=ps[i], b=ps[j]; if(a.state!=='ground' || b.state!=='ground') continue;
      const dx=b.pos.x-a.pos.x, dz=b.pos.z-a.pos.z, d=Math.hypot(dx,dz);
      if(d>=R_PLAYER*2 || d<1e-4) continue;
      const push = (R_PLAYER*2-d)/2, nx=dx/d, nz=dz/d;
      this._moveClamped(a, -nx*push, -nz*push); this._moveClamped(b, nx*push, nz*push);
    }
  }
  /** Bewegen, aber nie über eine Kante laufen (fallen kann man nur durch Springen oder Glasbruch) */
  _moveClamped(p, dx, dz){
    const tryAt = (x,z)=>{ const s = this._support(x, z); return s && (!p.sup || s.kind===p.sup.kind && s.panel===p.sup.panel); };
    const nx = p.pos.x+dx, nz = p.pos.z+dz;
    if(tryAt(nx, nz)){ p.pos.x = nx; p.pos.z = nz; }
    else if(tryAt(nx, p.pos.z)) p.pos.x = nx;
    else if(tryAt(p.pos.x, nz)) p.pos.z = nz;
    // Geländer auf den Türmen
    if(p.sup && p.sup.kind!=='panel'){ p.pos.x = THREE.MathUtils.clamp(p.pos.x, -PLAT_W+0.35, PLAT_W-0.35); }
  }
  _land(p, s){
    p.state = 'ground'; p.sup = s; p.vel.set(0,0,0);
    if(s.kind==='goal'){ if(p.alive) this._finish(p); return; }
    if(s.kind==='start') return;
    const pn = s.panel;
    if(p.alive && s.row > p.maxRow) p.maxRow = s.row;
    if(pn.testT >= 0) return;                       // knistert schon
    if(!pn.known && !(pn.crackT >= 0) && neu('G3')){ pn.testT = 0; pn.tester = p; this.sfx.knister(); return; }
    this._zeigePlatte(pn, p);
  }
  /** Hält die Platte oder nicht? */
  _zeigePlatte(pn, p){
    if(pn.safe){
      if(!pn.known){
        pn.known = true; pn.hit = 1; pn.mat.uniforms.uHitCol.value.set(p.m.color).multiplyScalar(2);
        if(istMensch(p.m)) p.st.tested++;
        this.sfx.landSafe(); this._sparkle(V(pn.cx, 0, pn.cz), '#7cff6b', 10);
        for(const o of this.players) if(o.bot) o.ai.waitT = 0;
        // Glückssträhne (G4)
        p.st.serie++; p.st.best = Math.max(p.st.best, p.st.serie);
        if(neu('G4') && p.st.serie >= (p.m.human!=null ? 2 : 3)){
          this._banner(p.m.human!=null ? `🍀 ${p.st.serie}× richtig geraten!` : `🍀 ${p.m.name} hat eine Glückssträhne!`, p.m.human!=null ? null : `${p.st.serie}× richtig geraten`, 1100);
          for(let i=0;i<Math.min(4,p.st.serie);i++) this.sfx.tone(880*Math.pow(1.19,i), 0.18, { type:'triangle', vol:0.1, delay:0.1+i*0.08 });
          this.emotes?.bot(p, 3, 0.8, 0.2);
        }
        for(const t of this.tipps) if(t.row===pn.row && t.lane===pn.lane) t.von.st.engel++;
      } else this.sfx.landKnown();
    } else {
      if(pn.crackT < 0){ pn.crackT = 0; this.sfx.crack(); if(istMensch(p.m)) p.st.tested++; p.st.serie = 0;
        for(const t of this.tipps) if(t.row===pn.row && t.lane===pn.lane){ t.von.st.luege++; this.emotes?.bot(t.von, 0, 1, 0.3); } }
    }
  }
  // ---------- Müdes Glas (G2) ----------
  _muedesGlas(dt){
    if(!neu('G2') || !this.bridge) return;
    for(const pn of this.bridge.panels) pn.muede = 0;
    if(this.phase==='run') for(const p of this.players){
      const pn = p.state==='ground' && p.alive && !p.done ? p.sup?.panel : null;
      if(!pn){ if(p.state==='ground') p.standT = 0; p.standAuf = null; continue; }
      if(p.standAuf!==pn){ p.standAuf = pn; p.standT = 0; }
      const vor = p.standT; p.standT += dt;
      if(p.standT>MUEDE_WARN) pn.muede = Math.max(pn.muede, (p.standT-MUEDE_WARN)/(MUEDE_T-MUEDE_WARN));
      if(vor<MUEDE_WARN && p.standT>=MUEDE_WARN){ this.sfx.crack(); if(p.m.human!=null) this._banner('Das Glas gibt nach!', 'Spring weiter, sonst kippt die Platte', 1600); }
      if(p.standT>=MUEDE_T && !(pn.kippT>0)){ pn.kippT = KIPP_T; p.standT = 0; this.sfx.crack(); this.sfx.shatter();
        for(const o of this.players) if(o.state==='ground' && o.sup?.panel===pn){ o.state = 'air'; o.vel.set(0,0,0); o.pos.y = -0.01; o.muede = true; } }
    }
    for(const pn of this.bridge.panels){
      if(pn.kippT>0){ pn.kippT = Math.max(0, pn.kippT-dt); const u = 1 - pn.kippT/KIPP_T, e = u*u*(3-2*u); pn.mesh.rotation.x = pn.frame.rotation.x = e*Math.PI*2; }
      else { const w = pn.muede>0 ? Math.sin(this.t*38)*0.018*(0.4+pn.muede) : 0; pn.mesh.rotation.x = pn.frame.rotation.x = 0; pn.mesh.rotation.z = pn.frame.rotation.z = w; }
      if(!(pn.crackT>=0) && !(pn.testT>=0)) pn.mat.uniforms.uCrack.value = pn.muede>0 ? 0.25+pn.muede*0.6 : 0;
    }
  }
  // ---------- Geister-Tipps (G1) ----------
  /** Die Reihe, an der gerade gerätselt wird (niemand kennt sie), oder -1 */
  _raetselReihe(){
    const l = this._unfinished(); if(!l.length || this.phase!=='run') return -1;
    const r = Math.max(...l.map(p=>p.sup?.row ?? -1)) + 1;
    if(r>=this.rows || this._safeIn(null, r) || this.bridge.rowsArr[r].some(x=>x.testT>=0 || x.crackT>=0)) return -1;
    return r;
  }
  /** Tipp setzen. pn: Platte (Bot-Geister) – Menschen zeigen auf das Feld unter sich */
  _geistTipp(p, pn=this._feldUnter(p)){
    if(!neu('G1') || this.phase!=='run' || !pn) return;
    if(!this._offen(pn.row)) return;
    const alt = this.tipps.findIndex(t=>t.row===pn.row && t.von===p);
    if(alt>=0){ if(this.tipps[alt].pn===pn || p.bot) return; this.tipps[alt].el.remove(); this.tipps.splice(alt,1); }   // umentschieden
    const el = document.createElement('div'); el.className = 'nx-tipp'; el.style.setProperty('--c', p.m.color); el.textContent = `👻 ${p.m.name}: Hier hält’s!`; this.nx.append(el);
    // mehrere Tipps auf derselben Platte übereinander
    this.tipps.push({ von:p, row:pn.row, lane:pn.lane, pn, el, hoch:this.tipps.filter(t=>t.pn===pn).length });
    this.sfx.tipp(); this._sparkle(V(pn.cx, 0.2, pn.cz), p.m.color, 6, 0.6);
    for(const o of this._unfinished()) if(o.bot && o.ai.guess!=null && Math.random()<0.4) o.ai.guess = null;
  }
  /** Reihe noch ein Rätsel? */
  _offen(r){ const x = this.bridge.rowsArr[r]; return !!x && !x.some(q=>q.known || q.broken || q.crackT>=0 || q.testT>=0); }
  /** Feld, über dem der Geist gerade schwebt (mit etwas Spielraum) */
  _feldUnter(p){
    let best = null, bd = 1.7;
    for(const pn of this.bridge.panels){ if(pn.broken) continue; const d = Math.hypot(pn.cx-p.pos.x, pn.cz-p.pos.z); if(d<bd){ bd = d; best = pn; } }
    return best;
  }
  _werdeGeist(p){
    const l = this._unfinished(), z = l.length ? Math.max(...l.map(o=>o.pos.z)) : 0;
    p.state = 'geist'; p.vel.set(0,0,0); p.pos.set(0, GEIST_H, THREE.MathUtils.clamp(z - 1.5, -PLAT_D, this.zGoal)); p.face = 0; p.geistT = 0; p.hoehe = GEIST_H;
    p.body.rotation.set(0,0,0); p.geist = geisterLook(p.c.root, '#9fe8ff', 0.72); p.c.show();
    if(p.m.human===0){
      this.camYaw = 0; this.camPitch = 0.5; this._head = null; this.zoom.mindestens(9); this.hud?.root.querySelectorAll('.mg-btn').forEach(b=>b.textContent = 'TIPP');
      this._banner('Du bist ein Geist!', istTouch() ? 'Flieg frei herum. Grüne Felder halten' : `${geistFlugText()}. ${geistAktionText()}: Tipp geben`, 3200);
    } else if(p.m.human===1) this._banner(`${p.m.name} ist ein Geist!`, `${geistFlugText(1)}. ${geistAktionText(1)}: Tipp geben`, 3200);
    this._sparkle(p.pos, '#9fe8ff', 14, 0.9);
  }
  /** Geist fliegt frei, wie bei der Heißen Kartoffel */
  _geistFlug(p, dt){
    p.outT += dt; p.geistT += dt;
    const inp = this.phase==='intro' ? { x:0, z:0 } : this._humanDir(p), k = 1 - Math.exp(-dt*10);
    // Leertaste hoch, Shift runter. W/S fliegen auf gleicher Höhe, damit man in Ruhe zielen kann.
    const auf = this.phase==='intro' ? 0 : eingabe(p) ? eingabe(p).h||0 : geistTasten(this.keys, p.m.human, this.players.some(o=>o.m.human===1)).hoch;
    p.vel.x += (inp.x*GEIST_SPEED - p.vel.x)*k; p.vel.z += (inp.z*GEIST_SPEED - p.vel.z)*k; p.vel.y += (auf*8 - p.vel.y)*k;
    p.hoehe = THREE.MathUtils.clamp((p.hoehe ?? GEIST_H) + p.vel.y*dt, 1, GEIST_HMAX);
    p.pos.x = THREE.MathUtils.clamp(p.pos.x + p.vel.x*dt, -GEIST_X, GEIST_X); p.pos.z = THREE.MathUtils.clamp(p.pos.z + p.vel.z*dt, -PLAT_D-6, this.zGoal+PLAT_D+6);
    p.pos.y = p.hoehe + Math.sin(this.t*2.4)*0.12;
    const sp = Math.hypot(p.vel.x, p.vel.z); p.moving = sp>0.8;
    if(sp>0.8) p.face = Math.atan2(p.vel.x, p.vel.z);
  }
  /** Grüne Felder: nur wenn kein Mensch an diesem Gerät mehr mitspielt, sonst wäre es Spicken */
  _gruenZeigen(an){
    if(!this._gruen){
      if(!an) return;
      const mat = new THREE.MeshBasicMaterial({ color:new THREE.Color(0.15,1.5,0.35), transparent:true, opacity:0.5, depthWrite:false });
      this._gruen = { mat, geo:new THREE.PlaneGeometry(PW*0.94, PD*0.94), l:[] };
      for(const pn of this.bridge.panels) if(pn.safe){ const m = new THREE.Mesh(this._gruen.geo, mat); m.rotation.x = -Math.PI/2; m.position.set(pn.cx, 0.015, pn.cz); m.renderOrder = 3; this.scene.add(m); this._gruen.l.push({ m, pn }); }
    }
    this._gruen.mat.opacity = 0.42 + Math.sin(this.t*3)*0.1;
    for(const x of this._gruen.l) x.m.visible = an && !x.pn.broken && !(x.pn.kippT>0);
  }
  _gruenWeg(){ if(!this._gruen) return; this._gruen.l.forEach(x=>x.m.parent?.remove(x.m)); this._gruen.geo.dispose(); this._gruen.mat.dispose(); this._gruen = null; }
  _geister(dt){
    if(!neu('G1') || !this.nx) return;
    const r = this._raetselReihe();
    for(let i=this.tipps.length-1;i>=0;i--){
      const t = this.tipps[i];
      if(t.pn.known || t.pn.broken || t.pn.other.broken || this.phase!=='run'){ t.el.remove(); this.tipps.splice(i,1); continue; }
      if(this._cam){ this._w.set(t.pn.cx, 1.0 + t.hoch*0.55 + Math.sin(this.t*3)*0.06, t.pn.cz).project(this._cam); t.el.style.left = (this._w.x+1)/2*innerWidth+'px'; t.el.style.top = (1-this._w.y)/2*innerHeight+'px'; t.el.style.opacity = this._w.z>1 ? 0 : 1; }
    }
    // ein Bot-Geist meldet sich pro Reihe
    if(r!==this._tippReihe){ this._tippReihe = r; const b = this.players.filter(p=>p.bot && !p.alive && p.outT>1.5); this._tippBot = r>=0 && b.length && Math.random()<0.75 ? { p:b[(Math.random()*b.length)|0], t:0.5+Math.random()*0.9 } : null; }
    if(this._tippBot && r>=0 && (this._tippBot.t -= dt)<=0){ const row = this.bridge.rowsArr[r], gut = row[0].safe ? 0 : 1; this._geistTipp(this._tippBot.p, row[Math.random()<TIPP_EHRLICH ? gut : 1-gut]); this._tippBot = null; }
    // Menschen als Geister
    const geister = this.players.filter(p=>p.geist && p.m.human!=null), run = this.phase==='run';
    const gruen = run && geister.length>0 && !this.players.some(p=>p.m.human!=null && p.alive && !p.done);
    this._gruenZeigen(gruen);
    if(!geister.length || !run){ this.leiste.weg(); return; }
    const ich = geister[0], f = this._feldUnter(ich), taste = istTouch() ? 'TIPP' : geistAktionText(ich.m.human);
    const hab = f && this.tipps.some(t=>t.pn===f && t.von===ich);
    this.leiste.zeige('👻 Geist', hab ? 'Tipp gesetzt. Mal sehen, ob sie dir glauben …' : f && this._offen(f.row) ? `${taste}: „Hier hält’s!“ über dieses Feld schreiben${gruen ? (f.safe ? ' (stimmt)' : ' (gelogen!)') : ''}` : gruen ? 'Grüne Felder halten. Gib über einem Feld einen Tipp oder lüg!' + (istTouch() ? '' : ` ${geistFlugText(ich.m.human)}`) : 'Flieg über ein Feld und gib einen Tipp!');
  }
  _startFall(p){
    if(p.state==='fall') return;
    p.state = 'fall';
    p.tumble.set((Math.random()-0.5)*6, (Math.random()-0.5)*4, (Math.random()-0.5)*6);
    this.sfx.fall();
    this._out(p, 'fall');
    this.emotes?.menge(p.muede ? 0 : 2, p, 0.25);
    if(p.m.human!=null) zeitlupe(0.55, 0.35, true);
    if(p.m.human!=null){ this._flash('#ff3d3d'); this._banner('Abgestürzt!', p.muede ? 'Zu lange gewartet, die Platte ist gekippt' : `Du kamst bis Reihe ${Math.max(0,p.maxRow+1)}`, 2200); }
    else if(this.phase==='run') this._banner(`💨 ${p.m.name} stürzt ab!`, null, 1100);
  }
  _break(pn, quiet=false){
    if(pn.broken) return;
    pn.broken = true; pn.mesh.visible = false;
    pn.frame.children.forEach(c=>{ c.material = this._brokenFrameMat || (this._brokenFrameMat = new THREE.MeshStandardMaterial({ color:'#5a3040', metalness:0.6, roughness:0.4, emissive:'#ff3050', emissiveIntensity:0.6 })); });
    if(!quiet || Math.random()<0.4) this.sfx.shatter();
    this._shards(pn);
    // die andere Platte dieser Reihe ist jetzt als sicher bekannt
    if(!pn.safe && pn.other && !pn.other.broken){ pn.other.known = true; }
    // alle, die darauf stehen, fallen
    for(const p of this.players){
      if(p.state==='ground' && p.sup?.panel===pn){ p.state = 'air'; p.vel.set(0,0,0); p.pos.y = -0.01; }
    }
  }

  // ---------- Platten ----------
  _updatePanels(dt){
    if(!this.bridge) return;
    for(const pn of this.bridge.panels){
      const u = pn.mat.uniforms;
      u.uTime.value = this.t;
      if(pn.testT >= 0 && !pn.broken){ pn.testT += dt; u.uCrack.value = 0.16 + 0.12*Math.sin(this.t*45); pn.mesh.position.y = -0.035 - Math.abs(Math.sin(this.t*30))*0.012;
        if(pn.testT>=SCHRECK_T){ pn.testT = -1; u.uCrack.value = 0; pn.mesh.position.y = -0.035; this._zeigePlatte(pn, pn.tester); } }
      if(pn.crackT >= 0 && !pn.broken){ pn.crackT += dt; u.uCrack.value = Math.min(1, pn.crackT/0.2); if(pn.crackT > 0.28) this._break(pn); }
      pn.hit = Math.max(0, pn.hit - dt*1.5); u.uHit.value = pn.hit;
      pn.knownA += ((pn.known?1:0) - pn.knownA)*Math.min(1, dt*5); u.uKnown.value = pn.knownA;
    }
  }

  // ---------- Darstellung ----------
  _updateVisuals(dt){
    const t = this.t;
    for(const p of this.players){
      p.c.update(t, dt);
      if(p.state==='fall'){
        p.body.position.copy(p.pos);
        p.body.rotation.x += p.tumble.x*dt; p.body.rotation.z += p.tumble.z*dt; p.body.rotation.y += p.tumble.y*dt;
        p.ring.visible = false; if(p.aim) p.aim.visible = false;
        continue;
      }
      if(p.state==='beam'){ p.body.position.copy(p.pos); p.ring.visible = false; if(p.aim) p.aim.visible = false; continue; }
      if(p.state==='geist'){
        p.body.position.copy(p.pos); let d = p.face - p.body.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); p.body.rotation.y += d*Math.min(1, dt*8);
        p.body.rotation.x = Math.min(0.5, Math.hypot(p.vel.x,p.vel.z)*0.05); p.body.rotation.z = 0; p.c.run(false, 1);
        const f = this.phase==='run' ? this._feldUnter(p) : null; p.ring.visible = !!f; if(f) p.ring.position.set(f.cx, 0.05, f.cz); if(p.aim) p.aim.visible = false;
        continue;
      }
      p.body.position.copy(p.pos);
      let d = p.face - p.body.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      p.body.rotation.y += d*Math.min(1, dt*14);
      // im Sprung leicht nach vorn kippen
      const tiltX = p.state==='air' ? THREE.MathUtils.clamp(-p.vel.y*0.03, -0.25, 0.25) : 0;
      p.body.rotation.x += (tiltX - p.body.rotation.x)*Math.min(1, dt*10);
      p.body.rotation.z = 0;
      if(this.phase!=='end' || !p.done) p.c.run(p.moving, p.runSpeed||1);
      p.ring.visible = p.state==='ground';
      p.ring.position.set(p.pos.x, 0.03, p.pos.z);
      // Sprung-Vorschau
      if(p.aim){
        let show = false;
        if(p.alive && !p.done && p.state==='ground' && this.phase==='run'){
          const dd = this._tasten(p); let dx = dd.x, dz = dd.z;
          if(Math.hypot(dx,dz) < 0.2){ dx = 0; dz = 1; }
          const l = Math.hypot(dx,dz); const a = this._aimJump(p, dx/l, dz/l);
          if(a){ show = true; p.aim.position.set(a.x, 0.06, a.z); p.aim.material.opacity = 0.55 + Math.sin(t*8)*0.25; }
        }
        p.aim.visible = show;
      }
    }
    if(this.hud && this._cam){
      for(const p of this.players){
        if(!p.alive && !p.done) continue;
        this._w.set(p.pos.x, p.body.position.y + 2.3, p.pos.z).project(this._cam);
        p.tag.style.left = ((this._w.x+1)/2*innerWidth)+'px'; p.tag.style.top = ((1-this._w.y)/2*innerHeight)+'px';
        p.tag.style.opacity = (this.phase==='intro' && this.phaseT<1.2) || this._w.z>1 || this.phase==='end' || this._ego===p ? 0 : 1;
      }
    }
    for(let i=this.fx.length-1;i>=0;i--){ const f=this.fx[i]; f.t+=dt; if(f.update(f, dt)===false || f.t>f.life){ f.obj.parent?.remove(f.obj); f.dispose?.(); this.fx.splice(i,1); } }
  }

  _updateCamera(dt, camera){
    this._cam = camera;
    const me = this._me();
    if(this._thirdActive()){ this._thirdCamera(dt, camera, this._ziel()); return; }
    // Nur mit zwei Menschen am selben Gerät:
    this._ego = null;
    // Ganze Brücke im Bild, von schräg oben seitlich. Leicht zur eigenen Figur hin verschoben.
    const len = this.zGoal + PLAT_D*2, mid = this.zGoal/2;
    const aspect = camera.aspect || 1.6, fov = 40;
    const hHalf = Math.atan(Math.tan(THREE.MathUtils.degToRad(fov/2))*aspect);
    const dist = Math.max(18, (len/2 + 2) / Math.tan(hHalf) * 1.02);
    let fz = mid; if(me && (me.alive || me.done || me.geist)) fz = THREE.MathUtils.lerp(mid, me.pos.z, 0.15);
    const intro = this.phase==='intro' ? Math.max(0, 1 - this.phaseT/2.4) : 0;
    const look = V(0, 0, fz);
    const pos = V(-dist*0.55 - intro*10, dist*0.72 + intro*10, fz - 2);
    const k = 1 - Math.exp(-dt*2.2);
    this.camPos.lerp(pos, k); this.camLook.lerp(look, k);
    camera.position.copy(this.camPos); camera.lookAt(this.camLook);
    if(Math.abs(camera.fov-fov)>0.01){ camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  /** Third Person: Kamera hinter der eigenen Figur, Maus dreht. Beim Absturz schaut sie hinterher. */
  _thirdCamera(dt, camera, me){
    // ohne Zeigerfang: Maus am linken/rechten Bildrand dreht die Kamera weiter
    if(!document.pointerLockElement && this._mx!=null && !this.pod){
      const e = this._mx<0.06 ? -(0.06-this._mx)/0.06 : this._mx>0.94 ? (this._mx-0.94)/0.06 : 0;
      this.camYaw -= e*dt*2.4;
    }
    if(matchMedia('(pointer:coarse)').matches && me.moving){ let d = me.face - this.camYaw; d = Math.atan2(Math.sin(d),Math.cos(d)); this.camYaw += d*Math.min(1, dt*1.8); }
    this.zoom.update(dt); if(me.state==='fall'){
      this.zoom.zeigen(null); this._ego = null;
      // Kamera bleibt an der Kante und schaut dem Sturz nach
      const look = this._tl || (this._tl = V(0,0,0));
      look.lerp(me.pos, 1-Math.exp(-dt*6));
      camera.position.copy(this.camPos); camera.lookAt(look);
      return;
    }
    const hy = Math.max(0, me.pos.y) + 1.6;
    const head = this._head || (this._head = V(me.pos.x, hy, me.pos.z));
    const kh = 1 - Math.exp(-dt*12);
    head.x += (me.pos.x-head.x)*kh; head.z += (me.pos.z-head.z)*kh; head.y += (hy-head.y)*kh;
    const f = this._camFwd(), pos = this._tp || (this._tp = V(0,0,0)), look = this._tl || (this._tl = V(0,0,0));
    this.zoom.zeigen(me.body); this._ego = this.zoom.ego ? me : null;
    hinterKopf(this.zoom, { kopf:head, f, pitch:this.camPitch, seite:0.6, augen:0.1, schauY:-0.3, pos, look });
    if(pos.y < 0.35) pos.y = 0.35;
    const intro = this.phase==='intro' ? Math.max(0, 1 - this.phaseT/2.4) : 0;
    camera.position.copy(pos); camera.position.y += intro*10; camera.position.z -= intro*8;
    camera.lookAt(look);
    this.camPos.copy(camera.position); this.camLook.copy(look);
    if(Math.abs(camera.fov-62)>0.01){ camera.fov = 62; camera.updateProjectionMatrix(); }
  }

  ranking(){
    const fin = this.places.slice();
    const rest = this.players.filter(p=>!p.done).sort((a,b)=> (b.maxRow - a.maxRow) || ((b.alive?1e9:b.outAt) - (a.alive?1e9:a.outAt)));
    return [...fin, ...rest].map((p,i)=>({ id:p.m.id, name:p.m.name, color:p.m.color, place:i+1 }));
  }
  _showResult(){
    this._resultShown = true;
    const r = this.ranking();
    this.onFinish?.(r);
    this.players.forEach(p=>{ if(p.geist){ p.c.hide(); p.ring.visible = false; } });
    if(this.nx) this.nx.style.display = 'none';
    this._hideBanner();
    for(const sel of ['.mg-top','.mg-tags','.mg-help','.mg-stick','.mg-btn']) this.hud?.root.querySelectorAll(sel).forEach(e=>e.style.display = 'none');
    const stats = this.players.map(p=>({ id:p.m.id, name:p.m.name, color:p.m.color,
      tested:p.st.tested || null, finish:null, best:p.st.best || null, engel:p.st.engel || null, luege:p.st.luege || null }));
    const t0 = this._goAt ?? 0;
    stats.forEach(s=>{ const p = this.players.find(q=>q.m.id===s.id); s.finish = p.st.finishT!=null ? p.st.finishT - t0 : null; });
    const awards = pickAwards([
      { title:'🦁 Mutigster', stat:'tested', min:2, text:v=>`${v} unbekannte Platten getestet` },
      ...(neu('G4') ? [{ title:'🍀 Glückspilz', stat:'best', min:2, text:v=>`${v}× hintereinander richtig geraten` }] : []),
      { title:'😇 Schutzengel', stat:'engel', min:1, text:v=>`${v}× als Geist richtig geholfen` },
      { title:'😈 Lügengeist', stat:'luege', min:1, text:v=>`${v}× jemanden in die Tiefe gelockt` },
      { title:'⚡ Blitz-Läufer', stat:'finish', low:true, text:v=>`nach ${v.toFixed(1).replace('.',',')} s im Ziel` },
    ], stats);
    try{ if(document.pointerLockElement) document.exitPointerLock(); }catch(e){}
    this.pod = showPodium({ scene:this.scene, camera:this._cam, center:V(0, 9, this.zGoal/2), title:'Glass Bridge',
      ranking:r.map(e=>({ ...e, skin:this.players.find(p=>p.m.id===e.id)?.m.skin })), awards, again:this.onAgain ? 'Nochmal' : '', exit:'Zurück' });
    this.pod.done.then(x=>{ if(x==='again') this.onAgain?.(); else this.onExit?.(); });
  }

  // ---------- Effekte ----------
  _shards(pn){
    const G = bridgeGeos();
    const N = 46, mat = new THREE.MeshBasicMaterial({ color:new THREE.Color(1.1,1.5,1.9), transparent:true, opacity:0.85, side:THREE.DoubleSide, depthWrite:false });
    const im = new THREE.InstancedMesh(G.shard, mat, N); im.frustumCulled = false; this.scene.add(im);
    const P = [];
    for(let i=0;i<N;i++) P.push({ p:V(pn.x0 + Math.random()*PW, -0.03, pn.z0 + Math.random()*PD), v:V((Math.random()-0.5)*2.5, -0.5 - Math.random()*2, (Math.random()-0.5)*2.5),
      r:V(Math.random()*6, Math.random()*6, Math.random()*6), w:V((Math.random()-0.5)*14, (Math.random()-0.5)*14, (Math.random()-0.5)*14), s:0.6+Math.random()*1.2 });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(1,1,1);
    this.fx.push({ obj:im, t:0, life:3.2, update:(f,dt)=>{
      P.forEach((c,i)=>{ c.v.y -= GRAV*0.8*dt; c.p.addScaledVector(c.v, dt); c.r.addScaledVector(c.w, dt); sc.setScalar(c.s);
        m4.compose(c.p, q.setFromEuler(e.set(c.r.x, c.r.y, c.r.z)), sc); im.setMatrixAt(i, m4); });
      im.instanceMatrix.needsUpdate = true; mat.opacity = 0.85*Math.max(0, 1 - f.t/f.life);
    }, dispose:()=>{ mat.dispose(); im.dispose(); } });
  }
  _beam(pos, color){
    const c = new THREE.Color(color).multiplyScalar(2.5);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.6,0.6,20,24,1,true), new THREE.MeshBasicMaterial({ color:c, transparent:true, opacity:0.0, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending }));
    m.position.set(pos.x, 10, pos.z); this.scene.add(m);
    this.fx.push({ obj:m, t:0, life:1.4, update:f=>{ const u=f.t/f.life; m.material.opacity = Math.sin(u*Math.PI)*0.6; m.scale.set(1-u*0.6,1,1-u*0.6); }, dispose:()=>{ m.geometry.dispose(); m.material.dispose(); } });
  }
  _sparkle(pos, color, n=8, life=0.7){
    if(!this._sparkGeo) this._sparkGeo = new THREE.SphereGeometry(0.06, 6, 4);
    const mat = new THREE.MeshBasicMaterial({ color:new THREE.Color(color).multiplyScalar(2.5), transparent:true });
    for(let i=0;i<n;i++){
      const m = new THREE.Mesh(this._sparkGeo, mat); m.position.set(pos.x, (pos.y||0)+0.5, pos.z); this.scene.add(m);
      const v = V((Math.random()-0.5)*3.5, 2+Math.random()*3, (Math.random()-0.5)*3.5);
      this.fx.push({ obj:m, t:0, life:life*(0.6+Math.random()*0.6), update:(f,dt)=>{ v.y-=9*dt; m.position.addScaledVector(v,dt); mat.opacity = Math.max(0,1-f.t/f.life); } });
    }
  }
}
