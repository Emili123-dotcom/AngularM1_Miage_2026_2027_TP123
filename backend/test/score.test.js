import test from "node:test";
import assert from "node:assert/strict";
import { makeScorePdf, measureLength, parseEvent, parsePitch, readMeasure, renderScore } from "../scripts/score-pdf.js";
import { SCORES } from "../scripts/scores.js";
import { SEED_TRACKS } from "../scripts/seed-data.js";

/*
 * Jam Club — de vraies partitions dans les PDF de démonstration.
 * Fonctions pures : aucune base de données, aucun fichier écrit.
 */

test("parsePitch() : lettre, altération, octave et position sur la portée", () => {
  assert.deepEqual(parsePitch("C4"), { letter: "C", accidental: "", d: 28, cross: false });
  assert.deepEqual(parsePitch("F#3"), { letter: "F", accidental: "#", d: 24, cross: false });
  assert.equal(parsePitch("Bb2").accidental, "b");
  assert.equal(parsePitch("G5x").cross, true, "x = tête en croix (batterie)");
  assert.throws(() => parsePitch("H4"), /illisible/);
});

test("parseEvent() : durées, note pointée, accord, silence et tablature", () => {
  assert.equal(parseEvent("A4q").duration, 1);
  assert.equal(parseEvent("A4e").duration, 0.5);
  assert.equal(parseEvent("[D4F4A4]q.").duration, 1.5, "noire pointée = 1 temps et demi");
  assert.equal(parseEvent("[D4F4A4]q.").pitches.length, 3);
  assert.equal(parseEvent("rh").rest, true);
  assert.deepEqual(parseEvent("A4e@4:7").tab, { string: 4, fret: 7 });
  assert.throws(() => parseEvent("A4z"), /illisible/);
});

test("measureLength() : nombre de noires dans une mesure", () => {
  assert.equal(measureLength([4, 4]), 4);
  assert.equal(measureLength([3, 4]), 3);
  assert.equal(measureLength([6, 8]), 3);
});

test("readMeasure() accepte une chaîne ou un objet avec accords et paroles", () => {
  assert.equal(readMeasure("C4w").parts[0].length, 1);
  const m = readMeasure({ n: "E4q G4q G4q A4q", c: "C", l: ["Quand", "la"] });
  assert.deepEqual(m.chords, [["C", 0]]);
  assert.deepEqual(m.lyrics, ["Quand", "la"]);
});

test("renderScore() refuse une mesure qui n'a pas la bonne durée", () => {
  assert.throws(() => renderScore({ title: "Faux", measures: ["C4q D4q E4q"] }), /3 temps au lieu de 4/);
});

test("chaque partition de démonstration a des mesures complètes et tient sur une page", () => {
  for (const [name, score] of Object.entries(SCORES)) {
    assert.doesNotThrow(() => renderScore(score), name);
  }
});

test("une partition dessine des portées, une clé et des notes (pas seulement du texte)", () => {
  const ops = renderScore(SCORES.reel);
  const staffLines = ops.split("\n").filter((op) => op.endsWith(" l S") && op.startsWith("0.6 w")).length;
  assert.ok(staffLines >= 10, "au moins 2 portées de 5 lignes");
  assert.ok(ops.includes(" c h f"), "des têtes de notes (ellipses pleines)");
  assert.ok(ops.includes("(Reel irlandais en Ré)"), "le titre, accents compris (latin1)");
});

test("l'armure évite les altérations inutiles : Bb en Fa majeur n'a pas de bémol dessiné", () => {
  const withKey = renderScore({ title: "t", key: -1, clefs: ["bass"], measures: ["Bb2w"] });
  const withoutKey = renderScore({ title: "t", key: 0, clefs: ["bass"], measures: ["Bb2w"] });
  const flats = (ops) => ops.split("\n").filter((op) => op.startsWith("1.5 w 1 J")).length; // ventre du bémol
  assert.equal(flats(withKey), 1, "seulement le bémol de l'armure");
  assert.equal(flats(withoutKey), 1, "sans armure : un bémol devant la note");
});

test("chaque PDF de démonstration est une vraie partition, bien formée", () => {
  const pdfTracks = SEED_TRACKS.filter((t) => t.source === "pdf");
  assert.equal(pdfTracks.length, 8);
  for (const track of pdfTracks) {
    assert.ok(track.score, `${track.title} : une partition`);
    const pdf = makeScorePdf(track.score);
    assert.ok(pdf.startsWith("%PDF-1.4\n") && pdf.trimEnd().endsWith("%%EOF"), track.title);
    const xrefStart = Number(pdf.match(/startxref\n(\d+)/)[1]);
    assert.ok(pdf.slice(xrefStart).startsWith("xref"), track.title);
    const offsets = [...pdf.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    offsets.forEach((offset, i) => assert.ok(pdf.slice(offset).startsWith(`${i + 1} 0 obj`), `${track.title} : objet ${i + 1}`));
    const [, length, content] = pdf.match(/\/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/);
    assert.equal(Number(length), content.length, `${track.title} : /Length exact`);
    assert.ok(/^[\x00-\xff]*$/.test(pdf), `${track.title} : uniquement du latin1`);
  }
});
