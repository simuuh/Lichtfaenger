'use strict';

/* Spiellogik ohne DOM und Canvas. Läuft auch in Node.
   create(emit) liefert den Spielzustand G. Ereignisse: emit('say', {who, text}), 'sayEnd',
   'sound' (Name aus sounds.js, dazu der Ort { x, y }, wenn es nicht beim Kind klingt), 'exitKnown', 'friend' (Geist), 'chest' (Truhe), 'find' (Fundstück), 'pet' (neuer Tierfreund aus Critters.PETS),
   'leave' (am Ausgang, aber es fehlt noch etwas: {ghosts, stars, chests, finds}), 'feast' (der Leuchter brennt), 'win'. */
var GameLogic = (function () {
  const Levels = typeof LevelTools !== 'undefined' ? LevelTools : require('./levels.js'), TURN = Levels.TURN;
  const Fauna = typeof Critters !== 'undefined' ? Critters : require('./critters.js');
  const NAMES = { 1: ['Wisper', 'Flüsti', 'Raschel'], 2: ['Hopsi', 'Boing', 'Hüpfi'], 3: ['Mimo', 'Schüchti', 'Pünktli'] };
  const STORY = {
    1: ['Danke! Ich flüstere seit 100 Jahren, aber niemand hat zugehört.', 'Endlich Licht! Im Dunkeln habe ich ständig Selbstgespräche geführt.', 'Psst, ein Geheimnis: Ich raschle nur, weil ich so gern Gesellschaft habe.'],
    2: ['Juhu! Ich hüpfe so gern, aber im Dunkeln stosse ich überall an.', 'Boing! Mit Licht sehe ich endlich, wo ich lande.', 'Hui! Früher bin ich allein gehüpft. Zu zweit macht es viel mehr Spass.'],
    3: ['Ich habe mich versteckt, weil ich so schüchtern bin. Der Ausgang ist dort!', 'Du bist nett! Komm, ich zeige dir den Weg nach draussen.', 'Jetzt habe ich gar keine Angst mehr. Schau, dort geht es zum Ausgang!']
  };
  /* Alle Geister mit Namen, für die Galerie */
  const FRIENDS = [];
  for (let i = 0; i < 3; i++) for (let t = 1; t <= 3; t++) FRIENDS.push({ type: t, name: NAMES[t][i], story: STORY[t][i] });

  /* Farben der Laterne. Warm hat man immer, die anderen stecken in den Truhen der Beispiele (gleiche Reihenfolge). */
  const TINTS = [
    { id: 'warm', name: 'Warm', rgb: [255, 198, 122] }, { id: 'rosa', name: 'Rosa', rgb: [255, 120, 190] },
    { id: 'blau', name: 'Himmelblau', rgb: [110, 180, 255] }, { id: 'gruen', name: 'Grün', rgb: [120, 240, 130] },
    { id: 'violett', name: 'Violett', rgb: [185, 125, 255] }, { id: 'regenbogen', name: 'Regenbogen', rgb: [255, 160, 160] },
    { id: 'kirsch', name: 'Kirschrot', rgb: [255, 90, 90] }, { id: 'tuerkis', name: 'Türkis', rgb: [80, 235, 215] },
    { id: 'zitrone', name: 'Zitronengelb', rgb: [240, 250, 90] },
    { id: 'mondsilber', name: 'Mondsilber', rgb: [205, 220, 255] }
  ];

  /* Fundstücke: neun pro Sorte. Jedes Beispiel hat von jeder Sorte eines (gleiche Reihenfolge). */
  const FIND_KIND = { M: 'kristall', L: 'blume', F: 'falter' };
  const FINDS = [
    ['kristall', 'Morgenrot', [255, 110, 120], 'Er leuchtet wie der Himmel, kurz bevor die Sonne kommt.'],
    ['kristall', 'Himmelstropfen', [110, 185, 255], 'Ein Stück Himmel, das ins Schloss gefallen ist.'],
    ['kristall', 'Veilchenstein', [190, 130, 255], 'Er summt ganz leise, wenn man ihn ans Ohr hält.'],
    ['kristall', 'Moosglas', [110, 230, 140], 'Es riecht ein bisschen nach Wald.'],
    ['kristall', 'Sonnensplitter', [255, 205, 90], 'Er bleibt auch im Winter warm.'],
    ['kristall', 'Himbeerzucker', [255, 100, 170], 'Er sieht süss aus, ist aber steinhart.'],
    ['kristall', 'Tiefenfunkel', [90, 230, 235], 'Er hat tausend Jahre auf ein Licht gewartet.'],
    ['kristall', 'Honigstein', [255, 175, 70], 'Er duftet nach frischem Brot.'],
    ['kristall', 'Irrgartenstern', [150, 255, 200], 'Wer ihn findet, hat sich kein bisschen verlaufen.'],
    ['blume', 'Kellerglöckchen', [130, 190, 255], 'Es blüht nur, wenn jemand freundlich leuchtet.'],
    ['blume', 'Buchblüte', [255, 160, 90], 'Sie wächst zwischen alten Büchern und kennt viele Geschichten.'],
    ['blume', 'Silberlilie', [225, 230, 255], 'Sie schaut sich gern im Spiegel an.'],
    ['blume', 'Mondrose', [255, 130, 190], 'Sie ist nachts wach und schläft am Tag.'],
    ['blume', 'Wiesensternchen', [255, 225, 110], 'Es kitzelt in der Nase, wenn man daran riecht.'],
    ['blume', 'Pfefferblume', [255, 120, 90], 'Wer an ihr riecht, muss dreimal niesen.'],
    ['blume', 'Höhlenlaterne', [120, 235, 225], 'Sie leuchtet von selbst, wenn sie sich freut.'],
    ['blume', 'Zuckerröschen', [255, 190, 215], 'Es streut morgens Puderzucker auf seine Blätter.'],
    ['blume', 'Heckenrose', [255, 105, 150], 'Sie kennt jeden Weg im Garten, verrät aber keinen.'],
    ['falter', 'Kerzenfalter', [255, 180, 90], 'Er wärmt sich am liebsten an einer Laterne.'],
    ['falter', 'Seitenflatterer', [240, 220, 180], 'Seine Flügel rascheln wie Buchseiten.'],
    ['falter', 'Spiegelfalter', [140, 225, 235], 'Er hält sein Spiegelbild für seinen Bruder.'],
    ['falter', 'Mondfalter', [185, 165, 255], 'Er trinkt am liebsten Mondlicht.'],
    ['falter', 'Tautänzer', [150, 240, 150], 'Er tanzt im Gras, bevor die Tropfen trocknen.'],
    ['falter', 'Löffelflügler', [225, 190, 150], 'Er schläft am liebsten in einem Suppenlöffel.'],
    ['falter', 'Glitzerschwinge', [170, 200, 255], 'Auf seinen Flügeln klebt Kristallstaub.'],
    ['falter', 'Mehlmotte Flocke', [245, 240, 225], 'Sie ist in einen Mehlsack gefallen und fand es herrlich.'],
    ['falter', 'Blattgoldfalter', [255, 215, 80], 'Er ist durch alle neun Gärten geflogen, an einem einzigen Abend.']
  ].map((f) => ({ kind: f[0], name: f[1], rgb: f[2], text: f[3] }));
  /* Wer eine Sorte ganz hat, bekommt etwas für den Kopf. */
  const HATS = [
    { id: 'krone', kind: 'kristall', name: 'Kristallkrone' }, { id: 'kranz', kind: 'blume', name: 'Blumenkranz' },
    { id: 'schleife', kind: 'falter', name: 'Falterschleife' }
  ];

  function create(emit) {
  const OIL_MAX = 100;
  const SLAB_HINT = 'Hier zieht es! Eine Wand schimmert an den Kanten. Lauf mal dagegen.';
  const NO_OIL = 'Für das helle Licht brauchst du Öl. Such eine Flasche oder finde neue Freunde.';
  /* Normal kostet nichts. Hell braucht Öl, reicht weiter und macht Geister doppelt so schnell zu Freunden. */
  const LAMP = [
    { r: 5.6, half: 32, use: 0, chg: 1.0 },
    { r: 8.2, half: 42, use: 2.5, chg: 2.0 }
  ];

  /* Charakter pro Typ: ab wann er das Kind bemerkt, wie nah er kommt, Tempo beim Schleichen und beim Huschen. */
  const TEMPER = {
    1: { notice: 5, watch: 2.2, walk: 0.9, run: 2.6 },
    2: { notice: 5, watch: 2.4, walk: 1.2, run: 3.0 },
    3: { notice: 3.5, watch: 99, walk: 0.7, run: 2.2 }
  };
  /* Schwierigkeit: flee = so oft huscht ein Geist davon, far = so weit vom Platz in der Karte versteckt er sich. */
  const TRICKY = [
    { hide: false, flee: { 1: 0, 2: 0, 3: 0 }, far: 0, wait: 1 },
    { hide: true, flee: { 1: 1, 2: 1, 3: 1 }, far: 6, wait: 4 },
    { hide: true, flee: { 1: 1, 2: 2, 3: 2 }, far: 10, wait: 7 }
  ];
  /* Jeder Typ will anders angeleuchtet werden. Im einfachen Level (hide: false) gelten nur die freundlichen Seiten davon.
     Flüsterer: ruhig stehen bleiben. Hüpfer: CATCHES-mal nach dem Landen erwischen. Schüchterner: normales Licht und Abstand. */
  const CATCHES = 3, CATCH_TIME = 0.2, CALM = 1.25, RESTLESS = 0.4, GLARE = 1.2, SHY_NEAR = 1.5;
  /* Was ein Freund als Begleiter kann, pro Typ */
  const CAN = { 1: 'Er spürt Geheimwände und fliegt voraus.', 2: 'Er springt über Gitter und holt, was dahinter liegt.', 3: 'Er schlüpft durch schmale Spalten und öffnet sie von innen.' };
  const HELP_NEAR = 2.2; /* So nah muss das Kind bei Gitter oder Spalt stehen. */
  const JOY = 2.2; /* So viele Sekunden feiert ein neuer Freund. */
  const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  let map = [], start = [], MW = 0, MH = 0;
  let tricky = TRICKY[1], helpAt = 0, helpT = 0, helpThink = 0, helpGoal = null;
  let px = 1.5, py = 1.5, ang = 0, dirX = 1, dirY = 0;
  let third = true, camBack = 2;
  let oil = OIL_MAX, lightLvl = 0, keyCount = 0, stars = 0, starTotal = 0;
  let tint = TINTS[0], hat = null, chests = 0, chestTotal = 0, finds = 0, findTotal = 0, findHint = {};
  let items = [], ghosts = [], friends = 0, showExit = false;
  let exitPos = [0, 0], asked = false;
  let time = 0, walkPhase = 0, moving = false;
  /* mood: bei (neben dem Kind), jagt (Schmetterling), kopf (sitzt auf dem Kopf), schlaeft, schreck */
  let funki = { x: 0, y: 0, h: 0.72, dir: 0, mood: 'bei' }, funkiSide = -1;
  let idle = 0, lastAng = 0, moodT = 0, chaseCd = 0, scareCd = 0, prey = null;
  let lastProgress = 0, hintIdx = 0;
  let lamp = LAMP[1], lampR = 5.6, cosHalf = 0.85, lampI = 1;
  let bubbleTimer = 0, heard = [], heardAt = 0, hold = 0;
  let secret = null, slabs = [], fences = [], helper = null, spotT = 0;
  let pushCd = 0, shove = null, fauna = { list: [] };
  /* Lichträtsel: siehe lightPlan in levels.js. chimes sind nach Grösse geordnet. */
  let light = null, feast = null;
  const said = {};
  const keys = {};
  /* Joystick: x dreht (rechts positiv), y läuft (vorwärts positiv), je -1 bis 1 */
  const stick = { x: 0, y: 0 };
  const SPEEDS = [
    { name: 'Langsam', move: 1.1, turn: 0.85 },
    { name: 'Normal', move: 1.6, turn: 1.25 },
    { name: 'Schnell', move: 2.4, turn: 2.0 }
  ];
  let speedIdx = 1, velF = 0, velS = 0, angVel = 0;

  function isSolid(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= MW || cy >= MH) return true;
    const c = map[cy][cx];
    return c === '#' || c === 'B' || c === 'D' || c === 'E' || c === '%' || c === 'X' || c === 'G' || Levels.POSTS.indexOf(c) >= 0;
  }
  /* Über das Gitter (G) sieht und leuchtet man hinweg, nur laufen geht nicht. */
  function isOpaque(cx, cy) { return isSolid(cx, cy) && !(map[cy] && map[cy][cx] === 'G'); }
  const slabAt = (x, y) => slabs.find((s) => s.x === x && s.y === y);
  function isSolidR(x, y, r) {
    return isSolid(Math.floor(x - r), Math.floor(y - r)) || isSolid(Math.floor(x + r), Math.floor(y - r)) ||
      isSolid(Math.floor(x - r), Math.floor(y + r)) || isSolid(Math.floor(x + r), Math.floor(y + r));
  }
  function los(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 0.15);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (isOpaque(Math.floor(x0 + (x1 - x0) * t), Math.floor(y0 + (y1 - y0) * t))) return false;
    }
    return true;
  }

  /* Freie Sicht auf etwas, das selbst ein festes Feld ist: Geprüft wird nur bis knapp davor. */
  function losPost(x, y) {
    const d = Math.hypot(x - px, y - py), k = Math.max(0, d - 0.75) / (d || 1);
    return los(px, py, px + (x - px) * k, py + (y - py) * k);
  }

  function setDir() { dirX = Math.cos(ang); dirY = Math.sin(ang); }

  /* Jeder Text bleibt so lange, dass man ihn lesen kann, und lässt sich mit repeat() zurückholen. */
  function show(who, text, ms) {
    bubbleTimer = Math.max(ms || 5200, 2000 + text.length * 55);
    emit('say', { who: who, text: text });
  }
  function say(who, text, ms) {
    heard = heard.filter((o) => o.text !== text).slice(-7);
    heard.push({ who: who, text: text });
    heardAt = heard.length - 1; hold = 0;
    show(who, text, ms);
  }
  /* Kurze Meldung, zum Beispiel zum Tempo. Man muss sie nicht nochmals lesen. */
  function note(text, ms) {
    heardAt = heard.length; bubbleTimer = ms || 1800;
    emit('say', { who: 'Funki', text: text });
  }
  /* Zeigt den letzten Text nochmals. Steht er gerade da, kommt der davor. */
  function repeat() {
    if (!heard.length) return;
    heardAt = ((bubbleTimer > 0 ? heardAt : heard.length) - 1 + heard.length) % heard.length;
    show(heard[heardAt].who, heard[heardAt].text);
  }
  function hush() { if (bubbleTimer > 0) { bubbleTimer = 0; hold = 0; emit('sayEnd'); } }

  function sayOnce(id, who, text, ms) {
    if (hold > 0) return; /* Ein Geist erzählt gerade. */
    if (said[id] && time - said[id] < 25) return;
    said[id] = time;
    say(who, text, ms);
  }

  /* So weit kann die Kamera hinter das Kind, ohne in einer Wand zu stecken. */
  function cameraRoom() {
    if (!third) return 0;
    let t = 0.1;
    for (; t <= 2.0; t += 0.05) { if (isSolidR(px - dirX * t, py - dirY * t, 0.14)) break; }
    return Math.max(0, t - 0.1);
  }

  /* ---------- Funki ---------- */

  /* Fliegt geradeaus von x0, y0 nach x1, y1 und hält vor Wänden, Regalen und Türen an. */
  function fly(x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.04));
    for (let i = 1; i <= n; i++) {
      if (isSolidR(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, 0.2)) { x1 = x0 + (x1 - x0) * (i - 1) / n; y1 = y0 + (y1 - y0) * (i - 1) / n; break; }
    }
    return [x1, y1];
  }

  /* Platz neben dem Kind. Steht die Kamera nah, fliegt Funki weiter vorn, damit man ihn sieht.
     Ist auf seiner Seite eine Wand, wechselt er auf die andere. side: -1 links, 1 rechts. */
  function funkiSpot() {
    const ahead = Math.max(0.1, 1.3 - camBack), a = fly(px, py, px + dirX * ahead, py + dirY * ahead);
    const beside = (s) => fly(a[0], a[1], a[0] - dirY * 0.55 * s, a[1] + dirX * 0.55 * s);
    const room = (p) => Math.hypot(p[0] - a[0], p[1] - a[1]);
    const here = beside(funkiSide);
    if (room(here) >= 0.3) return here;
    const other = beside(-funkiSide);
    if (room(other) < room(here) + 0.1) return here;
    funkiSide = -funkiSide;
    return other;
  }

  /* Was Funki gerade macht. Hilft er beim Suchen, geht das immer vor. */
  function chirp(id, text) { if (bubbleTimer > 0 || said[id]) return; said[id] = time || 0.01; note(text, 3000); }
  function funkiMood(dt) {
    const still = !moving && Math.abs(ang - lastAng) < 0.0005 && !Object.keys(keys).some((k) => keys[k]);
    lastAng = ang;
    idle = still ? idle + dt : 0;
    chaseCd -= dt; scareCd -= dt; moodT -= dt;
    if (helpGoal || (feast && feast.lit)) { funki.mood = 'bei'; return; }
    if (funki.mood === 'schreck' && moodT > 0) return;
    if (funki.mood === 'jagt' && moodT > 0 && Math.hypot(prey.x - px, prey.y - py) < 3.2 && los(px, py, prey.x, prey.y)) return;
    if (funki.mood === 'schlaeft' && !still) chirp('wach', 'Huch! Bin ich eingeschlafen?');
    const sits = idle > 5;
    if (!sits && scareCd <= 0) {
      const a = fauna.list.find((o) => o.kind !== 'schmetterling' && (!o.main || o.bond === 'fremd') && Math.hypot(o.x - funki.x, o.y - funki.y) < 0.75);
      if (a) {
        funki.mood = 'schreck'; moodT = 1.1; scareCd = 15; funkiSide = -funkiSide;
        emit('sound', 'huch', funki); chirp('schreck', 'Huch! Da ist ' + Fauna.KINDS[a.kind].name + '!');
        return;
      }
    }
    if (idle < 12 && chaseCd <= 0) {
      prey = fauna.list.find((o) => o.kind === 'schmetterling' && Math.hypot(o.x - px, o.y - py) < 2.6 && los(px, py, o.x, o.y));
      if (prey) { funki.mood = 'jagt'; moodT = 4; chaseCd = 16; chirp('jagd', 'Oh, ein Schmetterling! Warte auf mich!'); return; }
    }
    funki.mood = idle > 12 ? 'schlaeft' : sits ? 'kopf' : 'bei';
  }
  /* Wohin er fliegt: [x, y, Höhe] */
  function funkiGoal() {
    const m = funki.mood;
    if (feast && feast.lit) return [feast.x, feast.y, 1.75];
    if (helpGoal) return [helpGoal[0], helpGoal[1], 0.72];
    if (m === 'jagt') return [prey.x + 0.28 * Math.cos(time * 3.5), prey.y + 0.28 * Math.sin(time * 3.5), prey.h + 0.08];
    /* In der Ego-Sicht sieht man den Kopf nicht. Dann sitzt er auf der Laterne. */
    if (m === 'kopf' || m === 'schlaeft') return third ? [px - dirX * 0.01, py - dirY * 0.01, 0.655] : [px + dirX * 0.36 - dirY * 0.2, py + dirY * 0.36 + dirX * 0.2, 0.53];
    const s = funkiSpot();
    return [s[0], s[1], m === 'schreck' ? 1.0 : 0.72];
  }

  /* ---------- Level laden ---------- */

  /* difficulty: 0 = einfach, 1 = mittel (auch für eigene Levels), 2 = knifflig
     first: mit welchem Namen es losgeht, damit jedes Level andere Geister hat */
  function loadLevel(parsed, difficulty, first) {
    tricky = TRICKY[difficulty === undefined ? 1 : Math.max(0, Math.min(TRICKY.length - 1, difficulty))];
    start = parsed.rows; map = parsed.rows.map((r) => r.split(''));
    MH = map.length; MW = map[0].length;
    items = []; ghosts = []; slabs = []; fences = []; helper = null; spotT = 0; starTotal = 0; chests = 0; chestTotal = 0; finds = 0; findTotal = 0; findHint = {};
    let sx = 1.5, sy = 1.5;
    const n0 = first || 0, names = { 1: n0, 2: n0, 3: n0, M: n0, L: n0, F: n0 };
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const c = map[y][x];
      if (c === 'S') { sx = x + 0.5; sy = y + 0.5; map[y][x] = '.'; }
      else if (c === 'K' || c === 'O' || c === '*' || c === 'T') {
        items.push({ type: c, x: x + 0.5, y: y + 0.5, taken: false, seed: Math.random() * 6 });
        if (c === '*') starTotal++;
        if (c === 'T') chestTotal++;
        map[y][x] = '.';
      } else if (FIND_KIND[c]) {
        /* hx, hy: Platz des Falters. prog: wie weit die Blume offen ist. */
        items.push({ type: c, x: x + 0.5, y: y + 0.5, hx: x + 0.5, hy: y + 0.5, taken: false, prog: 0, seed: Math.random() * 6, find: ((list) => list[names[c]++ % list.length])(FINDS.filter((f) => f.kind === FIND_KIND[c])) });
        findTotal++;
        map[y][x] = '.';
      } else if (c === '1' || c === '2' || c === '3') {
        const type = +c;
        const g = {
          type: type, x: x + 0.5, y: y + 0.5, prog: 0, friend: false, joy: 1, seed: Math.random() * 6,
          hopH: 0, grounded: true, hidden: false, state: 'neugierig', nest: [x, y], home: [x, y], path: [], dir: 0,
          fled: 0, trust: 0, catches: 0, caught: false, litFor: 0, glare: 0, dazzled: false, wait: tricky.wait, think: 0, away: 0, scare: 0, giggle: 0, giggleIn: 1.5 + type * 0.5, shelf: null, play: false, follow: 0, job: null, spot: null, sense: 0, leap: 0, hears: false, beat: null, ox: 0, oy: 0, name: NAMES[type][names[type] % 3],
          story: STORY[type][names[type] % 3], rate: type === 1 ? 0.8 : type === 2 ? 1.4 : 0.7
        };
        names[type]++;
        ghosts.push(g);
        map[y][x] = '.';
      } else if (c === 'G') {
        fences.push({ x: x, y: y, alongY: isSolid(x, y - 1) && isSolid(x, y + 1) });
      } else if (c === '%' || c === 'P') {
        /* look: sieht aus wie ein Regal, wenn eines daneben steht, sonst wie die Wand */
        const shelf = SIDES.some((d) => (parsed.rows[y + d[1]] || '').charAt(x + d[0]) === 'B');
        /* Ein Spalt (gap) geht nur von innen auf, sonst ist er gebaut wie eine Geheimwand. */
        slabs.push({ x: x, y: y, look: shelf ? 'B' : '#', gap: c === 'P', push: 0, near: 0, moving: false, open: 0 });
        map[y][x] = '%';
      } else if (c === 'E') { exitPos = [x + 0.5, y + 0.5]; }
    }
    light = makeLight(parsed); feast = null; shove = null;
    px = sx; py = sy;
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    let best = 0, bestLen = -1;
    dirs.forEach(function (d, i) {
      let n = 0;
      while (!isSolid(Math.floor(sx + d[0] * (n + 1)), Math.floor(sy + d[1] * (n + 1))) && n < 30) n++;
      if (n > bestLen) { bestLen = n; best = i; }
    });
    ang = Math.atan2(dirs[best][1], dirs[best][0]);
    setDir();
    oil = OIL_MAX; lightLvl = 0; keyCount = 0; stars = 0; friends = 0; showExit = false; asked = false;
    time = 0; lastProgress = 0; hintIdx = 0; pushCd = 0; velF = 0; velS = 0; angVel = 0;
    camBack = cameraRoom();
    funkiSide = -1;
    const f = funkiSpot();
    funki.x = f[0]; funki.y = f[1]; funki.h = 0.72; funki.dir = ang; funki.mood = 'bei';
    idle = 0; lastAng = ang; moodT = 0; chaseCd = 3; scareCd = 3; prey = null;
    for (const k in said) delete said[k];
    bubbleTimer = 0; heard = []; heardAt = 0; hold = 0; secret = null;
    helpAt = 0; helpT = 0; helpGoal = null;
    ghosts.forEach(function (g) {
      if (!tricky.hide && g.type !== 3) return;
      const nest = tricky.hide && findNest(g, 0, tricky.far, 0);
      if (nest) { g.x = nest.x + 0.5; g.y = nest.y + 0.5; }
      settle(g);
    });
    fauna = Fauna.create({ map: map, px: px, py: py, isSolid: isSolid, flood: flood }, parsed.theme);
    updateLamp();
  }

  /* ---------- Laterne ---------- */

  function updateLamp() {
    if (oil <= 0) lightLvl = 0;
    lamp = LAMP[lightLvl];
    const dip = Math.pow(Math.max(0, Math.sin(time * 1.3) * Math.sin(time * 3.1 + 1)), 6) * 0.14;
    const fl = 1 + 0.035 * Math.sin(time * 9) + 0.025 * Math.sin(time * 23.3) + 0.02 * Math.sin(time * 4.1 + 2) - dip;
    lampI = fl;
    lampR = lamp.r;
    cosHalf = Math.cos(lamp.half * Math.PI / 180);
  }

  /* ---------- Spielablauf ---------- */

  function blockedByGhost(x, y) {
    for (const g of ghosts) {
      /* Nur wer stehen bleibt, steht im Weg. So versperrt kein scheuer Geist einen Gang. */
      if (g.state !== 'zutraulich' || g.type === 3) continue;
      const nd = Math.hypot(x - g.x, y - g.y);
      if (nd < 0.5 && nd < Math.hypot(px - g.x, py - g.y)) return true;
    }
    return false;
  }

  function tryMove(nx, ny) {
    const r = 0.22;
    if (!isSolidR(nx, py, r) && !blockedByGhost(nx, py)) px = nx;
    if (!isSolidR(px, ny, r) && !blockedByGhost(px, ny)) py = ny;
  }

  function progress() { lastProgress = time; }

  function befriend(g) {
    g.friend = true; g.prog = 1; g.hidden = false; g.dazzled = false; g.state = 'freund'; g.joy = 0; g.follow = 14; g.path = []; g.think = 0; g.giggle = 0;
    friends++;
    if (!helper) helper = g;
    progress();
    emit('sound', 'friend');
    emit('friend', g);
    say(g.name, g.story, 7000);
    hold = 5000;
    if (g.type === 3) { showExit = true; emit('exitKnown'); }
    if (g.type === 2) g.hopAmp = 0.12;
    oil = Math.min(OIL_MAX, oil + 8);
  }

  /* Immer nur ein Freund ist Begleiter. Er kommt von überall her, das Kind muss ihn nicht abholen. */
  function choose(g) {
    if (!g.friend || feast) return;
    if (helper && helper !== g) { helper.follow = 0; helper.hears = false; helper.spot = null; }
    helper = g;
  }
  function nextHelper() {
    const list = ghosts.filter((g) => g.friend);
    if (feast) return;
    if (!list.length) { note('Dein erster Freund kommt als Begleiter mit. Such einen Geist!', 3000); return; }
    choose(list[(list.indexOf(helper) + 1) % list.length]);
    said['can' + helper.type] = time || 0.01;
    emit('sound', 'call');
    note((list.length > 1 ? helper.name + ' kommt jetzt mit. ' : helper.name + ' ist bei dir. ') + CAN[helper.type], 3800);
  }

  /* Antippen: Freunde erzählen ihre Geschichte nochmals und kommen mit, bei den anderen hilft Funki. */
  function talk(g) {
    if (g.friend) {
      choose(g); emit('sound', 'giggle', g); say(g.name, g.story, 7000); hold = 5000; }
    else if (g.hidden) say('Funki', 'Da schauen zwei Augen aus dem Dunkeln! Leuchte sie an.', 4000);
    else if (g.type === 2) say('Funki', 'Das ist ' + g.name + '. Er spielt gern Fangen! Erwische ihn dreimal mit dem Licht, wenn er gelandet ist.', 5000);
    else if (g.type === 1) say('Funki', 'Das ist ' + g.name + '. Er mag es ruhig. Bleib stehen und leuchte ihn an.', 4500);
    else say('Funki', 'Das ist ' + g.name + '. Er mag sanftes Licht und etwas Abstand.', 4500);
  }
  /* Der Geist, den das Kind gerade anschaut, oder null */
  function facing() {
    let best = null, bestC = 0.92;
    for (const g of ghosts) {
      const dx = g.x - px, dy = g.y - py, d = Math.hypot(dx, dy) || 0.01, c = (dx * Math.cos(ang) + dy * Math.sin(ang)) / d;
      if (d < 7 && c > bestC && los(px, py, g.x, g.y)) { best = g; bestC = c; }
    }
    return best;
  }

  /* Leuchtet die Laterne gerade auf diesen Punkt? */
  function lights(x, y) {
    const dx = x - px, dy = y - py, d = Math.hypot(dx, dy);
    return d < 0.35 || (d < lampR * 0.9 && (dx * dirX + dy * dirY) / d > cosHalf && los(px, py, x, y));
  }
  /* Kristalle hebt man auf, Blumen blühen im Licht auf, Falter fliegen zum Licht. */
  function updateFind(it, dt) {
    const lit = it.type !== 'M' && lights(it.x, it.y), d = Math.hypot(it.x - px, it.y - py);
    if (it.type !== 'M' && !findHint[it.type] && bubbleTimer <= 0 && d < 3 && los(px, py, it.x, it.y)) {
      findHint[it.type] = true;
      say('Funki', it.type === 'L' ? 'Schau, eine Knospe! Leuchte sie an, dann blüht sie auf.' : 'Da flattert ein Leuchtfalter! Leuchte ihn an, dann kommt er zu dir.', 4500);
    }
    if (it.type === 'M') { if (d >= 0.55) return; }
    else if (it.type === 'L') {
      if (it.prog < 1) it.prog = lit ? Math.min(1, it.prog + dt * lamp.chg * 0.6) : Math.max(0, it.prog - dt * 0.2);
      if (it.prog < 1) return;
    } else {
      const tx = lit ? px : it.hx, ty = lit ? py : it.hy, gap = Math.hypot(tx - it.x, ty - it.y), go = Math.min(gap, dt * (lit ? 1.1 : 0.5));
      if (gap > 0.01 && !(lit && d < 0.4)) { const p = fly(it.x, it.y, it.x + (tx - it.x) / gap * go, it.y + (ty - it.y) / gap * go); it.x = p[0]; it.y = p[1]; }
      if (d >= 0.5) return;
    }
    /* Erzählt gerade ein Geist, wartet das Fundstück. */
    if (hold > 0) return;
    collect(it);
  }

  /* Was im Level noch offen ist, oder null. Geheimwände zählen nicht, sie bleiben geheim. */
  function missing() {
    const m = { ghosts: ghosts.length - friends, stars: starTotal - stars, chests: chestTotal - chests, finds: findTotal - finds };
    return m.ghosts || m.stars || m.chests || m.finds ? m : null;
  }
  /* Am Ausgang: Fehlt noch etwas, fragt das Spiel zuerst. Erst wer weggeht und wiederkommt, wird nochmals gefragt.
     Liefert true, wenn das Spiel anhält. */
  function atExit() {
    if (feast && feast.light < 1) { sayOnce('feast', 'Funki', 'Noch nicht gehen! Komm mit mir in die Mitte, unter den grossen Leuchter.', 5000); return false; }
    const open = missing();
    if (asked) {
      if (open || hold > 0) return false;
      emit('win'); return true;
    }
    if (!open) { emit('win'); return true; }
    asked = true;
    emit('leave', open);
    return true;
  }

  /* Der Schubs vom Hüpfer gleitet, damit das Bild nicht springt. */
  const SHOVE = 0.3;
  function slide(dt) {
    if (!shove) return;
    const ease = (t) => t * t * (3 - 2 * t), was = ease(shove.t / SHOVE);
    shove.t = Math.min(SHOVE, shove.t + dt);
    const k = ease(shove.t / SHOVE) - was, nx = px + shove.x * k, ny = py + shove.y * k;
    if (!isSolidR(nx, py, 0.22)) px = nx;
    if (!isSolidR(px, ny, 0.22)) py = ny;
    if (shove.t >= SHOVE) shove = null;
  }

  /* Einsammeln, vom Kind oder vom Hüpfer. Was in der Truhe ist, entscheidet game.js. */
  function collect(it) {
    it.taken = true; it.opened = time; progress();
    if (it.find) { it.prog = 1; finds++; emit('sound', 'find'); emit('find', it); }
    else if (it.type === 'T') { chests++; oil = Math.min(OIL_MAX, oil + 30); emit('sound', 'chest'); emit('chest', it); }
    else {
      emit('sound', { K: 'key', O: 'oil', '*': 'star' }[it.type]);
      if (it.type === 'K') { keyCount++; say('Funki', 'Ein Schlüssel! Damit kannst du eine Tür öffnen.', 4000); }
      else if (it.type === 'O') { oil = Math.min(OIL_MAX, oil + 50); say('Funki', 'Öl! Tipp auf die Laterne oder drück 2, dann leuchtet sie ganz hell.', 3500); }
      else { stars++; say('Funki', 'Ein Stern! ' + stars + ' von ' + starTotal + '.', 2500); }
    }
  }

  function update(dt) {
    time += dt;
    slide(dt);
    const sp = SPEEDS[speedIdx];
    const turn = Math.max(-1, Math.min(1, (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + stick.x));
    angVel += (turn * sp.turn - angVel) * Math.min(1, dt * 9);
    ang += angVel * dt;
    setDir();
    let fwd = (keys.up ? 1 : 0) - (keys.down ? 0.7 : 0) + stick.y * (stick.y < 0 ? 0.7 : 1);
    let str = ((keys.sr ? 1 : 0) - (keys.sl ? 1 : 0)) * 0.8;
    const tl = Math.hypot(fwd, str);
    if (tl > 1) { fwd /= tl; str /= tl; }
    velF += (fwd * sp.move - velF) * Math.min(1, dt * 8);
    velS += (str * sp.move - velS) * Math.min(1, dt * 8);
    const speedNow = Math.hypot(velF, velS);
    moving = speedNow > 0.12;
    if (moving) {
      const x0 = px, y0 = py, foot = Math.floor(walkPhase / Math.PI);
      tryMove(px + (dirX * velF - dirY * velS) * dt, py + (dirY * velF + dirX * velS) * dt);
      walkPhase += dt * speedNow * 3.6;
      /* Wer gegen eine Wand drückt, macht keine Schritte. */
      if (Math.floor(walkPhase / Math.PI) !== foot && Math.hypot(px - x0, py - y0) > dt * 0.1) emit('sound', 'step');
    }

    if (lightLvl && oil > 0) {
      oil = Math.max(0, oil - lamp.use * dt);
      if (oil <= 0) { emit('sound', 'dim'); say('Funki', NO_OIL, 5000); }
    }
    updateLamp();

    camBack += (cameraRoom() - camBack) * Math.min(1, dt * 10);

    updateHelp(dt);
    funkiMood(dt);
    const goal = funkiGoal(), fk = Math.min(1, dt * (funki.mood === 'schreck' ? 8 : 4));
    /* Funki bleibt immer in freier Sicht zum Kind, also nie in oder hinter einer Wand. */
    const fp = fly(px, py, funki.x + (goal[0] - funki.x) * fk, funki.y + (goal[1] - funki.y) * fk);
    const look = (funki.mood === 'jagt' ? Math.atan2(prey.y - funki.y, prey.x - funki.x) : ang) - funki.dir;
    funki.dir += Math.atan2(Math.sin(look), Math.cos(look)) * Math.min(1, dt * 10);
    funki.x = fp[0]; funki.y = fp[1]; funki.h += (goal[2] - funki.h) * fk;

    if (pushCd > 0) pushCd -= dt;
    fauna.update(dt, px, py, child);
    /* Funki stellt Minka vor, sobald gerade niemand spricht. */
    if (fauna.main && fauna.main.bond === 'nah' && !said.minka && bubbleTimer <= 0 && hold <= 0) sayOnce('minka', 'Funki', 'Das ist Minka, die Schlosskatze. Streichle sie: Tipp sie an oder drück H.', 5000);
    if (fauna.main && fauna.main.squint) chirp('blinzelt', 'Das ist Minka zu hell. Sie mag sanftes Licht.');

    if (feast) updateFeast(dt);
    for (const g of ghosts) {
      if (!feast) onPath(g, dt);
      const dx = g.x - px, dy = g.y - py, d = Math.hypot(dx, dy);
      if (g.joy < 1) g.joy = Math.min(1, g.joy + dt / JOY);
      if (g.friend) {
        g.hopH = (g.type === 2 ? 0.14 * Math.abs(Math.sin(time * 4 + g.seed)) : 0.05 + 0.04 * Math.sin(time * 3 + g.seed)) + g.leap;
        continue;
      }
      if (g.type === 2) {
        const ph = (time + g.seed) % 1.8, flew = !g.grounded;
        g.grounded = ph < 0.7;
        /* Man hört ihn landen. Das verrät, wo er ist und wann man ihn erwischt. */
        if (flew && g.grounded && d < 6) emit('sound', 'hop', g);
        g.hopH = g.grounded ? 0 : Math.sin(Math.PI * (ph - 0.7) / 1.1) * 0.42;
        if (d < 0.8 && pushCd <= 0 && g.state !== 'erschrocken') {
          shove = { x: -dx / (d || 1) * 0.9, y: -dy / (d || 1) * 0.9, t: 0 };
          pushCd = 1.4;
          emit('sound', 'boing', g);
          sayOnce('hop', 'Funki', g.name + ' schubst dich! Leuchte ihn an, wenn er gerade gelandet ist.', 5500);
        }
      }
      let lit = false;
      if (d < Math.min(lampR * 0.9, 7) && d > 0.05) {
        const c = (dx * dirX + dy * dirY) / d;
        if (c > cosHalf && los(px, py, g.x, g.y)) lit = true;
      }
      if ((g.type === 2 && !g.grounded) || g.state === 'erschrocken') lit = false;
      if (g.type === 3) lit = dazzle(g, lit, dt);
      if (g.type === 2) catchHopper(g, lit, dt);
      else if (lit) {
        const prox = 1.25 - 0.6 * (d / lampR);
        g.prog += dt * lamp.chg * prox * g.rate * (g.type === 1 ? (!moving ? CALM : tricky.hide ? RESTLESS : 1) : 1);
        if (g.type === 1) {
          if (moving) sayOnce('calm1', 'Funki', g.name + ' mag es ruhig. Bleib stehen, dann wird er schneller bunt.', 4500);
          else sayOnce('lit1', 'Funki', 'Gut! Halte das Licht ruhig auf ihn, bis er bunt wird.', 4500);
        }
        litGhost(g);
      } else if (g.state !== 'erschrocken') g.prog = Math.max(Math.min(g.prog, trust(g)), g.prog - 0.3 * dt);
      /* Versteckte Geister und Schüchterne zeigen nur ihre Augen. */
      g.hidden = g.prog <= trust(g) + 0.05 && ((g.state === 'versteckt' && !g.path.length) || (g.type === 3 && g.state === 'neugierig'));
      if (g.prog >= 1) befriend(g);
    }

    if (!feast) spread(dt);
    if (secret) updateSecret(dt);
    updateSlabs(dt);
    if (!feast) updateSpots(dt);
    if (light) updateLight(dt);

    for (const it of items) {
      if (it.taken) continue;
      if (it.find) { updateFind(it, dt); continue; }
      if (it.type === 'T') {
        /* Die Truhe geht auf, bleibt aber stehen. */
        if (Math.hypot(it.x - px, it.y - py) > 0.8 || !los(px, py, it.x, it.y)) continue;
        collect(it);
        continue;
      }
      if (Math.hypot(it.x - px, it.y - py) < 0.55) collect(it);
    }

    if (asked && Math.hypot(exitPos[0] - px, exitPos[1] - py) > 1.8) asked = false;
    const cxm = Math.floor(px), cym = Math.floor(py);
    for (let yy = cym - 1; yy <= cym + 1; yy++) for (let xx = cxm - 1; xx <= cxm + 1; xx++) {
      if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
      const c = map[yy][xx];
      if (c !== 'D' && c !== 'E') continue;
      const dd = Math.hypot(xx + 0.5 - px, yy + 0.5 - py);
      if (c === 'D' && dd < 1.05) {
        if (keyCount > 0) {
          keyCount--; openDoor(xx, yy);
          say('Funki', 'Die Tür ist offen!', 3000);
        } else if (!keyInReach()) showSecret(xx, yy);
        else sayOnce('nokey', 'Funki', 'Die Tür ist zu. Du brauchst einen Schlüssel. Such etwas Goldenes, das leuchtet.', 5000);
      } else if (c === 'E' && dd < 1.05 && atExit()) return;
    }

    if (time - lastProgress > 40 && !feast) {
      const hints = [
        'Tipp: Tipp auf die Laterne oder drück 2, dann leuchtet sie ganz hell. Das braucht Öl.',
        'Tipp: Geister werden bunt, wenn du sie lange genug anleuchtest.',
        'Tipp: Mit V wechselst du zwischen Schulterblick und Ego-Sicht.',
        'Tipp: Goldene Schlüssel öffnen die leuchtenden Türen.'
      ];
      say('Funki', hints[hintIdx++ % hints.length], 6000);
      lastProgress = time;
    }

    if (hold > 0) hold -= dt * 1000;
    if (bubbleTimer > 0) { bubbleTimer -= dt * 1000; if (bubbleTimer <= 0) emit('sayEnd'); }
  }

  /* ---------- Wege ---------- */

  /* Alle Felder, die man von x, y aus zu Fuss erreicht. path(x, y) ist der kürzeste Weg ohne das Startfeld,
     oder null. avoid(x, y) sperrt Felder zusätzlich. */
  function flood(sx, sy, avoid) {
    const dist = new Int16Array(MW * MH).fill(-1), prev = new Int16Array(MW * MH), cells = [[sx, sy]];
    const has = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH && dist[y * MW + x] >= 0;
    dist[sy * MW + sx] = 0;
    for (let i = 0; i < cells.length; i++) for (const d of SIDES) {
      const cx = cells[i][0], cy = cells[i][1], x = cx + d[0], y = cy + d[1];
      if (isSolid(x, y) || dist[y * MW + x] >= 0 || (avoid && avoid(x, y))) continue;
      dist[y * MW + x] = dist[cy * MW + cx] + 1; prev[y * MW + x] = cy * MW + cx;
      cells.push([x, y]);
    }
    return {
      cells: cells, has: has,
      dist: (x, y) => dist[y * MW + x],
      path: function (x, y) {
        if (!has(x, y)) return null;
        const out = [];
        for (let i = y * MW + x; dist[i] > 0; i = prev[i]) out.unshift([i % MW, Math.floor(i / MW)]);
        return out;
      }
    };
  }

  /* Geister weichen einander zur Seite aus (ox, oy). Ihr Weg selbst bleibt auf der Feldmitte: pathSpot. */
  const pathSpot = (o) => [o.x - (o.ox || 0), o.y - (o.oy || 0)];
  const cellOf = (o) => pathSpot(o).map(Math.floor);

  /* Ein neuer Weg beginnt in der Feldmitte, sonst schneidet der Geist eine Wandecke. */
  function setPath(g, path) {
    const c = cellOf(g);
    g.path = path.slice();
    if (!path.length || Math.abs(path[0][0] === c[0] ? pathSpot(g)[0] - c[0] - 0.5 : pathSpot(g)[1] - c[1] - 0.5) > 0.02) g.path.unshift(c);
  }
  function walk(g, speed, dt) {
    let left = speed * dt;
    while (g.path.length && left > 0) {
      const dx = g.path[0][0] + 0.5 - g.x, dy = g.path[0][1] + 0.5 - g.y, d = Math.hypot(dx, dy);
      if (d > 0.001) g.dir = Math.atan2(dy, dx);
      if (d <= left) { g.x += dx; g.y += dy; left -= d; g.path.shift(); }
      else { g.x += dx / d * left; g.y += dy / d * left; left = 0; }
    }
  }

  /* ---------- Geister: Abstand ---------- */

  const APART = 0.6, ASIDE = 0.3; /* Abstand zweier Geister, und so weit weicht einer höchstens aus: Dann bleibt er sicher vor der Wand. */
  /* Bewegt den Geist auf seinem Weg, ohne das Ausweichen. */
  function onPath(g, dt) {
    const ox = g.ox, oy = g.oy;
    g.x -= ox; g.y -= oy; g.ox = g.oy = 0;
    behave(g, dt);
    g.x += ox; g.y += oy; g.ox = ox; g.oy = oy;
  }
  /* Stehen oder gehen zwei zu nah beisammen, rückt jeder quer zur Verbindung ein Stück zur Seite. So versperrt keiner dem anderen den Weg. */
  function spread(dt) {
    const at = ghosts.map(pathSpot), want = ghosts.map(() => [0, 0]);
    for (let i = 0; i < ghosts.length; i++) for (let k = i + 1; k < ghosts.length; k++) {
      let dx = at[k][0] - at[i][0], dy = at[k][1] - at[i][1];
      const d = Math.hypot(dx, dy);
      if (d >= APART) continue;
      if (d < 0.05) { dx = Math.cos(ghosts[i].dir); dy = Math.sin(ghosts[i].dir); }
      /* Gleiche Seite, egal wer vorn ist. Sonst tauschen sie beim Kreuzen die Plätze. */
      if (Math.abs(dx) > Math.abs(dy) ? dx < 0 : dy < 0) { dx = -dx; dy = -dy; }
      const n = Math.hypot(dx, dy), side = 0.5 * Math.sqrt(APART * APART - d * d);
      want[i][0] -= dy / n * side; want[i][1] += dx / n * side;
      want[k][0] += dy / n * side; want[k][1] -= dx / n * side;
    }
    const most = 2 * dt, clamp = (v, m) => Math.max(-m, Math.min(m, v));
    /* Bei dreien rutscht einer sonst in den nächsten: ein paarmal nachrücken. */
    for (let n = 0; n < 4; n++) for (let i = 0; i < ghosts.length; i++) for (let k = i + 1; k < ghosts.length; k++) {
      const a = want[i], b = want[k], dx = at[k][0] + b[0] - at[i][0] - a[0], dy = at[k][1] + b[1] - at[i][1] - a[1], d = Math.hypot(dx, dy);
      if (d >= APART || d < 0.001) continue;
      const push = (APART - d) / 2 / d;
      a[0] = clamp(a[0] - dx * push, ASIDE); a[1] = clamp(a[1] - dy * push, ASIDE);
      b[0] = clamp(b[0] + dx * push, ASIDE); b[1] = clamp(b[1] + dy * push, ASIDE);
    }
    ghosts.forEach(function (g, i) {
      /* Wer gerade hilft, muss genau durch Gitter und Spalt passen. */
      const w = g.job ? [0, 0] : want[i], ox = g.ox + clamp(clamp(w[0], ASIDE) - g.ox, most), oy = g.oy + clamp(clamp(w[1], ASIDE) - g.oy, most);
      g.ox = ox; g.oy = oy; g.x = at[i][0] + ox; g.y = at[i][1] + oy;
    });
  }
  /* Nahe beim Kind stellt sich jeder hinten an, statt in den Vordermann zu laufen. Nur der Begleiter darf vorbei. */
  function queued(g, d) {
    if (d > 3.5) return false;
    const a = pathSpot(g);
    return ghosts.some(function (o) {
      const b = pathSpot(o), od = Math.hypot(b[0] - px, b[1] - py);
      return o !== g && !o.job && od < d - 0.05 && Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.75;
    });
  }

  /* ---------- Geister: Verhalten ---------- */

  /* versteckt → neugierig → erschrocken (huscht ins nächste Versteck) → … → zutraulich → freund.
     Geister laufen nur über freien Boden, darum bleibt jeder erreichbar. */

  /* Wie gut versteckt ein Feld? Nischen und Sackgassen zählen am meisten, Regale helfen. 0 = kein Versteck. */
  function nook(x, y) {
    const c = SIDES.map((d) => (isOpaque(x + d[0], y + d[1]) ? map[y + d[1]][x + d[0]] : ''));
    const n = c.filter(Boolean).length;
    if (c.indexOf('D') >= 0 || c.indexOf('E') >= 0 || items.some((it) => !it.taken && Math.floor(it.x) === x && Math.floor(it.y) === y)) return 0;
    if (n === 2 && !!c[0] === !!c[1]) return 0; /* Durchgang */
    return (n >= 3 ? 3 : n === 2 ? 2 : 0) + (c.indexOf('B') >= 0 ? 1.5 : 0);
  }

  /* Bestes Versteck, das min bis max Schritte entfernt ist, ausser Sicht und nicht am Kind vorbei. */
  function findNest(g, min, max, ideal) {
    const c = cellOf(g), area = flood(c[0], c[1], (x, y) => Math.hypot(x + 0.5 - px, y + 0.5 - py) < 1.3);
    let best = null, bestScore = -1e9;
    for (const p of area.cells) {
      const x = p[0], y = p[1], n = area.dist(x, y), k = nook(x, y);
      if (n < min || n > max || !k || los(px, py, x + 0.5, y + 0.5)) continue;
      if (ghosts.some((o) => o !== g && o.nest[0] === x && o.nest[1] === y)) continue;
      const score = k - Math.abs(n - ideal) * 0.15;
      if (score > bestScore) { bestScore = score; best = { x: x, y: y, path: area.path(x, y) }; }
    }
    return best;
  }

  /* Das Vertrauen aus früheren Begegnungen bleibt. Beim Hüpfer zählt, wie oft er schon erwischt wurde. */
  function trust(g) { return g.type === 2 ? g.catches / CATCHES : g.trust; }

  /* Fangen: Pro Landung zählt ein Treffer. Danach hüpft er davon, beim dritten Mal wird er ein Freund. */
  function catchHopper(g, lit, dt) {
    if (!g.grounded) { g.caught = false; g.litFor = 0; }
    if (lit) litGhost(g);
    if (lit && !g.caught && g.catches < CATCHES && (g.litFor += dt * lamp.chg) >= CATCH_TIME) {
      g.caught = true; g.catches++;
      progress();
      const left = CATCHES - g.catches;
      if (left) emit('sound', 'note' + left, g);
      if (left && g.fled < tricky.flee[2]) startle(g);
      else if (left) {
        calm(g);
        if (tricky.hide) hopAside(g, 4.5);
        if (hold <= 0) note('Erwischt! Noch ' + (left === 1 ? 'einmal' : 'zweimal') + '.', 2000);
      }
    }
    const goal = trust(g);
    g.prog = g.prog < goal ? Math.min(goal, g.prog + dt * 1.5) : Math.max(goal, g.prog - 0.3 * dt);
  }

  /* Helles Licht blendet den Schüchternen: Er macht die Augen zu und huscht dann davon.
     Liefert, ob das Licht ihm gut tut. */
  function dazzle(g, lit, dt) {
    g.dazzled = lit && lightLvl > 0 && tricky.hide;
    if (!g.dazzled) { g.glare = Math.max(0, g.glare - dt); return lit; }
    g.glare += dt;
    sayOnce('glare', 'Funki', 'Das ist ' + g.name + ' zu hell! Tipp auf die Laterne oder drück 1, dann leuchtet sie sanft.', 5000);
    if (g.glare > GLARE && g.fled < tricky.flee[3]) { g.glare = 0; g.dazzled = false; startle(g); }
    return false;
  }

  function settle(g) {
    const c = cellOf(g);
    g.state = 'versteckt'; g.nest = c; g.path = []; g.wait = tricky.wait; g.think = 0; g.away = 0;
    const d = SIDES.find((o) => isSolid(c[0] + o[0], c[1] + o[1]) && map[c[1] + o[1]][c[0] + o[0]] === 'B');
    g.shelf = d ? [c[0] + d[0], c[1] + d[1]] : null;
    g.hidden = true;
  }

  function startle(g) {
    const nest = findNest(g, 3, 12, 5);
    /* Kein Versteck in Reichweite: Dann traut er sich gleich. */
    if (!nest) { g.fled = tricky.flee[g.type]; calm(g); return; }
    g.state = 'erschrocken'; g.scare = 0.4; g.fled++; g.nest = [nest.x, nest.y];
    setPath(g, nest.path);
    progress();
    if (g.type === 3) return; /* Er flieht leise. Warum, sagt Funki dort, wo er erschrickt. */
    g.trust += 0.2;
    emit('sound', 'startle', g);
    sayOnce('startle', 'Funki', g.name + ' ist noch scheu und versteckt sich. Such ihn noch einmal!', 5000);
  }

  function calm(g) {
    g.state = 'zutraulich'; g.path = [];
    progress();
    if (g.fled) sayOnce('calm', 'Funki', g.name + ' bleibt jetzt stehen. Leuchte weiter!', 4000);
  }

  function litGhost(g) {
    if (g.state === 'versteckt') { g.state = 'neugierig'; g.away = 0; progress(); }
    if (g.state !== 'neugierig') return;
    g.path = [];
    if (g.fled >= tricky.flee[g.type]) calm(g);
    /* Hüpfer und Schüchterner fliehen nicht vor dem Licht an sich, siehe catchHopper und dazzle. */
    else if (g.type === 1 && g.prog >= trust(g) + 0.3) startle(g);
  }

  /* Im einfachen Level schwebt der Flüsterer hin und her. */
  function patrol(g) {
    if (g.type !== 1 || g.path.length) return;
    if (!g.beat) {
      const h = g.home, d = !isSolid(h[0] - 1, h[1]) && !isSolid(h[0] + 1, h[1]) ? [1, 0] : [0, 1];
      g.beat = [1, -1].map(function (s) {
        let x = h[0], y = h[1];
        while (!isSolid(x + d[0] * s, y + d[1] * s)) { x += d[0] * s; y += d[1] * s; }
        return [x, y];
      });
    }
    g.beat.reverse();
    const c = cellOf(g), path = flood(c[0], c[1]).path(g.beat[0][0], g.beat[0][1]);
    if (path && path.length) setPath(g, path);
  }

  function pathToChild(g, max) {
    const c = cellOf(g), path = flood(c[0], c[1]).path(Math.floor(px), Math.floor(py));
    return path && path.length <= max ? path : null;
  }

  function behave(g, dt) {
    const T = TEMPER[g.type], d = Math.hypot(g.x - px, g.y - py);
    g.think -= dt;
    if (g.giggle > 0) g.giggle -= dt;
    if (g.state === 'freund') return follow(g, d, dt);
    if (g.state === 'erschrocken') {
      if (g.scare > 0) g.scare -= dt;
      else { walk(g, T.run, dt); if (!g.path.length) settle(g); }
    } else if (g.state === 'versteckt') {
      if (g.path.length) { walk(g, T.walk, dt); if (!g.path.length) settle(g); return; }
      if (d < 7 && (g.giggleIn -= dt) <= 0) {
        g.giggleIn = 8; g.giggle = 1.3;
        if (g.type !== 3) emit('sound', 'giggle', g);
      }
      if (d < T.notice && (g.wait -= dt) <= 0 && g.think <= 0) {
        g.think = 0.5;
        if (pathToChild(g, 10)) { g.state = 'neugierig'; g.away = 0; g.think = 0; }
      }
    } else if (g.state === 'neugierig') curious(g, T, d, dt);
    else walk(g, T.walk, dt); /* zutraulich: Nur der Hüpfer springt nach jedem Treffer ein Feld weiter. */
  }

  /* Der Hüpfer springt auf ein Feld nebenan, höchstens max vom Kind entfernt. */
  function hopAside(g, max) {
    const c = cellOf(g), open = SIDES.map((o) => [c[0] + o[0], c[1] + o[1]]).filter(function (o) {
      const far = Math.hypot(o[0] + 0.5 - px, o[1] + 0.5 - py);
      return !isSolid(o[0], o[1]) && far > 1.5 && far < max;
    });
    if (open.length) setPath(g, [open[Math.floor(time) % open.length]]);
  }

  function curious(g, T, d, dt) {
    const sees = d < T.notice + 2 && los(px, py, g.x, g.y);
    /* Dem Schüchternen darf man nicht zu nahe kommen. */
    if (g.type === 3 && d < SHY_NEAR && g.fled < tricky.flee[3]) {
      startle(g);
      if (g.state === 'erschrocken') sayOnce('near', 'Funki', 'Huch, das war zu nah! Lass ' + g.name + ' etwas Platz und leuchte von weiter weg.', 5000);
      return;
    }
    if (sees && d <= T.watch) {
      g.away = 0;
      /* Der Hüpfer spielt: Er springt auf ein Feld nebenan. Beim Anleuchten bleibt er stehen. */
      if (g.type === 2 && tricky.hide) {
        if (!g.play) { g.play = true; g.path = []; }
        if (!g.path.length && g.think <= 0) {
          g.think = 2.2;
          hopAside(g, T.watch);
        }
        walk(g, T.walk, dt);
      } else g.path = [];
      return;
    }
    g.play = false;
    if (queued(g, d)) return;
    if (d < T.notice + 2) {
      if (g.think <= 0) {
        g.think = 0.5;
        const path = pathToChild(g, 10);
        if (path) { g.away = 0; setPath(g, path.slice(0, -1)); } else { g.away += 0.5; g.path = []; }
      }
    } else g.away += dt;
    if (g.away > 3 || (!tricky.hide && d >= T.notice + 2)) {
      if (!tricky.hide && g.type !== 3) patrol(g);
      else {
        const nest = findNest(g, 0, 10, 0);
        g.state = 'versteckt'; g.wait = tricky.wait;
        if (nest) { g.nest = [nest.x, nest.y]; setPath(g, nest.path); } else settle(g);
        return;
      }
    }
    walk(g, T.walk, dt);
  }

  /* Ein neuer Freund läuft ein Stück mit und bleibt dann stehen. */
  function follow(g, d, dt) {
    if (g.joy < 1) return;
    if (g.job) { runJob(g, dt); return; }
    const mine = g === helper;
    if (mine && assist(g, dt)) return;
    if (!mine && g.follow <= 0) return;
    g.follow -= dt;
    /* Steht am Platz des Begleiters schon einer, geht er an ihm vorbei bis dicht zum Kind. */
    const busy = mine && d > 0.85 && ghosts.some((o) => o !== g && Math.hypot(pathSpot(o)[0] - g.x, pathSpot(o)[1] - g.y) < APART);
    if (d < 1.4 && !busy) { g.path = []; return; }
    if (!mine && queued(g, d)) return;
    if (g.think <= 0) { g.think = 0.4; const p = pathToChild(g, mine ? 9999 : 20); setPath(g, p ? p.slice(0, -1) : []); }
    walk(g, mine && d > 3 ? 3 : 1.7, dt);
  }

  /* ---------- Freunde als Helfer ---------- */

  /* Das nächste Feld neben x, y, das in area liegt */
  function besideOf(x, y, area) {
    return SIDES.map((d) => [x + d[0], y + d[1]]).filter((c) => area.has(c[0], c[1])).sort((a, b) => area.dist(a[0], a[1]) - area.dist(b[0], b[1]))[0] || null;
  }
  /* Was liegt hinter dem Gitter, wo das Kind nicht hinkommt? { item, front: Feld davor, way: Weg ab dem Gitter } oder null */
  function loot(f) {
    const area = reachable(), front = besideOf(f.x, f.y, area);
    let best = null;
    if (front) for (const d of SIDES) {
      const x = f.x + d[0], y = f.y + d[1];
      if (isSolid(x, y) || area.has(x, y)) continue;
      const back = flood(x, y);
      for (const it of items) {
        const c = cellOf(it);
        if (it.taken || !back.has(c[0], c[1]) || (best && back.dist(c[0], c[1]) >= best.way.length - 2)) continue;
        best = { item: it, front: front, way: [[f.x, f.y], [x, y]].concat(back.path(c[0], c[1])) };
      }
    }
    return best;
  }
  const mid = (o) => ({ x: o.x + 0.5, y: o.y + 0.5 });
  const near = (o, r) => Math.hypot(o.x + 0.5 - px, o.y + 0.5 - py) < r;

  /* Der Begleiter schaut, ob er gerade helfen kann. Liefert true, wenn er beschäftigt ist. */
  function assist(g, dt) {
    if ((g.sense -= dt) <= 0) {
      g.sense = 0.4; g.spot = null;
      const c = cellOf(g), walkable = flood(c[0], c[1]), area = reachable();
      if (g.type === 1) {
        for (const s of slabs) {
          const p = !s.gap && !s.moving && besideOf(s.x, s.y, area);
          if (p && area.dist(p[0], p[1]) <= 6 && (!g.spot || area.dist(p[0], p[1]) < g.spot.d)) g.spot = { slab: s, cell: p, d: area.dist(p[0], p[1]) };
        }
        const way = g.spot && walkable.path(g.spot.cell[0], g.spot.cell[1]);
        if (way) setPath(g, way); else g.spot = null;
      } else if (hold <= 0) {
        for (const o of g.type === 2 ? fences : slabs) {
          if (!near(o, HELP_NEAR) || (g.type === 3 && (!o.gap || o.moving))) continue;
          const job = g.type === 2 ? loot(o) : { slab: o, front: besideOf(o.x, o.y, area), way: [[o.x, o.y]] };
          const way = job && job.front && walkable.path(job.front[0], job.front[1]);
          if (!way) continue;
          job.back = job.way.slice(0, -1).reverse().concat([job.front]); job.post = o;
          setPath(g, way.concat(job.way)); g.job = job; g.think = 0;
          progress();
          return true;
        }
      }
    }
    g.hears = !!g.spot && !g.spot.slab.moving && Math.hypot(g.spot.cell[0] + 0.5 - g.x, g.spot.cell[1] + 0.5 - g.y) < 0.1;
    if (!g.spot) return false;
    if (g.hears && !g.spot.slab.told && hold <= 0) { g.spot.slab.told = true; emit('sound', 'giggle', g); say(g.name, 'Psst! Hinter dieser Wand zieht es. Lauf dagegen!', 4500); }
    walk(g, 2.2, dt);
    return true;
  }

  function runJob(g, dt) {
    const j = g.job, was = g.leap;
    walk(g, 2.4, dt);
    if (j.slab) {
      /* Der Schüchterne ist im Spalt und macht ihn von innen auf. */
      if (g.path.length) return;
      if (!j.slab.moving) { j.slab.moving = true; progress(); emit('sound', 'stone', mid(j.slab)); }
      if (j.slab.open >= 1) g.job = null;
      return;
    }
    const far = Math.hypot(j.post.x + 0.5 - g.x, j.post.y + 0.5 - g.y);
    g.leap = far < 1 ? 0.5 * Math.cos(far * Math.PI / 2) : 0;
    if (g.leap && !was) emit('sound', 'boing', g);
    if (g.path.length) return;
    if (!j.item) { g.job = null; g.leap = 0; return; }
    if (hold > 0) return; /* Erzählt gerade ein Geist, wartet er. */
    if (!j.item.taken) collect(j.item);
    j.item = null; setPath(g, j.back);
  }

  /* Wer ohne passenden Freund vor Gitter oder Spalt steht, erfährt, wer hier hilft. */
  function updateSpots(dt) {
    if ((spotT -= dt) > 0 || hold > 0 || bubbleTimer > 0) return;
    spotT = 0.4;
    if (helper && helper.joy >= 1 && !said['can' + helper.type]) {
      said['can' + helper.type] = time || 0.01;
      say('Funki', helper.name + ' kommt mit dir. ' + CAN[helper.type], 5000);
      return;
    }
    const f = fences.find((o) => near(o, 1.7)), s = slabs.find((o) => o.gap && !o.moving && near(o, 1.7));
    const type = f && loot(f) ? 2 : s ? 3 : 0, who = type && ghosts.filter((g) => g.type === type);
    if (!type || !who.length || (helper && helper.type === type)) return;
    const pal = who.find((g) => g.friend), what = type === 2 ? 'Über das Gitter springt nur ein Hüpfer.' : 'Durch den Spalt passt nur ein Schüchterner.';
    sayOnce('spot' + type, 'Funki', what + (pal ? ' Ruf ' + pal.name + '! Tipp oben auf deinen Begleiter oder drück B.' : ' Such einen und werde sein Freund!'), 6000);
  }

  /* Findet das Kind lange nichts, hört Funki etwas und fliegt ein Stück voraus. */
  function updateHelp(dt) {
    if (feast) return;
    if (helpT > 0) helpT -= dt;
    if (helpT <= 0) helpGoal = null;
    helpThink -= dt;
    const start = helpT <= 0 && time - Math.max(lastProgress, helpAt) > 25;
    if (!start && (helpT <= 0 || helpThink > 0)) return;
    helpThink = 0.4;
    const area = reachable();
    let best = null;
    for (const g of ghosts) {
      const c = cellOf(g);
      if (g.friend || !area.has(c[0], c[1])) continue;
      if (!best || area.dist(c[0], c[1]) < area.dist(best[0], best[1])) best = c;
    }
    /* Kein Geist mehr in Reichweite: Dann zeigt Funki zur nächsten Geheimwand. */
    const wall = !best;
    if (wall) for (const s of slabs) for (const d of SIDES) {
      const c = [s.x + d[0], s.y + d[1]];
      if (s.moving || s.gap || !area.has(c[0], c[1])) continue;
      if (!best || area.dist(c[0], c[1]) < area.dist(best[0], best[1])) best = c;
    }
    /* Sonst wartet vielleicht noch etwas hinter einem Gitter oder Spalt. */
    const spot = !best;
    if (spot) for (const o of fences.filter(loot).concat(slabs.filter((s) => s.gap && !s.moving))) {
      const c = besideOf(o.x, o.y, area);
      if (c && (!best || area.dist(c[0], c[1]) < area.dist(best[0], best[1]))) best = c;
    }
    const path = best && area.path(best[0], best[1]);
    if (start) helpAt = time;
    if (start && wall && !spot && path && path.length < 2) say('Funki', SLAB_HINT, 6000);
    if (!path || path.length < 2) { helpT = 0; helpGoal = null; return; }
    const to = path[Math.min(1, path.length - 1)], aim = path[Math.min(2, path.length - 1)];
    helpGoal = [to[0] + 0.5, to[1] + 0.5];
    if (!start) return;
    helpT = 6;
    const a = Math.atan2(aim[1] + 0.5 - py, aim[0] + 0.5 - px) - ang, rel = Math.atan2(Math.sin(a), Math.cos(a));
    const where = Math.abs(rel) < 0.8 ? 'vor dir' : Math.abs(rel) > 2.35 ? 'hinter dir' : rel > 0 ? 'rechts' : 'links';
    say('Funki', spot ? 'Da ist noch etwas, das nur ein Freund erreicht. Schau ' + where + '!' : wall ? 'Psst! Ich spüre einen Luftzug. Such eine Wand, die schimmert, ' + where + '!' : 'Psst! Ich höre einen Geist. Such ' + where + '!', 5500);
  }

  /* ---------- Geheimstein ---------- */

  /* Niemand soll stecken bleiben: Gibt es an einer Tür keinen erreichbaren Schlüssel mehr,
     glitzert in der Nähe ein Stein in der Wand. Wer ihn anleuchtet, öffnet die Tür. */

  function reachable() { return flood(Math.floor(px), Math.floor(py)); }

  function keyInReach() {
    const area = reachable();
    return items.some((it) => it.type === 'K' && !it.taken && area.has(Math.floor(it.x), Math.floor(it.y)));
  }

  function openDoor(x, y) { map[y][x] = '.'; progress(); emit('sound', 'door', { x: x + 0.5, y: y + 0.5 }); }

  function showSecret(doorX, doorY) {
    if (secret) {
      /* Der Stein merkt sich jede probierte Tür und öffnet sie alle. */
      if (!secret.doors.some((o) => o[0] === doorX && o[1] === doorY)) secret.doors.push([doorX, doorY]);
    }
    else {
      /* Am liebsten ein Wandstück etwa drei Felder neben der Tür. */
      let best = null, bestCost = 1e9;
      for (const c of reachable().cells) for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = c[0] + d[0], y = c[1] + d[1];
        if (x < 0 || y < 0 || x >= MW || y >= MH || (map[y][x] !== '#' && map[y][x] !== 'B')) continue;
        const cost = Math.abs(Math.hypot(x - doorX, y - doorY) - 3) + (map[y][x] === 'B' ? 5 : 0);
        if (cost < bestCost) {
          bestCost = cost;
          /* fx, fy: Punkt knapp vor der Wand, den die Laterne treffen muss. */
          best = { x: x, y: y, fx: x + 0.5 - d[0] * 0.55, fy: y + 0.5 - d[1] * 0.55, prog: 0, doors: [[doorX, doorY]] };
        }
      }
      if (!best) { openDoor(doorX, doorY); say('Funki', 'Die Tür war gar nicht richtig zu!', 3000); return; }
      secret = best;
      progress();
    }
    sayOnce('secret', 'Funki', 'Hier ist kein Schlüssel mehr. Aber ein Stein in der Wand glitzert! Such den Stern und leuchte ihn an.', 7000);
  }

  function updateSecret(dt) {
    const dx = secret.fx - px, dy = secret.fy - py, d = Math.hypot(dx, dy);
    const lit = d < lampR * 0.9 && (d < 0.05 || (dx * dirX + dy * dirY) / d > cosHalf) && los(px, py, secret.fx, secret.fy);
    secret.prog = Math.max(0, secret.prog + (lit ? lamp.chg * 0.6 : -0.3) * dt);
    if (secret.prog < 1) return;
    secret.doors.forEach((o) => openDoor(o[0], o[1]));
    secret = null;
    say('Funki', 'Klick! Der Geheimstein hat die Tür geöffnet.', 4500);
  }

  /* ---------- Geheimwände ---------- */

  /* Zeichen %: Wer kurz dagegenläuft, schiebt sie auf. Solange sie sich bewegt, bleibt der Weg zu. */
  function updateSlabs(dt) {
    const ahead = velF > 0.2 && slabAt(Math.floor(px + dirX * 0.5), Math.floor(py + dirY * 0.5));
    for (const s of slabs) {
      if (s.open >= 1) continue;
      if (s.moving) {
        s.open = Math.min(1, s.open + dt / 1.3);
        if (s.open < 1) continue;
        map[s.y][s.x] = '.';
        progress();
        say('Funki', (s.gap ? 'Der Spalt ist offen!' : 'Ein Geheimgang!') + ' Schau nach, was dahinter ist.', 4500);
        continue;
      }
      if (s.gap) continue;
      s.push = s === ahead ? s.push + dt : 0;
      if (s.push > 0.45) { s.moving = true; progress(); emit('sound', 'stone', mid(s)); continue; }
      if (s.near >= 0 && Math.hypot(s.x + 0.5 - px, s.y + 0.5 - py) < 1.6 && (s.near += dt) > 1.2) { s.near = -1; say('Funki', SLAB_HINT, 5500); }
    }
  }

  /* ---------- Lichträtsel ---------- */

  function makeLight(parsed) {
    const l = { lamp: null, crystal: null, mirrors: [], chimes: [], gates: [], beams: [], solved: false, idle: 0, hinted: false, met: false };
    parsed.rows.forEach((r, y) => [...r].forEach(function (c, x) {
      const o = { x: x, y: y, lit: false, prog: 0 };
      if (c === 'Q') l.lamp = Object.assign(o, { dir: parsed.light ? parsed.light.dir : 0, on: false });
      else if (c === 'Z') l.crystal = Object.assign(o, { on: false });
      else if (c === 'R') {
        const goal = parsed.light ? parsed.light.turns[x + ',' + y] : undefined;
        /* Am Anfang schaut jeder Spiegel falsch herum. */
        l.mirrors.push(Object.assign(o, { goal: goal, dir: goal === undefined ? 0 : (goal + 1 + (x + y) % 3) % 4, turns: 0, push: 0 }));
      } else if ('456'.indexOf(c) >= 0) l.chimes[+c - 4] = Object.assign(o, { size: +c - 4, on: false, rest: false });
      else if (c === 'X') l.gates.push({ x: x, y: y, open: 0 });
    }));
    return l.lamp || l.chimes.length ? l : null;
  }

  function helped() { light.idle = 0; light.hinted = false; progress(); }

  function turnMirror(m) {
    if (light.crystal.on) return;
    m.dir = (m.dir + 1) % 4; m.turns++;
    helped(); emit('sound', 'turn', mid(m));
  }

  /* Der Strahl läuft von der Lampe von Spiegel zu Spiegel, bis ihn etwas aufhält. */
  function traceBeam() {
    light.beams = []; light.mirrors.forEach((m) => { m.lit = false; });
    if (light.crystal) light.crystal.lit = false;
    if (!light.lamp || !light.lamp.on) return;
    let x = light.lamp.x, y = light.lamp.y, dir = light.lamp.dir;
    for (;;) {
      const x0 = x, y0 = y;
      do { x += TURN[dir][0]; y += TURN[dir][1]; } while (!isOpaque(x, y));
      const m = light.mirrors.find((o) => o.x === x && o.y === y), c = light.crystal && light.crystal.x === x && light.crystal.y === y;
      const short = m || c ? 0 : 0.5;
      light.beams.push([x0 + 0.5, y0 + 0.5, x + 0.5 - TURN[dir][0] * short, y + 0.5 - TURN[dir][1] * short]);
      if (c) light.crystal.lit = true;
      if (!m || m.lit) return;
      m.lit = true; dir = m.dir;
    }
  }

  const postLit = (o, cos, far) => {
    const dx = o.x + 0.5 - px, dy = o.y + 0.5 - py, d = Math.hypot(dx, dy);
    return d < far && (dx * dirX + dy * dirY) / d > cos && losPost(o.x + 0.5, o.y + 0.5) ? (dx * dirX + dy * dirY) / d : 0;
  };

  function updateLight(dt) {
    const L = light, parts = [L.lamp, L.crystal].concat(L.mirrors, L.chimes).filter(Boolean);
    L.gates.forEach((g) => { if (L.solved) g.open = Math.min(1, g.open + dt / 1.5); });
    if (L.solved) return;
    const close = parts.some((o) => Math.hypot(o.x + 0.5 - px, o.y + 0.5 - py) < 5 && losPost(o.x + 0.5, o.y + 0.5));
    if (close && !L.met && bubbleTimer <= 0) {
      L.met = true;
      say('Funki', L.lamp ? 'Schau, eine alte Mondlampe und Drehspiegel! Leuchte zuerst die Lampe an.' : 'Das sind Klangkristalle! Leuchte sie nacheinander an, vom kleinsten zum grössten.', 6000);
    }

    if (L.lamp && !L.lamp.on) {
      L.lamp.prog = Math.max(0, Math.min(1, L.lamp.prog + (postLit(L.lamp, cosHalf, lampR * 0.9) ? dt * lamp.chg : -dt * 0.3)));
      if (L.lamp.prog >= 1) {
        L.lamp.on = true; L.met = true; helped(); emit('sound', 'light', mid(L.lamp));
        say('Funki', 'Ein Lichtstrahl! Lauf gegen einen Spiegel, dann dreht er sich. Schick den Strahl zum grossen Kristall.', 7000);
      }
    }
    /* Wer dagegenläuft, dreht den Spiegel um eine Vierteldrehung. */
    const ax = Math.floor(px + dirX * 0.5), ay = Math.floor(py + dirY * 0.5);
    for (const m of L.mirrors) {
      if (velF > 0.2 && m.x === ax && m.y === ay) { m.push += dt; if (m.push > 0.25) { m.push = -0.8; turnMirror(m); } } else m.push = 0;
    }
    traceBeam();
    const c = L.crystal;
    if (c && !c.on) {
      c.prog = Math.max(0, Math.min(1, c.prog + (c.lit ? dt * 0.9 : -dt)));
      if (c.prog >= 1) { c.on = true; helped(); emit('sound', 'light', mid(c)); }
    }

    /* Es zählt nur der Kristall, auf den das Kind genau zielt, sonst erwischt der breite Kegel mehrere. */
    let aim = null, best = 0;
    for (const o of L.chimes) { const k = postLit(o, 0.96, 4.5); if (k > best) { best = k; aim = o; } }
    for (const o of L.chimes) {
      if (o !== aim) { o.rest = false; if (!o.on) o.prog = Math.max(0, o.prog - dt); continue; }
      if (o.on || o.rest) continue;
      o.prog = Math.min(1, o.prog + dt * 1.3);
      if (o.prog < 1) continue;
      const next = L.chimes.find((q) => !q.on);
      o.rest = true; L.met = true; emit('sound', 'note' + (o.size + 1), mid(o));
      if (o === next) { o.on = true; helped(); continue; }
      const any = L.chimes.some((q) => q.on);
      L.chimes.forEach((q) => { q.on = false; q.prog = 0; });
      if (any) emit('sound', 'wrong');
      say('Funki', any ? 'Fast! Jetzt sind alle wieder dunkel. Fang nochmals beim kleinsten an.' : 'Schön klingt er! Aber zuerst kommt der kleinste Kristall.', 4500);
    }

    if ((!c || c.on) && L.chimes.every((o) => o.on)) {
      L.solved = true;
      L.gates.forEach((g) => { map[g.y][g.x] = '.'; });
      progress(); emit('sound', 'gate');
      say('Funki', L.gates.length ? 'Geschafft! Das Lichttor geht auf.' : 'Geschafft! Wie schön das leuchtet.', 5000);
      return;
    }
    if (L.gates.some((g) => Math.hypot(g.x + 0.5 - px, g.y + 0.5 - py) < 1.3)) {
      sayOnce('gate', 'Funki', L.lamp ? 'Ein Lichttor! Es geht auf, wenn der grosse Kristall leuchtet.' : 'Ein Lichttor! Es geht auf, wenn alle drei Klangkristalle leuchten.', 5500);
    }
    /* Kommt das Kind nicht weiter, gibt Funki zuerst einen Tipp und macht dann einen Schritt selbst. */
    if (!close || !L.met || hold > 0) return;
    L.idle += dt;
    if (L.idle > 30 && !L.hinted) {
      L.hinted = true;
      say('Funki', L.lamp ? (L.lamp.on ? 'Tipp: Der Strahl geht dorthin, wo der goldene Pfeil am Spiegel zeigt.' : 'Tipp: Leuchte die runde Mondlampe an, bis sie strahlt.') : 'Tipp: Der richtige Kristall funkelt. Ziel genau auf ihn.', 6000);
    }
    if (L.idle > 60) {
      const m = L.lamp && L.lamp.on && L.mirrors.find((o) => o.goal !== undefined && o.dir !== o.goal);
      if (m) { m.turns += (m.goal - m.dir + 4) % 4; m.dir = m.goal; helped(); emit('sound', 'turn', mid(m)); say('Funki', 'Ich helfe dir! So herum passt dieser Spiegel.', 4500); }
      else { L.idle = 0; L.hinted = false; }
    }
  }

  /* ---------- Schlossfest ---------- */

  /* Alle Geister, die das Kind kennt, tanzen um die Mitte. Kommt das Kind dorthin, zündet Funki den Leuchter an. */
  function startFeast(names, middle) {
    ghosts = ghosts.filter((g) => names.indexOf(g.name) >= 0);
    ghosts.forEach((g) => { g.friend = true; g.prog = 1; g.hidden = false; g.state = 'freund'; g.joy = 1; g.follow = 0; g.path = []; });
    friends = ghosts.length; helper = null;
    feast = { x: middle[0], y: middle[1], lit: false, light: 0, turn: 0, next: 1, cheer: 0 };
    updateFeast(0);
  }
  function updateFeast(dt) {
    if (!feast.lit && time > 8 && Math.hypot(feast.x - px, feast.y - py) < 1.3) {
      feast.lit = true; hush(); emit('sound', 'gate'); emit('feast');
      say('Funki', 'Früher war ich das kleinste Licht im Schloss. Schau, jetzt leuchte ich für alle! Danke, dass du mein Freund bist.', 9000);
    }
    if (feast.lit) feast.light = Math.min(1, feast.light + dt / 4);
    feast.turn += dt * (0.18 + 0.3 * feast.light);
    ghosts.forEach(function (g, i) {
      const a = feast.turn + i * 2 * Math.PI / ghosts.length, r = 2.7 + 0.25 * Math.sin(time * 1.3 + i);
      g.x = feast.x + r * Math.cos(a); g.y = feast.y + r * Math.sin(a); g.dir = a + Math.PI / 2;
    });
    if (feast.light < 1 || !ghosts.length) return;
    /* Reihum macht ein Geist einen Freudensprung. */
    feast.next -= dt;
    if (feast.next <= 0) { feast.next = 2.4; ghosts[feast.cheer++ % ghosts.length].joy = 0; }
  }

  /* ---------- Spielstand mitten im Level ---------- */

  /* save() liefert ein einfaches Objekt, restore(o) stellt es nach load wieder her. Passt es nicht zum Level, bleibt der Anfang. */
  function save() {
    const doors = [];
    start.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'D' && map[y][x] === '.') doors.push([x, y]); }));
    return {
      rows: start.join('/'), at: [px, py, ang], oil: oil, keys: keyCount, time: time, doors: doors,
      items: items.map((it) => (it.taken ? 1 : 0)), ghosts: ghosts.map((g) => (g.friend ? (g.job ? [px, py] : pathSpot(g)) : 0)), helper: ghosts.indexOf(helper), slabs: slabs.map((s) => (s.open >= 1 ? 1 : 0)),
      light: light && { solved: light.solved, lamp: !!(light.lamp && light.lamp.on), crystal: !!(light.crystal && light.crystal.on), mirrors: light.mirrors.map((m) => m.dir), chimes: light.chimes.map((o) => o.on) }
    };
  }
  function restore(o) {
    const ok = o && o.rows === start.join('/') && Array.isArray(o.at) && o.at.length === 3 && o.at.concat(o.oil, o.keys, o.time).every(Number.isFinite) &&
      [[o.items, items], [o.ghosts, ghosts], [o.slabs, slabs]].every((p) => Array.isArray(p[0]) && p[0].length === p[1].length) && Array.isArray(o.doors);
    if (!ok) return false;
    const spots = o.ghosts.filter(Boolean);
    if (spots.some((p) => !Array.isArray(p) || !p.every(Number.isFinite)) || o.doors.some((d) => !Array.isArray(d) || (start[d[1]] || '')[d[0]] !== 'D')) return false;
    o.doors.forEach((d) => { map[d[1]][d[0]] = '.'; });
    slabs.forEach((s, i) => { if (o.slabs[i]) { s.open = 1; s.moving = true; map[s.y][s.x] = '.'; } });
    const l = o.light;
    if (light && l && Array.isArray(l.mirrors) && Array.isArray(l.chimes)) {
      light.mirrors.forEach((m, i) => { if (TURN[l.mirrors[i]]) m.dir = m.turns = l.mirrors[i]; });
      light.chimes.forEach((c, i) => { c.on = l.chimes[i] === true; c.prog = c.on ? 1 : 0; });
      if (light.lamp) { light.lamp.on = l.lamp === true; light.lamp.prog = light.lamp.on ? 1 : 0; }
      if (light.crystal) { light.crystal.on = l.crystal === true; light.crystal.prog = light.crystal.on ? 1 : 0; }
      light.met = light.solved = l.solved === true;
      if (light.solved) light.gates.forEach((g) => { g.open = 1; map[g.y][g.x] = '.'; });
      traceBeam();
    }
    items.forEach(function (it, i) {
      if (!o.items[i]) return;
      it.taken = true; it.opened = -99; it.prog = 1;
      if (it.type === '*') stars++; else if (it.type === 'T') chests++; else if (it.find) finds++;
    });
    ghosts.forEach(function (g, i) {
      const p = o.ghosts[i];
      if (!p) return;
      if (!isSolid(Math.floor(p[0]), Math.floor(p[1]))) { g.x = p[0]; g.y = p[1]; }
      g.friend = true; g.prog = 1; g.hidden = false; g.state = 'freund'; g.follow = 0; g.path = []; friends++;
      if (g.type === 3 && !showExit) { showExit = true; emit('exitKnown'); }
    });
    helper = ghosts[o.helper] && ghosts[o.helper].friend ? ghosts[o.helper] : null;
    if (!isSolidR(o.at[0], o.at[1], 0.22)) { px = o.at[0]; py = o.at[1]; }
    ang = lastAng = o.at[2]; oil = Math.max(0, Math.min(OIL_MAX, o.oil)); keyCount = Math.max(0, Math.floor(o.keys)); time = lastProgress = helpAt = Math.max(0, o.time);
    setDir(); updateLamp(); camBack = cameraRoom();
    const f = funkiSpot(); funki.x = f[0]; funki.y = f[1]; funki.dir = ang;
    return true;
  }

  /* Was Minka vom Kind wissen muss */
  const child = {
    get bright() { return lightLvl > 0; }, get dirX() { return dirX; }, get dirY() { return dirY; },
    lit: lights, sees: (x, y) => los(px, py, x, y),
    /* Das nächste Fundstück, zu dem beide ohne Tür, Geheimwand, Gitter oder Spalt kommen. So verrät sie keine Geheimnisse. */
    goal: function (a) {
      const area = flood(Math.floor(a.cx), Math.floor(a.cy));
      let best = null, way = null;
      for (const it of items) {
        if (it.taken || !it.find) continue;
        const p = area.path(Math.floor(it.x), Math.floor(it.y));
        if (p && (!way || p.length < way.length)) { best = it; way = p; }
      }
      return best && { item: best, path: way.slice(0, -1) };
    },
    tell: function (what) {
      if (what === 'kommt') { chirp('leise', 'Pst, bleib ruhig stehen! Da kommt jemand auf leisen Pfoten.'); return; }
      emit('sound', 'tier:katze', fauna.main);
      if (what === 'da' && hold <= 0) say('Funki', 'Schau, Minka hat etwas gefunden! Es ist gleich bei ihr.', 4500);
    }
  };
  function stroke() {
    const a = fauna.main, does = fauna.stroke(px, py, child);
    if (does === 'warte') return;
    emit('sound', 'tier:katze', a); progress();
    if (does === 'zeigt' || does === 'schlaeft') emit('pet', Fauna.PETS[0]);
    if (hold > 0) return;
    if (does === 'zeigt') say('Funki', 'Minka will dir etwas zeigen. Lauf ihr nach!', 4500);
    else if (does === 'schlaeft') say('Funki', 'Minka rollt sich bei dir ein und schläft. Sie hat dich gern!', 4500);
    else note(does === 'fern' ? 'Miau! Bleib ruhig stehen, dann kommt Minka zu dir.' : a.bond === 'zeigt' ? 'Minka schnurrt. Komm, lauf ihr nach!' : a.bond === 'schlaeft' ? 'Minka schnurrt im Schlaf.' : a.pets === 1 ? 'Minka schnurrt. Das mag sie!' : 'Minka reibt sich an deinem Bein.', 2600);
  }

  /* Ein Tier antippen */
  function pet(a) {
    if (a.main) { stroke(); return; }
    if (!fauna.poke(a, px, py)) return;
    emit('sound', 'tier:' + a.kind, a); if (hold <= 0) note(Fauna.KINDS[a.kind].says, 2600);
  }

  /* ---------- Schnittstelle ---------- */

  return {
    get map() { return map; },
    get MW() { return MW; },
    get MH() { return MH; },
    get dirX() { return dirX; },
    get dirY() { return dirY; },
    get oil() { return oil; },
    get keyCount() { return keyCount; },
    get stars() { return stars; },
    get starTotal() { return starTotal; },
    get tint() {
      if (tint.id !== 'regenbogen') return tint;
      return { id: tint.id, name: tint.name, rgb: [0, 2.1, 4.2].map((o) => 165 + 90 * Math.sin(time * 0.9 + o)) };
    },
    setTint: function (id) { tint = TINTS.find((o) => o.id === id) || TINTS[0]; },
    get chests() { return chests; },
    get chestTotal() { return chestTotal; },
    get finds() { return finds; },
    get findTotal() { return findTotal; },
    get hat() { return hat; },
    setHat: function (id) { hat = HATS.some((o) => o.id === id) ? id : null; },
    get items() { return items; },
    get ghosts() { return ghosts; },
    get animals() { return fauna.list; },
    get friends() { return friends; },
    get showExit() { return showExit; },
    get exitPos() { return exitPos; },
    get time() { return time; },
    get walkPhase() { return walkPhase; },
    get moving() { return moving; },
    get funki() { return funki; },
    get lamp() { return lamp; },
    get cosHalf() { return cosHalf; },
    get lampI() { return lampI; },
    get camBack() { return camBack; },
    get secret() { return secret; },
    get slabs() { return slabs; },
    get fences() { return fences; },
    get helper() { return helper; },
    choose: choose, nextHelper: nextHelper, loot: loot,
    get light() { return light; },
    get feast() { return feast; },
    startFeast: startFeast, save: save, restore: restore, pet: pet,
    /* Drehspiegel antippen geht nur aus der Nähe. */
    tapMirror: function (m) { if (Math.hypot(m.x + 0.5 - px, m.y + 0.5 - py) < 2.4) turnMirror(m); else note('Geh näher zum Spiegel, dann kannst du ihn drehen.', 2600); },
    seesPost: (o) => losPost(o.x + 0.5, o.y + 0.5),
    /* Welche Geister und Sterne sind gefunden? Namen für den Fortschritt, siehe progress.js. */
    get got() { return ghosts.filter((g) => g.friend).map((g) => 'g:' + g.name).concat(items.filter((it) => it.type === '*').map((it, i) => (it.taken ? 's:' + i : '')).filter(Boolean)); },
    slabAt: slabAt,
    get px() { return px; }, set px(v) { px = v; },
    get py() { return py; }, set py(v) { py = v; },
    get ang() { return ang; }, set ang(v) { ang = v; },
    get third() { return third; }, set third(v) { third = v; },
    get lightLvl() { return lightLvl; }, set lightLvl(v) { lightLvl = v; },
    SPEEDS: SPEEDS.map((s) => s.name),
    get speed() { return speedIdx; }, set speed(i) { if (SPEEDS[i]) speedIdx = i; },
    get speedName() { return SPEEDS[speedIdx].name; },
    OIL_MAX: OIL_MAX, keys: keys, stick: stick,
    load: loadLevel, update: update, say: say, note: note, repeat: repeat, hush: hush, talk: talk, facing: facing, isSolid: isSolid, sees: (x, y) => los(px, py, x, y),
    refresh: function () { setDir(); updateLamp(); },
    releaseKeys: function () { for (const k in keys) keys[k] = false; stick.x = stick.y = 0; },
    setLight: function (i) {
      if (i && oil <= 0) { say('Funki', NO_OIL, 5000); return; }
      if (i !== lightLvl) emit('sound', i ? 'bright' : 'dim');
      lightLvl = i; progress();
    }
  };
  }

  return { create: create, FRIENDS: FRIENDS, TINTS: TINTS, FINDS: FINDS, HATS: HATS };
})();

if (typeof module !== 'undefined') module.exports = GameLogic;
