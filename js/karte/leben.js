// Alles, was sich auf der Karte bewegt: Zug, Windmühle, Ballon, Geister, Kompass …
import * as THREE from 'three';
import { fahnenstoff } from './stoffe.js';

const V = (x,y,z)=>new THREE.Vector3(x,y,z);

/**
 * Rückgabe: Funktion für jedes Bild. Daran hängen `zug`, `ballon` und `geister`, damit Ereignisfelder (js/ereignisse.js) sie rufen können:
 * ruf.an (0–1) blendet vom normalen Weg auf ruf.ort über, ruf.dreh ist die Blickrichtung.
 */
export function belebe({ welt, baue, meta, P }){
  const anim = [], rufe = {}, ruf = (r,g)=>{ if(!r.an) return; g.position.lerp(r.ort, r.an); if(r.dreh!=null) g.rotation.y += Math.atan2(Math.sin(r.dreh-g.rotation.y),Math.cos(r.dreh-g.rotation.y))*r.an; };
  const neuerRuf = obj=>({ obj, an:0, ort:V(0,0,0), dreh:null });
  const dazu = (name, x=0,y=0,z=0)=>{ const g = baue(name); g.position.set(x,y,z); welt.add(g); return g; };

  // ---------- Himmelskompass ----------
  { const y = meta.brett.kompassY;
    const rose = dazu('rose',0,y,0), kern = new THREE.Group(); kern.position.set(0,y+4.3,0); welt.add(kern);
    const r1 = baue('reif1'), r2 = baue('reif2'), r3 = baue('reif3'), so = baue('sonne'); kern.add(r1,r2,r3,so);
    anim.push(t=>{ rose.rotation.y = t*.10; kern.position.y = y+4.3+Math.sin(t*.8)*.12;
      r1.rotation.set(.45+Math.sin(t*.21)*.25, t*.22, 0); r2.rotation.set(1.15, -t*.31, Math.sin(t*.27)*.5); r3.rotation.set(t*.37, .6, 1.2); so.rotation.set(0, t*.3, Math.sin(t*.2)*.15); }); }

  // ---------- Goldgräber-Canyon ----------
  { const kurve = new THREE.CatmullRomCurve3(meta.western.bahn.filter((_,i)=>i%3===0).map(([x,y,z])=>V(x,y+.17,z)), true), L = kurve.getLength();
    const wagen = [['zug_lok',0],['zug_lore1',2.55],['zug_lore2',4.45],['zug_lore1',6.35],['zug_lore2',8.25]].map(([n,ab])=>({ g:dazu(n), ab })); const p=V(), q=V();
    const [wx,wy,wz,wr] = meta.western.windrad_w, wind = dazu('windrad_w',wx,wy,wz); wind.rotation.y = wr;
    // Wasserrad der Goldwäsche: Höhe über dem Boden am Standort der Rinne
    const [qx,qy,qz,gx,gz,gr] = meta.western.wasserrad, wasser = dazu('wasserrad',qx,qy+meta.hoehe(gx,gz),qz); wasser.rotation.y = gr;
    const rauch = { x:0, z:0 };
    const zug = rufe.zug = { L, kurve, s:0, tempo:1, vor:null, rauch:1, lok:wagen[0].g, lore:wagen[3].g, ab:wagen[3].ab };      // s: gefahrene Meter, tempo: 1 = Bummeltempo
    anim.push(t=>{ zug.s += Math.max(0,Math.min(.1,t-(zug.vor??t)))*2.7*zug.tempo; zug.vor = t; const s=zug.s; wagen.forEach(({g,ab})=>{ const u=(((s-ab)/L)%1+1)%1; kurve.getPointAt(u,p); kurve.getPointAt((u+.75/L)%1,q); g.position.copy(p); g.lookAt(q); g.position.y += Math.abs(Math.sin(s*3+ab))*.012; }); wind.rotation.z = -t*1.1; wasser.rotation.z = -t*.55; });
    // Dampfwölkchen, die der Lok folgen
    const wolke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,2), new THREE.MeshStandardMaterial({ color:'#FFF6EE', roughness:1 }), 9), o=new THREE.Object3D(); wolke.frustumCulled=false; wolke.castShadow=true; welt.add(wolke);
    anim.push(t=>{ for(let i=0;i<9;i++){ const T=t/2.4+i/9, a=T%1, u=((((zug.s-a*2.4*2.7+.85)/L)%1)+1)%1; kurve.getPointAt(u,p); o.position.set(p.x+a*.5+Math.sin(i*4+a*3)*.12, p.y+2.35+a*2.0, p.z+Math.cos(i*3)*.15); o.scale.setScalar(Math.sin(Math.min(1,a*1.25+.12)*Math.PI)*.34*zug.rauch+.001); o.updateMatrix(); wolke.setMatrixAt(i,o.matrix); } wolke.instanceMatrix.needsUpdate=true; });
    P.quelle({ ort:meta.western.rauch, streu:[.1,.1,.1], weg:[1.2,3.4,-.4], n:9, dauer:6, gr:[.5,1.9], farbe:'#F3E4DA', deck:.42 });
    P.quelle({ ort:[40,2.8,37], streu:[26,.6,25], weg:[5,.8,1.5], n:44, dauer:9, gr:[1.2,3.4], farbe:'#F2BE84', deck:.10, wirbel:.6 });
    // Lagerfeuer bei den Tipis
    { const [x,z] = meta.western.feuer, y = meta.hoehe(x,z); P.quelle({ ort:[x,y+.7,z], streu:[.2,.1,.2], weg:[.5,2.6,.1], n:10, dauer:2.6, gr:[.10,.04], farbe:'#FFB04A', farbe2:'#E0481A', deck:.8, form:1, wirbel:.5, licht:true }); P.quelle({ ort:[x,y+1.2,z], streu:[.1,.1,.1], weg:[.8,3.4,.2], n:7, dauer:5, gr:[.3,1.2], farbe:'#D9CBC4', deck:.26 }); } }

  // ---------- Lullaby Valley ----------
  { const [x,y,z,r,dz] = meta.lullaby.fluegel, f = new THREE.Group(); f.position.set(x,y,z); f.rotation.set(-.07,r,0,'YXZ'); const n = baue('fluegel'); n.position.z = dz; f.add(n); welt.add(f);
    const ballon = dazu('ballon',-62,14,42), w = [['wolke1',-70,23,24],['wolke2',-12,17.5,34],['wolke1',-44,23,68],['wolke2',-30,19.5,12],['wolke1',-56,21,52]].map(([a,x,y,z])=>({ g:dazu(a,x,y,z), x, z, y }));
    // Riesenrad (Gondeln hängen immer gerade) und Karussell
    { const [rx,ry,rz,rw,R] = meta.lullaby.rad, halt = new THREE.Group(), rad = baue('riesenrad'), gondeln = Array.from({ length:8 },(_,i)=>baue('gondel'+i%4)); halt.position.set(rx,ry,rz); halt.rotation.y = rw; halt.add(rad,...gondeln); welt.add(halt);
      const [cx,cy,cz] = meta.lullaby.karussell, kar = dazu('karussell',cx,cy,cz);
      anim.push(t=>{ rad.rotation.z = t*.12; gondeln.forEach((g,i)=>{ const a = t*.12+i*Math.PI/4; g.position.set(Math.cos(a)*R, Math.sin(a)*R, 0); g.rotation.z = Math.sin(t*1.1+i*1.7)*.05; }); kar.rotation.y = t*.32; }); }
    rufe.ballon = neuerRuf(ballon);
    const [tx,ty,tz] = meta.lullaby.teich, enten = [0,1,2].map(i=>dazu('ente'));
    enten[1].scale.setScalar(.62); enten[2].scale.setScalar(.62);
    anim.push(t=>{ n.rotation.z = -t*.55; ballon.position.set(-62+Math.sin(t*.09)*3.6, 14+Math.sin(t*.35)*.8, 42+Math.cos(t*.07)*3); ballon.rotation.y = t*.06; ballon.rotation.z = Math.sin(t*.4)*.02; ruf(rufe.ballon, ballon);
      w.forEach((c,i)=>{ c.g.position.set(c.x+Math.sin(t*.05+i*2)*3.5, c.y+Math.sin(t*.3+i)*.35, c.z+Math.cos(t*.04+i)*1.6); });
      enten.forEach((e,i)=>{ const a=-t*.22+i*.42; e.position.set(tx+Math.cos(a)*2.0, ty+Math.sin(t*2.2+i)*.02-.03, tz+Math.sin(a)*1.8); e.rotation.y = -a+Math.PI/2; }); });
    meta.lullaby.schafe.forEach(([x,y,z])=>P.quelle({ ort:[x+.3,y+1.3,z], weg:[.7,1.9,0], n:3, dauer:5, gr:[.25,.62], farbe:'#8E78E8', deck:.85, form:3, wirbel:.12 }));
    P.quelle({ ort:[-40,5,38], streu:[27,3.5,25], weg:[4,-4.5,2], n:130, dauer:11, gr:[.2,.2], farbe:'#FFB6DA', farbe2:'#FFE3F0', deck:.95, form:2, wirbel:.8 }); }

  // ---------- Gruselwald ----------
  { const geister = meta.grusel.geister.map(([x,z,r],i)=>({ g:dazu('geist'), x, z, r, y:meta.hoehe(x,z), i }));
    rufe.geister = geister.map(({g})=>neuerRuf(g));
    const flug = Array.from({ length:9 },(_,i)=>{ const g = dazu('fledermaus'), a = baue('fluegel_f'), b = baue('fluegel_f'); b.scale.x = -1; g.add(a,b); g.scale.setScalar(1.25); return { g,a,b,i }; });
    const fs = fahnenstoff(); fs.side = THREE.DoubleSide; meta.grusel.fahnen.forEach(([x,y,z])=>{ const f = dazu('fahne',x,y,z); f.traverse(o=>{ if(o.isMesh) o.material = fs; }); });
    const [sx,sz] = meta.grusel.schloss, q=V();
    anim.push(t=>{ geister.forEach(({g,x,z,r,y,i})=>{ const a=t*(.28+i*.04)*(i%2?1:-1)+i*2; g.position.set(x+Math.cos(a)*r, y+1.1+Math.sin(t*1.3+i)*.28, z+Math.sin(a)*r*.75); g.rotation.y = -a+(i%2?0:Math.PI); g.rotation.z = Math.sin(t*1.1+i)*.08; ruf(rufe.geister[i], g); });
      flug.forEach(({g,a,b,i})=>{ const w=t*(.42+i%3*.06)+i*.7, r=7.5+i%4*1.5; g.position.set(sx+Math.cos(w)*r, 23+Math.sin(t*.9+i*2)*1.6+i%3*1.4, sz+Math.sin(w)*r*.8); g.lookAt(q.set(sx+Math.cos(w+.1)*r, g.position.y, sz+Math.sin(w+.1)*r*.8)); const f=Math.sin(t*11+i*2)*.75; a.rotation.z = f; b.rotation.z = -f; }); });
    P.quelle({ ort:meta.grusel.kamin, streu:[.1,.1,.1], weg:[.9,3.2,.3], n:9, dauer:5.5, gr:[.35,1.5], farbe:'#8FE0B8', farbe2:'#6E5FA8', deck:.42, wirbel:.3 });      // Schornstein der Hexenhütte
    const [kx,ky,kz] = meta.grusel.kessel;
    P.quelle({ ort:[kx,ky,kz], streu:[.35,.1,.35], weg:[.3,3.2,.2], n:14, dauer:4.2, gr:[.45,1.5], farbe:'#7DF2B0', farbe2:'#6E5FA8', deck:.5, wirbel:.25 });
    P.quelle({ ort:[-40,2.8,-36], streu:[30,.5,30], weg:[2.2,.3,1], n:74, dauer:16, gr:[3.5,6.5], farbe:'#A9C9DC', deck:.10, wirbel:.8 });
    P.quelle({ ort:[-38,2.9,-34], streu:[28,1.2,28], weg:[.8,1.4,.5], n:74, dauer:8, gr:[.22,.2], farbe:'#C9FF8A', deck:.8, form:1, wirbel:1.1, licht:true }); }

  // ---------- Feuerberg ----------
  { const [kx,ky,kz] = meta.vulkan.krater;
    P.quelle({ ort:[kx,ky+.4,kz], streu:[1.7,.3,1.7], weg:[6,17,-4], n:64, dauer:13, gr:[3.2,12], farbe:'#34202A', farbe2:'#6A5262', deck:.8, form:4, wirbel:1.0 });
    P.quelle({ ort:[kx,ky+.6,kz], streu:[2.1,.3,2.1], weg:[1.2,3.4,-.7], n:18, dauer:3.8, gr:[1.8,4.2], farbe:'#A8361C', farbe2:'#40222A', deck:.6, form:4, wirbel:.6 });      // von unten angeleuchteter Qualm
    P.quelle({ ort:[kx,ky+.3,kz], streu:[1.8,.2,1.8], weg:[3,8.5,-1.5], n:64, dauer:4.5, gr:[.32,.10], farbe:'#FF9A3A', farbe2:'#E0301A', deck:.85, form:1, wirbel:1.0, licht:true });
    P.quelle({ ort:[meta.vulkan.see[0],2.3,meta.vulkan.see[2]], streu:[5,.1,3.6], weg:[.6,3.6,.3], n:26, dauer:5, gr:[.2,.08], farbe:'#FFA040', farbe2:'#E03A1A', deck:.75, form:1, wirbel:.7, licht:true });
    // Auswurf wie in der Vorlage: glühende Brocken fliegen im Bogen aus dem Krater
    { const n=34, bg=new THREE.IcosahedronGeometry(.24,1), bp=bg.attributes.position, bf=new Float32Array(bp.count*3);
      for(let i=0;i<bp.count;i++){ const k=Math.floor(i/3), h=Math.sin(k*127.1)*43758.5, glut=h-Math.floor(h)>.58, v=1+.22*Math.sin(bp.getX(i)*31+bp.getY(i)*23+bp.getZ(i)*17); bp.setXYZ(i,bp.getX(i)*v,bp.getY(i)*v,bp.getZ(i)*v); bf.set(glut?[1,1,1]:[.10,.07,.30],i*3); }   // dunkle Kruste, dazwischen Glut
      bg.setAttribute('color',new THREE.BufferAttribute(bf,3));
      const im=new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ vertexColors:true }), n), o=new THREE.Object3D(), f=new THREE.Color(); im.frustumCulled=false; welt.add(im);
      anim.push(t=>{ for(let i=0;i<n;i++){ const z=i*.6180339, T=2.1+(z*5%1)*.9, u=((t/T+z)%1)*T, r=1.0+(z*11%1)*1.9, w=i*2.4;
        o.position.set(kx+Math.cos(w)*(.5+r*u), ky+(4.6+(z*7%1)*3.4)*u-4.3*u*u, kz+Math.sin(w)*(.5+r*u)); o.rotation.set(t*2+i,t*3,i); o.scale.setScalar((.6+(z*3%1)*.9)*Math.min(1,u*6,(T-u)*4)); o.updateMatrix(); im.setMatrixAt(i,o.matrix); im.setColorAt(i,f.setRGB(1.05-.35*u/T,.52-.34*u/T,.10)); }
        im.instanceMatrix.needsUpdate=true; im.instanceColor.needsUpdate=true; }); }
    // Dampf, wo die Lava hinten ins Meer läuft
    for(const o of meta.vulkan.dampf||[]) P.quelle({ ort:[o[0],.3,o[1]], streu:[.7,.1,.7], weg:[.6,4.2,-.4], n:9, dauer:5, gr:[.7,2.6], farbe:'#F4E6EC', farbe2:'#E7D6E2', deck:.34, wirbel:.5 });
    P.quelle({ ort:meta.vulkan.kamin, streu:[.1,.1,.1], weg:[.8,3.2,.2], n:9, dauer:5, gr:[.4,1.6], farbe:'#B79AA0', deck:.42 });
    // Geysire und Rauch aus der Schmelze
    for(const [x,z,h] of meta.vulkan.geysir) P.quelle({ ort:[x,meta.hoehe(x,z)+h,z], streu:[.12,.1,.12], weg:[.7,4.4,-.2], n:8, dauer:4.4, gr:[.35,1.7], farbe:'#F0DDE2', farbe2:'#D9C2CC', deck:.36, wirbel:.4 });
    { const [x,z,h] = meta.vulkan.schmelze; P.quelle({ ort:[x,meta.hoehe(x,z)+h,z], streu:[.2,.1,.2], weg:[1.0,3.6,-.3], n:9, dauer:5.5, gr:[.5,1.9], farbe:'#8E727C', farbe2:'#6A5262', deck:.40 }); } }
  return Object.assign(t=>{ for(const f of anim) f(t); }, rufe);
}
