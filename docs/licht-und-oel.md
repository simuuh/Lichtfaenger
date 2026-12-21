# Helles Licht und Öl: Ideen

Vorschlag, noch nichts entschieden. Ziel: Ein Kind schaltet auf Hell, weil es etwas davon hat, und freut sich über eine Ölflasche.

## Warum es heute wenig bringt

- **Normal genügt überall.** Hell reicht weiter (8,2 statt 5,6 Felder) und wirkt doppelt so schnell. Beides spart nur etwas Zeit.
- **Beim Schüchternen schadet Hell sogar:** Es blendet ihn.
- **Öl ist nie knapp.** Man startet mit vollem Tank (40 Sekunden hell). Mit Flasche, Truhe und drei Freunden gibt fast jedes Level Öl für rund 80 Sekunden her.
- **Es bleibt nichts zurück.** Ist das Öl weg, sieht das Schloss aus wie vorher.

## Regeln für jede Lösung

1. Der Weg zum Ausgang braucht nie Hell. Der Solver prüft das wie bei Gitter und Spalt.
2. Kein Öl heisst «später», nie «verpasst». Ist alles leer, muss es im Level wieder Öl geben.
3. Hell ist eine Belohnung. Normal wird nicht schwächer als heute.

## Ideen

| | Idee | Was das Kind erlebt | Aufwand |
|---|---|---|---|
| A | **Feuerschalen** | Grosse, kalte Schalen. Hell angeleuchtet, gehen sie an und **bleiben an**: Der Raum wird warm und hell. | mittel |
| B | **Schattennebel** | Dunkler Nebel in einer Nische schluckt normales Licht. Hell löst ihn auf, dahinter liegt ein Stern oder Fundstück. | mittel |
| C | **Leuchtschrift** | Alte Zeichnungen an der Wand erscheinen nur im hellen Licht: ein Pfeil zur Geheimwand, ein Bild vom Geist, der hier wohnt. | klein bis mittel |
| D | **Lichtblitz** | Laternenknopf lange drücken: Für 20 Öl wird es drei Sekunden taghell, alle Verstecke in der Nähe glitzern. | klein |
| E | **Nachtblumen** | Grosse Knospen gehen nur bei Hell auf und bleiben offen. Falter kommen dazu. | klein |
| F | **Weniger Öl am Anfang** | Start mit 40 statt 100. Eine Flasche ist dann ein Fund. Allein bringt das nichts, es braucht A oder B. | sehr klein |
| G | **Ölbrunnen** | Ein Fass im Level, an dem man immer nachfüllen kann. Sichert Regel 2. | klein |

## Empfehlung: A, F und G zusammen

Die Feuerschale löst das Hauptproblem: Öl wird zu etwas, das **bleibt**. Das Kind sieht den eigenen Weg als Lichtspur im Schloss, und das passt zur Geschichte vom Lichtfänger.

- Ein bis drei Schalen pro Level. Eine Schale braucht 2 Sekunden helles Licht und dabei 15 Öl. Mit 40 Öl am Anfang reicht es für zwei, für die dritte sucht man Öl.
- **Im Schein einer brennenden Schale** fliehen Geister nicht mehr. Hell hilft so auch beim Schüchternen, ohne ihn zu blenden.
- Am Ausgang zählen Schalen nicht als fehlend, die Karte zeigt «2 von 3 Lichter an». So entsteht kein Druck.
- Leuchtet man mit normalem Licht hin, glimmt die Schale kurz, und Funki sagt: «Die braucht helles Licht!»

**Technik:** neues Zeichen im Level-Format, Zustand in `G.save`, Einzelfund in `lf_progress`. In 3D muss die Zahl der Lichter fest bleiben: Schalen gehören zu den Wandlichtern (`lightsrc`), von denen immer nur die nächsten wirklich leuchten.

**Danach**, wenn Kinder Hell gern benutzen: C, weil es Geheimwände auffindbarer macht, dann B.

## Zu entscheiden

- Ist ein Start mit 40 Öl für jüngere Kinder zu wenig? Im Keller könnte der Tank voll bleiben.
- Sollen Geister im Schein der Schale wirklich nie fliehen, oder nur einmal weniger?
