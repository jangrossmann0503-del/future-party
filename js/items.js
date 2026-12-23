// Items: was es gibt, wer was in der Tasche hat und was beim Einsetzen passiert. Gekauft wird in js/laeden.js, die Bilder stehen in js/karte/feldbilder.js.
// Neues Item: Eintrag in ITEMS, Zeichnung in ITEMBILDER und hier eine Methode mit derselben Kennung. Sie bekommt die Figur und gibt zurück:
// true (benutzt), 'nein' (doch nicht, Item bleibt in der Tasche) oder false (Zug abgebrochen).
import * as THREE from 'three';
import { itemBild } from './karte/feldbilder.js';
import { bildVon, FELDER } from './karte/felder.js';
import { rakete } from './karte/laden.js';
import { wurfArt } from './wuerfel.js';
import { sparks } from './spark.js';

/** preis in Sparks. welt: in welchem Laden es das gibt (0 Canyon, 2 Gruselwald) */
export const ITEMS = {
  wunschwuerfel:{ name:'Wunschwürfel',  preis:10, welt:[0,2], farbe:'#ffb52e', text:'Du suchst dir aus, welche Zahl du würfelst.' },
  stiefel:      { name:'Turbo-Stiefel', preis:6,  welt:[0],   farbe:'#ff6a3d', text:'Du läufst doppelt so weit, wie du würfelst.' },
  lasso:        { name:'Tauschlasso',   preis:8,  welt:[0],   farbe:'#e0a050', text:'Du tauschst den Platz mit einem Mitspieler.' },
  rakete:       { name:'Core-Rakete',   preis:15, welt:[0],   farbe:'#7a8cff', text:'Sie fliegt dich bis 5 Felder vor den Power Core.' },
  schild:       { name:'Schutzschild',  preis:5,  welt:[2],   farbe:'#4fd8ff', text:'Er hält den nächsten Verlust von dir ab.' },
  fluch:        { name:'Krötenfluch',   preis:4,  welt:[2],   farbe:'#7ddc4a', text:'Der nächste Wurf eines Mitspielers zählt nur halb.' },
  hand:         { name:'Geisterhand',   preis:5,  welt:[2],   farbe:'#6fe8c0', text:'Sie klaut einem Mitspieler 3 bis 8 Sparks.' },
};
export const TASCHE = 3;             // so viele Items passen in die Tasche
const VOR_CORE = 5;                  // so viele Felder vor dem Power Core landet die Rakete
const $ = id=>document.getElementById(id);
const { sin, PI, min, max, random, ceil } = Math;
const glatt = k=>{ k = max(0,min(1,k)); return k*k*(3-2*k); };
const zufall = l=>l[(random()*l.length)|0];
const GRUEN = [[.45,1,.3],[.75,1,.4],[.5,.25,.9]], FEUER = [[1,.5,.1],[1,.8,.3],[1,.25,.08]], GEIST = [[.5,1,.85],[.85,1,1],[.4,.7,1]], GOLD = [[1,.78,.25],[1,.92,.6]];
const v = new THREE.Vector3(), OBEN = new THREE.Vector3(0,1,0);

export class Items {
  constructor(spiel){
    this.g = spiel; this.bilder = {};
    this.leiste = document.createElement('div'); this.leiste.id = 'tasche'; $('boardMsg').querySelector('.wurf-reihe').after(this.leiste);
    spiel.vorZug.push(ch=>this.vorZug(ch));
  }
  get E(){ return this.g.ereignisse; }
  get klang(){ return this.g.buehne.klang; }
  tasche(ch){ return ch.items ??= []; }
  voll(ch){ return this.tasche(ch).length>=TASCHE; }

  // ---------- Tasche ----------
  gib(ch, id){ if(this.voll(ch) || !ITEMS[id]) return false; this.tasche(ch).push(id); this.zeige(ch, this.tasche(ch).length-1); return true; }
  _nimm(ch, id){ const i = this.tasche(ch).indexOf(id); if(i>=0) ch.items.splice(i,1); this.zeige(ch); }
  /** Knöpfe unter „Würfeln“ und kleine Bilder in der Spielerliste. neu: Platz, der gerade dazugekommen ist */
  zeige(ch, neu=-1){
    const l = this.tasche(ch), zeile = ch.zeile?.geld?.parentElement;
    if(zeile){ let s = zeile.querySelector('.taschenitems'); if(!s){ s = document.createElement('span'); s.className = 'taschenitems'; ch.zeile.geld.before(s); } s.innerHTML = ''; l.forEach(id=>{ const i = document.createElement('img'); i.src = itemBild(id); i.alt = i.title = ITEMS[id].name; s.append(i); }); }
    if(!ch.m.isMe) return;
    this.leiste.innerHTML = ''; this.leiste.classList.toggle('leer', !l.length);
    const p = document.createElement('p'); p.textContent = l.length ? ch.itemWeg ? 'Pro Zug geht nur ein Item.' : 'Vor dem Würfeln ein Item einsetzen:' : ''; this.leiste.append(p);
    if(!l.length) return; const r = document.createElement('div'); this.leiste.append(r);
    l.forEach((id,i)=>{ const A = ITEMS[id], warum = this.warumNicht(ch,id), b = document.createElement('button'), m = document.createElement('img'), t = document.createElement('span'); b.type = 'button'; b.style.setProperty('--f',A.farbe); b.title = warum || A.text; m.src = itemBild(id); m.alt = ''; t.textContent = A.name; b.append(m,t); b.disabled = !!warum; b.classList.toggle('neu',i===neu); b.addEventListener('click',()=>this.benutze(id)); r.append(b); });
  }
  /** Kleine Bilder am Namensschild für Stiefel und Fluch */
  _marke(ch, id, an){ const alt = ch.tag.querySelector('.marke-'+id); if(an && !alt){ const i = document.createElement('img'); i.className = 'marke marke-'+id; i.src = itemBild(id); i.alt = ITEMS[id].name; ch.tag.append(i); } else if(!an) alt?.remove(); }

  /** Warum ein Item gerade nicht geht; '' = es geht */
  warumNicht(ch, id){
    const andere = this.g.chars.filter(c=>c!==ch);
    if(ch.itemWeg) return 'Du hast in diesem Zug schon ein Item eingesetzt.';
    if(id==='schild' && ch.schild) return 'Du hast schon einen Schutzschild.';
    if(id==='wunschwuerfel' && ch.vorgabe || id==='stiefel' && ch.turbo) return 'Das wirkt schon.';
    if(id==='rakete') { const c = this.core(); if(c==null) return 'Gerade liegt kein Power Core auf der Map.'; if(!this._landeplatz(ch)) return 'Du bist schon ganz nah am Power Core.'; }
    if(id==='lasso' && !andere.some(c=>c.feld!==ch.feld)) return 'Alle stehen auf deinem Feld.';
    if(id==='hand' && !andere.some(c=>c.muenzen>0)) return 'Keiner hat Sparks.';
    if(id==='fluch' && !andere.some(c=>!c.fluch)) return 'Alle sind schon verflucht.';
    return '';
  }

  // ---------- Einsetzen ----------
  /** Du setzt ein Item ein (Knopf unter „Würfeln“). Danach würfelst du ganz normal. */
  async benutze(id){
    const g = this.g, ch = g.chars.find(c=>c.m.isMe); if(!ch || g.imZug || !g.active || g.mode!=='free' || g.runden && !g.runden.meinZug || !this.tasche(ch).includes(id) || this.warumNicht(ch,id)) return;
    const lauf = g.imZug = {}; $('boardHud').classList.add('zug'); g.umschau.knopf();
    try{ await this._setzeEin(ch, id); }
    finally { if(g.imZug===lauf){ this.E._aufraeumen(); g.imZug = null; $('boardHud').classList.remove('zug'); g._standort(ch); this.zeige(ch); } }
  }
  async _setzeEin(ch, id, plan){ const r = await this[id](ch, plan); if(r===true) this._weg(ch, id); return r; }
  /** Ab hier gilt das Item als benutzt */
  _weg(ch, id){ if(ch.itemWeg===id) return; ch.itemWeg = id; this._nimm(ch, id); }

  /** Läuft zu Beginn jedes Zugs: Bots setzen vielleicht etwas ein */
  async vorZug(ch){
    ch.itemWeg = null; const g = this.g, p = ch.m.isMe || g.imZug ? null : this.plan(ch);
    if(p){
      const lauf = g.imZug = {}; $('boardHud').classList.add('zug');
      try{ if(await g.laeufer.warte(.5)) await this._setzeEin(ch, p.id, p); }
      finally { if(g.imZug===lauf){ this.E._aufraeumen(); g.imZug = null; $('boardHud').classList.remove('zug'); g.zeige('mine'); } }
    }
    ch.itemWeg = null; this.zeige(ch);
  }
  /** So weit läuft die Figur wirklich: Stiefel verdoppeln, der Fluch halbiert. 0 bei Abbruch */
  async schritte(ch, n){
    if(!ch.turbo && !ch.fluch) return n;
    const id = ch.turbo && ch.fluch ? null : ch.turbo ? 'stiefel' : 'fluch', weit = id==='stiefel' ? n*2 : id ? ceil(n/2) : n;
    ch.turbo = ch.fluch = false; this._marke(ch,'stiefel',false); this._marke(ch,'fluch',false); this.klang.ton(id==='fluch' ? 300 : 600,.5,.4,'triangle',0,id==='fluch' ? .5 : 2);
    this.E._funken(ch, 26, id==='fluch' ? GRUEN : FEUER);
    const text = id==='stiefel' ? `Aus ${n} werden ${weit} Felder!` : id ? `Aus ${n} ${weit===1 ? 'wird nur 1 Feld' : `werden nur ${weit} Felder`}.` : 'Stiefel und Fluch heben sich auf.';
    const r = await this._hinweis(ch, id ?? 'stiefel', text, 1.3); this.E.blickAuf = null; return r ? weit : 0;
  }

  _karte(ch, id, text){ return this.E._karte(ch, null, { titel:ITEMS[id].name, text, bild:itemBild(id) }); }
  async _hinweis(ch, id, text, s=1.4){ this._karte(ch, id, text); const r = await this.E.warte(s); this.E._karteWeg(); return r; }
  /** Frage auf der Karte. l wie bei Ereignisse.waehle, dazu „Zurück“. Bots nehmen wert. Ergebnis: Wert, 'nein' oder null bei Abbruch */
  async _frage(ch, id, text, l, wert){
    this.E._schau(ch,14); const ich = ch.m.isMe; if(ich) l = [...l,{ text:'Zurück', farbe:'#8a93c8', wert:'nein' }];
    return this.E.waehle(ch, null, text, l, { titel:ITEMS[id].name, bild:itemBild(id), bot:wert, art:id==='wunschwuerfel' ? 'zahlen' : '' });
  }
  _gegner(ch, wer=()=>true, klein=c=>this.E._wo(c.feld)){ return this.g.chars.filter(c=>c!==ch && wer(c)).map(c=>({ text:c.m.name, klein:klein(c), farbe:c.m.color, wert:c })); }
  /** Bild des Items über der Figur: springt heraus und dreht sich */
  _zeichen(id){
    const B = this.bilder[id] ??= (()=>{ const c = document.createElement('canvas'); c.width = c.height = 256; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const i = new Image(); i.onload = ()=>{ c.getContext('2d').drawImage(i,0,0,256,256); t.needsUpdate = true; }; i.src = itemBild(id); return new THREE.SpriteMaterial({ map:t, transparent:true, depthWrite:false }); })();
    const s = new THREE.Sprite(B); s.scale.setScalar(.01); s.renderOrder = 7; return this.E._ding(s);
  }
  async _heraus(ch, id, farben){
    const s = this._zeichen(id), p = this.E._ort(ch); this.klang.ergebnis(5); this.E._ring(p.clone(), ITEMS[id].farbe, 3.2);
    const r = await this.E.fahre(.7, k=>{ s.position.set(p.x,p.y+1.4+glatt(k)*1.9,p.z); s.scale.setScalar(.01+1.7*glatt(k)*(1+sin(k*PI)*.35)); }); if(!r) return null;
    this.E.funkeln.streu(s.position, 18, 4, .5, farben); return s;
  }

  // ---------- Was die Items machen ----------
  async wunschwuerfel(ch, plan){
    const { anzahl, seiten } = wurfArt(this.g.rules.dice), von = anzahl, bis = anzahl*seiten, l = [];
    const f = this.g.board.spaces, jetzt = f[ch.feld], weiter = jetzt.next.filter(i=>i!==ch.vorher), frei = weiter.length===1 && !ch.turbo && !ch.fluch;      // ohne Gabelung weiß man schon, wo man landet
    for(let n=von;n<=bis;n++){ const z = frei ? this.g.laeufer._landung(ch.feld, weiter[0], n) : null; l.push({ text:''+n, klein:z ? FELDER[z.type]?.name ?? '' : '', bild:z && FELDER[z.type] ? bildVon(z) : null, farbe:ITEMS.wunschwuerfel.farbe, wert:n }); }
    const n = await this._frage(ch,'wunschwuerfel','Welche Zahl willst du würfeln?', l, plan?.zahl); if(!n) return false; if(n==='nein') return n;
    this._weg(ch,'wunschwuerfel');
    let werte = [n]; if(anzahl===2){ let a = ceil(n/2); if(n%2===0 && a<6 && a>1) a++; werte = [a,n-a]; }      // ein Pasch nur, wenn es nicht anders geht
    ch.vorgabe = { werte };
    if(!await this._heraus(ch,'wunschwuerfel',GOLD)) return false; ch.c.cheer(); return await this._hinweis(ch,'wunschwuerfel',`Der nächste Wurf wird eine ${n}.`,1);
  }
  async _ja(ch, id){ if(!ch.m.isMe){ this._karte(ch,id,ITEMS[id].text); this.E._schau(ch,14); const r = await this.E.warte(1.1); this.E._karteWeg(); return r || null; } return this._frage(ch, id, ITEMS[id].text, [{ text:'Einsetzen', farbe:ITEMS[id].farbe, wert:true }]); }
  async stiefel(ch){
    const j = await this._ja(ch,'stiefel'); if(j!==true) return j || false; this._weg(ch,'stiefel');
    ch.turbo = true; this._marke(ch,'stiefel',true); if(!await this._heraus(ch,'stiefel',FEUER)) return false; this.klang.zisch(500,.6,.6,1,0,4); this.E._funken(ch,30,FEUER); ch.c.cheer(); return this.E.warte(.5);
  }
  async schild(ch){ const j = await this._ja(ch,'schild'); if(j!==true) return j || false; this._weg(ch,'schild'); return this.E.gibSchild(ch); }
  async lasso(ch, plan){
    const z = await this._frage(ch,'lasso','Mit wem willst du tauschen?', this._gegner(ch,c=>c.feld!==ch.feld), plan?.ziel); if(!z) return false; if(z==='nein') return z;
    this._weg(ch,'lasso'); return !!await this.E.tausch(ch, null, z);
  }
  /** Das Bild des Items fliegt von einer Figur zur anderen */
  async _flieg(s, von, nach, farben){
    const a = s.position.clone(), b = this.E._ort(nach).setY(nach.c.root.position.y+3.3), weit = a.distanceTo(b); this.E.blickAuf = ()=>v.copy(s.position).setY(s.position.y-1.5); this.E._weite(17,.55); this.klang.zisch(500,1.1,.4,1.6,0,2);
    const r = await this.E.fahre(.8+weit*.015, k=>{ s.position.lerpVectors(a,b,glatt(k)).y += sin(k*PI)*min(14,weit*.3); if(random()<.5) this.E.funkeln.streu(s.position,1,1.2,.5,farben); }); if(r) this.E._schau(nach,14); return r;
  }
  async fluch(ch, plan){
    const z = await this._frage(ch,'fluch','Wen willst du verfluchen?', this._gegner(ch,c=>!c.fluch), plan?.ziel); if(!z) return false; if(z==='nein') return z;
    this._weg(ch,'fluch'); const s = await this._heraus(ch,'fluch',GRUEN); if(!s || !await this._flieg(s,ch,z,GRUEN)) return false;
    const p = this.E._ort(z); if(!await this.E.fahre(.4, k=>{ s.position.y = p.y+3.3-glatt(k)*2.2; s.scale.setScalar(1.7*(1-k)+.01); })) return false;
    if(z.schild) return this.E._schutz(z);
    this.klang.ton(170,.3,.6,'sawtooth',0,.7); this.klang.ton(150,.35,.6,'sawtooth',.28,.7); this.E._funken(z,40,GRUEN); this.E._ring(p,'#7ddc4a',4); z.fluch = true; this._marke(z,'fluch',true); z.c.wave();
    return this._hinweis(z,'fluch',z.m.isMe ? 'Quak! Dein nächster Wurf zählt nur halb.' : `Quak! Der nächste Wurf von ${z.m.name} zählt nur halb.`,1.6);
  }
  async hand(ch, plan){
    const z = await this._frage(ch,'hand','Wem willst du Sparks klauen?', this._gegner(ch,c=>c.muenzen>0,c=>sparks(c.muenzen)), plan?.ziel); if(!z) return false; if(z==='nein') return z;
    this._weg(ch,'hand'); const s = await this._heraus(ch,'hand',GEIST); if(!s || !await this._flieg(s,ch,z,GEIST)) return false;
    const y = s.position.y; if(!await this.E.fahre(.45, k=>{ s.position.y = y-sin(k*PI)*1.6; })) return false;
    if(z.schild) return this.E._schutz(z);
    const n = min(z.muenzen, 3+(random()*6|0)); if(!await this.g.laeufer.muenze(z,-n)) return false;
    if(!await this._flieg(s,z,ch,GOLD)) return false; if(!await this.E.fahre(.3, k=>{ s.scale.setScalar(1.7*(1-k)+.01); })) return false;
    this._karte(ch,'hand',`${sparks(n)} von ${z.m.name} geklaut!`); const r = await this.g.laeufer.muenze(ch,n); this.E._karteWeg(); return r;
  }
  async rakete(ch){
    const j = await this._ja(ch,'rakete'); if(j!==true) return j || false; const ziel = this._landeplatz(ch); if(!ziel) return 'nein'; this._weg(ch,'rakete');
    const E = this.E, L = this.g.laeufer, p = E._ort(ch), q = L.platz(ch, ziel.id, p), R = E._ding(rakete()), dir = new THREE.Vector3(), stand = p.clone().setY(p.y+.75); R.scale.setScalar(1.25); R.position.copy(stand);
    const sitz = ()=>ch.c.root.position.copy(R.position).addScaledVector(dir.set(0,1,0),.12);
    this.klang.anlauf(1.1); if(!await E.fahre(.5, k=>{ R.scale.setScalar(max(.01,1.25*glatt(k))); ch.c.root.position.y = p.y+glatt(k)*.9; })) return false;
    if(!await E.fahre(.9, k=>{ R.position.set(stand.x+sin(k*70)*.04*k,stand.y,stand.z); E.funkeln.streu(v.copy(stand).setY(p.y+.1),2,3,.6,FEUER); })) return false;
    const weit = p.distanceTo(q), hoch = 12+weit*.12, kurve = new THREE.CatmullRomCurve3([stand, stand.clone().lerp(q,.08).setY(p.y+hoch*.7), stand.clone().lerp(q,.5).setY(max(p.y,q.y)+hoch), q.clone().lerp(p,.08).setY(q.y+hoch*.65), q.clone().setY(q.y+.75)]);
    this.klang.knall(); this.klang.zisch(300,2.6,.8,.8,0,2.4); E._ring(p.clone(),'#ff9a3d',5); E.blickAuf = ()=>R.position; E._weite(23,.5);
    if(!await E.fahre(2.6+weit*.008, k=>{ const e = glatt(k); kurve.getPoint(e,R.position); kurve.getTangent(e,dir); if(k>.82) dir.lerp(OBEN,(k-.82)/.18).normalize(); if(dir.lengthSq()>.01) R.quaternion.setFromUnitVectors(OBEN,dir); E.funkeln.streu(v.copy(R.position).addScaledVector(dir,-.9),2,1.6,.8,FEUER); ch.richtung = Math.atan2(q.x-p.x,q.z-p.z); sitz(); ch.c.root.position.y += .3; })) return false;
    L.setze(ch, ziel.id, ziel.vorher); ch.richtung = null; E._ring(q.clone(),'#ff9a3d',4); E._schau(ch,15); this.klang.klack(1);
    const oben = ch.c.root.position.clone(); if(!await E.fahre(.4, k=>{ ch.c.root.position.lerpVectors(oben,q,k).y += sin(k*PI)*.8; R.scale.setScalar(max(.01,1.25*(1-k))); })) return false;
    ch.c.root.position.copy(q); ch.c.cheer(); return this._hinweis(ch,'rakete',`Noch ${VOR_CORE} Felder bis zum Power Core!`,1.3);
  }

  // ---------- Power Core ----------
  /** Feldnummer des Power Cores, der gerade auf der Map liegt, sonst null */
  core(){ return this.g.cores.aktiv?.feld.id ?? null; }
  corePreis(){ return this.g.cores.preis; }
  /** Schritte von jedem Feld bis zum Ziel (über alle Wege, ohne Umdrehen zu beachten) */
  _weiten(ziel){ const f = this.g.board.spaces, d = Array(f.length).fill(Infinity), l = [ziel]; d[ziel] = 0; for(const i of l) for(const n of f[i].next) if(d[n]===Infinity){ d[n] = d[i]+1; l.push(n); } return d; }
  _landeplatz(ch){
    const c = this.core(); if(c==null) return null; const d = this._weiten(c), f = this.g.board.spaces; if(d[ch.feld]<=VOR_CORE+1) return null;
    const l = f.filter(x=>d[x.id]===VOR_CORE && x.type!=='kompass' && x.next.some(n=>d[n]>VOR_CORE)); if(!l.length) return null;
    const ruhig = l.filter(x=>x.type!=='minus' && x.type!=='lava'), z = zufall(ruhig.length ? ruhig : l); return { id:z.id, vorher:z.next.find(n=>d[n]>VOR_CORE) };
  }

  // ---------- Bots ----------
  /** Was der Bot jetzt einsetzt: { id, zahl | ziel } oder null */
  plan(ch){
    const da = this.tasche(ch).filter(id=>!this.warumNicht(ch,id)); if(!da.length) return null;
    const hat = id=>da.includes(id), wahr = p=>random()<p*({ easy:.6, normal:.85, hard:1, pro:1 }[this.g.rules.difficulty] ?? .85), voll = this.voll(ch);
    const c = this.core(), reich = ch.muenzen>=this.corePreis(), weit = c==null ? null : this._weiten(c), d = c==null ? null : this.g.wegweiser.vonFigur(ch,c), andere = this.g.chars.filter(x=>x!==ch), { anzahl, seiten } = wurfArt(this.g.rules.dice);
    if(c!=null && reich){      // Der Core ist bezahlbar: so schnell wie möglich hin
      if(hat('rakete') && wahr(1)) return { id:'rakete' };
      if(hat('wunschwuerfel') && d>=anzahl && d<=anzahl*seiten && wahr(1)) return { id:'wunschwuerfel', zahl:d };
      const nah = andere.filter(x=>x.feld!==ch.feld && weit[x.feld]<d-6).sort((a,b)=>weit[a.feld]-weit[b.feld])[0]; if(hat('lasso') && nah && wahr(.9)) return { id:'lasso', ziel:nah };
      if(hat('stiefel') && d>5 && wahr(.9)) return { id:'stiefel' };
    }
    if(hat('hand')){ const z = [...andere].filter(x=>!x.schild).sort((a,b)=>b.muenzen-a.muenzen)[0]; if(z?.muenzen>=5 && wahr(.75)) return { id:'hand', ziel:z }; }
    if(hat('schild') && wahr(.6)) return { id:'schild' };
    if(hat('fluch')){ const z = c==null ? zufall(andere.filter(x=>!x.fluch)) : andere.filter(x=>!x.fluch).sort((a,b)=>weit[a.feld]-weit[b.feld])[0]; if(z && wahr(.6)) return { id:'fluch', ziel:z }; }
    if(hat('wunschwuerfel') && voll && wahr(.6)){      // Tasche voll: auf das beste Feld in Reichweite
      const w = this.g.board.spaces[ch.feld].next.filter(i=>i!==ch.vorher), l = []; if(w.length===1) for(let n=anzahl;n<=anzahl*seiten;n++){ const z = this.g.laeufer._landung(ch.feld,w[0],n); if(z) l.push([{ bonus:6, wunsch:6, geist:5, mine:5, spiel:4, welt:4, plus:3, minus:-3, lava:-4 }[z.type] ?? 1, n]); }
      return { id:'wunschwuerfel', zahl:l.sort((a,b)=>b[0]-a[0])[0]?.[1] ?? anzahl*seiten };
    }
    if(hat('stiefel') && voll && wahr(.6)) return { id:'stiefel' };
    return null;
  }
  /** Was der Bot im Laden der Welt kaufen will (Kennung) oder null */
  wunsch(ch, welt){
    if(this.voll(ch)) return null; const core = this.core()!=null, preis = this.corePreis(), geld = ch.muenzen>=preis ? ch.muenzen-preis : core && ch.muenzen>=preis*.7 ? 4 : ch.muenzen*.6;      // für den Power Core sparen
    const wert = { wunschwuerfel:core ? 4 : 2, rakete:core && ch.muenzen-ITEMS.rakete.preis>=this.corePreis() ? 9 : 0, stiefel:2, lasso:1.5, schild:ch.schild || this.tasche(ch).includes('schild') ? 0 : 3, fluch:2, hand:3 };
    const l = Object.keys(ITEMS).filter(id=>ITEMS[id].welt.includes(welt) && ITEMS[id].preis<=geld && wert[id]>0 && !this.tasche(ch).includes(id)); if(!l.length || random()<.15) return null;
    let s = random()*l.reduce((a,id)=>a+wert[id],0); return l.find(id=>(s -= wert[id])<=0) ?? l[0];
  }
  /** Zum Vorladen (siehe game.zeigeAlles) */
  muster(){ const r = rakete(); r.scale.setScalar(.01); const l = Object.keys(ITEMS).map(id=>{ const s = this._zeichen(id); s.removeFromParent(); return s; }); return [r, ...l]; }
}
