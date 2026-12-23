// Schauwerte rund um den Wurf: der Teller mit eigenem Muster je Welt und echten Stoßwellen, Spiegelbild der Würfel im Glas,
// Leuchtschweife im Flug, Lichtsäulen beim Abheben. Ablauf und Zeiten stehen in wuerfel.js.
import * as THREE from 'three';

export const STOESSE = 6;

/** Boden des Tellers. stoss[i] = (x, z, Alter, Stärke), wf[i] = (x, z, Höhe über dem Teller, da) */
export function tellerStoff(R){
  return new THREE.ShaderMaterial({ transparent:true, depthWrite:false,
    uniforms:{ farbe:{ value:new THREE.Color() }, zweit:{ value:new THREE.Color() }, art:{ value:0 }, t:{ value:0 }, puls:{ value:0 }, laden:{ value:0 },
      stoss:{ value:Array.from({ length:STOESSE },()=>new THREE.Vector4(0,0,9,0)) }, wf:{ value:[new THREE.Vector4(),new THREE.Vector4()] } },
    vertexShader:'varying vec2 u; void main(){ u=vec2(position.x,-position.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`varying vec2 u; uniform vec3 farbe,zweit; uniform float t,puls,laden; uniform int art; uniform vec4 stoss[${STOESSE}], wf[2];
      vec2 h2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
      float rausch(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i).x,h2(i+vec2(1,0)).x,f.x),mix(h2(i+vec2(0,1)).x,h2(i+vec2(1,1)).x,f.x),f.y); }
      float ring(float r,float m,float b){ float w=fwidth(r); return 1.-smoothstep(b,b+w*1.5,abs(r-m)); }
      float linie(float d,float b){ float w=fwidth(d)+.0005; return 1.-smoothstep(b,b+w*1.5,abs(d)); }
      // Muster je Welt
      float sonne(vec2 p,float r,float a){ float s=abs(fract(a*24./6.28318)-.5); float l=(1.-smoothstep(.03,.09,s*r*2.))*smoothstep(.40,.46,r)*(1.-smoothstep(.76,.80,r));
        float q=abs(mod(a+1.5708,1.256637)-.628318); vec2 k=vec2(cos(q),sin(q))*length(p); vec2 e1=vec2(cos(.628318),sin(.628318))*1.85, e2=vec2(.80,0.); vec2 n=normalize(vec2(-(e2-e1).y,(e2-e1).x)); float d=dot(k-e1,n);
        return l+linie(d,.035)*step(r,.40)+.5*linie(d+.17,.012)*step(r,.36); }
      float sterne(vec2 p,float r){ float g=0.; for(int i=0;i<2;i++){ float s=i==0?1.5:2.6; vec2 q=p*s+float(i)*7.3, c=floor(q), z=h2(c), f=fract(q)-.2-z*.6; float an=step(.45,h2(c+9.).x), fun=.5+.5*sin(t*(1.+z.x*3.)+z.y*6.3);
          float st=max(0.,1.-abs(f.x*f.y)*170.)*max(0.,1.-length(f)*3.2); g+=an*st*st*fun*1.5; }
        float mond=linie(length(p)-1.75,.03)*step(p.x-.15,length(p-vec2(.75,0.))-1.12)+linie(length(p-vec2(.75,0.))-1.27,.03)*step(length(p),1.75);
        return g*(1.-smoothstep(.78,.82,r))+mond*.8; }
      float nebel(vec2 p,float r){ float w=t*.12+2.2*(1.-r); mat2 m=mat2(cos(w),-sin(w),sin(w),cos(w)); vec2 q=m*p*.75; float n=rausch(q+t*.15)+.5*rausch(q*2.1-t*.2)+.25*rausch(q*4.3); return pow(smoothstep(.55,1.45,n),1.5)*1.3*(1.-smoothstep(.72,.84,r)); }
      float risse(vec2 p,float r){ vec2 q=p*.95+rausch(p*2.)*.35, i=floor(q), f=fract(q); float a=9.,b=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); float d=length(g+h2(i+g)*.85-f); if(d<a){ b=a; a=d; } else if(d<b) b=d; }
        float e=b-a; return ((1.-smoothstep(.015,.055,e))+.45*exp(-e*9.))*(1.-smoothstep(.78,.83,r)); }
      void main(){
        float R=${R.toFixed(1)}, r=length(u)/R, a=atan(u.y,u.x), g=0., welle=0.;
        for(int i=0;i<${STOESSE};i++){ vec4 s=stoss[i]; if(s.w<=0.||s.z>1.6) continue; float d=distance(u,s.xy); welle+=s.w*(exp(-pow((d-s.z*10.)*1.7,2.))*exp(-s.z*2.6)*1.25+exp(-d*d*.55)*exp(-s.z*5.)*1.1); }
        float m=art==0?sonne(u,r,a):art==1?sterne(u,r):art==2?nebel(u,r):risse(u,r);
        float atem=art==3?.75+.25*sin(t*1.7+rausch(u)*6.):1.;
        g+=m*(.15*atem+.42*laden+1.7*welle+.5*puls);
        g+=ring(r,.955,.006)+.45*ring(r,.80,.003);
        float st=a*36./6.28318+t*.35; g+=(.55+.6*laden)*step(.84,r)*step(r,.90)*step(.5,fract(st));
        g+=puls*exp(-pow((r-(1.-puls)*1.1)*9.,2.))*1.2+welle*.42;
        float zu=fract(t*.8); g+=laden*ring(r,mix(.80,.30,zu*zu),.004)*sin(zu*3.1416)*.9;
        vec3 k=mix(vec3(.012,.013,.036),vec3(.004,.004,.015),r)+farbe*.018*(1.-r); float dunkel=0.;
        for(int i=0;i<2;i++){ vec4 w=wf[i]; if(w.w<=0.) continue; float d=distance(u,w.xy), h=max(0.,w.z); dunkel=max(dunkel,w.w*exp(-d*d/(1.1+h*.55))/(1.+h*.30)); k+=farbe*w.w*exp(-d*d/(3.5+h*1.4))*.05/(1.+h*.12); }
        vec3 licht=mix(farbe,zweit,clamp(welle*.55,0.,.7))*g*.85;
        gl_FragColor=vec4(k*(1.-.6*dunkel)+licht*(1.-.72*dunkel), clamp(.64+dunkel*.22+min(g,1.)*.36,0.,1.)); }` });
}
/** Deckende Platte ganz hinten: Der Teller bleibt undurchsichtig, und das Spiegelbild liegt trotzdem sichtbar davor */
export function tellerGrund(R){
  const m = new THREE.Mesh(new THREE.CircleGeometry(R,96), new THREE.ShaderMaterial({ vertexShader:'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=.9999*gl_Position.w; }', fragmentShader:'void main(){ gl_FragColor=vec4(.003,.003,.010,1.); }' }));
  m.rotation.x = -Math.PI/2; m.renderOrder = -9; m.frustumCulled = false; return m;
}

// ---------- Spiegelbild ----------
const gespiegelt = new Map();
/** Stoff fürs Spiegelbild: wird nach unten dunkler und endet genau am Tellerrand */
function spiegelStoff(m, R){
  if(gespiegelt.has(m)) return gespiegelt.get(m);
  const s = m.clone(), alt = m.onBeforeCompile;
  s.onBeforeCompile = (sh,r)=>{ alt?.call(m,sh,r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vSpiegel;').replace('#include <project_vertex>','#include <project_vertex>\nvSpiegel=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vSpiegel;')
      .replace('void main() {',`void main() {\n if(vSpiegel.y>.02) discard; vec3 zc=cameraPosition-vSpiegel; vec3 auf=vSpiegel+zc*(-vSpiegel.y/zc.y); if(length(auf.xz)>${(R-.03).toFixed(2)}) discard;`)
      .replace('#include <dithering_fragment>','#include <dithering_fragment>\ngl_FragColor.rgb*=.8*exp(vSpiegel.y*.30);'); };
  s.customProgramCacheKey = ()=>'spiegel'+m.customProgramCacheKey?.(); gespiegelt.set(m,s); return s;
}
export function spiegelbild(obj, R){
  const g = new THREE.Group(), innen = new THREE.Group(); g.scale.y = -1; g.add(innen);
  obj.children.forEach(k=>{ const m = new THREE.Mesh(k.geometry, spiegelStoff(k.material,R)); innen.add(m); });
  g.userData.folge = (o,an)=>{ innen.position.copy(o.position); innen.quaternion.copy(o.quaternion); innen.scale.copy(o.scale); g.visible = o.visible && an; };
  return g;
}

// ---------- Leuchtschweif ----------
export class Schweif {
  constructor(n=34){
    this.n = n; this.l = []; const g = this.geo = new THREE.BufferGeometry(), idx = [];
    for(const [name,s] of [['position',3],['wert',2]]){ const b = new THREE.BufferAttribute(new Float32Array(n*2*s),s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name,b); }
    for(let i=0;i<n-1;i++) idx.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2); g.setIndex(idx);
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, uniforms:{ farbe:{ value:new THREE.Color() }, kern:{ value:new THREE.Color() } },
      vertexShader:'attribute vec2 wert; varying vec2 v; void main(){ v=wert; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:'varying vec2 v; uniform vec3 farbe,kern; void main(){ float q=1.-abs(v.x), a=v.y*v.y; gl_FragColor=vec4((farbe*pow(q,1.4)*.62+kern*pow(q,6.)*.5)*a,1.); }' }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 5; this.leer();
  }
  leer(){ this.l.length = 0; this.geo.setDrawRange(0,0); }
  /** p: Ort des Würfels (oder null, dann läuft der Schweif aus) */
  update(dt, p, kamera, dauer=.38, breite=1.0){
    this.l.forEach(o=>o.t += dt); this.l = this.l.filter(o=>o.t<dauer);
    if(p && (!this.l.length || this.l[0].p.distanceToSquared(p)>.0016)){ this.l.unshift({ p:p.clone(), t:0 }); if(this.l.length>this.n) this.l.pop(); }
    const m = this.l.length, P = this.geo.attributes.position, W = this.geo.attributes.wert, r = new THREE.Vector3(), s = new THREE.Vector3(), z = new THREE.Vector3();
    if(m<3){ this.geo.setDrawRange(0,0); return; }
    for(let i=0;i<m;i++){ const o = this.l[i], k = 1-o.t/dauer; r.subVectors(this.l[Math.max(0,i-1)].p, this.l[Math.min(m-1,i+1)].p); z.subVectors(kamera.position,o.p); s.crossVectors(r,z).normalize().multiplyScalar(breite*(.25+.75*k));
      P.setXYZ(i*2,o.p.x+s.x,o.p.y+s.y,o.p.z+s.z); P.setXYZ(i*2+1,o.p.x-s.x,o.p.y-s.y,o.p.z-s.z); W.setXY(i*2,-1,k); W.setXY(i*2+1,1,k); }
    P.needsUpdate = W.needsUpdate = true; this.geo.setDrawRange(0,(m-1)*6);
  }
}

/** Lichtsäule beim Abheben */
export function saeule(){
  const g = new THREE.CylinderGeometry(1.25,.95,6,40,1,true); g.translate(0,3,0);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, uniforms:{ farbe:{ value:new THREE.Color() }, a:{ value:0 } },
    vertexShader:'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:'varying vec2 v; uniform vec3 farbe; uniform float a; void main(){ float s=.65+.35*sin(v.x*75.4)*sin(v.x*31.4+1.); gl_FragColor=vec4(farbe*pow(1.-v.y,2.2)*s*a*.55,1.); }' }));
  m.visible = false; m.renderOrder = 4; return m;
}
