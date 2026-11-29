/**
 * Jam Club — la musique des PDF de démonstration (dessinés par score-pdf.js).
 *
 * Toutes ces partitions sont ÉCRITES POUR LE PROJET : exercices, lignes de
 * basse et mélodies originales. « Autumn Leaves » est une œuvre protégée :
 * on n'en reprend que la grille d'accords (qui ne l'est pas), sous forme de
 * voicings de piano, jamais la mélodie.
 *
 * Notation : voir l'en-tête de score-pdf.js (« A4q » = la4 noire, « F#3e » = fa#3 croche…).
 */

export const SCORES = {
  // Emili — guitare : gamme pentatonique de La, notation + tablature.
  pentatonic: {
    title: "Blues en La - gamme pentatonique",
    subtitle: "Notation et tablature pour guitare",
    composer: "Exercice : Emili",
    tempo: 80,
    key: 0,
    tab: true,
    perSystem: 2,
    measures: [
      { n: "A3e@6:5 C4e@6:8 D4e@5:5 E4e@5:7 G4e@4:5 A4e@4:7 C5e@3:5 D5e@3:7", c: "A7", label: "On monte" },
      { n: "E5e@2:5 G5e@2:8 A5e@1:5 C6e@1:8 A5e@1:5 G5e@2:8 E5e@2:5 D5e@3:7", c: "A7", label: "On redescend" },
      { n: "C5q@3:5 A4q@4:7 G4q@4:5 E4q@5:7", c: "D7", label: "Petit plan de solo" },
      { n: "A4w@4:7", c: "A7" },
    ],
    notes: ["Alterner les coups de médiator (bas, haut). Commencer lentement, puis monter à 100."],
  },

  // Emili — guitare : II - V - I en Do, rythme Charleston puis en noires.
  charleston: {
    title: "Exercice de rythmique jazz",
    subtitle: "II - V - I en Do",
    composer: "Exercice : Emili",
    tempo: 120,
    key: 0,
    measures: [
      { n: "[D4F4A4C5]q. [D4F4A4C5]e rh", c: "Dm7", label: "Rythme Charleston" },
      { n: "[F4B4D5]q. [F4B4D5]e rh", c: "G7" },
      { n: "[C4E4G4B4]q. [C4E4G4B4]e rh", c: "Cmaj7" },
      { n: "[C4E4G4B4]q. [C4E4G4B4]e rh", c: "Cmaj7" },
      { n: "[D4F4A4C5]q [D4F4A4C5]q [D4F4A4C5]q [D4F4A4C5]q", c: "Dm7", label: "En noires (comme Freddie Green)" },
      { n: "[F4B4D5]q [F4B4D5]q [F4B4D5]q [F4B4D5]q", c: "G7" },
      { n: "[C4E4G4B4]q [C4E4G4B4]q [C4E4G4B4]q [C4E4G4B4]q", c: "Cmaj7" },
      { n: "[C4E4G4B4]w", c: "Cmaj7" },
    ],
  },

  // Karim — basse : walking bass sur un blues en Fa (12 mesures).
  walkingBass: {
    title: "Walking bass - Blues en Fa",
    subtitle: "Ligne de basse en noires, 12 mesures",
    composer: "Ligne : Karim Test",
    tempo: 140,
    key: -1,
    clefs: ["bass"],
    perSystem: 3,
    measures: [
      { n: "F2q A2q C3q Eb3q", c: "F7" },
      { n: "Bb2q C3q D3q E3q", c: "Bb7" },
      { n: "F3q C3q A2q F2q", c: "F7" },
      { n: "F2q A2q C3q Eb3q", c: "F7" },
      { n: "D3q C3q Bb2q Ab2q", c: "Bb7" },
      { n: "Bb2q D3q F3q D3q", c: "Bb7" },
      { n: "C3q A2q F2q A2q", c: "F7" },
      { n: "D3q F#3q A3q F#3q", c: "D7" },
      { n: "G3q F3q D3q Bb2q", c: "Gm7" },
      { n: "C3q E3q G3q E3q", c: "C7" },
      { n: "F3q C3q D3q A2q", c: [["F7", 0], ["D7", 2]] },
      { n: "G2q Bb2q C3q E3q", c: [["Gm7", 0], ["C7", 2]] },
    ],
  },

  // Karim — basse : gamme de Do sur deux octaves, puis arpèges.
  morningScales: {
    title: "Gammes - exercices du matin",
    subtitle: "Échauffement de 10 minutes",
    composer: "Routine : Karim Test",
    tempo: 90,
    key: 0,
    clefs: ["bass"],
    perSystem: 3,
    measures: [
      { n: "C2e D2e E2e F2e G2e A2e B2e C3e", label: "Gamme de Do majeur, 2 octaves" },
      "D3e E3e F3e G3e A3e B3e C4e B3e",
      "A3e G3e F3e E3e D3e C3e B2e A2e",
      "G2e F2e E2e D2e C2h",
      { n: "C2q E2q G2q C3q", c: "C", label: "Arpèges : Do, Fa, Sol" },
      { n: "F2q A2q C3q F3q", c: "F" },
      { n: "G2q B2q D3q G3q", c: "G" },
      { n: "C3w", c: "C" },
    ],
  },

  // Léa — piano : la GRILLE d'Autumn Leaves en voicings (pas la mélodie).
  autumnLeaves: {
    title: "Grille - Autumn Leaves",
    subtitle: "Voicings simplifiés pour piano, en Sol mineur",
    composer: "Voicings : Léa Martin",
    tempo: 120,
    key: -2,
    clefs: ["treble", "bass"],
    measures: [
      { parts: ["[Eb4G4Bb4]w", "C3w"], c: "Cm7" },
      { parts: ["[Eb4A4C5]w", "F2w"], c: "F7" },
      { parts: ["[D4F4A4]w", "Bb2w"], c: "Bbmaj7" },
      { parts: ["[D4G4Bb4]w", "Eb3w"], c: "Ebmaj7" },
      { parts: ["[C4Eb4G4]w", "A2w"], c: "Am7b5" },
      { parts: ["[C4F#4A4]w", "D3w"], c: "D7" },
      { parts: ["[Bb3D4G4]w", "G2w"], c: "Gm" },
      { parts: ["[Bb3D4G4]w", "G2w"], c: "Gm" },
    ],
    notes: ["Main gauche : la fondamentale. Main droite : tierce, septième et quinte."],
  },

  // Sarah — chant : mélodie et paroles originales.
  song: {
    title: "Ma composition",
    subtitle: "Couplet 1 (brouillon)",
    composer: "Paroles et musique : Sarah Benali",
    tempo: 76,
    key: 0,
    perSystem: 3,
    measures: [
      { n: "E4q G4q G4q A4q", c: "C", l: ["Quand", "la", "nuit", "des-"] },
      { n: "A4q G4q E4h", c: "Am", l: ["cend", "sur", "la"] },
      { n: "A4h F4h", c: "F", l: ["vil-", "le,"] },
      { n: "G4q B4q D5q B4q", c: "G", l: ["je", "chan-", "te", "tout"] },
      { n: "C5q G4q E4h", c: "C", l: ["bas", "pour", "toi."] },
      { n: "E4q A4q C5h", c: "Am", l: ["Un", "re-", "frain,"] },
      { n: "C5q A4q F4h", c: "F", l: ["deux", "ac-", "cords,"] },
      { n: "G4q D4q C4h", c: "C", l: ["et", "voi-", "là."] },
    ],
    notes: ["Refrain : à écrire."],
  },

  // Inès — violon : un reel dans le style irlandais, avec reprises.
  reel: {
    title: "Reel irlandais en Ré",
    subtitle: "Air de violon dans le style traditionnel",
    composer: "Arrangement : Inès Robert",
    tempo: 100,
    key: 2,
    perSystem: 2,
    measures: [
      { n: "A4q F#4e A4e D4e A4e F#4e A4e", c: "D", repeatStart: true, label: "Partie A" },
      { n: "A4q F#4e A4e B4e E4e E4q", c: "Em" },
      { n: "A4q F#4e A4e D4e A4e F#4e A4e", c: "D" },
      { n: "B4e A4e F#4e A4e E4e D4e D4q", c: [["A", 0], ["D", 2]], repeatEnd: true },
      { n: "D5q F#5e D5e A4e D5e F#5e D5e", c: "D", repeatStart: true, label: "Partie B" },
      { n: "D5q F#5e D5e E5e B4e B4q", c: "G" },
      { n: "D5q F#5e D5e A4e D5e F#5e A5e", c: "D" },
      { n: "G5e E5e F#5e D5e E5e D5e D5q", c: [["A", 0], ["D", 2]], repeatEnd: true },
    ],
  },

  // Yanis — production électro : le rythme de batterie (portée de percussion).
  drumGroove: {
    title: "Idées de prod électro",
    subtitle: "Rythme de batterie à 124 BPM",
    composer: "Notes : Yanis Diallo",
    tempo: 124,
    key: 0,
    clefs: ["perc"],
    perSystem: 2,
    measures: [
      { n: "[F4G5x]e G5xe [C5G5x]e G5xe [F4G5x]e [F4G5x]e [C5G5x]e G5xe", repeatStart: true, label: "Groove de base" },
      { n: "[F4G5x]e G5xe [C5G5x]e G5xe [F4G5x]e G5xe [C5G5x]e [C5G5x]e", repeatEnd: true },
    ],
    notes: [
      "Grosse caisse : 1er interligne. Caisse claire : 3e interligne. Charleston : croix.",
      "Idée : sample de guitare en boucle par-dessus, kick sur chaque temps au refrain.",
    ],
  },
};
