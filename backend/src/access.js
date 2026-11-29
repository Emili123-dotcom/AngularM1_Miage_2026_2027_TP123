/**
 * Jam Club — LES règles d'accès aux fichiers, regroupées ici.
 *
 * Toutes les routes qui lisent un fichier (détail, téléchargement, recherche,
 * nouveautés, partagés avec moi) passent par ces fonctions : un fichier privé
 * ne peut donc pas « fuiter » par une route oubliée. Ce sont des fonctions
 * PURES (aucun accès à MongoDB) : très faciles à tester.
 *
 *   Fichier            | Auteur                      | Ami dans sharedWith | Autre utilisateur
 *   -------------------|-----------------------------|---------------------|------------------
 *   privé              | voit, modifie, supprime,    | voit, écoute        | ❌ (réponse 404)
 *                      | partage                     |                     |
 *   public             | idem                        | voit, écoute        | voit, écoute
 *
 * Mission 3 : public / privé. Mission 5 : partage avec des amis (sharedWith).
 */

/** Compare deux identifiants (ObjectId ou texte) sans se soucier de leur type. */
function sameId(a, b) {
  return a != null && b != null && String(a) === String(b);
}

/** Vrai si l'utilisateur est l'auteur du fichier. */
export function isOwner(userId, track) {
  return sameId(userId, track?.ownerId);
}

/** Mission 5 : vrai si l'auteur a partagé ce fichier avec cet utilisateur. */
export function isSharedWith(userId, track) {
  return (track?.sharedWith ?? []).some((id) => sameId(id, userId));
}

/**
 * Qui peut VOIR / ÉCOUTER / TÉLÉCHARGER un fichier ?
 * L'auteur, un ami avec qui il est partagé, ou tout le monde s'il est public.
 */
export function canView(userId, track) {
  if (!track || userId == null) return false;
  return isOwner(userId, track) || isSharedWith(userId, track) || track.visibility === "public";
}

/** Qui peut MODIFIER / SUPPRIMER / PARTAGER ? Uniquement l'auteur. */
export function canManage(userId, track) {
  return Boolean(track) && isOwner(userId, track);
}

/**
 * La même règle que canView, mais écrite comme un filtre MongoDB : utilisée
 * par la recherche pour ne renvoyer QUE des fichiers que l'on a le droit de
 * voir. (Un test vérifie que les deux formes restent d'accord.)
 */
export function visibleFilter(userId) {
  return {
    $or: [{ ownerId: String(userId) }, { sharedWith: String(userId) }, { visibility: "public" }],
  };
}

/**
 * Mission 5 : peut-on partager ce fichier avec `targetId` ?
 * (L'appelant a déjà vérifié que `userId` est l'auteur : canManage.)
 * @param {boolean} areFriends - vrai si une amitié ACCEPTÉE existe entre eux.
 * @returns {string | null} un message d'erreur, ou null si c'est possible.
 */
export function shareError(userId, targetId, areFriends) {
  if (sameId(userId, targetId)) return "Inutile de partager un fichier avec vous-même";
  if (!areFriends) return "Vous ne pouvez partager qu'avec vos amis";
  return null;
}
