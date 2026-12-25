// Skins aus dem Neustadt-Kader (GLB mit Animationen: Stehen, Laufen, Schritt, Winken, Jubeln, Tanzen).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SKINS = [
  { id:'kurier',     name:'Sky-Kurier' },
  { id:'pixelkatze', name:'Pixelkatze' },
  { id:'gartenbot',  name:'Gartenbot' },
  { id:'metro',      name:'Metro' },
  { id:'ninja',      name:'Ninja' },
  { id:'tv',         name:'TV' },
  { id:'tveis',      name:'Eis-TV' },
  { id:'geist',      name:'Geist' },
  { id:'disco',      name:'Disco' },
  { id:'eule',       name:'Eule' },
  { id:'eis',        name:'Eis' },
  { id:'fisch',      name:'Fisch' },
  { id:'blubbo',     name:'Blubbo' },
  { id:'hai',        name:'Hai' },
  { id:'kaktus',     name:'Kaktus' },
  { id:'pilz',       name:'Pilz' },
  { id:'topf',       name:'Topf' },
  { id:'wikinger',   name:'Wikinger' },
];
export const SKIN_IDS = new Set(SKINS.map(s=>s.id));
export const skinName = id => SKINS.find(s=>s.id===id)?.name || id;
export const thumbUrl = id => `skins/thumbs/${id}.webp`;

const loader = new GLTFLoader();
const cache = new Map();
const TARGET_HEIGHT = 1.8;

// ---------- Weniger Zeichenaufrufe ----------
// Eine Figur besteht aus rund 60 Einzelteilen. Alles, was am selben Knochen hängt, wird beim Laden zu einem Teil verschmolzen;
// Farbe, Rauheit, Metall, Leuchten und Klarlack stehen danach an den Ecken. Durchsichtiges und Teile mit Bildern bleiben eigen.
function lackStoff(m){
  m.onBeforeCompile = s=>{
    s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aRau; attribute vec3 aGlut; varying vec4 vRau; varying vec3 vGlut;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRau = aRau; vGlut = aGlut;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vRau; varying vec3 vGlut;').replace('#include <roughnessmap_fragment>','float roughnessFactor = vRau.x;').replace('#include <metalnessmap_fragment>','float metalnessFactor = vRau.y;')
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance += vGlut;')
      .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.clearcoat = vRau.z; material.clearcoatRoughness = min(max(vRau.w,.0525)+geometryRoughness,1.);');
  };
  m.customProgramCacheKey = ()=>'skinlack';
  m.clone = function(){ return lackStoff(new THREE.MeshPhysicalMaterial().copy(this)); };
  return m;
}
const LACK = new Map();
const lack = seite=>{ if(!LACK.has(seite)) LACK.set(seite, lackStoff(new THREE.MeshPhysicalMaterial({ vertexColors:true, side:seite, clearcoat:1 }))); return LACK.get(seite); };
function verschmelzen(scene){
  const eltern = new Map();
  scene.traverse(o=>{
    if(!o.isMesh || o.isSkinnedMesh || o.children.length || Array.isArray(o.material) || o.morphTargetInfluences) return; const m = o.material;
    if(!m.isMeshStandardMaterial || m.transmission>0 || m.sheen>0 || m.iridescence>0 || m.clearcoatMap || m.transparent || m.vertexColors || m.map || m.normalMap || m.emissiveMap || m.roughnessMap || m.metalnessMap || m.alphaTest>0 || m.flatShading || !o.visible) return;
    if(!eltern.has(o.parent)) eltern.set(o.parent, new Map()); const g = eltern.get(o.parent); if(!g.has(m.side)) g.set(m.side, []); g.get(m.side).push(o);
  });
  for(const [knoten,gruppen] of eltern) for(const [seite,liste] of gruppen){
    const teile = liste.map(o=>{
      const q = o.geometry, n = q.attributes.position.count, m = o.material, g = new THREE.BufferGeometry(), voll = (werte)=>{ const a = new Float32Array(n*werte.length); for(let i=0;i<n;i++) a.set(werte, i*werte.length); return new THREE.BufferAttribute(a, werte.length); };
      g.setAttribute('position', q.attributes.position.clone()); g.setAttribute('normal', q.attributes.normal.clone());
      const e = m.emissive.clone().multiplyScalar(m.emissiveIntensity); g.setAttribute('color', voll([m.color.r,m.color.g,m.color.b])); g.setAttribute('aRau', voll([m.roughness,m.metalness,m.clearcoat||0,m.clearcoatRoughness||0])); g.setAttribute('aGlut', voll([e.r,e.g,e.b]));
      const I = q.index ? Array.from(q.index.array) : Array.from({ length:n },(_,i)=>i); o.updateMatrix(); if(o.matrix.determinant()<0) for(let i=0;i<I.length;i+=3){ const x = I[i]; I[i] = I[i+1]; I[i+1] = x; }
      g.setIndex(I); g.applyMatrix4(o.matrix); return g;
    });
    const ganz = mergeGeometries(teile); if(!ganz) continue;
    const mesh = new THREE.Mesh(ganz, lack(seite)); mesh.name = (knoten.name || 'teil')+'_lack'; for(const o of liste){ knoten.remove(o); o.geometry.dispose(); } knoten.add(mesh);
  }
}

/** Lädt ein Skin-Modell einmal und liefert danach immer dieselbe Vorlage. */
export function loadSkin(id){
  if(!SKIN_IDS.has(id)) id = SKINS[0].id;
  if(!cache.has(id)){
    cache.set(id, loader.loadAsync(`skins/${id}.glb`).then(gltf=>{
      const scene = gltf.scene;
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      const h = Math.max(0.01, box.max.y - box.min.y);
      verschmelzen(scene);
      scene.traverse(o=>{ if(o.isMesh){ o.castShadow = !/^Eye/.test(o.parent?.name||'') && !/^Eye/.test(o.name) && !o.material.transparent; o.receiveShadow = false; } });
      return { scene, clips:gltf.animations, scale:TARGET_HEIGHT/h, minY:box.min.y };
    }).catch(e=>{ cache.delete(id); throw e; }));
  }
  return cache.get(id);
}

/** Eine eigene Kopie mit eigenem Animations-Mixer. */
export async function instantiateSkin(id){
  const t = await loadSkin(id);
  const model = cloneSkeleton(t.scene);
  const holder = new THREE.Group();
  model.scale.setScalar(t.scale);
  model.position.y = -t.minY * t.scale;
  holder.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  t.clips.forEach(c=>{ actions[c.name] = mixer.clipAction(c); });
  let current = null;
  function play(name, { once=false, fade=0.25, then='Stehen' } = {}){
    const a = actions[name]; if(!a) return;
    if(current === a && !once) return;
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    if(current) a.crossFadeFrom(current, fade, false);
    a.play();
    current = a;
    if(once){
      const onDone = e=>{ if(e.action===a){ mixer.removeEventListener('finished', onDone); if(current===a) play(then); } };
      mixer.addEventListener('finished', onDone);
    }
  }
  play('Stehen', { fade:0 });
  return { id, holder, mixer, play };
}
