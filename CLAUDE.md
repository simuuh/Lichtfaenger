# Lichtfänger

Gewaltfreies Doom-artiges Browserspiel für Kinder ab 8. Das Laternenkind und Funki (Glühwurm) laufen durch ein dunkles Schloss und machen Geister durch Anleuchten zu Freunden. Kein Schiessen, kein Tod, kein Game Over.

Offene Aufgaben: `TODO.md`. Anforderung Geister-Designer: `docs/geister-designer.md`. Grundsätze der Lobby: `docs/lobby.md`.

## Projektstruktur

Statische Seite ohne Build und Framework. `index.html` muss per Doppelklick laufen (`file://`), darum normale Skripte statt ES-Module.

| Datei | Inhalt |
|---|---|
| `index.html` | Lobby mit ihren Seiten, Editor, Spiel. Lädt alle Skripte. |
| `levels.js` | `LevelTools`: `parse(text)`, `EXAMPLES`, `TEMPLATE`, `THEMES`. Zeichen-Format, Prüfung, Solver. |
| `sentences.js` | `SentenceLang`: übersetzt deutsche Sätze ins Zeichen-Format (`compile`, `describe`). |
| `logic.js` | `GameLogic.create(emit)`: Zustand und Ablauf ohne DOM, läuft in Node. Meldet Text, Ton und Sieg als Ereignisse. |
| `critters.js` | `Critters`: Tiere als Dekoration, ohne DOM. `LIVES` sagt, welche Tiere in welchem Thema leben (drinnen und draussen getrennt). |
| `music.js` | `Music`: ein Lied pro Thema als Noten (`SONGS`), im Browser erzeugt. `bar(theme, n)` läuft in Node. |
| `sounds.js` | `Sounds`: Geräusche als Rezepte (`SOUNDS`), Schritte und Umgebung pro Thema (`STEPS`, `AMBIENT`), im Browser erzeugt. `place` rechnet Richtung und Entfernung, läuft in Node. |
| `render2d.js` | `Render2D.create(canvas, G)`: Raycaster 320x180, Rückfall und Stufe «Niedrig». |
| `render3d.js` | `Render3D.create(canvas, G, quality)`: Three.js. `STYLES` beschreibt die Themen, `THEMES` nennt die in 3D fertigen. |
| `progress.js` | `Progress`: Fortschritt pro Level und Ziel von «Weiterspielen», ohne DOM, läuft in Node. |
| `lobby.js` | `Lobby.create(app)`: Startseite, Umkleide, Einstellungen, Spielstände. Speichert nichts selbst. |
| `game.js` | Oberfläche: Speicher (`store`), Editor, Eingabe, Ton, HUD, Grafikstufen, Test-API `window.__lf`. |
| `bilder/`, `tools/` | Level-Bilder für die Lobby und das Skript, das sie aufnimmt. |
| `tools/review/` | Messskripte für den Agenten `spiel-review`: Bot, Leistung, Abläufe mit Bildern. Nur auf der Grafikkarte. Berichte: `docs/review-*.md`. |
| `icons/` | Icon für Tab und Startbildschirm. Quelle ist `icon.svg`, die PNGs macht `node tools/icons.js`. |
| `vendor/` | Three.js 0.187.0 als globale Variable `THREE`. Neubau: `vendor/README.md`. |

## Architektur

- Spielregeln gehören in `logic.js`. Renderer lesen den Zustand `G` nur und liefern `load`, `tick`, `render` und `project` (Kartenpunkt → Stelle im Bild, für das Antippen).
- Lobby: Die Figur ist ein zweites, stilles Spiel, live in 3D. Lobby und Spiel teilen sich einen 3D-Renderer (`actor`, `drawLobby`), bei «Niedrig» oder ohne WebGL zeichnet `Render2D`. Die Level-Bilder in `bilder/` sind fertige Aufnahmen: nach neuen Levels oder Grafikänderungen `node tools/bilder.js` (`photo` in `EXAMPLES` ist der Kamerastandort).
- Speicher: Drei Spielstände (`lf_player`). `lf_friends`, `lf_tints`, `lf_finds`, `lf_progress`, `lf_stand`, `lf_pets` gehören dem Spielstand, ab dem zweiten mit `_2` und `_3`, und laufen nur über `store`. `lf_levels`, `lf_sound`, `lf_quality`, `lf_speed`, `lf_cam` gelten für das ganze Gerät.
- Spiegelsaal: echte Spiegel (`Reflector`) nur auf «Hoch», höchstens zwei zugleich, sonst `M.mirror` mit einem Rundbild des Saals.
- Grafikstufen (Taste G, `lf_quality`): Hoch (Bloom, feine Schatten), Mittel, Niedrig (2D). Ohne WebGL oder bei einem Fehler in 3D automatisch 2D (`drop3d`). Ruckelt es, schaltet das Spiel herunter, ausser die Stufe wurde selbst gewählt.
- 3D: Die Anzahl Lichter bleibt fest, sonst übersetzt die Grafikkarte alle Shader neu. Wandlichter rechnen ihre Schatten nur bei Änderungen neu (`shadow.needsUpdate`).
- 3D: `softLight` bremst das zusammengezählte Licht in jedem `toon`-Material, sonst werden helle Wände weiss. Neue beleuchtete Materialien darum immer mit `toon` anlegen.
- Shader: keine ungültigen Zahlen (zum Beispiel `pow` mit negativer Basis). Bloom macht daraus ein schwarzes Bild, und nur auf echten Grafikkarten.

## Level-Format

`#` Wand, `B` Bücherregal (Wand), `.` Boden, `S` Start, `E` Ausgang, `K` Schlüssel, `D` Tür, `O` Öl, `*` Stern, `T` Truhe, `M` Magiekristall, `L` Leuchtblume, `F` Leuchtfalter, `1` Flüsterer, `2` Hüpfer, `3` Schüchterner, `%` Geheimwand, `G` Gitter, `P` Spalt. Lichträtsel: `X` Lichttor, `4` `5` `6` Klangkristalle (klein, mittel, gross), `Q` Mondlampe, `R` Drehspiegel, `Z` Lichtkristall. Optional `Name:` und `Thema:` (keller, bibliothek, spiegelsaal, schlossgarten, küche, kristallhöhle, intern `kueche` und `kristallhoehle`). In der Küche sieht `B` wie ein Vorratsregal aus. Höchstens 40x40 Felder. Jede Tür verbraucht einen Schlüssel, der Solver prüft, ob der Ausgang erreichbar ist.

Satz-Sprache, wird ins Zeichen-Format übersetzt:

```
Raum Eingang 6x5. Raum Turm 5x5 rechts von Eingang.
Tür von Eingang nach Turm.
Start in Eingang. Ausgang in Turm. In Eingang: Schlüssel, ein Flüsterer.
```

Verbindungen: `Gang` (offen), `Tür` (Schlüssel), `Geheimgang` (Geheimwand), `Gitter`, `Spalt`.

`SentenceLang.llm = async (text) => satzText` schaltet ein LLM vor (derzeit `null`).

## Spielregeln

- Laterne: Normal kostet nichts. Hell braucht Öl, reicht weiter und befreundet schneller, ausser beim Schüchternen. Ohne Öl geht sie auf Normal zurück.
- Geister: Licht im Kegel mit freier Sicht füllt den Fortschritt, bei 100 % Freund mit Geschichte. Schüchterner zeigt zuerst nur Augen und verrät als Freund den Ausgang.
- Jeder Typ will es anders: Flüsterer wird schneller bunt, wenn das Kind stehen bleibt. Hüpfer dreimal nach dem Landen erwischen (`catches`). Schüchterner flieht nur vor hellem Licht (`dazzled`) oder wenn man zu nah kommt. Strafen gibt es erst ab Stufe 1, in einfachen Levels nicht.
- Verhalten (`state`): versteckt → neugierig → erschrocken (huscht ins nächste Versteck) → zutraulich → freund (läuft kurz mit). Charakter pro Typ in `TEMPER`, Schwierigkeit in `TRICKY` (Beispiele: Levelnummer oder `level`, eigene Levels: mittel). Level 1 ohne Flucht, sonst höchstens zweimal.
- Geister laufen nur über freien Boden (`flood`), so bleibt jeder erreichbar. Sie weichen einander zur Seite aus (`spread`, `ox`/`oy`); Wege rechnen immer mit `pathSpot`, nicht mit `x`/`y`. Hinweise: Augen, Kichern, wackelnde Bücher, nach 25 Sekunden ohne Fortschritt hilft Funki.
- Begleiter (`G.helper`): Der erste Freund kommt mit, Antippen, der Knopf oben oder Taste B wechselt. Flüsterer fliegt zu Geheimwänden, Hüpfer holt Sachen hinter Gittern (`G.fences`, `loot`), Schüchterner öffnet Spalten (`G.slabs` mit `gap`). Dahinter liegt nie der Weg zum Ausgang, der Solver prüft das.
- Über ein Gitter sieht und leuchtet man hinweg: für Sicht `isOpaque`, fürs Laufen `isSolid`.
- Geheimwand (`%`, `G.slabs`): sieht aus wie Wand oder Regal daneben, Kanten schimmern. Dagegenlaufen öffnet sie. Der Solver zählt sie als Durchgang und warnt, wenn der Ausgang nur so erreichbar ist.
- Ausgang: Fehlen noch Geister, Sterne, Truhen oder Fundstücke, hält das Spiel an und fragt (`leave`, sonst `win`). Wer bleibt, wird erst nach dem Weggehen wieder gefragt. Geheimwände verrät die Frage nicht.
- Lichträtsel (`G.light`): Ein Lichttor geht auf, wenn Klangkristalle vom kleinsten zum grössten angeleuchtet sind oder der Strahl der Mondlampe über Drehspiegel den Lichtkristall trifft. Spiegel dreht man durch Dagegenlaufen oder Antippen. `lightPlan` in `levels.js` prüft die Lösung. Nach 30 Sekunden gibt Funki einen Tipp, nach 60 hilft er selbst.
- Pause (Esc) hält an und fragt. Wer ein Beispiel verlässt, macht später genau dort weiter (`G.save`, `G.restore`, `lf_stand`). «Nochmal» und «Level von vorn» löschen den Stand.
- Fortschritt merkt sich jeden Fund einzeln (`G.got`, `got` in `lf_progress`). Die Karte sagt, was noch fehlt, und der Ausgang fragt nur danach.
- Schlossfest (`LevelTools.FEAST`, `G.startFeast`, `G.feast`): Finale, wenn alle Beispiele geschafft sind. Nur bekannte Geister feiern, Funki zündet in der Mitte den Leuchter an. Gesehen steht in `lf_progress.fest`.
- Niemand bleibt stecken: Ist an einer Tür kein Schlüssel mehr erreichbar, erscheint ein Geheimstein, der sie beim Anleuchten öffnet.

- Texte: `say` merkt sich den Text, Knopf «Nochmal» und Taste R holen ihn zurück. `note` ist für kurze Meldungen ohne Merken. Erzählt ein Geist, unterbrechen ihn Tipps nicht.
- Ton (Taste M, `lf_sound`): alles, nur Geräusche, aus. Geräusche melden ihren Ort (`emit('sound', name, ort)`), hinter Wänden klingen sie dumpf. Nie ist ein Geräusch die einzige Information. Probehören: `tools/hoerprobe.html`. Musik läuft nur im Spiel, im Gewinnbild leiser.
- Antippen (oder Taste H): Freunde erzählen nochmals, bei anderen hilft Funki.
- Galerie (`lf_friends`): neun Geister aus `GameLogic.FRIENDS`. Jedes Beispiel beginnt mit anderen Namen.
- Anzeige oben links im Bild: Laterne (Antippen oder rechte Maustaste schaltet hell/normal, Ring zeigt das Öl), dann Schlüssel, Freunde, Sterne, Fundstücke. Auf Touchgeräten steuert ein Joystick (`G.stick`). Auf dem Handy nur quer und gleich im Vollbild, im Hochformat pausiert das Spiel (`UPRIGHT`).
- Truhen öffnen sich, wenn man davorsteht, und sind danach leer. Jedes Beispiel schaltet seine Laternenfarbe frei (`GameLogic.TINTS`, `lf_tints`, Taste L), eigene Levels geben nur Glitzer und Öl. Die Farbe ändert nur das Aussehen.
- Fundstücke (`GameLogic.FINDS`, `lf_finds`): Kristalle hebt man auf, Blumen blühen im Licht auf, Falter fliegen zum Licht. Jedes Beispiel hat von jeder Sorte genau eines, eigene Levels zählen nicht für die Sammlung. Eine volle Sorte gibt Kopfschmuck (`GameLogic.HATS`, `G.hat`), nur fürs Aussehen. Verdienter Kopfschmuck bleibt (`hats` in `lf_finds`), auch wenn neue Fundstücke dazukommen.
- Neues Beispiel: immer hinten an `EXAMPLES` anhängen, mit `photo` und Bild, dazu je ein Kristall, eine Blume und ein Falter in `FINDS` und eine Farbe in `TINTS`, gleiche Reihenfolge.
- Riesengarten (Level 7): 40x40, neun Gärten mit allen neun Geistern, alle anderen Beispiele haben drei. Alle Schlüssel liegen vor den Türen, damit niemand den falschen Weg wählt. Pro Level nur ein Lichträtsel: Funkis Tipps kennen nicht beide zugleich.
- Neuer Freund: `g.joy` läuft von 0 bis 1, solange feiert er an Ort und Stelle (Drehung, Lichtring, Sterne). Danach läuft er mit.
- Tiere haben keinen Einfluss auf das Spiel: Niemand stösst an sie. Untereinander teilen sie weder Ziel noch Weg (`taken`, `behind`). Tippt man sie an, geben sie einen Laut und laufen weg oder bleiben (`Critters.poke`).
- Minka (`fauna.main`, rotes Halsband) ist die erste Katze im Level. Steht das Kind mit normalem Licht 3 Sekunden still, kommt sie (`bond`: fremd → kommt → nah). Dreimal streicheln (Antippen oder H): Sie führt zum nächsten Fundstück ohne Tür, Geheimwand, Gitter oder Spalt dazwischen (`zeigt`), sonst schläft sie ein. Sie kommt in die Sammlung (`Critters.PETS`, `lf_pets`).
- Funki (`G.funki.mood`): jagt Schmetterlinge, erschrickt vor Tieren, sitzt bei Stillstand auf dem Kopf (Ego-Sicht: auf der Laterne) und schläft ein. Seine Suchhilfe geht immer vor.

## Konventionen

- Keine Bibliotheken ausser Three.js in `vendor/`, keine Netzwerkzugriffe zur Laufzeit.
- Texte auf Deutsch (ss statt ß), Du-Form, kurz und freundlich, ohne Fachwörter. Fehlermeldungen sagen, was zu tun ist.
- Tastenbedienung und sichtbarer Fokus, Farbe nie als einzige Information.
- `localStorage` immer in try/catch.
- Erledigtes aus `TODO.md` streichen, diese Datei kurz halten.

## Tests

Nach jeder Änderung: `node --check` für geänderte JS-Dateien und `node --test tests/test_*.js`.

- `test_levels.js`, `test_sentences.js`, `test_logic.js`: reine Logik in Node.
- `test_music.js`: Takte gehen auf, Töne passen zur Tonlage.
- `test_sounds.js`: Jedes Geräusch aus der Logik gibt es, Lautstärken passen, Richtung stimmt.
- `test_ghosts.js`: Verhalten der Geister. Ein Bot befreundet in jedem Beispiel auf jeder Stufe alle.
- `test_light.js`: Lichträtsel, Schubs, Spielstand mitten im Level, Schlossfest.
- `test_helpers.js`: Freunde als Helfer, Gitter und Spalt.
- `test_critters.js`: Tiere bleiben auf freiem Boden, drinnen andere als draussen.
- `test_minka.js`: Minka kommt, lässt sich streicheln, führt zu Fundstücken und verrät keine Geheimnisse.
- `test_progress.js`, `test_lobby.js`: Fortschritt, Seiten der Lobby, getrennte Spielstände.
- `test_browser.js`: Menü → Editor → Testen → Gewinnen, ohne WebGL in 2D.
- `test_3d.js`: 3D mit Software-WebGL, dazu Suche nach schwarzen Bildern auf der echten Grafikkarte.

Die Browsertests nutzen Chrome oder Edge, sonst `BROWSER` auf den Pfad setzen. Grafikänderungen auch als Bild und auf der echten Grafikkarte prüfen.
