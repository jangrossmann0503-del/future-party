// Minispiel „Hindernislauf“ (alle gegen alle, 2–8 Spieler): ein schwebender Parcours hoch über der Stadt.
// Jede Runde werden sieben von neun Abschnitten neu gemischt. Wer fällt, kommt am letzten Tor zurück. Fragezeichenwürfel geben
// Turbo, Schild, Druckwelle oder Blitz, mit dem Hechtsprung rettet man sich über Kanten oder schubst andere hinunter.
// Alle Hindernisse sind reine Funktionen der Zeit `kt`: So können Bots vorausschauen, und online rechnet jedes Gerät dasselbe.
import * as THREE from 'three';
import { Basis, klemm, hyp, winkel, weich, klotzWand } from './basis.js';
import { V, rnd, pick, TAU, himmel, neonstadt, verkehr, scheinwerfer, zuschauer, schild, licht, neon, stoff, klotz, teil, fuege, mat4, leinwand, rr, SCHRIFT } from './kulisse.js';

export const INFO = {
  karten:['turbo','kopf','mini'],
  id:'parcours', name:'Hindernislauf', kategorie:'Alle gegen alle', spieler:[2,8], ort:'Skyline-Parcours', akzent:'#2ff0d0', musik:'parcours',
  regeln:'Renn als Erster durchs Ziel. Spring über Drehbalken und Laser, weich Hämmern aus und hol dir Items. Wer fällt, startet am letzten Tor neu.',
  tempo:7.4, sprung:8.4, schwer:21, ausscheiden:false, finale:false, geist:null, keinFall:true, tod:-1e9, neigung:0.36, sicht:66, zoom:{ start:7.8, max:18 }, flug:{ r:24, h:13, blick:0 }, staub:'#8ffff0', luft:24,
  tasten:{ d:'Item einsetzen', D:'ITEM', b:'Hechtsprung', B:'HECHT' }, nachlauf:3, tafel:'Zieleinlauf', rundenText:'Je früher im Ziel, desto mehr Punkte. Jede Runde kommt eine neue Strecke.',
  anleitung:[ { title:'Renn ins Ziel', text:'Jede Runde ist die Strecke neu gemischt. Wer fällt, startet am letzten Tor.' }, { title:'Items', text:'Lauf durch die Würfel und setz das Item mit Linksklick ein.' }, { title:'Hechtsprung', text:'Rechtsklick wirft dich nach vorn. Rettet über Kanten und schubst andere weg.' } ],
  css:`.mg.bs .pc{position:absolute;left:50%;top:128px;transform:translateX(-50%);width:min(52vw,460px);height:8px;border-radius:9px;background:rgba(10,10,38,.6);border:1px solid rgba(255,255,255,.2)} .mg.bs .pc i{position:absolute;top:50%;width:14px;height:14px;margin:-8px 0 0 -8px;border-radius:50%;background:var(--c);border:2px solid rgba(8,8,30,.85)} .mg.bs .pc i.ich{width:20px;height:20px;margin:-11px 0 0 -11px;border-color:#fff;z-index:2} .mg.bs .pc u{position:absolute;top:0;width:2px;height:100%;background:rgba(255,255,255,.35)} @media(max-width:700px){.mg.bs .pc{top:178px;width:80vw}}`,
};
const TOR = 6, HECHT = 2.4, FARBEN = ['#2ff0d0','#ff5fa2','#ffc93c','#8f7bff','#4fb4ff','#ff8a4a'];
export const ITEMS = { turbo:{ n:'Turbo', f:'#4fe3ff' }, schild:{ n:'Schild', f:'#7cff9b' }, welle:{ n:'Druckwelle', f:'#ff8a4a' }, blitz:{ n:'Blitz', f:'#ffd23f' } };
const pl = (x,z,w,d,o={})=>({ x, z, w, d, y:0, ...o });

// ---------- Abschnitte: Platten und Gefahren mit eigenen Koordinaten (z von 0 bis len) ----------
const ABSCHNITTE = {
  dreher:{ name:'Drehbalken', len:21, bau:()=>({ p:[pl(0,10.5,10,21)], g:[{ a:'arm', x:0, z:5.6, l:4.8, om:1.9, ph:0.4 },{ a:'arm', x:0, z:15.4, l:4.8, om:-2.2, ph:1.2 }] }) },
  hammer:{ name:'Hammerbrücke', len:23, bau:()=>({ p:[pl(0,11.5,5,23)], g:[3.4,8.8,14.2,19.6].map((z,i)=>({ a:'pendel', z, om:2.1, ph:i*1.25 })) }) },
  platten:{ name:'Schwebeplatten', len:20, bau:()=>({ p:[pl(0,1,10,2),pl(-2.6,5,3.4,3.4,{ ax:1.5, om:1.1, ph:0 }),pl(2.6,5,3.4,3.4,{ ax:1.5, om:1.1, ph:0 }),pl(0,10.2,3.8,3.4,{ ax:3.1, om:0.95, ph:1.5 }),pl(-2.6,15.4,3.4,3.4,{ ax:1.5, om:1.2, ph:3 }),pl(2.6,15.4,3.4,3.4,{ ax:1.5, om:1.2, ph:3 }),pl(0,19.3,10,1.6)], g:[] }) },
  kolben:{ name:'Schubkolben', len:23, bau:()=>({ p:[pl(0,11.5,8.6,23)], g:[4,9,14,19].map((z,i)=>({ a:'kolben', z, s:i%2 ? 1 : -1, om:1.75, ph:i*1.6 })) }) },
  laser:{ name:'Laserschranken', len:21, bau:()=>({ p:[pl(0,10.5,9,21)], g:[{ a:'laser', z:4, om:0, ph:0 },{ a:'laser', z:9.5, om:0.9, ph:0, az:1.8 },{ a:'laser', z:13.6, om:0, ph:0 },{ a:'laser', z:18, om:1.2, ph:2, az:1.4 }] }) },
  blinker:{ name:'Blinkfelder', len:21, bau:()=>({ p:[pl(0,0.8,9.6,1.6),...[0,1,2,3,4,5].flatMap(r=>[-1,0,1].map(c=>pl(c*3.2,3.1+r*3.0,3.0,2.8,{ bl:(r+c+3)%2 }))),pl(0,20.4,9.6,1.2)], g:[] }) },
  band:{ name:'Laufbänder', len:23, bau:()=>({ p:[0,1].flatMap(r=>[-1,0,1].map((c,i)=>pl(c*3.4,6+r*11.5,3.3,11.4,{ band:0, r, i }))), g:[] , los(s){ for(const r of [0,1]){ const w = (Math.random()*3)|0; s.p.forEach(q=>{ if(q.r===r) q.band = q.i===w ? 4.5 : q.i===(w+1)%3 ? -4.6 : -2.2; }); } } }) },
  wind:{ name:'Sturmbrücke', len:22, bau:()=>({ p:[pl(0,11,5,22)], g:[{ a:'wind', z:5.5, l:9, s:1, om:1.3, ph:0 },{ a:'wind', z:16.5, l:9, s:-1, om:1.3, ph:2 }] }) },
  gabel:{ name:'Weggabelung', len:24, bau:()=>({ p:[pl(0,1.2,10,2.4),pl(-3.7,12,2.6,19.4),pl(1.6,12,1.15,19.4,{ turbo:1 }),pl(0,22.8,10,2.4)], g:[{ a:'pendel', z:7, x:-3.7, om:2.3, ph:0, w:3 },{ a:'pendel', z:12.2, x:-3.7, om:2.3, ph:2, w:3 },{ a:'pendel', z:17.4, x:-3.7, om:2.3, ph:4, w:3 }] }) },
};
const NAMEN = Object.keys(ABSCHNITTE);
// Zustände der Gefahren zur Zeit t
const plX = (q,t)=>q.x+(q.ax ? Math.sin(t*q.om+q.ph)*q.ax : 0), plVX = (q,t)=>q.ax ? Math.cos(t*q.om+q.ph)*q.ax*q.om : 0;
const BLINK = 3.6, blk = (q,t)=>((t/BLINK+q.bl*0.5)%1), plAn = (q,t)=>q.bl==null || blk(q,t)<0.62;
const pendX = (g,t)=>(g.x||0)+Math.sin(t*g.om+g.ph)*(g.w||4.2);
const kolb = (g,t)=>{ const u = ((t*g.om+g.ph)/TAU)%1; return u<0.45 ? 0 : u<0.55 ? weich((u-0.45)*10) : u<0.75 ? 1 : 1-weich((u-0.75)*4); };
const laserZ = (g,t)=>g.z+(g.az ? Math.sin(t*g.om+g.ph)*g.az : 0);
const windK = (g,t)=>klemm(Math.sin(t*g.om+g.ph)*2.2,0,1);

export class Parcours extends Basis {
  constructor(o){ super(o, INFO); this.kt = 0; this.plan = []; this.R = 14; this._welt(); }
  mitte(){ return { x:0, y:0, z:26, r:12 }; }
  _welt(){
    const s = this.scene, w = this.world; s.fog = new THREE.FogExp2('#3a5fae', 0.0026);
    this.himmel = himmel({ oben:'#1b2f8f', mitte:'#5a5fe0', glut:'#ff9ac0', unten:'#3a4fb0', glutH:4.2, sterne:0.3, wolken:'#ffe4f4', sonne:{ d:[0.25,0.16,1], r:0.12, farbe:'#fff3cf', farbe2:'#ff9ab8' } }); s.add(this.himmel);
    this.L = licht(s, { oben:'#e6f0ff', unten:'#6a5ad0', hemi:1.5, sonne:'#fff0d8', stark:2.7, bereich:20, von:[-12,30,-10], gegen1:'#ff7fc0', gegen2:'#4fffe0' });
    this.stadt = neonstadt({ n:330, innen:30, aussen:330, farben:['#2ff0d0','#ff5fc0','#ffc45a'], haus:['#26367e','#4a3a92'], dunst:'#6a78dc', hoch:78, tief:-52, frei:x=>Math.abs(x)<30, dichte:0.0048 }); this.stadt.position.z = 100; this.autos = verkehr({ r:[45,150], y:[-24,18], farben:['#ffb0c8','#ffffff','#8ffff0'] }); this.autos.position.z = 100; w.add(this.stadt,this.autos);
    const M = this.M = { leib:stoff('#ffffff',{ vertexColors:true, metalness:0.25, roughness:0.36 }), glut:new THREE.MeshBasicMaterial({ vertexColors:true }) };
    this.bandTex = leinwand(128,256,(g,W,H)=>{ g.fillStyle = '#2b2f74'; g.fillRect(0,0,W,H); g.strokeStyle = '#ffffff'; g.lineWidth = 16; g.lineJoin = 'round'; for(let i=0;i<2;i++){ g.beginPath(); g.moveTo(22,96+i*128); g.lineTo(64,40+i*128); g.lineTo(106,96+i*128); g.stroke(); } }); this.bandTex.wrapS = this.bandTex.wrapT = THREE.RepeatWrapping;
    // Alle Abschnitte einmal bauen, jede Runde nur verschieben
    this.ab = NAMEN.map((id,i)=>this._abschnitt(id, FARBEN[i%FARBEN.length]));
    // Start, Tore und Ziel
    const bg = this.start_ = this._platte([[0,-5,13,10,'#2ff0d0']]); this.buehne.add(bg); this.tore = Array.from({ length:8 },(_,i)=>{ const g = this._platte([[0,TOR/2,10.6,TOR,'#ffc93c']]); this._bogen(g, 1.2, '#ffc93c', 11.2, 6.8); this.buehne.add(g); return g; });
    this.zielG = this._platte([[0,9,15,18,'#ffc93c']]); this._bogen(this.zielG, 2, '#ff5fa2', 14.4, 8.4); const zs = schild(8.5,2.2,'ZIEL','#ffc93c',{}); zs.position.set(0,7.2,1.8); zs.rotation.y = Math.PI; this.zielG.add(zs); const kar = new THREE.Mesh(new THREE.PlaneGeometry(13.6,2.4), new THREE.MeshBasicMaterial({ map:leinwand(544,96,(g)=>{ for(let y=0;y<4;y++) for(let x=0;x<23;x++){ g.fillStyle = (x+y)%2 ? '#ffffff' : '#1a1440'; g.fillRect(x*24,y*24,24,24); } }) })); kar.rotation.x = -Math.PI/2; kar.position.set(0,0.02,2); this.zielG.add(kar); this.buehne.add(this.zielG);
    // Schwebende Tribünen neben der Strecke
    const orte = [], T = [], G = []; for(let z=-4;z<215;z+=26) for(const sx of [-1,1]) for(let r=0;r<2;r++){ const x = sx*(12.5+r*1.7), y = -1.4+r*0.95; T.push(teil(klotz(1.7,1.0,17,0.3), '#5a55c8', mat4(x,y-1,z+8.5))); G.push(teil(new THREE.BoxGeometry(0.08,0.08,17), sx>0 ? '#ff5fa2' : '#2ff0d0', mat4(x-sx*0.86,y,z+8.5), 1.8)); for(let i=0;i<13;i++) if(Math.random()<0.85) orte.push({ x, y, z:z+0.9+i*1.27, a:sx>0 ? -Math.PI/2 : Math.PI/2 }); }
    w.add(new THREE.Mesh(fuege(T),M.leib), new THREE.Mesh(fuege(G),M.glut)); this.fans = zuschauer(orte, ['#ff5fa2','#2ff0d0','#ffd23f','#ffffff','#8f7bff']); w.add(this.fans); this.jubel = k=>this.fans.userData.jubel(k);
    // Fragezeichenwürfel und Schildblasen
    const qt = leinwand(256,256,(g,W)=>{ const v = g.createLinearGradient(0,0,W,W); v.addColorStop(0,'#ff5fa2'); v.addColorStop(0.5,'#8f7bff'); v.addColorStop(1,'#2ff0d0'); g.fillStyle = v; g.fillRect(0,0,W,W); g.lineWidth = 18; g.strokeStyle = '#ffffff'; rr(g,12,12,W-24,W-24,40); g.stroke(); g.fillStyle = '#fff'; g.font = `900 170px ${SCHRIFT}`; g.textAlign = 'center'; g.fillText('?',W/2,190); });
    const qg = new THREE.BoxGeometry(1.15,1.15,1.15), qm = new THREE.MeshStandardMaterial({ map:qt, emissive:'#ffffff', emissiveMap:qt, emissiveIntensity:0.55, roughness:0.25, transparent:true, opacity:0.94 }); this.wuerfel = Array.from({ length:12 },()=>{ const o = new THREE.Mesh(qg,qm); o.castShadow = true; this.buehne.add(o); return { o, x:0, z:0, weg:0 }; });
    this.blasen = Array.from({ length:8 },()=>{ const m = new THREE.Mesh(new THREE.SphereGeometry(1.45,28,20), new THREE.MeshBasicMaterial({ color:new THREE.Color('#7cff9b'), transparent:true, opacity:0.2, depthWrite:false, blending:THREE.AdditiveBlending })); m.visible = false; this.buehne.add(m); return m; });
  }
  /** Platten als ein Netz plus Leuchtkanten. liste: [x,z,w,d,farbe] */
  _platte(liste, boden='#4a4fc0'){
    const T = [], G = []; for(const [x,z,w,d,f] of liste){ T.push(teil(klotz(w,0.7,d,0.35,0.07), boden, mat4(x,-0.7,z)), teil(klotz(w*0.7,0.6,d*0.86,0.3), '#2b2c80', mat4(x,-1.2,z))); const k = 0.09; for(const sx of [-1,1]) G.push(teil(new THREE.BoxGeometry(k,0.05,d-0.5), f, mat4(x+sx*(w/2-0.16),0.01,z), 1.9)); for(const sz of [-1,1]) G.push(teil(new THREE.BoxGeometry(w-0.5,0.05,k), f, mat4(x,0.01,z+sz*(d/2-0.16)), 1.9)); G.push(teil(new THREE.BoxGeometry(w*0.4,0.06,d*0.6), f, mat4(x,-1.22,z), 1.4)); }
    const g = new THREE.Group(), a = new THREE.Mesh(fuege(T), this.M.leib); a.receiveShadow = a.castShadow = true; g.add(a, new THREE.Mesh(fuege(G), this.M.glut)); return g;
  }
  _bogen(g, z, farbe, w, h){ const T = [], G = []; for(const s of [-1,1]){ T.push(teil(klotz(0.7,h,0.9,0.2), '#f1f0ff', mat4(s*w/2,0,z))); G.push(teil(new THREE.BoxGeometry(0.12,h-0.8,0.12), farbe, mat4(s*w/2-s*0.38,h/2,z), 2)); } T.push(teil(klotz(w+0.7,0.7,0.9,0.2), '#f1f0ff', mat4(0,h,z))); G.push(teil(new THREE.BoxGeometry(w-0.6,0.12,0.12), farbe, mat4(0,h-0.04,z), 2)); const a = new THREE.Mesh(fuege(T), this.M.leib); a.castShadow = true; g.add(a, new THREE.Mesh(fuege(G), this.M.glut)); }
  _abschnitt(id, farbe){
    const D = ABSCHNITTE[id], s = { id, ...D, ...D.bau(), farbe, z0:0, g_:new THREE.Group() }, G = s.g_, M = this.M; this.buehne.add(G);
    const fest = s.p.filter(q=>!q.ax && q.bl==null && q.band==null); if(fest.length) G.add(this._platte(fest.map(q=>[q.x,q.z,q.w,q.d,q.turbo ? '#ffd23f' : farbe])));
    s.p.forEach(q=>{ if(q.ax){ q.o = this._platte([[0,0,q.w,q.d,farbe]],'#6a5ae0'); q.o.position.z = q.z; G.add(q.o); }
      if(q.bl!=null){ q.m = new THREE.MeshStandardMaterial({ color:farbe, emissive:farbe, emissiveIntensity:0.5, roughness:0.3 }); q.o = new THREE.Mesh(klotz(q.w,0.5,q.d,0.3), q.m); q.o.position.set(q.x,-0.5,q.z); q.o.receiveShadow = true; G.add(q.o); }
      if(q.band!=null){ G.add(this._platte([[q.x,q.z,q.w,q.d,farbe]])); const t = this.bandTex.clone(); t.repeat.set(1,q.d/6); q.m = new THREE.MeshBasicMaterial({ map:t }); const o = q.o = new THREE.Mesh(new THREE.PlaneGeometry(q.w-0.5,q.d-0.5), q.m); o.rotation.x = -Math.PI/2; o.rotation.z = Math.PI; o.position.set(q.x,0.015,q.z); G.add(o); }
      if(q.turbo){ const o = new THREE.Mesh(new THREE.PlaneGeometry(0.8,q.d-0.4), new THREE.MeshBasicMaterial({ map:(()=>{ const t = this.bandTex.clone(); t.repeat.set(1,12); return t; })(), color:'#ffd860' })); o.rotation.x = -Math.PI/2; o.rotation.z = Math.PI; o.position.set(q.x,0.015,q.z); G.add(o); q.tm = o.material.map; } });
    for(const g of s.g){
      const o = g.o = new THREE.Group(); G.add(o);
      if(g.a==='arm'){ const T = [teil(new THREE.CylinderGeometry(0.75,0.95,1.1,28), '#f1f0ff', mat4(0,0.55,0)), teil(new THREE.SphereGeometry(0.6,20,14), farbe, mat4(0,1.1,0))]; for(const k of [-1,1]) for(let i=0;i<6;i++) T.push(teil(new THREE.CylinderGeometry(0.27,0.27,g.l/6,18), i%2 ? '#ffffff' : '#ff3f6e', mat4(k*(0.4+(i+0.5)*g.l/6),0.55,0, 0,0,Math.PI/2))); const m = new THREE.Mesh(fuege(T),M.leib); m.castShadow = true; o.add(m); o.position.set(g.x,0,g.z); }
      if(g.a==='pendel'){ const T = [teil(new THREE.CylinderGeometry(0.09,0.09,6,10), '#dfe2ff', mat4(0,-3,0)), teil(new THREE.CylinderGeometry(0.75,0.75,1.9,26), '#ff3f6e', mat4(0,-6.1,0, 0,0,Math.PI/2)), teil(new THREE.CylinderGeometry(0.82,0.82,0.24,26), '#ffffff', mat4(-0.85,-6.1,0, 0,0,Math.PI/2)), teil(new THREE.CylinderGeometry(0.82,0.82,0.24,26), '#ffffff', mat4(0.85,-6.1,0, 0,0,Math.PI/2))], m = new THREE.Mesh(fuege(T),M.leib); m.castShadow = true; o.add(m); o.position.set(g.x||0,7.0,g.z);
        const b = [teil(klotz(9.4,0.4,0.6,0.15), '#f1f0ff', mat4(g.x||0,7.0,g.z))]; for(const k of [-1,1]) b.push(teil(klotz(0.4,8.4,0.5,0.12), '#f1f0ff', mat4((g.x||0)+k*4.6,-1.4,g.z))); const bm = new THREE.Mesh(fuege(b),M.leib); G.add(bm); }
      if(g.a==='kolben'){ const T = [teil(klotz(1.0,2.3,2.4,0.25), '#ff8a4a', mat4(0.5,0,0)), teil(new THREE.CylinderGeometry(0.35,0.35,6,16), '#dfe2ff', mat4(4,1.1,0, 0,0,Math.PI/2))], m = new THREE.Mesh(fuege(T),M.leib), gl = new THREE.Mesh(fuege([teil(new THREE.BoxGeometry(0.06,0.3,1.9), '#ffffff', mat4(-0.02,1.7,0), 2), teil(new THREE.BoxGeometry(0.06,0.3,1.9), '#ffd23f', mat4(-0.02,0.7,0), 2)]),M.glut); m.castShadow = true; o.add(m,gl); o.scale.x = g.s; const h = new THREE.Mesh(klotz(1.6,3.0,3.2,0.3), stoff('#38308e')); h.position.set(g.s*6.4,-0.2,g.z); G.add(h); g.warn = new THREE.Mesh(new THREE.PlaneGeometry(8.2,2.2), new THREE.MeshBasicMaterial({ color:'#ff3f4a', transparent:true, opacity:0, depthWrite:false })); g.warn.rotation.x = -Math.PI/2; g.warn.position.set(0,0.03,g.z); G.add(g.warn); }
      if(g.a==='laser'){ const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,8.6,8).rotateZ(Math.PI/2), neon('#ff3f5a',3)), h = new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.2,8.6,10,1,true).rotateZ(Math.PI/2), new THREE.MeshBasicMaterial({ color:'#ff2a4a', transparent:true, opacity:0.4, blending:THREE.AdditiveBlending, depthWrite:false })), k = new THREE.Mesh(fuege([-1,1].map(q=>teil(klotz(0.5,1.1,0.5,0.12), '#f1f0ff', mat4(q*4.35,0,0)))),M.leib); m.position.y = h.position.y = 0.62; k.castShadow = true; o.add(m,h,k); }
      if(g.a==='wind'){ const x = -g.s*5.4; for(const dz of [-2.6,2.6]){ const r = new THREE.Mesh(new THREE.TorusGeometry(1.7,0.22,12,40), stoff('#f1f0ff')), f = new THREE.Mesh(fuege([0,1,2].map(i=>teil(new THREE.BoxGeometry(0.5,3,0.08), farbe, mat4(0,0,0, 0,0.5,i*Math.PI/3)))), M.leib); r.rotation.y = f.rotation.y = Math.PI/2; r.position.set(x,1.5,g.z+dz); f.position.copy(r.position); r.castShadow = true; G.add(r,f); (g.f ||= []).push(f); } }
    }
    return s;
  }

  // ----- Runde -----
  statistik(){ return { stuerze:0, items:0, siege:0, gestossen:0 }; }
  auszeichnungen(){ return [ { title:'Sprinter', stat:'siege', min:1, text:v=>`${v}× als Erster im Ziel` }, { title:'Item-Jäger', stat:'items', min:1, text:v=>`${v} Items eingesetzt` }, { title:'Rempler', stat:'gestossen', min:1, text:v=>`${v}× andere weggehechtet` }, { title:'Fallobst', stat:'stuerze', min:1, text:v=>`${v}× abgestürzt` } ]; }
  aufbau(){
    const l = [...NAMEN.keys()]; for(let i=l.length-1;i>0;i--){ const j = (Math.random()*(i+1))|0; [l[i],l[j]] = [l[j],l[i]]; } this.plan = []; this.ab.forEach(s=>s.g_.visible = false); let z = 0;
    this.tore.forEach(t=>t.visible = false); this.tor = [{ z:-4 }];
    l.slice(0,7).forEach((k,i)=>{ const s = this.ab[k]; s.z0 = z; s.g_.position.z = z; s.g_.visible = true; s.los?.(s); s.tk = 1+(this.runde-1)*0.12; this.plan.push(s); z += s.len; if(i<6){ this.tore[i].position.z = z; this.tore[i].visible = true; this.tor.push({ z:z+2.4 }); z += TOR; } }); this.zielZ = z; this.zielG.position.z = z; this.rest = null; this.fertig = 0; this.kt = 0;
    this.wuerfel.forEach((w,i)=>{ const t = this.tore[(i/3)|0].position.z+3.6; Object.assign(w,{ x:(i%3-1)*3.2, z:this.tore[[0,2,3,5][(i/3)|0]].position.z+3.6, weg:0 }); });
  }
  los(){ this.kt = 0; }
  platz(i,n){ const q = Math.min(4,n), r = (i/4)|0, m = r ? n-4 : q; return { x:(i%4-(m-1)/2)*2.3, z:-2.6-r*2.6, y:0, face:0 }; }
  bereitgestellt(){ this.players.forEach(p=>{ Object.assign(p,{ tor:0, ziel:0, item:null, hcd:0, hecht:0, neu:0, weit:p.pos.z }); p.ai.sp = rnd(-1.6,1.6); }); if(this.hud){ const z = this.pc; z.replaceChildren(); for(const s of this.plan){ const u = document.createElement('u'); u.style.left = s.z0/this.zielZ*100+'%'; z.append(u); } for(const p of this.players){ const e = p.punkt = document.createElement('i'); e.style.setProperty('--c',p.m.color); if(p.m.human===0) e.className = 'ich'; z.append(e); } } }
  hudBau(H){ this.pc = document.createElement('div'); this.pc.className = 'pc'; H.extra.append(this.pc); }
  _rang(){ return [...this.players].sort((a,b)=>(a.ziel||99)-(b.ziel||99) || b.pos.z-a.pos.z || a.i-b.i); }
  rundenPunkte(p){ const r = this._rang().indexOf(p); return this.players.length-1-r+(p.ziel ? 1 : 0); }
  rundeText(){ const e = this._rang()[0]; return [e.ziel ? e.m.name : 'Zeit um!', e.ziel ? 'war zuerst im Ziel' : 'Keiner im Ziel']; }
  statusText(me){ const r = me ? `Platz ${this._rang().indexOf(me)+1}` : `${this.fertig} im Ziel`; if(this.rest!=null) return [`${r} · Noch ${Math.max(0,Math.ceil(this.rest))} Sekunden!`,true]; const s = me && this._bei(me.pos.z); return s ? `${r} · ${s.name}` : r; }
  spannung(){ return this.rest!=null ? 1 : klemm(Math.max(...this.players.map(p=>p.pos.z))/this.zielZ,0,1)*0.7; }
  _bei(z){ for(const s of this.plan) if(z>=s.z0 && z<s.z0+s.len) return s; return null; }
  _T(s){ return this.kt*s.tk; }
  _boden(x,z,y,dt=0){
    if(z<0) return Math.abs(x)<6.6 && z>-10.1 ? 0 : -Infinity; if(z>=this.zielZ) return Math.abs(x)<7.6 && z<this.zielZ+18 ? 0 : -Infinity;
    const s = this._bei(z); if(!s) return Math.abs(x)<5.4 ? 0 : -Infinity; const t = (this.kt+dt)*s.tk; for(const q of s.p) if(Math.abs(z-s.z0-q.z)<=q.d/2+0.12 && Math.abs(x-plX(q,t))<=q.w/2+0.18 && plAn(q,t)) return 0; return -Infinity;
  }
  boden(x,z,p){ const h = this._boden(x,z); return p && p.y<h-0.6 ? -Infinity : h; }
  waende(p){
    const s = this._bei(p.pos.z); if(!s) return; const z = p.pos.z-s.z0, t = this._T(s);
    for(const g of s.g) if(g.a==='kolben' && p.y<2.2 && Math.abs(z-g.z)<1.2+0.4){ const k = kolb(g,t), x = g.s*(5.4-k*7.4), d = (p.pos.x-x)*g.s; if(d>-0.45 && d<3){ p.pos.x = x-g.s*0.45; const v = (kolb(g,t+0.03)-k)/0.03*7.4*s.tk; if(v>2 && p.schutz<=0){ p.schutz = 0.5; if(this.stoss(p,-g.s*11,0,3.5,0.4)) this._getroffen(p); else p.pos.x -= g.s*0.3; } } }
  }
  _getroffen(p){ this.klang.treffer(0.7); this.effekt.funken({ x:p.pos.x, y:p.y+1, z:p.pos.z },['#ffffff','#ff5fa2','#ffd23f'],14,{ v:5 }); if(p.m.human!=null) this.ruettel(0.6); if(p.schild>0) p.schild = 0; }
  immer(dt){ this.kt += dt; }
  regie(dt){
    for(const w of this.wuerfel) if(w.weg>0) w.weg -= dt; if(this.rest!=null) this.rest -= dt;
    for(const p of this.players){
      p.hcd -= dt; p.hecht -= dt; p.mit = null;
      if(p.neu>0){ p.neu -= dt; if(p.neu<=0){ p.fest = false; } }
      if(p.y<-5.5){ this._zurueck(p); continue; }
      const T = this.tor; while(p.tor+1<T.length && p.pos.z>T[p.tor+1].z-1.6 && p.am){ p.tor++; if(p.m.human===0) this.klang.tick(1.3); }
      if(!p.ziel && p.pos.z>this.zielZ+2 && p.am){ p.ziel = ++this.fertig; p.item = null; if(p.ziel===1){ p.stats.siege++; this.rest = 18; } this.jubel(1.3); this.effekt.konfetti({ x:p.pos.x, y:1, z:p.pos.z },60); this.klang.gut(); this.feed(`${p.ziel}. ${p.m.name}`,p.m.color); if(p.m.human!=null) this.banner(`Platz ${p.ziel}!`, p.ziel===1 ? 'Als Erster im Ziel' : 'Geschafft', 1900,'#ffe08a'); p.c.cheer(); }
      if(p.ziel) continue;
      for(const w of this.wuerfel) if(w.weg<=0 && !p.item && hyp(p.pos.x-w.x,p.pos.z-w.z)<1.15 && p.y<2){ w.weg = 2.5; const r = this._rang().indexOf(p)/Math.max(1,this.players.length-1); p.item = r<0.2 ? pick(['schild','schild','welle','turbo']) : r>0.7 ? pick(['turbo','turbo','blitz']) : pick(['turbo','schild','welle','blitz']); p.ai.itemT = rnd(0.6,3); this.effekt.ausbruch({ x:w.x, y:0.6, z:w.z },ITEMS[p.item].f,0.7); if(p.m.human===0){ this.klang.item(); this.banner(ITEMS[p.item].n,'Linksklick setzt es ein',900,ITEMS[p.item].f); } }
      if(p.hecht>0) for(const o of this.players) if(o!==p && !o.ziel && o.schutz<=0 && Math.abs(o.y-p.y)<1.6){ const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz); if(d<1.35 && d>0.01){ o.schutz = 0.9; p.stats.gestossen++; if(this.stoss(o,dx/d*8,dz/d*8,4,0.45)) this._getroffen(o); this.emotes?.bot(p,0,0.3); } }
      const s = this._bei(p.pos.z); if(!s) continue; const t = this._T(s), z = p.pos.z-s.z0;
      if(p.am) for(const q of s.p) if(Math.abs(z-q.z)<=q.d/2+0.12 && Math.abs(p.pos.x-plX(q,t))<=q.w/2+0.2){ if(q.ax) p.mit = { x:plVX(q,t)*s.tk, z:0 }; else if(q.band) p.mit = { x:0, z:q.band }; else if(q.turbo && p.tempoT<0.2){ p.tempoT = 0.25; p.tempoK = 1.35; } }
      for(const g of s.g){
        if(g.a==='wind'){ if(Math.abs(z-g.z)<g.l/2){ const k = windK(g,t); if(k>0) p.mit = { x:g.s*k*4.6, z:0 }; } continue; }
        if(p.schutz>0) continue;
        if(g.a==='arm'){ const dx = p.pos.x-g.x, dz = z-g.z, d = hyp(dx,dz); if(d<g.l+0.6 && d>0.3 && p.y<0.72){ const w = winkel(2*(Math.atan2(dz,dx)+t*g.om+g.ph))/2; if(Math.abs(w)*d<0.62){ p.schutz = 0.8; const v = -Math.sign(g.om); if(this.stoss(p,-dz/d*v*9.5+dx/d*3,dx/d*v*9.5+dz/d*3,5,0.5)) this._getroffen(p); else this._getroffen(p); } } else if(d<1.25 && d>0.01){ p.pos.x = g.x+dx/d*1.25; p.pos.z = s.z0+g.z+dz/d*1.25; } }
        else if(g.a==='pendel'){ const x = pendX(g,t); if(Math.abs(z-g.z)<1.2 && Math.abs(p.pos.x-x)<1.4 && p.y<2.2){ p.schutz = 0.8; const v = Math.sign(Math.cos(t*g.om+g.ph))||1; this.stoss(p,v*10,-2,4.5,0.5); this._getroffen(p); } }
        else if(g.a==='laser'){ if(Math.abs(z-laserZ(g,t))<0.42 && p.y<0.55 && Math.abs(p.pos.x)<4.3){ p.schutz = 1; this.stoss(p,rnd(-2,2),-9,4,0.6); this._getroffen(p); this.klang.ton(1400,0.2,{ art:'sawtooth', vol:0.08, zu:0.3 }); } }
      }
    }
    if(this.rest!=null && this.rest<=0 || this.fertig>=this.players.length || this.spiel>110) this.rundeVorbei(this._rang().filter(p=>p.ziel===1));
  }
  _zurueck(p){ p.stats.stuerze++; const t = this.tor[p.tor]; this.klang.raus(); this.effekt.blitz({ x:p.pos.x, y:-2, z:p.pos.z },p.m.color,4); p.pos.x = klemm(p.pos.x,-3,3); p.pos.z = p.tor ? t.z-0.6 : -3; p.y = 3.4; p.vy = 0; p.vel.set(0,0,0); p.am = false; p.stun = 0; p.schutz = 1.6; p.hecht = 0; p.fest = true; p.neu = 0.45; p.face = 0; p.ai.halt = 0; if(p.m.human===0){ this.banner('Hoppla!','Zurück zum letzten Tor',1000); this._head = null; } this.effekt.welle({ x:p.pos.x, y:0, z:p.pos.z },p.m.color,2); }
  aktion(p){
    if(!p.item || p.ziel) return; const a = p.item, P = { x:p.pos.x, y:p.y, z:p.pos.z }; p.item = null; p.stats.items++; const me = p.m.human===0;
    if(a==='turbo'){ p.tempoT = 2.4; p.tempoK = 1.55; this.klang.ton(200,0.6,{ art:'sawtooth', vol:0.08, zu:4 }); this.effekt.ausbruch(P,'#4fe3ff',0.8); }
    if(a==='schild'){ p.schild = 7; this.klang.gut(); this.effekt.welle(P,'#7cff9b',2.4); }
    if(a==='welle'){ this.klang.knall(0.7); this.effekt.welle(P,'#ff8a4a',7,0.6); this.effekt.welle(P,'#ffd23f',5,0.5); this.effekt.blitz({ x:P.x, y:P.y+1, z:P.z },'#ff8a4a',7); this.ruettel(0.6,p); for(const o of this.players){ const dx = o.pos.x-p.pos.x, dz = o.pos.z-p.pos.z, d = hyp(dx,dz); if(o!==p && !o.ziel && d<6.5){ const l = 1/Math.max(0.3,d); if(this.stoss(o,dx*l*11,dz*l*11,6,0.6)) p.stats.gestossen++; this._getroffen(o); } } }
    if(a==='blitz'){ const l = this.players.filter(o=>o!==p && !o.ziel && o.pos.z>p.pos.z).sort((x,y)=>x.pos.z-y.pos.z || x.i-y.i), o = l[0] || this._rang().find(q=>q!==p && !q.ziel); if(!o) return; this.klang.rausch(0.5,{ vol:0.35, f:5000, bis:200 }); for(let i=0;i<9;i++) this.effekt.hauch({ x:o.pos.x+(i%2-0.5)*0.7, y:o.y+0.6+i*1.3, z:o.pos.z },'#ffe680',2,{ gross:1.3, add:1, leben:0.35, hell:1.6 }); if(this.stoss(o,0,-3,3.5,1.1)){ o.tempoT = 1.8; o.tempoK = 0.6; } this._getroffen(o); this.feed(`${p.m.name} blitzt ${o.m.name}`,p.m.color); if(o.m.human!=null) this.banner('Blitz!',`von ${p.m.name}`,1000,'#ffe680'); }
  }
  extra(p){ if(p.hcd>0 || p.ziel) return; p.hcd = HECHT; p.hecht = 0.5; const s = Math.sin(p.face), c = Math.cos(p.face); p.vel.x = s*13; p.vel.z = c*13; p.vy = Math.max(p.vy,p.am ? 5.0 : 4.4); p.am = false; p.y += 0.02; p.armT = 0.5; p.stun = 0.34; this.klang.wusch(); this.effekt.hauch({ x:p.pos.x, y:p.y+0.8, z:p.pos.z },p.m.color,8,{ add:1, gross:0.7, leben:0.4 }); }
  vorbei(){ this.rest = null; }

  // ----- Bots -----
  bot(p, dt){
    const ai = p.ai, L = this.level; if(p.ziel){ const k = p.pos.z<this.zielZ+6+p.ziel ? 1 : 0; return { x:0, z:k }; }
    ai.itemT -= dt; const nutzt = p.item && ai.itemT<0 && (p.item!=='welle' || this.players.some(o=>o!==p && hyp(o.pos.x-p.pos.x,o.pos.z-p.pos.z)<5) || ai.itemT<-6);
    const s = this._bei(p.pos.z), v = INFO.tempo*L.tempo; let tx = ai.sp, halt = false, jump = false, hecht = false;
    if(ai.s!==s){ ai.s = s; ai.sp = rnd(-1.5,1.5); ai.blind = {}; }
    if(!s){ if(!p.item){ let b = 4; for(const w of this.wuerfel){ const d = w.z-p.pos.z; if(w.weg<=0 && d>0 && d<6 && Math.abs(w.x-p.pos.x)<b){ b = Math.abs(w.x-p.pos.x); tx = w.x; } } } }
    else {
      const z = p.pos.z-s.z0, t = this._T(s), k = s.tk, blind = i=>ai.blind[i] ??= Math.random()<L.fehler*0.55;
      if(s.id==='band'){ const r = z<11.7 ? 0 : 1, q = s.p.find(q=>q.r===r && q.band>0); tx = blind(r) ? ai.sp : q.x; }
      if(s.id==='gabel'){ ai.kurz ??= Math.random()<0.5; if(z<1.2 || !('w' in ai)) ai.w = Math.random()<L.reflex*0.7; tx = z<21 ? (ai.w ? 1.6 : -3.7) : ai.sp; if(z<2 && Math.abs(p.pos.x-tx)>0.35) halt = z>1.4; }
      if(s.id==='wind') tx = -p.mit?.x*0.25 || 0; if(s.id==='hammer') tx = 0;
      s.g.forEach((g,i)=>{ const dz = (g.a==='laser' ? laserZ(g,t) : g.z)-z; if(blind(i)) return;
        if(g.a==='arm'){ const dx = p.pos.x-g.x, d = hyp(dx,dz); if(Math.abs(dx)<1.7 && dz>-0.6 && dz<3.4) tx = dx<0 ? -2.6 : 2.6; if(d<g.l+1 && p.am) for(const e of [0.16,0.28]){ const pz = -dz+v*e, w = winkel(2*(Math.atan2(pz,dx)+(t+e*k)*g.om+g.ph))/2; if(Math.abs(w)*d<0.8) jump = true; } }
        if(g.a==='pendel' && dz>1.25 && dz<2.9 && Math.abs((g.x||0)-p.pos.x)<3){ const e0 = Math.max(0,(dz-1.3)/v)+(hyp(p.vel.x,p.vel.z)<2 ? 0.1 : 0), e1 = (dz+1.3)/v+0.16; let bad = false; for(let f=0;f<=5;f++) if(Math.abs(pendX(g,t+(e0+(e1-e0)*f/5)*k)-p.pos.x)<1.65) bad = true; if(bad && dz<2.6) halt = true; }
        if(g.a==='kolben' && dz>1.3 && dz<3){ const e = (dz-1)/v; if(kolb(g,t+e*k)>0.02 || kolb(g,t+(e+0.35)*k)>0.02) halt = dz<2.2; tx = -g.s*0.6+ai.sp*0.3; }
        if(g.a==='laser' && dz>0.2 && dz<1.75+(g.az ? 0.5 : 0) && p.am) jump = true; });
      // Lücken: nächste Platte suchen, wenn der Boden vor den Füßen endet
      if(s.id==='platten' || s.id==='blinker'){ let b = 99, n = null; for(const q of s.p){ const dz = q.z-q.d/2-z; if(dz<-0.3 || dz>4 || !plAn(q,t+0.55*k) || !plAn(q,t+0.95*k)) continue; const c = dz*1.6+Math.abs(plX(q,t+0.6*k)-p.pos.x); if(c<b){ b = c; n = q; } } if(!p.am){ for(const q of s.p) if(Math.abs(q.z-z)<q.d/2+0.6 && plAn(q,t) && Math.abs(plX(q,t)-p.pos.x)<q.w/2+1.5 && z>q.z-q.d/2-0.6) tx = plX(q,t); } if(n) tx = Math.abs(n.x-p.pos.x)<n.w/2-0.4 && !n.ax ? p.pos.x : plX(n,t+0.5*k); else if(p.am) halt = this._boden(p.pos.x,p.pos.z+1.1,0)<-1; }
      if(p.am && this._boden(p.pos.x+p.vel.x*0.05,p.pos.z+0.55,0)<-1 && !halt){ if(this._boden(p.pos.x+(tx-p.pos.x)*0.6,p.pos.z+v*0.62,0,0.62)>-1) jump = true; else halt = true; }
      if(!p.am && p.vy<-3 && p.y>-0.6 && this._boden(p.pos.x,p.pos.z,0)<-1 && this._boden(p.pos.x,p.pos.z+2.6,0)>-1 && p.hcd<=0) hecht = true;
    }
    if(halt){ ai.halt = (ai.halt||0)+dt; if(ai.halt>3.5) halt = false; } else ai.halt = Math.max(0,(ai.halt||0)-dt);
    let x = klemm((tx-p.pos.x)*1.4,-1,1), z = halt ? (this._boden(p.pos.x,p.pos.z+0.5,0)<-1 ? -0.3 : 0) : 1; const l = hyp(x,z); if(l>1){ x /= l; z /= l; } return { x, z, sprung:jump && !p.jD, aktion:nutzt, extra:hecht, ziel:hecht ? { x:0, z:1 } : null };
  }

  // ----- Anzeige -----
  optik(dt){
    const t = this.t; this.himmel.material.uniforms.uT.value = this.stadt.material.uniforms.uT.value = this.autos.material.uniforms.uT.value = t; this.fans.userData.tick(t,dt);
    const c = this._me() || this._rang()[0]; if(c){ const L = this.L.sonne; L.target.position.set(0,0,c.pos.z+7); L.position.set(-12,30,c.pos.z-3); this.himmel.position.z = c.pos.z; }
    for(const s of this.plan){
      const T = this.kt*s.tk, nah = !c || Math.abs(s.z0+s.len/2-c.pos.z)<75; if(!nah) continue;
      for(const q of s.p){ if(q.ax) q.o.position.x = plX(q,T); if(q.bl!=null){ const u = blk(q,T), an = u<0.62; q.o.scale.setScalar(an ? 1 : Math.max(0.001,1-(u-0.62)*12)); q.o.visible = q.o.scale.x>0.01; const w = u>0.44 && an; q.m.emissiveIntensity = w ? (Math.sin(T*26)>0 ? 1.7 : 0.2) : 0.5; q.o.position.y = -0.5-(w ? 0.04*Math.sin(T*40) : 0); if(u>0.94){ q.o.visible = true; q.o.scale.setScalar(weich((u-0.94)*16)); } } if(q.band!=null){ q.m.map.offset.y = -q.band*T/6*1.0; q.m.color.set(q.band>0 ? '#5dffb0' : q.band<-4 ? '#ff5a78' : '#ffb04a'); q.o.rotation.z = q.band>0 ? Math.PI : 0; if(q.band<0) q.m.map.offset.y = q.band*T/6; } if(q.tm) q.tm.offset.y = -T*1.4; }
      for(const g of s.g){ if(g.a==='arm') g.o.rotation.y = T*g.om+g.ph; if(g.a==='pendel'){ const x = pendX(g,T)-(g.x||0); g.o.rotation.z = Math.asin(klemm(x/6.1,-0.95,0.95)); } if(g.a==='kolben'){ const k = kolb(g,T); g.o.position.set(g.s*(5.4-k*7.4),0,g.z); const u = ((T*g.om+g.ph)/TAU)%1; g.warn.material.opacity = u>0.28 && u<0.5 ? 0.25+0.2*Math.sin(T*30) : k>0 ? 0.18 : 0; } if(g.a==='laser') g.o.position.z = laserZ(g,T); if(g.a==='wind'){ const k = windK(g,T); g.f.forEach(f=>f.rotation.x = (f.rotation.x||0)+dt*(3+k*26)); if(k>0.2 && Math.random()<dt*50*k) this.effekt.hauch({ x:-g.s*4.6, y:rnd(0.4,2.6), z:s.z0+g.z+rnd(-4,4) },'#ffffff',1,{ vx:g.s*rnd(12,17), v:0, hoch:0, gross:0.35, leben:0.6, add:0.6, a:0.8, streu:0.1 }); } }
    }
    this.wuerfel.forEach((w,i)=>{ const k = w.weg>0 ? (w.weg<0.4 ? 1-w.weg/0.4 : 0) : 1; w.o.visible = k>0; w.o.scale.setScalar(Math.max(0.01,k)); w.o.position.set(w.x,1.15+Math.sin(t*2.5+i)*0.14,w.z); w.o.rotation.set(0.3,t*1.5+i,0.2); });
    this.players.forEach((p,i)=>{ const b = this.blasen[i]; b.visible = p.schild>0 && (p.schild>1.2 || Math.sin(t*22)>0); if(b.visible) b.position.set(p.pos.x,p.y+1.1,p.pos.z); if(p.tempoT>0 && p.tempoK>1.4 && p.moving && Math.random()<dt*40) this.effekt.hauch({ x:p.pos.x, y:p.y+0.7, z:p.pos.z },'#4fe3ff',1,{ gross:0.8, add:1, leben:0.35 }); if(p.punkt) p.punkt.style.left = klemm(p.pos.z/this.zielZ,0,1)*100+'%'; });
    const f = this._rang()[0]; this.players.forEach(p=>p.chip.classList.toggle('vorn',this.phase==='play' && p===f)); const me = this._me();
    if(this.phase==='play' && this.rest!=null) this.uhr(this.rest,18); else this.uhr(null);
    if(me && this.phase==='play' && !me.ziel){ this.koennen('i',me.item ? ITEMS[me.item].n : 'Kein Item',me.item ? 1 : 0,'Klick',me.item ? ITEMS[me.item].f : '#888'); this.koennen('h','Hechtsprung',1-Math.max(0,me.hcd)/HECHT,'E'); this._schnell = me.tempoT>0 && me.tempoK>1.4 ? 10 : 0; } else { this.koennen('i',null); this.koennen('h',null); }
  }
  figur(p){ if(p.hecht>0){ p.body.rotation.x = 1.25; p.body.position.y += 0.35; } }
  rettung(p){ return { x:0, z:this.tor[p.tor||0].z, y:0 }; }
  kameraGrenze(pos,h){ if(pos.y<0.6 && h.y>1) pos.y = 0.6; }
}
