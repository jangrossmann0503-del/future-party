// Kulisse für „Treppenlauf“: Neustadt bei Nacht. Himmel mit Mond, Orbitalring und Polarlicht, Neon-Türme im Dunst,
// Flugverkehr, Suchscheinwerfer und Feuerwerk. Alles rechnet die Grafikkarte, pro Bild nur rund ein Dutzend Zeichenaufrufe.
//   const n = buildNacht(scene);  n.group.position.set(…);  n.update(t, dt, farbeA, farbeB);  n.feuerwerk(x,y,z,farbe);
import * as THREE from 'three';

let saat = 11; const zuf = ()=>{ saat = saat+0x6D2B79F5|0; let t = Math.imul(saat^saat>>>15,1|saat); t = t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const R = (a,b)=>a+(b-a)*zuf();
const DUNST = new THREE.Color('#4a1f7a');
const RAUSCHEN = `float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y); }`;

function himmel(u){
  const m = new THREE.Mesh(new THREE.SphereGeometry(1500,48,32), new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false, fog:false, uniforms:u,
    vertexShader:`varying vec3 vD; void main(){ vD=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader:`varying vec3 vD; uniform float uT; uniform vec3 uA,uB; ${RAUSCHEN}
      void main(){ vec3 d=normalize(vD); float h=d.y, a=atan(d.x,-d.z);
        vec3 c=mix(vec3(.42,.075,.40),vec3(.10,.045,.30),smoothstep(-.02,.13,h)); c=mix(c,vec3(.014,.022,.11),smoothstep(.10,.42,h)); c=mix(c,vec3(.12,.03,.22),smoothstep(0.,-.3,h));
        vec2 g=vec2(a*170.,h*170.), gi=floor(g); float r=h21(gi); c+=step(.985,r)*smoothstep(.42,.05,length(fract(g)-.5))*smoothstep(.03,.2,h)*(.5+.5*sin(uT*(1.+r*3.)+r*90.))*vec3(.8,.9,1.1);
        // Polarlicht: zwei wehende Vorhänge in den Farben der Etage
        for(int i=0;i<2;i++){ float f=float(i), w=ns(vec2(a*2.6+f*7.+uT*.05,uT*.06+f))*.13+ns(vec2(a*7.-uT*.08,f*3.))*.03, b=h-.055-f*.05-w, st=.55+.45*ns(vec2(a*42.+f*9.,uT*.35));
          c+=mix(uA,uB,f)*exp(-max(b,0.)*13.)*smoothstep(-.014,.012,b)*st*(.22-f*.07)*smoothstep(0.,.5,ns(vec2(a*1.7+3.*f,uT*.03))); }
        // Mond mit Orbitalring
        vec3 md=normalize(vec3(.47,.075,-1.)), mx=normalize(cross(md,vec3(0,1,0))), my=cross(mx,md); vec2 q=vec2(dot(d,mx),dot(d,my))/.098; float l=length(q), vorn=step(0.,dot(d,md));
        if(vorn>.5 && l<3.2){ float sch=smoothstep(1.,.975,l); vec3 n=vec3(q,sqrt(max(0.,1.-l*l))); float licht=clamp(dot(n,normalize(vec3(-.55,.35,.65))),0.,1.), kr=ns(q*3.1+4.)*.6+ns(q*8.)*.3+ns(q*19.)*.1;
          vec3 mc=mix(vec3(.36,.30,.62),vec3(1.05,.95,1.12),smoothstep(.25,.7,kr))*(.10+licht*1.05); c=mix(c,mc,sch); c+=vec3(.55,.42,1.)*exp(-max(l-1.,0.)*3.6)*.32*(1.-sch);
          vec2 e=mat2(.94,-.34,.34,.94)*q; float k=length(vec2(e.x,e.y*4.6)), ring=smoothstep(.10,.03,abs(k-1.62))+smoothstep(.05,.015,abs(k-1.82))*.6, hin=(e.y>0. && l<1.) ? 0. : 1.; float an=atan(e.y*4.6,e.x);
          c+=ring*hin*mix(uA,vec3(1.),.35)*(.35+.45*step(.72,fract(an*7.+uT*.12))); }
        gl_FragColor=vec4(c,1.); }` })); m.renderOrder = -10; m.frustumCulled = false; return m;
}

function tuerme(u){
  const box = new THREE.BoxGeometry(1,1,1), acht = new THREE.CylinderGeometry(0.54,0.54,1,8), rund = new THREE.CylinderGeometry(0.5,0.5,1,24), listen = [[],[],[]];
  for(let i=0;i<420;i++){
    const w = R(-Math.PI*0.9,Math.PI*0.9), d = 118+Math.pow(zuf(),1.25)*520, x = Math.sin(w)*d, z = -Math.cos(w)*d, nah = 1-THREE.MathUtils.smoothstep(d,118,300);
    let oben = nah>0.4 ? R(-25,46) : R(10,92); if(zuf()<0.09 && d>210) oben += R(50,130); const b = R(11,22)*(d>300 ? 1.5 : 1), t = zuf()<0.6 ? 0 : zuf()<0.5 ? 1 : 2, dr = R(0,Math.PI), s = zuf(), f = zuf();
    const teil = (br,o,un)=>listen[t].push({ x, z, b:br, o, un, dr, s, f }); teil(b,oben,-190); if(zuf()<0.65){ const h = R(6,18); teil(b*0.68,oben+h,oben); if(zuf()<0.4) teil(b*0.12,oben+h+R(8,24),oben+h); }
  }
  const mat = new THREE.ShaderMaterial({ uniforms:u, vertexShader:`attribute vec4 aS; varying vec3 vP,vN,vW; varying vec4 vS; varying float vAb; void main(){ vP=position; vS=aS; vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*(normal/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)))); vec4 m=modelViewMatrix*w; vAb=-m.z; gl_Position=projectionMatrix*m; }`,
    fragmentShader:`varying vec3 vP,vN,vW; varying vec4 vS; varying float vAb; uniform float uT; uniform vec3 uA,uB,uDunst; ${RAUSCHEN}
      void main(){ float seite=1.-step(.6,abs(vN.y)); vec3 n=normalize(vN); vec3 c=mix(vec3(.030,.030,.11),vec3(.075,.045,.17),vS.y)*(.7+.9*max(0.,dot(n,normalize(vec3(.45,.35,-.8))))+.5*max(0.,dot(n,normalize(vec3(-.6,.2,.7)))));
        vec3 fa=vS.y<.34 ? vec3(.10,.72,1.) : vS.y<.6 ? vec3(1.,.16,.55) : vS.y<.82 ? vec3(.52,.24,1.) : vec3(1.,.50,.12);
        float um=abs(n.x)>abs(n.z) ? vW.z : vW.x, ab=vS.z-vW.y, art=vS.x;   // ab: Meter unter der Dachkante
        vec2 z=vec2(um/7.5+vS.x*9.,vW.y/5.4), fz=fract(z), id=floor(z); float fw=fwidth(vW.y)/5.4, weich=smoothstep(.34,.10,fw), an=step(.46,h21(id+vS.x*57.)), l=smoothstep(.36,.44,fz.y)*smoothstep(.68,.60,fz.y)*step(.05,fz.x)*step(fz.x,.35+.6*h21(id.yx+vS.y*31.));
        float band=mix(.13,l*an,weich);
        if(art>.90){ float sp=floor(um/2.2), ho=ns(vec2(sp*3.7+vS.y*50.,uT*.7))*34.; band=step(ab,40.)*step(40.-ab,ho)*step(.18,fract(um/2.2))*mix(.6,step(.3,fract(vW.y/2.)),weich)*.8; }   // Medienfassade als Equalizer
        else if(art<.16) band=band*.35+smoothstep(.40,.47,fract(um/7.))*smoothstep(.60,.53,fract(um/7.))*(.35+.65*smoothstep(.0,.25,fract(vW.y*.012-uT*.13+vS.y)))*.9;   // laufende Lichtleisten
        vec3 warm=mix(fa,vec3(1.,.72,.42),step(.72,h21(id*1.3+7.))*step(art,.8)); c+=seite*band*warm*.50;
        c+=seite*smoothstep(1.5,.5,abs(ab-1.1))*fa*step(.60,vS.w)*.80; c+=(1.-seite)*step(0.,vN.y)*fa*.05;
        float tief=smoothstep(28.,-75.,vW.y), fern=1.-exp(-pow(vAb*.0030,1.6)); vec3 du=mix(uDunst*.30,uA*.10+uDunst*.22,smoothstep(40.,-60.,vW.y)); c=mix(c,du,clamp(max(tief,fern*.86),0.,1.));
        gl_FragColor=vec4(c,1.); }` });
  const D = new THREE.Object3D(), g = new THREE.Group();
  [box,acht,rund].forEach((geo,t)=>{ const l = listen[t], im = new THREE.InstancedMesh(geo,mat,l.length), S = new Float32Array(l.length*4); l.forEach((q,i)=>{ D.position.set(q.x,(q.o+q.un)/2,q.z); D.rotation.y = q.dr; D.scale.set(q.b,q.o-q.un,q.b); D.updateMatrix(); im.setMatrixAt(i,D.matrix); S.set([q.s,q.f,q.o,zufFest(i)],i*4); }); geo.setAttribute('aS', new THREE.InstancedBufferAttribute(S,4)); im.frustumCulled = false; g.add(im); });
  return g;
}
const zufFest = i=>{ const x = Math.sin(i*91.7)*43758.5; return x-Math.floor(x); };

// Flugverkehr: Leuchtstriche auf festen Bahnen
function verkehr(u){
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1)), n = 100, A = new Float32Array(n*4), B = new Float32Array(n*4); let i = 0;
  while(i<n){ const y = R(8,82), z = -R(70,330), ri = zuf()<0.5 ? 1 : -1, v = R(16,42), nk = Math.min(n-i,4+(zuf()*7|0)), nei = R(-0.18,0.18), farb = zuf(); for(let k=0;k<nk;k++,i++){ A.set([y,z,ri*v,k*R(26,60)+R(0,900)],i*4); B.set([nei,farb,R(7,16),R(0.5,1)],i*4); } }
  g.instanceCount = n; g.setAttribute('aA', new THREE.InstancedBufferAttribute(A,4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B,4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms:u, transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, vertexShader:`attribute vec4 aA,aB; uniform float uT; varying vec2 vU; varying float vF; void main(){ vU=uv; if(aA.z<0.) vU.x=1.-vU.x; vF=aB.y; float x=mod(uT*aA.z+aA.w,900.)-450.; vec3 p=vec3(x+position.x*aB.z,aA.x+position.y*1.1*(1.-aA.y*.004),aA.y+x*aB.x); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader:`varying vec2 vU; varying float vF; void main(){ float q=1.-abs(vU.y-.5)*2., k=smoothstep(.90,.97,vU.x); vec3 f=vF<.4 ? vec3(.15,.75,1.) : vF<.75 ? vec3(1.,.2,.6) : vec3(1.,.6,.2); gl_FragColor=vec4((f*pow(vU.x,3.)*.45+vec3(.8,.75,.65)*k)*q,1.); }` }));
  m.frustumCulled = false; m.renderOrder = 1; return m;
}

const tafelText = [['PARTY!','#4fe3ff','#ff5fa2'],['2099','#ffd23f','#ff8a3d'],['FUTURE','#7cff6b','#4fe3ff'],['HOPP!','#ff7ab8','#b18cff']];
export function buildNacht(scene){
  const u = { uT:{ value:0 }, uA:{ value:new THREE.Color('#19d8ff') }, uB:{ value:new THREE.Color('#ff8a1f') }, uDunst:{ value:DUNST } }, group = new THREE.Group(), sky = himmel(u); scene.add(sky, group); group.add(tuerme(u), verkehr(u));
  // Werbe-Hologramme zwischen den Türmen
  tafelText.forEach(([t,a,b],i)=>{ const c = document.createElement('canvas'); c.width = 512; c.height = 200; const g = c.getContext('2d'), v = g.createLinearGradient(0,0,512,200); v.addColorStop(0,a); v.addColorStop(1,b); g.strokeStyle = g.fillStyle = v; g.lineWidth = 9; g.beginPath(); g.roundRect(12,12,488,176,40); g.stroke(); g.globalAlpha = 0.16; g.fill(); g.globalAlpha = 1; g.font = '900 96px Unbounded, Rubik, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t,256,106,440);
    const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(27,10.5), new THREE.MeshBasicMaterial({ map:x, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, fog:false, color:new THREE.Color(0.55,0.55,0.55) })), w = [-0.56,0.58,-0.86,0.90][i], d = [98,104,112,108][i]; m.position.set(Math.sin(w)*d,[47,41,66,66][i],-Math.cos(w)*d); m.lookAt(0,m.position.y,0); group.add(m); });
  // Suchscheinwerfer
  const kegel = new THREE.CylinderGeometry(9,0.6,230,20,1,true); kegel.translate(0,115,0); const strahl = Array.from({ length:3 }, (_,i)=>{ const m = new THREE.Mesh(kegel, new THREE.ShaderMaterial({ uniforms:{ uF:i%2 ? u.uB : u.uA }, transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, vertexShader:`varying vec2 vU; varying float vK; void main(){ vU=uv; vec4 p=modelViewMatrix*vec4(position,1.); vK=abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz))); gl_Position=projectionMatrix*p; }`, fragmentShader:`varying vec2 vU; varying float vK; uniform vec3 uF; void main(){ gl_FragColor=vec4(uF*pow(1.-vU.y,1.4)*pow(vK,1.6)*.08,1.); }` })); m.position.set([-120,-62,70,128,-190][i],-10,[-190,-260,-250,-180,-150][i]); m.frustumCulled = false; group.add(m); return m; });
  // Dunstschwaden unter und zwischen den Türmen
  const dc = document.createElement('canvas'); dc.width = 128; dc.height = 64; const dg = dc.getContext('2d'); for(let i=0;i<16;i++){ const x = R(28,100), y = R(24,42), r = R(12,24), q = dg.createRadialGradient(x,y,0,x,y,r); q.addColorStop(0,'rgba(255,255,255,.26)'); q.addColorStop(1,'rgba(255,255,255,0)'); dg.fillStyle = q; dg.fillRect(0,0,128,64); } const dt2 = new THREE.CanvasTexture(dc);
  const schwaden = Array.from({ length:22 }, (_,i)=>{ const s = new THREE.Sprite(new THREE.SpriteMaterial({ map:dt2, color:['#7a35c8','#c23a96','#2a6fc0'][i%3], transparent:true, opacity:R(0.16,0.34), depthWrite:false, fog:false })), w = R(-1.3,1.3), d = R(130,420), g = R(110,240); s.position.set(Math.sin(w)*d,R(-62,8),-Math.cos(w)*d); s.scale.set(g,g*0.34,1); s.userData.v = R(-2,2); group.add(s); return s; });
  // Feuerwerk: vier Raketen, 110 Funken je Rakete
  const NB = 4, NF = 110, P = new Float32Array(NB*NF*3), I = new Float32Array(NB*NF*2); for(let b=0;b<NB;b++) for(let k=0;k<NF;k++){ new THREE.Vector3().randomDirection().multiplyScalar(0.72+Math.random()*0.28).toArray(P,(b*NF+k)*3); I.set([b,Math.random()],(b*NF+k)*2); }
  const fu = { uB:{ value:Array.from({ length:NB }, ()=>new THREE.Vector4(0,0,0,9)) }, uC:{ value:Array.from({ length:NB }, ()=>new THREE.Color()) }, uPx:{ value:900 } }, fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(P,3)); fg.setAttribute('aI', new THREE.BufferAttribute(I,2));
  const funken = new THREE.Points(fg, new THREE.ShaderMaterial({ uniforms:fu, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, vertexShader:`attribute vec2 aI; uniform vec4 uB[${NB}]; uniform vec3 uC[${NB}]; uniform float uPx; varying vec3 vC; void main(){ int i=int(aI.x+.5); vec4 b=uB[i]; float t=b.w, k=t<0. ? 0. : clamp(1.-t/1.9,0.,1.); vec4 p=modelViewMatrix*vec4(b.xyz+position*13.*(1.-exp(-2.6*t))-vec3(0.,2.6*t*t,0.),1.); vC=mix(uC[i],vec3(1.),.04+.7*exp(-t*6.))*k*k*(.6+.4*sin(aI.y*40.+t*30.))*1.4; gl_Position=k>0. ? projectionMatrix*p : vec4(2.,2.,2.,1.); gl_PointSize=uPx*(1.0+aI.y*.7)/-p.z; }`, fragmentShader:`varying vec3 vC; void main(){ float a=smoothstep(.5,.05,length(gl_PointCoord-.5)); gl_FragColor=vec4(vC*a,1.); }` })); funken.frustumCulled = false; funken.visible = false; funken.renderOrder = 2; scene.add(funken); let nb = 0;
  return { group, sky,
    update(t, dt, a, b){ u.uT.value = t; u.uA.value.copy(a); u.uB.value.copy(b); strahl.forEach((m,i)=>{ m.rotation.z = Math.sin(t*(0.16+i*0.03)+i*2)*0.42; m.rotation.x = Math.sin(t*0.13+i)*0.16-0.1; }); schwaden.forEach(s=>{ s.position.x += s.userData.v*dt; if(Math.abs(s.position.x)>420) s.position.x *= -0.99; }); let an = false; for(const q of fu.uB.value){ q.w += dt; an ||= q.w<1.9; } funken.visible = an; fu.uPx.value = innerHeight*1.25; },
    feuerwerk(x, y, z, farbe, spaeter=0){ fu.uB.value[nb].set(x,y,z,-spaeter); fu.uC.value[nb].set(farbe); nb = (nb+1)%NB; } };
}
