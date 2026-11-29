/**
 * Jam Club — de VRAIES partitions pour les PDF de démonstration.
 *
 * Ce module dessine une partition (portées, clé, armure, chiffrage, notes,
 * ligatures, accords, paroles, tablature) directement en instructions PDF,
 * sans aucune bibliothèque. Une partition est décrite par un petit objet :
 *
 *   { title, subtitle, composer, tempo, key, time: [4, 4], clefs: ["treble"],
 *     tab, perSystem, measures: [...], notes: [...] }
 *
 * - key       : nombre de dièses (> 0) ou de bémols (< 0) à la clé ;
 * - clefs     : une portée (["treble"], ["bass"], ["perc"]) ou deux pour le
 *               piano (["treble", "bass"]) ;
 * - tab       : true = une tablature de guitare sous la portée ;
 * - measures  : une chaîne « A4q F#4e … » ou un objet
 *               { n | parts, c (accords), l (paroles), label, repeatStart, repeatEnd }.
 *
 * Écriture d'une note : hauteur + durée, par exemple « Bb3h » ou « F#4e. »
 *   hauteur : lettre (A-G), altération (# ou b, facultative), octave (4 = celle du do central),
 *             « x » à la fin = tête en croix (batterie) ;
 *   durée   : w (ronde), h (blanche), q (noire), e (croche), « . » = pointée ;
 *   accord  : [D4F4A4]q ; silence : rq, rh… ; tablature : A4e@4:7 (corde 4, case 7).
 * La hauteur est toujours la note réellement jouée : le moteur décide seul
 * s'il faut dessiner un dièse, un bémol ou un bécarre (selon l'armure).
 */

const SP = 7.5; // interligne de la portée, en points PDF (1/72 de pouce)
const TAB_SP = 1.3 * SP; // interligne de la tablature
const PAGE = { width: 595, height: 842, left: 56, right: 539 };
const LETTERS = "CDEFGAB";
const DURATIONS = { w: 4, h: 2, q: 1, e: 0.5 };

// Position (en demi-interlignes, 0 = ligne du bas) des altérations de l'armure en clé de sol.
const SHARP_STEPS = [8, 5, 9, 6, 3, 7, 4];
const FLAT_STEPS = [4, 7, 3, 6, 2, 5, 1];
// Note sur la ligne du bas de chaque clé (en « numéro diatonique » : octave × 7 + lettre).
const BOTTOM_LINE = { treble: 4 * 7 + 2, bass: 2 * 7 + 4, perc: 4 * 7 + 2 }; // Mi4, Sol2, Mi4

const r2 = (n) => String(Math.round(n * 100) / 100);

// ---------------------------------------------------------------------------
// Lecture de la notation texte
// ---------------------------------------------------------------------------

export function parsePitch(text) {
  const match = /^([A-G])(#|b)?(\d)(x)?$/.exec(text);
  if (!match) throw new Error(`Note illisible : ${text}`);
  const [, letter, accidental = "", octave, cross] = match;
  return { letter, accidental, d: Number(octave) * 7 + LETTERS.indexOf(letter), cross: Boolean(cross) };
}

export function parseEvent(token) {
  const match = /^(r|\[[^\]]+\]|[A-G][#b]?\dx?)([whqe])(\.)?(?:@(\d):(\d+))?$/.exec(token);
  if (!match) throw new Error(`Élément illisible : ${token}`);
  const [, head, letter, dot, string, fret] = match;
  const event = { duration: DURATIONS[letter] * (dot ? 1.5 : 1), letter, dotted: Boolean(dot) };
  if (head === "r") return { ...event, rest: true };
  const pitches = head.startsWith("[")
    ? head.slice(1, -1).match(/[A-G][#b]?\dx?/g).map(parsePitch)
    : [parsePitch(head)];
  return { ...event, pitches, tab: string ? { string: Number(string), fret: Number(fret) } : null };
}

/** Durée d'une mesure en noires (4/4 → 4, 3/4 → 3, 6/8 → 3). */
export function measureLength([beats, unit]) {
  return (beats * 4) / unit;
}

/** Transforme la description d'une mesure en objet complet (événements analysés). */
export function readMeasure(measure) {
  const m = typeof measure === "string" ? { n: measure } : measure;
  const parts = (m.parts ?? [m.n]).map((text) => text.trim().split(/\s+/).map(parseEvent));
  const chords = m.c == null ? [] : Array.isArray(m.c) ? m.c : [[m.c, 0]];
  return { ...m, parts, chords, lyrics: m.l ?? [] };
}

// ---------------------------------------------------------------------------
// Dessin : petites briques PDF
// ---------------------------------------------------------------------------

class Canvas {
  ops = [];
  add(op) { this.ops.push(op); }
  line(x1, y1, x2, y2, width = 0.8) {
    this.add(`${r2(width)} w ${r2(x1)} ${r2(y1)} m ${r2(x2)} ${r2(y2)} l S`);
  }
  rect(x, y, w, h) { this.add(`${r2(x)} ${r2(y)} ${r2(w)} ${r2(h)} re f`); }
  polygon(points) {
    const [first, ...rest] = points;
    this.add(`${r2(first[0])} ${r2(first[1])} m ${rest.map(([x, y]) => `${r2(x)} ${r2(y)} l`).join(" ")} h f`);
  }
  curve(points, width) {
    // points : [départ, c1, c2, fin, c1, c2, fin, …] — une suite de courbes de Bézier.
    const [start, ...rest] = points;
    let op = `${r2(start[0])} ${r2(start[1])} m`;
    for (let i = 0; i < rest.length; i += 3) {
      op += ` ${rest.slice(i, i + 3).map(([x, y]) => `${r2(x)} ${r2(y)}`).join(" ")} c`;
    }
    this.add(`${r2(width)} w 1 J ${op} S 0 J`);
  }
  dot(x, y, radius) { this.add(`${ellipse(x, y, radius, radius, 0)} f`); }
  text(x, y, text, size, font = "F2") {
    this.add(`BT /${font} ${r2(size)} Tf ${r2(x)} ${r2(y)} Td (${pdfText(text)}) Tj ET`);
  }
  centered(x, y, text, size, font = "F2") { this.text(x - textWidth(text, size, font) / 2, y, text, size, font); }
}

/** Ellipse (éventuellement inclinée de `deg` degrés), en 4 courbes de Bézier. */
function ellipse(cx, cy, rx, ry, deg) {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a), k = 0.5523;
  const P = (x, y) => `${r2(cx + x * c - y * s)} ${r2(cy + x * s + y * c)}`;
  return `${P(rx, 0)} m ${P(rx, k * ry)} ${P(k * rx, ry)} ${P(0, ry)} c ${P(-k * rx, ry)} ${P(-rx, k * ry)} ${P(-rx, 0)} c ` +
    `${P(-rx, -k * ry)} ${P(-k * rx, -ry)} ${P(0, -ry)} c ${P(k * rx, -ry)} ${P(rx, -k * ry)} ${P(rx, 0)} c h`;
}

/** Texte PDF : Latin-1 seulement, parenthèses et antislash échappés. */
export function pdfText(text) {
  return String(text)
    .replace(/[—–]/g, "-").replace(/[’‘]/g, "'").replace(/…/g, "...").replace(/œ/g, "oe")
    .replace(/[^\x20-\xff]/g, "")
    .replace(/[\\()]/g, "\\$&");
}

/** Largeur approximative d'un texte Helvetica (pour centrer). */
function textWidth(text, size, font) {
  const average = font === "F1" ? 0.58 : 0.52;
  return String(text).length * average * size;
}

// ---------------------------------------------------------------------------
// Symboles musicaux
// ---------------------------------------------------------------------------

function trebleClef(cv, x, bottom) {
  // Même tracé que la clé de sol des illustrations, mis à l'échelle de la portée.
  const k = (5.5 * SP) / 157;
  const yG = bottom + SP; // la spirale s'enroule autour de la ligne de sol
  const T = ([sx, sy]) => [x + (sx + 4) * k, yG - (sy - 150) * k];
  const path = [[26, 217], [38, 233], [66, 225], [62, 199]];
  cv.curve(path.map(T), 2);
  cv.line(...T([62, 199]), ...T([42, 27]), 2.2);
  cv.curve([[42, 27], [38, 3], [62, -7], [68, 15], [74, 41], [34, 71], [18, 93], [-4, 123], [-2, 165], [34, 171],
    [66, 177], [80, 145], [62, 131], [46, 119], [22, 131], [28, 151], [32, 163], [48, 163], [52, 153]].map(T), 2);
  cv.dot(...T([24, 213]), 9 * k);
}

function bassClef(cv, x, bottom) {
  const yF = bottom + 3 * SP; // la clé de fa entoure la 4e ligne
  cv.dot(x + 0.55 * SP, yF, 0.45 * SP);
  cv.curve([[x + 0.3 * SP, yF + 0.2 * SP], [x + 0.6 * SP, yF + 1.4 * SP], [x + 2.6 * SP, yF + 1.5 * SP],
    [x + 2.7 * SP, yF - 0.1 * SP], [x + 2.8 * SP, yF - 1.6 * SP], [x + 1.6 * SP, yF - 2.6 * SP], [x + 0.1 * SP, yF - 3.2 * SP]], 2.1);
  cv.dot(x + 3.35 * SP, yF + 0.5 * SP, 0.22 * SP);
  cv.dot(x + 3.35 * SP, yF - 0.5 * SP, 0.22 * SP);
}

function percClef(cv, x, bottom) {
  cv.rect(x + 0.7 * SP, bottom + SP, 0.45 * SP, 2 * SP);
  cv.rect(x + 1.5 * SP, bottom + SP, 0.45 * SP, 2 * SP);
}

function sharp(cv, x, y, scale = 1) {
  const s = SP * scale;
  cv.line(x - 0.3 * s, y - 1.3 * s, x - 0.3 * s, y + 1.2 * s, 0.9 * scale);
  cv.line(x + 0.3 * s, y - 1.2 * s, x + 0.3 * s, y + 1.3 * s, 0.9 * scale);
  for (const dy of [-0.45, 0.45]) {
    cv.polygon([[x - 0.65 * s, y + (dy - 0.25) * s], [x + 0.65 * s, y + (dy + 0.05) * s],
      [x + 0.65 * s, y + (dy + 0.35) * s], [x - 0.65 * s, y + (dy + 0.05) * s]]);
  }
}

function flat(cv, x, y, scale = 1) {
  const s = SP * scale;
  cv.line(x - 0.35 * s, y - 0.5 * s, x - 0.35 * s, y + 2.1 * s, 1 * scale);
  cv.curve([[x - 0.35 * s, y + 0.35 * s], [x + 0.35 * s, y + 1.05 * s], [x + 1.0 * s, y + 0.4 * s], [x - 0.35 * s, y - 0.5 * s]], 1.5 * scale);
}

function natural(cv, x, y) {
  cv.line(x - 0.3 * SP, y - 0.6 * SP, x - 0.3 * SP, y + 1.5 * SP, 0.9);
  cv.line(x + 0.3 * SP, y - 1.5 * SP, x + 0.3 * SP, y + 0.6 * SP, 0.9);
  for (const dy of [-0.45, 0.45]) {
    cv.polygon([[x - 0.3 * SP, y + (dy - 0.2) * SP], [x + 0.3 * SP, y + dy * SP],
      [x + 0.3 * SP, y + (dy + 0.3) * SP], [x - 0.3 * SP, y + (dy + 0.1) * SP]]);
  }
}

function accidentalSign(cv, x, y, accidental) {
  if (accidental === "#") sharp(cv, x, y);
  else if (accidental === "b") flat(cv, x, y);
  else natural(cv, x, y);
}

/** Tête de note : noire (pleine), blanche et ronde (évidées), ou croix (batterie). */
function noteHead(cv, x, y, letter, cross) {
  if (cross) {
    const s = 0.5 * SP;
    cv.line(x - s, y - s, x + s, y + s, 1.2);
    cv.line(x - s, y + s, x + s, y - s, 1.2);
  } else if (letter === "w") {
    cv.add(`${ellipse(x, y, 0.8 * SP, 0.5 * SP, 0)} ${ellipse(x, y, 0.42 * SP, 0.3 * SP, -55)} f*`);
  } else if (letter === "h") {
    cv.add(`${ellipse(x, y, 0.66 * SP, 0.46 * SP, 20)} ${ellipse(x, y, 0.52 * SP, 0.2 * SP, 28)} f*`);
  } else {
    cv.add(`${ellipse(x, y, 0.66 * SP, 0.46 * SP, 20)} f`);
  }
}

const headHalfWidth = (letter) => (letter === "w" ? 0.8 : 0.66) * SP;

function rest(cv, x, bottom, letter) {
  const mid = bottom + 2 * SP;
  if (letter === "w") cv.rect(x - 0.6 * SP, bottom + 2.5 * SP, 1.2 * SP, 0.5 * SP);
  else if (letter === "h") cv.rect(x - 0.6 * SP, mid, 1.2 * SP, 0.5 * SP);
  else if (letter === "q") {
    cv.add(`1.4 w 1 J ${r2(x - 0.2 * SP)} ${r2(mid + 1.5 * SP)} m ${r2(x + 0.5 * SP)} ${r2(mid + 0.6 * SP)} l ` +
      `${r2(x - 0.2 * SP)} ${r2(mid - 0.1 * SP)} l ${r2(x + 0.5 * SP)} ${r2(mid - 0.9 * SP)} l S 0 J`);
    cv.curve([[x + 0.5 * SP, mid - 0.9 * SP], [x - 0.6 * SP, mid - 1.1 * SP], [x - 0.4 * SP, mid - 1.8 * SP], [x + 0.1 * SP, mid - 2.0 * SP]], 1.4);
  } else {
    cv.dot(x - 0.25 * SP, mid + 0.55 * SP, 0.3 * SP);
    cv.curve([[x - 0.25 * SP, mid + 0.4 * SP], [x + 0.2 * SP, mid + 0.3 * SP], [x + 0.5 * SP, mid + 0.6 * SP], [x + 0.5 * SP, mid + 0.7 * SP]], 1);
    cv.line(x + 0.5 * SP, mid + 0.7 * SP, x - 0.1 * SP, mid - 1.2 * SP, 1);
  }
}

/** Symbole d'accord : « Bbmaj7 » s'écrit B + petit bémol dessiné + maj7. */
function chordSymbol(cv, x, y, label) {
  const size = 10.5;
  const match = /^([A-G])([#b]?)(.*)$/.exec(label);
  if (!match) return cv.text(x, y, label, size, "F1");
  const [, root, accidental, rest] = match;
  if (!accidental) return cv.text(x, y, label, size, "F1");
  cv.text(x, y, root, size, "F1");
  let cursor = x + 0.72 * size;
  if (accidental) {
    if (accidental === "b") flat(cv, cursor + 2, y + 2.5, 0.55);
    else sharp(cv, cursor + 3, y + 4, 0.5);
    cursor += 6;
  }
  if (rest) cv.text(cursor, y, rest, size * 0.9, "F1");
}

// ---------------------------------------------------------------------------
// Mise en page
// ---------------------------------------------------------------------------

const staffY = (bottom, clef, d) => bottom + ((d - BOTTOM_LINE[clef]) * SP) / 2;
const stepOf = (clef, d) => d - BOTTOM_LINE[clef];

function keySignature(cv, x, bottom, clef, key) {
  if (clef === "perc" || !key) return 0;
  const steps = key > 0 ? SHARP_STEPS : FLAT_STEPS;
  const shift = clef === "bass" ? -2 : 0;
  for (let i = 0; i < Math.abs(key); i++) {
    const y = bottom + ((steps[i] + shift) * SP) / 2;
    if (key > 0) sharp(cv, x + 0.7 * SP + i * 1.1 * SP, y);
    else flat(cv, x + 0.7 * SP + i * 1.0 * SP, y);
  }
  return Math.abs(key) * 1.1 * SP + 0.6 * SP;
}

function timeSignature(cv, x, bottom, [beats, unit]) {
  const size = 2.75 * SP;
  cv.centered(x + SP, bottom + 2 * SP + 0.05 * SP, String(beats), size, "F1");
  cv.centered(x + SP, bottom + 0.05 * SP, String(unit), size, "F1");
}

/** Altérations par défaut de l'armure : { F: "#", C: "#" } pour 2 dièses. */
function keyAccidentals(key) {
  const order = key > 0 ? "FCGDAEB" : "BEADGCF";
  return Object.fromEntries([...order.slice(0, Math.abs(key))].map((letter) => [letter, key > 0 ? "#" : "b"]));
}

/** Dessine les notes d'une portée pour une mesure (positions x déjà calculées). */
function drawStaffMeasure(cv, { events, clef, bottom, key, beatLength }) {
  const mid = bottom + 2 * SP;
  const fromKey = keyAccidentals(key);
  const memory = {}; // altérations déjà écrites dans la mesure

  // 1. Têtes, lignes supplémentaires, altérations, points, silences.
  for (const ev of events) {
    if (ev.rest) { rest(cv, ev.x, bottom, ev.letter); continue; }
    const half = headHalfWidth(ev.letter);
    ev.ys = ev.pitches.map((p) => staffY(bottom, clef, p.d));
    for (const p of ev.pitches) {
      const y = staffY(bottom, clef, p.d);
      const step = stepOf(clef, p.d);
      for (let l = -2; l >= step; l -= 2) cv.line(ev.x - half - 0.35 * SP, bottom + (l * SP) / 2, ev.x + half + 0.35 * SP, bottom + (l * SP) / 2, 0.9);
      for (let l = 10; l <= step; l += 2) cv.line(ev.x - half - 0.35 * SP, bottom + (l * SP) / 2, ev.x + half + 0.35 * SP, bottom + (l * SP) / 2, 0.9);
      if (clef !== "perc") {
        const expected = memory[p.d] ?? fromKey[p.letter] ?? "";
        if (p.accidental !== expected) {
          accidentalSign(cv, ev.x - half - 0.75 * SP, y, p.accidental);
          memory[p.d] = p.accidental;
        }
      }
      noteHead(cv, ev.x, y, ev.letter, p.cross);
      if (ev.dotted) cv.dot(ev.x + half + 0.6 * SP, step % 2 === 0 ? y + SP / 2 : y, 0.2 * SP);
    }
  }

  // 2. Hampes, crochets et ligatures (croches groupées par demi-mesure).
  const notes = events.filter((ev) => !ev.rest && ev.letter !== "w");
  const groups = [];
  for (const ev of notes) {
    const last = groups.at(-1);
    const beamable = ev.letter === "e" && !ev.dotted;
    const half = Math.floor(ev.start / beatLength);
    if (beamable && last?.beamable && last.half === half && last.events.at(-1).end === ev.start) last.events.push(ev);
    else groups.push({ beamable, half, events: [ev] });
  }
  for (const group of groups) {
    const all = group.events.flatMap((ev) => ev.pitches.map((p) => stepOf(clef, p.d)));
    const up = clef === "perc" || (Math.min(...all) + Math.max(...all)) / 2 < 4;
    const stemX = (ev) => ev.x + (up ? 1 : -1) * (headHalfWidth(ev.letter) - 0.45);
    const far = (ev) => (up ? Math.min(...ev.ys) : Math.max(...ev.ys)); // tête du côté opposé à la hampe
    const near = (ev) => (up ? Math.max(...ev.ys) : Math.min(...ev.ys));

    if (group.events.length === 1) {
      const ev = group.events[0];
      const x = stemX(ev);
      const tip = up ? Math.max(near(ev) + 3.5 * SP, mid) : Math.min(near(ev) - 3.5 * SP, mid);
      cv.line(x, far(ev), x, tip, 0.9);
      if (ev.letter === "e") {
        const d = up ? -1 : 1;
        cv.curve([[x, tip], [x + 0.3 * SP, tip + d * 1.3 * SP], [x + 1.5 * SP, tip + d * 1.5 * SP], [x + 0.9 * SP, tip + d * 3 * SP]], 1.4);
      }
      continue;
    }
    const xs = group.events.map(stemX);
    const x0 = xs[0], x1 = xs.at(-1);
    const slope = Math.max(-0.12, Math.min(0.12, (near(group.events.at(-1)) - near(group.events[0])) / (x1 - x0)));
    const offsets = group.events.map((ev, i) => near(ev) + (up ? 3.2 : -3.2) * SP - slope * (xs[i] - x0));
    const a = up ? Math.max(...offsets) : Math.min(...offsets);
    const beamY = (x) => a + slope * (x - x0);
    group.events.forEach((ev, i) => cv.line(xs[i], far(ev), xs[i], beamY(xs[i]), 0.9));
    const t = (up ? -1 : 1) * 0.5 * SP;
    cv.polygon([[x0 - 0.45, beamY(x0)], [x1 + 0.45, beamY(x1)], [x1 + 0.45, beamY(x1) + t], [x0 - 0.45, beamY(x0) + t]]);
  }
}

function barLine(cv, x, top, bottom, kind) {
  if (kind === "final") {
    cv.line(x - 0.75 * SP, top, x - 0.75 * SP, bottom, 0.8);
    cv.rect(x - 0.45 * SP, bottom, 0.45 * SP, top - bottom);
  } else if (kind === "repeatEnd") {
    cv.line(x - 0.75 * SP, top, x - 0.75 * SP, bottom, 0.8);
    cv.rect(x - 0.45 * SP, bottom, 0.45 * SP, top - bottom);
  } else {
    cv.line(x, top, x, bottom, 0.8);
  }
}

function repeatDots(cv, x, staffBottom) {
  cv.dot(x, staffBottom + 1.5 * SP, 0.25 * SP);
  cv.dot(x, staffBottom + 2.5 * SP, 0.25 * SP);
}

/** Petite accolade de piano, à gauche des deux portées. */
function brace(cv, x, top, bottom) {
  const mid = (top + bottom) / 2, h = top - bottom;
  cv.curve([[x, top], [x - 5, top - 0.05 * h], [x - 1, mid + 0.08 * h], [x - 6, mid]], 2.2);
  cv.curve([[x, bottom], [x - 5, bottom + 0.05 * h], [x - 1, mid - 0.08 * h], [x - 6, mid]], 2.2);
}

/**
 * Dessine toute la partition et renvoie le contenu PDF (instructions de dessin).
 * Une exception est levée si une mesure n'a pas la bonne durée.
 */
export function renderScore(score) {
  const headerWidthFor = (first) => Math.max(...(score.clefs ?? ["treble"]).map((clef) => {
    let w = { treble: 4, bass: 4.5, perc: 3 }[clef] * SP;
    if (clef !== "perc" && score.key) w += Math.abs(score.key) * 1.1 * SP + 0.6 * SP;
    if (first) w += 2.6 * SP;
    return w + 0.6 * SP;
  }));
  const cv = new Canvas();
  const time = score.time ?? [4, 4];
  const length = measureLength(time);
  const clefs = score.clefs ?? ["treble"];
  const key = score.key ?? 0;
  const perSystem = score.perSystem ?? 4;
  const measures = score.measures.map(readMeasure);

  measures.forEach((m, i) => m.parts.forEach((events, s) => {
    const total = events.reduce((sum, ev) => sum + ev.duration, 0);
    if (Math.abs(total - length) > 1e-9) throw new Error(`Mesure ${i + 1}, portée ${s + 1} : ${total} temps au lieu de ${length}`);
  }));

  // En-tête : titre, sous-titre, auteur, tempo.
  cv.centered(PAGE.width / 2, 790, score.title, 21, "F1");
  if (score.subtitle) cv.centered(PAGE.width / 2, 770, score.subtitle, 11, "F3");
  if (score.composer) cv.text(PAGE.right - textWidth(score.composer, 9.5, "F2"), 748, score.composer, 9.5, "F2");

  let y = 735; // haut du prochain système
  for (let start = 0; start < measures.length; start += perSystem) {
    const first = start === 0;
    const row = measures.slice(start, start + perSystem);
    const reach = (clef, events) => events.filter((ev) => !ev.rest).map((ev) => {
      const steps = ev.pitches.map((p) => stepOf(clef, p.d));
      const min = Math.min(...steps), max = Math.max(...steps);
      const stem = ev.letter !== "w";
      const up = clef === "perc" || (min + max) / 2 < 4;
      return { top: stem && up ? max + 7 : max, bottom: stem && !up ? min - 7 : min };
    });
    const firstReach = row.flatMap((m) => reach(clefs[0], m.parts[0]));
    const lastClef = clefs.length - 1;
    const lastReach = row.flatMap((m) => reach(clefs[lastClef], m.parts[lastClef]));
    const highest = Math.max(8, ...firstReach.map((r) => r.top));
    const lowest = Math.min(0, ...lastReach.map((r) => r.bottom));
    const hasChords = row.some((m) => m.chords.length);
    const hasLabel = row.some((m) => m.label);

    // Hauteur au-dessus de la première portée : notes aiguës, accords, indications.
    const tempoY = y - 0.6 * SP; // le tempo, tout en haut du premier système
    let above = first && score.tempo ? 2.6 * SP : 0;
    if (hasLabel) above += 1.6 * SP;
    const labelBase = y - above;
    if (hasChords) above += 2 * SP;
    const chordBase = y - above;
    above += Math.max(0, (highest - 8) * SP / 2) + 1.2 * SP;

    const width = (PAGE.right - PAGE.left - headerWidthFor(first)) / perSystem;
    const right = PAGE.left + headerWidthFor(first) + row.length * width;
    const bottoms = [];
    let cursor = y - above - 4 * SP - 1.5 * SP; // bas de la première portée
    bottoms.push(cursor);
    if (clefs[1]) { cursor -= 10 * SP; bottoms.push(cursor); }
    const lyricsY = cursor + Math.min(-3.2 * SP, (lowest * SP) / 2 - 2 * SP);
    let tabBottom = null;
    if (score.tab) tabBottom = cursor + Math.min(-3 * SP, (lowest * SP) / 2 - 1.5 * SP) - 5 * TAB_SP;
    const systemBottom = tabBottom ?? (row.some((m) => m.lyrics.length) ? lyricsY - SP : cursor + Math.min(0, (lowest * SP) / 2) - 1.5 * SP);
    if (systemBottom < 70) throw new Error("La partition ne tient pas sur une page");

    // Portées (5 lignes) et tablature (6 lignes).
    for (const bottom of bottoms) for (let l = 0; l < 5; l++) cv.line(PAGE.left, bottom + l * SP, right, bottom + l * SP, 0.6);
    if (tabBottom != null) {
      for (let l = 0; l < 6; l++) cv.line(PAGE.left, tabBottom + l * TAB_SP, right, tabBottom + l * TAB_SP, 0.6);
      ["T", "A", "B"].forEach((c, i) => cv.centered(PAGE.left + 1.3 * SP, tabBottom + 3.6 * TAB_SP - i * 1.35 * TAB_SP, c, 1.2 * TAB_SP, "F1"));
    }
    if (clefs.length > 1) {
      cv.line(PAGE.left, bottoms[0] + 4 * SP, PAGE.left, bottoms[1], 1);
      brace(cv, PAGE.left - 3, bottoms[0] + 4 * SP, bottoms[1]);
    }

    // Clés, armures, chiffrage.
    clefs.forEach((clef, s) => {
      const bottom = bottoms[s];
      const x = PAGE.left + 0.4 * SP;
      if (clef === "treble") trebleClef(cv, x, bottom);
      else if (clef === "bass") bassClef(cv, x, bottom);
      else percClef(cv, x, bottom);
      let w = { treble: 4, bass: 4.5, perc: 3 }[clef] * SP;
      w += keySignature(cv, PAGE.left + w - 0.5 * SP, bottom, clef, key);
      if (first) { timeSignature(cv, PAGE.left + w, bottom, time); w += 2.6 * SP; }
    });
    if (first && score.tempo) {
      const tx = PAGE.left + 0.5 * SP, ty = tempoY - 1.6 * SP;
      cv.add(`${ellipse(tx, ty, 0.45 * SP, 0.32 * SP, 20)} f`);
      cv.line(tx + 0.42 * SP, ty, tx + 0.42 * SP, ty + 2.3 * SP, 0.8);
      cv.text(tx + 1.1 * SP, ty - 0.35 * SP, `= ${score.tempo}`, 10, "F2");
    }

    // Mesures. L'espace entre deux notes grandit avec leur durée, mais moins
    // vite qu'elle : une croche a assez de place, une ronde n'en prend pas trop.
    row.forEach((m, i) => {
      const x0 = PAGE.left + headerWidthFor(first) + i * width;
      const x1 = x0 + width;
      const left = (m.repeatStart ? 3.2 : 2.2) * SP;
      const starts = [...new Set(m.parts.flatMap((events) => {
        let beat = 0;
        return events.map((ev) => { const at = beat; beat += ev.duration; return at; });
      }))].sort((a, b) => a - b);
      const space = (d) => 0.35 + Math.pow(d, 0.6);
      const marks = [0];
      starts.forEach((at, j) => marks.push(marks[j] + space((starts[j + 1] ?? length) - at)));
      const total = marks.at(-1);
      const xAt = (beat) => {
        const j = starts.indexOf(beat);
        return x0 + left + (marks[j === -1 ? 0 : j] / total) * (width - left - 1.2 * SP);
      };

      if (m.repeatStart) {
        for (const bottom of bottoms) {
          cv.rect(x0, bottom, 0.45 * SP, 4 * SP);
          cv.line(x0 + 0.75 * SP, bottom + 4 * SP, x0 + 0.75 * SP, bottom, 0.8);
          repeatDots(cv, x0 + 1.25 * SP, bottom);
        }
      }

      m.parts.forEach((events, s) => {
        let beat = 0;
        for (const ev of events) {
          ev.start = beat; ev.end = beat + ev.duration; ev.x = xAt(beat);
          beat = ev.end;
        }
        drawStaffMeasure(cv, { events, clef: clefs[s], bottom: bottoms[s], key, beatLength: length / 2 });
      });

      // Accords au-dessus, indications, paroles, tablature.
      for (const [label, beat] of m.chords) chordSymbol(cv, xAt(beat) - 0.6 * SP, chordBase, label);
      if (m.label) cv.text(x0 + 0.3 * SP, labelBase, m.label, 9.5, "F3");
      const sung = m.parts[0].filter((ev) => !ev.rest);
      m.lyrics.forEach((syllable, j) => {
        const ev = sung[j];
        if (!ev || !syllable) return;
        const word = syllable.replace(/-$/, "");
        cv.centered(ev.x, lyricsY, word, 10, "F2");
        if (syllable.endsWith("-")) {
          const next = sung[j + 1]?.x ?? ev.x + 2.5 * SP;
          cv.centered((ev.x + textWidth(word, 10, "F2") / 2 + next - textWidth(m.lyrics[j + 1] ?? "", 10, "F2") / 2) / 2, lyricsY, "-", 10, "F2");
        }
      });
      if (tabBottom != null) {
        for (const ev of m.parts[0]) {
          if (!ev.tab) continue;
          const ty = tabBottom + (6 - ev.tab.string) * TAB_SP;
          const label = String(ev.tab.fret);
          const w = textWidth(label, 9, "F1") + 2;
          cv.add("1 g"); cv.rect(ev.x - w / 2, ty - 4, w, 8); cv.add("0 g");
          cv.centered(ev.x, ty - 3.2, label, 9, "F1");
        }
      }

      // Barres de mesure (reliées sur les deux portées du piano).
      const last = start + i === measures.length - 1;
      const kind = m.repeatEnd ? "repeatEnd" : last ? "final" : "single";
      const top = bottoms[0] + 4 * SP;
      if (clefs.length > 1) barLine(cv, x1, top, bottoms[1], kind);
      else barLine(cv, x1, top, bottoms[0], kind);
      if (m.repeatEnd) for (const bottom of bottoms) repeatDots(cv, x1 - 1.35 * SP, bottom);
      if (tabBottom != null) barLine(cv, x1, tabBottom + 5 * TAB_SP, tabBottom, kind);
    });

    y = systemBottom - 2.2 * SP;
  }

  // Notes de travail sous la musique.
  (score.notes ?? []).forEach((line, i) => cv.text(PAGE.left, y - 6 - i * 16, line, 10.5, "F3"));
  return cv.ops.join("\n");
}

/**
 * Assemble un PDF d'une page à partir d'instructions de dessin.
 * Un PDF est un fichier texte structuré : des « objets » numérotés, puis une
 * table « xref » qui indique la position (en octets) de chaque objet.
 */
export function buildPdf(content, fonts) {
  const fontRefs = fonts.map((_, i) => `/F${i + 1} ${5 + i} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Contents 4 0 R ` +
      `/Resources << /Font << ${fontRefs} >> >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ...fonts.map((name) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`),
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((object, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}

/** Une partition complète, prête à être écrite sur le disque (encodage latin1). */
export function makeScorePdf(score) {
  return buildPdf(renderScore(score), ["Helvetica-Bold", "Helvetica", "Helvetica-Oblique"]);
}
