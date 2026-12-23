// Der Feuerdrache aus Jans Obsidian („Feuerdrache 3D“): 54 Knochen, Schuppenmuster, Flughäute, Feuer.
// Kreist um den Vulkan, landet auf dem Basalthorst, speit Feuer und fliegt wieder los.
import * as THREE from 'three';

const { sin, cos, min, max, PI, floor, exp, hypot } = Math;
const lerp = (a,b,t)=>a+(b-a)*t, ss = (a,b,x)=>{ x = min(1,max(0,(x-a)/(b-a))); return x*x*(3-2*x); };
const GROESSE = .78;
const FARBEN = { flank:'#A32A1B', back:'#43161A', belly:'#E9A851', accent:'#E04A28', membrane:'#C93B22', horn:'#54413A', tip:'#E3CFA8' };

/** Kachelbare Schuppen: rg = Steigung, b = Höhe, a = Zufallswert je Schuppe */
function schuppen(){
  const S = 256, NX = 9, NY = 10, H = new Float32Array(S*S), id = new Float32Array(S*S), pts = [];
  let s = 11; const r = ()=>(s = s*16807%2147483647)/2147483647;
  for(let j=0;j<NY;j++) for(let i=0;i<NX;i++) pts.push([(i+(j%2)*.5+.5+(r()-.5)*.42)/NX, (j+.5+(r()-.5)*.42)/NY, r()]);
  for(let y=0;y<S;y++) for(let x=0;x<S;x++){
    const u=x/S, v=y/S, cj=floor(v*NY), ci=floor(u*NX); let a=9, b=9, k=0, ddx=0;
    for(let dj=-2;dj<=2;dj++) for(let di=-2;di<=2;di++){
      const p=pts[((cj+dj+NY)%NY)*NX+(ci+di+NX)%NX]; let dx=u-p[0], dy=v-p[1]; dx-=Math.round(dx); dy-=Math.round(dy);
      const d=hypot(dx*NX,dy*NY); if(d<a){ b=a; a=d; k=p[2]; ddx=dx*NX; } else if(d<b) b=d; }
    const e=min(1,(b-a)/.34), g=e*e*(3-2*e); H[y*S+x]=g*(.62+.38*Math.sqrt(max(0,1-a*a*1.3))-.16*ddx); id[y*S+x]=k;
  }
  const D=new Uint8Array(S*S*4), at=(x,y)=>H[((y+S)%S)*S+(x+S)%S], k8=v=>127.5+127*max(-1,min(1,v));
  for(let y=0;y<S;y++) for(let x=0;x<S;x++) D.set([k8((at(x+1,y)-at(x-1,y))*3), k8((at(x,y+1)-at(x,y-1))*3), 255*max(0,min(1,H[y*S+x])), 255*id[y*S+x]], (y*S+x)*4);
  const t=new THREE.DataTexture(D,S,S,THREE.RGBAFormat); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; t.magFilter=THREE.LinearFilter; t.anisotropy=8; t.needsUpdate=true; return t;
}
/** Adern der Flughaut */
function adern(){
  const c=document.createElement('canvas'); c.width=c.height=512; const g=c.getContext('2d'); let s=5; const r=()=>(s=s*16807%2147483647)/2147483647; g.scale(.5,.5);
  g.fillStyle='#d6d6d6'; g.fillRect(0,0,1024,1024);
  for(let i=0;i<500;i++){ const v=170+r()*85|0; g.fillStyle=`rgba(${v},${v},${v},.10)`; g.beginPath(); g.ellipse(r()*1024,r()*1024,10+r()*60,20+r()*110,0,0,7); g.fill(); }
  g.lineCap='round';
  const ader=(x,y,a,w,n)=>{ g.beginPath(); g.moveTo(x,y); for(let i=0;i<n;i++){ a+=(r()-.5)*.34; x+=cos(a)*15; y+=sin(a)*15; g.lineTo(x,y); if(w>1.1&&r()<.15){ ader(x,y,a+(r()<.5?-1:1)*(.4+r()*.4),w*.6,n*.55|0); g.beginPath(); g.moveTo(x,y); } } g.strokeStyle=`rgba(60,20,20,${.35+w*.08})`; g.lineWidth=w; g.stroke(); };
  for(let i=0;i<15;i++){ ader(0,30+i*64,.75+r()*.4,4.2,26); ader(1024,30+i*64,PI-.75-r()*.4,4.2,26); }
  const e=g.createLinearGradient(0,0,1024,0); e.addColorStop(0,'rgba(40,8,10,.7)'); e.addColorStop(.1,'rgba(40,8,10,0)'); e.addColorStop(.9,'rgba(40,8,10,0)'); e.addColorStop(1,'rgba(40,8,10,.7)'); g.fillStyle=e; g.fillRect(0,0,1024,1024);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.wrapS=THREE.RepeatWrapping; t.anisotropy=8; return t;
}
function auge(){
  const c=document.createElement('canvas'); c.width=256; c.height=128; const g=c.getContext('2d'); g.fillStyle='#140a06'; g.fillRect(0,0,256,128);
  const q=g.createRadialGradient(128,64,3,128,64,34); q.addColorStop(0,'#fff3c0'); q.addColorStop(.35,'#ffc42a'); q.addColorStop(.85,'#ffa01a'); q.addColorStop(1,'#1a0c04'); g.fillStyle=q; g.beginPath(); g.arc(128,64,34,0,7); g.fill();
  g.fillStyle='#030101'; g.beginPath(); g.ellipse(128,64,5,29,0,0,7); g.fill(); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t;
}
const AO = `{ float ao = mix(.25,1.,vAo); reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=ao*ao; reflectedLight.directDiffuse*=mix(.7,1.,ao); }`;

function koerper(netze, meta, SONNE){
  const root=new THREE.Group(), U={ uWelle:{ value:-1 }, uHitze:{ value:0 }, tScale:{ value:schuppen() }, uSonne:{ value:SONNE.clone() } };
  for(const k in FARBEN) U[k]={ value:new THREE.Color(FARBEN[k]) };
  const K=meta.knochen, knochen=K.map(k=>{ const b=new THREE.Bone(); b.name=k[0]; return b; }), B={};
  K.forEach(([n,e,p],i)=>{ const q=e<0?[0,0,0]:K[e][2]; knochen[i].position.set(p[0]-q[0],p[1]-q[1],p[2]-q[2]); (e<0?root:knochen[e]).add(knochen[i]); B[n]=knochen[i]; });
  root.updateMatrixWorld(true); const skelett=new THREE.Skeleton(knochen);
  const bearbeite=(m,name,v,f)=>{ m.customProgramCacheKey=()=>'drache-'+name; m.onBeforeCompile=s=>{ Object.assign(s.uniforms,U);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 farbe; varying float vAo;'+v[0]).replace('#include <begin_vertex>','#include <begin_vertex>\nvAo=farbe.a;'+v[1]).replace('#include <skinnormal_vertex>','#include <skinnormal_vertex>\n'+(v[2]||''));
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vAo;'+f.kopf).replace('#include <color_fragment>',f.farbe).replace('#include <aomap_fragment>',AO);
    if(f.rau) s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',f.rau);
    if(f.normal) s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',f.normal);
    if(f.glut) s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',f.glut); }; return m; };

  // Haut: Schuppen von drei Seiten in Ruhehaltung aufgelegt, so wandern sie mit dem Körper mit
  const haut=bearbeite(new THREE.MeshStandardMaterial({ roughness:.6 }),'haut',
    ['attribute vec4 aM; attribute vec2 aN; varying vec4 vM; varying vec2 vN2; varying vec3 vBP,vBN; varying mat3 vB2V;','vM=aM; vM.x=aM.x*2.-1.; vN2=aN; vBP=position; vBN=normal;','vB2V=normalMatrix*mat3(skinMatrix);'],
    { kopf:`uniform sampler2D tScale; uniform vec3 flank,back,belly,accent; uniform float uWelle,uHitze; varying vec4 vM; varying vec2 vN2; varying vec3 vBP,vBN; varying mat3 vB2V;
        vec4 tri(vec3 p, vec3 w, out vec3 g){ vec4 a=texture2D(tScale,p.zy), b=texture2D(tScale,p.xz), c=texture2D(tScale,p.xy);
          g=w.x*vec3(0.,a.y*2.-1.,a.x*2.-1.)+w.y*vec3(b.x*2.-1.,0.,b.y*2.-1.)+w.z*vec3(c.x*2.-1.,c.y*2.-1.,0.); return a*w.x+b*w.y+c*w.z; }`,
      farbe:`vec3 bw=pow(abs(normalize(vBN)),vec3(6.)); bw/=bw.x+bw.y+bw.z;
        vec3 g1,g2,g3; vec4 s1=tri(vBP*mix(.62,1.2,vM.w),bw,g1), s2=tri(vBP*2.7+.37,bw,g2), s3=tri(vBP*.16+.2,bw,g3);
        float ven=smoothstep(.38,.62,vM.x), dors=smoothstep(.15,.95,-vM.x+(s3.z-.5)*.5), flesh=vM.z;
        vec3 k=mix(flank,back,dors*.85);
        k=mix(k,back,smoothstep(.1,.55,sin(vM.y*62.+vBP.y*1.3)*.7+(s3.z-.55)*1.4)*vN2.y*.42*(1.-ven));
        k=mix(k,accent,smoothstep(.55,.95,s1.a*.7+s3.a*.35)*.7*(1.-ven)*(1.-dors*.6));
        k=mix(k,belly,ven); k=mix(k,back*1.1,vN2.x*.55);
        k*=mix(.8,1.25,s1.a)*mix(.8,1.1,s2.b); k*=mix(mix(.38,1.,smoothstep(.05,.6,s1.b)),1.,max(ven*.6,flesh));
        k=mix(k,vec3(.42,.05,.04)*(.6+.6*s2.b),flesh); diffuseColor.rgb=k;`,
      rau:'float roughnessFactor=mix(mix(.85,.45,smoothstep(.3,.95,s1.b)),.3,flesh);',
      normal:'{ vec3 gr=g1*mix(.55,.2,ven)+g2*mix(.15,.1,ven); gr*=1.-.8*flesh; gr-=vBN*dot(gr,vBN); normal=normalize(normal-vB2V*gr); }',
      glut:`{ float gl=smoothstep(.34,.0,abs(vM.y-uWelle))*step(.52,vM.y)*uHitze*smoothstep(.25,.8,vM.x);
        totalEmissiveRadiance+=vec3(1.6,.42,.06)*gl*mix(1.,.15,smoothstep(.1,.7,s1.b))*.8+vec3(1.2,.28,.05)*flesh*uHitze*.2; }` });
  const horn=bearbeite(new THREE.MeshStandardMaterial({ roughness:.45, side:THREE.DoubleSide }),'horn',['attribute vec2 aT; varying vec2 vT; varying vec3 vP;','vT=vec2(aT.x*255.,aT.y); vP=position;'],
    { kopf:'uniform vec3 horn,tip,back; uniform float uHitze; varying vec2 vT; varying vec3 vP;',
      farbe:`float gr=.86+.14*sin(vT.y*90.+sin(vP.x*40.)); vec3 hk=mix(horn,tip,smoothstep(.2,1.,vT.y))*gr;
        if(vT.x>.5) hk=mix(tip*.6,horn*.4,vT.y); if(vT.x>1.5) hk=mix(vec3(.45,.30,.14),vec3(.92,.86,.70),smoothstep(0.,.5,vT.y)); if(vT.x>2.5) hk=vec3(.50,.07,.06); if(vT.x>3.5) hk=back*1.2; diffuseColor.rgb=hk;`,
      glut:'if(vT.x>2.5&&vT.x<3.5) totalEmissiveRadiance+=vec3(1.,.22,.03)*uHitze*.25;' });
  const haeute=bearbeite(new THREE.MeshStandardMaterial({ roughness:.68, side:THREE.DoubleSide }),'fluegel',['attribute vec2 aU; varying vec2 vU;','vU=vec2(aU.x*8.,aU.y);'],
    { kopf:'uniform sampler2D tAder; uniform vec3 membrane,uSonne; varying vec2 vU;', farbe:'vec3 tx=texture2D(tAder,vU).rgb; diffuseColor.rgb=membrane*tx;',
      glut:'{ vec3 sv=normalize((viewMatrix*vec4(uSonne,0.)).xyz); totalEmissiveRadiance+=vec3(1.,.55,.30)*membrane*tx*max(dot(-normal,sv),0.)*mix(.7,1.3,vU.y); }' });
  U.tAder={ value:adern() };
  for(const [n,m] of [['haut',haut],['horn',horn],['fluegel',haeute]]){
    const g=netze['d:'+n]; g.setAttribute('skinIndex',new THREE.BufferAttribute(g.attributes.kn.array,4)); g.setAttribute('skinWeight',new THREE.BufferAttribute(g.attributes.ge.array,4,true)); g.deleteAttribute('kn'); g.deleteAttribute('ge');
    const x=new THREE.SkinnedMesh(g,m); x.bind(skelett,new THREE.Matrix4()); x.castShadow=x.receiveShadow=true; x.frustumCulled=false; root.add(x); }
  // Augen mit Lidern
  const kopf=K.find(k=>k[0]==='head')[2], lider=[], t=auge(), am=new THREE.MeshStandardMaterial({ map:t, emissiveMap:t, emissive:0xffffff, emissiveIntensity:.35, roughness:.1 }), lm=new THREE.MeshStandardMaterial({ color:FARBEN.back, roughness:.6, side:THREE.DoubleSide });
  for(const s of [1,-1]){ const e=new THREE.Group(); e.position.set(meta.auge[0]-kopf[0],meta.auge[1]-kopf[1],s*meta.auge[2]);
    const k=new THREE.Mesh(new THREE.SphereGeometry(meta.augeR,24,16),am); k.rotation.y = s>0?-PI/2+.5:PI/2-.5; e.add(k);
    for(const o of [1,-1]){ const l=new THREE.Mesh(new THREE.SphereGeometry(meta.augeR*1.07,18,8,0,PI,0,PI),lm), h=new THREE.Group(); h.add(l); l.rotation.x=o>0?-PI/2:PI/2; h.rotation.y=s>0?.28:-.28; h.userData={ o, s }; e.add(h); lider.push(h); }
    B.head.add(e); }

  const st={ fly:0, charge:0, blow:0, look:0, lookY:0 }, set=(n,x,y,z)=>B[n].rotation.set(x,y,z), Y0=K[0][2][1];
  /** Haltung zur Zeit t. Alle Ruhewinkel sind 0, die Winkel liegen also in Körperachsen. */
  function pose(t){
    const f=st.fly, g=1-f, c=st.charge, b=st.blow, br=sin(t*1.25), sh=b*(sin(t*37)*.5+sin(t*53)*.5), p=t*3.1, flap=sin(p);
    B.pelvis.position.y=Y0+g*.018*br-f*.32*sin(p-.5); set('pelvis',0,0,g*.02*c-f*.06+f*.05*sin(p-.8));
    const lu=1+.012*br+.05*c-.02*b; B.chest.scale.set(1,lu,lu); set('spine',0,0,.05*c-.05*b-f*.08); set('chest',0,0,.012*br+.07*c-.09*b-f*.06);
    const L=st.look, LY=st.lookY, sw=sin(t*.55)*.03, n=[[.13,-.26,-.36],[.16,-.25,-.34],[.1,-.12,-.2],[0,.05,.06]];
    for(let i=0;i<4;i++) set('neck'+(i+1),0,L*.2+sw,.012*sin(t*.8-i*.6)+n[i][0]*c+n[i][1]*b+n[i][2]*f+LY*.1+sh*.004);
    set('head',sin(t*.43)*.03,L*.25+sh*.008,.02*sin(t*.7)-.22*c+.74*b+.92*f*(1-b*.35)+LY*.4+sh*.012); set('jaw',0,0,-.05-.025*br-.12*c-.66*b+sh*.012);
    for(let i=1;i<=7;i++) set('tail'+i,0,(g*.075+f*.05)*sin(t*.75-i*.62)*(1+i/7)+g*.06,g*(.012*sin(t*.9-i*.5)-.05)+f*((i<4?-.12:.01)+.055*sin(p-1-i*.55)));
    for(const s of [1,-1]){ const N=s>0?'L':'R', T=t+(s>0?0:.7), rec=max(0,cos(p))*f;
      set('thigh'+N,0,0,-1.5*f+.04*f*flap); set('shin'+N,0,0,.95*f); set('foot'+N,0,0,-1.3*f); set('toe'+N,0,0,-.5*f);
      const up=g*(.5+.035*sin(T*.9)+.1*c+.12*b)+f*(.12+.62*flap);
      set('hum'+N,-s*up,-s*(g*.06+rec*.16),g*.1+f*.06*cos(p));
      set('fore'+N,-s*(g*(.12+.02*sin(T*.9-.4))+f*.26*sin(p-.55)),s*(g*.05-rec*.1),0);
      set('hand'+N,-s*(g*(-.14+.03*sin(T*.9-.8))+f*.3*sin(p-1)),-s*(g*.12+rec*.1),0);
      for(let i=0;i<4;i++){ set('f'+i+'0'+N,-s*(g*(-.1-.03*i+.02*sin(T*.9-1.2))+f*.16*sin(p-1.3)),-s*[.46,.34,.2,.06][i]*(g+rec*.4),0);
        set('f'+i+'1'+N,-s*(g*(-.12+.025*sin(T*1.1-1.5-i*.3))+f*.15*sin(p-1.65)),-s*g*.05,0); set('f'+i+'2'+N,-s*(g*(-.12+.03*sin(T*1.3-2-i*.4))+f*.14*sin(p-2)),0,0); } }
    const bl=max(0,1-Math.abs((t%4.3)-.15)*7), auf=(.62-.22*b)*(1-bl);
    lider.forEach(h=>{ const { o, s }=h.userData; h.rotation.x=-o*s*(auf+(o>0?.25:.45)*(1-bl)); });
    U.uHitze.value=max(c,b); U.uWelle.value=.6+.42*min(1,c*1.05);
  }
  const ruhe=new THREE.Vector3(meta.maul[0]-kopf[0],meta.maul[1]-kopf[1],0), q=new THREE.Quaternion();
  const maul=(ort,dir)=>{ B.head.updateWorldMatrix(true,false); ort.copy(ruhe).applyMatrix4(B.head.matrixWorld); B.head.getWorldQuaternion(q); dir.set(cos(-.36),sin(-.36),0).applyQuaternion(q); };
  return { root, st, pose, maul };
}

/** Feuerstrahl: weiche Wolken, die von Gelb über Rot zu Rauch verbrennen */
function feuer(){
  const N=260, X=new Float32Array(N*3), W=new Float32Array(N*3), D=new Float32Array(N*4), leben=new Float32Array(N), wuchs=new Float32Array(N); for(let i=0;i<N;i++) D[i*4]=2;
  const g=new THREE.InstancedBufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3)); g.setIndex([0,1,2,0,2,3]);
  const att=(n,a,k)=>{ const b=new THREE.InstancedBufferAttribute(a,k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n,b); return b; }, a=[att('iP',X,3),att('iV',W,3),att('iD',D,4)]; g.instanceCount=N;
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({ transparent:true, depthWrite:false, premultipliedAlpha:true, blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`attribute vec3 iP,iV; attribute vec4 iD; varying vec2 q; varying vec4 vD; void main(){ vD=iD; q=position.xy; vec4 c=viewMatrix*vec4(iP,1.); vec2 v=(viewMatrix*vec4(iV,0.)).xy; float l=length(v); vec2 a=l>.01?v/l:vec2(1,0);
      float st=1.+min(l*.1,1.3)*smoothstep(.6,0.,iD.x), r=iD.z*6.28*smoothstep(0.,.5,iD.x); vec2 p=mat2(cos(r),sin(r),-sin(r),cos(r))*vec2(position.x*st,position.y); c.xy+=(a*p.x+vec2(-a.y,a.x)*p.y)*iD.y*step(iD.x,1.); gl_Position=projectionMatrix*c; }`,
    fragmentShader:`varying vec2 q; varying vec4 vD; float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float age=vD.x, r=length(q); if(r>1.||age>1.) discard; vec2 o=vec2(vD.z*37.,vD.z*11.); float w=n(q*2.2+o+vec2(age*2.,0.))*.6+n(q*5.+o-vec2(age*3.,0.))*.4;
        float den=(1.-r*r)*1.25+(w-.62)*1.5-age*.7, a=smoothstep(0.,.55,den); if(a<.004) discard; float heat=clamp(den*1.05-age*.95+.28,0.,1.);
        vec3 c=mix(vec3(.45,.03,.0),vec3(.98,.22,.02),smoothstep(0.,.3,heat)); c=mix(c,vec3(1.12,.58,.08),smoothstep(.28,.6,heat)); c=mix(c,vec3(1.2,.95,.42),smoothstep(.6,.95,heat));
        float ra=smoothstep(.5,.85,age), fa=smoothstep(0.,.04,age)*(1.-smoothstep(.72,1.,age)); float al=a*fa*mix(.62,.26,ra); gl_FragColor=vec4(mix(c,vec3(.16,.10,.11),ra)*al,al);
        #include <colorspace_fragment>
      }` })); m.frustumCulled=false; m.renderOrder=5; m.visible=false;
  let kopf=0, rest=0, lebt=0; const z=()=>(Math.random()+Math.random()+Math.random())/1.5-1;
  return { m, schritt(dt,an,ort,dir){
    if(an>.3){ lebt=2.2; rest+=dt*130*an; while(rest>1){ rest--; const i=kopf; kopf=(kopf+1)%N; const s=8.5+Math.random()*2.5; W.set([dir.x*s+z()*s*.09,dir.y*s+z()*s*.09,dir.z*s+z()*s*.09],i*3); const f=Math.random()*dt;
      X.set([ort.x+W[i*3]*f,ort.y+W[i*3+1]*f,ort.z+W[i*3+2]*f],i*3); leben[i]=.8+Math.random()*.7; wuchs[i]=1.1+Math.random()*.75; D.set([0,.1,Math.random(),0],i*4); } }
    lebt-=dt; m.visible=lebt>0; if(!m.visible) return;
    for(let i=0;i<N;i++){ const o=i*4, j=i*3; if(D[o]>1) continue; D[o]+=dt/leben[i]; if(D[o]>1){ D[o]=2; continue; }
      const dr=exp(-dt*1.7); W[j]*=dr; W[j+1]=W[j+1]*dr+dt*(2.6*D[o]+.3); W[j+2]*=dr; for(let k=0;k<3;k++) X[j+k]+=W[j+k]*dt; D[o+1]+=wuchs[i]*dt*(1-D[o]*.55); }
    a.forEach(b=>b.needsUpdate=true); } };
}

/** Baut den Drachen und liefert die Funktion, die ihn bewegt. krater/horst: Orte aus den Kartendaten */
export function drache(welt, netze, meta, SONNE){
  const d=koerper(netze,meta.drache,SONNE), halter=new THREE.Group(), F=feuer(), [kx,,kz]=meta.krater, [hx,hy,hz]=meta.horst; d.root.rotation.y=-PI/2; halter.scale.setScalar(GROESSE); halter.add(d.root); welt.add(halter,F.m);
  // Ablauf: RAST Sekunden auf dem Horst, dann RUNDEN Runden in FLUG Sekunden
  const RAST=17, FLUG=48, RUNDEN=3, AN=5, ganz=RAST+FLUG, v=RUNDEN*2*PI/(FLUG-AN), p=new THREE.Vector3(), q=new THREE.Vector3(), ort=new THREE.Vector3(), dir=new THREE.Vector3(); let vor=null;
  const winkel=s=>{ s=max(0,min(FLUG,s)); const e=FLUG-s; return s<AN ? v*s*s/(2*AN) : e<AN ? RUNDEN*2*PI-v*e*e/(2*AN) : v*(s-AN/2); };
  const bahn=(s,o)=>{ const w=PI-winkel(s), k=ss(0,8.5,s)*ss(FLUG,FLUG-9,s), r=lerp(kx-hx,17,k);
    return o.set(kx+cos(w)*r, lerp(hy,20+sin(w*2)*1.6,k), lerp(hz,kz+1.5,k)+sin(w)*lerp(15,15,k)); };
  // ruf.an (0–1) holt ihn von seiner Runde weg an ruf.ort, er schaut dabei in Flugrichtung (für das Feld „Drachenritt“)
  const ruf={ an:0, ort:new THREE.Vector3() }, weg=new THREE.Vector3(), zuvor=new THREE.Vector3(); let faust=0;
  const lauf=t=>{ const u=(t+RAST-4)%ganz, s=u-RAST, st=d.st, dt=vor===null?0:min(.1,max(0,t-vor)); vor=t;
    st.fly = s<0 ? 0 : ss(0,2.2,s)*ss(FLUG,FLUG-2.4,s);
    bahn(s,p); halter.position.copy(p); const w=PI-winkel(s);
    if(s>.05 && s<FLUG-.05){ bahn(s+.25,q).sub(p); if(s<.6||s>FLUG-.6) q.set(0,0,1); halter.up.set(-cos(w)*.42*st.fly,1,-sin(w)*.42*st.fly).normalize(); q.y*=.6; } else { q.set(0,0,1); halter.up.set(0,1,0); }
    const dreh=ss(1.2,3.5,u)*ss(RAST-1,RAST-3,u)*.55*(s<0); if(s<0) q.set(sin(dreh),0,cos(dreh)); halter.lookAt(q.add(halter.position));
    // Feuer: einmal auf dem Horst, einmal im Flug vorn über der Insel
    const spei=b=>{ if(b<0||b>5) return; st.charge=ss(0,1.1,b)*(1-ss(1.15,1.45,b)); st.blow=ss(1.15,1.45,b)*(1-ss(3.7,4.5,b)); }; st.charge=st.blow=0; if(!ruf.an){ spei(u-6); spei(s-18.6); }
    st.look = s<0 ? .35*sin(t*.35)*(1-st.blow) : 0; st.lookY = s<0 ? -.12 : 0;
    if(ruf.an){ halter.position.lerp(ruf.ort,ruf.an); halter.position.y+=sin(ruf.an*PI)*7; st.fly=max(st.fly,min(1,ruf.an*5)); st.look=st.lookY=0;
      if(!faust){ faust=1; halter.getWorldDirection(weg); } else if(dt>0){ q.copy(halter.position).sub(zuvor).divideScalar(dt); q.y*=.35; if(q.length()>1.2) weg.lerp(q.normalize(),1-exp(-dt*5)); }
      zuvor.copy(halter.position); halter.up.set(0,1,0); halter.lookAt(q.copy(weg).add(halter.position)); } else faust=0;
    d.pose(t); halter.updateMatrixWorld(true); d.maul(ort,dir); F.schritt(dt,st.blow,ort,dir); };
  lauf.ruf=ruf; return lauf;
}
