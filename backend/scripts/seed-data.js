/**
 * Jam Club — jeu de fichiers de TEST (démo et tests manuels).
 *
 * Ce module ne contient que des DONNÉES et des fonctions pures : il est
 * vérifié par test/seed.test.js. Le script seed-demo.js s'en sert pour remplir
 * la base (voir `npm run seed:demo`).
 *
 * Sept musiciens : le compte de démonstration (Emili) et six comptes de test
 * (Karim, Léa, Sarah, Tom, Inès, Yanis). Chacun a des fichiers PUBLICS et PRIVÉS, audio et PDF, avec
 * des styles et instruments variés : de quoi tester la recherche, les filtres,
 * la pagination et la règle « qui voit quoi ».
 */
import { buildPdf, makeScorePdf, pdfText } from "./score-pdf.js";
import { SCORES } from "./scores.js";

/** Préfixe des noms de fichiers créés par le script : permet de les retrouver et de les remplacer. */
export const SEED_PREFIX = "jamclub-demo-";

/** Comptes utilisés (valeurs de TEST, aussi indiquées dans le README). */
export const SEED_USERS = {
  // Compte de démonstration : il porte le prénom de l'autrice du projet.
  // L'email et le mot de passe restent ceux du sujet (demo@example.com).
  demo: { name: "Emili", email: "demo@example.com", password: "Demo1234!" },
  karim: {
    name: "Karim Test",
    email: "karim.test@example.com",
    password: "Karim1234!",
    instrument: "bass",
    bio: "Bassiste funk et jazz 🎸 Je pose des grooves en Mi mineur et j'adore quand une guitare vient "
      + "répondre par-dessus. Toujours partant pour une jam le week-end.",
  },
  // Musiciens supplémentaires : une vraie « communauté » pour la démo, et des
  // amis possibles pour la Mission 4. Même mot de passe de TEST pour tous.
  lea: { name: "Léa Martin", email: "lea.test@example.com", password: "Jamclub1234!",
    instrument: "piano",
    bio: "Pianiste jazz 🎹 Formée au conservatoire, je joue Chopin le matin et des standards le soir. "
      + "J'adore accompagner les autres : envoyez-moi vos grilles !" },
  sarah: { name: "Sarah Benali", email: "sarah.test@example.com", password: "Jamclub1234!",
    instrument: "voice",
    bio: "Chanteuse soul et pop 🎤 J'écris mes propres textes et je cherche des musiciens pour des "
      + "reprises acoustiques. Une voix, une guitare, et c'est parti." },
  tom: { name: "Tom Girard", email: "tom.test@example.com", password: "Jamclub1234!",
    instrument: "drums",
    bio: "Batteur rock depuis 10 ans 🥁 Du metal au groove funk, je tiens le tempo. "
      + "Je partage mes rythmes pour que vous puissiez jouer dessus." },
  ines: { name: "Inès Robert", email: "ines.test@example.com", password: "Jamclub1234!",
    instrument: "violin",
    bio: "Violoniste classique 🎻 Amoureuse de Sarasate, je découvre le folk et les airs irlandais. "
      + "Partante pour mélanger le violon avec d'autres styles." },
  yanis: { name: "Yanis Diallo", email: "yanis.test@example.com", password: "Jamclub1234!",
    instrument: "guitar",
    bio: "Guitariste reggae et hip-hop 🎸 J'improvise des solos sur les morceaux des autres : "
      + "publiez une backing track, je réponds avec ma guitare !" },
};

/**
 * Les fichiers de test.
 * - source : "gen:<nom>" = un son généré par synth.js (renderPreset) ;
 *            "file:<fichier>" = un vrai enregistrement libre de droits de
 *            frontend-starter/fichiers-audio-de-test (voir CREDITS.md) ;
 *            "pdf" = une vraie partition dessinée par makeScorePdf() (scores.js) ;
 * - minutesAgo : âge du fichier, pour que « Nouveautés » ait un ordre réaliste ;
 * - sharedWith (Mission 5, facultatif) : amis avec qui un fichier PRIVÉ est partagé ;
 * - replyTo (Mission 7, facultatif) : titre du morceau auquel ce fichier RÉPOND.
 */
export const SEED_TRACKS = [
  // ---------- Demo ----------
  { owner: "demo", source: "gen:blues-backing", minutesAgo: 5, visibility: "public", style: "blues", instrument: "guitar",
    title: "Blues en La — backing track", description: "Grille de 12 mesures, 80 BPM. Idéal pour improviser à la guitare." },
  { owner: "demo", source: "gen:funk-drums", minutesAgo: 40, visibility: "public", style: "funk", instrument: "drums",
    title: "Groove funk à 95 BPM", description: "Batterie seule, pour travailler la ligne de basse ou la rythmique." },
  { owner: "demo", source: "pdf", minutesAgo: 70, visibility: "public", style: "blues", instrument: "guitar",
    title: "Tablature — Blues en La", description: "Gamme pentatonique et quelques plans de solo.",
    score: SCORES.pentatonic },
  { owner: "demo", source: "gen:blues-solo", minutesAgo: 120, visibility: "private", style: "blues", instrument: "guitar",
    title: "Mon solo (brouillon)", description: "Pas encore prêt à être partagé.",
    sharedWith: ["karim"] }, // Mission 5 : privé, mais Karim (ami) y a accès
  { owner: "demo", source: "pdf", minutesAgo: 180, visibility: "private", style: "jazz", instrument: "guitar",
    title: "Exercice de rythmique jazz", description: "Accords en Charleston, notes personnelles.",
    sharedWith: ["lea"],
    score: SCORES.charleston },
  { owner: "demo", source: "file:beethoven-pathetique-adagio.ogg", minutesAgo: 240, visibility: "public", style: "classical", instrument: "piano",
    title: "Beethoven — Pathétique, adagio",
    description: "Mon enregistrement de référence pour travailler le phrasé : Paul Pitman (Musopen), libre de droits (CC0)." },

  // ---------- Karim ----------
  { owner: "karim", source: "gen:funk-slap", minutesAgo: 15, visibility: "public", style: "funk", instrument: "bass",
    title: "Ligne de basse funk", description: "Slap en Mi mineur, 95 BPM, comme le groove d'Emili." },
  { owner: "karim", source: "pdf", minutesAgo: 55, visibility: "public", style: "jazz", instrument: "bass",
    title: "Partition — Walking bass jazz", description: "Walking bass sur une grille de blues en Fa.",
    score: SCORES.walkingBass },
  { owner: "karim", source: "gen:rock-slow", minutesAgo: 90, visibility: "public", style: "rock", instrument: "guitar",
    title: "Rock lent en Mi", description: "Backing track rock, 70 BPM." },
  { owner: "karim", source: "gen:voice-ballad", minutesAgo: 150, visibility: "private", style: "rock", instrument: "voice",
    title: "Ma reprise (privée)", description: "Enregistrement perso, partagé seulement avec Emili.",
    sharedWith: ["demo"] },
  { owner: "karim", source: "pdf", minutesAgo: 200, visibility: "private", style: "other", instrument: "bass",
    title: "Gammes — exercices du matin", description: "Routine d'échauffement.",
    score: SCORES.morningScales },
  { owner: "karim", source: "gen:reggae-bass", minutesAgo: 300, visibility: "public", style: "reggae", instrument: "bass",
    title: "Reggae tranquille", description: "One drop à 75 BPM." },
  { owner: "karim", source: "gen:metal-guitar", minutesAgo: 360, visibility: "private", style: "metal", instrument: "guitar",
    title: "Impro métal (brouillon)", description: "Riff à retravailler." },

  // ---------- Léa (piano) ----------
  { owner: "lea", source: "gen:jazz-comping", minutesAgo: 10, visibility: "public", style: "jazz", instrument: "piano",
    title: "Comping jazz au piano", description: "Accompagnement sur Autumn Leaves, pour s'entraîner au solo." },
  { owner: "lea", source: "pdf", minutesAgo: 100, visibility: "public", style: "jazz", instrument: "piano",
    title: "Grille — Autumn Leaves", description: "Grille d'accords en voicings pour piano (main gauche et main droite).",
    score: SCORES.autumnLeaves },
  { owner: "lea", source: "file:chopin-nocturne-op15-1.ogg", minutesAgo: 260, visibility: "private", style: "classical", instrument: "piano",
    title: "Chopin — Nocturne op. 15 n° 1",
    description: "Le modèle que je travaille : Luke Faulkner (Musopen), libre de droits (CC0).",
    sharedWith: ["ines"] },

  // ---------- Sarah (chant) ----------
  { owner: "sarah", source: "gen:voice-soul", minutesAgo: 25, visibility: "public", style: "pop", instrument: "voice",
    title: "Reprise soul — voix seule", description: "Cherche un pianiste ou un guitariste pour m'accompagner." },
  { owner: "sarah", source: "gen:vocalises", minutesAgo: 130, visibility: "public", style: "pop", instrument: "voice",
    title: "Exercices de chant — échauffement", description: "Vocalises : la gamme, un demi-ton plus haut à chaque fois." },
  { owner: "sarah", source: "pdf", minutesAgo: 280, visibility: "private", style: "pop", instrument: "voice",
    title: "Paroles — ma composition", description: "Mélodie et paroles du couplet 1, en cours d'écriture.",
    score: SCORES.song },

  // ---------- Tom (batterie) ----------
  { owner: "tom", source: "gen:rock-drums", minutesAgo: 35, visibility: "public", style: "rock", instrument: "drums",
    title: "Beat rock 120 BPM", description: "Batterie seule, couplet / refrain." },
  { owner: "tom", source: "gen:metal-drums", minutesAgo: 210, visibility: "public", style: "metal", instrument: "drums",
    title: "Double pédale — metal", description: "Pour les guitaristes metal qui veulent jammer." },
  { owner: "tom", source: "gen:drum-solo", minutesAgo: 320, visibility: "private", style: "rock", instrument: "drums",
    title: "Solo de batterie (raté)", description: "À ne pas écouter !" },

  // ---------- Inès (violon) ----------
  { owner: "ines", source: "pdf", minutesAgo: 60, visibility: "public", style: "folk", instrument: "violin",
    title: "Partition — Air irlandais", description: "Un reel traditionnel, en Ré.",
    score: SCORES.reel },
  { owner: "ines", source: "file:sarasate-zingaresca-kubelik-1910.ogg", minutesAgo: 190, visibility: "public", style: "classical", instrument: "violin",
    title: "Sarasate — Zingaresca",
    description: "Enregistrement historique de Jan Kubelík (1910), dans le domaine public." },
  { owner: "ines", source: "file:sarasate-zapateado-kubelik-1910.ogg", minutesAgo: 340, visibility: "private", style: "folk", instrument: "violin",
    title: "Sarasate — Zapateado",
    description: "Jan Kubelík (1910), domaine public : mon modèle pour travailler la vitesse." },

  // ---------- Yanis (guitare) ----------
  { owner: "yanis", source: "gen:hiphop-loop", minutesAgo: 45, visibility: "public", style: "hiphop", instrument: "guitar",
    title: "Boucle hip-hop — guitare", description: "Boucle de 4 mesures, 90 BPM." },
  { owner: "yanis", source: "gen:reggae-skank", minutesAgo: 230, visibility: "public", style: "reggae", instrument: "guitar",
    title: "Skank reggae en Sol", description: "Contretemps à la guitare, pour les bassistes." },
  { owner: "yanis", source: "pdf", minutesAgo: 400, visibility: "private", style: "electro", instrument: "other",
    title: "Idées de prod électro", description: "Rythme de batterie et notes perso.",
    score: SCORES.drumGroove },

  // ---------- Mission 7 : RÉPONSES (on joue par-dessus le morceau d'un autre) ----------
  // replyTo = le TITRE du morceau d'origine (défini plus haut dans cette liste).
  { owner: "karim", source: "gen:funk-bass", minutesAgo: 3, visibility: "private", style: "funk", instrument: "bass",
    replyTo: "Groove funk à 95 BPM",
    title: "Ligne de basse — sur le groove d'Emili", description: "Ma partie de basse, à écouter avec ton groove !" },
  { owner: "yanis", source: "gen:funk-guitar", minutesAgo: 8, visibility: "public", style: "funk", instrument: "guitar",
    replyTo: "Groove funk à 95 BPM",
    title: "Guitare rythmique — sur le groove d'Emili", description: "Quelques accords en contretemps." },
  { owner: "lea", source: "gen:blues-piano", minutesAgo: 4, visibility: "public", style: "blues", instrument: "piano",
    replyTo: "Blues en La — backing track",
    title: "Piano — sur le blues d'Emili", description: "Accords en blues, main gauche." },
  { owner: "yanis", source: "gen:rock-solo", minutesAgo: 6, visibility: "public", style: "rock", instrument: "guitar",
    replyTo: "Rock lent en Mi",
    title: "Solo de guitare — sur le rock de Karim", description: "Mon solo en Mi mineur, à jouer avec ta backing track." },
];

/**
 * Mission 4 : relations d'amitié de test.
 * [demandeur, destinataire, statut]. Demo a ainsi des amis, une demande reçue
 * (à accepter pendant la démo) et une demande envoyée (en attente).
 */
export const SEED_FRIENDSHIPS = [
  ["demo", "karim", "accepted"],
  ["lea", "demo", "accepted"],
  ["sarah", "demo", "pending"], // Demo a une demande à accepter
  ["demo", "tom", "pending"], // Demo attend la réponse de Tom
  ["karim", "tom", "accepted"],
  ["yanis", "karim", "pending"],
  ["ines", "lea", "accepted"],
];

/**
 * Mission 8 (bonus) : messages privés de test, TOUJOURS entre amis.
 * [expéditeur, destinataire, texte, il y a combien de minutes].
 * Le dernier message de Karim à Emili reste NON LU (pastille « Messages »).
 */
export const SEED_MESSAGES = [
  ["karim", "demo", "Salut Emili ! J'ai posté une ligne de basse sur ton groove funk 🎸", 50],
  ["demo", "karim", "Trop cool, je l'écoute ce soir !", 45],
  ["karim", "demo", "Alors, ça sonne bien avec ta batterie ? On pourrait jouer ensemble samedi 😄", 2],

  ["lea", "demo", "Coucou ! Tu viens à la fête de la musique au parc ?", 120],
  ["demo", "lea", "Oui ! On pourrait faire un petit set piano + batterie ?", 110],
  ["lea", "demo", "Carrément, je prépare 3 morceaux 🎹", 100],
  ["demo", "lea", "Parfait, on répète jeudi chez moi ?", 95],

  ["tom", "karim", "On jamme quand ?", 200],
  ["karim", "tom", "Dimanche si tu veux !", 190],
];

/**
 * Fabrique un petit PDF de texte (une page), sans aucune bibliothèque.
 * Les fichiers de démonstration utilisent makeScorePdf() (vraies partitions) ;
 * cette version texte reste disponible et testée.
 */
export function makePdf(title, lines = []) {
  const body = [`BT /F1 24 Tf 60 770 Td (${pdfText(title)}) Tj ET`];
  lines.forEach((line, i) => {
    body.push(`BT /F2 13 Tf 60 ${720 - i * 22} Td (${pdfText(line)}) Tj ET`);
  });
  return buildPdf(body.join("\n"), ["Helvetica-Bold", "Courier"]);
}

export { makeScorePdf };

/** Extension du fichier créé : « pdf », « wav » (son généré) ou celle du vrai enregistrement. */
export function sourceExtension(source) {
  if (source === "pdf") return "pdf";
  if (source.startsWith("gen:")) return "wav";
  if (source.startsWith("file:")) return source.split(".").pop().toLowerCase();
  throw new Error(`Source inconnue : ${source}`);
}

/** Type MIME correspondant (le serveur accepte MP3, WAV, OGG, M4A et PDF). */
export function sourceMimeType(source) {
  return { pdf: "application/pdf", wav: "audio/wav", ogg: "audio/ogg", mp3: "audio/mpeg" }[sourceExtension(source)];
}

/** Nom de fichier « lisible » pour un fichier de test (« Blues en La » → jamclub-demo-blues-en-la.mp3). */
export function seedFileName(track) {
  const slug = track.title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // enlève les accents
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${SEED_PREFIX}${slug}.${sourceExtension(track.source)}`;
}
