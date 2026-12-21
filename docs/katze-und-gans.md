# Katze und Gans: Konzept

Entwurf, noch nicht gebaut. Heute kann man beide nur antippen: Die Katze schnurrt und bleibt, die Gans schlägt mit den Flügeln und läuft weg.

## Idee

Beide werden kleine Freunde mit **eigenem Charakter**. Die Katze will Ruhe, die Gans will Bewegung. Was man für sie tut, geht mit dem, was das Kind schon kann: laufen, stehen bleiben, leuchten, antippen.

Nichts davon ist Pflicht. Der Ausgang fragt nicht danach, und wer die Tiere nicht beachtet, verpasst keinen Stern.

## Die Katze: Sie mag Wärme und zeigt dir etwas

Wo sie lebt: Bibliothek, Spiegelsaal, Schlossküche, Backstube.

1. **Anlocken:** Das Kind bleibt mit normalem Licht stehen. Nach etwa 3 Sekunden kommt die Katze und setzt sich in den Lichtschein. Helles Licht mag sie nicht, sie kneift die Augen zu.
2. **Streicheln:** Antippen oder Taste H. Sie schnurrt, reibt sich am Bein, ein Herz steigt auf. Nach dreimal Streicheln steht sie auf.
3. **Zeigen:** Sie läuft voraus, wartet und schaut zurück, bis das Kind nachkommt. Sie führt zum nächsten Fundstück, das noch fehlt, und setzt sich davor. Fehlt keines mehr, rollt sie sich beim Kind ein und schläft.

Funki ist beleidigt oder neugierig: «Die Katze schaut mich so komisch an …»

## Die Gans: Sie sucht ihre Küken

Wo sie lebt: Schlossgarten und Blumenwiese.

1. **Aufgeregt:** Die Gans läuft hin und her und ruft. Antippen: «Honk! Drei Küken sind weg!» Sie läuft nicht mehr davon.
2. **Suchen:** Drei Küken sitzen im Gebüsch und piepsen. Angeleuchtet, kommen sie heraus und laufen **im Gänsemarsch** hinter dem Kind her. Kein Küken geht verloren: Ist das Kind weit weg, warten sie und piepsen.
3. **Heimbringen:** Ist das Kind mit den Küken bei der Gans, schnattern alle, und die Familie läuft von da an gemeinsam durch den Garten. Tippt man die Gans nun an, verneigt sie sich.

Die Belohnung ist der Umzug selbst: das Kind vorn, drei Küken dahinter, dazu die Geisterfreunde.

## Belohnung

Beim ersten Mal kommt ein Bild in die Sammlung, auf einer neuen Seite «Tierfreunde» (2 Plätze, später mehr). Keine Punkte, kein neuer Kopfschmuck.

## Technik

- **Ort:** Verhalten in `critters.js` (`bond` pro Tier: `fremd`, `nah`, `zeigt`, `freund`), Ereignisse und Texte in `logic.js`. Die Regel «Tiere haben keinen Einfluss auf das Spiel» bleibt fast bestehen: Sie zeigen etwas, heben aber nichts auf und versperren nichts.
- **Eine Katze ist die Hauptkatze.** In der Bibliothek und im Spiegelsaal leben zwei. Nur die erste macht mit, die andere bleibt Dekoration.
- **Ziel der Katze:** `reachable()` und nur Fundstücke, zu denen man ohne Tür, Geheimwand, Gitter oder Spalt kommt. Sonst verrät sie Geheimnisse.
- **Küken** sind eine neue Tierart (`kueken`) in beiden Renderern. Der Gänsemarsch folgt der Spur des Kindes, jedes Küken eine halbe Feldlänge hinter dem nächsten. `taken` und `behind` gelten für sie nicht.
- **Plätze der Küken:** `spot` wählt freie, erreichbare Felder mit mindestens 5 Schritten Abstand. Kein neues Zeichen im Level-Format, so geht es auch in eigenen Levels.
- **Töne:** `tier:katze` und `tier:gans` gibt es, neu ist ein Piepsen. Herz und Blickrichtung zeigen dasselbe auch ohne Ton.
- **Speicher:** `lf_friends` bleibt für Geister, neu `lf_pets` pro Spielstand über `store`. Mitten im Level merkt sich `G.save` die gefundenen Küken.
- **Tests:** Bot findet alle Küken in beiden Gärten. Die Katze führt nie zu Unerreichbarem. Beide überleben Speichern und Laden.

## Reihenfolge

1. Katze anlocken und streicheln. Klein und sofort spürbar.
2. Gans mit Küken. Der grösste Spass, aber neue Figur in 2D und 3D.
3. Katze zeigt Fundstücke, dazu die Seite «Tierfreunde».

## Zu entscheiden

- Bekommen Katze und Gans feste Namen, oder darf das Kind sie taufen?
- Soll die Katze auch zu Geistern führen? Das würde Funkis Hilfe doppeln, darum im Entwurf nein.
