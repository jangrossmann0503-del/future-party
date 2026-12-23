// Der Ausblick aus der Lobby: dieselbe Neustadt wie rund ums Spielbrett. Die Lobby liegt hoch oben über der Prachtstraße,
// direkt vor dem Glas steht die Kuppel mit den vier Welten. Alles kommt aus js/karte/, damit Lobby und Brett immer zusammenpassen.
import * as THREE from 'three';
import { stadt } from './karte/stadt.js';
import { strasse, ACHSE, TOR } from './karte/anflug.js';
import { himmel, kuppel, SONNE } from './karte/umgebung.js';
import { uhr } from './karte/stoffe.js';

/** Standort der Lobby in der Stadt: Meter vor der Kuppelmitte und Höhe des Lobbybodens über der Straße */
export const ORT = { r:374, y:64 };
const HALB = Math.atan2(Math.cos(ACHSE), Math.sin(ACHSE));
const drehung = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0), HALB), zurueck = drehung.clone().invert();
/** Richtung zur Sonne, von der Lobby aus gesehen */
export const SONNE_LOBBY = SONNE.clone().applyQuaternion(zurueck);
/** Punkt der Lobby → Punkt in der Stadt */
const inStadt = (v, aus)=>aus.copy(v).applyQuaternion(drehung).add(ORT_P);
const ORT_P = strasse(ORT.r, 0, ORT.y);

// In der Lobby steht die Stadt verschoben und gedreht. Ihre Shader rechnen aber mit Stadtkoordinaten, deshalb bekommen sie die Kamera umgerechnet.
const auge = { value:new THREE.Vector3() }, hell = { value:1.5 }, an = { value:.34 }, aus = { value:-1 };
function umstellen(m){
  if(m.userData.lobby) return; m.userData.lobby = true;
  const tausche = s=>{
    s.uniforms.uAuge = auge; s.uniforms.uHell = hell; if(s.uniforms.uDa) s.uniforms.uDa = an; if(s.uniforms.uWelle) s.uniforms.uWelle = aus;
    s.vertexShader = s.vertexShader.replace('vWelt=(modelMatrix*q).xyz','vWelt=q.xyz').replace('vK=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz','vK=(instanceMatrix*vec4(transformed,1.)).xyz').replace('vW=w.xyz', m.userData.skaliert ? `vW=position*vec3(1.,${m.userData.skaliert},1.)` : 'vW=position');
    s.fragmentShader = s.fragmentShader.replaceAll('cameraPosition','uAuge').replace('void main()','uniform vec3 uAuge; uniform float uHell;\nvoid main()');
    // klare Luft: weniger Dunst als beim Rundflug, kräftigere Farben, damit die Stadt durchs Glas nicht milchig wirkt
    s.fragmentShader = s.fragmentShader.replace('return mix(c,luft,min(m,.93)); }','c=mix(c,luft*.80,min(m*.72,.86)); float hd=dot(c,vec3(.3,.6,.1)); c=mix(vec3(hd),c,1.28); return max(c*mix(.62,.90,smoothstep(.0,.55,hd)),0.); }');
    s.fragmentShader = 'uniform vec3 uAuge;\n' + s.fragmentShader.replace('uniform vec3 uAuge; uniform float uHell;','uniform float uHell;')
      .replace('outgoingLight=dunstig(max(outgoingLight,0.),vWelt)','outgoingLight=dunstig(max(outgoingLight*uHell,0.),vWelt)');
  };
  if(m.isShaderMaterial){ tausche(m); return; }
  const alt = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s,r)=>{ alt.call(m,s,r); tausche(s); };
  m.customProgramCacheKey = ()=>'lobby-'+key;
}

export function baueAusblick(scene, renderer){
  // Himmel und seine Spiegelung wie auf dem Brett
  const himmelNetz = himmel(); scene.add(himmelNetz);
  const s = new THREE.Scene(); s.add(himmel());
  const b = new THREE.Mesh(new THREE.CircleGeometry(400,48), new THREE.MeshBasicMaterial({ color:'#7C86A8' })); b.rotation.x = -Math.PI/2; b.position.y = -8; s.add(b);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(s, .03, .5, 3000).texture; pm.dispose();

  // Sichtschneise: Zwischen Lobby und Kuppel bleiben die Häuser niedrig, daneben stehen die Türme wie überall
  const schneise = [];
  for(let d=24; d<ORT.r-118; d+=11) for(let w=-20; w<=20; w+=2.5){ const a = w*Math.PI/180, l = Math.tan(a)*d; if(Math.abs(l)<92) schneise.push(strasse(ORT.r-d, l, 26+Math.abs(w)*.5)); }
  // Zwei Spuren der Prachtstraße gingen mitten durch die Lobby: sie fliegen jetzt links und rechts dicht am Glas vorbei
  const luft = l=>l[0]===1 && l[4]>50 ? [1, l[1]<0?-18:18, l[2], l[3]*.62, l[1]<0?66.5:68.5, l[5]] : l;
  const city = stadt({ env, bahn:schneise, luft }), welt = city.gruppe;
  const dom = kuppel(); welt.add(dom);

  // Das Spielbrett unter der Kuppel: ein Bild, das genau von diesem Platz aus aufgenommen ist (Werkzeug: lobby-brett.mjs, siehe README.md)
  const bild = new THREE.TextureLoader().load('bilder/lobby-brett.webp'); bild.colorSpace = THREE.SRGBColorSpace; bild.anisotropy = 8;
  const brett = new THREE.Mesh(new THREE.PlaneGeometry(BILD.b, BILD.h), new THREE.MeshBasicMaterial({ map:bild, transparent:true, depthWrite:false, fog:false, color:new THREE.Color(BILD.hell,BILD.hell,BILD.hell) }));
  brett.position.set(0, BILD.y, 0); brett.rotation.y = HALB; brett.renderOrder = 1; welt.add(brett);

  // Das goldene Tor stünde vor den Welten. Die großen Tafeln hängen links und rechts der Schneise und zeigen zur Lobby.
  const tafeln = [], plaetze = [[120,-54,60],[118,53,58]];
  welt.children.forEach(t=>{ if(!t.isGroup || t===dom) return; if(t.children.some(k=>k.geometry?.type==='TorusGeometry')) t.visible = false; else if(t.children.length===3) tafeln.push(t); });
  tafeln.forEach((t,i)=>{ const o = plaetze[i]; if(!o){ t.visible = false; return; }
    t.position.copy(strasse(ORT.r-o[0], o[1], o[2])); t.lookAt(ORT_P.x, o[2], ORT_P.z); t.scale.setScalar(1.05); });

  welt.traverse(o=>{ if(o.material && o!==brett) [].concat(o.material).forEach(m=>{ if(o.parent===dom && m.isShaderMaterial) m.userData.skaliert = o.scale.y.toFixed(4); umstellen(m); }); });
  welt.quaternion.copy(zurueck); welt.position.copy(ORT_P).negate().applyQuaternion(zurueck);
  // Kleinteile nur im direkten Blick, nicht im Spiegelboden (spart Rechenzeit)
  welt.children.forEach(o=>{ if(o.isInstancedMesh || o.geometry?.isInstancedBufferGeometry) o.layers.set(1); });
  // Bäume hinter der Lobby sieht niemand
  { const im = welt.getObjectByName('baeume'), m = new THREE.Matrix4(), p = new THREE.Vector3(), c = new THREE.Color(); let n = 0;
    for(let i=0;i<im.count;i++){ im.getMatrixAt(i,m); p.setFromMatrixPosition(m).sub(ORT_P).applyQuaternion(zurueck); if(p.z>-20 || Math.abs(p.x)>-p.z*2+30) continue; im.getColorAt(i,c); im.setMatrixAt(n,m); im.setColorAt(n++,c); } im.count = im.userData.voll = n; }
  scene.add(welt);

  const blick = new THREE.Vector3();
  return { gruppe:welt, himmel:himmelNetz, quality:q=>city.quality(q), hell,
    update(t, dt, kamera){ uhr.value = t; if(kamera) inStadt(kamera.position, auge.value); city.update(t, auge.value, kamera?.getWorldDirection(blick).applyQuaternion(drehung)); } };
}
/** Größe und Lage des Brettbildes in Metern */
export const BILD = { b:248, h:112, y:18, hell:1.18 };
