// Rauch, Funken, Glühwürmchen, Blütenblätter, Zzz: alles läuft ohne Speicher im Shader, zwei Zeichenaufrufe insgesamt.
import * as THREE from 'three';
import { uhr } from './stoffe.js';

export class Partikel {
  constructor(){ this.l = { normal:[], licht:[] }; }
  /** o: { ort:[x,y,z], streu:[x,y,z], weg:[x,y,z], n, dauer, gr:[von,bis], farbe, farbe2, deck, wirbel, form:0 weich|1 Funke|2 Blatt|3 z|4 Aschewolke , licht } */
  quelle(o){ for(let i=0;i<o.n;i++) this.l[o.licht?'licht':'normal'].push({ ...o, i }); return this; }
  baue(){
    const g = new THREE.Group();
    for(const art of ['normal','licht']){ const L=this.l[art]; if(!L.length) continue;
      const A = { position:3, weg:4, art:4, f1:4, f2:3 }, D={}; for(const k in A) D[k]=new Float32Array(L.length*A[k]);
      const c=new THREE.Color();
      L.forEach((o,k)=>{ const z=()=>Math.random()*2-1, s=o.streu||[0,0,0];
        D.position.set([o.ort[0]+z()*s[0],o.ort[1]+z()*s[1],o.ort[2]+z()*s[2]],k*3);
        D.weg.set([...o.weg.map(v=>v*(1+z()*.25)),o.dauer*(1+z()*.12)],k*4);
        D.art.set([(o.i+Math.random()*.6)/o.n, o.wirbel??.3, o.form??0, o.gr[0]],k*4);
        c.set(o.farbe); D.f1.set([c.r,c.g,c.b,o.deck??.5],k*4); c.set(o.farbe2||o.farbe); D.f2.set([c.r,c.g,c.b],k*3); D.position; o.g1=o.gr[1]; });
      const geo=new THREE.BufferGeometry(); for(const k in A) geo.setAttribute(k,new THREE.BufferAttribute(D[k],A[k])); geo.setAttribute('gr1',new THREE.BufferAttribute(new Float32Array(L.map(o=>o.g1)),1));
      const m=new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:art==='licht'?THREE.AdditiveBlending:THREE.NormalBlending, uniforms:{ uZeit:uhr, uHoehe:{ value:1 } },
        vertexShader:`attribute vec4 weg,art,f1; attribute vec3 f2; attribute float gr1; uniform float uZeit,uHoehe; varying vec4 vC; varying vec3 vA;
          void main(){ float a=fract(uZeit/weg.w+art.x), s=art.x*91.7+position.x*3.1; vec3 p=position+weg.xyz*a;
            p+=art.y*vec3(sin(uZeit*.7+s)+.5*sin(uZeit*1.9+s*2.),.4*sin(uZeit*1.1+s*3.),cos(uZeit*.6+s*1.7)+.5*sin(uZeit*1.6+s))*(.3+a);
            float al=smoothstep(0.,.15,a)*smoothstep(1.,.45,a); if(art.z==1.) al*=.65+.35*sin(uZeit*3.+s*7.);
            vC=vec4(mix(f1.rgb,f2,a),f1.a*al); vA=vec3(art.z,uZeit*(.6+fract(s))+s,s); vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m;
            gl_PointSize=min(620.,mix(art.w,gr1,a)*projectionMatrix[1][1]*uHoehe*.5/max(-m.z,.1)); }`,
        fragmentShader:`varying vec4 vC; varying vec3 vA;
          float zf(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
          float rau(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(zf(i),zf(i+vec2(1,0)),f.x),mix(zf(i+vec2(0,1)),zf(i+vec2(1,1)),f.x),f.y); }
          void main(){ vec2 p=gl_PointCoord*2.-1.; float r=length(p), a;
            if(vA.x<.5){ float k=.12*sin(atan(p.y,p.x)*5.+vA.z*9.)+.08*sin(atan(p.y,p.x)*3.-vA.z*4.); a=smoothstep(1.,.35,r+k)*smoothstep(1.,.85,r); vec3 c=vC.rgb*(1.04-.16*smoothstep(-.6,.8,p.y)); gl_FragColor=vec4(c,a*vC.a); }
            else if(vA.x<1.5){ a=smoothstep(1.,0.,r); gl_FragColor=vec4(vC.rgb,(a*a*.8+smoothstep(.35,.2,r)*.6)*vC.a); }
            else if(vA.x<2.5){ float s=sin(vA.y),c=cos(vA.y); p=mat2(c,-s,s,c)*p; p.y*=1.6+.9*sin(vA.y*1.7); a=smoothstep(.9,.75,length(p)); gl_FragColor=vec4(vC.rgb,a*vC.a); }
            else if(vA.x>3.5){ float w=vA.y*.18, sc=sin(w), cc=cos(w); vec2 q=mat2(cc,-sc,sc,cc)*p*1.9+vec2(fract(vA.z*.37)*40.,fract(vA.z*.61)*40.);   // quellende Aschewolke
              float n=rau(q)*.55+rau(q*2.1+3.)*.29+rau(q*4.3+7.)*.16; a=smoothstep(.95,.30,r+(.5-n)*1.15)*smoothstep(1.,.8,r);
              float licht=clamp((n-.5)*2.4+.5-p.y*.25+.12*sin(vA.z*5.),0.,1.); gl_FragColor=vec4(vC.rgb*mix(.42,1.45,licht),a*vC.a); }
            else { p*=1.25; p.x+=p.y*.1; float d=min(max(abs(abs(p.y)-.62)-.13,abs(p.x)-.62), max(abs(p.x+p.y*.9)-.2,abs(p.y)-.7)); a=smoothstep(.06,-.02,d); gl_FragColor=vec4(vC.rgb,a*vC.a); }
          }` });
      const p=new THREE.Points(geo,m); p.frustumCulled=false; p.renderOrder=art==='licht'?4:3; p.onBeforeRender=r=>{ m.uniforms.uHoehe.value=r.getRenderTarget()?.height ?? r.domElement.height; }; g.add(p); }
    return g;
  }
}
