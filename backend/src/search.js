import { INSTRUMENTS } from "./models/User.js";
import { STYLES } from "./models/Track.js";
import { visibleFilter } from "./access.js";

/**
 * Jam Club — Mission 3 : construction de la recherche de fichiers.
 * Fonctions PURES (aucun accès à MongoDB) : testables sans base de données.
 */

/** Longueur maximale du texte recherché (évite des requêtes énormes). */
export const QUERY_MAX_LENGTH = 100;

/**
 * Neutralise les caractères spéciaux des expressions régulières.
 * Sans cela, chercher « a.c » trouverait aussi « abc », et un texte comme
 * « (a+)+$ » pourrait bloquer le serveur (attaque « ReDoS »).
 */
export function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Pour chaque lettre, ses formes avec ou sans accent. */
const ACCENT_VARIANTS = {
  a: "aàâäáã", c: "cç", e: "eéèêë", i: "iîïíì", n: "nñ", o: "oôöóòõ", u: "uùûüú", y: "yÿý",
};

/**
 * Expression régulière d'une recherche texte, sans tenir compte des
 * majuscules NI des accents : « ines » trouve « Inès », « lea » trouve « Léa »,
 * et « Inès » trouve aussi « Ines ».
 *
 * 1. on enlève les accents du texte tapé (normalize("NFD") sépare « è » en
 *    « e » + accent, puis on supprime l'accent) ;
 * 2. on neutralise les caractères spéciaux (escapeRegex) ;
 * 3. chaque lettre devient la liste de ses variantes : « e » → [eéèêë…].
 */
export function searchPattern(text) {
  const plain = text.normalize("NFD").replace(/[̀-ͯ]/g, "");
  const source = escapeRegex(plain).replace(/[a-z]/gi, (letter) => {
    const variants = ACCENT_VARIANTS[letter.toLowerCase()];
    return variants ? `[${variants}${variants.toUpperCase()}]` : letter;
  });
  return new RegExp(source, "i");
}

/**
 * Noms qu'un musicien peut taper pour chaque style et chaque instrument :
 * la valeur stockée (anglais) et le libellé affiché dans l'application (français).
 * Ainsi, chercher « blues » trouve aussi un fichier de style Blues dont le
 * titre ne contient pas le mot, et « guitare » trouve l'instrument guitar.
 */
export const STYLE_NAMES = {
  rock: ["rock"], blues: ["blues"], jazz: ["jazz"], funk: ["funk"], pop: ["pop"],
  metal: ["metal"], folk: ["folk"], reggae: ["reggae"], hiphop: ["hip-hop", "hiphop"],
  electro: ["électro", "electro"], classical: ["classique", "classical"], other: ["autre", "other"],
};
export const INSTRUMENT_NAMES = {
  guitar: ["guitare", "guitar"], bass: ["basse", "bass"], piano: ["piano"],
  drums: ["batterie", "drums"], voice: ["chant", "voix", "voice"],
  violin: ["violon", "violin"], other: ["autre", "other"],
};

/** Les clés (« blues », « guitar »…) dont un des noms contient le texte cherché. */
function matchingKeys(names, pattern) {
  return Object.keys(names).filter((key) => names[key].some((name) => pattern.test(name)));
}

/**
 * Transforme les paramètres de GET /api/search en filtre MongoDB.
 *
 * - q          : texte cherché dans le titre, la description et le nom du
 *                fichier, sans tenir compte des majuscules ni des accents
 *                (« blu » trouve « Blues », « theme » trouve « thème »),
 *                et dans le nom du style et de l'instrument (« blues » trouve
 *                aussi les fichiers de style Blues) ;
 * - kind       : audio | pdf ;
 * - style      : un style de la liste STYLES ;
 * - instrument : un instrument de la liste INSTRUMENTS.
 *
 * Le filtre commence TOUJOURS par visibleFilter(userId) : la recherche ne peut
 * renvoyer que des fichiers publics ou ceux de l'utilisateur lui-même.
 *
 * @returns {{ filter: object } | { error: string }}
 */
export function buildSearchFilter(userId, query = {}) {
  const conditions = [visibleFilter(userId)];

  const q = typeof query.q === "string" ? query.q.trim() : "";
  if (q.length > QUERY_MAX_LENGTH) {
    return { error: `Recherche limitée à ${QUERY_MAX_LENGTH} caractères` };
  }
  if (q) {
    const pattern = searchPattern(q);
    const anyOf = [{ title: pattern }, { description: pattern }, { originalName: pattern }];
    const styles = matchingKeys(STYLE_NAMES, pattern);
    if (styles.length) anyOf.push({ style: { $in: styles } });
    const instruments = matchingKeys(INSTRUMENT_NAMES, pattern);
    if (instruments.length) anyOf.push({ instrument: { $in: instruments } });
    conditions.push({ $or: anyOf });
  }

  if (query.kind === "pdf") conditions.push({ mimeType: "application/pdf" });
  else if (query.kind === "audio") conditions.push({ mimeType: { $ne: "application/pdf" } });
  else if (query.kind) return { error: "Filtre kind invalide (audio ou pdf)" };

  if (query.style) {
    if (!STYLES.includes(query.style)) return { error: "Style invalide" };
    conditions.push({ style: query.style });
  }

  if (query.instrument) {
    if (!INSTRUMENTS.includes(query.instrument)) return { error: "Instrument invalide" };
    conditions.push({ instrument: query.instrument });
  }

  // $and : TOUTES les conditions doivent être vraies en même temps.
  return { filter: { $and: conditions } };
}

/** Lit page et limit dans la requête, avec des bornes raisonnables. */
export function pagination(query = {}, defaultLimit = 10) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(20, Math.max(1, Number(query.limit) || defaultLimit));
  return { page, limit };
}
