# TODO

Offene Punkte nach aktuellem Stand. Erledigtes steht in der Git-Historie und nicht mehr hier. Weitere Ideen: `docs/ideen.md`.

## Als Nächstes, in dieser Reihenfolge

- **Levels austauschen:** Eigene Levels einfach auf ein anderes Gerät bringen. Auf der Seite «Eigene Levels» zwei Knöpfe: «Alle speichern» legt eine Datei ab, «Aus Datei holen» liest sie ein. Ohne Netzwerk.
  - Datei `lichtfaenger-levels.json`: `{ "app": "lichtfaenger", "version": 1, "levels": [{ "name", "text", "mode" }] }`. Die Einträge sind gleich wie in `lf_levels`.
  - Beim Einlesen jeden Eintrag prüfen (Textlänge, `mode`) und nur übernehmen, was passt. Gleicher Name: nichts überschreiben, sondern «Name (2)».
  - Vorher klären: Beim Speichern im Editor bleiben heute nur die neusten 20 Levels, ältere verschwinden ohne Hinweis.
- **Mit Kindern testen:** Lobby (Abnahme in `docs/lobby.md`), Lichträtsel in Spiegelsaal und Kristallhöhle, Schlossfest. Verstehen sie den goldenen Pfeil und «vom kleinsten zum grössten» ohne Hilfe? Kommt Funkis Tipp zu früh oder zu spät? Merken sie ohne Erklärung, dass jeder Geist etwas anderes mag? Wechseln sie den Begleiter selbst, wenn sie vor einem Gitter oder Spalt stehen?
- **Riesengarten mit Kindern testen:** Finden sie sich in neun Gärten zurecht, oder braucht es eine Karte oder Wegweiser? Ist er zu lang für ein Mal, und machen sie später dort weiter?
- **Helles Licht und Öl wertvoller machen:** Heute lohnt sich beides wenig. Normales Licht reicht überall und kostet nichts, eine volle Lampe leuchtet 40 Sekunden hell, und Öl gibt es auch aus Truhen und von neuen Freunden. Sieben Ideen und eine Empfehlung (Feuerschalen, die an bleiben): `docs/licht-und-oel.md`. Als Nächstes entscheiden.
- **Die Gans und ihre Küken:** Sie sucht drei Küken, das Kind bringt sie im Gänsemarsch heim. Entwurf: `docs/katze-und-gans.md`. Die Katze Minka ist gebaut, mit Kindern testen: Bleiben sie von selbst einmal stehen, oder braucht es einen Hinweis?
- **Geister-Designer:** Kinder gestalten eigene Geister und setzen sie in ihre Levels. Anforderung: `docs/geister-designer.md`.

## Niedrige Priorität

- **Andere Geräte testen:** Tablet, schwächere PCs, Chrome, Firefox und Safari. Bisher nur Edge mit einer GTX 1660 Super.
- **LLM für freie Levelbeschreibungen:** Der Anschluss `SentenceLang.llm` ist bereit, ein LLM ist nicht verbunden. Braucht eine Ausnahme von der Regel «kein Netzwerk zur Laufzeit».
- **Tempo «Langsam» als Voreinstellung:** Falls Kindern schwindlig wird. Zuerst mit Kindern testen.
- **Pixel-Look in 3D (Option):** In 320x180 rendern und mit `image-rendering: pixelated` vergrössern.
