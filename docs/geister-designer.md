# Geister-Designer: Anforderung

Offene Aufgabe, siehe `TODO.md`. Im 3D-Renderer werden Körper, Hut und Augen austauschbare 3D-Teile.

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

