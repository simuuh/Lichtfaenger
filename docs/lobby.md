# Spieler-Lobby: Vorschlag

Noch nicht gebaut, wartet auf Freigabe. Ziel: Ein Kind ab 8 ist mit einem Tipp im Spiel, sieht, was es schon geschafft hat, und findet alles andere ohne langes Lesen.

## Was heute stört

- Acht gleich aussehende Level-Knöpfe. Keiner sagt «hier geht es weiter», keiner zeigt, was schon geschafft ist.
- Das Spiel merkt sich nicht, welche Levels gespielt wurden. Nach dem Schliessen fängt das Kind bei der Suche von vorn an.
- Steuerung und Anleitung sind lange Textlisten und füllen den grössten Teil der Startseite.
- Ton, Grafik und Tempo lassen sich erst im Spiel einstellen.
- Die Sammlung zeigt nur Zahlen. Laternenfarben und Kopfschmuck sieht man erst im Spiel.

## Grundsätze

1. **Eine Hauptaktion.** «Weiterspielen» ist der grösste Knopf und startet direkt, ohne Zwischenmenü.
2. **Bilder vor Text.** Jedes Level hat ein Bild seiner Welt. Text nur als kurzer Name.
3. **Fortschritt sichtbar, ohne Druck.** Gezeigt wird, was gefunden ist und was noch wartet. Keine Punkte, keine Zeiten, keine Tagesaufgaben.
4. **Alles bleibt offen.** Kein Level ist gesperrt. Das nächste ist nur hervorgehoben.
5. **Grosse Ziele.** Auf Tablets etwa 2 x 2 cm pro Knopf, mit Abstand. Alles geht auch mit Tasten.
6. **Einstellungen vor dem Start** erreichbar, höchstens eine Ebene tief.

## Aufbau

```
+----------------------------------------------------------+
|  Lichtfänger                        [Ton] [Einstellungen] |
|                                                          |
|   Laternenkind mit          +--------------------------+ |
|   Kopfschmuck, Laterne      |  WEITERSPIELEN           | |
|   und Funki (bewegt)        |  Die Schlossküche        | |
|   [Verkleiden]              +--------------------------+ |
|                                                          |
|  Dein Weg durchs Schloss                                 |
|  [Keller]--[Bibliothek]--[Spiegelsaal]--[Garten]--(Wiese)|
|   fertig    2 fehlen      fertig         neu      Ausflug|
|      [Küche]--[Höhle]--(Backstube)                       |
|                                                          |
|  [Sammlung 12/33]   [Eigene Levels]   [So geht es]       |
+----------------------------------------------------------+
```

| Bereich | Inhalt |
|---|---|
| Weiterspielen | Beim ersten Mal «Spielen» mit Level 1. Danach das erste Level, das noch nicht geschafft ist. Sind alle geschafft: das erste, in dem noch etwas fehlt. |
| Weg durchs Schloss | Eine Karte pro Level: Bild, Name, Zustand als Zeichen und Wort (neu, geschafft, alles gefunden). Ausflüge sind als «einfach» gekennzeichnet. |
| Verkleiden | Laternenfarbe und Kopfschmuck wählen, gleich am Laternenkind zu sehen. Noch Verstecktes als Schatten mit Hinweis auf das Level. |
| Sammlung | Geisterfreunde und Fundstücke wie heute, auf einer Seite mit zwei Reitern. |
| Eigene Levels | Gespeicherte Levels und «Neues Level bauen». |
| So geht es | Vier Bilder: laufen, leuchten, Schlüssel, Ausgang. Zeigt nur die Steuerung des Geräts, also Tasten oder Joystick. Alle Tasten stehen eine Ebene tiefer. |
| Einstellungen | Ton, Grafik, Tempo, Schulterblick oder Ego-Sicht. Dieselben Werte wie im Spiel. |

Am Handy im Querformat steht links das Laternenkind mit «Weiterspielen», rechts der Weg zum Wischen.

## Technik

- Neuer Speicher `lf_progress`: `{ keller: { done: true, friends: 3, stars: 2, chests: 1, finds: 3 } }`, jeweils der beste Wert. Schlüssel ist die `id` aus `LevelTools.EXAMPLES`, damit neue Levels nichts verschieben.
- Wer schon gespielt hat: Aus vorhandenen Fundstücken lässt sich ablesen, welche Levels besucht wurden. Sie gelten als «angefangen».
- Regel für «Weiterspielen» als reine Funktion ohne DOM, damit sie in Node testbar ist.
- Tempo und Kamera werden neu gespeichert, Ton und Grafik sind es schon.
- Bilder der Welten zeichnet das Spiel selbst mit `render2d.js`. Keine Bilddateien, kein Netz.
- Die Figur kommt ebenfalls aus `render2d.js`, damit die Lobby ohne WebGL läuft und sofort da ist.

## Reihenfolge

1. Fortschritt speichern, «Weiterspielen», Karten mit Zustand. Bringt am meisten.
2. Anleitung kürzen, Einstellungen in die Lobby.
3. Laternenkind zum Verkleiden.

## Bewusst nicht

- Gesperrte Levels, tägliche Belohnungen, Serien, Ranglisten, Zeitdruck.
- Konto, Anmeldung oder mehrere Spieler online. Das widerspräche der Regel «kein Netzwerk zur Laufzeit».

## Offen

- Teilen sich Geschwister ein Gerät? Dann braucht es zwei bis drei Spielstände mit Bild statt Passwort. Das sollte vor Schritt 1 entschieden sein, weil es den Speicher betrifft.

## Abnahme

Ein Kind, das das Spiel nicht kennt, startet ohne Hilfe in unter 10 Sekunden das erste Level. Nach einer Pause findet es mit einem Tipp dorthin zurück, wo es weitergeht.

## Quellen

- Nielsen Norman Group, Ziele von 2 x 2 cm für jüngere Kinder: https://www.nngroup.com/articles/children-ux-physical-development/
- Game Accessibility Guidelines, Start ohne mehrere Menüebenen: https://gameaccessibilityguidelines.com/allow-the-game-to-be-started-without-the-need-to-navigate-through-multiple-levels-of-menus/
- Xbox Accessibility Guideline 112, Einstellungen ab dem Start erreichbar: https://devdocs.xbox.com/gaming/accessibility/xbox-accessibility-guidelines/112
