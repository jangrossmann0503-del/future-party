# Karte „Neustadt“
- `daten-*.js` – fertige Modelle, Bodentexturen und das Feldnetz, automatisch erzeugt (gepackt). Nicht von Hand ändern.
- `mass.js` enthält die Maße (Rand `GR`, Kuppel, Verschiebung der Stadt `PLATZ`) und die Neigung der Brückenfelder; dieselben Zahlen stehen in `karte/basis.py` der Quellen.
- `lader.js` entpackt sie, `stoffe.js` enthält Materialien (Boden, Wasser, Lava, Wind), `umgebung.js` Himmel, Stadtboden, Promenade und Kuppel, `leben.js` alles, was sich bewegt, `partikel.js` Rauch und Funken, `drache.js` der Feuerdrache (Flugrunde, Landung auf dem Basalthorst, Feuer; Größe und Ablauf stehen oben bzw. in `drache()`).
- Vulkan und Drache stammen aus Jans eigenen Modellen („Vulkan-3D.html“, „Feuerdrache 3D.html“), für das Spiel vereinfacht in `karte/berg.py` und `karte/drache.py` der Quellen.
- Feinheit des Vulkans entsteht erst im Spiel: `verfeinere()` in `stoffe.js` vervierfacht die Dreiecke beim Laden, `vulkanfels()` und `magmastoff()` zeichnen Rippen, Risse und Kruste. Bei Grafik „niedrig“ schaltet `fein` das Relief ab. Aschewolke und Auswurf: `leben.js`.
- Quellen: `neustadt-map-quellen.zip` (Python + Blender-Modul `bpy`). Neu bauen: `python karte/gelaende.py <insel>`, `python karte/textur.py <insel>`, dann `python karte/bauen.py [brett|western|lullaby|grusel|vulkan]`; das Ziel steht oben in `bauen.py` (`ZIEL`). Danach `python karte/blick.py`: rechnet für alle Felder die freie Kamerasicht (`blick.js`). Die neueren Orte stehen in `canyon.py` (Kirche, Sheriff, Koppel, Goldwäsche, Postkutsche …) und `glut.py` (Drachentempel, Schmelze, Statue, Kristallkran, Geysire …), ebene Standflächen dafür in `FLACH` (`gelaende.py`). Kleinere Orte wie Riesenrad, Karussell, Tipis oder Hexenhütte stehen in `karte/extra.py`.
- `python karte/pruefen.py <insel>` sucht Überschneidungen (Gebäude, Bewuchs, Felder, Wege, Zugstrecke, Drehkreise). Nach jedem Umbau laufen lassen. Die Zugstrecke steht als `BAHN` in `gelaende.py`.
- Einzeln verteilt liegen die Kartendaten in `karte-daten-1.zip` und `karte-daten-2.zip`, beide werden gebraucht.

## Felder benutzen
Seit der XL-Fassung sind es 160 Felder (vorher 95) mit neuen Nummern.
`game.board.spaces` ist eine Liste aus `{ id, type, pos, next, area }`.
- `type`: eine der Arten aus `FELDER` (`felder.js`: Name, Farbe, Text, Form) oder `start`, `kompass`. Welche Art wo liegt, steht in `VERTEILUNG` (eine Zeile je Zehnerblock, Stelle = Nummer)
- Neue Art: Eintrag in `FELDER`, Bild in `feldbilder.js` (SVG), Platz in `VERTEILUNG`, Methode mit demselben Namen in `js/ereignisse.js`. Art im Spiel wechseln: `feld.type` setzen und `board.zeigeFeld(id, art)`
- `board.helfer`: Lok, Ballon, Geister, Drache, Krater. Über `ruf` (`an` 0 bis 1, `ort`, `dreh`) kommen sie zur Figur und fliegen danach auf ihre Bahn zurück
- `pos`: Oberfläche des Felds (THREE.Vector3), Figuren stehen etwa 0,3 darüber
- `next`: Nummern der Nachbarfelder; Weichen haben drei, der Kompass vier
- `area`: Nummer der Welt in `AREAS`, −1 auf Brücken und Kompass
- Stadt: `stadt.js` baut Hochhäuser, Straßen, Parks, Verkehr und Ringbahn beim Laden aus Zahlen (feste Zufallsfolge, keine Dateien). Fassaden, Boden und Verkehr laufen im Shader. Bei Grafik „niedrig“ fallen Zimmer hinter den Fenstern sowie ein Teil von Bäumen und Verkehr weg.
- Flüssigkeit: `tempo.js`. Geländehöhe zur Laufzeit nur über `board.heightAt` (Tabelle), nie mit Raycaster. Große Netze liegen in Kacheln. Schatten der festen Landschaft sind gemerkt (`festeSchatten`), nur Bewegtes wird je Bild gezeichnet: Wer etwas Festes bewegt, muss es vor `belebe` herausnehmen. Vor dem Aufblenden lädt `aufwaermen()` in main.js alles vor.
- Flugautos: `flieger.js` (Lackierungen, Taxi, Kurier, Lichtspuren), Modell in `flieger-modell.js`, nach Jans „Aero 07“ mit `hauptspiel/flieger/flieger-bau.mjs` verkleinert. Nah an der Kamera steht das feine Modell (höchstens 26), sonst das leichte. Die Bahnen stehen in `stadt.js` (`flug`).
- Metro: `metro.js` (drei Lackierungen, `TEMPO`, Schwebetrasse) fährt nur außerhalb der Map auf der Ringbahn um die Kuppel. Modell in `metro-modell.js`, nach Jans „Metro 09“ mit `hauptspiel/metro/metro-bau.mjs` verkleinert. Höchstens zehn Wagen nah an der Kamera sind fein, der Rest leicht. Auf der Map selbst fährt die Dampflok (`leben.js`).
- Kamerafahrt: Der Anflug steht in `anflug.js` (Zeit, Ort, Blickpunkt, Schräglage, Bildwinkel). Die Stadt hält diese Bahn automatisch frei. Der Rundflug über die vier Welten steht in `game.js` (`buildTimeline`). Klang dazu: `introton.js`, Lautstärke `LAUT`.
- Glaskuppel: `glas.da` in `umgebung.js` lässt sie im Anflug spiegeln (0 beim Spielen), `glas.welle` ist der Lichtring.
- Feine Oberflächen: `relief.js` zeichnet beim Laden sechs nahtlose Kacheln (Fels, Sand, Wiese, Kruste, Laub, Holz) auf der Grafikkarte. `stoffe.js` legt sie auf Gelände (`bodenstoff`, Werte in `FELS`) und Modelle (`farbstoff` mit `haut` und `holz`, Werte in `HAUT`). Ohne neue Bilddateien.
- `fuehrerstand.js`: Führerstand der Dampflok von innen (Kessel, Uhren, Hebel, Feuer). Solange man mitfährt, hängt er an `board.helfer.zug.lok`, deren eigene Teile sind dann ausgeblendet (`_ausKabine` in `js/ereignisse.js` stellt alles zurück). Kamera: `Ereignisse.kamera()`.
- Kamera auf dem Brett: `_grund` in `js/game.js` hält sie immer über dem Boden, `FLACH` in `js/umschauen.js` ist der flachste Blick von außen. `vorher = -1` heißt nicht „am Start“ (gilt auch nach Lok, Taxi, Portal), dafür `_amStart(ch)` benutzen.

## Runden, Power Cores, Kopfsprung
- `js/runden.js`: Zugreihenfolge. Jede Runde ist jeder einmal dran, Bots würfeln und wählen selbst (`botWeg`), am Ende steht der Endstand (erst Power Cores, dann Sparks). `DOPPELT_AB` = ab welchem Anteil der Runden die Spark-Felder doppelt zählen, `EILE` = Tempo beim Knopf „Schneller“.
- `js/powercores.js`: Preis `PREIS`, freie Runden am Anfang `RUHIG`, Pause nach einem Kauf `PAUSE`, Abstände `ABSTAND_FIGUR` und `ABSTAND_CORE`. Es liegt immer nur einer auf dem Brett: `game.cores.aktiv` (`{ welt, feld }` oder null), Preis `game.cores.preis`. Modelle in `powercore-modell.js`, erzeugt aus Jans Vorlage mit `hauptspiel/powercores/powercore-bau.mjs`.
- `js/kopfsprung.js`: Klauen beim Überholen und Landen (`KLAU`). Ein Schild (`ch.schild`) hält den Verlust ab, Teampartner werden nicht beklaut.
- Für neue Dinge auf dem Brett: `game.unterwegs` (Liste aus `async (ch, feld, rest) => true`, nach jedem Schritt, rest 0 = gelandet; `false` = abgebrochen; wer die Figur anhält, ruft vorher `await game.laeufer.halt(ch)`), `game.vorZug` (Liste aus `async ch => {}`, vor jedem Zug), `ch.vorgabe = { werte:[5] }` (nächster Wurf), `game.wegHinweise` (Zusatzzeilen auf den Knöpfen an Weggabelungen), `game.wegweiser.vonFigur(ch, ziel)` (Schritte bis zu einem Feld).

## Shops und Items
- `js/karte/laden.js`: die zwei Gebäude mit Verkäufern. Standort, Feldnummer und Kamerablick stehen in `LAEDEN`. Das Ladenfeld selbst steht in `VERTEILUNG` (Art `laden`). Nach dem Verschieben prüfen, ob ein Laden die Kamera eines Nachbarfelds verdeckt (`blick.js`).
- `js/laeden.js`: Einkaufen beim Vorbeilaufen und Landen, Shop-Fenster, Bots im Laden (`botZiel` = Weg zum Shop).
- `js/items.js`: alle Items mit Preis und Laden in `ITEMS`, Taschengröße `TASCHE`. Neues Item: Eintrag in `ITEMS`, Zeichnung in `ITEMBILDER` (`feldbilder.js`) und eine Methode mit derselben Kennung in `Items`. `plan` = wann Bots es einsetzen, `wunsch` = was sie kaufen. Pro Zug geht ein Item, vor dem Würfeln.
