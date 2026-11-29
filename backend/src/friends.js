import mongoose from "mongoose";

/**
 * Jam Club — Mission 4 : règles des amitiés, en fonctions PURES
 * (aucun accès à MongoDB) donc faciles à tester.
 */

/** Longueur maximale du texte de recherche d'un musicien. */
export const USER_QUERY_MAX_LENGTH = 50;

/**
 * Clé unique d'une paire d'utilisateurs, indépendante de l'ordre :
 * pairKey(a, b) === pairKey(b, a). Sert à l'index unique de Friendship.
 */
export function pairKey(a, b) {
  return [String(a), String(b)].sort().join("_");
}

/**
 * Vérifie qu'on peut envoyer une demande d'ami à `targetId`.
 * @returns {string | null} un message d'erreur, ou null si c'est possible.
 */
export function friendRequestError(meId, targetId) {
  if (!targetId || !mongoose.isValidObjectId(targetId)) return "Identifiant de musicien invalide";
  if (String(targetId) === String(meId)) return "Impossible de s'ajouter soi-même en ami";
  return null;
}

/** L'identifiant de « l'autre » personne d'une relation, vu par `meId`. */
export function otherId(friendship, meId) {
  return String(friendship.requesterId) === String(meId)
    ? String(friendship.recipientId)
    : String(friendship.requesterId);
}

/**
 * La relation vue par `meId` :
 *   "friends"  : amis ;
 *   "outgoing" : j'ai envoyé une demande, en attente ;
 *   "incoming" : on m'a envoyé une demande, à moi de répondre ;
 *   "none"     : aucune relation.
 */
export function relationOf(friendship, meId) {
  if (!friendship) return "none";
  if (friendship.status === "accepted") return "friends";
  return String(friendship.requesterId) === String(meId) ? "outgoing" : "incoming";
}

/**
 * Ce qu'un musicien peut voir d'un autre musicien : JAMAIS son email.
 * (Utilisé par la recherche de musiciens et la liste d'amis.)
 */
export function musicianSummary(user) {
  return {
    id: String(user.id ?? user._id),
    name: user.name,
    instrument: user.instrument ?? null,
    bio: user.bio ?? "",
    avatarUrl: user.avatarMimeType
      ? `/api/users/${user.id ?? user._id}/avatar?v=${user.updatedAt?.getTime?.() ?? 0}`
      : null,
  };
}

/**
 * Range les relations d'un utilisateur en trois listes pour la page « Amis ».
 * `usersById` : Map id → utilisateur (chargés en UNE requête par l'appelant).
 */
export function friendsOverview(friendships, meId, usersById) {
  const overview = { friends: [], incoming: [], outgoing: [] };
  for (const friendship of friendships) {
    const user = usersById.get(otherId(friendship, meId));
    if (!user) continue; // compte supprimé entre-temps : on l'ignore
    const relation = relationOf(friendship, meId);
    const entry = {
      id: String(friendship._id ?? friendship.id),
      user: musicianSummary(user),
      since: (relation === "friends" ? friendship.acceptedAt : friendship.createdAt) ?? null,
    };
    if (relation === "friends") overview.friends.push(entry);
    else if (relation === "incoming") overview.incoming.push(entry);
    else overview.outgoing.push(entry);
  }
  // Amis par ordre alphabétique, demandes de la plus récente à la plus ancienne.
  overview.friends.sort((a, b) => a.user.name.localeCompare(b.user.name, "fr"));
  const recentFirst = (a, b) => new Date(b.since ?? 0) - new Date(a.since ?? 0);
  overview.incoming.sort(recentFirst);
  overview.outgoing.sort(recentFirst);
  return overview;
}
