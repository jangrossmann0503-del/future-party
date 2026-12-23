// Echte Wurf-Physik für die Würfel: starre Körper mit runden Ecken fallen auf den Wurfteller, prallen ab und rollen aus.
// Der Wurf wird komplett vorausberechnet und dann abgespielt. So steht das Ergebnis vorher fest (wichtig fürs Online-Spiel)
// und die Bewegung bleibt trotzdem echt: Es wird nur der Aufdruck passend auf den fallenden Körper gedreht.
import * as THREE from 'three';

const TAKT = 1/480, JEDER = 4;             // Rechenschritt; jeder vierte wird aufgezeichnet (120 Bilder pro Sekunde)
const G = 40, PRALL = .42, REIB = .38;
const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);

/** form: { ecken:[Vector3], eckRadius, traegheit, stoss, flaechen:[{ n:Vector3 }] } */
function einWurf(form, starts, radius){
  const K = starts.map(s=>({ p:s.p.clone(), v:s.v.clone(), q:s.q.clone(), w:s.w.clone(), s, bahn:[], still:0 }));
  const toene = [], r = V(), vp = V(), t = V(), j = V(), d = V(), dq = new THREE.Quaternion();
  const n = V(0,1,0);
  let zeit = 0, bild = 0, ruhe = 0;
  while(zeit<4.4){
    for(const k of K){
      k.v.y -= G*TAKT;
      k.p.addScaledVector(k.v, TAKT);
      dq.set(k.w.x*TAKT/2, k.w.y*TAKT/2, k.w.z*TAKT/2, 0).multiply(k.q);
      k.q.set(k.q.x+dq.x, k.q.y+dq.y, k.q.z+dq.z, k.q.w+dq.w).normalize();
      // Ecken gegen den Teller
      let tief = 0;
      if(k.p.y<form.stoss+1) for(const e of form.ecken){
        r.copy(e).applyQuaternion(k.q);
        const h = k.p.y + r.y - form.eckRadius;
        if(h>=0) continue;
        tief = Math.min(tief, h);
        r.y -= form.eckRadius;
        vp.crossVectors(k.w, r).add(k.v);
        if(vp.y>=0) continue;
        const m = a=>1 + d.crossVectors(r,a).lengthSq()/form.traegheit;      // Wirkmasse (Masse 1)
        const jn = -(1 + (vp.y<-1.6 ? PRALL : 0))*vp.y/m(n);
        t.set(vp.x,0,vp.z); const lt = t.length();
        j.set(0,jn,0);
        if(lt>1e-4){ t.divideScalar(lt); j.addScaledVector(t, -Math.min(REIB*jn, lt/m(t))); }
        if(-vp.y>2.2) toene.push({ t:zeit, s:Math.min(1,-vp.y/21), p:k.p.clone() });
        k.v.add(j); k.w.addScaledVector(d.crossVectors(r,j), 1/form.traegheit);
      }
      if(tief<0){ k.p.y -= tief*.35; k.w.multiplyScalar(1-1.5*TAKT); }
      // Rand des Tellers
      const a = Math.hypot(k.p.x,k.p.z), grenze = radius-form.stoss;
      if(a>grenze){ d.set(k.p.x/a,0,k.p.z/a); const vr = k.v.dot(d); if(vr>0){ k.v.addScaledVector(d,-1.5*vr); if(vr>2) toene.push({ t:zeit, s:Math.min(1,vr/18), p:k.p.clone() }); } k.p.addScaledVector(d,(grenze-a)*.2); }
    }
    // Würfel gegen Würfel (als Kugeln, damit sie nie ineinander liegen)
    if(K.length>1){ const [a,b] = K; d.subVectors(b.p,a.p); const l = d.length(), soll = 2*form.stoss;
      if(l<soll){ d.divideScalar(l||1); const vr = vp.subVectors(b.v,a.v).dot(d);
        if(vr<0){ const s = -vr*.72; a.v.addScaledVector(d,-s); b.v.addScaledVector(d,s); if(vr<-1.2) toene.push({ t:zeit, s:Math.min(1,-vr/9), p:a.p.clone().add(b.p).multiplyScalar(.5), paar:true }); }
        a.p.addScaledVector(d,(l-soll)*.02); b.p.addScaledVector(d,(soll-l)*.02); } }
    if(bild%JEDER===0) K.forEach(k=>k.bahn.push([k.p.clone(), k.q.clone()]));
    bild++; zeit += TAKT;
    ruhe = K.every(k=>k.v.lengthSq()<.05 && k.w.lengthSq()<.08) ? ruhe+TAKT : 0;
    if(ruhe>.06) break;
  }
  return { K, zeit, toene, fertig:ruhe>.06 };
}

/** Drehung der Form auf sich selbst, die Fläche a auf Fläche b legt */
function umdrehen(form, a, b){
  const A = form.flaechen[a], B = form.flaechen[b];
  if(form.seiten===6) return new THREE.Quaternion().setFromUnitVectors(A.n, B.n);
  if(A.oben===B.oben) return new THREE.Quaternion().setFromAxisAngle(V(0,0,1), B.winkel-A.winkel);
  const m = (A.winkel+B.winkel)/2;
  return new THREE.Quaternion().setFromAxisAngle(V(Math.cos(m),Math.sin(m),0), Math.PI);
}

const zufall = (a,b)=>a+Math.random()*(b-a);

/**
 * Berechnet einen Wurf mit vorgegebenem Ergebnis.
 * werte: z. B. [3,5]; hand: Startpunkte je Würfel. Ergebnis: { dauer, toene:[{t,s}], lage(i,t,pos,quat) }
 */
export function berechneWurf(form, werte, hand, radius){
  let bester = null;
  const krach = hand.length>1 && Math.random()<.4;      // manchmal fliegen die beiden aufeinander zu und stoßen oben in der Luft zusammen
  for(let versuch=0; versuch<40; versuch++){
    // Jeder Würfel liegt zuerst flach und still auf dem Teller. Beim Abheben wird er gleichmäßig schneller, bis er am Punkt hand
    // mit Tempo v und Drehung w frei fliegt. Ab da rechnet die Physik.
    const starts = werte.map((_,i)=>({
      p:hand[i].clone(),
      v:V(krach ? -Math.sign(hand[i].x)*zufall(1.5,2) : zufall(-1.1,1.1) - hand[i].x*.25, zufall(17,20), zufall(-.8,.8))      /* steil nach oben, fällt dann in die Mitte des Tellers */,
      w:V(zufall(8,15)*(Math.random()<.5 ? -1 : 1), zufall(-6,6), zufall(-8,8)),
    }));
    for(const s of starts){
      s.T = 2*(s.p.y-form.hoehe)/s.v.y; s.achse = s.w.clone().normalize();
      s.liegt = new THREE.Quaternion().setFromAxisAngle(V(0,1,0), zufall(-.45,.45)).multiply(new THREE.Quaternion().setFromUnitVectors(form.flaechen[Math.floor(Math.random()*form.flaechen.length)].n, V(0,1,0)));
      s.q = new THREE.Quaternion().setFromAxisAngle(s.achse, s.w.length()*s.T/2).multiply(s.liegt);
    }
    const w = einWurf(form, starts, radius);
    if(!w.fertig) continue;
    // oben liegende Fläche bestimmen; liegt ein Würfel auf der Kante, neu werfen
    const n = V();
    const flach = w.K.every(k=>{ k.oben = 0; let best = -1; form.flaechen.forEach((f,i)=>{ const y = n.copy(f.n).applyQuaternion(k.q).y; if(y>best){ best = y; k.oben = i; } }); return best>.995; });
    if(!flach) continue;
    const guete = Math.abs(w.zeit-2.3) + Math.max(0, ...w.K.map(k=>Math.hypot(k.p.x,k.p.z)-3.2));      // nicht zu lang und nicht am Rand
    if(!bester || guete<bester.guete) bester = { ...w, guete };
    if(guete<.35 || (versuch>14 && guete<.8)) break;
  }
  if(!bester) return null;
  // Das kaum sichtbare Nachzittern am Ende weglassen, damit das Ergebnis sofort kommt
  let ende = 0;
  for(const k of bester.K){ const [p,q] = k.bahn[k.bahn.length-1]; let i = k.bahn.length-1; while(i>0 && k.bahn[i-1][0].distanceTo(p)<.03 && k.bahn[i-1][1].angleTo(q)<.05) i--; ende = Math.max(ende, i+6); }
  bester.K.forEach(k=>k.bahn.length = Math.min(k.bahn.length, ende));
  const bahnen = bester.K.map((k,i)=>{
    const dreh = k.dreh = umdrehen(form, werte[i]-1, k.oben), n = form.flaechen[k.oben].n.clone().applyQuaternion(k.q);
    const gerade = new THREE.Quaternion().setFromUnitVectors(n, V(0,1,0));      // winzige Restschräge am Ende ausgleichen
    return k.bahn.map(([p,q],b)=>{ const rest = Math.max(0, 1-(k.bahn.length-1-b)/14);
      const g = new THREE.Quaternion().slerp(gerade, rest).multiply(q).multiply(dreh);
      const y = rest ? p.y+(form.hoehe-p.y)*rest : p.y;
      return [p.setY(y), g]; });
  });
  // Geräusche ausdünnen: höchstens alle 45 ms eines, das lautere gewinnt
  const toene = []; bester.toene.forEach(a=>{ const l = toene[toene.length-1]; if(l && a.t-l.t<.045 && !a.paar===!l.paar){ if(a.s>l.s){ l.s = a.s; l.p = a.p; } } else toene.push({ ...a }); });
  return { dauer:(bahnen[0].length-1)*TAKT*JEDER, toene, 
    /** Abheben: u = Sekunden vor dem freien Flug (T = liegt noch, 0 = fliegt) */
    abheben(i, u, pos, quat){ const { s, dreh } = bester.K[i], z = Math.max(0, s.T-Math.max(0,u));
      pos.copy(s.p).addScaledVector(s.v, z*z/(2*s.T)-s.T/2); quat.setFromAxisAngle(s.achse, s.w.length()*z*z/(2*s.T)).multiply(s.liegt).multiply(dreh); },
    lage(i, t, pos, quat){ const b = bahnen[i], f = Math.min(b.length-1, Math.max(0, t/(TAKT*JEDER))), a = Math.floor(f), c = Math.min(b.length-1,a+1);
      pos.lerpVectors(b[a][0], b[c][0], f-a); quat.slerpQuaternions(b[a][1], b[c][1], f-a); } };
}
