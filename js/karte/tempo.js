// Alles, was das Brett flüssig hält, ohne dass man es sieht: Geländehöhe als Tabelle, Landschaft in Stücken, Schatten aus dem Speicher.
import * as THREE from 'three';

/** Höhe des Geländes als Raster. Ein Strahl durch die Böden kostet rund 10 ms, hier ist es ein Griff in eine Tabelle. */
export function hoehenraster(netze, rand, schritt=.5){
  const n = Math.ceil(rand*2/schritt)+1, H = new Float32Array(n*n).fill(-1e9), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for(const m of netze){
    m.updateMatrixWorld(true); const P = m.geometry.attributes.position, I = m.geometry.index;
    for(let i=0;i<I.count;i+=3){
      [a,b,c].forEach((v,k)=>{ v.fromBufferAttribute(P,I.getX(i+k)).applyMatrix4(m.matrixWorld); v.x = (v.x+rand)/schritt; v.z = (v.z+rand)/schritt; });
      const d = (b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z); if(d>=-1e-9) continue;      // Unterseiten und senkrechte Wände zählen nicht
      const x1 = Math.min(n-1,Math.floor(Math.max(a.x,b.x,c.x))), z0 = Math.max(0,Math.ceil(Math.min(a.z,b.z,c.z))), z1 = Math.min(n-1,Math.floor(Math.max(a.z,b.z,c.z)));
      for(let x=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)));x<=x1;x++) for(let z=z0;z<=z1;z++){
        const u = ((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/d, v = ((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/d;
        if(u<-1e-6||v<-1e-6||u+v>1+1e-6) continue; const y = u*a.y+v*b.y+(1-u-v)*c.y; if(y>H[z*n+x]) H[z*n+x] = y; }
    }
  }
  /** Höhe oder undefined, wo kein Boden ist */
  return (x,z)=>{
    const fx = (x+rand)/schritt, fz = (z+rand)/schritt, i = Math.floor(fx), k = Math.floor(fz); if(i<0||k<0||i>=n-1||k>=n-1) return undefined;
    const u = fx-i, v = fz-k; let s = 0, g = 0;
    for(const [j,w] of [[k*n+i,(1-u)*(1-v)],[k*n+i+1,u*(1-v)],[k*n+n+i,(1-u)*v],[k*n+n+i+1,u*v]]) if(H[j]>-1e8){ s += H[j]*w; g += w; }
    return g>.35 ? s/g : undefined;
  };
}

/**
 * Was steht wo? Raster aus Unter- und Oberkante aller festen Bauten und Pflanzen, damit die Kamera nicht in einem Kaktus oder hinter einer Hauswand landet.
 * Dünnes wie Laternen und Zaunpfähle zählt nicht. Ergebnis: (x,y,z) → steht hier etwas im Weg?
 */
export function hindernisse(netze, rand, boden, schritt=.5){
  const n = Math.ceil(rand*2/schritt)+1, U = new Float32Array(n*n).fill(1e9), O = new Float32Array(n*n).fill(-1e9), M = new THREE.Matrix4(), p = new Float64Array(9);
  const G = new Float32Array(n*n); for(let k=0;k<n;k++) for(let i=0;i<n;i++) G[k*n+i] = boden(i*schritt-rand, k*schritt-rand)+.6;
  for(const m of netze){
    m.updateWorldMatrix(true,false); const P = m.geometry.attributes.position, I = m.geometry.index, r = m.geometry.drawRange, ende = Math.min(I ? I.count : P.count, r.start+r.count);
    for(let q=0;q<(m.isInstancedMesh ? m.count : 1);q++){
      if(m.isInstancedMesh){ m.getMatrixAt(q,M); M.premultiply(m.matrixWorld); } else M.copy(m.matrixWorld);
      const e = M.elements;
      for(let i=r.start;i+2<ende;i+=3){
        for(let k=0;k<3;k++){ const j = I ? I.getX(i+k) : i+k, x = P.getX(j), y = P.getY(j), z = P.getZ(j);
          p[k*3] = (e[0]*x+e[4]*y+e[8]*z+e[12]+rand)/schritt+.5; p[k*3+1] = e[1]*x+e[5]*y+e[9]*z+e[13]; p[k*3+2] = (e[2]*x+e[6]*y+e[10]*z+e[14]+rand)/schritt+.5; }
        const l = Math.max(Math.abs(p[0]-p[3])+Math.abs(p[2]-p[5]), Math.abs(p[0]-p[6])+Math.abs(p[2]-p[8]), Math.abs(p[3]-p[6])+Math.abs(p[5]-p[8])), s = Math.min(80,Math.ceil(l*1.3)||1);
        for(let a=0;a<=s;a++) for(let b=0;b<=s-a;b++){ const u = a/s, v = b/s, w = 1-u-v, x = Math.floor(p[0]*u+p[3]*v+p[6]*w), z = Math.floor(p[2]*u+p[5]*v+p[8]*w);
          if(x<0||z<0||x>=n||z>=n) continue; const j = z*n+x, y = p[1]*u+p[4]*v+p[7]*w; if(y<G[j]) continue; if(y<U[j]) U[j] = y; if(y>O[j]) O[j] = y; }
      }
    }
  }
  const dick = new Uint8Array(n*n);
  for(let k=2;k<n-2;k++) for(let i=2;i<n-2;i++){ if(O[k*n+i]<-1e8) continue; let z = 0; for(let c=-2;c<=2;c++) for(let d=-2;d<=2;d++) if(O[(k+c)*n+i+d]>-1e8) z++; dick[k*n+i] = z>=5 ? 1 : 0; }
  return (x,y,z)=>{ const i = Math.round((x+rand)/schritt), k = Math.round((z+rand)/schritt); if(i<0||k<0||i>=n||k>=n) return false; const j = k*n+i; return !!dick[j] && y>U[j]-.7 && y<O[j]+.3; };
}

/** Teilt ein großes Netz in Kacheln. Die Punkte bleiben gemeinsam im Speicher, nur die Dreieckslisten sind getrennt: Was hinter der Kamera liegt, fällt weg. */
export function kacheln(geo, weite=26, ab=12000){
  const I = geo.index?.array, P = geo.attributes.position.array; if(!I || I.length/3<ab) return [geo];
  const fach = new Map();
  for(let i=0;i<I.length;i+=3){ const a=I[i]*3, b=I[i+1]*3, c=I[i+2]*3, k = Math.floor((P[a]+P[b]+P[c])/3/weite)*1000+Math.floor((P[a+2]+P[b+2]+P[c+2])/3/weite); (fach.get(k) ?? fach.set(k,[]).get(k)).push(I[i],I[i+1],I[i+2]); }
  if(fach.size<2) return [geo];
  const kasten = new THREE.Box3(), p = new THREE.Vector3();
  return [...fach.values()].map(l=>{
    const g = new THREE.BufferGeometry(); for(const n in geo.attributes) g.setAttribute(n, geo.attributes[n]);
    g.setIndex(new THREE.BufferAttribute(I.constructor.from(l),1));
    kasten.makeEmpty(); for(const i of l) kasten.expandByPoint(p.fromArray(P,i*3));
    g.boundingBox = kasten.clone(); g.boundingSphere = kasten.getBoundingSphere(new THREE.Sphere()); return g; });
}

/**
 * Schatten der festen Landschaft werden gemerkt und nur neu gezeichnet, wenn der Ausschnitt weiterrückt.
 * Alles, was sich bewegt (Figuren, Zug, Drache …), kommt in jedem Bild frisch dazu.
 * fest: Liste der unbewegten Netze. Danach genügt es, bei einem neuen Ausschnitt neu() zu rufen.
 */
export function schattenspeicher(renderer, scene, licht, fest){
  const sm = renderer.shadowMap, malen = sm.render, S = licht.shadow, gl = renderer.getContext(), festSet = new Set(fest); let lager = null, frisch = true;
  S.autoUpdate = false;
  const kopie = (von, nach)=>{      // Tiefe von einer Schattenkarte in die andere. Läuft, während three die Schattenkarte gebunden hat, und stellt das wieder her
    const w = von.width, F = r=>renderer.properties.get(r).__webglFramebuffer;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F(von)); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F(nach));
    gl.blitFramebuffer(0,0,w,w,0,0,w,w,gl.DEPTH_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, F(S.map)); };
  const zeichne = (dies, l, s, k)=>{ S.needsUpdate = sm.needsUpdate = true; malen.call(dies, l, s, k); };
  sm.render = function(lichter, s, kamera){
    if(s!==scene || !sm.enabled || !licht.castShadow || !lichter.includes(licht)) return malen.call(this, lichter, s, kamera);
    const beweglich = []; s.traverseVisible(o=>{ if(o.castShadow && !o.isLight && !festSet.has(o)) beweglich.push(o); });
    const neu = frisch || !S.map || !lager || lager.width!==S.map.width;
    if(neu){
      beweglich.forEach(o=>o.castShadow = false); zeichne(this, lichter, s, kamera); beweglich.forEach(o=>o.castShadow = true);
      const w = S.map.width;
      if(lager?.width!==w){ lager?.depthTexture.dispose(); lager?.dispose(); lager = new THREE.WebGLRenderTarget(w,w); lager.depthTexture = new THREE.DepthTexture(w,w,THREE.UnsignedIntType); lager.depthTexture.format = THREE.DepthFormat; renderer.initRenderTarget(lager); }
      frisch = false;
    }
    // Statt die Karte zu leeren, wird die feste Landschaft hineinkopiert (oder, wenn sie gerade frisch darin steht, gemerkt)
    const leeren = renderer.clear, warFest = fest.filter(o=>o.castShadow); renderer.clear = ()=>neu ? kopie(S.map, lager) : kopie(lager, S.map); warFest.forEach(o=>o.castShadow = false);
    try{ zeichne(this, lichter, s, kamera); } finally { renderer.clear = leeren; warFest.forEach(o=>o.castShadow = true); }
  };
  return { neu(){ frisch = true; } };
}
