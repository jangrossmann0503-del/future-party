// Der Anflug: Sturzflug in die Hochhausschlucht, unter der Brücke durch, durch das Tor, einmal um die Kuppel und senkrecht hinein.
// Die Stadt (stadt.js) baut um diese Flugbahn herum, deshalb liegen die Punkte hier und nicht in game.js.
import * as THREE from 'three';
import { PLATZ as D } from './mass.js';

/** Richtung der Prachtstraße, auf der die Kamera ankommt (Winkel in der Ebene x/z) */
export const ACHSE = -2.42;
const ex = Math.cos(ACHSE), ez = Math.sin(ACHSE);
/** Punkt an der Prachtstraße: r Meter vor der Kuppelmitte, l Meter seitlich, y hoch */
export const strasse = (r,l,y)=>new THREE.Vector3(ex*r-ez*l, y, ez*r+ex*l);
const bogen = (a,r,y)=>new THREE.Vector3(Math.cos(ACHSE+a)*r, y, Math.sin(ACHSE+a)*r);
const V = (x,y,z)=>new THREE.Vector3(x,y,z);

export const TOR = { r:166+D, y:17, radius:19 };        // goldener Ring über der Straße
export const BRUECKE = { r:325+D, y:40 };               // Glasbrücke zwischen zwei Türmen
export const ZEIT = { tor:7.0, sturz:15.0, rein:16.0, ende:17.3 };

/** t Sekunden, pos Kamera, look Blickpunkt, roll Schräglage (rad), fov Bildwinkel */
export const ANFLUG = [
  { t:0,    pos:strasse(650+D,66,176), look:strasse(330+D,-10,84), roll:.10,  fov:46 },
  { t:1.9,  pos:strasse(560+D,34,142), look:strasse(330+D,0,50),   roll:.22,  fov:52 },
  { t:3.3,  pos:strasse(468+D,6,62),   look:strasse(300+D,0,16),   roll:-.10, fov:64 },
  { t:4.3,  pos:strasse(390+D,-5,20),  look:strasse(230+D,2,18),   roll:-.16, fov:72 },
  { t:5.4,  pos:strasse(296+D,6,13),   look:strasse(150+D,0,19),   roll:.14,  fov:74 },
  { t:6.4,  pos:strasse(210+D,1,15),   look:strasse(80,0,24),    roll:.03,  fov:70 },
  { t:ZEIT.tor, pos:strasse(166+D,0,17), look:strasse(20,0,26),  roll:0,    fov:66 },
  { t:8.3,  pos:bogen(.34,158,26),   look:V(0,31,0),           roll:-.20, fov:62 },
  { t:10.2, pos:bogen(1.35,156,42),  look:V(0,26,0),           roll:-.22, fov:58 },
  { t:12.2, pos:bogen(2.55,150,74),  look:V(0,19,0),           roll:-.17, fov:55 },
  { t:13.8, pos:bogen(3.45,112,126),   look:V(0,7,0),            roll:-.08, fov:54 },
  { t:ZEIT.sturz, pos:bogen(3.78,27,146), look:V(0,0,0),       roll:0,    fov:58 },
  { t:ZEIT.rein,  pos:bogen(3.79,8,76),  look:V(0,0,0),      roll:0,    fov:72 },
  { t:16.7, pos:V(4,32,19),          look:V(4,3,-1),           roll:.05,  fov:66 },
  { t:ZEIT.ende, pos:V(12,25,52),    look:V(30,3,33),          roll:.10,  fov:60 },
];
