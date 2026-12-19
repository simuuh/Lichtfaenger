# Lichtfänger – Projektübergabe

Gewaltfreies Doom-artiges Browserspiel für Kinder ab 8. Hauptfigur Laternenkind mit Begleiter Funki (Glühwurm), dunkles Schloss, Geister werden durch Anleuchten zu Freunden. Kein Schiessen, kein Tod, kein Game Over. Alles auf Deutsch (Du-Form, kurze Sätze).

## Dateien (statisch, kein Build, kein Framework)

| Datei | Inhalt |
|---|---|
| `index.html` | Seite mit Menü, Editor, Spiel. Lädt `levels.js`, `sentences.js`, `logic.js`, `render2d.js`, `vendor/three.js`, `render3d.js`, `game.js`. |
| `levels.js` | `LevelTools`: `parse(text)`, `EXAMPLES` (3 Levels), `TEMPLATE`, `THEMES`. Zeichen-Format, Validierung, Lösbarkeits-Solver. |
| `sentences.js` | `SentenceLang`: `compile`, `describe` (Promise), `EXAMPLES`, `TEMPLATE`, `llm` (Hook, derzeit `null`). Übersetzt deutsche Sätze in das Zeichen-Format. |
| `logic.js` | `GameLogic.create(emit)`: Spielzustand und Ablauf ohne DOM und Canvas, läuft in Node. Meldet Text, Ton und Sieg als Ereignisse. |
| `render2d.js` | `Render2D.create(canvas, G)`: Raycaster, Texturen, Sprites, Staub. Liest nur den Zustand `G`. Jeder Renderer liefert `load`, `tick`, `render`. |
| `render3d.js` | `Render3D.create(canvas, G, quality)`: 3D-Grafik mit Three.js. `THEMES` nennt die fertigen Themen (derzeit `keller` und `bibliothek`), alle anderen laufen in 2D. |
| `vendor/three.js` | Three.js 0.187.0 als normales Skript (globale Variable `THREE`). Herkunft und Neubau: `vendor/README.md`. |
| `game.js` | Oberfläche: Menü, Editor, Eingabe, Ton, HUD, Tests-API `window.__lf`. |

Tests: `node --test tests/test_*.js`. `test_browser.js` spielt headless in Chrome oder Edge ohne WebGL (2D-Rückfall): alle Beispiele starten, dann Menü → Editor → Testen → Gewinnen. `test_3d.js` prüft die 3D-Grafik mit Software-WebGL und sucht auf der echten Grafikkarte nach schwarzen Bildern. Anderer Browser: Umgebungsvariable `BROWSER` setzen.

## Level-Format (Zeichen)

`#` Wand, `B` Bücherregal (Wand), `.` Boden, `S` Start, `E` Ausgang, `K` Schlüssel, `D` Tür, `O` Öl, `*` Stern, `1` Flüsterer, `2` Hüpfer, `3` Schüchterner. Optional `Name:` und `Thema:` (keller, bibliothek, spiegelsaal). `parse` liefert Fehler und Warnungen auf Deutsch. Der Solver prüft per BFS und DFS über die Türreihenfolge, ob der Ausgang erreichbar ist (ein Schlüssel pro Tür, wird verbraucht).

## Satz-Sprache

Beispiel:
```
Raum Eingang 6x5.
Raum Bibliothek 8x6 rechts von Eingang.
Gang von Eingang nach Bibliothek.
Tür von Bibliothek nach Turm.
Start in Eingang. Ausgang in Turm.
In Bibliothek: Schlüssel, 2 Regale, ein Flüsterer.
```
Der Compiler baut daraus das Zeichen-Format und läuft durch `LevelTools.parse`. LLM-Anbindung: `SentenceLang.llm = async (text) => satzText` setzen. `describe(text)` ruft dann zuerst das LLM (freie Beschreibung → Sätze) und kompiliert das Ergebnis.

## Spielmechanik

- Laterne: 3 Lichtstufen (Radius, Öffnungswinkel, Ölverbrauch). Öl 0 gibt schwaches Notlicht. Öl wird durch `O` aufgefüllt.
- Geister anleuchten (Kegel plus Sichtlinie) füllt Fortschritt, Sprite wechselt über 6 Farbstufen, bei 100 % Freund mit kurzer Geschichte. Typ 2 (Hüpfer) nur anleuchtbar, wenn er am Boden ist. Typ 3 (Schüchterner) zeigt nur Augen, verrät nach Freundschaft den Ausgang (Kompass).
- Türen: brauchen einen Schlüssel. Funki sagt beim ersten Versuch ohne Schlüssel einen Hinweis.
- Geheimstein: Steht das Kind ohne Schlüssel vor einer Tür und ist auch keiner mehr erreichbar, glitzert in der Nähe ein Wandstein mit Stern. Anleuchten öffnet die Tür. So bleibt niemand stecken.
- Kamera: Schulterblick (Standard) oder Ego (Taste V). Tempo-Stufen (Taste T). Maus: Klick ins Bild sperrt den Zeiger, Ziehen als Rückfall.

## Grafik

320x180 Raycaster, `image-rendering: pixelated`. Texturen prozedural pro Thema (`kellerWalls`, `bibWalls`, `spiegelWalls`, Böden und Decken), Wandvarianten per Zellen-Hash (`wallVar`). Nebel in `shadePx`. Schatten unter Sprites, Geister wackeln und blinzeln, Spiegel schimmern.

## Entscheid: Umstieg auf 3D (Three.js)

Der Raycaster hat Grenzen (gleich hohe Wände, keine echten Schatten, keine Spiegelungen). Ziel ist ein stilisierter 3D-Look (Toon-Shading, wenige Polygone) mit Three.js. Three.js wird lokal mitgeliefert (kein CDN zur Laufzeit).

Vorgehen:
1. ~~Spiellogik von Rendering trennen~~ erledigt: `logic.js`, `render2d.js`, `game.js`. `render3d.js` erledigt für Keller und Bibliothek.
2. `render3d.js`: Level-Builder (ASCII-Raster → Wände, Boden, Decke, Türen, Regale), Laterne als PointLight mit Schatten plus Lichtkegel und Staub, Funki als kleines Licht, Geister als durchscheinende Körper (Lathe-Geometrie), die beim Anleuchten ihre Farbe annehmen und den Raum einfärben.
3. ~~Keller (Fackeln, Steinbögen)~~ und ~~Bibliothek (Regale, Kerzen, Kronleuchter, Mondfenster)~~ erledigt, dann Spiegelsaal mit echten Spiegelungen (CubeCamera oder Reflector) und Kronleuchtern.
4. ~~Qualitätsstufen~~ erledigt (Knopf «Grafik», Taste G): Hoch (feiner Laternenschatten, Bloom), Mittel (gröberer Schatten, kein Bloom), Niedrig (Raycaster). Ohne WebGL läuft automatisch 2D. Ruckelt es, schaltet das Spiel selbst herunter, ausser das Kind hat selbst gewählt (`lf_quality`).
5. Option: Pixel-Look durch Rendern in 320x180 und Hochskalieren mit `image-rendering: pixelated`.

Eine Vorschau (Keller und Spiegelsaal, Three.js r128) wurde im Chat gebaut: Held mit Laterne, Fackeln, Spiegel, Kronleuchter, zwei Geister, die beim Anleuchten bunt werden.

## Offene Aufgaben (Reihenfolge-Vorschlag)

0. **3D-Umstieg** (siehe oben), danach alles Weitere auf Basis von `render3d.js`.
1. **Geister-Designer** (neu, siehe unten). Im 3D-Renderer werden Körper, Hut und Augen austauschbare 3D-Teile.
2. Geistergalerie: Freunde sammeln sich in einer Galerie mit Name und Geschichte.
3. Geheimräume (Zeichen `%` als verschiebbare Wand oder Regal).
4. Weitere Raumlooks pro Thema (Fackeln, Kerzen, Kronleuchter).
5. LLM-Anbindung für freie Levelbeschreibungen.
6. Ton: bessere Effekte und Musik pro Thema.
7. **Geister als kleine Figuren mit eigenem Verhalten** (Wunsch aus dem Spieltest: Sie «sind einfach da» und zu leicht zu finden). Einfache Zustände in `logic.js` statt echter KI, in Node testbar:
   - Zustände: versteckt → neugierig (schaut hervor) → erschrocken (huscht ins nächste Versteck) → zutraulich (bleibt stehen, lässt sich anleuchten) → Freund (läuft ein Stück mit).
   - Verstecke aus der Karte berechnen: Nischen, Sackgassen, hinter Regalen, ausser Sicht. Wege per BFS wie beim Geheimstein (`reachable`).
   - Hinweise: Augen im Dunkeln, Kichern, wackelnde Bücher. Funki hilft nach einer Weile.
   - Charakter pro Typ: Flüsterer neugierig, Hüpfer verspielt, Schüchterner flieht leise.
   - Schwierigkeit steigt pro Level, Level 1 bleibt einfach. Höchstens zweimal fliehen, nie erschrecken, jeder Geist bleibt erreichbar (Test dafür).
   - Passt zum Feld `behavior` im Geister-Designer, darum am besten vor dem Designer bauen.
8. Default-Tempo ggf. auf «Langsam», wenn Kinder noch seekrank werden.

## Geister-Designer (Anforderung)

Ziel: Kinder gestalten eigene Geister und setzen sie in ihre Levels.

**Oberfläche** (neuer Bereich neben dem Level-Editor, Menüpunkt «Geister gestalten»):
- Links Live-Vorschau des Geists (Sprite gross, 6 Farbstufen als Reihe darunter: von grau und ängstlich bis bunt und fröhlich), animiert mit Wackeln und Blinzeln.
- Rechts Bausteine mit grossen Tasten, keine Texteingabe nötig ausser dem Namen:
  - **Körperform:** Tuch (wie Flüsterer), Kugel (wie Hüpfer), Klein und rund (wie Schüchterner), später mehr.
  - **Augen:** gross, klein, müde, funkelnd.
  - **Mund und Nase,** **Hut oder Zubehör:** Krone, Zylinder, Schleife, Brille, Schal.
  - **Lieblingsfarbe** (Zielfarbe der Freundschaft, Palette mit 8 Farben).
  - **Verhalten:** patrouilliert, hüpft, versteckt sich, schläft (nur kurz anleuchten weckt ihn).
  - **Name** (max. 20 Zeichen) und **Geschichte** (1 bis 2 Sätze, wird beim Freundwerden gesprochen).
- Knöpfe: Zufall, Speichern, Löschen, «In Level benutzen».

**Datenmodell** (localStorage `lf_ghosts`, Liste, max. 20):
```json
{ "id": "g1", "name": "Nebelchen", "body": "tuch", "eyes": "gross", "mouth": "laecheln",
  "hat": "krone", "color": [255,122,184], "behavior": "patrouille", "story": "Ich hatte Angst im Dunkeln..." }
```

**Technik:**
- `ghostSprite(type, k, blink)` in `render2d.js` auf Parameter umbauen: `ghostSprite(spec, k, blink)`. Die drei Standard-Geister werden zu vordefinierten Specs (Typ 1, 2, 3 bleiben abwärtskompatibel).
- `GHOST_COL` und die Geschichten pro Typ kommen aus der Spec.
- Level-Format: neue Zeichen `a`–`z` oder Satz «Nebelchen in Turm» referenzieren eigene Geister per Name. Im Zeichen-Format als Kleinbuchstaben a bis z, im Editor mit Legende. Beim Teilen eines Levels werden die benutzten Geister-Specs als Kopfzeile `Geist a: {json}` mitgespeichert.
- Satz-Sprache: «Geist Nebelchen in Turm.» und im Hilfetext aufführen.
- Solver und Validierung: eigene Geister zählen wie Typ 1 (Hindernisse ändern sich nicht).
- Barrierefreiheit: Tastenbedienung, Fokus sichtbar, Farben nie als einzige Information.

**Abnahme:** Kind baut in unter 3 Minuten einen Geist, setzt ihn in ein Level, spielt es, und der Geist wird beim Anleuchten bunt und erzählt seine Geschichte.

## Konventionen

- Keine externen Bibliotheken ausser dem mitgelieferten Three.js, keine Netzwerkzugriffe zur Laufzeit.
- Texte für Kinder: kurz, freundlich, ohne Fachwörter. Fehlermeldungen sagen, was zu tun ist.
- `localStorage` immer in try/catch.
- Nach Änderungen: `node --check` für alle JS-Dateien, beide Node-Tests, Headless-Browser-Flow (Menü → Editor → Test → Gewinnen).
