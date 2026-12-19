# TODO

Offene Punkte nach aktuellem Stand. Erledigtes steht in der Git-Historie und nicht mehr hier.

## Mittlere Priorität

- **Geister-Designer:** Kinder gestalten eigene Geister und setzen sie in ihre Levels. Anforderung: `docs/geister-designer.md`.
- **Geistergalerie:** Freunde sammeln sich in einer Galerie mit Name und Geschichte.
- **Ton:** bessere Effekte und Musik pro Thema.
- **Drehen auf dem Tablet:** Wischen dreht zu langsam, für mehr als 90 Grad braucht es zwei Wische.
- **Texte länger zeigen:** Texte von Geistern und Funki verschwinden zu schnell.
- **Geister antippen:** Ein Tipp auf einen Geist zeigt seinen Text nochmals.
- **Andere Geräte testen:** Tablet, schwächere PCs, Chrome, Firefox und Safari. Bisher nur Edge mit einer GTX 1660 Super.

## Niedrige Priorität

- **LLM für freie Levelbeschreibungen:** Der Anschluss `SentenceLang.llm` ist bereit, ein LLM ist nicht verbunden. Braucht eine Ausnahme von der Regel «kein Netzwerk zur Laufzeit».
- **Tempo «Langsam» als Voreinstellung,** falls Kindern schwindlig wird. Zuerst mit Kindern testen.
- **Vorschau-Skript entfernen:** In `index.html` steht am Ende ein `<script type="module">`, das wohl von der claude.ai-Vorschau stammt.
- **Pixel-Look in 3D (Option):** in 320x180 rendern und mit `image-rendering: pixelated` vergrössern.
