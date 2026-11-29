import { INSTRUMENTS } from "./models/User.js";
import { DESCRIPTION_MAX_LENGTH, STYLES, TITLE_MAX_LENGTH, VISIBILITIES } from "./models/Track.js";

/**
 * Jam Club — Mission 2 : valide les informations d'un fichier musical
 * (titre, style, instrument, description).
 *
 * Utilisée par :
 *   - POST /api/tracks      (upload)       → partial = false ;
 *   - PUT  /api/tracks/:id  (modification) → partial = true : seuls les champs
 *     présents sont modifiés, et il en faut au moins un.
 *
 * Fonction PURE (aucun accès à MongoDB) donc facile à tester.
 * Principe « liste blanche » : seuls ces 4 champs sont recopiés ; ownerId,
 * storedName, kind, size… ne peuvent JAMAIS être modifiés par le client.
 *
 * Avec multipart/form-data, toutes les valeurs arrivent sous forme de texte :
 * une liste déroulante « non précisé » envoie donc "" → converti en null.
 *
 * @param {unknown} body - req.body
 * @param {{ partial?: boolean }} options
 * @returns {{ data: object } | { error: string }}
 */
export function trackMetadata(body, { partial = false } = {}) {
  const input = body && typeof body === "object" ? body : {};
  const data = {};

  if (input.title !== undefined) {
    const title = typeof input.title === "string" ? input.title.trim() : "";
    if (!title) {
      // À l'upload, un titre vide est autorisé : la route utilise alors le nom du fichier.
      if (partial) return { error: "Le titre ne peut pas être vide" };
    } else if (title.length > TITLE_MAX_LENGTH) {
      return { error: `Le titre est limité à ${TITLE_MAX_LENGTH} caractères` };
    } else {
      data.title = title;
    }
  }

  if (input.style !== undefined) {
    const style = input.style === "" ? null : input.style;
    if (style !== null && !STYLES.includes(style)) {
      return { error: `Style invalide (valeurs possibles : ${STYLES.join(", ")})` };
    }
    data.style = style;
  }

  if (input.instrument !== undefined) {
    const instrument = input.instrument === "" ? null : input.instrument;
    if (instrument !== null && !INSTRUMENTS.includes(instrument)) {
      return { error: `Instrument invalide (valeurs possibles : ${INSTRUMENTS.join(", ")})` };
    }
    data.instrument = instrument;
  }

  if (input.description !== undefined) {
    if (typeof input.description !== "string") {
      return { error: "La description doit être un texte" };
    }
    const description = input.description.trim();
    if (description.length > DESCRIPTION_MAX_LENGTH) {
      return { error: `La description est limitée à ${DESCRIPTION_MAX_LENGTH} caractères` };
    }
    data.description = description;
  }

  // Mission 3 : visibilité. Absente à l'upload → le schéma met « private ».
  if (input.visibility !== undefined && input.visibility !== "") {
    if (!VISIBILITIES.includes(input.visibility)) {
      return { error: "Visibilité invalide (private ou public)" };
    }
    data.visibility = input.visibility;
  }

  if (partial && Object.keys(data).length === 0) {
    return { error: "Aucune modification reçue (title, style, instrument, description ou visibility)" };
  }

  return { data };
}
