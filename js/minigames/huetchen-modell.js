// Modelle vom „Hütchenspiel“ aus Blender (huetchen-glb.js): Becher, Bühne, Klappen, Schächte, Arenarand, Säulen, Showportal, Tafel, Zauberer, Hut.
//   const g = modell('Becher', lichtMaterial);   // THREE.Group, füllt sich, sobald das Modell ausgepackt ist
//   glanz(scene.environment);                    // jedes Frame erlaubt: gibt den Materialien ihre Spiegelungen
// Alle Kopien teilen sich Geometrie und Material (userData.fest = beim Aufräumen nicht löschen).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLB } from './huetchen-glb.js';

let vorlage = null;
export function ladeModelle(){
  return vorlage ||= new GLTFLoader().parseAsync(Uint8Array.from(atob(GLB), c=>c.charCodeAt(0)).buffer, '').then(x=>{ x.scene.updateMatrixWorld(true); return x.scene; });
}
/** Säulen: Licht von unten, wie von einem Strahler am Fuß */
const uplicht = m=>{ m.onBeforeCompile = s=>{
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHoehe;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHoehe = (modelMatrix*vec4(position,1.)).y;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHoehe;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb*(vec3(1.,.55,.62)*.75*exp(-max(vHoehe,0.)*.5)+.05);');
}; return m; };
const lampenZeit = { value:0 };
/** Warme Lämpchen, über die langsam ein Lichtschimmer wandert (UV.x = laufende Nummer) */
const lampen = new THREE.ShaderMaterial({ uniforms:{ uTime:lampenZeit }, vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader:`varying vec2 vUv; uniform float uTime; void main(){ float w = pow(.5+.5*sin(vUv.x*6.2831853*4.-uTime*1.5), 4.);
    gl_FragColor = vec4(vec3(1.,.66,.32)*(.75+1.15*w), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
export const MAT = {
  Weiss: new THREE.MeshPhysicalMaterial({ color:'#dbe2f6', roughness:0.28, metalness:0, clearcoat:1, clearcoatRoughness:0.08, vertexColors:true }),
  Lack: leiserMat(new THREE.MeshPhysicalMaterial({ color:'#1b1c5c', roughness:0.32, metalness:0.15, clearcoat:1, clearcoatRoughness:0.07, vertexColors:true })),
  Becherlack: new THREE.MeshPhysicalMaterial({ color:'#3a35b8', roughness:0.3, metalness:0.2, clearcoat:1, clearcoatRoughness:0.06, vertexColors:true, emissive:'#1a1470', emissiveIntensity:0.5 }),
  LackFlach: leiserMat(new THREE.MeshStandardMaterial({ color:'#23256e', roughness:0.3, metalness:0.2, vertexColors:true })),
  Samt: uplicht(new THREE.MeshPhysicalMaterial({ color:'#5c0c30', roughness:0.42, metalness:0.1, clearcoat:0.5, clearcoatRoughness:0.25, vertexColors:true })),
  Dunkel: new THREE.MeshStandardMaterial({ color:'#14173a', roughness:0.32, metalness:0.7, vertexColors:true, side:THREE.DoubleSide }),
  Gold: new THREE.MeshStandardMaterial({ color:'#f0b56a', roughness:0.24, metalness:1, vertexColors:true, emissive:'#6b3a12', emissiveIntensity:0.35 }),
  GoldFlach: leiserMat(new THREE.MeshStandardMaterial({ color:'#f0b56a', roughness:0.3, metalness:1, vertexColors:true, emissive:'#6b3a12', emissiveIntensity:0.45 })),
  Lampe: lampen,
};
const sonder = { Becher:{ Lack:'Becherlack' }, Klappe:{ Lack:'LackFlach', Gold:'GoldFlach' }, Schacht:{ Gold:'GoldFlach' }, Rumpf:{ Samt:'Fliege' }, Rand:{ Gold:'GoldFlach' }, Buehne:{ Gold:'GoldFlach' } };
MAT.Fliege = new THREE.MeshPhysicalMaterial({ color:'#a5174f', roughness:0.4, clearcoat:0.6, vertexColors:true, side:THREE.DoubleSide });
export function modell(teil, licht, { schatten=true, empfangen=true }={}){
  const g = new THREE.Group();
  ladeModelle().then(v=>v.traverse(o=>{
    if(!o.isMesh || !o.name.startsWith(teil+'_')) return;
    const mat = o.name.split('_')[1], hell = mat==='Licht' || mat==='Lampe', m = new THREE.Mesh(o.geometry, mat==='Licht' ? licht : MAT[sonder[teil]?.[mat] || mat]);
    o.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.userData.fest = true;
    m.castShadow = schatten && !hell && mat!=='Gold'; m.receiveShadow = empfangen && !hell; g.add(m);
  })).catch(e=>console.warn('Modell konnte nicht geladen werden:', teil, e));
  return g;
}

/** Boden: polierte Manege, dunkler Strahlenkranz mit goldenen Einlagen, außen läuft das Licht der Runde. licht = THREE.Color (HDR) */
export function bodenMaterial(licht, R){
  const m = new THREE.MeshStandardMaterial({ color:'#ffffff', roughness:0.24, metalness:0.3 }), u = m.userData.u = { uTime:{value:0}, uTint:{value:licht} };
  m.onBeforeCompile = s=>{
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWelt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWelt = (modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWelt; uniform float uTime; uniform vec3 uTint;
float strich(float d, float b, float a){ return (1.-smoothstep(b, b+a, abs(d)))*min(1., (b*2.+a)/max(a*1.5,.0001)); }`)
    .replace('#include <color_fragment>', `
      float d0 = length(vWelt.xz), w1 = atan(vWelt.z,vWelt.x)/6.2831853+.5, aa = clamp(fwidth(vWelt.x)+fwidth(vWelt.z), .002, .4)*.7;
      float n = 32., sek = floor(w1*n), quer = (fract(w1*n)-.5)*6.2831853*d0/n, zurKante = 3.14159265*d0/n-abs(quer);
      float aussen = smoothstep(6.3-.01,6.3+.01,d0)*(1.-step(${(R-1.62).toFixed(2)},d0)), innen = 1.-step(6.1,d0), band = step(${(R-1.62).toFixed(2)},d0);
      float gold = strich(d0-6.1,.030,aa)+strich(d0-6.3,.012,aa)+strich(d0-${(R-1.62).toFixed(2)},.030,aa)+strich(d0-${(R-0.72).toFixed(2)},.022,aa);
      gold += strich(zurKante,.012,aa)*aussen + strich(quer,.006,aa)*aussen*step(9.2,d0)*.7;
      gold = clamp(gold, 0., 1.);
      vec3 platte = mix(vec3(.050,.026,.105), vec3(.085,.040,.150), mod(sek,2.))*aussen;
      float s64 = abs(fract(w1*64.)-.5)*2.;
      platte += mix(vec3(.040,.022,.092), vec3(.066,.032,.125), smoothstep(.45,.55,s64)*smoothstep(.6,3.,d0))*innen;
      platte += vec3(.018,.012,.045)*band;
      diffuseColor.rgb = mix(platte, vec3(.90,.60,.30), gold);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness*(1.+.35*mod(sek,2.)*aussen), .34, gold);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 1., gold);')
    .replace('#include <emissivemap_fragment>', `
      float lauf = pow(.5+.5*sin(w1*6.2831853*3.-uTime*.9),6.), nut = strich(d0-${(R-0.36).toFixed(2)},.05,aa), takt = smoothstep(.06,.10,fract(w1*96.))*smoothstep(.94,.90,fract(w1*96.));
      totalEmissiveRadiance += uTint*nut*takt*(.35+1.1*lauf) + uTint*strich(d0-6.2,.018,aa)*(.35+.4*pow(.5+.5*sin(w1*6.2831853*2.+uTime*.7),4.)) + vec3(.55,.28,.10)*gold*.28;`);
    leiser(s);
  };
  return m;
}
/** Goldene Einlage im Boden: weiß gezeichnetes Muster wird zu poliertem Gold */
export function goldEinlage(canvas, schein=0.35){
  const t = new THREE.CanvasTexture(canvas); t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
  return leiserMat(new THREE.MeshStandardMaterial({ color:'#eab06a', metalness:1, roughness:0.34, emissive:'#8a4a18', emissiveIntensity:schein, alphaMap:t, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 }));
}
/** Die Sonne spiegelt sich auf flachen Flächen sonst als greller Fleck */
function leiser(s){ s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= .15;\n#ifdef USE_CLEARCOAT\nclearcoatSpecularDirect *= .12;\n#endif'); }
export function leiserMat(m){ m.onBeforeCompile = s=>leiser(s); return m; }
/** Bühnenplatte: dunkles Glas, darunter sieht man die Spiegelbilder der Becher */
export function buehnenGlas(){ const m = new THREE.MeshStandardMaterial({ color:'#2a0a2e', roughness:0.1, metalness:0.2, transparent:true, opacity:0.74 }); m.onBeforeCompile = leiser; return m; }

const extra = new Map();
export const mitGlanz = (m, k=1)=>{ extra.set(m, k); return m; };
for(const [n,k] of [['Weiss',1],['Lack',2.2],['Becherlack',2],['LackFlach',1.2],['Samt',1.2],['Dunkel',1.8],['Gold',2.6],['GoldFlach',2],['Fliege',1]]) mitGlanz(MAT[n], k);
export function glanz(env, t=0){ lampenZeit.value = t;  if(env) for(const [m,k] of extra) if(m.envMap!==env){ m.envMap = env; m.envMapIntensity = k; m.needsUpdate = true; } }
