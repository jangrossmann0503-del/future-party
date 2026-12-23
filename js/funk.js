// Zweiter Weg, auf dem sich Mitspieler finden, falls der PeerJS-Server ausfällt.
// Gebraucht wird ein Vermittler nur für die ersten Sekunden: Gast und Host tauschen darüber aus, wie sie sich
// erreichen, danach läuft alles direkt zwischen ihnen (WebRTC). Als Briefkasten dienen öffentliche MQTT-Server,
// mehrere zugleich. Dort liest jeder mit, deshalb ist alles mit dem Party-Code verschlüsselt.
// FunkPeer hat dieselben Ereignisse wie peerjs.Peer: open, connection, error; Verbindungen: open, data, close.

const SERVER = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const ICE = { iceServers:[
  { urls:'stun:stun.l.google.com:19302' },
  { urls:['turn:eu-0.turn.peerjs.com:3478','turn:us-0.turn.peerjs.com:3478'], username:'peerjs', credential:'peerjsp' },
] };
const LEBEN = 120;                       // Sekunden, nach denen der Server eine stille Verbindung trennt
const SUCHZEIT = 2500;                   // so lange wird höchstens nach eigenen Adressen gesucht (ms)
const enc = new TextEncoder(), dec = new TextDecoder();

/** ?funk=ws://localhost:9001 nimmt einen eigenen Server (zum Testen), ?funk=aus schaltet den Weg ab. */
function server(){
  const q = new URLSearchParams(location.search), f = q.get('funk');
  if(f==='aus' || (!f && q.get('peerhost'))) return [];
  return f ? f.split(',') : SERVER;
}
export const zufallsId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b=>b.toString(16).padStart(2,'0')).join('');

class Ereignisse {
  constructor(){ this._h = {}; }
  on(n, f){ (this._h[n] ||= []).push(f); return this; }
  emit(n, ...a){ (this._h[n]||[]).slice().forEach(f=>f(...a)); }
}

// ---------- MQTT 3.1.1, nur was hier gebraucht wird (Zustellung ohne Quittung) ----------
function paket(typ, ...teile){
  const len = teile.reduce((s,t)=>s+t.length, 0), kopf = [typ];
  let n = len; do { let b = n%128; n = (n/128)|0; if(n) b |= 128; kopf.push(b); } while(n);
  const out = new Uint8Array(kopf.length+len); out.set(kopf);
  let o = kopf.length; for(const t of teile){ out.set(t, o); o += t.length; }
  return out;
}
const text = s => { const b = enc.encode(s), o = new Uint8Array(b.length+2); o[0] = b.length>>8; o[1] = b.length&255; o.set(b, 2); return o; };

class Briefkasten {
  /** onPost(Uint8Array) bei jeder Nachricht an thema, onBereit() bei jeder fertigen Anmeldung */
  constructor(url, thema, onPost, onBereit){ Object.assign(this, { url, thema, onPost, onBereit, bereit:false, zu:false, warte:1000 }); this._auf(); }
  _auf(){
    if(this.zu) return;
    let ws; try{ ws = new WebSocket(this.url, 'mqtt'); }catch(e){ return; }
    this.ws = ws; ws.binaryType = 'arraybuffer'; let rest = new Uint8Array(0);
    const frist = setTimeout(()=>{ if(!this.bereit) ws.close(); }, 12000);
    ws.onopen = ()=>ws.send(paket(0x10, text('MQTT'), [4, 2, LEBEN>>8, LEBEN&255], text('fp'+zufallsId())));
    ws.onmessage = e=>{
      const neu = new Uint8Array(e.data), b = new Uint8Array(rest.length+neu.length); b.set(rest); b.set(neu, rest.length);
      let i = 0;
      while(i < b.length){
        let len = 0, m = 1, j = i+1, c;
        do { if(j>=b.length){ rest = b.slice(i); return; } c = b[j++]; len += (c&127)*m; m *= 128; } while(c&128);
        if(j+len > b.length) break;
        this._lies(b[i], b.subarray(j, j+len)); i = j+len;
      }
      rest = b.slice(i);
    };
    ws.onclose = ()=>{ clearTimeout(frist); clearInterval(this.puls); this.bereit = false; if(!this.zu){ setTimeout(()=>this._auf(), this.warte); this.warte = Math.min(30000, this.warte*2); } };
  }
  _lies(typ, b){
    if((typ>>4)===2){ if(b[1]===0) this.ws.send(paket(0x82, [0,1], text(this.thema), [0])); else this.ws.close(); }
    else if((typ>>4)===9){ if(b[2]===0x80) return this.ws.close(); this.bereit = true; this.warte = 1000; clearInterval(this.puls); this.puls = setInterval(()=>{ try{ this.ws.send(paket(0xC0)); }catch(e){} }, 30000); this.onBereit(); }
    else if((typ>>4)===3){ const t = (b[0]<<8)|b[1]; this.onPost(b.slice(2+t+((typ&6) ? 2 : 0))); }
  }
  sende(thema, daten){ if(this.bereit) try{ this.ws.send(paket(0x30, text(thema), daten)); }catch(e){} }
  schliesse(){ this.zu = true; clearInterval(this.puls); try{ this.ws?.close(); }catch(e){} }
}

// ---------- Direkte Verbindung zu einem Mitspieler ----------
class FunkVerbindung extends Ereignisse {
  constructor(peer, onEnde){
    super(); this.peer = peer; this.open = false; this._aus = false; this._onEnde = onEnde;
    this.pc = new RTCPeerConnection(ICE);
    this.pc.onconnectionstatechange = ()=>{ if(['failed','closed'].includes(this.pc.connectionState)) this.close(); };
  }
  kanal(k){
    this.k = k;
    k.onopen = ()=>{ this.open = true; this.emit('open'); };
    k.onmessage = e=>{ let m; try{ m = JSON.parse(e.data); }catch(x){ return; } this.emit('data', m); };
    k.onclose = ()=>this.close();
  }
  async adressen(){
    if(this.pc.iceGatheringState!=='complete') await new Promise(r=>{ setTimeout(r, SUCHZEIT); this.pc.addEventListener('icegatheringstatechange', ()=>{ if(this.pc.iceGatheringState==='complete') r(); }); });
    return { type:this.pc.localDescription.type, sdp:this.pc.localDescription.sdp };
  }
  send(m){ if(this.k?.readyState==='open') this.k.send(JSON.stringify(m)); }
  close(){
    if(this._aus) return; this._aus = true; const war = this.open; this.open = false;
    try{ this.k?.close(); }catch(e){} try{ this.pc.close(); }catch(e){}
    this._onEnde?.(); if(war) this.emit('close');
  }
}

/** code: Party-Code. host: true wartet auf Gäste, false sucht den Host. */
export class FunkPeer extends Ereignisse {
  static get moeglich(){ return !!(server().length && self.crypto?.subtle && self.RTCPeerConnection); }
  constructor(code, host){
    super(); this.code = code; this.host = host; this.id = 'f'+zufallsId(); this.zu = false;
    this.kaesten = []; this.gaeste = new Map(); this._start().catch(e=>this.emit('error', e));
  }
  async _start(){
    const roh = await crypto.subtle.importKey('raw', enc.encode(this.code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name:'PBKDF2', hash:'SHA-256', salt:enc.encode('future-party-1'), iterations:150000 }, roh, 512));
    this.schluessel = await crypto.subtle.importKey('raw', bits.slice(0,32), 'AES-GCM', false, ['encrypt','decrypt']);
    this.ort = 'futureparty/1/' + Array.from(bits.slice(32,48), b=>b.toString(16).padStart(2,'0')).join('') + '/';
    if(this.zu) return;
    let offen = false;
    this.kaesten = server().map(u=>new Briefkasten(u, this.ort+(this.host ? 'host' : this.id), d=>this._post(d), ()=>{ if(!offen){ offen = true; this.emit('open'); } this._ruf?.(); }));
  }
  async _sende(an, m){
    const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name:'AES-GCM', iv }, this.schluessel, enc.encode(JSON.stringify(m))));
    const d = new Uint8Array(12+c.length); d.set(iv); d.set(c, 12);
    this.kaesten.forEach(k=>k.sende(this.ort+an, d));
  }
  async _post(d){
    let m; try{ m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name:'AES-GCM', iv:d.slice(0,12) }, this.schluessel, d.slice(12)))); }catch(e){ return; }
    if(this.zu || !m || typeof m!=='object') return;
    if(this.host) return this._anruf(m).catch(e=>console.warn('Funk:', e?.message));
    if(m.antwort && this.conn && !this._da){ this._da = true; this.conn.pc.setRemoteDescription(m.antwort).catch(e=>{ console.warn('Funk:', e?.message); }); }
  }
  /** Host: Ein Gast meldet sich. Er ruft mehrmals und über mehrere Server, geantwortet wird immer mit derselben Verbindung. */
  async _anruf(m){
    if(typeof m.von!=='string' || !/^f[0-9a-f]{20}$/.test(m.von) || !m.ruf) return;
    let g = this.gaeste.get(m.von);
    if(!g){
      if(this.gaeste.size>=40) return;
      const c = new FunkVerbindung(m.von, ()=>setTimeout(()=>this.gaeste.delete(m.von), 20000));
      g = { c }; this.gaeste.set(m.von, g);
      setTimeout(()=>{ if(!c.open) c.close(); }, 30000);
      c.pc.ondatachannel = e=>{ c.kanal(e.channel); this.emit('connection', c); };
      g.antwort = (async()=>{ await c.pc.setRemoteDescription(m.ruf); await c.pc.setLocalDescription(await c.pc.createAnswer()); return c.adressen(); })();
    }
    const antwort = await g.antwort; if(!this.zu && !g.c._aus) await this._sende(m.von, { antwort });
  }
  /** Gast: Verbindung zum Host aufbauen. Erst nach „open“ aufrufen. */
  connect(){
    const c = this.conn = new FunkVerbindung('host', ()=>clearInterval(this._takt));
    c.kanal(c.pc.createDataChannel('party', { ordered:true }));
    (async()=>{
      await c.pc.setLocalDescription(await c.pc.createOffer()); const ruf = await c.adressen();
      this._ruf = ()=>{ if(!this._da && !this.zu) this._sende('host', { von:this.id, ruf }); };
      this._ruf(); this._takt = setInterval(this._ruf, 2500);
    })().catch(e=>c.emit('error', e));
    return c;
  }
  /** Der Gast braucht den Briefkasten nicht mehr, sobald er verbunden ist. */
  auflegen(){ clearInterval(this._takt); this.kaesten.forEach(k=>k.schliesse()); this.kaesten = []; }
  destroy(){ if(this.zu) return; this.zu = true; this.auflegen(); this.gaeste.forEach(g=>g.c.close()); this.conn?.close(); }
}
