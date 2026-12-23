// Laufen auf dem Brett: Feld für Feld hüpfen, an Gabelungen den Weg wählen, dazu die Sparks, die eine Figur bekommt oder verliert.
import * as THREE from 'three';
import { AREAS, FELDER } from './board.js';
import { SparkFlug } from './spark.js';
import { feldBild } from './karte/feldbilder.js';
import { bildVon } from './karte/felder.js';

const $ = id=>document.getElementById(id);
const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const HOCH = .3;                 // so hoch steht die Figur über der Feldmitte
const SCHRITT = .44;             // Sekunden je Feld
const KREIS = 4.2;               // auf dem Himmelskompass läuft man außen um die Figur in der Mitte herum

export class Laeufer {
  constructor(spiel){
    this.g = spiel; this.gang = null; this.wahl = null; this.pausen = []; this.sparkFlug = new SparkFlug();
    const f = new THREE.Shape(); [[0,1.05],[.85,.1],[.36,.1],[.36,-.8],[-.36,-.8],[-.36,.1],[-.85,.1]].forEach(([x,y],i)=>i ? f.lineTo(x,y) : f.moveTo(x,y));
    this.pfeilGeo = new THREE.ExtrudeGeometry(f,{ depth:.16, bevelEnabled:true, bevelSize:.07, bevelThickness:.07, bevelSegments:2 }); this.pfeilGeo.rotateX(-Math.PI/2);
    this.pfeilStoff = new THREE.MeshStandardMaterial({ color:'#ffd23f', emissive:'#ff9d00', emissiveIntensity:.25, roughness:.35 });
    this.pfeilHell = new THREE.MeshStandardMaterial({ color:'#fff', emissive:'#ffe48a', emissiveIntensity:.5, roughness:.35 });
    this._bindEingabe();
  }
  get felder(){ return this.g.board.spaces; }

  /** Läuft n Felder, tempo 2 = doppelt so schnell. Gibt true zurück, wenn die Figur angekommen ist, false bei Abbruch. */
  async laufe(ch, n, weg, tempo=1){
    const o = this.g.orbit; this.g.zeige('mine'); this.folge = ch; this.rest = 0; this.seite = 0; this.schnell = tempo; this.standY = ch.c.root.position.y;
    o.wantDist = o.eigenDist ?? 19*(innerWidth<innerHeight ? 1.35 : 1); this._folgeBlick(ch.c.root.position);
    ch.tag.dataset.wurf = n; const neben = [];      // Geklautes fliegt nebenher, am Ende wird darauf gewartet
    for(let rest=n; rest>0; rest--){
      const f = this.felder[ch.feld];
      let ziele = f.next.filter(i=>i!==ch.vorher); if(!ziele.length) ziele = [...f.next];
      let ziel = ziele[0];
      if(ziele.length>1){
        ch.c.run(false); ch.richtung = null; this.rest = 0;
        if(ch.aufKopf && !await this.halt(ch)) return this._ende(ch,false);
        if(weg) ziel = ziele.includes(ziel = await weg(ziele, rest)) ? ziel : ziele[0];
        else if(ch.m.isMe) ziel = await this._frage(ch, ziele, rest);
        else ziel = this.g.runden.botWeg(ch, ziele, rest);
        if(ziel==null || !this.folge) return this._ende(ch,false);
      }
      const opfer = this.g.kopfsprung.opfer(ch, ziel);
      if(opfer.length){ this.schnell = tempo; if(!await this.g.kopfsprung.springe(ch, opfer, ziel, rest===1, neben)) return this._ende(ch,false); ch.aufKopf = rest>1; this.rest = 0; }
      else { if(!await this._schritt(ch, ziel)) return this._ende(ch,false); ch.aufKopf = false; this.setze(ch, ziel, ch.feld); }
      ch.tag.dataset.wurf = rest-1; this.g.buehne.klang.ton(392*2**((n-rest)%8/12*2), .13, .32, 'triangle');
      for(const f of this.g.unterwegs) if(!await f(ch, this.felder[ziel], rest-1)) return this._ende(ch,false);      // Power Core, Laden …: halten die Figur mit halt() an
    }
    if(neben.length && !(await Promise.all(neben)).every(Boolean)) return this._ende(ch,false);
    this._ende(ch,true); if(!(FELDER[this.felder[ch.feld].type]?.sparks<0)) ch.c.cheer();
    return this.warte(.75);
  }
  /** Trägt ein, dass die Figur jetzt auf Feld id gehört und von Feld vorher kam (−1: egal). Bewegt sie nicht. */
  setze(ch, id, vorher){
    const neu = this.felder[id]; ch.vorher = vorher; ch.feld = id;
    if(neu.area>=0 && neu.area!==ch.welt){ ch.welt = neu.area; ch.zeile.where.textContent = AREAS[neu.area].short; ch.zeile.where.style.color = AREAS[neu.area].color; if(ch.m.isMe) this.g.buehne.vorbereiten(ch.welt, this.g.rules.dice); }
  }
  /** Unterwegs stehen bleiben, z. B. am Power Core oder am Laden. Danach läuft die Figur von selbst weiter */
  async halt(ch){ ch.c.run(false); ch.richtung = null; this.rest = 0; return ch.aufKopf ? this.g.kopfsprung.runter(ch) : true; }
  /** Ein einzelner Sprung an einen beliebigen Ort */
  sprung(ch, ziel, dauer, hoch){
    const a = ch.c.root.position.clone(); ch.c.run(true,1.5); this._folgeBlick(ziel);
    return new Promise(ok=>{ this.gang = { ch, teile:[{ a, b:ziel.clone(), dauer:dauer/(this.schnell||1), hoch }], t:0, ok }; });
  }
  _ende(ch, da){ ch.aufKopf = false; ch.c.run(false); ch.richtung = null; delete ch.tag.dataset.wurf; this.folge = null; return da; }

  /** Kamerablick auf einen Punkt: weg vom Wahrzeichen der Welt, damit kein Haus im Weg steht, und so, dass kein Berg davor liegt */
  blick(p, pitch, dist, nurHoch=false, bisher=0){
    const A = AREAS.find(a=>a.sx*p.x>3 && a.sz*p.z>3), m = A ? V(A.sx*37,0,A.sz*37) : V(), yaw0 = Math.atan2(p.x-m.x, p.z-m.z);
    const frei = (y,n)=>{ for(let s=3;s<=dist+1;s+=1.6){ const q = Math.cos(n)*s; if(this.g.board.heightAt(p.x+Math.sin(y)*q, p.z+Math.cos(y)*q) > p.y+1+Math.sin(n)*s-.7) return false; } return true; };
    for(const n of [pitch, pitch+.2, pitch+.4]) for(const d of nurHoch ? [bisher,0,.35,-.35] : [0,.35,-.35,.7,-.7,1.1,-1.1]) if(frei(yaw0+d,n)) return { yaw:yaw0+d, pitch:n, seite:d };
    return { yaw:yaw0, pitch:Math.min(1.35,pitch+.65), seite:0 };
  }
  _folgeBlick(ziel){ const o = this.g.orbit; if(o.eigen) return; const b = this.blick(ziel, .72, o.wantDist, true, this.seite); this.seite = b.seite; o.wantPitch = b.pitch; o.wantYaw = o.yaw+Math.atan2(Math.sin(b.yaw-o.yaw),Math.cos(b.yaw-o.yaw)); }

  /** Platz auf einem Feld; stehen dort schon andere, rückt die Figur zur Seite */
  platz(ch, id, von){
    const f = this.felder[id], p = f.pos.clone(); p.y += HOCH;
    if(f.type==='kompass'){ const w = Math.atan2(von.x,von.z); return p.add(V(Math.sin(w)*KREIS,0,Math.cos(w)*KREIS)); }
    if(f.type==='start'){ const pad = this.g.board.pads.find(q=>q.space===f), frei = pad.spots.findIndex(s=>!this.g.chars.some(c=>c!==ch && c.c.root.position.distanceTo(s.pos)<.5)); return pad.spots[Math.max(0,frei)].pos.clone(); }
    const da = this.g.chars.filter(c=>c!==ch && c.feld===id).length;
    if(da){ const w = da*2.4; p.x += Math.sin(w)*.95; p.z += Math.cos(w)*.95; }
    return p;
  }
  _schritt(ch, id){
    const von = ch.c.root.position.clone(), jetzt = this.felder[ch.feld], ziel = this.platz(ch, id, von), teile = [];
    if(jetzt.type==='kompass'){      // erst am Rand entlang bis zur richtigen Brücke
      const m = jetzt.pos, a = Math.atan2(von.x-m.x,von.z-m.z), b = Math.atan2(ziel.x-m.x,ziel.z-m.z), d = Math.atan2(Math.sin(b-a),Math.cos(b-a)), n = Math.max(1,Math.ceil(Math.abs(d)/.35));
      for(let i=1,l=von;i<=n;i++){ const w = a+d*i/n, p = V(m.x+Math.sin(w)*KREIS, von.y, m.z+Math.cos(w)*KREIS); teile.push({ a:l, b:p, dauer:l.distanceTo(p)/11+.001, hoch:0 }); l = p; }
    }
    const a = teile.length ? teile[teile.length-1].b : von, l = a.distanceTo(ziel);
    teile.push({ a, b:ziel, dauer:SCHRITT/(this.schnell||1)*Math.max(.8,Math.min(1.35,l/5)), hoch:.85+Math.abs(ziel.y-a.y)*.4 });
    this._folgeBlick(ziel);
    ch.c.run(true, 1.5);
    return new Promise(ok=>{ this.gang = { ch, teile, t:this.rest, ok }; this.rest = 0; });      // angebrochene Zeit mitnehmen, sonst stockt es auf jedem Feld
  }

  // ---------- Weg wählen ----------
  /** Wohin führt dieser Weg? Bis zur nächsten Gabelung vorausschauen. */
  _fuehrt(von, id, welt){
    let vor = von, i = id;
    for(let k=0;k<40;k++){ const f = this.felder[i];
      if(f.type==='kompass') return 'Zum Himmelskompass';
      if(f.area>=0 && f.area!==welt) return 'Nach '+AREAS[f.area].name;
      if(f.next.length!==2) break;
      const n = f.next.find(x=>x!==vor); vor = i; i = n; }
    return 'Weiter: '+AREAS[welt].name;
  }
  /** Feld, auf dem man auf diesem Weg landet; null, wenn vorher noch eine Gabelung kommt */
  _landung(von, id, rest){ let vor = von, i = id; while(--rest>0){ const f = this.felder[i]; if(f.next.length!==2) return null; const n = f.next.find(x=>x!==vor); vor = i; i = n; } return this.felder[i]; }
  _frage(ch, ziele, rest){
    const el = $('wegwahl'), box = el.querySelector('div'), o = this.g.orbit; box.innerHTML = '';
    el.querySelector('p').textContent = `Welcher Weg? Noch ${rest} ${rest===1 ? 'Feld' : 'Felder'}`;
    o.wantPitch = Math.max(o.wantPitch, o.eigen ? .5 : .86); this.g.buehne.klang.ton(660,.14,.3,'triangle');
    return new Promise(ok=>{
      const w = this.wahl = { ok, wege:[] };
      ziele.forEach((id,i)=>{ const f = this.felder[id], von = ch.c.root.position, r = f.pos.clone().sub(von).setY(0).normalize();
        const pfeil = new THREE.Mesh(this.pfeilGeo, this.pfeilStoff); pfeil.rotation.y = Math.atan2(-r.x,-r.z); pfeil.castShadow = true; this.g.scene.add(pfeil);
        const b = document.createElement('button'); b.type = 'button';
        b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 21 12h-5v9H8v-9H3z"/></svg><span></span>';
        const s = b.querySelector('span'), sm = document.createElement('small'), text = this._fuehrt(ch.feld,id,ch.welt); s.append(text, sm, ...this.g.wegHinweise.map(h=>h(ch,id,rest,ziele)).filter(Boolean)); const l = this._landung(ch.feld,id,rest), lf = l ?? f, la = FELDER[lf.type]; sm.textContent = (l ? 'Du landest auf: ' : 'zuerst ')+(la?.name ?? (lf.type==='kompass' ? 'Himmelskompass' : 'Startplatz'));
        const A = AREAS.find(a=>text.endsWith(a.name)); b.style.setProperty('--c', A?.color ?? '#ffd15c'); b.style.setProperty('--f', la?.color ?? '#ffd15c'); { const m = document.createElement('img'); m.alt = ''; m.src = feldBild(la ? bildVon(lf) : lf.type); b.append(m); }
        const weg = { id, pfeil, b, r, von:von.clone(), mitte:V() };
        b.addEventListener('click', ()=>this._waehle(weg)); b.addEventListener('pointerenter', ()=>w.zeig = weg); b.addEventListener('pointerleave', ()=>w.zeig = null);
        box.append(b); w.wege.push(weg); });
      el.classList.remove('hidden');
    });
  }
  _waehle(weg){ const w = this.wahl; if(!w) return; this._wahlWeg(); this.g.buehne.klang.ton(880,.12,.35,'triangle'); w.ok(weg.id); }
  _wahlWeg(){ this.wahl?.wege.forEach(x=>x.pfeil.parent?.remove(x.pfeil)); this.wahl = null; $('wegwahl').classList.add('hidden'); }
  _bindEingabe(){
    const cv = $('scene'); let ab = null;
    const nah = e=>{ let best = null, d = Math.min(90, innerWidth*.12); this.wahl?.wege.forEach(w=>{ const l = Math.hypot(w.mitte.x-e.clientX, w.mitte.y-e.clientY); if(w.vorn && l<d){ d = l; best = w; } }); return best; };
    cv.addEventListener('pointerdown', e=>{ ab = [e.clientX,e.clientY]; });
    cv.addEventListener('pointermove', e=>{ if(this.wahl){ this.wahl.zeig = nah(e); cv.style.cursor = this.wahl.zeig ? 'pointer' : ''; } else if(cv.style.cursor) cv.style.cursor = ''; });
    cv.addEventListener('pointerup', e=>{ if(!this.wahl || !ab || Math.hypot(e.clientX-ab[0],e.clientY-ab[1])>9) return; const w = nah(e); if(w) this._waehle(w); });      // Ziehen dreht nur die Kamera
    addEventListener('keydown', e=>{ const w = this.wahl?.wege[+e.key-1]; if(w && !document.querySelector('.panel:not(.hidden)')) this._waehle(w); });
  }

  // ---------- Sparks ----------
  /** Gibt einer Figur n Sparks (n<0: nimmt sie weg, nie unter 0) und zeigt es. still: ohne Ton und mit weniger Münzen, wenn mehrere gleichzeitig etwas bekommen. false bei Abbruch */
  async muenze(ch, n=1, still=false){
    const neu = Math.max(0, ch.muenzen+n), d = neu-ch.muenzen, klang = still ? { ton(){} } : this.g.buehne.klang; ch.muenzen = neu;
    if(!still) if(!this.g.ereignisse.blickAuf) this.g.zeige('mine'); if(!d) return this.warte(.2);      // während eines Ereignisses führt das Ereignis die Kamera
    ch.tag.dataset.spark = (d>0 ? '+' : '−')+Math.abs(d); ch.tag.classList.toggle('minus', d<0);
    let i = 0; if(d>0) klang.ton(740,.16,.3,'triangle',0,1.5); else klang.ton(330,.4,.4,'triangle',0,.5);
    const dauer = this.sparkFlug.los(this.g.scene, ()=>ch.c.root.position, d, rest=>{ this._stand(ch, neu-rest, true);
      const h = 2**(Math.min(12,i++*2)/12); if(d>0){ klang.ton(988*h,.09,.42,'square'); klang.ton(1319*h,.38,.38,'square',.08); } else klang.ton(520/h,.12,.3,'square',0,.7); }, still ? 4 : 8);
    if(!await this.warte(dauer+.4)) return false;
    delete ch.tag.dataset.spark; return true;
  }
  /** Schreibt den Stand in Spielerliste und Rundenanzeige */
  _stand(ch, n=ch.muenzen, blink=false){
    const l = [ch.zeile?.geld]; if(ch.m===this.g.me) l.push($('hudGeld'));
    l.forEach(e=>{ if(!e) return; e.textContent = n; if(blink){ e.classList.remove('plus'); void e.offsetWidth; e.classList.add('plus'); } });
  }
  /** Wartet in Spielzeit; false bei Abbruch */
  warte(s){ return new Promise(ok=>this.pausen.push({ t:s, ok })); }

  abbruch(){
    const g = this.gang, w = this.wahl, p = this.pausen; this.gang = null; this.pausen = []; this.folge = null;
    if(g){ g.ch.c.root.position.copy(this.platz(g.ch, g.ch.feld, g.teile[0].a)); g.ok(false); }
    this._wahlWeg(); w?.ok(null); p.forEach(x=>x.ok(false));
    this.sparkFlug.weg(); this.g.chars.forEach(ch=>{ delete ch.tag.dataset.spark; this._stand(ch); ch.stauch = null; ch.platt = 0; ch.aufKopf = false; });
  }

  update(t, dt){
    this.g.kopfsprung.update(dt);
    this.pausen = this.pausen.filter(p=>{ p.t -= dt; if(p.t<=0) p.ok(true); return p.t>0; });
    const g = this.gang;
    if(g){
      g.t += dt; let s = g.teile[0];
      while(g.t>=s.dauer && g.teile.length>1){ g.t -= s.dauer; g.teile.shift(); s = g.teile[0]; }
      const k = Math.min(1,g.t/s.dauer), p = g.ch.c.root.position; p.lerpVectors(s.a,s.b,k); if(g.ch===this.folge) this.standY = p.y; p.y += Math.sin(k*Math.PI)*s.hoch;
      g.ch.richtung = Math.atan2(s.b.x-s.a.x, s.b.z-s.a.z);
      if(k===1 && g.teile.length===1){ this.rest = Math.min(.05, g.t-s.dauer); this.gang = null; g.ok(true); }
    }
    if(this.folge) { const p = this.folge.c.root.position; this.g.orbit.wantTarget.set(p.x, this.standY+1, p.z); }      // ohne das Hüpfen, sonst wippt die Kamera mit
    if(this.wahl){ const cam = this.g.kamera, a = V(), b = V();
      for(const w of this.wahl.wege){
        const an = this.wahl.zeig===w; w.pfeil.material = an ? this.pfeilHell : this.pfeilStoff; w.b.classList.toggle('an',an);
        w.pfeil.position.copy(w.von).addScaledVector(w.r, 2.2+Math.sin(t*5)*.22); w.pfeil.position.y += .75; w.pfeil.scale.setScalar(an ? 1.2 : 1);
        a.copy(w.pfeil.position).project(cam); b.copy(w.pfeil.position).add(w.r).project(cam); w.vorn = a.z<1;
        w.mitte.set((a.x+1)/2*innerWidth,(1-a.y)/2*innerHeight,0);
        w.b.querySelector('svg').style.transform = `rotate(${Math.atan2((b.x-a.x)*innerWidth,(b.y-a.y)*innerHeight)}rad)`; } }
    this.sparkFlug.update(dt, this.g.kamera);
  }
}
