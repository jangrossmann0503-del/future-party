// Materialien der Neustadt-Karte: Farben und Verdeckung stecken in den Eckpunkten (Attribut „farbe“).
import * as THREE from 'three';
import { GR, MEER } from './mass.js';
import { relief } from './relief.js';

export const fein = { value:1 };         // 0 = einfache Grafik: Vulkangestein ohne feines Relief
export const uhr = { value:0 };          // gemeinsame Zeit für alle Shader der Karte

const RAUSCH = `
  float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float n2(vec2 p){ return n3(vec3(p,7.3)); }`;
const FARBE_V = `attribute vec4 farbe; varying vec4 vF;`;
const farbeV = `vF = vec4(pow(farbe.rgb, vec3(2.2)), farbe.a);`;
// Verdeckung dämpft Umgebungslicht ganz und direktes Licht ein wenig
const AO_F = `
  { float ao = mix(.18, 1., AO_WERT); reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=ao*ao; reflectedLight.directDiffuse*=mix(.62,1.,ao); }`;

function bearbeite(m, schluessel, fn){ m.onBeforeCompile = s=>{ s.uniforms.uZeit = uhr; fn(s); }; m.customProgramCacheKey = ()=>schluessel; return m; }

// Relief von drei Seiten auftragen: xyz = Neigung im Raum, w = Höhe; tief = Tiefe der Fugen
const DREISEITIG = `
  vec4 seiten(sampler2D t, vec3 p, vec3 n, float m, bool hoch, out float tief){
    vec3 b=pow(abs(n),vec3(5.)); b/=b.x+b.y+b.z; vec4 x=texture2D(t,(hoch?p.yz:p.zy)/m), y=texture2D(t,p.xz/m), z=texture2D(t,(hoch?p.yx:p.xy)/m);
    tief=x.a*b.x+y.a*b.y+z.a*b.z; vec2 gx=(x.rg-.5)*2., gy=(y.rg-.5)*2., gz=(z.rg-.5)*2.;
    return vec4((hoch?vec3(0.,gx.x,gx.y):vec3(0.,gx.y,gx.x))*b.x+vec3(gy.x,0.,gy.y)*b.y+(hoch?vec3(gz.y,gz.x,0.):vec3(gz.x,gz.y,0.))*b.z, x.b*b.x+y.b*b.y+z.b*b.z); }`;
// Oberfläche der Modelle: [Muster, Kachel in m, Stärke der Neigung, Stärke in der Farbe]
const HAUT = { stein:['kruste',2.6,.75,1.], mauer:['kruste',3.4,.30,.45], putz:['kruste',3.4,.12,.2], laub:['laub',2.3,.55,.75], nadel:['wiese',1.7,.60,.8] };

/** Material mit Eckpunktfarben. haut: feine Oberfläche (siehe HAUT), holz: braune Teile bekommen Maserung ('hoch' = senkrecht). wind: Stärke des Wiegens (wächst mit der Höhe über dem Ursprung) */
export function farbstoff(art, { wind=0, dehnung=1, haut='', holz='', ...o }={}){
  const P = { matt:{ roughness:.86, metalness:0 }, glanz:{ roughness:.38, metalness:0 }, metall:{ roughness:.34, metalness:.72 } }[art];
  const m = art==='leucht' ? new THREE.MeshBasicMaterial({ ...o }) : new THREE.MeshStandardMaterial({ ...P, ...o });
  return bearbeite(m, `karte-${art}-${wind?'w':''}-${haut}-${holz}`, s=>{
    const H = HAUT[haut], fein_ = H || holz; if(H) s.uniforms.uHaut = relief[H[0]]; if(holz) s.uniforms.uHolz = relief.holz;
    s.uniforms.uWind = { value:new THREE.Vector2(wind, dehnung) };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${FARBE_V} uniform float uZeit; uniform vec2 uWind; ${fein_?'varying vec3 vP, vPN;':''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${farbeV}
        ${fein_ ? `vP = position; vPN = normal;
        #ifdef USE_INSTANCING
          vP = (instanceMatrix*vec4(position,1.)).xyz; vPN = mat3(instanceMatrix)*normal;
        #endif` : ''}
        ${wind ? `#ifdef USE_INSTANCING
          vec2 wo = instanceMatrix[3].xz;
          float wp = uZeit*1.3 + wo.x*.21 + wo.y*.17;
          float wk = uWind.x*pow(max(position.y,0.)*uWind.y, 1.5);
          vec2 wv = vec2(sin(wp)+.45*sin(wp*2.3+position.x*2.), .7*cos(wp*.83)+.3*sin(wp*1.9+position.z*2.))*wk;
          transformed.xz += wv; transformed.y -= dot(wv,wv)*.35;
        #endif` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vF; ${fein_?`varying vec3 vP, vPN; uniform mat3 normalMatrix; uniform sampler2D uHaut, uHolz; ${DREISEITIG}`:''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= vF.rgb;
        ${fein_ ? `vec3 hg = vec3(0.); { vec3 c = vF.rgb, pn = normalize(vPN); float ti;
          float br = ${holz==='hoch' ? 'smoothstep(1.02,1.2,c.r/max(c.b,.001))*smoothstep(1.15,1.4,c.r/max(c.g,.001))*smoothstep(.42,.32,c.r)' : holz ? 'smoothstep(.20,.26,c.g/c.r)*smoothstep(.66,.56,c.g/c.r)*smoothstep(.62,.45,c.b/c.g)*smoothstep(.72,.62,c.r)' : '0.'};
          ${H ? `if(br<.99){ vec4 q = seiten(uHaut,vP,pn,${H[1].toFixed(2)},false,ti); float a = 1.-br; hg += q.xyz*a*${H[2].toFixed(2)}; diffuseColor.rgb *= mix(1.,(.45+.60*ti)*(.68+.64*q.w),a*${H[3].toFixed(2)}); }` : ''}
          ${holz ? `if(br>.01){ vec4 q = seiten(uHolz,vP,pn,1.5,${holz==='hoch'},ti); hg += q.xyz*br*.35; diffuseColor.rgb *= mix(1.,(.45+.60*ti)*(.62+1.1*q.w),br*.85); }` : ''} }` : ''}`);
    if(fein_) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'normal = normalize(normal - normalMatrix*hg);');
    if(art!=='leucht') s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', AO_F.replace('AO_WERT','vF.a'));
  });
}

/** Boden: gemalte Draufsicht oben, geschichteter Fels an den Klippen, dazu feines Relief aus relief.js */
export function bodenstoff(tex, fels){
  const m = new THREE.MeshStandardMaterial({ roughness:.93, metalness:0 });
  return bearbeite(m, 'karte-boden-'+fels.grund, s=>{
    s.uniforms.uTex = { value:tex };
    s.uniforms.uFels = { value:fels.farben.map(c=>new THREE.Color(c)) };
    s.uniforms.uBand = { value:new THREE.Vector3(...fels.band) };      // Schichtdicke, Verwerfung, Härte
    s.uniforms.uGrund = relief[fels.grund]; s.uniforms.uStein = relief.kruste; s.uniforms.uWand = relief.fels;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${FARBE_V} varying vec3 vWelt; varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vF = farbe; vWelt = (modelMatrix*vec4(position,1.)).xyz; vWN = normal;`);
    const gras = fels.grund==='wiese';
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vF; varying vec3 vWelt; varying vec3 vWN; uniform sampler2D uTex, uGrund, uStein, uWand; uniform vec3 uFels[4]; uniform vec3 uBand; ${RAUSCH}`)
      .replace('#include <color_fragment>', `
        vec3 bN = normalize(vWN), bg = vec3(0.); vec2 bu = abs(vWelt.xz)/${GR.toFixed(1)};
        float gr = n3(vWelt*.55), fe = n3(vWelt*2.6);
        float w = smoothstep(.36,.64, pow(vF.g,2.2) + (fe-.5)*.5);
        vec3 fl = vec3(0.), oben = vec3(0.);
        if(w<.995){                                                                        // Felswand
          vec3 b = pow(abs(bN),vec3(4.)); b /= b.x+b.y+b.z; float S = ${fels.kachel.toFixed(1)};
          vec4 rx = texture2D(uWand, vec2(vWelt.z,vWelt.y)/S+vec2(.37,.0)), rz = texture2D(uWand, vWelt.xy/S), ry = texture2D(uStein, vWelt.xz/S*1.3);
          float hoehe = rx.b*b.x+rz.b*b.z+ry.b*b.y, tief = rx.a*b.x+rz.a*b.z+ry.a*b.y, weit = texture2D(uWand, vec2(vWelt.x+vWelt.z,vWelt.y*1.3)/S*.23).b;
          bg = (vec3(0.,rx.g-.5,rx.r-.5)*b.x+vec3(rz.r-.5,rz.g-.5,0.)*b.z+vec3(ry.r-.5,0.,ry.g-.5)*b.y)*2.*(1.-w)*1.15;
          float lage = vWelt.y*uBand.x + (gr-.5)*uBand.y + (fe-.5)*.12 + (hoehe-.5)*.55;
          float li = floor(lage), lf = fract(lage), a0 = h31(vec3(li,3.,1.)), a1 = h31(vec3(li+1.,3.,1.));
          float k = mix(a0,a1,smoothstep(1.-uBand.z,1.,lf))*2.999 + (weit-.5)*.9; k = clamp(k,0.,2.999);
          fl = k<1. ? mix(uFels[0],uFels[1],smoothstep(.2,.8,k)) : k<2. ? mix(uFels[1],uFels[2],smoothstep(.2,.8,k-1.)) : mix(uFels[2],uFels[3],smoothstep(.2,.8,k-2.));
          float lauf = smoothstep(.55,.85,n3(vec3(vWelt.x*1.7,vWelt.y*.16,vWelt.z*1.7)))*(1.-b.y);      // dunkle Regenspuren
          fl *= (.42+.64*tief)*(.62+.88*hoehe)*(.90+.22*gr)*(1.-.26*lauf);
          fl = mix(fl, uFels[0]*.55, smoothstep(1.1,-.1,vWelt.y)*.55); }                         // unten nass und dunkler
        if(w>.005){                                                                        // Draufsicht, nachgeschärft
          oben = texture2D(uTex,bu).rgb; oben = max(oben+(oben-texture2D(uTex,bu,2.).rgb)*.55, oben*.5);
          float pflaster = ${gras ? 'smoothstep(.02,-.05,oben.g-oben.r)' : 'smoothstep(.19,.32,oben.b)'};
          vec4 g = texture2D(uGrund, vWelt.xz/${fels.boden.toFixed(1)}), st = texture2D(uStein, vWelt.xz/2.7+.3); float ab = texture2D(uGrund, vWelt.zx/${(fels.boden*3.7).toFixed(1)}).b;
          oben *= mix((.52+.54*g.a)*(.74+.56*g.b)*(.90+.2*ab)*${gras?'1.28':'1.06'}, (.62+.40*st.a)*(.80+.40*st.b), pflaster);
          bg += (mix(vec3(g.r-.5,0.,g.g-.5)*${gras?'.9':'1.3'}, vec3(st.r-.5,0.,st.g-.5)*.8, pflaster))*w; }
        diffuseColor.rgb = mix(fl, oben, w);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02,.20,.26), smoothstep(.05,-1.8,vWelt.y)*.85);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal - (viewMatrix*vec4(bg,0.)).xyz);')
      .replace('#include <aomap_fragment>', AO_F.replace('AO_WERT','mix(pow(vF.r,2.2), 1., w*.8)'));
  });
}
export const FELS = {
  western:{ farben:['#8E3F24','#C8632F','#E99350','#F6C98C'], band:[1.15,.75,.07], grund:'sand', boden:4.6, kachel:6.5 },
  lullaby:{ farben:['#7E6BB4','#B08FD6','#E7A9CF','#FFDDE4'], band:[.95,1.1,.12], grund:'wiese', boden:2.6, kachel:6 },
  grusel: { farben:['#2C2848','#4A4168','#635A80','#80779A'], band:[1.25,1.2,.12], grund:'wiese', boden:2.8, kachel:5.5 },
  vulkan: { farben:['#2A1A24','#46303A','#5E434B','#80544D'], band:[1.35,1.1,.12], grund:'kruste', boden:5, kachel:5.5 },
};

/** Wasser. art: 'meer' (mit Uferkarte), 'teich', 'bach' (fließt entlang farbe.g), 'moor' */
export function wasserstoff(art, { ufer=null, tief='#0A5FA8', flach='#3FD3D6', schaum='#F2FFFF' }={}){
  const m = new THREE.MeshStandardMaterial({ roughness:.12, metalness:0, transparent:true, depthWrite:art==='meer', envMapIntensity:.8 });
  return bearbeite(m, 'karte-wasser-'+art, s=>{
    Object.assign(s.uniforms, { uUfer:{ value:ufer }, uTief:{ value:new THREE.Color(tief) }, uFlach:{ value:new THREE.Color(flach) }, uSchaum:{ value:new THREE.Color(schaum) } });
    const mitFarbe = art!=='meer';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${mitFarbe?'attribute vec4 farbe;':''} varying vec4 vF; varying vec3 vWelt;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${mitFarbe?'vF = farbe;':'vF = vec4(0.);'} vWelt = (modelMatrix*vec4(position,1.)).xyz;`);
    const F = {
      meer:`float d = texture2D(uUfer, (vWelt.xz+${(GR+6).toFixed(1)})/${(2*GR+12).toFixed(1)}).r*9.; d = mix(d, 5., smoothstep(${(GR-1.6).toFixed(1)},${(GR-.5).toFixed(1)},length(vWelt.xz)));
        float k = smoothstep(.1,4.2,d);
        vec3 c = mix(uFlach,uTief,k); c = mix(c, uFlach, (.5-.5*k)*smoothstep(.45,.8,n2(p*.22+t*.05))*.35);
        float wo = n2(p*.9+vec2(t*.2,-t*.13));
        float welle = d*1.15 - t*.55 + wo*1.5;
        float saum = smoothstep(.72,.97,sin(welle*2.1)*.5+.5)*smoothstep(3.0,.6,d)*smoothstep(.25,.6,n2(p*1.7+t*.1)+.12);
        float kante = smoothstep(.62,.18,d+(wo-.5)*.45);
        float glit = smoothstep(.80,.93,n2(p*1.35+vec2(t*.25,t*.18))*.55+n2(p*2.7-vec2(t*.2,-t*.3))*.5);
        sch = clamp(max(saum*.6,kante*.95)+glit*.18,0.,1.); alpha = mix(.62,.97,smoothstep(.1,2.4,d));`,
      teich:`vec3 c = mix(uTief,uFlach,.35+.5*n2(p*.5+t*.06)); float r = n2(p*2.2+vec2(t*.25,-t*.2)); sch = smoothstep(.80,.92,r)*.5; alpha=.88;`,
      bach:`vec2 q = vec2(vF.r*3., vF.g*56.1); float r = n2(vec2(p.x*2.+p.y*1.3, p.y*2.-p.x*1.3)*.9 + vec2(sin(t),cos(t))*.1);
        float zug = n2(vec2(q.x*2.4, q.y*1.1 - t*1.9)); vec3 c = mix(uTief,uFlach,zug*.9);
        sch = clamp(smoothstep(.60,.82,zug)*.75 + smoothstep(1.4,.3,vWelt.y)*.55,0.,1.); alpha=.92;`,
      moor:`float r = n2(p*.7+vec2(t*.05,-t*.04)); vec3 c = mix(uTief,uFlach,smoothstep(.3,.8,r)); sch = smoothstep(.78,.86,n2(p*2.1-t*.08))*.35; alpha=.93;`,
    }[art];
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vF; varying vec3 vWelt; uniform float uZeit; uniform sampler2D uUfer; uniform vec3 uTief,uFlach,uSchaum; ${RAUSCH}`)
      .replace('#include <color_fragment>', `float t=uZeit, sch=0., alpha=1.; vec2 p=vWelt.xz; ${F}
        diffuseColor.rgb = mix(c,uSchaum,sch); diffuseColor.a = max(alpha,sch)${art==='bach'?'*smoothstep(.02,.07,vF.g)':''};`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(roughness,.85,sch);`)
      .replace('#include <normal_fragment_maps>', `
        { float weit = smoothstep(150.,25.,length(vViewPosition)); vec2 q=p*${art==='meer'?'.8':'1.6'}, a=vec2(t*.35,t*.22), b=vec2(-t*.27,t*.31); float e=.15;
          float h0=n2(q+a)+.5*n2(q*2.3+b), hx=n2(q+a+vec2(e,0.))+.5*n2(q*2.3+b+vec2(e*2.3,0.)), hz=n2(q+a+vec2(0.,e))+.5*n2(q*2.3+b+vec2(0.,e*2.3));
          normal = normalize((viewMatrix*vec4(normalize(vec3(-(hx-h0)/e*.16*weit,1.,-(hz-h0)/e*.16*weit)),0.)).xyz); }`);
  });
}

const FEIN = `${RAUSCH}
  float fb(vec3 p){ return n3(p)*.5 + n3(p*2.1+3.7)*.27 + n3(p*4.3+9.1)*.15 + n3(p*8.7+1.3)*.08; }
  float grat(vec3 p){ return 1.-abs(n3(p)*2.-1.); }`;      // schmale Kämme, für Risse und scharfe Kanten

/** Lava mit dunkler, treibender Kruste. fluss: folgt dem Band (farbe.g), sonst ruhiger See */
export function lavastoff(fluss){
  const m = new THREE.MeshBasicMaterial();
  return bearbeite(m, 'karte-lava-'+(fluss?1:0), s=>{
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 farbe; varying vec4 vF; varying vec3 vWelt;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vF = farbe; vWelt = (modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vF; varying vec3 vWelt; uniform float uZeit; ${FEIN}`)
      .replace('#include <color_fragment>', `
        float t = uZeit;
        ${fluss ? `vec3 p = vec3(vF.r*2.6, vF.g*56.1*.8 - t*.42, 3.); float rand = abs(vF.r*2.-1.);`
                : `vec3 p = vec3(vWelt.xz*.62 + vec2(sin(t*.05),cos(t*.04))*1.5, t*.05); float rand = 0.;`}
        vec3 w = vec3(n3(p*1.3+2.),n3(p*1.3+7.),n3(p*1.3+13.))-.5;
        float a = fb(p*1.2+w*1.4), k1 = grat(p*1.5+w*1.5), k2 = grat(p*3.9+w*2.), fein = n3(p*13.+w*3.);
        float hitze = .14 + a*.46 + pow(k1,4.)*.36 + pow(k2,4.)*.14 + (fein-.5)*.10 ${fluss ? '+ .10 - rand*rand*.20' : '+ .04*sin(t*.6+vWelt.x)'};
        vec3 c = mix(vec3(.035,.012,.014), vec3(.34,.022,.010), smoothstep(.34,.47,hitze));
        c = mix(c, vec3(.92,.13,.012), smoothstep(.45,.58,hitze)); c = mix(c, vec3(1.08,.42,.035), smoothstep(.57,.73,hitze)); c = mix(c, vec3(1.15,.78,.25), smoothstep(.76,.97,hitze));
        c *= .84+.32*fein*smoothstep(.62,.3,hitze);
        diffuseColor.rgb = c;`);
  });
}

/** Gestein des Vulkans: Basaltrippen, Risse und Poren entstehen im Shader, nahe der Lava glüht es aus den Rissen */
export function vulkanfels(){
  const m = new THREE.MeshStandardMaterial({ roughness:.88, metalness:0 });
  return bearbeite(m, 'karte-vulkanfels', s=>{
    s.uniforms.uFein = fein;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${FARBE_V} varying vec3 vWelt;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${farbeV} vWelt = (modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vF; varying vec3 vWelt; uniform float uZeit, uFein; ${FEIN}
      float relief(vec3 p){
        vec3 k = vec3(p.x*3.4, p.y*.75, p.z*3.4) + (n3(p*.9)-.5)*1.6;      // senkrecht gezogen: Basaltrippen
        return pow(grat(k),2.)*.50 + grat(p*vec3(5.2,2.6,5.2)+4.)*.24 + n3(p*11.)*.16 + n3(p*24.)*.08; }`)
      .replace('#include <color_fragment>', `
        float weit = length(vViewPosition), nah = smoothstep(70.,18.,weit), h0 = relief(vWelt);
        float glut = clamp((vF.r-max(vF.g,vF.b)*1.25)*2.6, 0., 1.);                // in der Vorlage rot eingefärbt = heiß
        float grob = fb(vWelt*.55), kalt = dot(vF.rgb, vec3(.2,.5,.3));
        vec3 stein = mix(vec3(.012,.008,.013), vec3(.078,.052,.066), smoothstep(.25,.75,h0*.75+grob*.35));
        stein = mix(stein, vec3(.125,.055,.045), smoothstep(.55,.75,grob)*.4);         // rostige Stellen
        stein = mix(stein, vec3(.17,.145,.16), smoothstep(.62,.95,abs(normalize(cross(dFdx(vWelt),dFdy(vWelt))).y))*smoothstep(.4,.7,h0)*.35);   // Asche auf Absätzen
        stein *= .75 + min(kalt*5.,.7);
        float r1 = grat(vWelt*vec3(1.5,.8,1.5)+(n3(vWelt*1.7)-.5)*.75), r2 = grat(vWelt*vec3(3.6,2.1,3.6)+(n3(vWelt*4.)-.5)*.6);
        float riss = smoothstep(.93,.995,r1) + smoothstep(.93,.99,r2)*.6*smoothstep(.15,.6,glut);
        stein *= 1.-.75*clamp(riss,0.,1.);
        stein = mix(stein, vec3(.10,.020,.014), glut*.55);
        diffuseColor.rgb = stein;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.95,.55,smoothstep(.45,.85,h0));')
      .replace('#include <normal_fragment_maps>', `
        if(uFein>.5){ vec3 g; float e = max(.018, weit*.0011); vec3 q=vWelt;
          g = vec3(relief(q+vec3(e,0,0))-h0, relief(q+vec3(0,e,0))-h0, relief(q+vec3(0,0,e))-h0)/e;
          normal = normalize(normal - (viewMatrix*vec4(g*mix(.10,.20,nah),0.)).xyz); }`)
      .replace('#include <emissivemap_fragment>', `
        { float puls = .8+.2*sin(uZeit*.9+vWelt.y*1.7+vWelt.x*.8);
          float tief = smoothstep(.62,.18,h0);                                          // Glut sitzt in den Vertiefungen
          totalEmissiveRadiance += vec3(1.0,.20,.025)*clamp(riss,0.,1.)*smoothstep(.05,.45,glut)*puls*1.05
                                 + vec3(.62,.07,.012)*tief*glut*glut*.75*puls; }`)
      .replace('#include <aomap_fragment>', AO_F.replace('AO_WERT','vF.a'));
  });
}

/** Lava des Vulkans: dunkle, treibende Krustenplatten mit glühenden Rissen; das Muster läuft den Hang hinab, im Krater brodelt es */
export function magmastoff(krater){
  const m = new THREE.MeshBasicMaterial();
  return bearbeite(m, 'karte-magma', s=>{
    s.uniforms.uKrater = { value:new THREE.Vector3(...krater) };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${FARBE_V} varying vec3 vWelt;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${farbeV} vWelt = (modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vF; varying vec3 vWelt; uniform float uZeit; uniform vec3 uKrater; ${FEIN}`)
      .replace('#include <color_fragment>', `
        float t = uZeit, see = smoothstep(4.5,2.8,length(vWelt.xz-uKrater.xz))*smoothstep(uKrater.y-2.2,uKrater.y-1.,vWelt.y);
        vec3 p = vWelt*vec3(1.5,.62,1.5) + vec3(0.,t*.55*(1.-see),0.) + see*vec3(sin(t*.13),0.,cos(t*.11))*1.2;
        vec3 w = vec3(n3(p*1.3+2.),n3(p*1.3+7.),n3(p*1.3+13.))-.5;                    // verwirbeln
        float a = fb(p*1.25+w*1.5), k1 = grat(p*1.9+w*1.7), k2 = grat(p*4.6+w*2.2), fein = n3(p*15.+w*3.);
        float mitte = clamp(dot(vF.rgb,vec3(.35,.65,.0))*1.45, 0., 1.);                    // Vorlage: hell = Strommitte
        float hitze = mitte*.52 + a*.42 + pow(k1,3.)*.34 + pow(k2,3.)*.15 + (fein-.5)*.10 - .16;
        hitze += see*(.10+.07*sin(t*1.1+vWelt.x*2.+a*6.));
        vec3 c = mix(vec3(.030,.010,.012), vec3(.34,.022,.010), smoothstep(.30,.44,hitze));
        c = mix(c, vec3(.92,.13,.012), smoothstep(.42,.56,hitze)); c = mix(c, vec3(1.08,.42,.035), smoothstep(.55,.72,hitze)); c = mix(c, vec3(1.15,.80,.27), smoothstep(.74,.95,hitze));
        c *= .86+.28*fein*smoothstep(.6,.3,hitze);
        diffuseColor.rgb = c;`);
  });
}

/** Macht ein Netz viermal so fein: runde Übergänge (Phong), dazu unruhige Kanten. Spart Ladezeit gegenüber fertigen feinen Daten */
export function verfeinere(g, rund=.4, rau=.07){
  const P = g.attributes.position.array, N = g.attributes.normal, F = g.attributes.farbe.array, I = g.index.array, nv = P.length/3, ne = I.length;
  const pos = new Float32Array((nv+ne)*3), nor = new Float32Array((nv+ne)*3), col = new Uint8Array((nv+ne)*4), idx = new Uint32Array(I.length*4), kante = new Map(); let n = nv;
  pos.set(P); col.set(F); for(let i=0;i<nv;i++){ nor[i*3]=N.getX(i); nor[i*3+1]=N.getY(i); nor[i*3+2]=N.getZ(i); }
  const mitte = (a,b)=>{ const k = a<b ? a*nv+b : b*nv+a; let m = kante.get(k); if(m!==undefined) return m; m = n++; kante.set(k,m);
    let da=0, db=0; for(let j=0;j<3;j++){ const d=(pos[b*3+j]-pos[a*3+j])*.5; da+=d*nor[a*3+j]; db-=d*nor[b*3+j]; }      // Abstand der Mitte zu beiden Tangentialebenen
    let l=0; for(let j=0;j<3;j++){ pos[m*3+j]=(pos[a*3+j]+pos[b*3+j])*.5-rund*.5*(da*nor[a*3+j]+db*nor[b*3+j]); l+=(nor[m*3+j]=nor[a*3+j]+nor[b*3+j])**2; } l=Math.sqrt(l)||1; for(let j=0;j<3;j++) nor[m*3+j]/=l;
    for(let j=0;j<4;j++) col[m*4+j]=(col[a*4+j]+col[b*4+j])>>1; return m; };
  for(let i=0;i<I.length;i+=3){ const a=I[i], b=I[i+1], c=I[i+2]; const x=mitte(a,b), y=mitte(b,c), z=mitte(c,a); idx.set([a,x,z,x,b,y,z,y,c,x,y,z], i*4); }
  if(rau) for(let i=0;i<n;i++){ const x=pos[i*3], y=pos[i*3+1], z=pos[i*3+2]; pos[i*3]+=rau*(Math.sin(x*7.1+z*9.3)+Math.sin(y*11.7+x*3.1))*.5; pos[i*3+1]+=rau*(Math.sin(z*8.3+x*12.1)+Math.sin(x*17.+y*3.))*.6; pos[i*3+2]+=rau*(Math.sin(y*9.7+z*6.1)+Math.sin(x*10.3-z*4.))*.5; }
  const o = new THREE.BufferGeometry(); o.setAttribute('position',new THREE.BufferAttribute(pos.slice(0,n*3),3)); o.setAttribute('farbe',new THREE.BufferAttribute(col.slice(0,n*4),4,true)); o.setIndex(new THREE.BufferAttribute(idx,1)); o.computeVertexNormals(); o.computeBoundingSphere(); o.computeBoundingBox(); return o;
}

/** Stoff, der im Wind flattert (Fahnen) */
export function fahnenstoff(){
  const m = farbstoff('matt'), alt = m.onBeforeCompile;
  m.customProgramCacheKey = ()=>'karte-fahne';
  m.onBeforeCompile = s=>{ alt(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    transformed.z += sin(position.x*4.-uZeit*5.)*.13*position.x;`); };
  return m;
}
