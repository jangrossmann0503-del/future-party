// Klang zum Anflug: wird wie die Lobbymusik live per Web Audio erzeugt. Drei Abschnitte: anlauf (0–7 s), los (Kuppel), sturz (hinein).
// LAUT ist auf die Sprecherstimme abgestimmt (deutlich leiser als sie). Jan mag keine laute Musik.
const LAUT = .30, T = 60/126;
const hz = m=>440*2**((m-69)/12);

export class Introton {
  constructor(getVolume){ this.getVolume = getVolume; }
  _bus(ctx, dauer){
    const g = ctx.createGain(), k = ctx.createDynamicsCompressor(); k.threshold.value=-14; k.ratio.value=5; g.gain.value = LAUT*this.getVolume(); g.connect(k).connect(ctx.destination);
    if(!this.rausch || this.rausch.sampleRate!==ctx.sampleRate){ const b=this.rausch=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate), d=b.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1; }
    return g;
  }
  /** Einen Abschnitt ab jetzt abspielen. musik=false: nur Windrauschen und Treffer */
  spiele(teil, musik=true, ctx=null, t0=0){
    if(!ctx){ const C=window.AudioContext||window.webkitAudioContext; if(!C) return; ctx=this.ctx ||= new C(); ctx.resume?.().catch(()=>{}); t0=ctx.currentTime+.02; }
    this.stopp(.12); const aus=this._bus(ctx), W=(t,d,f0,f1,l,q=.8)=>{ const s=ctx.createBufferSource(), f=ctx.createBiquadFilter(), g=ctx.createGain(); s.buffer=this.rausch; s.loop=true; f.type='bandpass'; f.Q.value=q; f.frequency.setValueAtTime(f0,t0+t); f.frequency.exponentialRampToValueAtTime(f1,t0+t+d); g.gain.setValueAtTime(.0001,t0+t); g.gain.exponentialRampToValueAtTime(l,t0+t+d*.55); g.gain.exponentialRampToValueAtTime(.0001,t0+t+d); s.connect(f).connect(g).connect(aus); s.start(t0+t); s.stop(t0+t+d+.05); };
    const ton=(t,d,m,l,art='sawtooth',fil=1800,fil2=fil)=>{ const o=ctx.createOscillator(), f=ctx.createBiquadFilter(), g=ctx.createGain(); o.type=art; o.frequency.value=hz(m); f.type='lowpass'; f.frequency.setValueAtTime(fil,t0+t); f.frequency.exponentialRampToValueAtTime(fil2,t0+t+d); g.gain.setValueAtTime(.0001,t0+t); g.gain.linearRampToValueAtTime(l,t0+t+.012); g.gain.exponentialRampToValueAtTime(.0008,t0+t+d); o.connect(f).connect(g).connect(aus); o.start(t0+t); o.stop(t0+t+d+.03); };
    const trommel=(t,l,f=46,d=.34)=>{ const o=ctx.createOscillator(), g=ctx.createGain(); o.frequency.setValueAtTime(f*3.4,t0+t); o.frequency.exponentialRampToValueAtTime(f,t0+t+.07); g.gain.setValueAtTime(l,t0+t); g.gain.exponentialRampToValueAtTime(.0008,t0+t+d); o.connect(g).connect(aus); o.start(t0+t); o.stop(t0+t+d+.03); };
    const zisch=(t,l,d=.05,f=7000)=>W(t,d,f,f*.9,l,1.2), klatsch=(t,l)=>{ W(t,.17,1700,1200,l,.7); };
    const treffer=(t,l=1)=>{ trommel(t,.95*l,34,1.5); W(t,1.5,2600,220,.34*l,.4); if(musik) for(const m of [38,45,50,57,62]) ton(t,1.7,m,.10*l,'sawtooth',3200,300); };
    if(teil==='anlauf'){
      W(0,7,240,5200,.26,1.1); W(2.2,1.9,1400,260,.34,.6); W(4.75,1.0,500,2600,.32,.7); W(6.2,.85,700,6000,.34,.8);
      if(musik){ for(const m of [38,45]) ton(0,6.9,m,.10,'sawtooth',160,2600);
        for(let i=0;i*T<6.6;i++){ const t=i*T; if(i%4===0||i>8) trommel(t,.55+.02*i); if(i>4) zisch(t+T/2,.10); if(i%2===0) ton(t,T*.9,[38,38,41,36][(i>>1)%4],.16,'square',300+i*60); if(i>6) for(const k of [0,.5]) ton(t+k*T,.16,[62,65,69,74][(i*2+k*2)%4],.05,'square',900+i*120); }
        for(let i=0;i<14;i++) klatsch(5.75+i*.078,.05+.018*i); } }
    if(teil==='los'){
      treffer(0);
      if(musik){ const G=[[38,62,65,69],[34,58,62,65],[41,60,65,69],[36,60,64,67]];
        for(let i=0;i*T<7.75;i++){ const t=i*T+.02, b=G[(i>>2)%4], l=i<4?1:.62; if(i) trommel(t,.62*l); if(i%2) klatsch(t,.20*l); zisch(t+T/2,.10*l); zisch(t+T/4,.04*l); zisch(t+T*.75,.04*l);
          for(const [k,v] of [[.5,.16],[.75,.10]]) ton(t+k*T,.17,b[0],v*l,'sawtooth',620); for(let k=0;k<4;k++) ton(t+k*T/4,.15,b[1+(i*4+k)%3]+(k===3?12:0),.042*l,'square',2100);
          if(i%4===0) for(const m of b.slice(1)) ton(t,T*3.6,m,.045*l,'sawtooth',1500,500); } } }
    if(teil==='sturz'){ W(0,1.05,3600,300,.42,.6); W(.15,.9,300,2400,.20,.9); treffer(1.0,.8); if(musik) for(const m of [62,69,74,81]) ton(1.02,1.9,m,.035,'triangle',4000,900); }
    this.an={ ctx, g:aus };
  }
  stopp(d=.3){ const a=this.an; this.an=null; if(!a||a.ctx.length) return; const n=a.ctx.currentTime; a.g.gain.cancelScheduledValues(n); a.g.gain.setValueAtTime(a.g.gain.value,n); a.g.gain.linearRampToValueAtTime(0,n+d); setTimeout(()=>a.g.disconnect(),d*1000+80); }
}
