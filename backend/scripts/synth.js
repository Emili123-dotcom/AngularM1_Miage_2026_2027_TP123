/**
 * Jam Club — sons de démonstration générés par le calcul (aucune bibliothèque).
 *
 * Chaque morceau de démo a son propre son : batterie, basse, guitare, piano,
 * voix. Les morceaux qui « vont ensemble » partagent le MÊME tempo et la MÊME
 * tonalité, pour que « Jouer ensemble » sonne comme un groupe :
 *   - blues en La, 80 BPM : backing track d'Emili, piano de Léa, solo d'Emili ;
 *   - funk en Mi mineur, 95 BPM : groove d'Emili, basse de Karim, guitare de Yanis.
 *
 * Instruments :
 *   - guitare et basse : corde pincée (algorithme de Karplus-Strong) ;
 *   - piano : somme de partiels qui s'éteignent, plus aigus = plus courts ;
 *   - voix : « aah » chanté (harmoniques filtrées par les formants de la voyelle a) ;
 *   - batterie : grosse caisse (sinus qui descend), caisse claire et cymbales (bruit).
 *
 * Tout est déterministe (hasard « graine fixe ») : le même morceau donne
 * toujours exactement le même fichier, ce qui permet de le tester.
 */

export const SR = 22050; // fréquence d'échantillonnage (Hz) : suffisante pour une démo, fichiers légers

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
}

const NOTE_INDEX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** « A3 », « F#2 », « Bb4 » → fréquence en Hz (La4 = 440 Hz). */
export function freq(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`Note inconnue : ${name}`);
  const midi = 12 * (Number(m[3]) + 1) + NOTE_INDEX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Une piste mono où l'on « pose » des sons à un instant donné. */
class Mix {
  constructor(seconds) { this.buf = new Float32Array(Math.ceil(seconds * SR)); }
  add(atSeconds, samples, gain = 1) {
    const start = Math.round(atSeconds * SR);
    for (let i = 0; i < samples.length && start + i < this.buf.length; i++) {
      if (start + i >= 0) this.buf[start + i] += samples[i] * gain;
    }
  }
}

/** Chronologie musicale : convertit (mesure, temps) en secondes, avec swing optionnel. */
function timeline(bpm, { swing = 0, beatsPerBar = 4 } = {}) {
  const beat = 60 / bpm;
  return {
    beat,
    bar: beat * beatsPerBar,
    /** Instant d'un temps : `pos` en temps (0, 0.5, 1.75…) dans la mesure `bar`. */
    at(bar, pos) {
      const whole = Math.floor(pos);
      let frac = pos - whole;
      if (swing && Math.abs(frac - 0.5) < 1e-9) frac = 0.5 + swing / 2; // croche « ternaire »
      return (bar * beatsPerBar + whole + frac) * beat;
    },
  };
}

// ---------------------------------------------------------------------------
// Instruments
// ---------------------------------------------------------------------------

/** Corde pincée (Karplus-Strong) : guitare, basse. `bright` règle l'attaque, `damp` l'extinction. */
function pluck(f, dur, { bright = 0.6, damp = 0.996, seed = 1, muted = false } = {}) {
  const r = rng(seed + Math.round(f * 10));
  const n = Math.max(2, Math.round(SR / f));
  const ring = new Float32Array(n);
  let prev = 0;
  for (let i = 0; i < n; i++) { const v = r(); ring[i] = prev = prev + bright * (v - prev); } // bruit adouci
  const len = Math.round((dur + 0.06) * SR);
  const out = new Float32Array(len);
  const decay = muted ? 0.93 : damp;
  for (let i = 0, k = 0; i < len; i++, k = (k + 1) % n) {
    const next = ring[(k + 1) % n];
    out[i] = ring[k];
    ring[k] = decay * 0.5 * (ring[k] + next);
    if (i > dur * SR) out[i] *= Math.max(0, 1 - (i - dur * SR) / (0.06 * SR)); // relâchement
  }
  return out;
}

/** Saturation douce (guitare rock / metal). */
function drive(samples, amount) {
  const out = new Float32Array(samples.length);
  const norm = Math.tanh(amount);
  for (let i = 0; i < samples.length; i++) out[i] = Math.tanh(samples[i] * amount) / norm;
  return out;
}

/** Accord gratté : les cordes partent l'une après l'autre (vers le bas ou vers le haut). */
function strum(notes, dur, { up = false, spread = 0.012, ...opts } = {}) {
  const order = up ? [...notes].reverse() : notes;
  const len = Math.round((dur + spread * notes.length + 0.1) * SR);
  const out = new Float32Array(len);
  order.forEach((note, i) => {
    const s = pluck(freq(note), dur, { ...opts, seed: (opts.seed ?? 1) + i * 7 });
    const off = Math.round(i * spread * SR);
    for (let j = 0; j < s.length && off + j < len; j++) out[off + j] += s[j] / Math.sqrt(notes.length);
  });
  return out;
}

/** Piano : partiels légèrement « désaccordés » (inharmonicité), les aigus s'éteignent plus vite. */
function piano(f, dur, vel = 0.8) {
  const len = Math.round((dur + 0.35) * SR);
  const out = new Float32Array(len);
  const B = 0.00035;
  for (let p = 1; p <= 8; p++) {
    const fp = f * p * Math.sqrt(1 + B * p * p);
    if (fp > SR / 2.2) break;
    const amp = vel / Math.pow(p, 1.25);
    const tau = 0.9 + 3.2 / (p + f / 260); // durée d'extinction (s)
    const w = (2 * Math.PI * fp) / SR;
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      let env = Math.exp(-t / tau) * Math.min(1, t / 0.004);
      if (t > dur) env *= Math.exp(-(t - dur) / 0.08); // touche relâchée : étouffoir
      out[i] += amp * env * Math.sin(w * i);
    }
  }
  const r = rng(Math.round(f));
  for (let i = 0; i < 0.012 * SR; i++) out[i] += r() * 0.06 * vel * (1 - i / (0.012 * SR)); // marteau
  return out;
}

/** Accord de piano. */
function pianoChord(notes, dur, vel = 0.7) {
  const parts = notes.map((n) => piano(freq(n), dur, vel / Math.sqrt(notes.length)));
  const out = new Float32Array(Math.max(...parts.map((p) => p.length)));
  for (const p of parts) for (let i = 0; i < p.length; i++) out[i] += p[i];
  return out;
}

/** Voix chantée sur « aah » : harmoniques filtrées par les formants du a, vibrato, souffle. */
const FORMANTS_A = [[800, 80, 1], [1150, 90, 0.5], [2900, 120, 0.25], [3900, 130, 0.12]];
function voice(f, dur, { vel = 0.8, vibrato = true, seed = 3 } = {}) {
  const len = Math.round((dur + 0.15) * SR);
  const out = new Float32Array(len);
  const harmonics = Math.min(40, Math.floor(4500 / f));
  const amps = [];
  for (let k = 1; k <= harmonics; k++) {
    const hf = k * f;
    let g = 0;
    for (const [fc, bw, a] of FORMANTS_A) g += a / (1 + ((hf - fc) / bw) ** 2);
    amps.push(g / k ** 0.6);
  }
  const phases = new Float64Array(harmonics);
  const r = rng(seed);
  let noise = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const vib = vibrato ? Math.min(1, Math.max(0, (t - 0.25) / 0.3)) * 0.012 * Math.sin(2 * Math.PI * 5.4 * t) : 0;
    const fNow = f * (1 + vib);
    let s = 0;
    for (let k = 0; k < harmonics; k++) {
      phases[k] += (2 * Math.PI * fNow * (k + 1)) / SR;
      s += amps[k] * Math.sin(phases[k]);
    }
    noise = 0.9 * noise + 0.1 * r(); // souffle
    let env = Math.min(1, t / 0.07);
    if (t > dur) env *= Math.max(0, 1 - (t - dur) / 0.15);
    out[i] = (s * 0.35 + noise * 0.05) * env * vel;
  }
  return out;
}

// --- Batterie ---
function kick(vel = 1) {
  const out = new Float32Array(Math.round(0.35 * SR));
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * (45 + 95 * Math.exp(-t * 28))) / SR;
    out[i] = Math.sin(ph) * Math.exp(-t * 9) * vel;
  }
  return out;
}
function snare(vel = 1, seed = 5) {
  const r = rng(seed);
  const out = new Float32Array(Math.round(0.25 * SR));
  let lp = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const n = r();
    lp = 0.6 * lp + 0.4 * n;
    out[i] = ((n - lp) * 0.7 * Math.exp(-t * 18) + Math.sin(2 * Math.PI * 185 * t) * 0.5 * Math.exp(-t * 30)) * vel;
  }
  return out;
}
function hat(vel = 0.5, open = false, seed = 9) {
  const r = rng(seed);
  const out = new Float32Array(Math.round((open ? 0.35 : 0.06) * SR));
  let prev = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const n = r();
    out[i] = (n - prev) * Math.exp(-t * (open ? 9 : 70)) * vel; // bruit aigu (passe-haut simple)
    prev = n;
  }
  return out;
}
function cymbal(vel = 0.6, seed = 11) {
  const r = rng(seed);
  const out = new Float32Array(Math.round(1.4 * SR));
  let prev = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const n = r();
    out[i] = ((n - prev) * 0.8 + Math.sin(2 * Math.PI * 4200 * t) * 0.1) * Math.exp(-t * 2.6) * vel;
    prev = n;
  }
  return out;
}
function tom(f, vel = 0.9) {
  const out = new Float32Array(Math.round(0.4 * SR));
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * f * (1 + 0.5 * Math.exp(-t * 20))) / SR;
    out[i] = Math.sin(ph) * Math.exp(-t * 7) * vel;
  }
  return out;
}
/** Petit « tchak » de guitare étouffée (funk, reggae). */
function chuck(seed = 21) {
  const r = rng(seed);
  const out = new Float32Array(Math.round(0.05 * SR));
  for (let i = 0; i < out.length; i++) out[i] = r() * Math.exp(-(i / SR) * 90) * 0.5;
  return out;
}

// ---------------------------------------------------------------------------
// Finition : un peu de réverbération et un niveau correct
// ---------------------------------------------------------------------------

function reverb(buf, mixAmount = 0.18) {
  const out = Float32Array.from(buf);
  for (const [ms, fb] of [[29.7, 0.72], [37.1, 0.7], [41.1, 0.68], [43.7, 0.66]]) {
    const d = Math.round((ms / 1000) * SR);
    const comb = new Float32Array(buf.length);
    for (let i = 0; i < buf.length; i++) comb[i] = buf[i] + (i >= d ? comb[i - d] * fb : 0);
    for (let i = 0; i < buf.length; i++) out[i] += (comb[i] * mixAmount) / 4;
  }
  return out;
}

function finish(mix, { space = 0.18 } = {}) {
  let buf = space ? reverb(mix.buf, space) : mix.buf;
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  const g = peak > 0 ? 0.89 / peak : 1;
  const fade = Math.round(0.4 * SR);
  for (let i = 0; i < buf.length; i++) {
    buf[i] *= g;
    if (i > buf.length - fade) buf[i] *= (buf.length - i) / fade;
  }
  return buf;
}

/** Échantillons → fichier WAV (16 bits, mono). */
export function toWav(samples) {
  const out = Buffer.alloc(44 + samples.length * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + samples.length * 2, 4); out.write('WAVE', 8);
  out.write('fmt ', 12); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
  out.write('data', 36); out.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return out;
}

// ---------------------------------------------------------------------------
// Les morceaux
// ---------------------------------------------------------------------------

// Blues en La, 80 BPM, croches ternaires : grille de 12 mesures.
const BLUES = { bpm: 80, swing: 1 / 3, grid: ['A', 'A', 'A', 'A', 'D', 'D', 'A', 'A', 'E', 'D', 'A', 'E'] };
const BLUES_ROOT = { A: 'A2', D: 'D3', E: 'E2' };
const BLUES_BOOGIE = { // basse + guitare : fondamentale, quinte, sixte, quinte
  A: ['A2', 'E3', 'F#3', 'E3'], D: ['D3', 'A3', 'B3', 'A3'], E: ['E2', 'B2', 'C#3', 'B2'],
};

// Funk en Mi mineur, 95 BPM, 8 mesures jouées deux fois.
const FUNK = { bpm: 95, bars: 16 };

function drumsPattern(mix, t, bars, pattern) {
  for (let b = 0; b < bars; b++) pattern(b, (pos, sound, gain = 1) => mix.add(t.at(b, pos), sound, gain));
}

const PRESETS = {
  /** Emili — Blues en La : batterie, basse et guitare boogie (pour improviser). */
  'blues-backing'() {
    const t = timeline(BLUES.bpm, { swing: BLUES.swing });
    const mix = new Mix(12 * t.bar + 2);
    BLUES.grid.forEach((ch, b) => {
      for (let beat = 0; beat < 4; beat++) {
        mix.add(t.at(b, beat), beat % 2 ? snare(0.7) : kick(0.9), 0.8);
        mix.add(t.at(b, beat), hat(0.35), 0.6);
        mix.add(t.at(b, beat + 0.5), hat(0.25), 0.6);
        mix.add(t.at(b, beat), pluck(freq(BLUES_BOOGIE[ch][beat]) / 2, t.beat * 0.9, { bright: 0.4, seed: 2 }), 0.9);
        for (const half of [0, 0.5]) {
          const n = BLUES_BOOGIE[ch][beat];
          const fifth = { A2: 'E3', E2: 'B2', D3: 'A3' }[BLUES_ROOT[ch]];
          mix.add(t.at(b, beat + half), strum([BLUES_ROOT[ch], n === BLUES_ROOT[ch] ? fifth : n], t.beat * 0.4, { muted: true, bright: 0.7 }), 0.5);
        }
      }
    });
    return finish(mix);
  },

  /** Léa — Piano sur le blues d'Emili : accords sur les temps 2 et 4, même grille, même tempo. */
  'blues-piano'() {
    const t = timeline(BLUES.bpm, { swing: BLUES.swing });
    const mix = new Mix(12 * t.bar + 2);
    const voicing = { A: ['G3', 'C#4', 'E4', 'A4'], D: ['F#3', 'C4', 'D4', 'A4'], E: ['G#3', 'D4', 'E4', 'B4'] };
    BLUES.grid.forEach((ch, b) => {
      mix.add(t.at(b, 1), pianoChord(voicing[ch], t.beat * 0.6, 0.8));
      mix.add(t.at(b, 2.5), pianoChord(voicing[ch], t.beat * 0.3, 0.55));
      mix.add(t.at(b, 3), pianoChord(voicing[ch], t.beat * 0.6, 0.8));
      if (b === 11) mix.add(t.at(b, 3.5), pianoChord(['G#4', 'B4', 'E5'], t.beat, 0.6));
    });
    return finish(mix);
  },

  /** Emili — Mon solo : guitare solo sur la gamme pentatonique de La, même tempo que le blues. */
  'blues-solo'() {
    const t = timeline(BLUES.bpm, { swing: BLUES.swing });
    const mix = new Mix(8 * t.bar + 2);
    const phrases = [
      [[0, 'E4', 1], [1, 'G4', 0.5], [1.5, 'A4', 0.5], [2, 'C5', 1], [3, 'A4', 1]],
      [[0, 'G4', 0.5], [0.5, 'E4', 0.5], [1, 'D4', 1], [2, 'E4', 2]],
      [[0, 'A4', 0.5], [0.5, 'C5', 0.5], [1, 'D5', 1], [2, 'E5', 1], [3, 'D5', 0.5], [3.5, 'C5', 0.5]],
      [[0, 'A4', 3]],
      [[0, 'E5', 0.5], [0.5, 'D5', 0.5], [1, 'C5', 0.5], [1.5, 'A4', 0.5], [2, 'G4', 1], [3, 'E4', 1]],
      [[0, 'G4', 1], [1, 'A4', 0.5], [1.5, 'G4', 0.5], [2, 'E4', 2]],
      [[0, 'C5', 0.5], [0.5, 'A4', 0.5], [1, 'G4', 0.5], [1.5, 'E4', 0.5], [2, 'D4', 1], [3, 'E4', 1]],
      [[0, 'A3', 3]],
    ];
    phrases.forEach((bar, b) => bar.forEach(([pos, n, d]) =>
      mix.add(t.at(b, pos), drive(pluck(freq(n), d * t.beat, { bright: 0.85, damp: 0.998, seed: 5 }), 2.2), 0.8)));
    return finish(mix, { space: 0.3 });
  },

  /** Emili — Groove funk à 95 BPM : batterie seule (charleston en doubles croches, notes fantômes). */
  'funk-drums'() {
    const t = timeline(FUNK.bpm);
    const mix = new Mix(FUNK.bars * t.bar + 2);
    drumsPattern(mix, t, FUNK.bars, (b, hit) => {
      for (let s = 0; s < 16; s++) hit(s / 4, hat(s % 2 ? 0.22 : 0.4), 0.7);
      hit(0, kick()); hit(1.75, kick(0.8)); hit(2.5, kick(0.9));
      hit(1, snare()); hit(3, snare());
      hit(2.25, snare(0.25), 0.6); hit(3.75, snare(0.25), 0.6); // notes fantômes
      if (b % 8 === 0) hit(0, cymbal(0.5), 0.6);
    });
    return finish(mix, { space: 0.08 });
  },

  /** Karim — Ligne de basse sur le groove d'Emili : Mi mineur, 95 BPM, même structure. */
  'funk-bass'() {
    const t = timeline(FUNK.bpm);
    const mix = new Mix(FUNK.bars * t.bar + 2);
    const riff = [[0, 'E2', 0.5], [0.75, 'E2', 0.2], [1.5, 'G2', 0.25], [1.75, 'A2', 0.25], [2.5, 'E2', 0.4], [3, 'D3', 0.25], [3.25, 'E3', 0.2], [3.5, 'B2', 0.4]];
    for (let b = 0; b < FUNK.bars; b++) for (const [pos, n, d] of riff) {
      const note = b % 4 === 3 && pos >= 2.5 ? { E2: 'G2', D3: 'A2', E3: 'G2', B2: 'B2' }[n] : n;
      mix.add(t.at(b, pos), pluck(freq(note), d * t.beat, { bright: 0.45, damp: 0.995, seed: 8 }), 1);
    }
    return finish(mix, { space: 0.06 });
  },

  /** Yanis — Guitare rythmique sur le groove d'Emili : accords Em9 en contretemps. */
  'funk-guitar'() {
    const t = timeline(FUNK.bpm);
    const mix = new Mix(FUNK.bars * t.bar + 2);
    const em9 = ['E3', 'G3', 'D4', 'F#4', 'B4'];
    const a9 = ['A2', 'E3', 'G3', 'B3', 'E4'];
    for (let b = 0; b < FUNK.bars; b++) {
      const ch = b % 4 === 3 ? a9 : em9;
      for (const pos of [0.5, 1.25, 2.5, 3.25, 3.75]) mix.add(t.at(b, pos), strum(ch, t.beat * 0.2, { up: pos % 1 !== 0.5, bright: 0.9, spread: 0.006 }), 0.6);
      for (const pos of [0.25, 1, 1.75, 2, 2.75, 3.5]) mix.add(t.at(b, pos), chuck(b * 7 + pos * 4), 0.6);
    }
    return finish(mix, { space: 0.12 });
  },

  /** Karim — Ligne de basse funk (slap) : pouce sur les graves, « pop » sur l'octave. */
  'funk-slap'() {
    const t = timeline(FUNK.bpm);
    const mix = new Mix(8 * t.bar + 2);
    const riff = [[0, 'E2'], [0.5, 'E3', true], [0.75, 'E2'], [1.5, 'G2'], [1.75, 'G3', true], [2.5, 'A2'], [3, 'A3', true], [3.25, 'B2'], [3.5, 'D3', true]];
    for (let b = 0; b < 8; b++) for (const [pos, n, pop] of riff) {
      mix.add(t.at(b, pos), pluck(freq(n), t.beat * (pop ? 0.2 : 0.35), { bright: pop ? 0.95 : 0.8, damp: 0.994, seed: 9 }), pop ? 0.8 : 1);
    }
    return finish(mix, { space: 0.06 });
  },

  /** Karim — Rock lent en Mi, 70 BPM : batterie, basse, guitare saturée en accords de puissance. */
  'rock-slow'() {
    const t = timeline(70);
    const mix = new Mix(8 * t.bar + 3);
    const prog = [['E2', 'B2', 'E3'], ['E2', 'B2', 'E3'], ['C3', 'G3', 'C4'], ['D3', 'A3', 'D4']];
    for (let b = 0; b < 8; b++) {
      const ch = prog[b % 4];
      mix.add(t.at(b, 0), drive(strum(ch, t.bar * 0.95, { bright: 0.8, damp: 0.999 }), 4), 0.5);
      for (let beat = 0; beat < 4; beat++) {
        mix.add(t.at(b, beat), beat % 2 ? snare(0.8) : kick(), 0.8);
        mix.add(t.at(b, beat), hat(0.35), 0.6); mix.add(t.at(b, beat + 0.5), hat(0.25), 0.6);
        mix.add(t.at(b, beat), pluck(freq(ch[0]) / 2, t.beat * 0.9, { bright: 0.4, seed: 3 }), 0.9);
      }
      if (b === 0 || b === 4) mix.add(t.at(b, 0), cymbal(0.6), 0.6);
    }
    return finish(mix, { space: 0.25 });
  },

  /**
   * Yanis — Solo de guitare sur le rock de Karim : même tempo (70 BPM), même
   * tonalité (Mi mineur), même durée que « rock-slow », pour jouer ensemble.
   * Gamme pentatonique de Mi mineur, avec des notes tenues sur les accords Do et Ré.
   */
  'rock-solo'() {
    const t = timeline(70);
    const mix = new Mix(8 * t.bar + 3);
    const phrases = [
      [[1, 'B3', 0.5], [1.5, 'D4', 0.5], [2, 'E4', 2]],
      [[0, 'G4', 0.5], [0.5, 'E4', 0.5], [1, 'D4', 1], [2, 'B3', 0.5], [2.5, 'D4', 0.5], [3, 'E4', 1]],
      [[0, 'E4', 1], [1, 'G4', 1], [2, 'C5', 2]],
      [[0, 'B4', 0.5], [0.5, 'A4', 0.5], [1, 'D5', 3]],
      [[0, 'E5', 1.5], [1.5, 'D5', 0.5], [2, 'B4', 1], [3, 'G4', 1]],
      [[0, 'A4', 0.5], [0.5, 'B4', 0.5], [1, 'G4', 0.5], [1.5, 'E4', 0.5], [2, 'E4', 2]],
      [[0, 'G4', 0.5], [0.5, 'A4', 0.5], [1, 'C5', 1], [2, 'B4', 0.5], [2.5, 'G4', 0.5], [3, 'E4', 1]],
      [[0, 'D4', 0.5], [0.5, 'F#4', 0.5], [1, 'A4', 1], [2, 'B4', 2]],
    ];
    phrases.forEach((bar, b) => bar.forEach(([pos, n, d]) =>
      mix.add(t.at(b, pos), drive(pluck(freq(n), d * t.beat, { bright: 0.85, damp: 0.999, seed: 61 }), 3), 0.8)));
    return finish(mix, { space: 0.3 });
  },

  /** Karim — Ma reprise : voix sur une guitare en arpèges (mélodie originale). */
  'voice-ballad'() {
    const t = timeline(72);
    const mix = new Mix(8 * t.bar + 3);
    const chords = [['A2', 'E3', 'A3', 'C#4'], ['F#2', 'C#3', 'F#3', 'A3'], ['D3', 'A3', 'D4', 'F#4'], ['E2', 'B2', 'E3', 'G#3']];
    // Arpège de guitare en croches : 1-2-3-4-3-2-3-2 sur les notes de l'accord.
    for (let b = 0; b < 8; b++) [0, 1, 2, 3, 2, 1, 2, 1].forEach((idx, k) =>
      mix.add(t.at(b, k / 2), pluck(freq(chords[b % 4][idx]), t.beat * 1.5, { bright: 0.55, damp: 0.998, seed: 4 + k }), 0.4));
    const melody = [[0, 0, 'C#4', 1], [0, 1, 'E4', 1], [0, 2, 'A4', 2], [1, 0, 'A4', 1], [1, 1, 'G#4', 0.5], [1, 1.5, 'F#4', 1.5],
      [2, 0, 'F#4', 1], [2, 1, 'A4', 1], [2, 2, 'D5', 2], [3, 0, 'C#5', 1], [3, 1, 'B4', 3],
      [4, 0, 'C#5', 1], [4, 1, 'B4', 1], [4, 2, 'A4', 2], [5, 0, 'F#4', 1.5], [5, 1.5, 'E4', 0.5], [5, 2, 'C#4', 2],
      [6, 0, 'D4', 1], [6, 1, 'F#4', 1], [6, 2, 'A4', 1.5], [6, 3.5, 'B4', 0.5], [7, 0, 'A4', 4]];
    for (const [b, pos, n, d] of melody) mix.add(t.at(b, pos), voice(freq(n), d * t.beat * 0.95, { seed: b * 10 + pos }), 0.9);
    return finish(mix, { space: 0.3 });
  },

  /** Karim — Reggae tranquille, 75 BPM : « one drop », basse ronde, guitare en contretemps. */
  'reggae-bass'() {
    const t = timeline(75);
    const mix = new Mix(8 * t.bar + 2);
    const bass = [[0, 'A2', 0.8], [1, 'A2', 0.4], [1.5, 'C3', 0.4], [2, 'E3', 0.8], [3, 'D3', 0.4], [3.5, 'C3', 0.4]];
    for (let b = 0; b < 8; b++) {
      mix.add(t.at(b, 2), kick()); mix.add(t.at(b, 2), snare(0.5), 0.6);
      for (let s = 0; s < 8; s++) mix.add(t.at(b, s / 2), hat(0.25), 0.5);
      const root = b % 4 >= 2 ? { A2: 'D2', C3: 'F2', E3: 'A2', D3: 'G2' } : null;
      for (const [pos, n, d] of bass) mix.add(t.at(b, pos), pluck(freq(root ? root[n] ?? n : n), d * t.beat, { bright: 0.3, damp: 0.997, seed: 12 }), 1.1);
      for (const pos of [1.5, 3.5]) mix.add(t.at(b, pos), strum(b % 4 >= 2 ? ['D4', 'F4', 'A4'] : ['A3', 'C4', 'E4'], t.beat * 0.15, { bright: 0.9 }), 0.35);
    }
    return finish(mix, { space: 0.2 });
  },

  /** Karim — Impro métal : riff saturé et rapide, notes étouffées sur Mi. */
  'metal-guitar'() {
    const t = timeline(170);
    const mix = new Mix(8 * t.bar + 2);
    for (let b = 0; b < 8; b++) {
      for (let s = 0; s < 8; s++) mix.add(t.at(b, s / 2), drive(pluck(freq('E2'), t.beat * 0.4, { muted: true, bright: 0.9, seed: s }), 7), 0.5);
      const accent = b % 2 ? ['G2', 'D3', 'G3'] : ['F#2', 'C#3', 'F#3'];
      mix.add(t.at(b, 3), drive(strum(accent, t.beat * 0.9, { bright: 0.9, spread: 0.004 }), 7), 0.6);
    }
    return finish(mix, { space: 0.1 });
  },

  /** Léa — Comping jazz : grille d'Autumn Leaves (accords seulement), piano + contrebasse. */
  'jazz-comping'() {
    const t = timeline(120, { swing: 1 / 3 });
    const grid = [['Cm7', 'C3', ['Eb3', 'G3', 'Bb3', 'D4']], ['F7', 'F2', ['Eb3', 'A3', 'C4', 'D4']], ['Bbmaj7', 'Bb2', ['D3', 'F3', 'A3', 'C4']], ['Ebmaj7', 'Eb3', ['D3', 'G3', 'Bb3', 'C4']],
      ['Am7b5', 'A2', ['C3', 'Eb3', 'G3', 'Bb3']], ['D7', 'D3', ['C3', 'F#3', 'A3', 'B3']], ['Gm', 'G2', ['Bb2', 'D3', 'F3', 'A3']], ['Gm', 'G2', ['Bb2', 'D3', 'F3', 'A3']]];
    const mix = new Mix(16 * t.bar + 2);
    for (let b = 0; b < 16; b++) {
      const [, root, chord] = grid[b % 8];
      const r = freq(root);
      [r, r * 1.26, r * 1.5, r * 1.33].forEach((f, beat) => mix.add(t.at(b, beat), pluck(f / 2, t.beat * 0.95, { bright: 0.25, damp: 0.996, seed: 13 }), 1));
      mix.add(t.at(b, 0), pianoChord(chord, t.beat * 1.2, 0.7));
      mix.add(t.at(b, 1.5), pianoChord(chord, t.beat * 0.4, 0.5));
      for (let beat = 0; beat < 4; beat++) mix.add(t.at(b, beat), hat(0.12, false, 30 + beat), 0.6);
    }
    return finish(mix, { space: 0.22 });
  },

  /** Sarah — Reprise soul, voix seule : mélodie originale, ornée. */
  'voice-soul'() {
    const t = timeline(66);
    const mix = new Mix(6 * t.bar + 3);
    const melody = [[0, 0, 'G4', 1], [0, 1, 'Bb4', 1], [0, 2, 'C5', 1.5], [0, 3.5, 'Bb4', 0.5], [1, 0, 'G4', 2], [1, 2.5, 'F4', 0.5], [1, 3, 'G4', 1],
      [2, 0, 'Eb5', 1], [2, 1, 'D5', 0.5], [2, 1.5, 'C5', 0.5], [2, 2, 'Bb4', 1], [2, 3, 'G4', 1], [3, 0, 'F4', 1.5], [3, 1.5, 'G4', 0.5], [3, 2, 'Bb4', 2],
      [4, 0, 'C5', 1], [4, 1, 'Eb5', 1], [4, 2, 'F5', 1], [4, 3, 'Eb5', 0.5], [4, 3.5, 'C5', 0.5], [5, 0, 'Bb4', 0.5], [5, 0.5, 'C5', 0.5], [5, 1, 'G4', 3]];
    for (const [b, pos, n, d] of melody) mix.add(t.at(b, pos), voice(freq(n), d * t.beat * 0.97, { seed: b * 9 + pos * 2 }), 1);
    return finish(mix, { space: 0.35 });
  },

  /** Sarah — Exercices de chant : do-ré-mi-fa-sol-fa-mi-ré-do, en montant d'un demi-ton. */
  vocalises() {
    const t = timeline(100);
    const scale = [0, 2, 4, 5, 7, 5, 4, 2, 0];
    const mix = new Mix(6 * 3 * t.bar + 2);
    for (let r = 0; r < 6; r++) {
      const base = freq('C4') * Math.pow(2, r / 12);
      const start = r * 3 * t.bar;
      // Le piano donne l'accord de départ, puis la voix chante la gamme.
      mix.add(start, piano(base, t.beat * 1.5, 0.7), 0.7);
      mix.add(start, piano(base * 1.26, t.beat * 1.5, 0.5), 0.6);
      mix.add(start, piano(base * 1.5, t.beat * 1.5, 0.5), 0.6);
      scale.forEach((step, i) => mix.add(start + (2 + i) * t.beat, voice(base * Math.pow(2, step / 12), t.beat * (i === 8 ? 1.8 : 0.9), { seed: r * 20 + i }), 1));
    }
    return finish(mix, { space: 0.3 });
  },

  /** Tom — Beat rock 120 BPM : batterie seule, avec un roulement de toms toutes les 8 mesures. */
  'rock-drums'() {
    const t = timeline(120);
    const mix = new Mix(16 * t.bar + 2);
    drumsPattern(mix, t, 16, (b, hit) => {
      const fill = b % 8 === 7;
      for (let s = 0; s < (fill ? 4 : 8); s++) hit(s / 2, hat(s % 2 ? 0.25 : 0.4), 0.7);
      hit(0, kick()); hit(1.5, kick(0.8)); hit(2, kick()); hit(1, snare());
      if (!fill) hit(3, snare());
      else [[2, 300], [2.5, 220], [3, 160], [3.5, 110]].forEach(([p, f]) => hit(p, tom(f)));
      if (b % 8 === 0) hit(0, cymbal(0.7), 0.7);
    });
    return finish(mix, { space: 0.15 });
  },

  /** Tom — Double pédale metal : grosse caisse en doubles croches. */
  'metal-drums'() {
    const t = timeline(140);
    const mix = new Mix(12 * t.bar + 2);
    drumsPattern(mix, t, 12, (b, hit) => {
      for (let s = 0; s < 16; s++) hit(s / 4, kick(0.75), 0.8);
      hit(1, snare()); hit(3, snare());
      for (let s = 0; s < 4; s++) hit(s, cymbal(0.35, 40 + s), 0.5);
      if (b % 4 === 0) hit(0, cymbal(0.8), 0.7);
    });
    return finish(mix, { space: 0.1 });
  },

  /** Tom — Solo de batterie (raté) : roulements de toms… et quelques coups à côté. */
  'drum-solo'() {
    const t = timeline(110);
    const mix = new Mix(8 * t.bar + 2);
    const r = rng(77);
    drumsPattern(mix, t, 8, (b, hit) => {
      const toms = [320, 260, 200, 150, 110];
      for (let s = 0; s < 8; s++) {
        if (b === 5 && s > 3) continue; // il s'arrête… (baguette tombée)
        const late = b >= 6 ? r() * 0.12 : 0; // puis repart en décalé
        hit(s / 2 + late, s % 2 ? tom(toms[(s + b) % 5]) : kick());
      }
      hit(1, snare()); hit(3, snare());
      if (b % 2 === 0) hit(0, cymbal(0.6), 0.6);
    });
    return finish(mix, { space: 0.15 });
  },

  /** Yanis — Boucle hip-hop : rythme « boom bap » et guitare en arpèges. */
  'hiphop-loop'() {
    const t = timeline(90, { swing: 0.2 });
    const mix = new Mix(16 * t.bar + 2);
    const arp = [['E3', 'B3', 'D4', 'G4'], ['C3', 'G3', 'B3', 'E4']];
    drumsPattern(mix, t, 16, (b, hit) => {
      hit(0, kick()); hit(1.75, kick(0.7)); hit(2.5, kick(0.9)); hit(1, snare()); hit(3, snare());
      for (let s = 0; s < 8; s++) hit(s / 2, hat(0.3), 0.6);
      arp[Math.floor(b / 2) % 2].forEach((n, i) => {
        hit(i, pluck(freq(n), t.beat * 1.5, { bright: 0.5, damp: 0.998, seed: 31 + i }), 0.5);
        hit(i + 0.5, pluck(freq(n) * 2, t.beat * 0.4, { bright: 0.5, seed: 41 + i }), 0.25);
      });
    });
    return finish(mix, { space: 0.15 });
  },

  /** Yanis — Skank reggae en Sol : guitare sur les contretemps, batterie et basse discrètes. */
  'reggae-skank'() {
    const t = timeline(75);
    const mix = new Mix(8 * t.bar + 2);
    const prog = [['G3', 'B3', 'D4', 'G4', 'G2'], ['C4', 'E4', 'G4', 'C3', 'C3'], ['D4', 'F#4', 'A4', 'D3', 'D3'], ['C4', 'E4', 'G4', 'C3', 'C3']];
    for (let b = 0; b < 8; b++) {
      const [a, c, d, , root] = prog[b % 4];
      for (const pos of [0.5, 1.5, 2.5, 3.5]) mix.add(t.at(b, pos), strum([a, c, d], t.beat * 0.18, { bright: 0.95, spread: 0.004 }), 0.6);
      mix.add(t.at(b, 2), kick(0.8), 0.7); mix.add(t.at(b, 2), snare(0.4), 0.5);
      mix.add(t.at(b, 0), pluck(freq(root), t.beat * 1.5, { bright: 0.3, seed: 51 }), 0.8);
      mix.add(t.at(b, 2), pluck(freq(root) * 1.5, t.beat * 1.2, { bright: 0.3, seed: 52 }), 0.6);
    }
    return finish(mix, { space: 0.2 });
  },
};

/** Les noms de morceaux disponibles (« gen:blues-backing »…). */
export const PRESET_NAMES = Object.keys(PRESETS);

/** Génère un morceau et renvoie le fichier WAV prêt à écrire. */
export function renderPreset(name) {
  const make = PRESETS[name];
  if (!make) throw new Error(`Morceau à générer inconnu : ${name}`);
  return toWav(make());
}
