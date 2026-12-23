// Der Spark, die Währung im Spiel (Mehrzahl: Sparks). Form nach Jans Münze: vorne Kompassstern mit den vier Weltfarben, hinten ein S.
// Hier liegen Modell, Stoff und die Animation, wenn eine Figur Sparks bekommt oder verliert. Das kleine Bild für Zahlen im Text ist bilder/spark.svg.
import * as THREE from 'three';
import modell from './spark-modell.js';

/** „1 Spark“, „5 Sparks“ */
export const sparks = n=>`${n} ${Math.abs(n)===1 ? 'Spark' : 'Sparks'}`;

let form = null, stoff = null;
/** Geometrie der Münze: Radius 1, Vorderseite zeigt nach +z. Wird nur einmal gebaut. */
export function sparkForm(){
  if(form) return form;
  const roh = s=>{ const b = atob(s), a = new Uint8Array(b.length); for(let i=0;i<b.length;i++) a[i] = b.charCodeAt(i); return a.buffer; };
  const n = modell.n, d = roh(modell.d), ort = new Int16Array(d,0,n*3), w = new Uint8Array(d,n*9,n*3), P = new Float32Array(n*3), C = new Float32Array(n*3);
  for(let i=0;i<n*3;i++){ P[i] = ort[i]/30000; C[i] = (w[i]/255)**2; }
  form = new THREE.BufferGeometry();
  form.setAttribute('position', new THREE.BufferAttribute(P,3)); form.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(d,n*6,n*3),3,true));
  form.setAttribute('color', new THREE.BufferAttribute(C,3)); form.setAttribute('aGlut', new THREE.BufferAttribute(new Uint8Array(d,n*12,n),1,true));
  form.setIndex(new THREE.BufferAttribute(new Uint16Array(roh(modell.i)),1)); form.computeBoundingSphere();
  return form;
}
export function sparkStoff(){
  if(stoff) return stoff;
  stoff = new THREE.MeshStandardMaterial({ vertexColors:true, metalness:.42, roughness:.27, envMapIntensity:1.5 });
  stoff.onBeforeCompile = s=>{      // Edelsteine und Weltfarben leuchten von selbst, damit man sie auch im dunklen Gruselwald erkennt
    s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nattribute float aGlut; varying float vGlut;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGlut = aGlut;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vGlut;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance += diffuseColor.rgb*vGlut;');
  };
  stoff.customProgramCacheKey = ()=>'spark';
  return stoff;
}
export function neuerSpark(groesse=1){ const m = new THREE.Mesh(sparkForm(), sparkStoff()); m.scale.setScalar(groesse); m.castShadow = true; return m; }

// ---------- Funkeln: kleine vierzackige Sterne ----------
const MAX = 160;
class Funkeln {
  constructor(){
    const g = this.geo = new THREE.BufferGeometry(), a = (n,s)=>{ const b = new THREE.BufferAttribute(new Float32Array(MAX*s),s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n,b); return b; };
    this.p = a('position',3); this.f = a('farbe',4); this.g = a('groesse',1); g.setDrawRange(0,0); this.l = [];
    this.obj = new THREE.Points(g, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:{ hoehe:{ value:800 } },
      vertexShader:'attribute vec4 farbe; attribute float groesse; varying vec4 vF; uniform float hoehe; void main(){ vF=farbe; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(96.,groesse*hoehe*projectionMatrix[1][1]/gl_Position.w); }',
      fragmentShader:'varying vec4 vF; void main(){ vec2 u=abs(gl_PointCoord*2.-1.); float s=max(0.,1.-pow(pow(u.x,.55)+pow(u.y,.55),1.8)*.98), k=max(0.,1.-length(u)*2.6); gl_FragColor=vec4((vF.rgb*s*1.6+vec3(1.)*k*.9)*vF.a,1.); }' }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 6;
  }
  streu(ort, n, kraft, groesse=.5, farben=FARBEN){ for(let i=0;i<n && this.l.length<MAX;i++){ const w = Math.random()*6.283, h = Math.random()*2-1, r = Math.sqrt(1-h*h), k = kraft*(.45+Math.random()*.75);
    this.l.push({ x:ort.x, y:ort.y, z:ort.z, vx:Math.cos(w)*r*k, vy:h*k+kraft*.25, vz:Math.sin(w)*r*k, t:0, d:.4+Math.random()*.45, g:groesse*(.5+Math.random()*.8), f:farben[(Math.random()*farben.length)|0] }); } }
  update(dt){
    if(!this.l.length){ if(this.geo.drawRange.count) this.geo.setDrawRange(0,0); return; }
    const b = Math.exp(-3.2*dt); this.l = this.l.filter(o=>(o.t += dt)<o.d);
    this.l.forEach((o,i)=>{ o.vx *= b; o.vz *= b; o.vy = o.vy*b-2.2*dt; o.x += o.vx*dt; o.y += o.vy*dt; o.z += o.vz*dt; const k = o.t/o.d; this.p.setXYZ(i,o.x,o.y,o.z); this.f.setXYZW(i,...o.f,Math.min(1,k*9)*(1-k*k)); this.g.setX(i,o.g*(1-k*.5)); });
    this.geo.setDrawRange(0,this.l.length); this.p.needsUpdate = this.f.needsUpdate = this.g.needsUpdate = true;
  }
}
const FARBEN = [[1,.78,.25],[1,.78,.25],[1,.92,.6],[.25,.95,1]];

// ---------- Bekommen und verlieren ----------
const FLUG = 1.2, ABSTAND = .13;      // Sekunden je Münze, Abstand zwischen zweien
const weich = k=>{ k = Math.max(0,Math.min(1,k)); return k*k*(3-2*k); };
const raus = k=>{ k = Math.max(0,Math.min(1,k)); return 1-(1-k)**3; };

export class SparkFlug {
  constructor(){ this.l = []; this.lager = []; this.funkeln = new Funkeln(); this.o = new THREE.Vector3(); }
  /** Zum Vorladen: alles, was später auftaucht */
  muster(){ return [new THREE.Mesh(sparkForm(),sparkStoff()), new THREE.Points(this.funkeln.geo,this.funkeln.obj.material)]; }

  /**
   * Lässt n Sparks aufspringen und in die Figur fliegen (n<0: sie fallen heraus). Gibt die Dauer in Sekunden zurück.
   * ziel: () => Ort der Figur. zaehl(rest): bei jeder Münze, rest = was am Endstand noch fehlt
   * hoechstens: so viele Münzen fliegen, bei mehr Sparks zählt jede für mehrere
   */
  los(szene, ziel, n, zaehl, hoechstens=8){
    const m = Math.abs(n), k = Math.min(hoechstens,m), dreh = Math.random()*6.3; if(!k) return 0; szene.add(this.funkeln.obj);
    for(let i=0;i<k;i++){ const obj = this.lager.pop() || neuerSpark(); obj.scale.setScalar(.001); szene.add(obj);
      this.l.push({ obj, t:-i*ABSTAND, i, k, minus:n<0, ziel, w:dreh+i*2.4, rest:Math.sign(n)*(m-Math.round(m*(i+1)/k)), zaehl, start:null }); }
    return FLUG+(k-1)*ABSTAND;
  }
  weg(){ this.l.forEach(x=>this._zurueck(x)); this.l = []; this.funkeln.l = []; this.funkeln.update(0); this.funkeln.obj.removeFromParent(); }
  _zurueck(x){ x.obj.removeFromParent(); this.lager.push(x.obj); }

  update(dt, kamera){
    this.funkeln.obj.material.uniforms.hoehe.value = innerHeight*Math.min(2,devicePixelRatio)/2;
    this.l = this.l.filter(x=>{
      const vor = x.t; x.t += dt; if(x.t<0) return true;
      const k = x.t/FLUG, p = x.ziel(), m = x.obj, gr = x.k>1 ? .56 : .92;
      if(x.minus){      // aus der Figur heraus, im Bogen zur Seite und weg
        if(!x.start){ x.start = p.clone(); x.zaehl?.(x.rest); }
        const r = raus(k)*2.9; m.position.set(x.start.x+Math.cos(x.w)*r, x.start.y+1.6+k*7.4-k*k*7.2, x.start.z+Math.sin(x.w)*r);
        m.rotation.set(Math.sin(x.t*5+x.i)*.7, x.t*8+x.i, 0); m.scale.setScalar(Math.max(.001,gr*Math.min(1,k*8)*(1-weich((k-.72)/.28))));
      } else {          // hochspringen, sich zur Kamera drehen, kurz stehen, in die Figur sausen
        const auf = raus(k/.42), ab = weich((k-.7)/.3), s = x.k>1 ? 1.15 : 0;
        m.position.set(p.x+Math.cos(x.w)*s*auf*(1-ab), p.y+1.5+auf*(2.35+(x.k>1 ? (x.i%3)*.35 : 0))-ab*(2.5+(x.i%3)*.3), p.z+Math.sin(x.w)*s*auf*(1-ab));
        m.lookAt(kamera.position); m.rotateY((1-raus(k/.62))*15+ab*7); m.scale.setScalar(Math.max(.001,gr*Math.min(1,k*7)*(1+Math.sin(Math.min(1,Math.max(0,(k-.36)/.2))*Math.PI)*.16)*(1-ab*.75)));
        if(vor<FLUG*.44 && x.t>=FLUG*.44) this.funkeln.streu(m.position, x.k>1 ? 7 : 22, x.k>1 ? 3 : 5);
      }
      if(k<1) return true;
      if(!x.minus){ this.funkeln.streu(this.o.copy(p).setY(p.y+1.3), x.k>1 ? 5 : 12, 2.6, .36); x.zaehl?.(x.rest); }
      this._zurueck(x); return false;
    });
    this.funkeln.update(dt);
  }
}
