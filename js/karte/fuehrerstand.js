// Führerstand der Dampflok: Blick über den Kessel, Uhren, Feuerloch, Regler (Gas) und Bremshebel.
// Hängt an der Lok (`board.helfer.zug.lok`, vorne ist +z) und ist nur zu sehen, solange man mitfährt; die Lok selbst ist dann ausgeblendet (js/ereignisse.js, `lok`).
import * as THREE from 'three';

const stoff = (color, roughness=.5, metalness=.3, mehr={})=>new THREE.MeshStandardMaterial({ color, roughness, metalness, ...mehr });

/** Zifferblatt: weißer Grund, Striche, roter Bereich am Ende */
function zifferblatt(text, zahlen){
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), w = u=>Math.PI*(.75+1.5*u);
  x.fillStyle = '#fff6df'; x.beginPath(); x.arc(128,128,128,0,7); x.fill();
  x.lineWidth = 14; x.strokeStyle = '#4bbf6b'; x.beginPath(); x.arc(128,128,104,w(0),w(.78)); x.stroke(); x.strokeStyle = '#e8412f'; x.beginPath(); x.arc(128,128,104,w(.78),w(1)); x.stroke();
  x.strokeStyle = '#2a1c22'; for(let i=0;i<=20;i++){ const a = w(i/20), g = i%4===0; x.lineWidth = g ? 7 : 3; x.beginPath(); x.moveTo(128+Math.cos(a)*(g ? 80 : 90),128+Math.sin(a)*(g ? 80 : 90)); x.lineTo(128+Math.cos(a)*112,128+Math.sin(a)*112); x.stroke(); }
  x.fillStyle = '#2a1c22'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 30px Rubik, sans-serif'; zahlen.forEach((z,i)=>{ const a = w(i/(zahlen.length-1)); x.fillText(z,128+Math.cos(a)*58,128+Math.sin(a)*58); });
  x.font = '700 28px Rubik, sans-serif'; x.fillText(text,128,204);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function fuehrerstand(){
  const g = new THREE.Group(), wand = stoff('#2b2f52',.55,.35), messing = stoff('#f0b43c',.28,.85), eisen = stoff('#4a5066',.4,.7), rot = stoff('#e0342c',.35,.1), holz = stoff('#8a4b26',.7,0), schwarz = stoff('#191a26',.8,.1);
  const teil = (form, m, x, y, z, in_=g)=>{ const n = new THREE.Mesh(form,m); n.position.set(x,y,z); in_.add(n); return n; };
  const zyl = (r,l,n=20)=>new THREE.CylinderGeometry(r,r,l,n), quer = n=>{ n.rotation.x = Math.PI/2; return n; };
  // Vorn: Kessel mit Messingringen, Dom und Schornstein, wie man ihn vom Führerstand aus sieht
  const lack = stoff('#27409a',.32,.35), kessel = quer(teil(zyl(.44,2,40),lack,0,1.1,.62)); kessel.scale.x = 1;
  for(const z of [-.2,.42,1.04,1.56]){ const r = teil(new THREE.TorusGeometry(.447,.022,8,48),messing,0,1.1,z); r.scale.z = 1.6; }
  teil(new THREE.SphereGeometry(.17,24,14,0,Math.PI*2,0,Math.PI/2),messing,0,1.56,.62); teil(zyl(.17,.12,24),messing,0,1.5,.62);
  teil(zyl(.085,.42,20),schwarz,0,1.72,1.3); teil(new THREE.CylinderGeometry(.17,.09,.2,24),lack,0,2,1.3); teil(new THREE.TorusGeometry(.17,.024,8,28),messing,0,2.1,1.3).rotation.x = Math.PI/2;
  // Kabine: Brüstung mit Holzleiste, Pfosten, Dachkante, Seitenwände
  teil(new THREE.BoxGeometry(1.72,1,.07),rot,0,1.06,-.42); teil(new THREE.BoxGeometry(1.78,.055,.17),holz,0,1.57,-.45);
  for(const x of [-.83,.83]){ teil(new THREE.BoxGeometry(.075,1.1,.075),messing,x,2.05,-.42); teil(new THREE.BoxGeometry(.06,.85,1.7),rot,x,1.1,-1.25); teil(new THREE.BoxGeometry(.11,.05,1.7),holz,x,1.55,-1.25); teil(new THREE.BoxGeometry(.075,1.1,.075),messing,x,2.05,-2.05); }
  teil(new THREE.BoxGeometry(1.95,.09,2),wand,0,2.56,-1.2); teil(new THREE.BoxGeometry(1.98,.05,.05),messing,0,2.5,-.2); teil(new THREE.BoxGeometry(1.7,.06,1.8),holz,0,.6,-1.2);
  // Uhren stehen auf der Brüstung, der Fahrer schaut dazwischen auf die Strecke
  const zeiger = [], uhren = [];
  for(const [x,text,zahlen] of [[.46,'Dampf',['0','4','8','12']],[-.46,'km/h',['0','20','40','60']]]){
    const u = new THREE.Group(); u.position.set(x,1.7,-.5); u.rotation.order = 'YXZ'; u.rotation.set(.3,Math.PI+x*.55,0); g.add(u); uhren.push(u);
    quer(teil(zyl(.155,.07,32),messing,0,0,-.022,u)); const b = teil(new THREE.CircleGeometry(.137,32),new THREE.MeshStandardMaterial({ map:zifferblatt(text,zahlen), roughness:.45, emissive:'#ffffff', emissiveIntensity:.22 }),0,0,.016,u); b.material.emissiveMap = b.material.map;
    const z = new THREE.Group(); z.position.z = .022; u.add(z); teil(new THREE.BoxGeometry(.012,.105,.006),rot,0,.042,0,z); quer(teil(zyl(.017,.012,14),schwarz,0,0,0,z)); zeiger.push(z);
  }
  // Feuerloch mit Glut in der Brüstung
  const glut = new THREE.MeshBasicMaterial({ color:'#ff7a1c' }), loch = teil(new THREE.CircleGeometry(.13,28),glut,0,1.36,-.46); loch.rotation.y = Math.PI; teil(new THREE.TorusGeometry(.14,.028,10,32),eisen,0,1.36,-.465);
  for(const x of [-.07,0,.07]) teil(new THREE.BoxGeometry(.014,.25,.016),schwarz,x,1.36,-.47);
  // Hebel: rechts der Regler, links die Bremse (x ist aus Sicht des Fahrers gespiegelt)
  const hebel = (x, m)=>{ const h = new THREE.Group(); h.position.set(x,1.3,-.62); g.add(h); teil(zyl(.016,.3,10),eisen,0,.15,0,h); teil(new THREE.SphereGeometry(.042,18,14),m,0,.32,0,h); const s = teil(zyl(.04,.06,16),messing,0,0,0,h); s.rotation.z = Math.PI/2; return h; };
  const gas = hebel(-.24,rot), bremse = hebel(.24,stoff('#3aa0ff',.35,.1));
  // Schnur der Pfeife
  const schnur = new THREE.Group(), OBEN = 2.52; schnur.position.set(-.55,OBEN,-.5); g.add(schnur); teil(zyl(.007,.22,6),holz,0,-.11,0,schnur); teil(zyl(.02,.08,12),rot,0,-.25,0,schnur);
  g.traverse(o=>{ if(o.isMesh){ o.castShadow = false; o.receiveShadow = false; } }); g.visible = false;
  const ist = { gas:0, bremse:0, zug:0 };
  return { g, /** Hochformat: Uhren enger zusammen, sonst liegen sie außerhalb des Bilds */
    hoch(an){ uhren.forEach((u,i)=>{ u.position.x = (i ? -1 : 1)*(an ? .27 : .46); }); gas.position.x = an ? -.1 : -.24; bremse.position.x = an ? .1 : .24; },
    /** gas, bremse, pfeife 0–1, tempo und dampf 0–1 (Zeiger), z Zeit in Sekunden */
    setze(w, z, dt){ const k = 1-Math.exp(-dt*12); ist.gas += (w.gas-ist.gas)*k; ist.bremse += (w.bremse-ist.bremse)*k; ist.zug += (w.pfeife-ist.zug)*k;
      gas.rotation.x = -.35+ist.gas*.8; bremse.rotation.x = -.35+ist.bremse*.8; schnur.position.y = OBEN-ist.zug*.07; schnur.rotation.z = Math.sin(z*3)*.05;
      [w.dampf,w.tempo].forEach((v,i)=>{ zeiger[i].rotation.z = Math.PI*(.75-1.5*Math.min(1,Math.max(0,v)))+Math.sin(z*31+i)*.02; });
      const f = .75+.25*Math.sin(z*13)*Math.sin(z*7.3)+w.gas*.5; glut.color.setRGB(1.05*f,.21*f,.015*f); } };
}
