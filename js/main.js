// Blame Your Friends – Lobby. Startet Titelbildschirm, baut Szene, steuert Kamera und Oberfläche.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { HORIZON } from './city.js';
import { baueAusblick } from './lobbywelt.js';
import { buildHall, PAD_POS } from './hall.js';
import { createCharacter } from './characters.js';
import { Party, MAX_PLAYERS, COLORS, cleanCode } from './net.js';
import { SKINS, SKIN_IDS, skinName, thumbUrl, loadSkin } from './skins.js';
import { Music } from './music.js';
import { Game } from './game.js';
import { RULE_DEFS, defaultRules, cleanRules } from './rules.js';
import { MINISPIELE, GRUPPEN, gruppeVon, minispiel, MinispielStarter } from './minigames/index.js';
import { spielbild } from './slotmaschine.js';
import { coinsFor, helfer, showPodium } from './minigames/common.js';
import { zeigeTafel } from './minigames/tafel.js';
import { gleichstand, ordneNachWurf, zeigeStechen, WARTE, ROLLT, STEHT } from './minigames/wuerfeln.js';
import { Controller } from './controller.js';

const $ = id => document.getElementById(id);
const PLAYERS = COLORS.map(color=>({ color }));

// ---------- Einstellungen ----------
const settings = { quality:'high', reflect:true, bloom:true, parallax:true, fps:false, music:true, volume:60 };
try { Object.assign(settings, JSON.parse(localStorage.getItem('skynest-settings')||'{}')); } catch(e){}
const saveSettings = ()=>{ try{ localStorage.setItem('skynest-settings', JSON.stringify(settings)); }catch(e){} };

// ---------- Renderer ----------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

canvas.addEventListener('webglcontextlost', e=>{ e.preventDefault(); console.warn('WebGL-Kontext verloren – wird wiederhergestellt'); });
canvas.addEventListener('webglcontextrestored', ()=>{ applySettings(); });

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(HORIZON.clone().lerp(new THREE.Color('#5a3f8a'),0.5), 0.0013);
const camera = new THREE.PerspectiveCamera(38, innerWidth/innerHeight, 0.1, 4000);

// Die Schrift der Leuchttafeln muss da sein, bevor sie gemalt werden (höchstens kurz warten)
await Promise.race([document.fonts.load('900 60px Unbounded').catch(()=>{}), new Promise(r=>setTimeout(r,1500))]);
const city = baueAusblick(scene, renderer);
camera.layers.enable(1);      // Bäume, Verkehr und Laternen der Stadt
const H = buildHall(scene);

// Umgebungs-Reflexionen einmal aus der Szene erzeugen (Stadt + Halle)
{
  const pm = new THREE.PMREMGenerator(renderer);
  H.mirror.visible = false;
  const env = pm.fromScene(scene, 0.04, 0.5, 3000, { position:new THREE.Vector3(0,2,-2) });
  scene.environment = env.texture;
  scene.environmentIntensity = 0.6;
  H.mirror.visible = true;
  pm.dispose();
}

// Charaktere
const chars = PLAYERS.map((p,i)=>{
  const c = createCharacter(p.color);
  c.root.position.copy(PAD_POS[i]).setY(0.22);
  scene.add(c.root);
  return c;
});

// ---------- Postprocessing ----------
const composer = new EffectComposer(renderer);
const glatt = n=>[composer.renderTarget1, composer.renderTarget2].forEach(rt=>{ if(rt.samples!==n){ rt.samples = n; rt.dispose(); } });   // Kantenglättung
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const wurfPass = new RenderPass(new THREE.Scene(), camera);      // Würfel liegen über dem Brett, mit eigener Kamera
wurfPass.clear = false; wurfPass.clearDepth = true; wurfPass.enabled = false;
composer.addPass(wurfPass);
// Schutz: ein einziges NaN/Inf-Pixel würde vom Bloom übers ganze Bild verschmiert -> schwarzer Bildschirm
const sanitize = new ShaderPass({
  uniforms:{ tDiffuse:{value:null} },
  vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader:`uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c=texture2D(tDiffuse,vUv);
      if(any(isnan(c)) || any(isinf(c))) c=vec4(0.,0.,0.,1.);
      gl_FragColor=vec4(clamp(c.rgb,0.,40.),c.a); }`
});
composer.addPass(sanitize);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.3, 0.4, 1.2);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const vignette = new ShaderPass({
  uniforms:{ tDiffuse:{value:null}, uAmt:{value:0.9} },
  vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader:`uniform sampler2D tDiffuse; uniform float uAmt; varying vec2 vUv;
    void main(){ vec4 c=texture2D(tDiffuse,vUv); vec2 d=vUv-.5; float v=smoothstep(.85,.25,length(d*vec2(1.,.8))); c.rgb*=mix(1.,v,uAmt*.55)+0.0; gl_FragColor=c; }`
});
composer.addPass(vignette);

// Bildstimmung: Das Brett hat kräftige, klare Farben und kaum Leuchten; Lobby und Minispiele bleiben, wie sie waren.
const STIL = {
  lobby:{ ton:THREE.ACESFilmicToneMapping, licht:0.92, bloom:0.3,  ab:1.2, rand:0.9 },
  board:{ ton:THREE.NeutralToneMapping,    licht:1.0,  bloom:0.14, ab:1.0, rand:0.45 },
};
function bildstil(art){
  const s = STIL[art];
  renderer.toneMapping = s.ton; renderer.toneMappingExposure = s.licht; bloom.strength = s.bloom; bloom.threshold = s.ab; vignette.uniforms.uAmt.value = s.rand;
  glatt(art==='board' && settings.quality!=='low' ? 4 : 0);
}

// Schafft die Grafikkarte das Bild dauerhaft nicht flüssig, sinkt die Auflösung um eine kleine Stufe (höchstens zwei). Hilft das nicht, geht es zurück.
const wacht = { stufe:0, zeiten:[], ruhe:60, vorher:0, fest:false };
function aufloesung(){
  const scharf = mode==='minispiel' && starter?.spiel?.I?.scharf ? { mid:1.25, high:1.5 }[settings.quality] || 0 : 0;      // Nah dran zeigt Oberflächen bildfüllend und rechnet darum feiner
  const voll = Math.max(scharf, { low:0.75, mid:1, high:Math.min(devicePixelRatio,1.5) }[settings.quality] || 1);
  const pr = Math.max(Math.min(voll,.88), voll*[1,.85,.72][wacht.stufe]);
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr);
}
function wache(ms){
  if(wacht.fest || settings.quality==='low' || ms>120 || document.hidden) return;
  if(wacht.ruhe>0){ wacht.ruhe--; return; }
  wacht.zeiten.push(ms); if(wacht.zeiten.length<120) return;
  const m = wacht.zeiten.sort((a,b)=>a-b)[60]; wacht.zeiten = [];
  if(wacht.vorher && m>wacht.vorher*.93){ wacht.stufe--; wacht.fest = true; aufloesung(); return; }      // es lag nicht an der Auflösung
  wacht.vorher = 0;
  if(m>22 && wacht.stufe<2){ wacht.vorher = m; wacht.stufe++; wacht.ruhe = 30; aufloesung(); }
}

function applySettings(){
  aufloesung();
  renderer.shadowMap.enabled = settings.quality !== 'low';
  H.sun.castShadow = settings.quality !== 'low';
  city.quality(settings.quality);
  game?.board?.quality(settings.quality);
  if(game) game.buehne.funken.menge = settings.quality==='low' ? .4 : 1;
  if(mode==='board') bildstil('board');
  H.mirror.visible = settings.reflect;
  bloom.enabled = settings.bloom;
  $('fps').classList.toggle('hidden', !settings.fps);
  $('setQuality').value = settings.quality;
  $('setReflect').checked = settings.reflect;
  $('setBloom').checked = settings.bloom;
  $('setParallax').checked = settings.parallax;
  $('setFps').checked = settings.fps;
  $('setMusic').checked = settings.music;
  $('setVolume').value = settings.volume;
  music.setVolume(settings.volume/100);
  music.enabled = settings.music;
  resize();
}
function resize(){
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w,h,false); composer.setSize(w,h);
  camera.aspect = w/h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// ---------- Spielzustand ----------
let mode = 'title';        // title | lobby | board | minispiel
let nPlayers = 0;          // Anzahl belegter Plätze
let members = [];          // [{id,name,color,slot,bot,isMe,host}] – nach Slot sortiert
let partyInfo = { code:null, isHost:true, online:false };
const hot = self.claude?.hot;
const music = new Music();
const starter = new MinispielStarter({ renderer, uebersetze, getVolume:()=>settings.volume/100 });
let mySkin = null;
try { mySkin = localStorage.getItem('skynest-skin'); } catch(e){}
if(!SKIN_IDS.has(mySkin)) mySkin = SKINS[(Math.random()*SKINS.length)|0].id;
loadSkin(mySkin).catch(()=>{});   // schon mal vorladen
let myName = 'Spieler';
try { myName = localStorage.getItem('skynest-name') || ('Spieler' + (100+Math.floor(Math.random()*900))); } catch(e){ myName = 'Spieler' + (100+Math.floor(Math.random()*900)); }

function highestSlot(){ return members.reduce((m,p)=>Math.max(m,p.slot), -1); }
function visiblePads(){ const used = highestSlot()+1; return Math.min(MAX_PLAYERS, Math.max(4, used + (used>=4 && used<MAX_PLAYERS ? 1 : 0))); }
function memberAt(slot){ return members.find(m=>m.slot===slot); }

function applyMembers(list){
  members = list;
  nPlayers = members.length;
  if(mode!=='lobby') return renderParty();
  for(let i=0;i<MAX_PLAYERS;i++){
    const m = memberAt(i);
    if(m && !chars[i].visible){ chars[i].show(); H.pads[i].flash = 1; }
    if(!m && chars[i].visible) chars[i].hide();
    H.pads[i].occupied = !!m;
    H.pads[i].color.set(COLORS[i]);
    if(m) chars[i].setSkin(m.skin);
  }
  renderParty();
}

function renderParty(){
  $('count').textContent = `${nPlayers}/${MAX_PLAYERS}`;
  const ul = $('partyList'); ul.innerHTML = '';
  members.forEach(p=>{
    const li = document.createElement('li');
    const dot = document.createElement('i'); dot.style.background = p.color; dot.style.color = p.color;
    const name = document.createElement('span'); name.textContent = p.name + (p.isMe?' (du)':'') + (p.host?' · Host':'');
    const ready = document.createElement('small'); ready.textContent = p.bot ? 'Bot' : 'bereit';
    li.append(dot,name,ready); ul.append(li);
  });
  const host = partyInfo.isHost;
  $('partyCode').textContent = partyInfo.code || (partyInfo.online ? '…' : 'offline');
  $('btnCopy').disabled = !partyInfo.code;
  $('btnAdd').hidden = $('btnRemove').hidden = !host;
  $('btnAdd').disabled = !host || nPlayers>=MAX_PLAYERS;
  $('btnRemove').disabled = !host || !members.some(m=>m.bot);
  $('btnStart').disabled = !host;
  $('btnStart').textContent = host ? 'Spiel starten' : 'Warte auf Host …';
  $('btnStart').classList.toggle('waiting', !host);
}

const party = new Party({
  onState: (list, info)=>{ partyInfo = info; applyMembers(list); },
  onStart: rules=>{ endeFinale(); if(mode==='minispiel') verlasseMinispiel('lobby', { still:true }); runCountdown(cleanRules(rules)); },
  onLobby: ()=>{ endeFinale(); if(mode==='minispiel') verlasseMinispiel('lobby', { still:true }); else leaveBoard(); },
  onStatus: msg=>{ $('netStatus').textContent = msg; },
  onError: msg=>toast(msg),
  onHostLost: ()=>{ endeFinale(); if(mgLauf?.netz) verlasseMinispiel('lobby', { still:true }); createOwnParty(); },
  onSpiel: (m, von)=>netzNachricht(m, von),
  onWeg: id=>netzWeg(id),
  onNeu: id=>{ if(mgLauf?.netz) party.sende({ t:'mglaeuft', id:mgLauf.netz.spiel }, [id]); },
});
addEventListener('pagehide', e=>{ if(!e.persisted) party.leave(); });      // die anderen merken es sofort
document.addEventListener('visibilitychange', ()=>starter.netz?.hintergrund(document.hidden));

window.__party = party;   // zum Debuggen in der Konsole
let neuVersuch = 0;
async function createOwnParty(){
  clearTimeout(neuVersuch);
  $('netStatus').textContent = 'Party wird erstellt …';
  const code = await party.host(myName, mySkin);
  if(code){
    $('netStatus').textContent = 'Schick Freunden den Link oder den Code.';
    try{ history.replaceState(null,'', location.pathname + '?party=' + code + keepPeerhost()); }catch(e){}
  } else neuVersuch = setTimeout(versucheErneut, 8000);
}
/** Ohne Verbindung immer wieder versuchen, aber nur, solange man allein in der Lobby steht. */
function versucheErneut(){
  if(party.online || !party.isHost) return;
  if(mode==='lobby' && members.length<2) createOwnParty(); else neuVersuch = setTimeout(versucheErneut, 8000);
}
function keepPeerhost(){ const q = new URLSearchParams(location.search); return ['peerhost','funk'].map(k=>q.get(k) ? '&'+k+'='+encodeURIComponent(q.get(k)) : '').join(''); }
async function joinParty(code){
  clearTimeout(neuVersuch);
  $('netStatus').textContent = 'Verbinde mit Party ' + code + ' …';
  try{
    await party.join(code, myName, mySkin);
    $('netStatus').textContent = 'Du bist in der Party von jemand anderem.';
    try{ history.replaceState(null,'', location.pathname + '?party=' + code + keepPeerhost()); }catch(e){}
    return true;
  }catch(e){
    $('netStatus').textContent = '';
    throw e;
  }
}

// Namensschilder (HTML, damit sie scharf bleiben)
const tags = PLAYERS.map((p,i)=>{
  const d = document.createElement('div'); d.className='tag'; d.style.setProperty('--c',p.color);
  $('tags').append(d); return d;
});

// ---------- Kamera ----------
const camPos = new THREE.Vector3(0, 2.6, 3.5), camLook = new THREE.Vector3(0, 6, -60);
const wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
let wantFov = 38;
const mouse = new THREE.Vector2();
addEventListener('pointermove', e=>{ mouse.set(e.clientX/innerWidth*2-1, e.clientY/innerHeight*2-1); });

function lobbyFraming(n){
  // Box um die sichtbaren Plattformen inkl. Figurenhöhe
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(let i=0;i<n;i++){ const p=PAD_POS[i]; minX=Math.min(minX,p.x); maxX=Math.max(maxX,p.x); minZ=Math.min(minZ,p.z); maxZ=Math.max(maxZ,p.z); }
  const cx = (minX+maxX)/2, cz = (minZ+maxZ)/2;
  const look = new THREE.Vector3(cx, 1.45, cz - 0.5);
  const dir = new THREE.Vector3(0, 0.2, 1).normalize();
  // Jede Plattform (inkl. Figur) muss ins Bild passen – vordere Plattformen sind näher an der Kamera.
  // Reicht der Raum nicht (Hochformat), wird das Sichtfeld breiter statt die Kamera durch die Wand zu schieben.
  let fov = 38, d = 0;
  for(; fov<=95; fov+=1){
    const vfov = THREE.MathUtils.degToRad(fov);
    const tanH = Math.tan(vfov/2)*camera.aspect;
    let need = 2.6 / Math.tan(vfov/2);
    for(let i=0;i<n;i++){ const p=PAD_POS[i]; need = Math.max(need, (Math.abs(p.x-cx)+1.7)/tanH + (p.z-look.z)); }
    d = Math.max(need/dir.z, 7.5);
    if(look.z + d*dir.z < 11.8) break;
  }
  d = Math.min(d, (11.8-look.z)/dir.z);
  wantFov = fov;
  wantLook.copy(look);
  wantPos.copy(look).addScaledVector(dir, d);
}

// ---------- Ablauf ----------
// Auf dem Titelbild feiern schon vier zufällige Figuren. Mit der ersten Taste machen sie der Party Platz
const band = { da:false, uhr:0, dran:-1 };
function titelBand(){
  if(mode!=='title' || band.da) return; band.da = true; band.uhr = 2.4;
  const wahl = SKINS.map(s=>s.id).filter(id=>id!==mySkin); for(let i=wahl.length-1;i>0;i--){ const j = Math.random()*(i+1)|0; [wahl[i],wahl[j]] = [wahl[j],wahl[i]]; }
  [mySkin, ...wahl].slice(0,4).forEach((id,i)=>setTimeout(()=>chars[i].setSkin(id).then(()=>{ if(mode!=='title') return; chars[i].show(); H.pads[i].occupied = true; H.pads[i].color.set(COLORS[i]); H.pads[i].flash = 1; }), 250+i*260));
}
function bandSchritt(dt){
  if(!band.da || (band.uhr -= dt)>0) return; band.uhr = 1.1+Math.random()*0.9; let i = Math.random()*4|0; if(i===band.dran) i = (i+1)%4; band.dran = i;
  const c = chars[i]; if(c.visible) [()=>c.dance(), ()=>c.cheer(), ()=>c.dance(), ()=>c.wave()][Math.random()*4|0]();
}
function bandWeg(){ if(!band.da) return; band.da = false; for(let i=0;i<4;i++){ chars[i].hide(); H.pads[i].occupied = false; } }

let introT = 0;
let joinedOnce = false;
function enterLobby(){
  if(mode!=='title') return;
  mode = 'lobby'; bandWeg();
  music.start();
  $('title').classList.add('leave');
  setTimeout(()=>{ $('title').classList.add('hidden'); $('title').classList.remove('leave'); $('hud').classList.remove('hidden'); }, 700);
  introT = 0;
  setTimeout(()=>applyMembers(members), 900);
  setTimeout(()=>game.vorladen(), 2500);
  if(!joinedOnce){
    joinedOnce = true;
    const code = cleanCode(new URLSearchParams(location.search).get('party'));
    if(code.length===5){
      joinParty(code).catch(e=>{ toast(e.message + ' Du bekommst eine eigene Party.'); createOwnParty(); });
    } else createOwnParty();
  }
}
function toTitle(){
  closePanels();
  setTab('lobby');
  mode = 'title';
  $('hud').classList.add('hidden');
  $('title').classList.remove('hidden');
  for(let i=0;i<MAX_PLAYERS;i++) chars[i].hide(), H.pads[i].occupied=false;
  band.da = false; setTimeout(titelBand, 500);
}

// Eingabe: beliebige Taste startet
addEventListener('keydown', e=>{
  if(mode==='title'){ if(!$('loader').classList.contains('fade')) return; e.preventDefault(); enterLobby(); return; }
  if(e.target.closest?.('input,select,textarea')) return;
  if(mode==='minispiel'){ if(e.key==='Escape') openPanel ? closePanels() : zeigeMinispielMenue(); return; }
  if(mode==='board'){ if(e.key==='Escape'){ if(openPanel) closePanels(); else if(game.mode==='intro') game.skip(); else showPanel('panelBoardMenu'); } return; }
  if(mode==='finale') return;
  if(e.key==='Escape'){ if(openPanel) closePanels(); else showPanel('panelMenu'); }
  else if((e.key==='Enter'||e.key===' ') && !openPanel && document.activeElement===document.body){ e.preventDefault(); startGame(); }
});
$('title').addEventListener('pointerdown', ()=>enterLobby());

// Panels
let openPanel = null;
function showPanel(id){ closePanels(); openPanel=id; $(id).classList.remove('hidden'); ($(id).querySelector('[data-fokus]') || $(id).querySelector('button,select'))?.focus(); }
function closePanels(){ document.querySelectorAll('.panel').forEach(p=>p.classList.add('hidden')); openPanel=null; if(starter.pause) starter.pausiere(false); }
document.querySelectorAll('.panel').forEach(p=>{
  p.addEventListener('pointerdown', e=>{ if(e.target===p) closePanels(); });
  p.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click', closePanels));
});
$('btnMenu').addEventListener('click', ()=>showPanel('panelMenu'));

// ---------- Skins-Tab ----------
let tab = 'lobby';
function mySlot(){ return members.find(m=>m.isMe)?.slot ?? 0; }
function setTab(t){
  tab = t;
  $('tabLobby').setAttribute('aria-selected', t==='lobby');
  $('tabSkins').setAttribute('aria-selected', t==='skins');
  $('skinPanel').classList.toggle('hidden', t!=='skins');
  $('hud').classList.toggle('skin-mode', t==='skins');
  if(t==='skins') renderSkins();
}
function renderSkins(){
  const grid = $('skinGrid');
  if(!grid.children.length){
    SKINS.forEach(sk=>{
      const b = document.createElement('button');
      b.dataset.skin = sk.id;
      const img = document.createElement('img'); img.src = thumbUrl(sk.id); img.alt = ''; img.loading = 'lazy';
      const sp = document.createElement('span'); sp.textContent = sk.name;
      b.append(img, sp);
      b.addEventListener('click', ()=>chooseSkin(sk.id));
      grid.append(b);
    });
  }
  grid.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed', b.dataset.skin===mySkin));
  $('skinCurrent').textContent = skinName(mySkin);
}
function chooseSkin(id){
  if(!SKIN_IDS.has(id)) return;
  mySkin = id;
  try{ localStorage.setItem('skynest-skin', id); }catch(e){}
  party.setSkin(id);
  renderSkins();
}
$('tabLobby').addEventListener('click', ()=>setTab('lobby'));
$('tabSkins').addEventListener('click', ()=>setTab('skins'));
$('btnSettings').addEventListener('click', ()=>showPanel('panelSettings'));
$('btnToTitle').addEventListener('click', toTitle);
$('btnHelp').addEventListener('click', ()=>$('helpText').classList.toggle('hidden'));
$('btnAdd').addEventListener('click', ()=>party.addBot());
$('btnRemove').addEventListener('click', ()=>party.removeBot());
$('btnCopy').addEventListener('click', async ()=>{
  const link = location.origin + location.pathname + '?party=' + partyInfo.code + keepPeerhost();
  try{ await navigator.clipboard.writeText(link); toast('Link kopiert! Schick ihn deinen Freunden.'); }
  catch(e){ toast('Party-Code: ' + partyInfo.code); }
});
$('btnJoin').addEventListener('click', ()=>{
  $('inName').value = myName; $('inCode').value = ''; $('joinError').classList.add('hidden');
  showPanel('panelParty'); $('inCode').focus();
});
function saveName(){
  const n = $('inName').value.trim().slice(0,16);
  if(n && n!==myName){ myName = n; try{ localStorage.setItem('skynest-name', n); }catch(e){} party.setName(n); }
}
$('joinForm').addEventListener('submit', async e=>{
  e.preventDefault();
  saveName();
  const code = cleanCode($('inCode').value);
  if(!code){ closePanels(); return; }      // nur Name geändert
  const btn = e.submitter; if(btn) btn.disabled = true;
  try{ await joinParty(code); closePanels(); toast('Du bist der Party ' + code + ' beigetreten!'); }
  catch(err){ $('joinError').textContent = err.message; $('joinError').classList.remove('hidden'); if(!party.online) createOwnParty(); }
  finally{ if(btn) btn.disabled = false; }
});
$('btnNewParty').addEventListener('click', ()=>{ saveName(); closePanels(); createOwnParty(); });
$('setQuality').addEventListener('change', e=>{ settings.quality=e.target.value; Object.assign(wacht,{ stufe:0, zeiten:[], ruhe:60, vorher:0, fest:false }); saveSettings(); applySettings(); });
$('setMusic').addEventListener('change', e=>{ settings.music=e.target.checked; saveSettings(); music.setEnabled(settings.music); });
$('setVolume').addEventListener('input', e=>{ settings.volume=+e.target.value; saveSettings(); music.setVolume(settings.volume/100); });
[['setReflect','reflect'],['setBloom','bloom'],['setParallax','parallax'],['setFps','fps']].forEach(([id,k])=>
  $(id).addEventListener('change', e=>{ settings[k]=e.target.checked; saveSettings(); applySettings(); }));

// ---------- Spiel starten: Regeln wählen → Countdown → Spielbrett ----------
let rules = defaultRules();
try { rules = cleanRules(JSON.parse(localStorage.getItem('skynest-rules')||'null')); } catch(e){}
let counting = false;
function startGame(){
  if(counting || mode!=='lobby' || !partyInfo.isHost) return;
  renderRules();
  showPanel('panelRules');
}
function renderRules(){
  const box = $('rulesList'); box.innerHTML = '';
  RULE_DEFS.forEach(d=>{
    const row = document.createElement('div'); row.className = 'rule';
    const lab = document.createElement('div');
    const b = document.createElement('b'); b.textContent = d.label; lab.append(b);
    if(d.hint){ const sm = document.createElement('small'); sm.textContent = d.hint; lab.append(sm); }
    const seg = document.createElement('div'); seg.className = 'seg'; seg.setAttribute('role','group'); seg.setAttribute('aria-label', d.label);
    if(!d.options.length){ const e = document.createElement('span'); e.className = 'empty'; e.textContent = d.empty; seg.append(e); }
    d.options.forEach(([v,text])=>{
      const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = text;
      btn.setAttribute('aria-pressed', rules[d.key]===v);
      btn.addEventListener('click', ()=>{ rules[d.key] = v; seg.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed', x===btn)); });
      seg.append(btn);
    });
    row.append(lab, seg); box.append(row);
  });
}
$('rulesForm').addEventListener('submit', e=>{
  e.preventDefault();
  try{ localStorage.setItem('skynest-rules', JSON.stringify(rules)); }catch(err){}
  closePanels();
  party.startGame({ ...rules });
});
function runCountdown(r){
  if(counting || mode!=='lobby') return;
  counting = true;
  const btn = $('btnStart'); btn.classList.add('waiting'); btn.textContent = 'Startet …';
  const cd = $('countdown'), span = cd.querySelector('span');
  cd.classList.remove('hidden');
  let n = 3;
  const tick = ()=>{
    if(n===0){
      cd.classList.add('hidden'); counting=false; renderParty();
      enterBoard(r);
      return;
    }
    span.textContent = n; span.style.animation='none'; void span.offsetWidth; span.style.animation='';
    H.pads.forEach((p,i)=>{ if(p.occupied) p.flash = 0.8; });
    chars.forEach(c=>c.visible && (n===1 ? c.cheer() : c.wave()));
    n--; setTimeout(tick, 900);
  };
  tick();
}
$('btnStart').addEventListener('click', startGame);

// ---------- Spielbrett ----------
const game = new Game({ renderer, env:scene.environment, music, getVolume:()=>settings.volume/100 });
/**
 * Vor dem Aufblenden alles einmal übersetzen und in den Grafikspeicher laden, auch was gerade nicht im Bild ist.
 * Sonst stockt das Spiel jedes Mal, wenn etwas zum ersten Mal auftaucht. gilt(): noch dieselbe Szene?
 */
let waermt = 0;
function uebersetze(s, c, ganz){ renderer.setRenderTarget(composer.renderTarget1); try{ return renderer.compileAsync(s,c,ganz); } finally { renderer.setRenderTarget(null); } }      // ins Zwischenbild, sonst entstehen die falschen Shader
async function aufwaermen(szene, gilt, dazu){
  waermt++; let weg = null;
  try{
    weg = dazu?.();
    await Promise.race([Promise.all([uebersetze(szene,camera), weg ? uebersetze(wurfPass.scene,wurfPass.camera) : 0]), new Promise(r=>setTimeout(r,8000))]);
    if(!gilt()) return;
    const l = []; [szene, weg ? wurfPass.scene : null].forEach(s=>s?.traverse(o=>{ if(o.frustumCulled){ o.frustumCulled = false; l.push(o); } }));
    wurfPass.enabled = !!weg;
    try{ composer.render(0); } finally { wurfPass.enabled = false; l.forEach(o=>o.frustumCulled = true); }
  } catch(e){ console.warn('Aufwärmen übersprungen', e); }
  finally { weg?.(); waermt--; }
}
window.__game = game; window.__lobby = { scene, camera, city, H, renderer, composer };
wurfPass.scene = game.buehne.scene; wurfPass.camera = game.buehne.camera;
/** bild: Kennung eines Minispiels, dann zeigt die Blende sein Bild statt Schwarz */
function fade(on, busy, bild){ if(on){ $('fade').classList.toggle('spiel', !!bild); $('fade').style.backgroundImage = bild ? `linear-gradient(rgba(5,6,20,.12),rgba(5,6,20,.5)),url("${spielbild(bild)}")` : ''; } $('fade').classList.toggle('on', on); $('fade').classList.toggle('busy', !!busy); }
function enterBoard(r){
  if(mode!=='lobby') return;
  closePanels(); setTab('lobby');
  $('fadeText').textContent = 'Spielbrett wird aufgebaut …';
  fade(true, !game.board);
  setTimeout(async ()=>{
    try{ await game.prepare(); }
    catch(err){ console.error(err); fade(false); toast('Das Spielbrett konnte nicht geladen werden.'); return; }
    if(mode!=='lobby') return;      // inzwischen etwas anderes gestartet
    game.board.quality(settings.quality);
    mode = 'board';
    $('hud').classList.add('hidden');
    tags.forEach(el=>el.style.opacity=0);
    renderPass.scene = game.scene; bildstil('board');
    game.start(r, members);
    game.update(t, 0, camera);
    await aufwaermen(game.scene, ()=>mode==='board', ()=>game.zeigeAlles());
    if(mode==='board') setTimeout(()=>fade(false), 150);
  }, 750);
}
function leaveBoard(){
  if(mode!=='board') return;
  closePanels();
  fade(true);
  setTimeout(()=>{
    game.stop();
    renderPass.scene = scene; bildstil('lobby');
    mode = 'lobby';
    $('hud').classList.remove('hidden');
    introT = 0;
    applyMembers(members);
    fade(false);
  }, 750);
}
$('btnSkip').addEventListener('click', ()=>game.skip());
$('btnReplay').addEventListener('click', ()=>game.replay());
$('btnView').addEventListener('click', ()=>game.toggleView());
$('btnBoardMenu').addEventListener('click', ()=>{
  $('backHint').textContent = partyInfo.isHost ? 'Alle in der Party kehren mit dir in die Lobby zurück.' : 'Nur du gehst zurück. Die anderen bleiben auf dem Brett, bis der Host zurückkehrt.';
  showPanel('panelBoardMenu');
});
$('btnBackLobby').addEventListener('click', ()=>{ if(partyInfo.isHost) party.backToLobby(); else leaveBoard(); });

// ---------- Minispiele ----------
// Vom Spielbrett aus (z. B. wenn jemand auf einem Ereignisfeld landet):
//   const ranking = await spieleMinispiel('kartoffel', { nochmal:false });   // [{ id, name, place, … }] oder null bei Abbruch
// Vom Brett aus gestartet, bekommen alle Figuren danach ihre Sparks (10, 7, 5, sonst 2). In der Lobby gibt es nichts.
// Aus der Lobby startet der Host ein Minispiel für die ganze Party (starteFuerAlle). Ablauf der Nachrichten:
//   Host → alle  mg { nr, id, saat, diff, spieler }    alle laden dasselbe Spiel mit demselben Zufall
//   Gast → Host  mgda { nr }                           fertig geladen. Sind alle da, gibt der Host den Takt vor (minigames/netz.js)
//   Gast → Host  mgweg { nr }                          kann nicht mitspielen (z. B. beim Laden gescheitert), ein Bot spielt für ihn. Aussteigen kann ein Gast nicht
//   Host → alle  mgende { nr }                         alle zurück in die Lobby
// Vom Brett aus spielt jeder noch für sich, die anderen Menschen der Party werden dabei von Bots gesteuert.
let mgLauf = null;           // { zurueck:'lobby'|'board', ergebnis, fertig, netz }
const HOST_WAEHLT = 'Der Host entscheidet, wie es weitergeht.';
const WARTE_MAX = 25000;     // so lange wartet der Host höchstens auf Geräte, die noch laden. Sie holen danach auf
const menschen = ()=>members.filter(m=>!m.bot).length;
function starteFuerAlle(id, info=null){
  const def = minispiel(id); if(!def || !party.isHost) return;
  const alte = members.filter(m=>!m.bot && !party.passt(m.id));
  if(alte.length) toast(`${alte.map(m=>m.name).join(' und ')} ${alte.length>1 ? 'haben' : 'hat'} noch die alte Version und muss die Seite neu laden. So lange spielt ein Bot.`);
  const spieler = members.slice(0, def.max).map(m=>({ id:m.id, name:m.name, color:m.color, skin:m.skin, bot:m.bot || alte.includes(m) }));
  const m = { t:'mg', nr:Math.random().toString(36).slice(2,8), id, saat:(Math.random()*2**31)|0, diff:rules.difficulty, spieler, mix:info };
  party.sende(m, spieler.filter(s=>!s.bot).map(s=>s.id)); return spieleOnline(m);
}
function spieleOnline(m){ wuenscheAlle = {}; return spieleMinispiel(m.id, { netz:{ nr:m.nr, spiel:m.id, saat:m.saat|0, diff:m.diff, spieler:m.spieler, mix:m.mix, host:party.isHost, da:new Set(), weg:new Set(), post:[] } }); }
function netzNachricht(m, von){
  const N = mgLauf?.netz; if(m.t==='mgwunsch') return wunschNachricht(m, von);
  if(party.isHost){
    if(m.t==='mgwurf'){ if(finale?.wurf){ finale.wurf(von); party.sende({ t:'mgwurf', id:von }); } return; }
    if(!N || N.nr!==m.nr) return;
    if(m.t==='mgda'){ N.da.add(von); N.pruefe?.(); }
    else if(m.t==='mgweg') netzWeg(von);
    else if(starter.netz && !N.weg.has(von)) starter.netz.vonGast(von, m);
    return;
  }
  if(m.t==='mg'){
    if(mode==='title' || counting || !minispiel(m.id) || !Array.isArray(m.spieler) || !m.spieler.some(s=>s.id===party.myId)) return party.sende({ t:'mgweg', nr:m.nr });
    if(mode==='board'){ closePanels(); game.stop(); $('boardHud').classList.add('hidden'); mode = 'lobby'; }
    spieleOnline(m);
  }
  else if(m.t==='mglaeuft') toast(`Die anderen spielen gerade ${minispiel(m.id)?.name || 'ein Minispiel'}. Beim nächsten Spiel bist du dabei.`);
  else if(m.t==='mgmix'){ if(m.zu) endeFinale(); else if(Array.isArray(m.stand) && Array.isArray(m.spiele) && (mode==='minispiel' || mode==='lobby')) zeigeFinale(m.stand, m.spiele, m.wurf); }
  else if(m.t==='mgwurf') finale?.wurf?.(m.id);
  else if(!N) return;
  else if(m.t==='mgende'){ if(m.nr===N.nr || m.nr===mgLauf.naechstes?.nr) verlasseMinispiel('lobby', { still:true }); }
  else if(m.nr!==N.nr) return;      // Nachzügler vom vorigen Spiel („Nochmal“, Party-Mix) würden sonst als erste Schritte des neuen gerechnet
  else if(starter.netz && N.bereit) starter.netz.vonHost(m); else N.post.push(m);
}
/** Ein Mitspieler ist aus dem laufenden Minispiel ausgestiegen */
function netzWeg(id){
  const N = mgLauf?.netz; if(!N?.host || N.weg.has(id)) return;
  const s = N.spieler.find(s=>s.id===id && !s.bot); if(!s) return;
  N.weg.add(id); if(N.laeuft) starter.netz?.gegangen(id); N.pruefe?.();
  toast(`${s.name} ist ausgestiegen. Ein Bot spielt weiter.`);
}
function minispielSpieler(def){
  // Solange die Verbindung noch aufgebaut wird, ist die Party leer: dann steht hier trotzdem der eigene Spieler
  const da = members.length ? members : [{ id:'local', name:myName, color:COLORS[0], skin:mySkin, isMe:true }];
  const me = da.find(m=>m.isMe) || da[0];
  const list = da.slice(0, def.max).map(m=>({ id:m.id, name:m.name, color:m.color, skin:m.skin, bot:m!==me, human:m===me ? 0 : null }));
  // Allein in der Party? Dann mit Bots auf vier auffüllen
  if(list.length < def.min){
    const farben = COLORS.filter(c=>!list.some(p=>p.color===c)), skins = SKINS.filter(s=>!list.some(p=>p.skin===s.id)).sort(()=>Math.random()-0.5);
    ['Eulenmann','Pixelbär','Zappy'].forEach((name,i)=>list.push({ id:'mg-bot-'+i, name, color:farben[i], skin:skins[i].id, bot:true, human:null }));
  }
  return list;
}
async function spieleMinispiel(id, { nochmal=true, faktor=1, netz=null, runde=null }={}){
  if(finale) endeFinale();
  const def = minispiel(id), info = netz ? netz.mix : runde, neues = netz || runde;      // info: Stand vom Party-Mix
  if(neues && mgLauf){      // Host hat „Nochmal“ gedrückt (oder schon das nächste Spiel gestartet): hinter der Blende wechseln
    $('fadeText').textContent = (def?.name || 'Minispiel') + ' wird geladen …'; closePanels(); fade(true, true, id);
    const alt = mgLauf; alt.naechstes = neues; await new Promise(r=>setTimeout(r, 750));
    if(mgLauf!==alt || alt.naechstes!==neues) return null;
    verlasseMinispiel('lobby', { still:true, blende:true });
  }
  if(!def || mgLauf || counting || !(mode==='lobby' || (mode==='board' && game.mode==='free'))) return null;
  const lauf = mgLauf = { zurueck:mode, ergebnis:null, lohn:new Map(), faktor, netz };
  const fertig = new Promise(r=>lauf.fertig = r);
  closePanels(); setTab('lobby');
  $('fadeText').textContent = (info ? `Spiel ${info.i+1} von ${info.n}: ` : '') + def.name + (info ? '' : ' wird geladen …');
  fade(true, true, id);
  const tafel = info?.i>0 ? mixTafel($('fade'), info.stand, info.i, info.n) : null; lauf.tafel = tafel;
  const alt = mode; mode = 'minispiel'; game.wurfAbbrechen();
  music.duck(0);
  await new Promise(r=>setTimeout(r, 750));
  const online = netz && { host:netz.host, wirt:netz.spieler.find(s=>members.some(m=>m.host && m.id===s.id))?.id, ich:party.myId, saat:netz.saat, sende:m=>party.sende({ ...m, nr:netz.nr }, netz.host ? netz.spieler.filter(s=>!s.bot && !netz.weg.has(s.id)).map(s=>s.id) : null), sperre:()=>!!openPanel || document.hidden,
    spieler:netz.spieler.map(s=>({ ...s, mensch:!s.bot, bot:s.id!==party.myId, human:s.id===party.myId ? 0 : null })) };
  try{ if(mgLauf===lauf) await starter.lade(id, online); }
  catch(err){
    console.error(err);
    if(mgLauf===lauf){ mgLauf = null; mix = null; lauf.tafel?.remove(); mode = alt; starter.weg(); music.duck(1); fade(false); toast('Das Minispiel konnte nicht geladen werden.'); if(alt==='lobby') applyMembers(members); }
    lauf.fertig(null); return fertig;
  }
  if(mgLauf!==lauf){ if(!mgLauf) starter.weg(); return fertig; }      // inzwischen abgebrochen (z. B. Host startet das Brettspiel)
  $('hud').classList.add('hidden'); $('boardHud').classList.add('hidden');
  tags.forEach(el=>el.style.opacity=0);
  renderPass.scene = starter.scene; bildstil('lobby'); renderer.toneMappingExposure = 0.95; bloom.strength = starter.glow;
  if(starter.spiel.I?.scharf && settings.quality!=='low'){ glatt(4); lauf.wacht = { ...wacht }; aufloesung(); }
  const players = online ? online.spieler : mix ? (mix.fest ||= minispielSpieler(def)) : minispielSpieler(def);
  const los = ()=>starter.start({
    players, difficulty:netz ? netz.diff : (lauf.zurueck==='board' ? game.rules : rules).difficulty,
    onFinish:r=>{ if(starter.netz) starter.netz.fertig = true; lauf.ergebnis = r; merkeGespielt(id); if(mix && info) mixWerten(r, players); r.forEach(e=>lauf.lohn.set(e.id, (lauf.lohn.get(e.id)||0)+coinsFor(e.place)*faktor)); },      // jede Runde „Nochmal“ zählt dazu
    onAgain:mix && info ? mixWeiter : netz ? (netz.host ? ()=>starteFuerAlle(id) : undefined) : nochmal ? los : undefined,
    onExit:()=>verlasseMinispiel(), runden:info ? MIX_RUNDEN : undefined,
  }, camera);
  helfer.gast = netz && !netz.host ? HOST_WAEHLT : null;      // Gäste bleiben dabei, bis der Host weiterschaltet oder beendet
  helfer.nochmal = mix && info ? (info.i+1<info.n ? 'Nächstes Spiel' : 'Endstand') : null;
  los();
  if(!netz) try{ starter.update(0, camera); }catch(e){}
  await aufwaermen(starter.scene, ()=>mgLauf===lauf && !!starter.spiel);
  if(tafel){ await new Promise(ok=>{ const w = ()=>tafel.el.querySelector('.gold') || !tafel.el.isConnected ? setTimeout(ok, 1900) : setTimeout(w, 60); w(); }); tafel.remove(); }      // erst fertig zählen lassen, auch wenn das Laden geruckelt hat
  if(mgLauf!==lauf) return fertig;
  if(netz){ await alleDa(lauf); if(mgLauf!==lauf) return fertig; if(document.hidden) starter.netz.hintergrund(true); }
  $('btnMinispielMenue').classList.remove('hidden');
  setTimeout(()=>fade(false), 150);
  return fertig;
}
/** Online: warten, bis alle geladen haben und der Host den Takt gibt */
function alleDa(lauf){
  const N = lauf.netz, L = starter.netz, gast = N.spieler.filter(s=>!s.bot && s.id!==party.myId);
  $('fadeText').textContent = N.host ? 'Warte auf deine Mitspieler …' : 'Warte auf die anderen …';
  N.bereit = true; N.post.splice(0).forEach(m=>L.vonHost(m));
  return new Promise(ok=>{
    if(!N.host){ party.sende({ t:'mgda', nr:N.nr }); const w = ()=>{ if(L.los || mgLauf!==lauf) ok(); else setTimeout(w, 50); }; w(); return; }
    gast.forEach(s=>{ if(!members.some(m=>m.id===s.id)) N.weg.add(s.id); });
    let lief = false; const los = ()=>{ if(lief) return; lief = true; clearTimeout(uhr); N.pruefe = null; N.laeuft = true; N.weg.forEach(id=>L.gegangen(id)); if(mgLauf===lauf) L.los = true; ok(); };
    const uhr = setTimeout(los, WARTE_MAX);
    N.pruefe = ()=>{ if(gast.every(s=>N.da.has(s.id) || N.weg.has(s.id))) los(); }; N.pruefe();
  });
}
game.onMinispiel = (id, o)=>{ setTimeout(()=>game.ereignisse.slot.weg(), 750); return spieleMinispiel(id, { nochmal:false, ...o }); };      // Landung auf einem Minispielfeld. Die Slotmaschine geht erst weg, wenn der Ladebildschirm deckt
window.__minispiel = spieleMinispiel; window.__starter = starter;   // zum Testen in der Konsole
/** Zurück dorthin, wo das Minispiel gestartet wurde (oder nach ziel). still: den anderen nichts davon sagen, blende: Bild bleibt verdeckt */
function verlasseMinispiel(ziel, { still=false, blende=false }={}){
  const lauf = mgLauf; if(!lauf) return;
  mgLauf = null; ziel ||= lauf.zurueck; lauf.tafel?.remove(); if(!still){ if(mix && !mix.zu){ mixRest = mix; toast('Der Party-Mix bleibt gespeichert. Du kannst ihn in der Lobby fortsetzen.'); } mix = null; zeigeMixRest(); }
  if(lauf.netz && !still) party.sende({ t:lauf.netz.host ? 'mgende' : 'mgweg', nr:lauf.netz.nr });
  closePanels();
  starter.weg();
  $('btnMinispielMenue').classList.add('hidden');
  bildstil('lobby'); if(lauf.wacht){ Object.assign(wacht, lauf.wacht, { zeiten:[] }); mode = 'lobby'; aufloesung(); }      // die feinere Auflösung galt nur für dieses Spiel
  if(!blende){ music.duck(1); fade(false); }
  if(ziel==='board'){ mode = 'board'; renderPass.scene = game.scene; bildstil('board'); $('boardHud').classList.remove('hidden'); if(lauf.faktor>1 && lauf.lohn.size) toast('Bonus-Minispiel: Alle bekommen doppelte Sparks!'); game.auszahlen(lauf.lohn).finally(()=>lauf.fertig(lauf.ergebnis)); return; }
  else {
    if(lauf.zurueck==='board') game.stop();
    mode = 'lobby'; renderPass.scene = scene; introT = 0;
    $('hud').classList.remove('hidden'); applyMembers(members);
  }
  lauf.fertig(lauf.ergebnis);
}
function zeigeMinispielMenue(){ if(!starter.spiel) return;
  const N = mgLauf?.netz; $('mgMenueTitel').textContent = N ? 'Menü' : 'Pause';
  $('mgMenueHinweis').textContent = !N ? '' : N.host ? 'Das Spiel läuft für alle weiter. Beendest du es, kommen alle in die Lobby zurück.' : '';
  const gast = N && !N.host; if(gast) $('mgMenueHinweis').textContent = 'Das Spiel läuft für alle weiter. Beenden kann es nur der Host.';
  $('btnMinispielEnde').classList.toggle('hidden', !!gast);
  if(mix) $('mgMenueHinweis').textContent += ' Der Party-Mix bleibt gespeichert, du kannst ihn in der Lobby fortsetzen.';
  $('btnMinispielEnde').textContent = N ? 'Für alle beenden' : 'Minispiel beenden';
  showPanel('panelMinispielMenue'); starter.pausiere(true); }
// In der Pause bekommen die Spiele keine Tasten, und Klicks ins Menü sind keine Klicks ins Spiel
addEventListener('keydown', e=>{ if((starter.pause || mgLauf?.netz && openPanel) && e.key!=='Escape') e.stopImmediatePropagation(); }, true);
['mousedown','mousemove','mouseup','wheel','contextmenu'].forEach(ev=>$('panelMinispielMenue').addEventListener(ev, e=>e.stopPropagation()));

// ---------- Party-Mix: mehrere zufällige Minispiele am Stück ----------
// Nur der Host (oder wer allein spielt) führt die Punkte und startet das nächste Spiel. Die anderen bekommen den Stand mit
// jeder mg-Nachricht (mix:{ i, n, stand }) und am Ende mit { t:'mgmix', stand, spiele } für die große Siegerehrung.
// Schließt der Host sie, kommt { t:'mgmix', zu:true }. stand: [{ id, name, color, skin, vorher, plus, punkte }]
const MIX_PUNKTE = [10,7,5,3,2,1], MIX_RUNDEN = 3;      // jedes Spiel im Mix geht über drei Runden
let mix = null, mixLang = 5, zuletzt = [], mixRest = null;      // mixRest: abgebrochener Mix, lässt sich in der Lobby fortsetzen
function zeigeMixRest(){ const b = $('btnMixLobby'), i = mixRest && Math.min(mixRest.ids.length, mixRest.i+(mixRest.gewertet===mixRest.i ? 2 : 1)); b.firstChild.textContent = mixRest ? 'Mix fortsetzen' : 'Party-Mix'; b.querySelector('small').textContent = mixRest ? `Weiter mit Spiel ${i} von ${mixRest.ids.length}` : '5 Minispiele am Stück'; }
function setzeMixFort(){ if(!darfStarten()) return; mix = mixRest; mixRest = null; mix.fest = null; zeigeMixRest(); if(mix.gewertet===mix.i) mixWeiter(); else mixSpiel(); }
/** n zufällige Spiele. Was gerade erst dran war, kommt möglichst nicht wieder */
function zufallsSpiele(n){
  const alle = MINISPIELE.map(m=>({ id:m.id, r:Math.random() + (zuletzt.includes(m.id) ? 1 : 0) })).sort((a,b)=>a.r-b.r).slice(0, n).map(x=>x.id);
  zuletzt = [...alle, ...zuletzt].slice(0, 12); return alle;
}
function darfStarten(){
  if(mode!=='lobby' || mgLauf || counting) return false;
  if(menschen()>1 && !party.isHost){ toast('Nur der Host kann starten. Klick auf ein Spiel, dann sieht er deinen Wunsch!'); return false; }
  return true;
}
/** Was sich die Gäste gewünscht haben, kommt im Party-Mix auf jeden Fall dran */
const mischeListe = l=>{ for(let i=l.length-1;i>0;i--){ const j = (Math.random()*(i+1))|0; [l[i],l[j]] = [l[j],l[i]]; } return l; };
function starteMix(n=mixLang){ if(!darfStarten()) return; mixRest = null; zeigeMixRest(); mixLang = n; const w = [...new Set(offeneWuensche().map(e=>e[1]))].slice(0, n);
  mix = { ids:mischeListe([...w, ...zufallsSpiele(MINISPIELE.length).filter(id=>!w.includes(id))].slice(0, n)), i:0, stand:[], spiele:[], fest:null }; mixSpiel(); }
function mixSpiel(){
  const info = { i:mix.i, n:mix.ids.length, stand:mix.stand }, id = mix.ids[mix.i];
  return menschen()>1 ? starteFuerAlle(id, info) : spieleMinispiel(id, { runde:info });
}
function mixWerten(r, spieler){
  if(mix.gewertet===mix.i) return; mix.gewertet = mix.i;
  mix.stand = spieler.map(s=>{ const vorher = mix.stand.find(z=>z.id===s.id)?.punkte || 0, plus = MIX_PUNKTE[(r.find(e=>e.id===s.id)?.place || 99)-1] || 0; return { id:s.id, name:s.name, color:s.color, skin:s.skin, vorher, plus, punkte:vorher+plus }; })
    .sort((a,b)=>b.punkte-a.punkte || b.plus-a.plus);
  mix.spiele.push({ id:mix.ids[mix.i], sieger:r.filter(e=>e.place===1).map(e=>e.id), folge:mix.stand.map(z=>z.id) });
}
function mixWeiter(){
  if(!mix) return verlasseMinispiel();
  if(++mix.i<mix.ids.length) return mixSpiel();
  mix.zu = true; const { stand, spiele } = mix, wurf = {};      // gleich viele Punkte: Der Host zieht die Zahlen, gewürfelt wird in der Siegerehrung
  gleichstand(stand).forEach(g=>g.leute.forEach(l=>wurf[l.id] = l.zahl)); if(mgLauf?.netz) party.sende({ t:'mgmix', stand, spiele, wurf });
  zeigeFinale(stand, spiele, wurf);
}
function mixTafel(root, stand, runde, runden){
  const ich = members.find(m=>m.isMe)?.id;
  const t = zeigeTafel({ root, titel:'Party-Mix', runde, runden, farbe:'#ffc233', zeilen:stand.map(z=>({ ...z, ich:z.id===ich })) });
  t.el.querySelector('.pt-kopf small').textContent = `Nach Spiel ${runde} von ${runden}`; return t;
}
// ----- Die große Siegerehrung nach dem letzten Spiel: dieselbe Bühne wie nach jedem Spiel, dazu Feuerwerk und alle Spiele im Überblick -----
let finale = null;      // { podium }
/** Gleichstand im Party-Mix auswürfeln. Jeder klickt für sich, Bots und Trödler würfeln von selbst. Gibt den Stand in neuer Reihenfolge zurück */
function wuerfleFinale(f, stand, wurf){
  const g = gleichstand(stand), leute = g.flatMap(x=>x.leute), ich = members.find(m=>m.isMe)?.id, da = new Set(), uhren = [];
  leute.forEach(l=>l.zahl = +wurf[l.id] || l.zahl); if(!leute.length) return stand;
  return new Promise(ok=>{
    const A = zeigeStechen({ gruppen:g, farbe:'#8f6bff', ich:l=>l.id===ich ? 0 : null, klick:()=>{ if(!leute.some(l=>l.id===ich) || da.has(ich)) return; f.wurf(ich); if(menschen()>1) party.sende({ t:'mgwurf', id:ich }); } });
    f.weg = ()=>{ uhren.forEach(clearTimeout); A.weg(); f.wurf = f.weg = null; ok(stand); };
    f.wurf = id=>{ if(da.has(id) || !leute.some(l=>l.id===id)) return; da.add(id); A.wurf(id); if(da.size===leute.length) uhren.push(setTimeout(()=>{ stand = ordneNachWurf(stand.map(z=>({ ...z })), g); f.weg(); }, ROLLT+STEHT)); };
    for(const l of leute) uhren.push(setTimeout(()=>f.wurf?.(l.id), members.some(m=>m.id===l.id && !m.bot) ? WARTE : 1100+Math.random()*1700));
  });
}
async function zeigeFinale(stand, spiele, wurf={}){
  if(finale || !stand.length) return;
  const f = finale = { podium:null }; $('fadeText').textContent = 'Siegerehrung vom Party-Mix'; fade(true, true);
  await new Promise(r=>setTimeout(r, 750)); if(finale!==f) return;
  verlasseMinispiel('lobby', { still:true, blende:true }); mix = null; zeigeMixRest();
  if(mode!=='lobby'){ finale = null; fade(false); return; }
  mode = 'finale'; closePanels(); $('hud').classList.add('hidden'); tags.forEach(el=>el.style.opacity = 0);
  renderPass.scene = scene; renderer.toneMappingExposure = 0.95; bloom.strength = starter.glow; music.duck(0.35);
  if(gleichstand(stand).length){ setTimeout(()=>fade(false), 150); stand = await wuerfleFinale(f, stand, wurf); if(finale!==f) return; }
  const host = menschen()<2 || party.isHost, name = z=>z.name, siege = id=>spiele.filter(s=>s.sieger.includes(id)).length;
  // Auszeichnungen: die meisten gewonnenen Spiele und wer sich am weitesten nach vorn gearbeitet hat
  const awards = [], viel = Math.max(...stand.map(z=>siege(z.id))), top = stand.filter(z=>siege(z.id)===viel);
  if(viel>1) awards.push({ title:'Seriensieger', name:top.map(name).join(' und '), text:`${viel} Spiele gewonnen` });
  const auf = stand.map((z,i)=>({ z, d:Math.max(...spiele.map(s=>s.folge.indexOf(z.id)))-i })).sort((a,b)=>b.d-a.d)[0];
  if(auf.d>1) awards.push({ title:'Aufholjagd', name:auf.z.name, text:`${auf.d} Plätze gutgemacht` });
  helfer.gast = host ? null : HOST_WAEHLT; helfer.nochmal = null;
  f.podium = showPodium({ scene, camera, center:new THREE.Vector3(0, 40, 0), title:'Party-Mix', accent:'#8f6bff', awards, exit:'Zur Lobby', again:'Neuer Mix',
    ranking:stand.map(z=>({ id:z.id, name:z.name, color:z.color, skin:z.skin, punkte:z.punkte, wurf:z.wurf, place:stand.indexOf(z)+1 })),
    mix:{ spiele:spiele.map(s=>({ name:minispiel(s.id)?.name || '', bild:spielbild(s.id), sieger:s.sieger.map(id=>stand.find(z=>z.id===id)).filter(Boolean) })) } });
  f.podium.done.then(w=>{ if(finale!==f) return; if(menschen()>1 && party.isHost) party.sende({ t:'mgmix', zu:true }); endeFinale(); if(w==='again') starteMix(); });
  setTimeout(()=>fade(false), 150);
}
/** Zurück in die Lobby. Ruft auch auf, wer aus der Siegerehrung heraus etwas Neues startet */
function endeFinale(){
  const f = finale; if(!f) return; finale = null; helfer.gast = null; f.weg?.(); f.podium?.close(); if(mode!=='finale') return;
  bildstil('lobby'); mode = 'lobby'; introT = 0; music.duck(1); fade(false); $('hud').classList.remove('hidden'); applyMembers(members);
}
document.querySelectorAll('[data-mix]').forEach(b=>b.addEventListener('click', ()=>starteMix(+b.dataset.mix)));
$('btnMixLobby').addEventListener('click', ()=>mixRest ? setzeMixFort() : starteMix(5));
$('btnZufall').addEventListener('click', ()=>{ if(!darfStarten()) return; const w = offeneWuensche().map(e=>e[1]); waehleMinispiel(w.length ? w[(Math.random()*w.length)|0] : zufallsSpiele(1)[0]); });

// ----- Wünsche: Gäste klicken ein Spiel an, der Host sammelt und alle sehen, wer was spielen will -----
let wuenscheAlle = {};      // Kennung → Spiel
const offeneWuensche = ()=>Object.entries(wuenscheAlle).filter(([id, s])=>minispiel(s) && members.some(m=>m.id===id && !m.bot));
function wuensche(id){
  const ich = party.myId, neu = wuenscheAlle[ich]===id ? null : id;      // noch ein Klick nimmt den Wunsch zurück
  if(neu) wuenscheAlle[ich] = neu; else delete wuenscheAlle[ich];
  party.sende({ t:'mgwunsch', spiel:neu }); zeigeWuensche(); if(neu) toast(`Dein Wunsch: ${minispiel(neu).name}`);
}
function wunschNachricht(m, von){
  if(party.isHost){
    const wer = members.find(p=>p.id===von), s = typeof m.spiel==='string' && minispiel(m.spiel); if(!wer) return;
    if(s) wuenscheAlle[von] = s.id; else delete wuenscheAlle[von];
    if(s && !mgLauf && mode==='lobby' && $('panelMinispiele').classList.contains('hidden')) toast(`${wer.name} wünscht sich ${s.name}`);
    party.sende({ t:'mgwunsch', alle:wuenscheAlle });
  } else if(m.alle && typeof m.alle==='object') wuenscheAlle = { ...m.alle };
  zeigeWuensche();
}
function zeigeWuensche(){
  const w = offeneWuensche();
  for(const b of spielKnoepfe()){
    const l = b.querySelector('.wuensche'); l.replaceChildren(...w.filter(e=>e[1]===b.dataset.spiel).map(([id])=>{ const m = members.find(p=>p.id===id), i = document.createElement('i'); i.textContent = m.name; i.style.setProperty('--c', m.color); return i; }));
  }
  $('btnZufall').textContent = w.length && party.isHost ? 'Wunsch auslosen' : 'Überrasch mich';
}

/** Klick in der Liste: In der Lobby startet der Host für alle, allein oder vom Brett aus spielt man nur auf diesem Gerät */
function waehleMinispiel(id){
  if(mode!=='lobby' || menschen()<2) return spieleMinispiel(id);
  if(!party.isHost) return wuensche(id);
  if(!mgLauf && !counting) return starteFuerAlle(id);
}
// ----- „Neu“ steht an neuen Spielen, bis man sie auf diesem Gerät einmal gespielt hat -----
let gespielt = {}; try{ const p = JSON.parse(localStorage.getItem('skynest-pokale')||'{}'); if(p && typeof p==='object') gespielt = p; }catch(e){}
const NEUE_SPIELE = new Set(['parkour','memory','draht','krone','geister','schaetzen','erobern','fussball','kanonen','dreibein','huckepack','rhythmus','kochen','pilot','unterschied','hockey','duell','sumo','stapel','panzer']);
function merkeGespielt(id){ if(gespielt[id]) return; gespielt[id] = 1; try{ localStorage.setItem('skynest-pokale', JSON.stringify(gespielt)); }catch(e){} }
const spielKnoepfe = ()=>$('minispielGrid').querySelectorAll('[data-spiel]');
function zeigeNeu(){ for(const b of spielKnoepfe()) b.querySelector('.abzeichen').classList.toggle('hidden', !!gespielt[b.dataset.spiel] || !NEUE_SPIELE.has(b.dataset.spiel)); }
function zeigeMinispiele(){
  const grid = $('minispielGrid');
  if(!grid.children.length) for(const gr of GRUPPEN){
    // In jeder Gruppe stehen neue Spiele vorn
    const spiele = MINISPIELE.filter(m=>gruppeVon(m.id)===gr.id).sort((a,b)=>NEUE_SPIELE.has(b.id)-NEUE_SPIELE.has(a.id));
    const h = document.createElement('h3'); h.dataset.gruppe = gr.id; h.textContent = gr.name; grid.append(h);
    const sprung = document.createElement('button'); sprung.type = 'button'; sprung.dataset.gruppe = gr.id; sprung.textContent = gr.name;
    const zahl = document.createElement('i'); zahl.textContent = spiele.length; sprung.append(zahl);
    sprung.addEventListener('click', ()=>grid.scrollTo({ top:h.offsetTop - grid.offsetTop, behavior:'smooth' })); $('minispielGruppen').append(sprung);
    spiele.forEach(m=>{
      const b = document.createElement('button'); b.type = 'button'; b.dataset.spiel = m.id;
      const img = document.createElement('img'); img.src = spielbild(m.id); img.alt = '';
      const n = document.createElement('b'); n.textContent = m.name;
      const t = document.createElement('span'); t.textContent = m.text;
      const a = document.createElement('i'); a.className = 'abzeichen'; a.textContent = 'Neu';
      const w = document.createElement('div'); w.className = 'wuensche';
      b.append(img, n, t, a, w); b.addEventListener('click', ()=>waehleMinispiel(m.id)); grid.append(b);
    });
  }
  zeigeNeu(); zeigeWuensche();
  const andere = menschen()>1, allein = members.length<2;
  $('minispielHinweis').textContent = andere && mode==='board' ? 'Vom Spielbrett aus spielst du nur auf deinem Gerät. Zusammen spielt ihr aus der Lobby.'
    : andere ? (partyInfo.isHost ? 'Du bist der Host: Such ein Spiel aus, dann startet es für alle in der Party.' : 'Klick auf das Spiel, das du dir wünschst. Alle sehen deinen Wunsch, der Host startet.')
    : allein ? 'Du bist allein in der Party, deshalb spielen drei Bots mit.' : 'Es spielen alle aus deiner Party mit.';
  $('mixLeiste').classList.toggle('hidden', mode!=='lobby');
  showPanel('panelMinispiele');
  grid.scrollTop = 0; blendeMinispiele();
}
// Unten ausblenden, solange noch Spiele folgen, und oben die Gruppe hervorheben, die man gerade sieht
function blendeMinispiele(){
  const g = $('minispielGrid'), mehr = g.scrollTop + g.clientHeight < g.scrollHeight - 8; g.classList.toggle('mehr', mehr);
  const h = [...g.querySelectorAll('h3')], oben = h.filter(x=>x.offsetTop - g.offsetTop <= g.scrollTop + g.clientHeight*.3).pop(), hier = mehr ? oben : h.at(-1);
  for(const b of $('minispielGruppen').children) b.classList.toggle('an', b.dataset.gruppe===hier?.dataset.gruppe);
}
$('minispielGrid').addEventListener('scroll', blendeMinispiele, { passive:true });
addEventListener('resize', blendeMinispiele);
$('btnMinispiele').addEventListener('click', zeigeMinispiele);
$('btnBrettMinispiele').addEventListener('click', zeigeMinispiele);
$('btnMinispielMenue').addEventListener('click', zeigeMinispielMenue);
$('btnMinispielEnde').addEventListener('click', ()=>verlasseMinispiel());

// ---------- Controller ----------
let padGruss = false;
const pad = new Controller({
  spielt:()=>mode==='minispiel' && !!starter.spiel && !openPanel && !$('fade').classList.contains('on'),
  menue:()=>{ if(openPanel) closePanels(); else if(mode==='minispiel') zeigeMinispielMenue(); else if(mode==='board') game.mode==='intro' ? game.skip() : showPanel('panelBoardMenu'); else if(mode==='lobby') showPanel('panelMenu'); else if(mode!=='finale') enterLobby(); },
  zurueck:()=>{ if(openPanel) closePanels(); else if(tab==='skins') setTab('lobby'); },
  gefunden:()=>{ if(!padGruss){ padGruss = true; toast('Controller erkannt! A springt, X ist deine Aktion, B das Extra. Rechter Stick dreht die Kamera.'); } },
});

let toastTimer;
function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.add('hidden'), 3800); }

// ---------- Loop ----------
let last = performance.now(), t = 0;
let fpsAcc=0, fpsN=0;
const v3 = new THREE.Vector3();
function frame(){
  const now = performance.now(), ms = now-last, dt = Math.min(ms/1000, 0.05); last = now;
  if(waermt){ wacht.ruhe = 60; requestAnimationFrame(frame); return; }      // hinter der Blende wird noch geladen
  t += dt; wache(ms); pad.lies(dt);
  if(mode==='minispiel' && starter.spiel?.active){
    starter.update(starter.netz ? Math.min(ms/1000, 0.1) : dt, camera);
    composer.render(dt);
    if(settings.fps){ fpsAcc+=dt; fpsN++; if(fpsAcc>0.5){ $('fps').textContent = Math.round(fpsN/fpsAcc)+' FPS'; fpsAcc=0; fpsN=0; } }
    requestAnimationFrame(frame);
    return;
  }
  if(mode==='minispiel'){ requestAnimationFrame(frame); return; }   // lädt noch, Bild ist schwarz überblendet
  if(mode==='board'){
    game.update(t, dt, camera);
    wurfPass.enabled = game.buehne.aktiv; composer.render(dt); wurfPass.enabled = false;
    if(settings.fps){ fpsAcc+=dt; fpsN++; if(fpsAcc>0.5){ $('fps').textContent = Math.round(fpsN/fpsAcc)+' FPS'; fpsAcc=0; fpsN=0; } }
    requestAnimationFrame(frame);
    return;
  }

  if(mode==='finale'){ finale?.podium?.update(dt); composer.render(dt); requestAnimationFrame(frame); return; }
  if(mode==='title'){
    bandSchritt(dt);
    // Langsamer Schwenk über die Skyline
    wantPos.set(Math.sin(t*0.08)*2.2, 2.4 + Math.sin(t*0.13)*0.3, 3.5);
    wantLook.set(Math.sin(t*0.05)*40, 10, -80);
  } else {
    if(tab==='skins'){
      const p = PAD_POS[mySlot()];
      const side = innerWidth>700 ? 0.9 : 0;
      wantLook.set(p.x + side, 1.15 - (innerWidth>700?0:0.6), p.z);
      wantPos.set(p.x + side*0.35, 1.9, p.z + 5.2);
      wantFov = 38;
    } else lobbyFraming(visiblePads());
    if(settings.parallax){ wantPos.x += mouse.x*0.6; wantPos.y += -mouse.y*0.3; }
    introT += dt;
  }
  const k = 1 - Math.exp(-dt * (mode==='lobby' && introT<2.5 ? 1.6 : 2.4));
  camPos.lerp(wantPos, k); camLook.lerp(wantLook, k);
  camera.position.copy(camPos); camera.lookAt(camLook);
  if(mode==='title') wantFov = 38;
  if(Math.abs(camera.fov-wantFov)>0.01){ camera.fov += (wantFov-camera.fov)*k; camera.updateProjectionMatrix(); }

  city.update(t, dt, camera);
  H.update(t, dt, mode==='lobby' ? visiblePads() : 4);
  chars.forEach((c,i)=>{
    c.update(t, dt);
    c.root.lookAt(v3.set(camera.position.x, c.root.position.y, camera.position.z));
  });

  // Namensschilder
  const hudOn = mode==='lobby';
  tags.forEach((el,i)=>{
    const show = hudOn && i < visiblePads() && H.pads[i].scale>0.6;
    if(!show){ el.style.opacity=0; return; }
    v3.copy(PAD_POS[i]).setY(2.45).project(camera);
    el.style.left = ((v3.x+1)/2*innerWidth)+'px';
    el.style.top = ((1-v3.y)/2*innerHeight)+'px';
    el.style.opacity = 1;
    const m = memberAt(i);
    el.classList.toggle('free', !m);
    el.classList.toggle('you', !!m?.isMe);
    const txt = m ? m.name : 'Freier Platz';
    if(el.textContent!==txt) el.textContent = txt;
  });

  composer.render(dt);

  if(settings.fps){ fpsAcc+=dt; fpsN++; if(fpsAcc>0.5){ $('fps').textContent = Math.round(fpsN/fpsAcc)+' FPS'; fpsAcc=0; fpsN=0; } }
  requestAnimationFrame(frame);
}

applySettings();
// Nach einem Neuladen den Stand wiederherstellen
const boot = (d={})=>{
  requestAnimationFrame(frame);
  setTimeout(()=>{
    $('loader').classList.add('fade');
    $('title').classList.remove('hidden'); if(d.mode!=='lobby') titelBand();
    if(d.mode==='lobby'){ mode='title'; enterLobby(); }
  }, 400);
};
hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {});
