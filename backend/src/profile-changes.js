import { BIO_MAX_LENGTH, INSTRUMENTS } from "./models/User.js";

/**
 * Jam Club — Mission 1 : prépare les modifications de profil reçues par
 * PUT /api/users/me.
 *
 * C'est une fonction PURE (aucun accès à MongoDB, aucun effet de bord) :
 * elle est donc très facile à tester unitairement.
 *
 * Principe « liste blanche » : seuls name, bio et instrument sont recopiés.
 * Un client qui enverrait { email, passwordHash, ... } ne peut rien modifier
 * d'autre, même en trichant avec les DevTools.
 *
 * @param {unknown} body - le corps JSON de la requête (req.body)
 * @returns {{ changes: object } | { error: string }}
 *   - `changes` : l'objet à passer à `$set` si tout est valide ;
 *   - `error`   : le message à renvoyer avec un statut 400 sinon.
 */
export function profileChanges(body) {
  const input = body && typeof body === "object" ? body : {};
  const changes = {};

  if (input.name !== undefined) {
    // trim() : "  Emili  " devient "Emili" avant de vérifier la longueur.
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (name.length < 2) {
      return { error: "Le nom doit contenir au moins 2 caractères" };
    }
    changes.name = name;
  }

  if (input.bio !== undefined) {
    if (typeof input.bio !== "string") {
      return { error: "La bio doit être un texte" };
    }
    const bio = input.bio.trim();
    if (bio.length > BIO_MAX_LENGTH) {
      return { error: `La bio est limitée à ${BIO_MAX_LENGTH} caractères` };
    }
    changes.bio = bio;
  }

  if (input.instrument !== undefined) {
    // null ou "" = l'utilisateur efface son instrument (« non précisé »).
    const instrument = input.instrument === "" ? null : input.instrument;
    if (instrument !== null && !INSTRUMENTS.includes(instrument)) {
      return { error: `Instrument invalide (valeurs possibles : ${INSTRUMENTS.join(", ")})` };
    }
    changes.instrument = instrument;
  }

  if (Object.keys(changes).length === 0) {
    return { error: "Aucune modification reçue (name, bio ou instrument)" };
  }

  return { changes };
}
