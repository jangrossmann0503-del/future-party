// Die Stadt rund um die Glaskuppel: Straßenraster, Hochhäuser mit Glasfassaden, Parks, Verkehr am Boden und in der Luft, Ringbahn.
// Alles entsteht beim Laden aus Zahlen (feste Zufallsfolge, also immer dieselbe Stadt). Die Flugbahn aus anflug.js bleibt frei.
import * as THREE from 'three';
import { uhr } from './stoffe.js';
import { PLATZ, KUPPEL_R as KR } from './mass.js';
import { ACHSE, TOR, BRUECKE, strasse } from './anflug.js';
import { flieger as flugautos } from './flieger.js';
import { ringmetro } from './metro.js';

const TAU = Math.PI*2;
export const R0 = 118+PLATZ, BLOCK = 46, BAHN = 109+PLATZ;                    // erste Ringstraße, Abstand der Ringstraßen, Ringbahn
const RINGE = 13, ALLEE = 15, ALLEEZONE = 52;         // Ringe mit Häusern, halbe Straßenbreite der vier Prachtstraßen, Streifen daneben
const sektoren = k=>Math.floor(TAU*(k*BLOCK+R0+22)/52);
const ca = Math.cos(ACHSE), sa = Math.sin(ACHSE);
const stadtfein = { value:1 };

function mulberry(a){ return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const lin = h=>{ const c = new THREE.Color(h); return [c.r,c.g,c.b]; };

// ---------- Luftperspektive: Ferne wird dunstig, unten dichter als oben ----------
const DUNST_GLSL = `vec3 dunstig(vec3 c, vec3 w){ vec3 d=w-cameraPosition; float l=length(d); d/=l; float h=clamp(w.y/190.,0.,1.);
  float m=1.-exp(-pow(l/mix(560.,900.,h),1.55)); vec3 luft=mix(vec3(.93,.55,.50),vec3(.50,.38,.66),h*.75); luft=mix(luft,vec3(1.,.70,.48),pow(max(dot(normalize(d.xz+1e-4),normalize(vec2(-.52,.46))),0.),5.)*.45*(1.-h*.5));
  return mix(c,luft,min(m,.93)); }`;
/** hängt den Dunst an ein eingebautes Material */
function mitDunst(m, key, mehr){
  m.fog = false;
  m.onBeforeCompile = s=>{ s.uniforms.uZeit = uhr; s.uniforms.uStadtfein = stadtfein;
    s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWelt;').replace('#include <project_vertex>',`#include <project_vertex>
      { vec4 q=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        q=instanceMatrix*q;
      #endif
        vWelt=(modelMatrix*q).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec3 vWelt; uniform float uZeit, uStadtfein;\n${DUNST_GLSL}`).replace('#include <opaque_fragment>','{ float hl=dot(outgoingLight,vec3(.3,.6,.1)); outgoingLight=mix(vec3(hl),outgoingLight,1.12)*mix(.66,1.10,smoothstep(.0,.75,hl)); } outgoingLight=dunstig(max(outgoingLight,0.),vWelt);\n#include <opaque_fragment>');
    mehr?.(s); };
  m.customProgramCacheKey = ()=>'stadt-'+key; return m;
}

// ---------- Fassaden ----------
// aF = (Meter entlang der Wand, Meter über Grund, Stil, Zufall)
const GLAS=0, BAND=1, STEIN=2, RAUTE=3, LADEN=4, GLATT=5, DACH=6, GRUEN=7, LICHT=8;
function fassadenstoff(env){
  const m = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.6, metalness:0, envMap:env, envMapIntensity:1.15 });
  return mitDunst(m, 'fassade', s=>{
    s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aF; varying vec2 vF; flat varying vec2 vArt; varying vec3 vNW;').replace('#include <begin_vertex>','#include <begin_vertex>\n vF=aF.xy; vArt=aF.zw; vNW=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 vF; flat varying vec2 vArt; varying vec3 vNW;
      float zh(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*17.13); }
      float kante(float x,float b,float w){ return smoothstep(b+w,b-w*.2,min(x,1.-x)); }      // 1 nahe am Rand einer Zelle
      /** Zimmer hinter der Scheibe: Strahl in einen Kasten */
      vec3 zimmer(vec2 f, vec3 d, vec2 id, float seed){ vec3 g=vec3(3.,3.7,4.5), p=vec3(f*g.xy,0.); vec3 t=(step(0.,d)*g-p)/(d+vec3(1e-4)*sign(d+1e-6)); float z=min(t.x,min(t.y,t.z)); vec3 h=(p+d*z)/g;
        float r=zh(id+seed*77.); vec3 wand=mix(vec3(.95,.62,.34),vec3(.86,.78,.66),r); wand=mix(wand,vec3(.55,.72,.85),step(.86,r)); vec3 c;
        if(z==t.y) c = d.y>0. ? wand*.75+vec3(1.,.85,.6)*step(.32,h.z)*step(h.z,.62)*step(.2,h.x)*step(h.x,.8)*.9 : wand*.28;
        else if(z==t.z){ c=wand*(.55+.35*h.y); float mb=zh(floor(vec2(h.x*4.,1.))+id*3.1); c*=1.-.62*step(h.y,.18+mb*.38); }
        else c=wand*(.40+.25*h.y);
        return c*(1.-.35*h.z); }`)
    .replace('#include <color_fragment>',`#include <color_fragment>
      float st=floor(vArt.x+.5), seed=vArt.y, rauh=.62, met=0.; vec3 glut=vec3(0.), kipp=vec3(0.);
      vec3 NW=normalize(vNW), blick=normalize(vWelt-cameraPosition); vec3 farbeW=diffuseColor.rgb;
      if(st<4.5){
        vec2 zg = st<.5 ? vec2(1.5,3.7) : st<1.5 ? vec2(3.,3.7) : st<2.5 ? vec2(3.,3.7) : st<3.5 ? vec2(1.5,3.7) : vec2(5.,5.2);
        vec2 q=vF.xy/zg, id=floor(q), f=fract(q), w=fwidth(q)*.7; float fern=smoothstep(.22,.75,max(w.x,w.y));
        float scheibe, rahmen; vec3 rahmenF=farbeW;
        if(st<.5){ float br=kante(f.y,.0,w.y)*0.+smoothstep(.20+w.y,.20-w.y,f.y); scheibe=1.-kante(f.x,.035,w.x); rahmen=1.-scheibe; rahmenF=mix(farbeW*.55+.10,vec3(.75,.74,.80),step(.6,seed)); farbeW*=mix(1.,.42,br); }
        else if(st<1.5){ scheibe=smoothstep(.36-w.y,.36+w.y,f.y)*smoothstep(1.,1.-w.y*2.,f.y); scheibe*=1.-kante(f.x,.018,w.x)*.8; rahmen=1.-scheibe; rahmenF=farbeW*(1.-.35*smoothstep(.30,.36,f.y)); }
        else if(st<2.5){ float a=.20+.06*step(.5,fract(seed*7.)); scheibe=smoothstep(a-w.x,a+w.x,min(f.x,1.-f.x))*smoothstep(.20-w.y,.20+w.y,f.y)*smoothstep(.86+w.y,.86-w.y,f.y); rahmen=1.-scheibe; rahmenF=farbeW*(.94+.12*zh(floor(vF.xy*vec2(1.,2.))));
          rahmenF*=1.-.25*smoothstep(.03+w.y,.03,f.y); }
        else if(st<3.5){ vec2 r2=vec2(vF.x/11.+vF.y/17.,vF.x/11.-vF.y/17.), rw=fwidth(r2); float dg=max(kante(fract(r2.x),.05,rw.x),kante(fract(r2.y),.05,rw.y)); scheibe=(1.-kante(f.x,.03,w.x))*(1.-dg); rahmen=1.-scheibe; rahmenF=mix(farbeW*.5+.1,vec3(.88,.87,.92),dg); farbeW*=mix(1.,.5,smoothstep(.16+w.y,.16-w.y,f.y)); }
        else { scheibe=smoothstep(.10-w.y,.10+w.y,f.y)*smoothstep(.80+w.y,.80-w.y,f.y)*(1.-kante(f.x,.03,w.x)); rahmen=1.-scheibe; rahmenF=farbeW; }
        float mittel = st<.5 ? .90 : st<1.5 ? .60 : st<2.5 ? .36 : st<3.5 ? .74 : .65; scheibe=mix(scheibe,mittel,fern);
        // Glas: dunkel getönt, spiegelt Himmel und die Silhouette gegenüber, jede Scheibe steht minimal anders
        vec3 glasF = st<.5||(st>2.5&&st<3.5) ? farbeW : vec3(.20,.25,.34);
        vec2 kr=vec2(zh(id+seed*31.),zh(id*1.7+seed*17.))-.5; kipp=vec3(-NW.z*kr.x,kr.y,NW.x*kr.x)*.035*scheibe*(1.-fern);
        vec3 R=reflect(blick,normalize(NW+kipp)); float az=atan(R.z,R.x)*9.+seed*40., sil=.06+.30*zh(vec2(floor(az),3.))*step(.3,zh(vec2(floor(az),9.))); glasF*=mix(.34,1.,smoothstep(sil-.03,sil+.03,R.y+.04));
        // Zimmer mit Licht
        vec2 zr=vec2(vF.x/3.,vF.y/zg.y), zi=floor(zr); float an=step(st>3.5?.12:.80-.16*seed,zh(zi+seed*133.)*.75+.25*zh(vec2(zi.y,seed*50.)));
        vec3 innen=vec3(.86,.58,.34)*.62; if(uStadtfein>.5&&fern<.9&&an>.5){ vec3 T=vec3(-NW.z,0.,NW.x); vec3 dr=vec3(dot(blick,T),blick.y,-dot(blick,NW)); innen=mix(zimmer(fract(zr),dr,zi,seed),innen,fern); }
        float schraeg=1.-pow(1.-abs(dot(blick,NW)),3.); glut=innen*an*scheibe*schraeg*(st>3.5?.85:.62);
        diffuseColor.rgb=mix(rahmenF,glasF,scheibe); rauh=mix(.55,.07,scheibe); met=mix(0.,.82,scheibe)*(1.-an*.45);
        diffuseColor.rgb*=mix(1.,mix(.55,1.,smoothstep(0.,16.,vF.y)),1.-scheibe*.4);
      } else if(st<5.5){ rauh=.42; diffuseColor.rgb*=.94+.08*step(.03,fract(vF.y/1.8)); }
      else if(st<6.5){ vec2 q=fract(vWelt.xz/2.4); diffuseColor.rgb*=.86+.14*step(.04,min(q.x,q.y))+.06*zh(floor(vWelt.xz/2.4)); rauh=.9; }
      else if(st<7.5){ float n=zh(floor(vWelt.xz*1.3)); diffuseColor.rgb*=.75+.5*n; rauh=1.; }
      else { glut=farbeW; diffuseColor.rgb*=.1; }`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=rauh;').replace('#include <metalnessmap_fragment>','float metalnessFactor=met;')
    .replace('#include <normal_fragment_maps>','normal=normalize(normal+mat3(viewMatrix)*kipp);')
    .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=glut;');
  });
}

// ---------- Baukasten: Grundriss hochziehen ----------
class Bauplatz {
  constructor(n){ this.st = Array.from({ length:n }, ()=>({ P:[], N:[], F:[], C:[], I:[] })); this.n = n; }
  /** Stelle: Mitte x,z und Drehung (lokale x-Achse zeigt in Richtung w) */
  an(x,z,w){ this.x=x; this.z=z; this.c=Math.cos(w); this.s=Math.sin(w); this.b=this.st[Math.floor(((Math.atan2(z,x)/TAU+1)%1)*this.n)%this.n]; return this; }
  _p(p){ return [this.x+p[0]*this.c-p[1]*this.s, this.z+p[0]*this.s+p[1]*this.c]; }
  /** Grundriss (gegen den Uhrzeigersinn) von y0 bis y1. form(t)→Maßstab, dreh Verdrehung über die Höhe, neig Schräge der Oberkante */
  zug(poly, y0, y1, { stil=GLAS, farbe=[1,1,1], seed=.5, seg=1, form, dreh=0, neig=0, glatt=false, dach=DACH, dachfarbe, attika=.9 }={}){
    const b=this.b, n=poly.length, ring=[], per=[0]; for(let i=0;i<n;i++) per.push(per[i]+Math.hypot(poly[(i+1)%n][0]-poly[i][0], poly[(i+1)%n][1]-poly[i][1]));
    const tief=Math.max(...poly.map(p=>Math.abs(p[1])),1);
    for(let k=0;k<=seg;k++){ const t=k/seg, m=form?form(t):1, d=dreh*t, c=Math.cos(d), s=Math.sin(d);
      ring.push(poly.map(p=>{ const x=p[0]*m, z=p[1]*m, [X,Z]=this._p([x*c-z*s, x*s+z*c]); return [X, y0+(y1-y0)*t+(k===seg?neig*(p[1]/tief):0), Z]; })); }
    const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], kr=(a,b)=>{ const r=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], l=Math.hypot(...r)||1; return [r[0]/l,r[1]/l,r[2]/l]; };
    for(let i=0;i<n;i++){ const j=(i+1)%n, o=b.P.length/3;
      for(let k=0;k<=seg;k++) for(const [q,u] of [[i,per[i]],[j,per[i+1]]]){ const p=ring[k][q], hoch=sub(ring[Math.min(seg,k+1)][q], ring[Math.max(0,k-1)][q]); if(neig) hoch.splice(0,3,0,1,0);
        const v=glatt ? sub(ring[k][(q+1)%n],ring[k][(q+n-1)%n]) : sub(ring[k][j],ring[k][i]); b.P.push(...p); b.N.push(...kr(hoch,v)); b.F.push(u,p[1],stil,seed); b.C.push(...farbe); }
      for(let k=0;k<seg;k++){ const a=o+k*2; b.I.push(a,a+2,a+1, a+1,a+2,a+3); } }
    if(dach!=null) this.dach(ring[seg], dach, dachfarbe||[.34,.32,.38], farbe, seed, attika, stil);
    return this;
  }
  dach(r, art, farbe, rand, seed, tief, stil){
    const b=this.b, n=r.length, mx=r.reduce((a,p)=>a+p[0],0)/n, mz=r.reduce((a,p)=>a+p[2],0)/n, my=r.reduce((a,p)=>a+p[1],0)/n, R=Math.hypot(r[0][0]-mx,r[0][2]-mz), f=Math.max(.5,1-.7/R);
    const rf=stil===GLAS||stil===RAUTE ? [.62,.62,.68] : rand, inn=r.map(p=>[mx+(p[0]-mx)*f, p[1], mz+(p[2]-mz)*f]);
    const setz=(p,nn,fa,s)=>{ b.P.push(...p); b.N.push(...nn); b.F.push(0,p[1],s,seed); b.C.push(...fa); return b.P.length/3-1; };
    for(let i=0;i<n;i++){ const j=(i+1)%n, a=setz(r[i],[0,1,0],rf,GLATT), c=setz(r[j],[0,1,0],rf,GLATT), d=setz(inn[i],[0,1,0],rf,GLATT), e=setz(inn[j],[0,1,0],rf,GLATT); b.I.push(a,d,c, c,d,e);
      if(tief){ const nx=mx-(inn[i][0]+inn[j][0])/2, nz=mz-(inn[i][2]+inn[j][2])/2, l=Math.hypot(nx,nz)||1, N=[nx/l,0,nz/l], u=p=>[p[0],p[1]-tief,p[2]], g=setz(inn[i],N,rf,GLATT), h=setz(inn[j],N,rf,GLATT), k=setz(u(inn[i]),N,rf,GLATT), q=setz(u(inn[j]),N,rf,GLATT); b.I.push(g,k,h, h,k,q); } }
    const m=setz([mx,my-tief,mz],[0,1,0],farbe,art), q=inn.map(p=>setz([p[0],p[1]-tief,p[2]],[0,1,0],farbe,art)); for(let i=0;i<n;i++) b.I.push(m,q[(i+1)%n],q[i]);
  }
  netze(stoff){ return this.st.filter(b=>b.I.length).map(b=>{ const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(b.P,3)); g.setAttribute('normal',new THREE.Float32BufferAttribute(b.N,3)); g.setAttribute('aF',new THREE.Float32BufferAttribute(b.F,4)); g.setAttribute('color',new THREE.Float32BufferAttribute(b.C,3)); g.setIndex(b.I); g.computeBoundingSphere(); return new THREE.Mesh(g,stoff); }); }
}
const eck = (w,d)=>[[w/2,-d/2],[w/2,d/2],[-w/2,d/2],[-w/2,-d/2]];
const rund = (w,d,r,k=4)=>{ const o=[]; for(const [x,z,a] of [[w/2-r,d/2-r,0],[-w/2+r,d/2-r,1],[-w/2+r,-d/2+r,2],[w/2-r,-d/2+r,3]]) for(let i=0;i<=k;i++){ const q=(a+i/k)*Math.PI/2; o.push([x+Math.cos(q)*r,z+Math.sin(q)*r]); } return o; };
const oval = (a,b,n=28)=>Array.from({ length:n },(_,i)=>[Math.cos(i/n*TAU)*a/2,Math.sin(i/n*TAU)*b/2]);

const GLASF = ['#7FA6D8','#6FB6D6','#8E9BE0','#9C93DC','#62B9BE','#D9A184','#4F7FC4','#8FB4D6'].map(lin);
const PUTZ = ['#F4EFEA','#E9DDD6','#D9C3B8','#C98F78','#F7F3F6','#CFC7D8','#B9705E','#E8CDB0'].map(lin);
const HELL = ['#F6F3F8','#ECE6EE','#DDE3EE'].map(lin), WIESE = lin('#4E9A5B'), DUNKEL = lin('#3A3C52');

// ---------- Haustypen: w breit, d tief, h hoch ----------
function haus(B, r, typ, x, z, a, w, d, h){
  const p = l=>l[(r()*l.length)|0], s = r(), glas = p(GLASF), putz = p(PUTZ), hell = p(HELL); B.an(x,z,a);
  const kasten = (dx,dz,bw,bd,y,bh,o)=>B.zug(eck(bw,bd).map(q=>[q[0]+dx,q[1]+dz]),y,y+bh,{ stil:GLATT, farbe:lin('#9A9AAA'), seed:s, attika:0, dachfarbe:[.42,.42,.48], ...o });
  const technik = (y,bw,bd)=>{ kasten((r()-.5)*bw*.3,(r()-.5)*bd*.3,bw*.34,bd*.30,y-.9,2.6+r()*1.6); kasten(bw*.24*(r()<.5?-1:1),bd*.22,bw*.14,bd*.18,y-.9,1.7); if(h>95&&r()<.6) kasten(0,0,.7,.7,y,14+r()*16); };
  const sockel = (hh,f=1.0)=>B.zug(eck(w*f,d*f),-.3,hh,{ stil:LADEN, farbe:hell, seed:s, dach:GRUEN, dachfarbe:WIESE });
  if(typ==='flach'){                                  // Wohnhof mit Terrassen
    const st = 2+(r()*2|0), art = r()<.55?BAND:STEIN, f = art===BAND?hell:putz; let y=-.3, ww=w, dd=d, hh=h/st;
    for(let i=0;i<st;i++){ B.zug(rund(ww,dd,2.2,3),y,y+hh+.3,{ stil:i?art:LADEN, farbe:f, seed:s+i*.01, dach:r()<.7?GRUEN:DACH, dachfarbe:WIESE }); y+=hh; ww*=.80; dd*=.84; }
    technik(y,ww,dd); }
  else if(typ==='scheibe'){ sockel(7); B.zug(rund(w*.80,d*.62,1.6,3),6,h*.55,{ stil:GLAS, farbe:glas, seed:s, dach:null }); B.zug(rund(w*.76,d*.58,1.6,3),h*.55,h*.55+3.4,{ stil:GLATT, farbe:DUNKEL, dach:null }); B.zug(rund(w*.80,d*.62,1.6,3),h*.55+3.4,h,{ stil:GLAS, farbe:glas, seed:s }); technik(h,w*.7,d*.5); }
  else if(typ==='stufen'){ sockel(6); let y=5, ww=w*.88, dd=d*.88; const n=3+(r()*2|0); for(let i=0;i<n;i++){ const hh=(h-5)*[.42,.27,.19,.12][i]/(n===3?.88:1); B.zug(eck(ww,dd),y,y+hh,{ stil:STEIN, farbe:putz, seed:s, dach:i<n-1&&r()<.6?GRUEN:DACH, dachfarbe:i<n-1?WIESE:undefined }); y+=hh; ww*=.78; dd*=.78; } technik(y,ww,dd); if(h>70) B.zug(eck(1.4,1.4),y,y+h*.16,{ stil:GLATT, farbe:hell, form:t=>1-t*.85, attika:0 }); }
  else if(typ==='rund'){ const q=Math.min(w,d); sockel(6); B.zug(oval(q*.84,q*.84),5,h,{ stil:BAND, farbe:hell, seed:s, glatt:true }); B.zug(oval(q*.5,q*.5),h-.9,h+5,{ stil:GLAS, farbe:glas, seed:s, glatt:true }); technik(h+5,q*.4,q*.4); }
  else if(typ==='dreh'){ const q=Math.min(w,d)*.80, n=Math.round(h/5); sockel(6); B.zug(rund(q,q,q*.22,3),5,h,{ stil:r()<.5?GLAS:BAND, farbe:r()<.5?glas:hell, seed:s, seg:n, dreh:(r()<.5?-1:1)*(1.1+r()*.6), form:t=>1-t*.22 }); }
  else if(typ==='zapfen'){ const q=Math.min(w,d)*.92; B.zug(oval(q,q,32),-.3,h,{ stil:RAUTE, farbe:glas, seed:s, glatt:true, seg:18, form:t=>.80+.30*Math.sin(Math.min(1,t*1.12)*2.5)-.92*Math.pow(t,5), attika:0 }); }
  else if(typ==='schraeg'){ sockel(6); B.zug(eck(w*.74,d*.70),5,h,{ stil:GLAS, farbe:glas, seed:s, neig:Math.min(h*.13,12), attika:.2, dachfarbe:[.20,.26,.38] }); for(const k of [-1,1]) for(const u of [-1,1]) B.zug(eck(.9,.9).map(q=>[q[0]+k*w*.37,q[1]+u*d*.35]),0,h+u*Math.min(h*.13,12)+.4,{ stil:GLATT, farbe:hell, attika:0 }); }
  else if(typ==='zwilling'){ sockel(8); for(const k of [-1,1]){ const hh=k<0?h:h*.88; B.zug(rund(w*.34,d*.70,3,4).map(q=>[q[0]+k*w*.27,q[1]]),7,hh,{ stil:GLAS, farbe:glas, seed:s+k*.03, glatt:false }); } kasten(0,0,w*.3,d*.32,h*.58,5,{ stil:GLAS, farbe:glas }); }
}

/** Boden: Ringstraßen, Prachtstraßen, Gehwege, Parks und der helle Platz um die Kuppel */
function boden(parks){
  const mat = new THREE.ShaderMaterial({ uniforms:{ uZeit:uhr, uPark:{ value:parks } },
    vertexShader:`varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:`varying vec3 vW; uniform float uZeit; uniform sampler2D uPark; ${DUNST_GLSL}
      float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*17.13); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float in_(float d,float b,float w){ return smoothstep(b+w,b-w,d); }
      void main(){ vec2 p=vW.xz; float r=length(p), a=atan(p.y,p.x), w=fwidth(r)*.8+.015; vec2 q=vec2(p.x*${ca.toFixed(5)}+p.y*${sa.toFixed(5)}, -p.x*${sa.toFixed(5)}+p.y*${ca.toFixed(5)});
        float quer=min(abs(q.x),abs(q.y)), laengs=max(abs(q.x),abs(q.y));
        vec3 asphalt=vec3(.052,.050,.072)*(.9+.2*n(p*.7)), geh=vec3(.44,.40,.44)*(.92+.10*h(floor(p/1.4))), c;
        if(r<${R0-6}.){                                          // Platz: heller Stein, Goldlinien, Wasserbecken
          float ri=(r-${KR}.)/3.2, an=a/6.28319*320.; vec2 z=vec2(fract(ri),fract(an+.5*mod(floor(ri),2.))); float fu=max(in_(min(z.x,1.-z.x)*3.2,.05,w),in_(min(z.y,1.-z.y)*r*.0196,.05,w));
          c=mix(vec3(.60,.50,.50),vec3(.74,.64,.62),h(vec2(floor(ri),floor(an+.5*mod(floor(ri),2.))))); c=mix(c,vec3(.34,.28,.34),fu*.6);
          float achse=in_(quer,9.,w); c=mix(c,vec3(.24,.21,.32)*(.9+.2*h(floor(q/2.))),achse*.9);
          float becken=in_(abs(r-${97+PLATZ}.),4.2,w)*smoothstep(12.,12.4,quer)*step(.12,abs(fract(a/6.28319*20.+.5)-.5)); float bk=in_(abs(r-${97+PLATZ}.),3.8,w)*smoothstep(12.6,13.,quer)*step(.135,abs(fract(a/6.28319*20.+.5)-.5));
          vec3 v=normalize(vW-cameraPosition); float wl=n(p*1.1+uZeit*.35)+n(p*2.3-uZeit*.5); float fr=.12+.88*pow(1.-abs(v.y),4.);
          c=mix(c,vec3(.86,.82,.86),becken); c=mix(c,mix(vec3(.02,.20,.30),vec3(.95,.62,.58),clamp(fr*(.7+.3*wl),0.,1.)),bk);
          float gold=max(in_(abs(r-${90+PLATZ}.2),.16,w),in_(abs(r-${104+PLATZ}.),.16,w)); gold=max(gold,in_(abs(quer-9.),.14,w)); c=mix(c,vec3(.95,.62,.22),gold*.85);
        } else {
          float rr=(r-${R0}.)/${BLOCK}., k=floor(rr), rf=fract(rr), N=floor(6.28319*(k*${BLOCK}.+${R0+22}.)/52.), ar=(a/6.28319+.5)*N, sf=fract(ar), breit=r*6.28319/N;
          float dR=min(rf,1.-rf)*${BLOCK}., dA=min(sf,1.-sf)*breit; bool zone=quer<${ALLEEZONE}.&&r>${R0}.; if(zone) dA=99.; float dS=min(dR,dA);
          float park=zone ? 0. : texelFetch(uPark,ivec2(int(clamp(k,0.,31.)),int(floor(ar))),0).r; if(k<.5&&zone) park=1.; if(k>float(${RINGE-1})) park=step(.55,h(vec2(k,floor(ar))));
          float weg=in_(abs(n(p*.05+4.)-.5),.035,.006+w*.02);
          vec3 gr=mix(vec3(.07,.21,.07),vec3(.17,.33,.09),n(p*.10)); gr*=.86+.28*n(p*1.7); gr=mix(gr,vec3(.62,.50,.40),weg);
          vec3 pl=mix(vec3(.36,.32,.38),vec3(.46,.40,.44),h(floor(p/2.8)));
          c=mix(pl,gr,park); c=mix(c,geh,in_(dS,8.6,w)); c=mix(c,vec3(.75,.71,.74),in_(abs(dS-6.1),.16,w)); c=mix(c,asphalt,in_(dS,6.,w));
          float mk=in_(abs(dS),.10,w)*step(.5,fract((dR<dA?a*r:r)/7.)); mk=max(mk,in_(abs(dS-5.5),.07,w));
          float kreuz=max(dR,dA), zebra=step(7.4,kreuz)*step(kreuz,10.4)*step(.5,fract((dR<dA?dR:dA)/1.1)); mk=mix(mk,zebra,step(kreuz,11.2)); mk*=step(6.2,kreuz);
          c=mix(c,vec3(.78,.74,.72),mk*in_(dS,5.9,w)*(1.-smoothstep(.3,1.2,w))*.85);
          // Prachtstraße mit Grünstreifen
          if(r>${R0-6}.){ float s=in_(quer,${ALLEE}.,w); c=mix(c,geh*1.08,in_(quer,${ALLEE+5}.,w)); c=mix(c,vec3(.95,.62,.22),in_(abs(quer-${ALLEE+.6}),.18,w)*.8); c=mix(c,asphalt,s); float sp=max(in_(abs(quer-9.),.09,w)*step(.5,fract(laengs/9.)),in_(abs(quer-14.4),.09,w)); c=mix(c,vec3(.80,.76,.74),sp*(1.-smoothstep(.3,1.2,w))*.85);
            float gruen=in_(quer,3.,w)*step(6.4,dR); c=mix(c,vec3(.80,.76,.78),in_(quer,3.3,w)*step(6.1,dR)); c=mix(c,vec3(.10,.27,.09)*(.8+.4*n(p*1.9)),gruen); }
        }
        c*=mix(.62,1.05,smoothstep(100.,150.,r)*0.+.9); gl_FragColor=vec4(dunstig(c*1.35,vW),1.); }` });
  const g = new THREE.RingGeometry(KR, 2600, 160, 14); g.rotateX(-Math.PI/2); const m = new THREE.Mesh(g, mat); m.position.y = -.25; m.frustumCulled = false; return m;
}

// ---------- Verkehr: fährt komplett im Vertex-Shader ----------
/** Fahrende Autos. teil: 0 Lack, 1 Glas, 2 Scheinwerfer, 3 Rücklicht. Die fliegenden stehen in flieger.js, die Metros in metro.js. */
function wagen(){
  const P=[], N=[], T=[], quader=(x0,x1,y0,y1,z,t,ein=0,vor=0,hin=0)=>{ const g=new THREE.BoxGeometry(1,1,1).toNonIndexed(), p=g.attributes.position; for(let i=0;i<p.count;i++){ const oben=p.getY(i)>0, v=p.getX(i)>0; p.setXYZ(i, (v?x1-(oben?vor:0):x0+(oben?hin:0)), oben?y1:y0, p.getZ(i)*2*(z-(oben?ein:0))); } g.computeVertexNormals(); P.push(...p.array); N.push(...g.attributes.normal.array); for(let i=0;i<p.count;i++) T.push(t); };
  quader(-2.2,2.25,.30,.86,.92,0,.06,.12,.05); quader(-1.75,1.25,.84,1.42,.82,1,.18,.95,.5); quader(-1.95,2.0,.02,.34,.86,1); quader(2.2,2.28,.52,.70,.78,2); quader(-2.23,-2.17,.55,.72,.80,3);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3)); g.setAttribute('aTeil',new THREE.Float32BufferAttribute(T,1)); return g;
}
function verkehr(g, L, env){       // L: [art 0 Ring | 1..4 Prachtstraße, radius bzw. Querlage, Start, Tempo, Höhe, Farbe]
  const A=new Float32Array(L.length*4), B=new Float32Array(L.length), C=new Float32Array(L.length*3); L.forEach((l,i)=>{ A.set([l[0],l[1],l[2],l[3]],i*4); B[i]=l[4]; C.set(l[5],i*3); });
  g.setAttribute('aBahn',new THREE.InstancedBufferAttribute(A,4)); g.setAttribute('aHoehe',new THREE.InstancedBufferAttribute(B,1)); g.setAttribute('aLack',new THREE.InstancedBufferAttribute(C,3)); g.instanceCount=L.length; g.userData.voll=L.length;
  const m = mitDunst(new THREE.MeshStandardMaterial({ roughness:.28, metalness:.35, envMap:env, envMapIntensity:1.1 }), 'verkehr', s=>{
    s.vertexShader = s.vertexShader.replace('#include <common>',`#include <common>
      uniform float uZeit; attribute vec4 aBahn; attribute float aHoehe,aTeil; attribute vec3 aLack; varying vec3 vLack; varying float vTeil; vec3 ort; vec2 vorn;
      void fahre(){ if(aBahn.x<.5){ float w=aBahn.z+uZeit*aBahn.w/aBahn.y; vec2 e=vec2(cos(w),sin(w)); ort=vec3(e.x*aBahn.y,aHoehe,e.y*aBahn.y); vorn=vec2(-e.y,e.x)*sign(aBahn.w); }
        else { float w=${ACHSE.toFixed(5)}+(aBahn.x-1.)*1.5707963; vec2 e=vec2(cos(w),sin(w)); float s=mod(aBahn.z+uZeit*aBahn.w,560.)+${126+PLATZ}.; ort=vec3(e.x*s-e.y*aBahn.y,aHoehe,e.y*s+e.x*aBahn.y); vorn=e*sign(aBahn.w); } }
      vec3 stelle(vec3 p){ return vec3(vorn.x*p.x-vorn.y*p.z,p.y,vorn.y*p.x+vorn.x*p.z); }`)
      .replace('#include <beginnormal_vertex>','fahre(); vec3 objectNormal=stelle(normal);').replace('#include <begin_vertex>','vec3 transformed=ort+stelle(position); vLack=aLack; vTeil=aTeil; ');
    s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vLack; varying float vTeil;').replace('#include <color_fragment>',`diffuseColor.rgb=vTeil<.5?vLack:vec3(.02,.025,.04);`)
      .replace('#include <emissivemap_fragment>','if(vTeil>2.5) totalEmissiveRadiance+=vec3(1.1,.05,.06); else if(vTeil>1.5) totalEmissiveRadiance+=vec3(1.25,1.12,.90);'); });
  const n = new THREE.Mesh(g, m); n.frustumCulled = false; return n;
}

/** dieselbe Bahn wie im Shader, für die Flugautos: setzt x, z und Richtung vx, vz */
function fahrt(l, t, o){
  if(l[0]<.5){ const w=l[2]+t*l[3]/l[1], c=Math.cos(w), s=Math.sin(w), v=Math.sign(l[3]); o.x=c*l[1]; o.z=s*l[1]; o.vx=-s*v; o.vz=c*v; }
  else { const w=ACHSE+(l[0]-1)*Math.PI/2, c=Math.cos(w), s=Math.sin(w), v=Math.sign(l[3]), r=(((l[2]+t*l[3])%560)+560)%560+126+PLATZ; o.x=c*r-s*l[1]; o.z=s*r+c*l[1]; o.vx=c*v; o.vz=s*v; }
}

function bildschirm(male){ const c=document.createElement('canvas'); c.width=512; c.height=768; male(c.getContext('2d'),512,768); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; return t; }

/** Baut die Stadt. bahn: Punkte der Kamerafahrt, die frei bleiben müssen. env: Himmelsspiegelung. luft: darf Flugbahnen verlegen */
export function stadt({ env, bahn=[], luft=l=>l }){
  const g = new THREE.Group(), r = mulberry(2099), B = new Bauplatz(10), park = new Uint8Array(32*128), baeume = [], leuchten = [], tops = [];
  /** höchste Dachhöhe an dieser Stelle, damit die Kamera nirgends anstößt */
  const frei = (x,z,rad)=>{ let h=1e3; for(const p of bahn){ const d=Math.hypot(p.x-x,p.z-z); if(d<rad+9) h=Math.min(h,p.y-9); } return h; };
  const quer = (x,z)=>Math.min(Math.abs(x*ca+z*sa),Math.abs(-x*sa+z*ca));
  const setze = (typ,x,z,a,w,d,h)=>{ const rad=Math.hypot(w,d)/2, m=frei(x,z,rad); h=Math.min(h,m); if(h<7) return false; if(h<24&&typ!=='flach') typ='flach'; haus(B,r,typ,x,z,a,w,d,h); if(h>105) tops.push([x,h+1,z]); return true; };
  const baum = (x,z,s=1)=>{ if(quer(x,z)>ALLEE+1.5||quer(x,z)<2.6) baeume.push([x,z,s]); };
  // Häuserblöcke zwischen den Ringstraßen
  for(let k=0;k<RINGE;k++){ const N=sektoren(k), rm=R0+BLOCK*k+BLOCK/2, breit=rm*TAU/N-18, tief=BLOCK-18;
    for(let j=0;j<N;j++){ const a=((j+.5)/N-.5)*TAU, x=Math.cos(a)*rm, z=Math.sin(a)*rm; if(quer(x,z)<ALLEEZONE+breit*.36) continue;
      const gruen = r()<(k===0?.42:k<8?.22:.12); if(gruen){ park[j*32+k]=255; const n=k<7?11:0; for(let i=0;i<n;i++){ const u=(r()-.5)*breit, v=(r()-.5)*tief; baum(x-Math.sin(a)*u+Math.cos(a)*v, z+Math.cos(a)*u+Math.sin(a)*v, .8+r()*.7); } continue; }
      const zentrum=.5+.5*Math.sin(a*3.+1.7), z0=r(), h = k===0 ? 12+z0*15 : k===1 ? 18+z0*28 : 26+z0*46+k*(5+zentrum*13)*(.4+z0*.9)+(r()<.05?70:0);
      const typen = h<34 ? ['flach','flach','scheibe'] : ['scheibe','stufen','rund','dreh','zapfen','schraeg','zwilling','stufen','scheibe'], typ=typen[(r()*typen.length)|0];
      if(k<6&&h<90&&r()<.55){ const ww=breit/2-2; for(const s of [-1,1]){ const u=s*(ww/2+1.5); setze(typen[(r()*typen.length)|0], x-Math.sin(a)*u, z+Math.cos(a)*u, a, tief*.92, ww, h*(s<0?1:.55+r()*.4)); } }
      else setze(typ,x,z,a,tief,Math.min(breit,40),h);
      if(k<4) for(const s of [-1,1]) for(const u of [-.42,0,.42]) baum(x+Math.cos(a)*s*(tief/2+2.4)-Math.sin(a)*breit*u, z+Math.sin(a)*s*(tief/2+2.4)+Math.cos(a)*breit*u, .55+r()*.25);
    } }
  // Türme entlang der vier Prachtstraßen
  const reihe=[0,30,58,84,118,96,140,112,165,130,150,170,140], typA=['','flach','stufen','scheibe','zwilling','rund','dreh','schraeg','zapfen','scheibe','stufen','dreh','rund'];
  for(let q=0;q<4;q++) for(let k=1;k<RINGE;k++) for(const s of [-1,1]){ const w=ACHSE+q*Math.PI/2, rm=R0+BLOCK*k+BLOCK/2, l=s*(ALLEE+19.5), x=Math.cos(w)*rm-Math.sin(w)*l, z=Math.sin(w)*rm+Math.cos(w)*l;
    const bruecke = q===0&&k===4, h=(reihe[k]*(.86+r()*.3))*(q?.92:1); if(bruecke){ haus(B,r,'scheibe',x,z,w,29,27,Math.min(frei(x,z,18),104+s*10)); continue; }
    setze(typA[(k+(s>0?0:4)+q*3-1)%12+1],x,z,w,28,27,h); }
  { const p=strasse(BRUECKE.r,0,0); B.an(p.x,p.z,ACHSE); B.zug(eck(5.5,50),BRUECKE.y,BRUECKE.y+5.4,{ stil:GLAS, farbe:GLASF[1], seed:.3, dach:GRUEN, dachfarbe:WIESE }); B.zug(eck(6.3,50),BRUECKE.y-.7,BRUECKE.y,{ stil:GLATT, farbe:HELL[0], attika:0 }); }
  // Ringbahn um den Platz
  { const n=76; for(let i=0;i<n;i++){ const a=(i+.5)/n*TAU, x=Math.cos(a)*BAHN, z=Math.sin(a)*BAHN; if(quer(x,z)<12) continue; B.an(x,z,a); B.zug(eck(.9,1.5),-.3,6.6,{ stil:GLATT, farbe:HELL[1], attika:0 }); B.zug(eck(3.6,1.7),6.6,7.3,{ stil:GLATT, farbe:HELL[0], attika:0, form:t=>.75+t*.25 }); }
    const m=250; for(let i=0;i<m;i++){ const a=(i+.5)/m*TAU, x=Math.cos(a)*BAHN, z=Math.sin(a)*BAHN; B.an(x,z,a); B.zug(eck(2.6,BAHN*TAU/m*1.02),7.3,8.1,{ stil:GLATT, farbe:HELL[0], attika:0, dachfarbe:[.20,.20,.28] }); } }
  // Tor über der Prachtstraße
  const fas = fassadenstoff(env), bauten = B.netze(fas); g.add(...bauten);
  const pt = new THREE.DataTexture(park,32,128,THREE.RedFormat); pt.needsUpdate = true; const bodenNetz = boden(pt); g.add(bodenNetz);
  const gold = mitDunst(new THREE.MeshStandardMaterial({ color:'#FFC45A', roughness:.22, metalness:.9, envMap:env, envMapIntensity:1.4 }),'gold'), weiss = mitDunst(new THREE.MeshStandardMaterial({ color:'#F1EDF6', roughness:.35, metalness:.1, envMap:env }),'weiss');
  { const t=new THREE.Group(), p=strasse(TOR.r,0,TOR.y); t.position.copy(p); t.lookAt(0,TOR.y,0); const ring=(R,d,m,z,n=6)=>{ const q=new THREE.Mesh(new THREE.TorusGeometry(R,d,n,96),m); q.position.z=z; if(n===6) q.geometry.rotateZ(0); t.add(q); };
    ring(TOR.radius,1.5,weiss,0,10); ring(TOR.radius-.2,.55,gold,1.35,10); ring(TOR.radius-.2,.55,gold,-1.35,10); ring(TOR.radius-1.55,.10,new THREE.MeshBasicMaterial({ color:'#FFE3B0' }),0,8); g.add(t); }
  // Prachtstraße: Baumreihen und Laternen
  for(let q=0;q<4;q++){ const w=ACHSE+q*Math.PI/2; for(let s=128+PLATZ;s<(q?330:560)+PLATZ;s+=9){ if(Math.min((s-R0)%BLOCK,BLOCK-(s-R0)%BLOCK)<8) continue; for(const l of [0,-ALLEE-3.2,ALLEE+3.2]) if(!(q===0&&l===0)||s<150+PLATZ) baeume.push([Math.cos(w)*s-Math.sin(w)*l, Math.sin(w)*s+Math.cos(w)*l, l?.62:.5]);
      for(const l of [-ALLEE-1.3,ALLEE+1.3]) if(s%18<9) leuchten.push([Math.cos(w)*s-Math.sin(w)*l, Math.sin(w)*s+Math.cos(w)*l, w+(l>0?-1:1)*Math.PI/2]); } }
  for(let i=0;i<120;i++){ const a=(i+.5)/120*TAU, x=Math.cos(a)*(105.6+PLATZ), z=Math.sin(a)*(105.6+PLATZ); if(quer(x,z)>12) baeume.push([x,z,.62]); }
  for(let i=0;i<72;i++){ const a=i/72*TAU, x=Math.cos(a)*(R0+7.2), z=Math.sin(a)*(R0+7.2); if(quer(x,z)>ALLEE+4) leuchten.push([x,z,a+Math.PI]); }
  // Vor dem Tor: Gartenstreifen neben der Prachtstraße
  for(let q=0;q<4;q++) for(let i=0;i<26;i++){ const w=ACHSE+q*Math.PI/2, s=130+PLATZ+r()*26, l=(r()<.5?-1:1)*(24+r()*24); baum(Math.cos(w)*s-Math.sin(w)*l, Math.sin(w)*s+Math.cos(w)*l, .7+r()*.6); }

  const o = new THREE.Object3D(), f = new THREE.Color();
  { const ku=(x,y,z,s,k)=>{ const q=new THREE.IcosahedronGeometry(1,1), p=q.attributes.position; for(let i=0;i<p.count;i++){ const v=1+.16*Math.sin(p.getX(i)*5+k)*Math.cos(p.getZ(i)*4+k*2+p.getY(i)*3); p.setXYZ(i,p.getX(i)*v*s+x,p.getY(i)*v*s*.88+y,p.getZ(i)*v*s+z); } return q; };
    const teile=[ku(0,5.2,0,2.5,1),ku(1.3,4.2,.7,1.7,2),ku(-1.2,4.4,-.8,1.8,3)], st=new THREE.CylinderGeometry(.22,.34,3.4,5).toNonIndexed(); st.translate(0,1.6,0); teile.push(st);
    const P=[],N=[],C=[]; teile.forEach((q,i)=>{ const p=q.attributes.position; const nn=q.attributes.normal; for(let k=0;k<p.count;k++){ P.push(p.getX(k),p.getY(k),p.getZ(k)); if(i<3){ const v=new THREE.Vector3(p.getX(k),p.getY(k)-4.2,p.getZ(k)).normalize(); N.push(v.x,v.y,v.z); const h=.55+.45*Math.min(1,Math.max(0,(p.getY(k)-3)/4.5)); C.push(h,h,h); } else { N.push(nn.getX(k),nn.getY(k),nn.getZ(k)); C.push(.55,.30,.28); } } });
    const bg=new THREE.BufferGeometry(); bg.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); bg.setAttribute('normal',new THREE.Float32BufferAttribute(N,3)); bg.setAttribute('color',new THREE.Float32BufferAttribute(C,3));
    baeume.sort((a,b)=>((a[0]*7.3+a[1]*3.1)%1)-((b[0]*7.3+b[1]*3.1)%1));
    const im=new THREE.InstancedMesh(bg, mitDunst(new THREE.MeshStandardMaterial({ vertexColors:true, roughness:1 }),'baum'), baeume.length), F=['#4F8F45','#6AA84F','#3F7F4A','#86B556','#D98FA8'];
    baeume.forEach(([x,z,s],i)=>{ o.position.set(x,-.2,z); o.rotation.set(0,x*3+z,0); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i,o.matrix); im.setColorAt(i,f.set(F[Math.floor(Math.abs(x*1.7+z*2.3))%11<10?Math.floor(Math.abs(x*3.1+z))%4:4])); }); im.frustumCulled=false; im.name='baeume'; im.userData.voll=baeume.length; g.add(im); }
  { const mast=new THREE.CylinderGeometry(.09,.14,7,6); mast.translate(0,3.3,0); const kopf=new THREE.BoxGeometry(1.7,.12,.32); kopf.translate(.8,6.85,0); const a=new THREE.InstancedMesh(mast,mitDunst(new THREE.MeshStandardMaterial({ color:'#3B3F5C', roughness:.4 }),'mast'),leuchten.length), b=new THREE.InstancedMesh(kopf,mitDunst(new THREE.MeshBasicMaterial({ color:'#FFE2B0' }),'kopf'),leuchten.length);
    leuchten.forEach(([x,z,w],i)=>{ o.position.set(x,0,z); o.scale.setScalar(1); o.rotation.set(0,-w,0); o.updateMatrix(); a.setMatrixAt(i,o.matrix); b.setMatrixAt(i,o.matrix); }); a.frustumCulled=b.frustumCulled=false; g.add(a,b); }
  // Warnlichter auf den höchsten Dächern, pulsieren langsam
  const warn=new THREE.MeshBasicMaterial({ color:'#ff3040' }), wi=new THREE.InstancedMesh(new THREE.SphereGeometry(.7,8,6),warn,tops.length); tops.forEach((t,i)=>{ o.position.set(...t); o.rotation.set(0,0,0); o.scale.setScalar(1); o.updateMatrix(); wi.setMatrixAt(i,o.matrix); }); wi.frustumCulled=false; g.add(wi);

  // ---------- Verkehr ----------
  const lack=['#F4F4F8','#E8E8EE','#20222E','#C93A3A','#2F62C9','#F0B03A','#8A8F9E','#38A08A'].map(lin), auto=[], flug=[];
  for(let k=0;k<7;k++) for(const s of [-1,1]){ const R=R0+BLOCK*k+s*3, n=Math.round(R/13); for(let i=0;i<n;i++) auto.push([0,R,(i+r()*.7)/n*TAU,s*(11+(k%3)*1.5),-.22,lack[(r()*8)|0]]); }
  for(let q=0;q<4;q++) for(const l of [-12,-6.2,6.2,12]){ for(let i=0;i<13;i++) auto.push([1+q,l,(i+r()*.6)/13*560,(l>0?1:-1)*(Math.abs(l)<10?19:15),-.22,lack[(r()*8)|0]]); }
  for(let k=0;k<6;k++) for(const [s,y] of [[1,34+k*13],[-1,46+k*14]]){ const R=R0+BLOCK*(k+(k?0:.0))+s*2.5, n=5+k*2; for(let i=0;i<n;i++) flug.push([0,R,(i+r()*.8)/n*TAU,s*(24+r()*2),y,lack[(r()*8)|0]]); }
  for(let q=0;q<4;q++) for(const [l,y,v] of [[-9,27,-34],[9,31,34],[-10,58,-42],[10,64,42]]) for(let i=0;i<8;i++) flug.push([1+q,l,(i+r()*.5)/8*560,v,y,lack[(r()*8)|0]]);
  const autos=verkehr(wagen(),auto,env), flieger=flugautos(flug.map(luft),fahrt,env,mitDunst); g.add(autos,...flieger.netze);
  // Drei Metros auf der Ringbahn um die Kuppel, siehe metro.js
  const metros = ringmetro(BAHN,8.1,env,mitDunst); g.add(...metros.netze);

  // ---------- Große Bildschirme an den Türmen der Prachtstraße ----------
  const schrift=(c,t,x,y,s,fa)=>{ c.font=`900 ${s}px Unbounded, Rubik, sans-serif`; c.textAlign='center'; c.textBaseline='middle'; c.fillStyle=fa; c.fillText(t,x,y,470); };
  const grund=(c,w,h,a,b)=>{ const q=c.createLinearGradient(0,0,w,h); q.addColorStop(0,a); q.addColorStop(1,b); c.fillStyle=q; c.fillRect(0,0,w,h); c.globalAlpha=.16; c.fillStyle='#fff'; for(let i=0;i<9;i++){ c.beginPath(); c.arc((i*173)%w,(i*271)%h,60+i*14,0,7); c.fill(); } c.globalAlpha=1; };
  const tafeln=[
    bildschirm((c,w,h)=>{ grund(c,w,h,'#5B2BD9','#FF4F9A'); schrift(c,'BLAME YOUR',w/2,300,58,'#fff'); schrift(c,'FRIENDS',w/2,400,84,'#FFE066'); schrift(c,'HEUTE!',w/2,560,54,'#fff'); }),
    bildschirm((c,w,h)=>{ grund(c,w,h,'#0F6FD1','#22C7B8'); c.save(); c.translate(w/2,300); c.rotate(-.2); c.fillStyle='#fff'; c.beginPath(); c.roundRect(-120,-120,240,240,46); c.fill(); c.fillStyle='#1B3A8A'; for(const [x,y] of [[-62,-62],[62,-62],[0,0],[-62,62],[62,62]]){ c.beginPath(); c.arc(x,y,25,0,7); c.fill(); } c.restore(); schrift(c,'WÜRFELN.',w/2,520,62,'#fff'); schrift(c,'SIEGEN.',w/2,600,62,'#FFE066'); }),
    bildschirm((c,w,h)=>{ grund(c,w,h,'#FF7A2F','#E0246E'); [['#FFB347',150,220],['#C9A7FF',362,220],['#7CFF9B',150,420],['#FF5A3D',362,420]].forEach(([q,x,y])=>{ c.fillStyle=q; c.strokeStyle='#fff'; c.lineWidth=12; c.beginPath(); c.arc(x,y,82,0,7); c.fill(); c.stroke(); }); schrift(c,'4 WELTEN',w/2,590,66,'#fff'); schrift(c,'1 KRONE',w/2,670,66,'#FFE066'); })];
  // k = Block an der Prachtstraße; die Tafel hängt frei an einem Rahmen vor der Fassade
  [[2,-1,0,18],[3,1,1,20],[5,-1,2,22],[5,1,0,34],[7,1,1,40],[8,-1,0,60]].forEach(([k,s,n,y])=>{ const rr=R0+BLOCK*k+BLOCK/2, h=20, b=h*2/3, t=new THREE.Group(); t.position.copy(strasse(rr,s*(ALLEE-1.4),y+h/2)); const ziel=strasse(rr+34,0,y+h/2); t.lookAt(ziel);
    const bild=new THREE.Mesh(new THREE.PlaneGeometry(b,h),mitDunst(new THREE.MeshBasicMaterial({ map:tafeln[n], color:new THREE.Color(.92,.92,.92) }),'tafel')), rahmen=new THREE.Mesh(new THREE.BoxGeometry(b+.8,h+.8,.7),weiss); rahmen.position.z=-.42; const hinten=new THREE.Mesh(bild.geometry,bild.material); hinten.rotation.y=Math.PI; hinten.position.z=-.84; t.add(rahmen,bild,hinten); g.add(t); });

  const im = g.getObjectByName('baeume');
  return { gruppe:g, bauten,
    quality(q){ stadtfein.value = q==='low' ? 0 : 1; im.count = Math.floor(im.userData.voll*(q==='low'?.45:1)); autos.geometry.instanceCount = Math.floor(autos.geometry.userData.voll*(q==='low'?.5:1)); flieger.quality(q); metros.quality(q); },
    update(t, auge, blick){ flieger.update(t, auge, blick); metros.update(t, auge, blick); const k=.5+.5*Math.sin(t*1.6); warn.color.setRGB(.35+.75*k,.05+.08*k,.08+.10*k); } };
}
