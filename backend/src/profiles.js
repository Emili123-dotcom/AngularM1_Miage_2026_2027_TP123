import { kindOf } from "./models/Track.js";
import { visibleFilter } from "./access.js";

/**
 * Jam Club — page profil d'un musicien, comme sur Instagram.
 * Fonctions PURES (aucun accès à MongoDB) : testables sans base de données.
 */

/** Nombre maximal de fichiers renvoyés sur un profil (les plus récents). */
export const PROFILE_FILES_LIMIT = 50;

/**
 * Quels fichiers montrer sur un profil (filtre MongoDB) ?
 *
 * - Le profil de QUELQU'UN D'AUTRE : la règle habituelle (visibleFilter) :
 *   ses fichiers publics, et ses fichiers privés partagés avec moi.
 * - MON propre profil : c'est ma vitrine, telle que la voit un musicien à qui
 *   je n'ai rien partagé : SEULEMENT mes fichiers publics. Mes fichiers privés
 *   restent dans « Mes pistes ». Ainsi, les chiffres que je vois sont ceux
 *   que voient les autres : aucune confusion.
 */
export function profileFileFilter(meId, isMe) {
  return isMe ? { visibility: "public" } : visibleFilter(meId);
}

/**
 * Les chiffres affichés en haut d'un profil.
 *
 * Ils ne comptent QUE ce que le visiteur a le droit de voir (la route lui
 * passe uniquement des fichiers filtrés par visibleFilter) : un chiffre ne
 * doit jamais révéler l'existence d'un fichier privé.
 *
 * @param ownerId          le musicien dont on regarde le profil
 * @param files            SES fichiers que le visiteur peut voir
 * @param repliesReceived  les réponses des AUTRES musiciens à ses morceaux, que le visiteur peut voir
 * @param friendsCount     son nombre d'amis (amitiés acceptées)
 * @returns {{ friends: number, tracks: number, scores: number, jams: number }}
 *   tracks = enregistrements audio, scores = partitions PDF,
 *   jams = réponses qu'il a faites + réponses qu'il a reçues.
 */
export function profileStats(ownerId, files, repliesReceived, friendsCount) {
  const own = files.filter((file) => String(file.ownerId) === String(ownerId));
  const received = repliesReceived.filter((reply) => String(reply.ownerId) !== String(ownerId));
  return {
    friends: friendsCount,
    tracks: own.filter((file) => kindOf(file.mimeType) === "audio").length,
    scores: own.filter((file) => kindOf(file.mimeType) === "pdf").length,
    jams: own.filter((file) => file.replyTo).length + received.length,
  };
}
