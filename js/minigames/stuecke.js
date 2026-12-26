// Weitere Musikstücke für actionmusik.js, kurz aufgeschrieben: Akkordfolge + Motiv. Das Motiv wandert über die Akkorde, dadurch klingt es wie eine Melodie und nicht wie Zufall.
// akkorde: Grundton (Midi) + Art (m Moll, d Dur, 7 Dominante, s sus4). motiv A/B: [16tel, Akkordton 0…6, Länge], abwechselnd gespielt.
const ART = { m:[0,3,7], d:[0,4,7], 7:[0,4,10], s:[0,5,7] };
const TROMMEL = {
  vier:[ ['kick','x...x...x...x...',0], ['clap','....x.......x...',0], ['hat','..x...x...x...x.',0], ['hat','.o.o.o.o.o.o.o.o',0.4], ['rim','x..x..x..x..x.x.',0.6] ],
  bruch:[ ['kick','x..x..x...x..x..',0], ['snare','....x.......x..o',0], ['hat','x.x.x.x.x.x.x.x.',0], ['schelle','.o.o.o.o.o.o.o.o',0.45], ['snare','.............oxo',0.7] ],
  jagd:[ ['kick','x.....x.x.....x.',0], ['snare','....x.......x...',0], ['hat','x.o.x.o.x.o.x.o.',0], ['tomT','..x..x..x..x..x.',0.5], ['snare','............o.xx',0.65] ],
  schleich:[ ['kick','x.........x.....',0], ['rim','....x.......x...',0], ['tick','x...o...x...o...',0], ['hat','..o...o...o...oo',0.3], ['tomT','..........x..x..',0.5] ],
  marsch:[ ['kick','x...x...x...x...',0], ['snare','x.oox.oox.oox.ox',0], ['tomM','........x..x..x.',0.35], ['schelle','x.x.x.x.x.x.x.x.',0.5] ],
  swing:[ ['kick','x.....x.x.......',0], ['clap','....x.......x...',0], ['hat','x..ox..ox..ox..o',0], ['rim','..o...o...o...oo',0.35] ],
};
const BASS = { puls:[[0,0,1.2],[2,0,1.2],[4,0,1.2],[6,0,1.2],[8,0,1.2],[10,0,1.2],[12,0,1.2],[14,7,1.2]], oktav:[[0,0,1],[2,12,1],[4,0,1],[6,12,1],[8,0,1],[10,12,1],[12,0,1],[14,12,1]], funk:[[0,0,1.6],[3,0,1],[6,12,1],[7,7,1],[10,0,1.6],[13,7,1],[14,12,1.2]], lauf:[[0,0,3],[4,7,3],[8,12,3],[12,7,3]], ruhig:[[0,0,6],[8,7,4],[12,0,3]] };
function bau({ bpm, takt, akk, bass='puls', a, b, trommel, lead, akkord, muster='..x..x....x..x..', laut=0.26, swing=0, echo=0.5, mehr=0.2, bassArt='rund', hoch=24 }){
  const T = akk.map(([g,k])=>({ b:g, a:ART[k].map(x=>g+24+x+(g<36 ? 12 : 0)) })), ton = (g,k,i)=>{ const l = ART[k]; return g+hoch+12+l[i%3]+12*Math.floor(i/3)+(g<36 ? 12 : 0); };
  return { bpm, mehr, laut, swing, echo, trommeln:TROMMEL[trommel], takte:T, bass:BASS[bass], bassArt, bassTon:760, akkord:{ art:akkord, muster, ab:0.05, vol:0.022 }, lead:{ art:lead, vol:lead==='glocke' || lead==='zupf' ? 0.06 : 0.042 },
    melodie:akk.map(([g,k],i)=>{ const m = i%4===3 ? b : i%2 ? a.map(([s,t,l])=>[s,t+(i>4 ? 1 : 0),l]).slice(0,Math.max(2,a.length-1)) : a; return m.map(([s,t,l])=>[s,ton(g,k,t),l]); }) };
}
export const MEHR = {
  parkour:bau({ bpm:144, trommel:'bruch', akk:[[40,'m'],[40,'m'],[36,'d'],[38,'d'],[40,'m'],[43,'d'],[36,'d'],[35,'7']], bass:'funk', bassArt:'saege', lead:'twang', akkord:'stich', a:[[0,3,2],[3,4,2],[6,5,2],[8,4,2],[11,3,2],[14,2,1]], b:[[0,5,3],[4,4,3],[8,3,6]] }),
  memory:bau({ bpm:104, trommel:'swing', akk:[[41,'d'],[38,'m'],[43,'m'],[36,'7'],[41,'d'],[45,'7'],[43,'m'],[36,'7']], bass:'lauf', lead:'glocke', akkord:'marimba', swing:0.2, a:[[0,3,2],[2,4,2],[4,5,3],[10,4,2]], b:[[0,4,2],[4,3,2],[8,2,5]] }),
  draht:bau({ bpm:118, trommel:'schleich', akk:[[45,'m'],[45,'m'],[41,'d'],[40,'7'],[45,'m'],[38,'m'],[40,'7'],[40,'7']], bass:'puls', lead:'zupf', akkord:'orgel', a:[[0,3,1],[3,4,1],[6,3,1],[8,5,3]], b:[[0,4,1],[2,3,1],[4,2,1],[8,1,5]] }),
  krone:bau({ bpm:134, trommel:'marsch', akk:[[38,'d'],[43,'d'],[45,'d'],[38,'d'],[35,'m'],[43,'d'],[40,'m'],[45,'7']], bass:'oktav', lead:'blech', akkord:'stich', a:[[0,3,3],[4,3,1],[6,4,2],[8,5,4],[12,4,3]], b:[[0,5,2],[4,6,2],[8,5,6]] }),
  schaetzen:bau({ bpm:112, trommel:'swing', akk:[[36,'d'],[45,'m'],[41,'d'],[43,'7'],[36,'d'],[40,'7'],[41,'d'],[43,'7']], bass:'lauf', lead:'zupf', akkord:'akkordeon', swing:0.24, a:[[0,2,2],[4,3,2],[6,4,2],[10,3,3]], b:[[0,5,1],[2,4,1],[4,3,1],[8,2,4]] }),
  geister:bau({ bpm:108, trommel:'schleich', akk:[[38,'m'],[39,'d'],[38,'m'],[33,'7'],[38,'m'],[34,'d'],[43,'m'],[33,'7']], bass:'ruhig', lead:'glocke', akkord:'streicher', muster:'x...x...x...x...', a:[[0,3,3],[4,5,2],[7,4,2],[10,3,4]], b:[[0,2,2],[3,1,2],[8,0,6]], echo:0.75 }),
  rhythmus:bau({ bpm:128, trommel:'vier', akk:[[45,'m'],[41,'d'],[36,'d'],[43,'d'],[45,'m'],[41,'d'],[43,'d'],[40,'7']], bass:'oktav', bassArt:'saege', lead:'zupf', akkord:'stich', laut:0.34, a:[[0,3,2],[4,4,2],[8,5,2],[12,4,2]], b:[[0,5,2],[4,5,2],[8,6,2],[12,7,3]] }),
  kochen:bau({ bpm:132, trommel:'swing', akk:[[43,'d'],[40,'7'],[45,'7'],[38,'7'],[43,'d'],[48,'d'],[38,'7'],[43,'d']], bass:'lauf', lead:'akkordeon', akkord:'orgel', swing:0.2, muster:'..x...x...x...x.', a:[[0,3,1],[2,4,1],[4,5,2],[8,4,1],[10,3,1],[12,2,3]], b:[[0,5,2],[4,4,2],[8,3,5]] }),
  huckepack:bau({ bpm:148, trommel:'jagd', akk:[[36,'d'],[36,'d'],[41,'d'],[43,'d'],[45,'m'],[41,'d'],[38,'m'],[43,'7']], bass:'lauf', lead:'orgel', akkord:'marimba', swing:0.14, a:[[0,3,1],[2,3,1],[4,4,1],[6,5,2],[10,4,1],[12,3,2]], b:[[0,6,2],[4,5,2],[8,3,4]] }),
  pilot:bau({ bpm:126, trommel:'bruch', akk:[[40,'m'],[36,'d'],[43,'d'],[38,'d'],[40,'m'],[45,'m'],[36,'d'],[35,'7']], bass:'oktav', bassArt:'saege', lead:'horn', akkord:'streicher', a:[[0,3,4],[6,4,2],[8,5,6]], b:[[0,6,4],[6,5,2],[8,4,6]], echo:0.75 }),
  pizza:bau({ bpm:138, trommel:'swing', akk:[[45,'m'],[40,'7'],[40,'7'],[45,'m'],[38,'m'],[45,'m'],[40,'7'],[45,'m']], bass:'lauf', lead:'akkordeon', akkord:'zupf', a:[[0,3,1],[1,4,1],[2,3,1],[4,5,2],[8,5,2],[12,4,2]], b:[[0,4,1],[2,3,1],[4,2,1],[6,1,1],[8,0,5]] }),
  erobern:bau({ bpm:122, trommel:'vier', akk:[[41,'d'],[43,'d'],[40,'m'],[45,'m'],[41,'d'],[43,'d'],[36,'d'],[36,'d']], bass:'funk', lead:'blech', akkord:'stich', a:[[0,3,1],[3,4,1],[6,5,2],[10,4,1],[12,5,3]], b:[[0,6,1],[3,5,1],[6,4,2],[10,3,4]] }),
  unterschied:bau({ bpm:100, trommel:'schleich', akk:[[43,'d'],[36,'d'],[45,'m'],[38,'7'],[43,'d'],[40,'m'],[36,'d'],[38,'7']], bass:'lauf', lead:'marimba', akkord:'orgel', swing:0.2, a:[[0,2,2],[3,3,2],[6,4,2],[10,3,3]], b:[[0,4,2],[4,2,2],[8,1,5]] }),
  rad:bau({ bpm:156, trommel:'vier', akk:[[43,'d'],[38,'d'],[40,'m'],[36,'d'],[43,'d'],[38,'d'],[36,'d'],[38,'7']], bass:'puls', bassArt:'saege', lead:'orgel', akkord:'stich', a:[[0,3,2],[4,4,2],[6,5,2],[8,5,2],[12,4,3]], b:[[0,6,3],[4,5,3],[8,4,3],[12,3,3]] }),
  kanonen:bau({ bpm:130, trommel:'marsch', akk:[[38,'m'],[38,'m'],[34,'d'],[36,'d'],[38,'m'],[43,'m'],[34,'d'],[33,'7']], bass:'puls', bassArt:'saege', lead:'horn', akkord:'streicher', muster:'x..x..x.x..x..x.', a:[[0,3,4],[4,2,2],[6,3,2],[8,5,6]], b:[[0,6,4],[6,5,2],[8,4,6]] }),
  dreibein:bau({ bpm:120, trommel:'swing', akk:[[41,'d'],[46,'d'],[36,'7'],[41,'d'],[38,'m'],[43,'7'],[36,'7'],[41,'d']], bass:'lauf', lead:'blech', akkord:'akkordeon', swing:0.3, a:[[0,2,2],[3,3,1],[4,4,2],[8,3,2],[12,2,2]], b:[[0,5,2],[4,3,2],[8,1,4]] }),
  fussball:bau({ bpm:140, trommel:'marsch', akk:[[36,'d'],[43,'d'],[45,'m'],[41,'d'],[36,'d'],[43,'d'],[41,'d'],[43,'7']], bass:'oktav', lead:'blech', akkord:'orgel', a:[[0,3,3],[4,4,2],[8,5,2],[10,4,2],[12,3,3]], b:[[0,5,4],[6,6,2],[8,5,6]] }),
  duell:bau({ bpm:92, trommel:'schleich', akk:[[40,'m'],[40,'m'],[36,'d'],[35,'7'],[40,'m'],[45,'m'],[35,'7'],[40,'m']], bass:'ruhig', lead:'twang', akkord:'streicher', muster:'x.......x.......', echo:0.75, a:[[0,3,3],[4,5,2],[6,3,2],[10,2,5]], b:[[0,4,3],[4,3,3],[8,0,7]] }),
  hockey:bau({ bpm:136, trommel:'vier', akk:[[42,'m'],[38,'d'],[45,'d'],[40,'d'],[42,'m'],[35,'m'],[38,'d'],[40,'7']], bass:'funk', bassArt:'saege', lead:'zupf', akkord:'stich', a:[[0,3,1],[2,4,1],[4,5,1],[7,4,1],[10,3,2],[14,2,1]], b:[[0,5,2],[3,6,2],[6,5,2],[10,4,4]] }),
  sumo:bau({ bpm:116, trommel:'jagd', akk:[[38,'m'],[41,'d'],[43,'m'],[38,'m'],[46,'d'],[41,'d'],[45,'m'],[38,'m']], bass:'puls', lead:'zupf', akkord:'marimba', a:[[0,3,3],[4,4,1],[6,5,2],[10,4,2],[12,3,3]], b:[[0,5,2],[2,4,2],[4,3,3],[8,0,6]] }),
};
