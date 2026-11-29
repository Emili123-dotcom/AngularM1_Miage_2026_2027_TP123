import test from "node:test";
import assert from "node:assert/strict";
import { freq, PRESET_NAMES, renderPreset, SR, toWav } from "../scripts/synth.js";
import { SEED_TRACKS, sourceExtension, sourceMimeType } from "../scripts/seed-data.js";

/*
 * Jam Club — les sons de démonstration générés (synth.js).
 * On ne peut pas « écouter » dans un test : on vérifie la forme des fichiers,
 * leur durée, leur volume, et surtout que les morceaux qui jouent ensemble
 * ont exactement la même durée (sinon « Jouer ensemble » se décale).
 */

/** Lit un WAV 16 bits mono : durée (s), volume moyen (RMS) et crête. */
function analyse(wav) {
  const n = (wav.length - 44) / 2;
  let sum = 0, peak = 0;
  for (let i = 0; i < n; i++) {
    const v = wav.readInt16LE(44 + i * 2) / 32768;
    sum += v * v;
    peak = Math.max(peak, Math.abs(v));
  }
  return { seconds: n / SR, rms: Math.sqrt(sum / n), peak };
}

test("freq() : La4 = 440 Hz, une octave double la fréquence", () => {
  assert.equal(freq("A4"), 440);
  assert.ok(Math.abs(freq("A3") - 220) < 1e-9);
  assert.ok(Math.abs(freq("C4") - 261.63) < 0.01);
  assert.throws(() => freq("H4"), /inconnue/);
});

test("toWav() écrit un en-tête WAV correct (16 bits, mono)", () => {
  const wav = toWav(new Float32Array(SR)); // une seconde de silence
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.toString("ascii", 8, 12), "WAVE");
  assert.equal(wav.readUInt16LE(22), 1, "mono");
  assert.equal(wav.readUInt32LE(24), SR);
  assert.equal(wav.readUInt32LE(40), SR * 2, "taille des données");
});

test("chaque morceau généré a une durée raisonnable, du son, et aucune saturation", () => {
  for (const name of PRESET_NAMES) {
    const { seconds, rms, peak } = analyse(renderPreset(name));
    assert.ok(seconds >= 10 && seconds <= 60, `${name} : ${seconds} s`);
    assert.ok(rms > 0.03, `${name} : trop silencieux (${rms})`);
    assert.ok(peak <= 0.9, `${name} : crête ${peak}`);
  }
});

test("le même morceau donne toujours exactement le même fichier", () => {
  assert.ok(renderPreset("funk-bass").equals(renderPreset("funk-bass")));
});

test("Jouer ensemble : les réponses durent exactement autant que le morceau d'origine", () => {
  const sourceOf = (title) => SEED_TRACKS.find((t) => t.title === title).source.slice(4);
  for (const reply of SEED_TRACKS.filter((t) => t.replyTo)) {
    const origin = analyse(renderPreset(sourceOf(reply.replyTo))).seconds;
    const part = analyse(renderPreset(reply.source.slice(4))).seconds;
    assert.equal(part, origin, `${reply.title} ne dure pas comme « ${reply.replyTo} »`);
  }
});

test("chaque morceau de démo « gen: » existe dans synth.js", () => {
  for (const track of SEED_TRACKS.filter((t) => t.source.startsWith("gen:"))) {
    assert.ok(PRESET_NAMES.includes(track.source.slice(4)), track.source);
  }
});

test("sourceExtension() et sourceMimeType() suivent la source du fichier", () => {
  assert.equal(sourceExtension("pdf"), "pdf");
  assert.equal(sourceExtension("gen:funk-bass"), "wav");
  assert.equal(sourceExtension("file:chopin-nocturne-op15-1.ogg"), "ogg");
  assert.equal(sourceMimeType("gen:funk-bass"), "audio/wav");
  assert.equal(sourceMimeType("file:x.ogg"), "audio/ogg");
  assert.equal(sourceMimeType("pdf"), "application/pdf");
  assert.throws(() => sourceExtension("song1"), /inconnue/);
});
