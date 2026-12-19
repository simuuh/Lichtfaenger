# TODO

Offene Punkte nach aktuellem Stand. Erledigtes steht in der Git-Historie und nicht mehr hier.

## Hohe Priorität

- **Spiegelsaal in 3D:** echte Spiegelungen (`Reflector` liegt schon in `vendor/three.js`, sonst CubeCamera) und Kronleuchter. Danach `spiegelsaal` in `Render3D.THEMES` eintragen.

## Mittlere Priorität

- **Geister-Designer:** Kinder gestalten eigene Geister und setzen sie in ihre Levels. Anforderung: `docs/geister-designer.md`.
- **Geistergalerie:** Freunde sammeln sich in einer Galerie mit Name und Geschichte.
- **Geheimräume:** Zeichen `%` als verschiebbare Wand oder Regal.
- **Ton:** bessere Effekte und Musik pro Thema.
- **Andere Geräte testen:** Tablet, schwächere PCs, Chrome, Firefox und Safari. Bisher nur Edge mit einer GTX 1660 Super.

## Niedrige Priorität

- **LLM für freie Levelbeschreibungen:** Der Anschluss `SentenceLang.llm` ist bereit, ein LLM ist nicht verbunden. Braucht eine Ausnahme von der Regel «kein Netzwerk zur Laufzeit».
- **Tempo «Langsam» als Voreinstellung,** falls Kindern schwindlig wird. Zuerst mit Kindern testen.
- **Vorschau-Skript entfernen:** In `index.html` steht am Ende ein `<script type="module">`, das wohl von der claude.ai-Vorschau stammt.
- **Pixel-Look in 3D (Option):** in 320x180 rendern und mit `image-rendering: pixelated` vergrössern.
