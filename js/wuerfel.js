// Würfeln auf dem Spielbrett: still liegen, hochwerfen, Ergebnis zeigen, dazu eine eigene Feier beim Pasch.
// Läuft als eigene kleine Szene über dem Brett (zweiter Durchgang im Composer, siehe main.js), damit weder Berge noch Nebel stören.
import * as THREE from 'three';
import { WUERFEL, FORMEN, baueWuerfel } from './wuerfel-modell.js';
import { berechneWurf } from './wuerfel-physik.js';
import { STOESSE, tellerStoff, tellerGrund, spiegelbild, Schweif, saeule } from './wuerfel-effekte.js';

const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const TELLER = 5.2;                         // Radius des Wurftellers
const SCHWUNG = .30;                        // Sekunden vom Abheben bis zum freien Flug
const GIPFEL = .46;                         // so lange nach dem Abwurf sind die Würfel ganz oben
/** Tempo des Wurfs: zügig hoch, oben kurz schweben wie in Zeitlupe, dann mit Wucht herunter */
const tempo = f=>1.22-.74*Math.exp(-(((f-GIPFEL)/.17)**2));
const LAUT = 0.16;                          // Gesamtlautstärke der Würfelgeräusche
const glatt = x=>{ x = Math.min(1,Math.max(0,x)); return x*x*(3-2*x); };
const raus = x=>1-(1-Math.min(1,Math.max(0,x)))**3;
const feder = x=>x<=0 ? 0 : x>=1 ? 1 : 1+2.2*(x-1)**3+1.2*(x-1)**2;
const GLUT = [new THREE.Color(1,.30,.03), new THREE.Color(1,.52,.07)];
const PASCH = ['','Schlangenaugen!','Doppel-Zwei','Doppel-Drei','Doppel-Vier','Doppel-Fünf','Sechser-Pasch!'];

/** Welche Würfel zu welcher Spielregel gehören */
export function wurfArt(regel){ return regel==='2d6' ? { anzahl:2, seiten:6 } : regel==='d10' ? { anzahl:1, seiten:10 } : { anzahl:1, seiten:6 }; }
export function zufallsWurf(regel){ const { anzahl, seiten } = wurfArt(regel); return Array.from({ length:anzahl }, ()=>1+Math.floor(Math.random()*seiten)); }

// ---------- Funkenbilder: Spark, Stern, Gespenst, Glut (je Welt eines) und ein weicher Lichtpunkt ----------
function funkenBild(){
  const N = 128, c = document.createElement('canvas'); c.width = N*5; c.height = N; const g = c.getContext('2d');
  const an = (i,f)=>{ g.save(); g.translate(i*N+N/2, N/2); f(); g.restore(); };
  an(0,()=>{ g.fillStyle = '#b9b9b9'; g.beginPath(); g.arc(0,0,50,0,7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(0,0,41,0,7); g.fill(); g.fillStyle = '#c4c4c4'; g.beginPath(); for(let i=0;i<8;i++){ const a = -Math.PI/2+i*Math.PI/4, r = i%2?9:34; g.lineTo(Math.cos(a)*r,Math.sin(a)*r); } g.fill(); });
  an(1,()=>{ g.fillStyle = '#fff'; g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#fff'; g.beginPath(); for(let i=0;i<10;i++){ const a = -Math.PI/2+i*Math.PI/5, r = i%2?21:46; g.lineTo(Math.cos(a)*r,Math.sin(a)*r); } g.closePath(); g.fill(); g.stroke(); });
  an(2,()=>{ g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-34,46); g.lineTo(-34,-12); g.arc(0,-12,34,Math.PI,0); g.lineTo(34,46); g.lineTo(22,33); g.lineTo(11,46); g.lineTo(0,33); g.lineTo(-11,46); g.lineTo(-22,33); g.fill(); g.globalCompositeOperation = 'destination-out'; for(const x of [-12,12]){ g.beginPath(); g.ellipse(x,-12,7,10,0,0,7); g.fill(); } });
  an(3,()=>{ for(const [k,f] of [[1,'#8f7f70'],[.62,'#fff']]){ g.save(); g.translate(0,48); g.scale(k,k); g.translate(0,-48); g.fillStyle = f; g.beginPath(); g.moveTo(8,-56); g.bezierCurveTo(4,-26,38,-14,36,18); g.bezierCurveTo(32,54,-32,54,-36,18); g.bezierCurveTo(-37,2,-28,-10,-22,-20); g.bezierCurveTo(-20,-8,-14,-4,-9,-4); g.bezierCurveTo(-14,-26,-6,-44,8,-56); g.fill(); g.restore(); } });
  an(4,()=>{ const r = g.createRadialGradient(0,0,0,0,0,62); r.addColorStop(0,'#fff'); r.addColorStop(.3,'rgba(255,255,255,.5)'); r.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-64,-64,128,128); });
  const t = new THREE.CanvasTexture(c); return t;
}
class Funken {
  constructor(max=620){
    this.max = max; this.l = []; this.menge = 1;
    const g = this.geo = new THREE.BufferGeometry(), a = (n,s)=>{ const b = new THREE.BufferAttribute(new Float32Array(max*s),s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n,b); return b.array; };
    this.p = a('position',3); this.f = a('farbe',4); this.d = a('daten',4);      // Größe, Drehung, Bild, Kippung
    this.obj = new THREE.Points(g, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ bild:{ value:funkenBild() }, hoehe:{ value:800 } },
      vertexShader:`attribute vec4 farbe,daten; varying vec4 vF,vD; uniform float hoehe;
        void main(){ vF=farbe; vD=daten; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=daten.x*hoehe*projectionMatrix[1][1]/gl_Position.w; }`,
      fragmentShader:`uniform sampler2D bild; varying vec4 vF,vD;
        void main(){ vec2 u=gl_PointCoord-.5; float c=cos(vD.y),s=sin(vD.y); u=mat2(c,-s,s,c)*u; u.x/=max(.12,abs(vD.w)); if(abs(u.x)>.49||abs(u.y)>.49) discard;
          vec4 t=texture2D(bild, vec2((vD.z+u.x+.5)/5., .5-u.y)); if(t.a*vF.a<.01) discard; gl_FragColor=vec4(vF.rgb*t.rgb, t.a*vF.a); }` }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 20;
  }
  neu(o){ if(this.l.length<this.max) this.l.push({ t:0, zug:.6, fall:0, dreh:0, w:Math.random()*6.3, kipp:0, ...o }); }
  leer(){ this.l.length = 0; this.geo.setDrawRange(0,0); }
  update(dt){
    let n = 0; const b = [];
    for(const o of this.l){ o.t += dt; if(o.t>=o.dauer) continue; b.push(o);
      o.v.multiplyScalar(Math.exp(-o.zug*dt)); o.v.y -= o.fall*dt; o.p.addScaledVector(o.v,dt); o.w += o.dreh*dt;
      const k = o.t/o.dauer, al = Math.min(1,k*12)*(1-glatt((k-.55)/.45));
      this.p.set([o.p.x,o.p.y,o.p.z],n*3); this.f.set([o.f.r,o.f.g,o.f.b,al*(o.a??1)],n*4); this.d.set([o.g*(o.bild===4 ? 1-k*.6 : 1),o.w,o.bild,o.kipp ? Math.cos(o.t*o.kipp) : 1],n*4); n++; }
    this.l = b; this.geo.setDrawRange(0,n); for(const a of ['position','farbe','daten']) this.geo.attributes[a].needsUpdate = true;
  }
}

// ---------- Geräusche ----------
class Klang {
  constructor(laut){ this.laut = laut; }
  get c(){ if(!this.ctx){ try{ this.ctx = new (window.AudioContext||window.webkitAudioContext)(); const n = this.ctx.sampleRate*.4, b = this.rausch = this.ctx.createBuffer(1,n,this.ctx.sampleRate), d = b.getChannelData(0); for(let i=0;i<n;i++) d[i] = Math.random()*2-1; }catch(e){ return null; } } if(this.ctx.state==='suspended') this.ctx.resume(); return this.ctx; }
  _raus(v,dauer,t){ const g = this.ctx.createGain(); g.gain.setValueAtTime(Math.max(.0002,v*LAUT*this.laut()),t); g.gain.exponentialRampToValueAtTime(.0001,t+dauer); g.connect(this.ctx.destination); return g; }
  ton(f,dauer,v=.6,art='sine',ab=0,zu=1){ const c = this.c; if(!c || !this.laut()) return; const t = c.currentTime+ab, o = c.createOscillator(); o.type = art; o.frequency.setValueAtTime(f,t); if(zu!==1) o.frequency.exponentialRampToValueAtTime(f*zu,t+dauer); o.connect(this._raus(v,dauer,t)); o.start(t); o.stop(t+dauer); }
  zisch(f,dauer,v=.6,q=1,ab=0,zu=1){ const c = this.c; if(!c || !this.laut()) return; const t = c.currentTime+ab, s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = this.rausch; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f,t); if(zu!==1) b.frequency.exponentialRampToValueAtTime(f*zu,t+dauer); s.connect(b).connect(this._raus(v,dauer,t)); s.start(t,Math.random()*.3); s.stop(t+dauer); }
  klack(s){ this.zisch(1500+Math.random()*900,.05+.03*s,.35+1.1*s,1.6); this.ton(210+Math.random()*60,.09,.25+.7*s,'triangle',0,.6); }
  wurf(){ this.zisch(500,.32,.5,.8,0,3.4); }
  ergebnis(n, ab=0){ if(ab){ this.ton(660,.12,.3,'triangle'); this.ton(880,.12,.3,'triangle',.09); this.zisch(700,.24,.4,1,ab-.24,3); this.ton(110,.3,.9,'sine',ab,.4); }
    [0,4,7].forEach((h,i)=>this.ton(440*2**((h+Math.min(n,12)*.5)/12),.32,.42,'triangle',ab+i*.07)); }
  anlauf(d){ this.ton(150,d,.35,'sawtooth',0,4.6); this.zisch(400,d,.5,1.2,0,7); }
  knall(){ this.ton(120,.5,1.3,'sine',0,.3); this.zisch(900,.45,1.1,.5,0,.4); }
  fanfare(){ [[523,0],[659,.1],[784,.2],[1046,.3],[784,.46],[1046,.56]].forEach(([f,t],i)=>{ this.ton(f,i>2?.5:.2,.5,'triangle',t); this.ton(f*1.5,.18,.14,'square',t); }); }
  feuer(i){ this.zisch(1800+i*200,.3,.45,.7,0,.35); this.ton(700+i*110,.16,.3,'sine',0,1.6); }
}

// ---------- Bühne ----------
export class Wuerfelbuehne {
  constructor({ env, getVolume, renderer }){
    this.scene = new THREE.Scene(); this.scene.environment = env; this.scene.environmentIntensity = .9;
    this.camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
    this.renderer = renderer; this.klang = new Klang(getVolume);
    this.phase = null; this.funken = new Funken(); this.w = []; this.lager = {};
    const s = this.scene, sonne = new THREE.DirectionalLight('#fff0d8', 2.6), blau = new THREE.DirectionalLight('#9db4ff', 1.5);
    sonne.position.set(-6,14,7); sonne.castShadow = true; sonne.shadow.mapSize.set(1024,1024); Object.assign(sonne.shadow.camera,{ left:-7,right:7,top:7,bottom:-7,near:2,far:32 }); sonne.shadow.normalBias = .03; sonne.shadow.radius = 5;
    blau.position.set(7,4,-6); this.glanz = new THREE.PointLight('#fff', 0, 14, 1.6); this.glanz.position.set(0,3.2,2.5);
    s.add(sonne, blau, new THREE.HemisphereLight('#e9edff','#5b4a8c',1.1), this.glanz, this.funken.obj);
    // Abdunkeln des Bretts dahinter
    this.dunkel = new THREE.Mesh(new THREE.PlaneGeometry(2,2), new THREE.ShaderMaterial({ transparent:true, depthWrite:false, uniforms:{ a:{ value:0 } },
      vertexShader:'varying vec2 u; void main(){ u=position.xy; gl_Position=vec4(position.xy,.99999,1.); }', fragmentShader:'varying vec2 u; uniform float a; void main(){ gl_FragColor=vec4(.012,.012,.05, a*mix(.66,.42,smoothstep(.2,1.3,length(u)))); }' }));
    this.dunkel.frustumCulled = false; this.dunkel.renderOrder = -10; s.add(this.dunkel);
    // Wurfteller: dunkles Glas mit leuchtenden Ringen
    this.tisch = new THREE.Group(); s.add(this.tisch); this.teller = new THREE.Group(); this.tisch.add(this.teller);      // tisch federt als Ganzes, mit Würfeln
    this.schweife = [new Schweif(),new Schweif()]; this.saeulen = [saeule(),saeule()]; s.add(...this.schweife.map(x=>x.obj), ...this.saeulen);
    this.glas = new THREE.Mesh(new THREE.CircleGeometry(TELLER,96), tellerStoff(TELLER)); this.teller.add(tellerGrund(TELLER));
    this.glas.rotation.x = -Math.PI/2; this.teller.add(this.glas);
    this.schatten = new THREE.Mesh(new THREE.CircleGeometry(TELLER,64), new THREE.ShadowMaterial({ opacity:.55 })); this.schatten.rotation.x = -Math.PI/2; this.schatten.position.y = .005; this.schatten.receiveShadow = true; this.teller.add(this.schatten);
    this.rand = new THREE.Mesh(new THREE.TorusGeometry(TELLER+.06,.11,14,128), new THREE.MeshStandardMaterial({ metalness:.85, roughness:.22, emissiveIntensity:0 })); this.rand.rotation.x = Math.PI/2; this.rand.castShadow = true; this.teller.add(this.rand);
    // Pasch: Strahlenkranz und Druckwellen
    this.strahlen = new THREE.Mesh(new THREE.PlaneGeometry(22,22), new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:{ farbe:{ value:new THREE.Color() }, a:{ value:0 }, t:{ value:0 } },
      vertexShader:'varying vec2 u; void main(){ u=position.xy/11.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:'varying vec2 u; uniform vec3 farbe; uniform float a,t; void main(){ float r=length(u), w=atan(u.y,u.x); float s=smoothstep(.1,.75,.5+.5*sin(w*14.+t*1.3))*.7+smoothstep(.3,.9,.5+.5*sin(w*9.-t*.9))*.5; float f=(1.-smoothstep(.15,1.,r)); gl_FragColor=vec4(farbe*(s*f*.55+pow(max(0.,1.-r*1.7),3.)*.9)*a,1.); }' }));
    this.wellen = [0,1,2].map(()=>{ const m = new THREE.Mesh(new THREE.RingGeometry(.93,1,96), new THREE.MeshBasicMaterial({ transparent:true, opacity:0, depthWrite:false, blending:THREE.AdditiveBlending })); m.visible = false; s.add(m); return m; });
    s.add(this.strahlen); s.visible = true;
  }
  get aktiv(){ return !!this.phase; }

  /** Vorab bauen und Shader übersetzen, damit der erste Wurf nicht ruckelt */
  vorbereiten(art, regel){ if(this.gebaut===regel) return; const { anzahl, seiten } = wurfArt(regel); const l = this._hole(art,seiten,anzahl); if(this.fertigGebaut===art+regel) return; this.fertigGebaut = art+regel;
    const g = new THREE.Group(); l.filter(o=>!o.parent).forEach(o=>g.add(o,o.userData.spiegel)); this.renderer.compileAsync?.(g,this.camera,this.scene).catch(()=>{}); g.children.slice().forEach(o=>g.remove(o)); }
  /** Würfel aller vier Welten bauen und mit allen Effekten kurz einblenden (hinter der Blende, siehe aufwaermen in main.js) */
  zeigeAlles(regel){
    const { anzahl, seiten } = wurfArt(regel), da = [], alt = []; if(this.phase) return ()=>{};
    for(let art=0;art<WUERFEL.length;art++){ for(const o of this._hole(art,seiten,anzahl)) da.push(o, o.userData.spiegel); this.fertigGebaut = art+regel; }
    this.gebaut = regel; this.tisch.add(...da); this._kamera();
    this.scene.traverse(o=>{ if(!o.visible){ o.visible = true; alt.push(o); } });
    return ()=>{ this.tisch.remove(...da); alt.forEach(o=>o.visible = false); };
  }
  _hole(art, seiten, n){ const l = this.lager[art+'_'+seiten] ||= []; while(l.length<n){ const o = baueWuerfel(art,seiten); o.userData.spiegel = spiegelbild(o,TELLER); l.push(o); } return l.slice(0,n); }

  /**
   * Beginnt einen Wurf: die Würfel erscheinen und liegen still auf dem Teller, bis los() gerufen wird.
   * von: Bildschirmpunkt der Figur (−1…1), dort kommen die Würfel her. fertig(): am Ende gerufen
   */
  start({ werte, seiten=6, art=0, von={ x:0, y:0 }, sofort=false, onWurf, onErgebnis, onPasch, onKnall, onWeg, fertig }){
    if(this.phase) this.abbruch();
    const n = werte.length, form = FORMEN[seiten], W = WUERFEL[art];
    this.art = art; this.farbe = new THREE.Color(W.farbe); this.werte = werte; this.form = form; this.ruf = { onWurf, onErgebnis, onPasch, onKnall, onWeg, fertig };
    this.hand = n>1 ? [V(-1.7,3.1,.9),V(1.7,3.3,.9)] : [V(0,3.1,.9)];
    this.sim = berechneWurf(form, werte, this.hand, TELLER);
    this.pasch = n===2 && werte[0]===werte[1];
    this.w = this._hole(art,seiten,n).map((obj,i)=>{ this.tisch.add(obj); if(this.funken.menge>=1) this.tisch.add(obj.userData.spiegel); obj.scale.setScalar(.001); obj.position.set(this.hand[i].x,form.hoehe,this.hand[i].z); obj.quaternion.identity(); this.sim?.abheben(i,9,obj.position,obj.quaternion); return { obj }; });
    this.flug = -SCHWUNG; this.sofort = sofort; this.laden = 0; this.seite = Math.random()<.5 ? -1 : 1; this.feder = { x:0, y:0, z:0, vx:0, vy:0, vz:0 }; this.stoesse = Array.from({ length:STOESSE },()=>({ x:0, z:0, t:9, s:0 })); this.stossNr = 0; this.schweife.forEach(x=>x.leer()); this.saeulT = 9;
    { const U = this.glas.material.uniforms; U.art.value = art; U.zweit.value.copy(W.auge); this.rand.material.emissive.copy(this.farbe); this.saeulen.forEach(m=>m.material.uniforms.farbe.value.copy(this.farbe)); this.schweife.forEach(x=>{ x.obj.material.uniforms.farbe.value.copy(this.farbe); x.obj.material.uniforms.kern.value.copy(W.auge); }); }
    this.glas.material.uniforms.farbe.value.copy(this.farbe); this.strahlen.material.uniforms.farbe.value.copy(this.farbe); this.rand.material.color.copy(W.metall); this.glanz.color.copy(this.farbe); this.wellen.forEach(m=>{ m.visible = false; m.material.color.copy(this.farbe); });
    this.funken.leer(); this.von = von; this.gewollt = sofort; this.wackeln = 0; this.hub = 0; this.puls = 0; this.klangNr = 0; this.strahl = 0;
    this._phase('halten'); this._kamera();
  }
  los(){ this.gewollt = true; }
  abbruch(){ this.w.forEach(w=>this.tisch.remove(w.obj,w.obj.userData.spiegel)); this.schweife.forEach(x=>x.leer()); this.saeulen.forEach(m=>m.visible = false); this.tisch.position.set(0,0,0); this.tisch.rotation.set(0,0,0); this.w = []; this.funken.leer(); this.phase = null; this.wellen.forEach(m=>m.visible = false); }
  _phase(p){ this.phase = p; this.t = 0; this.schon = {}; }
  _einmal(k,f){ if(!this.schon[k]){ this.schon[k] = true; f(); } }

  _kamera(){
    const a = innerWidth/innerHeight, c = this.camera, r = this.wackeln;
    c.aspect = a; c.fov = 34; const fern = Math.max(1, 1.12/a);
    const h = glatt(this.hub);      // fliegen die Würfel hoch, geht die Kamera tiefer und weiter zurück, damit man die Höhe sieht
    const w = (this.seite||0)*.20*h, z = (12.6+7*h)*fern;      // leichter Schwenk zur Seite, damit der Flug räumlich wirkt
    c.position.set(Math.sin(w)*z+Math.sin(r*57)*r*.28, (13.2-2.4*h)*fern+Math.cos(r*43)*r*.28, Math.cos(w)*z); c.lookAt(0,.55+3.2*h,.35); c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.funken.obj.material.uniforms.hoehe.value = this.renderer.domElement.height*.5;
  }
  /** Punkt auf dem Bildschirm → Punkt in der Würfelszene, etwas unterhalb der Hand */
  _vonPunkt(out){ return out.set(this.von.x,this.von.y,.5).unproject(this.camera).sub(this.camera.position).normalize().multiplyScalar(16).add(this.camera.position); }
  /** Drehung, bei der die gewürfelte Seite genau zur Kamera schaut (möglichst wenig Drehung) */
  _zeigeDrehung(i){
    const { n, auf } = this.form.flaechen[this.werte[i]-1], z = V(0,0,1).applyQuaternion(this.camera.quaternion), y = V(0,1,0).applyQuaternion(this.camera.quaternion);
    const basis = (n,a)=>new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(a,n),a,n));
    const ziel = basis(z,y).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.30, this.w.length>1 ? (i ? -.36 : .36) : -.36, 0))), lokal = basis(n,auf).invert();
    let best = null;
    for(let k=0;k<(this.form.seiten===6?4:1);k++){ const q = ziel.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0,0,1),k*Math.PI/2)).multiply(lokal), d = Math.abs(q.dot(this.w[i].obj.quaternion)); if(!best || (d>best.d+.001 && this.werte[i]!==1)) best = { d, q }; }
    return best.q;
  }
  _platz(i){ return this.w.length>1 ? V(i ? 1.8 : -1.8, 3.9, 1.9) : V(0,3.9,1.9); }

  /** Funken der jeweiligen Welt */
  _spritz(p, n, kraft, { hoch=0, gross=.42, dauer=1.4, streu=0 }={}){
    n = Math.round(n*this.funken.menge);
    const W = WUERFEL[this.art], bild = this.art;
    for(let i=0;i<n;i++){ const punkt = i%3===0, r = V().randomDirection();
      this.funken.neu({ p:p.clone().addScaledVector(r,streu*Math.random()), v:r.multiplyScalar(kraft*(.35+Math.random()*.75)).add(V(0,hoch,0)), dauer:dauer*(.6+Math.random()*.7),
        f:(punkt ? (this.art===3 ? GLUT[1] : W.auge) : this.art===3 ? GLUT[i%2] : i%2 ? W.hell : W.metall).clone().multiplyScalar(punkt ? 1.5 : 1.15), g:punkt ? .34 : gross*(.55+Math.random()*.6), bild:punkt ? 4 : bild,
        fall:[9,3.2,-1.2,-2.4][bild], zug:[.7,1.5,2,1.6][bild], dreh:bild>1 ? 0 : (Math.random()-.5)*6, kipp:bild===0 ? 5+Math.random()*7 : 0, ...(bild>1 && !punkt ? { w:(Math.random()-.5)*.5 } : {}) }); }
  }
  /** Aufprall: Stoßwelle im Teller, Funken flach nach außen, der Teller federt nach */
  _aufprall(p, s){
    const o = this.stoesse[this.stossNr++%STOESSE]; o.x = p.x; o.z = p.z; o.t = 0; o.s = s;
    const f = this.feder; f.vx += p.z*.15*s; f.vz -= p.x*.15*s; f.vy -= 1.1*s;
    if(s<.3) return;
    const W = WUERFEL[this.art], n = Math.round(26*s*this.funken.menge);
    for(let i=0;i<n;i++){ const a = i/n*6.283+Math.random()*.5, v = (3+Math.random()*4.5)*s, bunt = i%4===0;
      this.funken.neu({ p:V(p.x+Math.cos(a)*.8,.15,p.z+Math.sin(a)*.8), v:V(Math.cos(a)*v,(.8+Math.random()*2.6)*s,Math.sin(a)*v), dauer:.35+Math.random()*.45, f:(i%2 ? this.farbe : this.art===3 ? GLUT[1] : W.auge).clone().multiplyScalar(1.3), g:bunt ? .34 : .20+Math.random()*.12, bild:bunt ? this.art : 4, fall:bunt ? [9,4,-1,-2][this.art] : 5, zug:2.2, kipp:bunt && this.art===0 ? 9 : 0 }); }
  }
  _welle(i, p, t, gross=7){ const m = this.wellen[i]; m.visible = t>0 && t<1; if(!m.visible) return; m.position.copy(p); m.quaternion.copy(this.camera.quaternion); m.scale.setScalar(.3+raus(t)*gross); m.material.opacity = (1-t)**2*.55; }

  update(dt, zeit){
    if(!this.phase) return;
    this.t += dt;
    if(this.phase==='ausholen' || this.phase==='wurf'){ this.flug += dt*tempo(this.flug); if(this.phase==='ausholen' && this.flug>=0) this._phase('wurf'); }
    { const f = this.feder; for(let i=0;i<2;i++){ const h = dt/2; for(const a of ['x','y','z']){ f['v'+a] += (-190*f[a]-13*f['v'+a])*h; f[a] += f['v'+a]*h; } } this.tisch.rotation.set(f.x,0,f.z); this.tisch.position.y = f.y; }
    const t = this.t;
    this.wackeln = Math.max(0,this.wackeln-dt*1.6); this.puls = Math.max(0,this.puls-dt*1.5); this.glanz.intensity = Math.max(0,this.glanz.intensity-dt*160);
    this._kamera();
    const U = this.glas.material.uniforms; U.t.value = zeit; U.puls.value = this.puls; if(this.phase!=='halten') this.laden *= Math.exp(-dt*3); U.laden.value = this.laden; this.rand.material.emissiveIntensity = Math.min(1.4,this.laden*.45+this.puls*.7);
    const p = V(), q = new THREE.Quaternion(), e = new THREE.Euler();

    if(this.phase==='halten'){
      // Teller und Würfel erscheinen, danach liegen die Würfel völlig still, bis losgelassen wird
      this.teller.scale.setScalar(Math.max(.001,feder(t/.42))); this.teller.rotation.y = (1-raus(t/.5))*-1.6; this.dunkel.material.uniforms.a.value = glatt(t/.3);
      this.w.forEach(w=>w.obj.scale.setScalar(Math.max(.001,raus((t-.12)/.3))));
      // Nur der Teller lädt sich auf, die Würfel rühren sich nicht
      this.laden = Math.min(1,this.laden+dt*(t>.45 ? .9 : 0));
      if(t>.45 && Math.random()<dt*22*this.laden){ const a = Math.random()*6.28, r = 2.2+Math.random()*2.4; this.funken.neu({ p:V(Math.cos(a)*r,.05,Math.sin(a)*r), v:V(-Math.cos(a)*.5,1.1+Math.random(),-Math.sin(a)*.5), dauer:.9, f:this.farbe.clone().multiplyScalar(1.2), g:.16, bild:4, zug:.4 }); }
      if(this.gewollt && t>(this.sofort ? .75 : .9)){ this._phase('ausholen'); this.ruf.onWurf?.(); this.klang.wurf(); this.klang.ton(90,.28,.8,'sine',0,.5); this.saeulT = 0; this.puls = 1; this.glanz.intensity = 60; this.feder.vy -= 2.2;
        this.w.forEach(w=>this._aufprall(w.obj.position,.45+.25*this.laden)); }
    }
    else if(this.phase==='ausholen'){      // vom Teller abheben, gleichmäßig schneller werden
      this.hub = Math.min(1,this.hub+dt*1.6);
      if(this.sim) this.w.forEach((w,i)=>this.sim.abheben(i, -this.flug, w.obj.position, w.obj.quaternion));
    }
    else if(this.phase==='wurf'){
      const S = this.sim, dauer = S ? S.dauer : .4, f = this.flug, oben = Math.max(...this.w.map(w=>w.obj.position.y));
      const hub = f<.45 || oben>4.5 ? 1 : 0; this.hub += (hub-this.hub)*(1-Math.exp(-dt*(hub ? 7 : 5)));
      this.w.forEach((w,i)=>{
        if(S){ S.lage(i,f,p,q); w.obj.position.copy(p); w.obj.quaternion.copy(q); }      // S fehlt nur, wenn kein Wurf zur Ruhe kam: dann direkt zeigen
        if(f<dauer*.6 && Math.random()<dt*34) this._spritz(w.obj.position,1,.7,{ gross:.26, dauer:.7, streu:.8 }); });
      while(S && this.klangNr<S.toene.length && S.toene[this.klangNr].t<=f){ const a = S.toene[this.klangNr++]; this.klang.klack(a.s);
        if(a.paar && a.p.y>3.5){ this._spritz(a.p,26,6,{ gross:.34, dauer:.8 }); this.glanz.intensity = 90; this.klang.ton(1250,.18,.5,'triangle',0,1.3); this.wackeln = Math.max(this.wackeln,.12); }      // Zusammenstoß in der Luft
        else if(!a.paar){ this._aufprall(a.p,a.s); if(a.s>.45) this.wackeln = Math.max(this.wackeln,a.s*.2); if(a.s>.8) this._einmal('wucht'+Math.round(a.t*5),()=>this.klang.ton(82,.3,1.1,'sine',0,.45)); } }
      if(f>dauer+.1){ this.w.forEach((w,i)=>{ w.pAb = w.obj.position.clone(); w.qAb = w.obj.quaternion.clone(); w.qZiel = this._zeigeDrehung(i); });
        // Liegt der linke Würfel rechts, tauschen die Plätze, damit sich die Wege nicht kreuzen
        if(this.w.length>1 && this.w[0].pAb.x>this.w[1].pAb.x){ this.w.reverse(); this.werte = [...this.werte].reverse(); this.w.forEach((w,i)=>w.qZiel = this._zeigeDrehung(i)); }
        this._phase('zeigen'); }
    }
    else if(this.phase==='zeigen'){
      this.hub *= Math.exp(-dt*8);
      const zwei = this.w.length>1 && !this.pasch, voll = this.w.length===1 && this.werte[0]===this.form.seiten, hoch = V(0,1,0).applyQuaternion(this.camera.quaternion);      // höchste Zahl: extra Jubel
      this.w.forEach((w,i)=>{ const k = glatt(t/.5), z = this._platz(i); w.obj.position.lerpVectors(w.pAb,z,k); w.obj.position.y += Math.sin(k*Math.PI)*.7; w.obj.quaternion.slerpQuaternions(w.qAb,w.qZiel,k).premultiply(q.setFromAxisAngle(hoch,k*Math.PI*2*(i ? 1 : -1)));
        w.obj.scale.setScalar((this.form.seiten===10 ? 1+.25*k : 1)+.18*Math.sin(Math.min(1,Math.max(0,(t-.42)/.3))*Math.PI)); this._schweben(w,i,t); });
      if(t>.44) this._einmal('da',()=>{ this.w.forEach(w=>this._spritz(w.obj.position,voll ? 60 : 16,voll ? 9 : 5.5,{ gross:.38, dauer:voll ? 1.3 : .9 })); if(voll){ this.strahl = 1.3; this.klang.fanfare(); } this.klang.ergebnis(this.werte.reduce((a,b)=>a+b), zwei ? .42 : 0); this.puls = 1; this.glanz.intensity = 40; if(!this.pasch) this.ruf.onErgebnis?.(this.werte, voll, this.w.map((w,i)=>{ const s = this._platz(i).project(this.camera); return { x:s.x, y:s.y }; })); });
      if(zwei && t>.88) this._einmal('summe',()=>{ this.puls = 1; this.glanz.intensity = 60; this.wackeln = Math.max(this.wackeln,.1); });      // die beiden Zahlen werden zur Summe
      if(voll && t>.44) this.strahl += (.45-this.strahl)*Math.min(1,dt*4);
      this.w.forEach((w,i)=>this._welle(i,w.obj.position,(t-.44)/.5,2.6));
      if(t>(this.pasch ? .85 : (voll ? 2.3 : this.sofort ? 1.6 : 1.9)+(zwei ? .4 : 0))) this._phase(this.pasch ? 'pasch' : 'weg');
    }
    else if(this.phase==='pasch') this._pasch(t, dt, zeit);
    else if(this.phase==='weg'){
      const k = glatt(t/.42), ziel = this._vonPunkt(V()); this._einmal('weg',()=>this.ruf.onWeg?.());
      this.w.forEach((w,i)=>{ w.pEnde ||= w.obj.position.clone(); p.lerpVectors(w.pEnde,ziel,k*k); p.y += Math.sin(k*Math.PI)*1.1; w.obj.position.copy(p); w.obj.scale.setScalar(Math.max(.001,(this.form.seiten===10 ? 1.25 : 1)*(1-k*.93))); w.obj.rotateY(dt*(4+k*14)); });
      this.teller.scale.setScalar(Math.max(.001,1-glatt((t-.05)/.35))); this.dunkel.material.uniforms.a.value = 1-glatt(t/.45); this.strahl *= Math.exp(-dt*12);
      if(t>.42) this._einmal('an',()=>{ this.w.forEach(w=>w.obj.visible = false); this._spritz(ziel,16,3,{ gross:.3, dauer:.6 }); this.klang.ton(988,.14,.35,'triangle'); this.ruf.fertig?.(); });
      if(t>1.05){ this.w.forEach(w=>{ w.obj.visible = true; w.pEnde = null; }); this.abbruch(); return; }
    }
    this.strahlen.visible = this.strahl>.01; const s = this.strahlen.material.uniforms; s.a.value = this.strahl; s.t.value = zeit; this.strahlen.position.set(0,3,1).addScaledVector(V(0,0,-1).applyQuaternion(this.camera.quaternion),3); this.strahlen.quaternion.copy(this.camera.quaternion);
    // Schweife, Säulen, Stoßwellen, Schatten und Spiegelbild folgen den Würfeln
    const fliegt = this.phase==='ausholen' || (this.phase==='wurf' && this.flug<1.15) || (this.phase==='zeigen' && t<.5) || (this.phase==='weg' && t<.42) || (this.phase==='pasch' && t<.95);
    this.schweife.forEach((x,i)=>{ const w = this.w[i]; x.update(dt, w && fliegt ? w.obj.position : null, this.camera); });
    this.saeulT += dt; this.saeulen.forEach((m,i)=>{ const k = this.saeulT/.5; m.visible = k<1 && !!this.w[i]; if(m.visible){ if(k<.1) m.position.set(this.w[i].obj.position.x,0,this.w[i].obj.position.z); m.scale.set(1+k*.35,.35+raus(k)*.9,1+k*.35); m.material.uniforms.a.value = (1-k)**2*1.5; } });
    this.stoesse.forEach((o,i)=>{ o.t += dt; U.stoss.value[i].set(o.x,o.z,o.t,o.s); });
    [0,1].forEach(i=>{ const w = this.w[i]; if(w) U.wf.value[i].set(w.obj.position.x,w.obj.position.z,w.obj.position.y-this.form.hoehe,w.obj.visible ? Math.min(1,w.obj.scale.x) : 0); else U.wf.value[i].w = 0; });
    this.w.forEach(w=>w.obj.userData.spiegel.userData.folge(w.obj, this.phase!=='weg' && this.teller.scale.x>.985));
    this.funken.update(dt);
  }
  _schweben(w,i,t){ const a = glatt((t-.4)/.4); w.obj.position.y += Math.sin(t*2.6+i*1.4)*.07*a; }

  /** Pasch: Die Zwillinge umkreisen sich, krachen zusammen und feiern mit so vielen Feuerwerken, wie Augen gefallen sind */
  _pasch(t, dt, zeit){
    const KNALL = .95, mitte = V(0,3.9,1.9), hoch = V(0,1,0).applyQuaternion(this.camera.quaternion), rechts = V(1,0,0), q = new THREE.Quaternion(), v = V(0,0,1).applyQuaternion(this.camera.quaternion), wert = this.werte[0];
    if(t<KNALL){
      this._einmal('an',()=>{ this.klang.anlauf(KNALL); this.ruf.onPasch?.(this.werte); });
      const k = t/KNALL, w0 = 13*k*k*k, r = 1.75*(1+.45*Math.sin(Math.min(1,k*1.5)*Math.PI))*(1-k**5)+.02;
      this.w.forEach((w,i)=>{ const a = w0+(i ? 0 : Math.PI); w.obj.position.copy(mitte).addScaledVector(rechts,Math.cos(a)*r*(1+.2*k)).addScaledVector(hoch,Math.sin(a)*r);
        w.obj.quaternion.copy(q.setFromAxisAngle(v,w0*1.4)).multiply(w.qZiel); w.obj.scale.setScalar(1-.28*k*k);
        if(Math.random()<dt*(30+90*k)) this._spritz(w.obj.position,1,1.1,{ gross:.3, dauer:.55, streu:.6 }); });
      this.strahl = k*k*.35; this.wackeln = Math.max(this.wackeln,k*k*.12);
      return;
    }
    this._einmal('knall',()=>{ this._spritz(mitte,130,13,{ hoch:1.5, gross:.5, dauer:1.5 }); this.klang.knall(); this.klang.fanfare(); this.wackeln = .85; this.puls = 1; this.glanz.intensity = 190; this.strahl = 2.1; this.ruf.onKnall?.(this.werte, PASCH[wert]); });
    const n = t-KNALL;
    this.strahl += (.62-this.strahl)*Math.min(1,dt*5);
    this._welle(0,mitte,n/.6,8); this._welle(1,mitte,(n-.12)/.7,6); this._welle(2,mitte,(n-.26)/.7,4);
    // Die Würfel springen auseinander, drehen sich einmal um sich selbst und wippen im Takt
    this.w.forEach((w,i)=>{ const k = feder(n/.5), z = this._platz(i), dreh = (1-raus(n/.75))*Math.PI*4*(i ? 1 : -1), takt = Math.abs(Math.sin(Math.max(0,n-.6)*5.2))*.32*glatt((n-.6)/.2);
      w.obj.position.lerpVectors(mitte,z,k); w.obj.position.addScaledVector(hoch,takt); w.obj.quaternion.copy(q.setFromAxisAngle(hoch,dreh)).multiply(w.qZiel); q.setFromAxisAngle(v,Math.sin(n*5.2)*.10*(i ? 1 : -1)); w.obj.quaternion.premultiply(q); w.obj.scale.setScalar(.72+.36*k); });
    for(let i=0;i<wert;i++) if(n>.45+i*.17) this._einmal('f'+i,()=>{ const a = i*2.4+.6; this._spritz(mitte.clone().addScaledVector(rechts,Math.cos(a)*4.6).addScaledVector(hoch,1.5+Math.sin(a)*2.2),34,5.5,{ gross:.36, dauer:1.1 }); this.klang.feuer(i); });
    if(n>1.95+wert*.1){ this.wellen.forEach(m=>m.visible = false); this._phase('weg'); }
  }
}
