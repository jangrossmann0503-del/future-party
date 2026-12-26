# Blame Your Friends (Prototyp)

Futuristische 3D-Lobby für das Partyspiel. Reines HTML/JavaScript mit three.js (r187, liegt in `vendor/`).

## Starten
Die Seite muss über einen kleinen Webserver laufen (ES-Module gehen nicht per Doppelklick):

    python -m http.server 8000
    # dann im Browser: http://localhost:8000

## Dateien
- `index.html` – Titelbildschirm, Lobby-Oberfläche, Menüs
- `style.css` – Aussehen der Oberfläche
- `js/main.js` – Renderer, Kamera-Zoom je nach Spielerzahl, Ablauf, Einstellungen
- `js/hall.js` – Planetariums-Halle, Glasfront, Pflanzkübel, 8 Plattformen, Licht
- `js/lobbywelt.js` – Ausblick der Lobby: dieselbe Stadt und Glaskuppel wie am Spielbrett (`js/karte/`). Das Brett darin ist das Bild `bilder/lobby-brett.webp`; nach größeren Änderungen am Brett mit `lobby-brett.mjs` (liegt neben den ZIPs) neu aufnehmen
- `js/city.js` – Stadt der Minispiele: Himmel, Hochhäuser, fliegende Autos, Wolken
- `js/characters.js` – Figuren auf den Plattformen (Bohnen-Bot als Platzhalter, bis der Skin geladen ist)
- `js/skins.js` – Skin-Liste und GLB-Laden mit Animationen (Stehen, Winken, Jubeln, Tanzen …)
- `js/music.js` – Lobby-Soundtrack, wird live per Web Audio erzeugt (keine Audiodatei)
- `js/net.js` – Multiplayer per Party-Code (inkl. Spielstart mit Regeln und „Zurück zur Lobby“)
- `js/rules.js` – Spielregeln vor dem Start (Runden, Würfel, Schwierigkeit, Modus, Start-Sparks …)
- `js/board.js` – das Spielbrett „Neustadt“: vier Inseln, Brücken, Himmelskompass, 160 Felder als Netz (`spaces`), Startplätze
- `js/karte/` – alles, was das Brett braucht: Kartendaten, Materialien, Himmel und Kuppel, Bewegungen, Rauch (siehe `js/karte/LIESMICH.md`)
- `js/game.js` – Intro-Kamerafahrt mit Sprecher, Spieler erscheinen an den Startplätzen, Kamera zum Umsehen
- `js/ereignisse.js` – was die Felder auslösen (Drache, Lok, Flugtaxi, Minispiele …), mit Karte und Auswahl
- `js/karte/felder.js` (Arten, Texte, Farben, Verteilung auf dem Brett) und `js/karte/feldbilder.js` (gezeichnete Bilder der Felder)
- `js/laufen.js` – Figuren laufen Feld für Feld, Wegwahl an Weichen, Sparks bekommen und verlieren
- `js/spark.js` – der Spark (Währung, Mehrzahl Sparks): Münze in 3D, Animation beim Bekommen und Verlieren; `js/spark-modell.js` ist das Modell, `bilder/spark.svg` das kleine Bild
- `js/karte/blick.js` Kamerablick je Feld (ohne Bäume und Häuser vor der Figur), bei Kartenänderung neu berechnen oder Einträge löschen
- `js/wuerfel-effekte.js` – Teller mit Muster je Welt, Stoßwellen, Spiegelbild, Leuchtschweife
- `js/wurf-anzeige.js` – gewürfelte Zahl: Wappen je Welt, Zahlen fliegen aus den Würfeln zusammen, Band darunter (Aussehen in style.css, „Wurf-Anzeige“)
- `js/wuerfel.js` – Würfeln: Wurfteller, Würfel liegen still, Wurf, Ergebnis, Pasch-Feier, Geräusche (`LAUT`)
- `js/wuerfel-modell.js` – die vier Welt-Würfel und der Zehner-Würfel für „Turbo“, im Code gebaut nach Jans Vorlage „Wuerfel-3D.html“
- `js/wuerfel-physik.js` – rechnet den Wurf mit echter Physik voraus, das Ergebnis steht vorher fest
- `js/minigames/index.js` – Liste aller Minispiele (`MINISPIELE`) und der Starter, der sie lädt und wieder aufräumt
- `js/minigames/*.js` – die elf Minispiele, dazu `common.js` (Intro, Podest), `musik.js` (Begleitmusik), `tafel.js` (Punktestand), `neu.js`, `menu.js`, `kamera.js`
- `bilder/minispiele/` – Vorschaubilder für die Auswahl
- `audio/intro/` – Sprecher-Zeilen fürs Intro (ElevenLabs, Stimme „Charlie“, Modell multilingual v2)
- `skins/` – die 16 Neustadt-Figuren als GLB, `skins/thumbs/` die Vorschaubilder für den Skins-Tab

## Multiplayer
- Wer die Seite öffnet, bekommt automatisch eine eigene Party mit 5-stelligem Code (unten links).
- „Link kopieren“ und an Freunde schicken: Der Link enthält `?party=CODE`, damit landen sie direkt in deiner Party.
- Alternativ: „Beitreten / Name“ → Code eintippen. Dort kann man auch seinen Namen ändern.
- Technik: Peer-to-Peer über WebRTC auf zwei Wegen zugleich: über PeerJS (`vendor/peerjs.min.js`) und über öffentliche MQTT-Server (`js/funk.js`, verschlüsselt mit dem Party-Code). Fällt ein Weg aus, geht der andere. Die Server bringen die Browser nur zusammen, die Daten laufen direkt zwischen den Spielern. Der Host (wer die Party erstellt hat) verteilt die Plätze. Verlässt der Host die Seite, endet die Party.
- Zum lokalen Testen mit eigenem Vermittlungsserver: `npx peer --port 9000` und die Seite mit `?peerhost=localhost:9000` öffnen. Ein eigener MQTT-Server geht mit `?funk=ws://localhost:9001`.
- In der Claude-Vorschau (Artifact) läuft nur der Offline-Modus mit Bots, weil dort keine Verbindungen nach außen erlaubt sind.

## Skins
Tab „Skins“ oben in der Mitte: Figur anklicken, fertig. Die Wahl wird gespeichert und an alle in der Party geschickt. Bots bekommen zufällige Skins.

## Musik
Startet beim Betreten der Lobby. In den Einstellungen ein-/ausschaltbar, mit Lautstärkeregler.

## Steuerung
Beliebige Taste/Klick: vom Titel in die Lobby · Esc: Menü · Enter/Leertaste: Spiel starten
„+ Bot / − Bot“ unten links füllt die Party mit Bots auf (nur der Host).

## Spielstart
1. Host drückt „Spiel starten“ → Fenster „Neues Spiel“ mit Runden, Würfel, Schwierigkeit, Spielmodus, Start-Sparks, Ereignisfeldern, Bonussternen, Startvorteil (noch leer) und Intro an/aus.
2. „Los geht's!“ → Countdown bei allen in der Party → Kamerafahrt durch die Stadt in die Glaskuppel, Rundflug über die vier Gebiete mit Sprecher.
3. Gebiete: Goldgräber-Canyon (Western), Lullaby Valley, Gruselwald (Spukschloss), Feuerberg (Vulkan). In der Mitte die Drehscheibe, der Himmelskompass.
4. Spieler 1–4 starten je in einem Gebiet, Spieler 5–8 auf dem zweiten Platz daneben (also 2 pro Gebiet).
5. Würfeln: Knopf oder Leertaste drücken, beim Loslassen fliegt der Würfel. Der Würfel gehört zur Welt, in der man steht (auf Brücken und Kompass die letzte). Danach läuft die Figur so viele Felder, an Weichen und am Start wählt man den Weg. Pasch bringt einen Extra-Spark. Dann löst das Feld aus, auf dem man landet. Dazwischen umschauen wie in den Minispielen (Maus bewegen dreht den Blick, Mausrad geht rein und raus bis in die Ego-Perspektive, Klick ins Bild fängt die Maus, Ziehen geht auch; Handy: ein Finger dreht, zwei Finger zoomen; Code: `js/umschauen.js`), links Knöpfe für das ganze Brett, jede Welt und den Himmelskompass, unten rechts die Legende der Felder. Esc überspringt das Intro bzw. öffnet das Spielmenü.

### Felder
Eine Reihenfolge der Spieler gibt es noch nicht, nur du ziehst. Die Regel „Ereignisfelder“ (wenige/normal/viele) hat noch keine Wirkung.

| Feld | Anzahl | Was passiert |
|---|---|---|
| Plus / Minus | 39 / 20 | 3 Sparks dazu oder weg |
| Minispiel | 24 | zufälliges Minispiel, jedes kommt einmal dran, bevor sich eins wiederholt |
| Bonus-Minispiel | 4 | Minispiel mit doppelten Sparks |
| Weltprüfung | 4 | Minispiel, das zur Welt passt |
| Schub | 12 | 4 Felder weiter |
| Nochmal würfeln, Platztausch, Sternschnuppe, Portal, Flugtaxi | je 4 | Taxi auf den Brückenmitten |
| Goldgräber-Lok, Goldmine (Canyon), Heißluftballon, Regenbogen (Lullaby), Geist, Hexenkessel (Gruselwald), Drachenritt, Vulkanausbruch (Feuerberg) | je 2 | benutzen das echte 3D-Objekt der Welt |
| Weggabelung, Start, Kompass | 16, 4, 1 | nichts |

In der Dampflok sitzt man im Führerstand und wird zum anderen Lokfeld gefahren, mit der Maus schaut man sich um.

Wird man irgendwohin gebracht, löst das neue Feld auch aus, höchstens zwei Ereignisse pro Wurf. Nach einem Ausbruch glühen sechs Felder drei Züge lang (−4 Sparks). Der Schutzschild hält den nächsten Verlust ab. Während ein Ereignis die Kamera führt, ruht das freie Umschauen (`ereignisse.fuehrt`).

Ein ganzer Zug im Code: `await game.zug({ id, werte, sofort, weg })` → `{ werte, summe, pasch, feld, spiel, faktor, rangliste }` (die letzten drei nur nach einem Minispielfeld); `weg` = Funktion, die aus den möglichen Feldnummern eine wählt. Sparks: `await game.laeufer.muenze(figur, anzahl)` (negativ = abziehen, nie unter 0), Stand in `figur.muenzen`.

Nur würfeln: `const wurf = await game.wuerfle({ id, werte, sofort })` → `{ werte:[3,3], summe:6, pasch:true }` oder `null` bei Abbruch. `id` = Spieler (Standard: du), `werte` = festes Ergebnis (z. B. online vom Host). Noch nicht online: Den Wurf sieht nur, wer würfelt.


## Minispiele
Alle elf laufen im Hauptspiel: Hot Potato (`kartoffel`), Reise nach Jerusalem (`jerusalem`), Glass Bridge (`glasbruecke`), Red Light, Green Light (`rotlicht`), Bike Cut (`bikeline`), Guess the Ball (`huetchen`), Buzzer Shot (`buzzershot`), Ice Punch (`eisscholle`), Lava Run (`lavarun`), Treppenlauf (`treppenlauf`), Sniper Run (`sniperrun`).

- Zum Ausprobieren: Tab „Minispiele“ in der Lobby oder Knopf „Minispiele“ auf dem Spielbrett. Pause oben links oder Esc.
- Im Hauptspiel gibt es vor einem Minispiel keine Auswahl mehr: Skin, Spieler und Schwierigkeit kommen aus Lobby und Spielregeln. Die Auswahl (Skin, Spieleranzahl …) steht nur auf den Testseiten.
- Allein in der Party spielen drei Bots mit.
- **Online zusammen spielen:** Sind mehrere Menschen in der Party, startet der Host ein Minispiel aus der Lobby für alle (`starteFuerAlle` in `js/main.js`). Bots spielen nur mit, wenn der Host sie in die Party geholt hat oder wenn jemand mitten im Spiel aussteigt.
- Technik (`js/minigames/netz.js`): Der Host gibt den Takt vor und verschickt nur die Eingaben, jedes Gerät rechnet dasselbe Spiel mit demselben Zufall. Regeln für neue Spiele stehen oben in der Datei. Nach Änderungen an den Minispielen `SPIELSTAND` in `js/net.js` hochzählen, damit niemand mit einer alten Fassung mitrechnet.
- Vom Spielbrett aus läuft ein Minispiel weiterhin nur auf dem eigenen Gerät, andere Menschen übernimmt dort ein Bot.

### Aus dem Code starten
Minispielfelder starten das Spiel von selbst (`game.onMinispiel`). In `js/main.js` gibt es dafür eine Funktion:

    const ranking = await spieleMinispiel('eisscholle', { nochmal:false });
    // ranking: [{ id, name, place, … }], Platz 1 zuerst. null = abgebrochen.

`nochmal:false` nimmt den Knopf „Nochmal“ weg. Danach geht es automatisch aufs Brett zurück. In der Browser-Konsole geht dasselbe mit `__minispiel('eisscholle')`.
Die Kennungen: `kartoffel`, `jerusalem`, `glasbruecke`, `rotlicht`, `bikeline`, `huetchen`, `buzzershot`, `eisscholle`, `lavarun`, `treppenlauf`, `sniperrun`.
Startet das Minispiel vom Brett aus, zahlt `game.auszahlen()` danach die Sparks vom Podest aus (10, 7, 5, sonst 2). Aus der Lobby gestartet ist es nur Anzeige.

### Neues Minispiel hinzufügen
1. Datei nach `js/minigames/` legen. Klasse mit `scene`, `start({ players, difficulty, onFinish, onAgain, onExit })`, `update(dt, camera)`, `stop()`.
2. Beim Podest `again:this.onAgain ? 'Nochmal' : ''` übergeben, sonst steht „Nochmal“ auch auf dem Brett.
3. In `MINISPIELE` (`js/minigames/index.js`) eintragen und ein Bild `bilder/minispiele/<id>.webp` (480×270) dazulegen.
4. Sind die Figuren schwarz: Kulisse unter `ausblenden` eintragen (siehe Bike Cut).

Wird ein Minispiel überarbeitet, reicht es, seine Datei zu ersetzen (Punkt 2 beachten). Die Testseiten (`minispiel.html`, `reise.html`, `bruecke.html`, `rotlicht.html`, `bikeline.html`, `huetchen.html`, `buzzer.html`, `eisscholle.html`, `lavarun.html`, `treppenlauf.html`, `sniperrun.html`) starten ein Spiel einzeln.
