// Feine Oberflächen für die ganze Karte: Fels, Sand, Wiese, Kruste, Laub und Holz.
// Die Grafikkarte zeichnet sie einmal beim Laden als nahtlose Kacheln. rg = Neigung, b = Höhe, a = Tiefe der Fugen.
// Dadurch bleiben sie aus der Nähe scharf und flimmern aus der Ferne nicht.
import * as THREE from 'three';

const LEER = (()=>{ const t = new THREE.DataTexture(new Uint8Array([128,128,128,255]),1,1); t.needsUpdate = true; return t; })();
export const relief = { fels:{ value:LEER }, sand:{ value:LEER }, wiese:{ value:LEER }, kruste:{ value:LEER }, laub:{ value:LEER }, holz:{ value:LEER } };

// Alles wiederholt sich nach 1 (uv 0…1): p = uv*n, Gitterpunkte modulo n
const KOPF = `
  varying vec2 vUv; uniform float uSchritt, uStark;
  float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  vec2 h2(vec2 p){ return vec2(h(p),h(p+57.31)); }
  float n(vec2 u, vec2 m, float s){ vec2 p=u*m, i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); vec2 e=vec2(1,0);
    return mix(mix(h(mod(i,m)+s),h(mod(i+e,m)+s),f.x),mix(h(mod(i+e.yx,m)+s),h(mod(i+1.,m)+s),f.x),f.y); }
  float fb(vec2 u, vec2 m, float s){ float a=0., g=.5; for(int k=0;k<5;k++){ a+=g*n(u,m,s+float(k)*17.); m*=2.; g*=.52; } return a; }
  float grat(vec2 u, vec2 m, float s){ return 1.-abs(n(u,m,s)*2.-1.); }
  // Steine: x Abstand zur Fuge, y Zufallswert, zw Lage im Stein
  vec4 zelle(vec2 u, vec2 m, float s, float j){ vec2 p=u*m, i=floor(p), f=fract(p); float a=9., b=9.; vec2 w=vec2(0.), r=vec2(0.);
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), c=mod(i+g,m)+s, o=g+.5+(h2(c)-.5)*j-f; float d=length(o); if(d<a){ b=a; a=d; w=c; r=o; } else b=min(b,d); }
    return vec4(b-a,h(w+3.7),r); }`;
const H = {
  // Sandstein: harte Bänke mit Kanten, darin dünne Blätter, senkrechte Klüfte, Ausbrüche und Körnung
  fels:`float hoehe(vec2 u, out float tief){
      vec2 v=u+vec2(0.,(fb(u,vec2(3.,2.),1.)-.5)*.07+(n(u,vec2(14.,5.),4.)-.5)*.012);
      float y=v.y*9., b=floor(y), f=fract(y), r=h(vec2(mod(b,9.),5.)), bank=.30+.30*r; bank*=smoothstep(0.,.05,f)*smoothstep(1.,.90,f);
      float y2=v.y*41., f2=fract(y2), r2=h(vec2(mod(floor(y2),41.),9.)); float blatt=(.35+.65*r2)*smoothstep(0.,.16,f2)*smoothstep(1.,.7,f2);
      vec2 kv=vec2(u.x+(n(u,vec2(5.,16.),7.)-.5)*.05+r*.37,v.y); vec4 z=zelle(kv,vec2(7.,9.),r*0.,.75);
      float kl=smoothstep(.0,.055,z.x), kl2=smoothstep(.93,.995,grat(u+vec2((n(u,vec2(9.),2.)-.5)*.05,0.),vec2(13.,4.),11.));
      vec4 st=zelle(u+(fb(u,vec2(9.),3.)-.5)*.04,vec2(17.,23.),2.,.95); float bruch=(st.y-.5)*smoothstep(0.,.10,st.x);
      tief=min(kl,1.-.8*kl2)*mix(.45,1.,smoothstep(.0,.07,f))*mix(.75,1.,smoothstep(0.,.10,f2));
      return bank*.55+blatt*.13+bruch*.10+z.y*.12*kl+kl*.13-kl2*.12+(fb(u,vec2(24.,30.),6.)-.5)*.22+(n(u,vec2(190.),8.)-.5)*.05; }`,
  // Wüstensand: Windrippen, Körner, verstreute Kiesel
  sand:`float hoehe(vec2 u, out float tief){
      float w=u.y*22.+(fb(u,vec2(3.),1.)-.5)*7.+(n(u,vec2(9.),2.)-.5)*.9; float r=fract(w); r=r<.68?r/.68:(1.-r)/.32; r=r*r*(3.-2.*r)*(.35+.65*smoothstep(.3,.65,fb(u,vec2(2.),7.)));
      vec4 z=zelle(u,vec2(30.),3.,.9); float gr=.10+.22*fract(z.y*7.), k=step(.80,z.y)*smoothstep(gr,gr*.45,length(z.zw)); vec4 z2=zelle(u,vec2(74.),5.,.9); float k2=step(.72,z2.y)*smoothstep(.34,.1,length(z2.zw));
      tief=1.-.55*step(.80,z.y)*smoothstep(gr*1.7,gr,length(z.zw))*(1.-k);
      return r*.20+k*.42+k2*.14+(fb(u,vec2(20.),6.)-.5)*.12+(n(u,vec2(230.),9.)-.5)*.05; }`,
  // Gras von oben: viele schmale Halme in drei Lagen
  wiese:`float halme(vec2 u, vec2 m, float s){ float best=0.; vec2 p=u*m, i=floor(p), f=fract(p);
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), c=mod(i+g,m)+s, o=f-g-h2(c); float a=(h(c+9.1)-.5)*2.4+1.57; vec2 d=vec2(cos(a),sin(a)); float l=dot(o,d), q=abs(dot(o,vec2(-d.y,d.x))+l*l*.25*(h(c+4.)-.5));
        float b=.012+.115*(1.-smoothstep(-.2,.9,l)); best=max(best,step(-.35,l)*step(l,.88)*(1.-smoothstep(b*.25,b,q))*(.45+.55*h(c+2.))*(.55+.45*smoothstep(-.35,.8,l))); } return best; }
    float hoehe(vec2 u, out float tief){ float a=max(halme(u,vec2(26.),1.),max(halme(u+.37,vec2(34.),2.)*.85,halme(u+.71,vec2(46.),3.)*.7)); a=max(a,halme(u+.13,vec2(30.),4.)*.9);
      tief=.38+.62*smoothstep(.0,.5,a); return a*.75+(fb(u,vec2(8.),5.)-.5)*.35; }`,
  // Erkaltete Kruste: Schollen, Haarrisse, Poren
  kruste:`float hoehe(vec2 u, out float tief){
      vec2 v=u+(vec2(fb(u,vec2(6.),1.),fb(u,vec2(6.),2.))-.5)*.09; vec4 a=zelle(v,vec2(6.),1.,.9), b=zelle(v,vec2(19.),2.,.95), p=zelle(u,vec2(52.),4.,.95);
      float r=smoothstep(0.,.07,a.x), r2=smoothstep(0.,.13,b.x), po=step(.62,p.y)*smoothstep(.36,.12,length(p.zw));
      tief=min(r,mix(.55,1.,r2))*(1.-.55*po); return r*.30+(a.y-.5)*.22+r2*(.06+.16*b.y)-po*.20+(fb(u,vec2(14.),6.)-.5)*.34+(n(u,vec2(210.),8.)-.5)*.06; }`,
  // Laub: übereinanderliegende Blätter
  laub:`float hoehe(vec2 u, out float tief){ float best=0.; for(int k=0;k<5;k++){ float s=float(k)*7.+1.; vec2 m=vec2(9.+float(k)*2.), p=u*m, i=floor(p), f=fract(p);
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), c=mod(i+g,m)+s, o=f-g-.5-(h2(c)-.5)*.9; float a=h(c+9.)*6.283; vec2 d=vec2(cos(a),sin(a)); float l=dot(o,d), q=abs(dot(o,vec2(-d.y,d.x)));
          float br=.30*(1.-pow(abs(l)/.62,2.)); float in_=smoothstep(0.,.07,br-q)*step(abs(l),.62); float z=(.35+.5*h(c+3.)+.22*l-.35*q-.10*smoothstep(.035,.0,q)); best=max(best,in_*z); } }
      tief=.35+.65*smoothstep(.05,.6,best); return best*.9; }`,
  // Holz: Maserung längs u, Astlöcher
  holz:`float hoehe(vec2 u, out float tief){ vec4 z=zelle(u,vec2(2.,5.),3.,.7); float ast=step(.6,z.y)*exp(-dot(z.zw*vec2(1.3,1.),z.zw*vec2(1.3,1.))*26.);
      float y=u.y+(n(u,vec2(2.,7.),1.)-.5)*.10+ast*.035; float m=n(vec2(u.x,y),vec2(3.,64.),2.)*.5+n(vec2(u.x,y),vec2(5.,150.),4.)*.3+n(vec2(u.x,y),vec2(4.,22.),6.)*.35; float r=smoothstep(.90,.99,grat(vec2(u.x,y),vec2(3.,22.),9.));
      tief=1.-.45*r-.5*smoothstep(.35,.9,ast); return m*.55-r*.16-ast*.2; }`,
};
const GROSS = { fels:[1024,.050], sand:[1024,.040], wiese:[1024,.030], kruste:[1024,.050], laub:[512,.045], holz:[512,.030] };

export function maleRelief(renderer){
  const alt = renderer.getRenderTarget(), kam = new THREE.OrthographicCamera(-1,1,1,-1,0,1), sz = new THREE.Scene(), fl = new THREE.Mesh(new THREE.PlaneGeometry(2,2)); fl.frustumCulled = false; sz.add(fl);
  for(const [name,[g,stark]] of Object.entries(GROSS)){
    const z = new THREE.WebGLRenderTarget(g, g, { depthBuffer:false, generateMipmaps:true, minFilter:THREE.LinearMipmapLinearFilter, magFilter:THREE.LinearFilter, wrapS:THREE.RepeatWrapping, wrapT:THREE.RepeatWrapping, anisotropy:8 });
    fl.material = new THREE.ShaderMaterial({ depthTest:false, depthWrite:false, uniforms:{ uSchritt:{ value:1/g }, uStark:{ value:stark } },
      vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader:`${KOPF} ${H[name]} void main(){ float t,q; float a=hoehe(vUv,t), x=hoehe(vUv+vec2(uSchritt,0.),q), y=hoehe(vUv+vec2(0.,uSchritt),q);
        gl_FragColor=vec4(clamp((vec2(x,y)-a)/uSchritt*uStark*.5+.5,0.,1.),clamp(a,0.,1.),t); }` });
    fl.material.blending = THREE.NoBlending; renderer.setRenderTarget(z); renderer.render(sz,kam); fl.material.dispose(); relief[name].value = z.texture;
  }
  renderer.setRenderTarget(alt); fl.geometry.dispose();
}
