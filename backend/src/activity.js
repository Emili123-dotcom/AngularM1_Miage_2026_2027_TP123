import { canView } from "./access.js";
import { musicianSummary } from "./friends.js";

/**
 * Jam Club — Mission 6 : règles du FIL D'ACTIVITÉ, en fonctions PURES
 * (aucun accès à MongoDB) donc faciles à tester.
 *
 * Qui voit quoi dans son fil ?
 *   - track_published : si l'auteur est mon ami ET que je peux voir le fichier
 *                       aujourd'hui (canView) → un fichier redevenu privé ou
 *                       supprimé disparaît du fil ;
 *   - track_shared    : SEULEMENT le destinataire (« Karim vous a partagé… »),
 *                       et seulement s'il a encore accès (partage non arrêté) ;
 *   - friend_added    : si l'un des deux est mon ami (ou si c'est moi) ;
 *   - track_replied   : (Mission 7) si on a répondu à MON morceau, ou si
 *                       l'auteur de la réponse est mon ami, et que je peux
 *                       écouter la réponse.
 */

/** Nombre maximal d'activités renvoyées en une fois. */
export const FEED_MAX_LIMIT = 50;

/** Lit ?limit= (1 à 50, 20 par défaut). */
export function feedLimit(value) {
  const limit = Number(value) || 20;
  return Math.min(FEED_MAX_LIMIT, Math.max(1, Math.floor(limit)));
}

const same = (a, b) => a != null && b != null && String(a) === String(b);

/**
 * L'activité doit-elle apparaître dans le fil de `meId` ?
 * @param {object} activity
 * @param {string} meId
 * @param {Set<string>} friendIds - identifiants de mes amis (amitiés acceptées)
 * @param {object | null} track - le fichier concerné (null s'il a été supprimé)
 */
export function isVisibleInFeed(activity, meId, friendIds, track) {
  const actor = String(activity.actorId);
  const target = activity.targetUserId ? String(activity.targetUserId) : null;

  switch (activity.type) {
    case "track_published":
      return friendIds.has(actor) && canView(meId, track);
    case "track_shared":
      return same(target, meId) && canView(meId, track);
    case "track_replied":
      // Mission 7 : l'auteur du morceau d'origine (même si celui qui répond
      // n'est pas son ami), ou les amis de celui qui répond — et toujours à
      // condition de pouvoir écouter la réponse.
      return (same(target, meId) || friendIds.has(actor)) && canView(meId, track);
    case "friend_added":
      return (
        friendIds.has(actor) || (target !== null && friendIds.has(target)) || same(actor, meId) || same(target, meId)
      );
    default:
      return false;
  }
}

/**
 * Transforme une activité en élément du fil, prêt à afficher.
 * `users` et `tracks` : Map id → document, chargées en UNE requête chacune.
 * Renvoie null si une donnée nécessaire a disparu (compte ou fichier supprimé).
 */
export function toFeedItem(activity, users, tracks) {
  const actor = users.get(String(activity.actorId));
  if (!actor) return null;

  const target = activity.targetUserId ? users.get(String(activity.targetUserId)) : null;
  if (activity.targetUserId && !target) return null;

  const track = activity.trackId ? tracks.get(String(activity.trackId)) : null;
  if (activity.trackId && !track) return null;

  return {
    id: String(activity._id ?? activity.id),
    type: activity.type,
    createdAt: activity.createdAt,
    actor: musicianSummary(actor),
    target: target ? musicianSummary(target) : null,
    track: track
      ? {
          id: String(track._id ?? track.id),
          title: track.title,
          kind: track.mimeType === "application/pdf" ? "pdf" : "audio",
          style: track.style ?? null,
          instrument: track.instrument ?? null,
        }
      : null,
  };
}

/**
 * Le fil complet : filtre (isVisibleInFeed) puis transforme (toFeedItem),
 * en gardant l'ordre reçu (le plus récent d'abord) et au plus `limit` éléments.
 * Renvoie aussi `hasMore` pour le bouton « Voir plus ».
 */
export function buildFeed(activities, meId, friendIds, users, tracks, limit) {
  const items = [];
  let hasMore = false;
  for (const activity of activities) {
    const track = activity.trackId ? tracks.get(String(activity.trackId)) ?? null : null;
    if (!isVisibleInFeed(activity, meId, friendIds, track)) continue;
    const item = toFeedItem(activity, users, tracks);
    if (!item) continue;
    if (items.length === limit) {
      hasMore = true;
      break;
    }
    items.push(item);
  }
  return { items, hasMore };
}
