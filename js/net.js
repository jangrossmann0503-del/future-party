// Multiplayer per Party-Code. Läuft Peer-to-Peer (WebRTC). Gefunden wird man auf zwei Wegen zugleich,
// über PeerJS und über funk.js; es reicht, wenn einer davon geht:
// Der Host erstellt die Party, alle anderen verbinden sich mit ihm. Kein eigener Server nötig.
// Der Host ist die einzige Quelle der Wahrheit: Er vergibt Plätze und schickt die Liste an alle.

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PREFIX = 'skynest-party-v1-';
export const MAX_PLAYERS = 8;
/** Bei jeder Änderung an js/minigames/ hochzählen: Nur Geräte mit demselben Stand können ein Minispiel gemeinsam rechnen. */
export const SPIELSTAND = 10;
export const COLORS = ['#ffcc33','#3fd0ff','#ff5fa2','#7cff6b','#b18cff','#ff8a3d','#4ef2c8','#ff4d5e'];
import { FunkPeer, zufallsId } from './funk.js';
import { SKINS, SKIN_IDS } from './skins.js';
const cleanSkin = s => SKIN_IDS.has(s) ? s : SKINS[0].id;
const randomSkin = () => SKINS[(Math.random()*SKINS.length)|0].id;
const BOT_NAMES = ['NeoFuchs','Pixelbär','Zappy','Mira','Kobo','Luma','Eulenmann','Blip'];

export function randomCode(){ let s=''; for(let i=0;i<5;i++) s+=ALPHABET[(Math.random()*ALPHABET.length)|0]; return s; }
export function cleanCode(c){ return String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5); }
const cleanName = n => String(n||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,16) || 'Spieler';

function peerOptions(){
  // ?peerhost=localhost:9000 erlaubt einen eigenen PeerJS-Server (zum Testen)
  const ph = new URLSearchParams(location.search).get('peerhost');
  if(!ph) return { debug:0 };
  const [host, port] = ph.split(':');
  return { host, port:+port||443, path:'/', secure: location.protocol==='https:' && host!=='localhost', debug:0 };
}

/**
 * Party-Verbindung.
 * events: onState(members, info), onStart(), onStatus(text), onError(text)
 *   onSpiel(msg, vonId): Nachricht eines laufenden Minispiels, onWeg(id): Mitspieler hat die Party verlassen (nur Host), onNeu(id): jemand ist beigetreten (nur Host)
 * members: [{id, name, color, slot, bot, isMe, host}]
 */
export class Party {
  constructor(events){
    this.ev = events;
    this.peer = null; this.funk = null; this.code = null; this.isHost = false;
    this.conns = new Map();     // Host: peerId -> conn
    this.hostConn = null;       // Client: Verbindung zum Host
    this.members = [];
    this.myId = null; this.myName = 'Spieler'; this.mySkin = SKINS[0].id;
    this.online = false;
  }
  get available(){ return typeof window.peerjs?.Peer === 'function' || FunkPeer.moeglich; }

  _newPeer(id){
    return new Promise((resolve, reject)=>{
      if(typeof window.peerjs?.Peer !== 'function') return reject(new Error('kein PeerJS'));
      const p = id ? new window.peerjs.Peer(id, peerOptions()) : new window.peerjs.Peer(peerOptions());
      const t = setTimeout(()=>{ reject(new Error('timeout')); try{p.destroy();}catch(e){} }, 15000);
      p.on('open', ()=>{ clearTimeout(t); resolve(p); });
      p.on('error', e=>{ clearTimeout(t); reject(e); });
    });
  }
  _neuerFunk(code, host){
    return new Promise((resolve, reject)=>{
      if(!FunkPeer.moeglich) return reject(new Error('kein Funk'));
      const f = new FunkPeer(code, host);
      const t = setTimeout(()=>{ f.destroy(); reject(new Error('timeout')); }, 15000);
      f.on('open', ()=>{ clearTimeout(t); resolve(f); });
      f.on('error', e=>{ clearTimeout(t); f.destroy(); reject(e); });
    });
  }

  async leave(){
    this._lauf = (this._lauf|0)+1;      // was noch im Aufbau ist, gilt ab jetzt nicht mehr
    try{ this.hostConn?.close(); }catch(e){}
    this.conns.forEach(c=>{ try{c.close();}catch(e){} });
    this.conns.clear(); this.hostConn=null;
    try{ this.peer?.destroy(); }catch(e){}
    try{ this.funk?.destroy(); }catch(e){}
    this.peer=null; this.funk=null; this.code=null; this.isHost=false; this.online=false;
  }

  // ---------- Host ----------
  async host(name, skin){
    await this.leave();
    this.myName = cleanName(name); this.mySkin = cleanSkin(skin);
    this.isHost = true;
    this.members = [];
    if(!this.available) return this._offline('Online-Modus nicht verfügbar – du spielst offline.');
    const lauf = this._lauf, code = randomCode(), gilt = ()=>this._lauf===lauf;
    this.myId = 'host-'+zufallsId();
    // Beide Wege zugleich öffnen. Der erste, der steht, macht die Party auf, der andere kommt später dazu.
    const ueberPeer = this._newPeer(PREFIX+code).then(p=>{
      if(!gilt()){ p.destroy(); return; }
      this.peer = p; let warte = 1000;
      p.on('connection', conn=>this._onClient(conn));
      p.on('open', ()=>{ warte = 1000; });
      p.on('disconnected', ()=>{ if(p.destroyed) return; setTimeout(()=>{ if(!p.destroyed && p.disconnected) try{ p.reconnect(); }catch(e){} }, warte); warte = Math.min(60000, warte*2); });
    });
    const ueberFunk = this._neuerFunk(code, true).then(f=>{
      if(!gilt()){ f.destroy(); return; }
      this.funk = f; f.on('connection', conn=>this._onClient(conn));
    });
    try{ await Promise.any([ueberPeer, ueberFunk]); }
    catch(e){ return gilt() ? this._offline('Gerade keine Verbindung. Ich versuche es gleich noch einmal.') : null; }
    if(!gilt()) return null;
    this.code = code;
    this.online = true;
    this.members = [{ id:this.myId, name:this.myName, skin:this.mySkin, slot:0, bot:false, host:true }];
    this._broadcast();
    return this.code;
  }

  _offline(msg){
    this.online = false; this.code = null; this.isHost = true;
    this.myId = 'local';
    this.members = [{ id:'local', name:this.myName, skin:this.mySkin, slot:0, bot:false, host:true }];
    this.ev.onStatus?.(msg);
    this._emitState();
    return null;
  }

  _freeSlot(){ for(let s=0;s<MAX_PLAYERS;s++) if(!this.members.some(m=>m.slot===s)) return s; return -1; }

  _onClient(conn){
    conn.on('data', msg=>{
      if(!msg || typeof msg!=='object') return;
      if(msg.t==='hello'){
        if(this.members.some(m=>m.id===conn.peer)) return;
        // Ist die Party voll, fliegt zuerst ein Bot raus
        if(this.members.length>=MAX_PLAYERS){
          const bot = [...this.members].reverse().find(m=>m.bot);
          if(bot) this.members = this.members.filter(m=>m!==bot);
          else { conn.send({t:'full'}); setTimeout(()=>conn.close(),300); return; }
        }
        conn.stand = msg.v; this.conns.set(conn.peer, conn);
        this.members.push({ id:conn.peer, name:cleanName(msg.name), skin:cleanSkin(msg.skin), slot:this._freeSlot(), bot:false, host:false });
        this._broadcast(); this.ev.onNeu?.(conn.peer);
      } else if(msg.t==='skin'){
        const m = this.members.find(m=>m.id===conn.peer); if(m){ m.skin=cleanSkin(msg.skin); this._broadcast(); }
      } else if(msg.t==='g'){ if(this.conns.get(conn.peer)===conn && msg.m && typeof msg.m==='object') this.ev.onSpiel?.(msg.m, conn.peer);
      } else if(msg.t==='name'){
        const m = this.members.find(m=>m.id===conn.peer); if(m){ m.name=cleanName(msg.name); this._broadcast(); }
      }
    });
    const drop = ()=>{ if(!this.conns.has(conn.peer)) return; this.conns.delete(conn.peer); this.members=this.members.filter(m=>m.id!==conn.peer); this._broadcast(); this.ev.onWeg?.(conn.peer); };
    conn.on('close', drop); conn.on('error', drop);
  }

  // ---------- Minispiele (Ablauf in main.js, Rechnung in minigames/netz.js) ----------
  /** Host: an alle (oder nur an die Kennungen in an). Gast: an den Host. */
  sende(m, an){
    if(this.isHost) this.conns.forEach((c,id)=>{ if(!an || an.includes(id)) try{ c.send({ t:'g', m }); }catch(e){} });
    else try{ this.hostConn?.send({ t:'g', m }); }catch(e){}
  }
  /** Hat dieser Mitspieler dieselbe Fassung der Minispiele geladen? */
  passt(id){ return id===this.myId || this.conns.get(id)?.stand===SPIELSTAND; }

  addBot(){
    if(!this.isHost || this.members.length>=MAX_PLAYERS) return;
    const used = new Set(this.members.map(m=>m.name));
    const name = BOT_NAMES.find(n=>!used.has(n)) || 'Bot';
    this.members.push({ id:'bot-'+Math.random().toString(36).slice(2,8), name, skin:randomSkin(), slot:this._freeSlot(), bot:true, host:false });
    this._broadcast();
  }
  removeBot(){
    if(!this.isHost) return;
    const bot = [...this.members].reverse().find(m=>m.bot);
    if(bot){ this.members = this.members.filter(m=>m!==bot); this._broadcast(); }
  }
  setName(name){
    this.myName = cleanName(name);
    if(this.isHost){ const me=this.members.find(m=>m.id===this.myId); if(me){ me.name=this.myName; this._broadcast(); } }
    else this.hostConn?.send({t:'name', name:this.myName});
  }
  setSkin(skin){
    this.mySkin = cleanSkin(skin);
    if(this.isHost){ const me=this.members.find(m=>m.id===this.myId); if(me){ me.skin=this.mySkin; this._broadcast(); } }
    else this.hostConn?.send({t:'skin', skin:this.mySkin});
  }
  startGame(rules){
    if(!this.isHost) return;
    this.conns.forEach(c=>{ try{ c.send({t:'start', rules}); }catch(e){} });
    this.ev.onStart?.(rules);
  }
  backToLobby(){
    if(!this.isHost) return;
    this.conns.forEach(c=>{ try{ c.send({t:'lobby'}); }catch(e){} });
    this.ev.onLobby?.();
  }

  _broadcast(){
    const list = this.members.map(({id,name,skin,slot,bot,host})=>({id,name,skin,slot,bot,host}));
    this.conns.forEach(c=>{ try{ c.send({t:'state', members:list, code:this.code}); }catch(e){} });
    this._emitState();
  }

  _emitState(){
    const out = this.members
      .filter(m=>m.slot>=0 && m.slot<MAX_PLAYERS)
      .map(m=>({ ...m, color:COLORS[m.slot], isMe:m.id===this.myId }))
      .sort((a,b)=>a.slot-b.slot);
    this.ev.onState?.(out, { code:this.code, isHost:this.isHost, online:this.online });
  }

  // ---------- Client ----------
  async join(code, name, skin){
    code = cleanCode(code);
    if(code.length!==5) throw new Error('Der Code hat 5 Zeichen.');
    if(!this.available) throw new Error('Online-Modus ist hier nicht verfügbar.');
    await this.leave();
    this.myName = cleanName(name); this.mySkin = cleanSkin(skin);
    const lauf = this._lauf, offen = [];
    const weg = async (mach, verbinde)=>{
      const p = await mach(); offen.push(p);
      if(this._lauf!==lauf){ p.destroy(); throw new Error('abgebrochen'); }
      return new Promise((resolve, reject)=>{
        const conn = verbinde(p), nein = ()=>reject(new Error('nicht gefunden'));
        setTimeout(nein, 15000);
        p.on('error', e=>{ console.warn('Party-Fehler:', e?.type, e?.message); if(e?.type==='peer-unavailable') nein(); });
        conn.on('open', ()=>resolve({ p, conn }));
        conn.on('error', e=>console.warn('Verbindungsfehler:', e?.type, e?.message));
      });
    };
    let da;
    try{
      da = await Promise.any([
        weg(()=>this._newPeer(), p=>p.connect(PREFIX+code, { reliable:true })),
        weg(()=>this._neuerFunk(code, false), f=>f.connect()),
      ]);
    }catch(e){
      offen.forEach(p=>p.destroy());
      throw new Error(offen.length ? 'Party nicht gefunden. Stimmt der Code?' : 'Keine Verbindung zum Party-Server.');
    }
    if(this._lauf!==lauf){ offen.forEach(p=>p.destroy()); throw new Error('Abgebrochen.'); }
    // Der schnellere Weg gewinnt. Der andere wird geschlossen, auch wenn er erst noch aufgeht.
    const { p, conn } = da;
    const raeume = ()=>offen.forEach(q=>{ if(q!==p) q.destroy(); }); raeume(); setTimeout(raeume, 16000);
    if(p instanceof FunkPeer){ this.funk = p; p.auflegen(); } else this.peer = p;
    this.myId = p.id;
    this.hostConn = conn; this.code = code; this.isHost = false; this.online = true;
    conn.on('data', msg=>{
      if(!msg || typeof msg!=='object') return;
      if(msg.t==='state' && Array.isArray(msg.members)){
        this.members = msg.members.slice(0,MAX_PLAYERS).map(m=>({ id:String(m.id), name:cleanName(m.name), skin:cleanSkin(m.skin), slot:Math.max(0,Math.min(7,m.slot|0)), bot:!!m.bot, host:!!m.host }));
        this._emitState();
      } else if(msg.t==='start'){ this.ev.onStart?.(msg.rules); }
      else if(msg.t==='g'){ if(msg.m && typeof msg.m==='object') this.ev.onSpiel?.(msg.m, 'host'); }
      else if(msg.t==='lobby'){ this.ev.onLobby?.(); }
      else if(msg.t==='full'){ this.ev.onError?.('Die Party ist voll.'); }
    });
    conn.on('close', ()=>{ if(this.hostConn===conn){ this.ev.onError?.('Die Verbindung zur Party wurde beendet.'); this.ev.onHostLost?.(); } });
    conn.send({ t:'hello', name:this.myName, skin:this.mySkin, v:SPIELSTAND });
    return code;
  }
}
