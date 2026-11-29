import { MESSAGE_MAX_LENGTH } from "./models/Message.js";
import { musicianSummary } from "./friends.js";

/**
 * Jam Club — Mission 8 (bonus) : règles de la messagerie privée, en fonctions
 * PURES (aucun accès à MongoDB) donc faciles à tester.
 *
 *   - on ne peut ÉCRIRE qu'à un ami (amitié acceptée) ;
 *   - on peut toujours RELIRE une discussion dont on fait partie, même si
 *     l'amitié a été supprimée depuis (mais on ne peut plus y répondre) ;
 *   - un message fait de 1 à 1000 caractères (espaces au début/à la fin retirés).
 */

/** Nombre maximal de messages renvoyés en une fois. */
export const MESSAGES_PAGE_SIZE = 50;

/**
 * Valide le texte d'un message.
 * @returns {{ text: string } | { error: string }}
 */
export function messageText(body) {
  const raw = body && typeof body === "object" ? body.text : undefined;
  if (typeof raw !== "string") return { error: "Le message doit être un texte" };
  const text = raw.trim();
  if (!text) return { error: "Le message est vide" };
  if (text.length > MESSAGE_MAX_LENGTH) return { error: `Message limité à ${MESSAGE_MAX_LENGTH} caractères` };
  return { text };
}

/**
 * Peut-on écrire à `otherId` ?
 * @param {boolean} areFriends - vrai si une amitié ACCEPTÉE existe.
 * @returns {string | null} un message d'erreur, ou null si c'est possible.
 */
export function sendError(meId, otherId, areFriends) {
  if (String(meId) === String(otherId)) return "Impossible de s'écrire à soi-même";
  if (!areFriends) return "Vous ne pouvez écrire qu'à vos amis";
  return null;
}

/** Vrai si l'utilisateur fait partie de la discussion. */
export function isParticipant(conversation, userId) {
  return (conversation?.participants ?? []).some((id) => String(id) === String(userId));
}

/** L'identifiant de l'AUTRE participant. */
export function otherParticipant(conversation, meId) {
  return String(conversation.participants.find((id) => String(id) !== String(meId)));
}

/** Date de dernière lecture de `meId` (Map Mongoose ou objet simple), ou l'an 1970. */
export function lastReadOf(conversation, meId) {
  const map = conversation.lastReadAt;
  const value = map instanceof Map ? map.get(String(meId)) : map?.[String(meId)];
  return value ? new Date(value) : new Date(0);
}

/** Nombre de messages NON LUS par `meId` : envoyés par l'autre, après ma dernière lecture. */
export function unreadCount(messages, conversation, meId) {
  const lastRead = lastReadOf(conversation, meId);
  return messages.filter((m) => String(m.senderId) !== String(meId) && new Date(m.createdAt) > lastRead).length;
}

/** Un message tel qu'envoyé au navigateur. */
export function publicMessage(message, meId) {
  return {
    id: String(message._id ?? message.id),
    text: message.text,
    senderId: String(message.senderId),
    mine: String(message.senderId) === String(meId),
    createdAt: message.createdAt,
  };
}

/**
 * Une ligne de la liste des discussions : l'autre musicien (sans email),
 * l'aperçu du dernier message et le nombre de non lus.
 */
export function conversationSummary(conversation, meId, other, lastMessage, unread) {
  return {
    id: String(conversation._id ?? conversation.id),
    other: musicianSummary(other),
    lastMessage: lastMessage ? publicMessage(lastMessage, meId) : null,
    unread,
    lastMessageAt: conversation.lastMessageAt ?? null,
  };
}
