import mongoose from "mongoose";
import { canView } from "./access.js";

/**
 * Jam Club — Mission 7 : « Réponds à mon riff ».
 *
 * Un musicien écoute le morceau d'un ami et poste SON enregistrement par-dessus
 * (ex. une ligne de basse sur un groove de batterie). Règles, en fonctions PURES :
 *
 *   - on ne peut répondre qu'à un morceau qu'on a le droit de voir (canView) ;
 *   - une réponse est un fichier AUDIO (on joue par-dessus) ;
 *   - un seul niveau : répondre à une réponse = répondre au morceau d'ORIGINE
 *     (la route remonte à ce morceau avant d'appeler replyError) ;
 *   - l'auteur du morceau d'origine reçoit TOUJOURS l'accès à la réponse,
 *     même privée : répondre, c'est lui envoyer sa partie.
 */

/** Lit le champ texte replyTo de l'upload ("" ou absent = pas une réponse). */
export function parseReplyTo(value) {
  if (value === undefined || value === "" || value === null) return { replyTo: null };
  if (!mongoose.isValidObjectId(value)) return { error: "Morceau d'origine invalide" };
  return { replyTo: String(value) };
}

/**
 * Peut-on répondre à ce morceau d'origine avec ce type de fichier ?
 * @returns {{ error: string, status: number } | null}
 */
export function replyError(meId, root, mimeType) {
  if (!root || !canView(meId, root)) return { error: "Morceau d'origine introuvable", status: 404 };
  if (mimeType === "application/pdf") {
    return { error: "Une réponse doit être un enregistrement audio", status: 400 };
  }
  return null;
}

/**
 * Accès ajoutés automatiquement à une réponse : l'auteur du morceau d'origine
 * (sauf si c'est moi qui réponds à mon propre morceau).
 */
export function replySharedWith(meId, rootOwnerId) {
  return rootOwnerId && String(rootOwnerId) !== String(meId) ? [String(rootOwnerId)] : [];
}

/** Ne garde que les réponses que `meId` a le droit de voir, de la plus ancienne à la plus récente. */
export function visibleReplies(meId, replies) {
  return replies
    .filter((reply) => canView(meId, reply))
    .sort((a, b) => new Date(a.createdAt ?? 0) - new Date(b.createdAt ?? 0));
}
