import mongoose from "mongoose";
import { INSTRUMENTS } from "./User.js";

/*
 * Jam Club — Mission 2 : un « Track » n'est plus seulement une piste audio.
 * C'est un FICHIER MUSICAL partagé par un musicien :
 *   - kind "audio" : backing track, enregistrement perso (MP3, WAV, OGG, M4A) ;
 *   - kind "pdf"   : partition ou tablature.
 * Le fichier lui-même reste sur le disque ; storedName contient le nom
 * technique utilisé côté serveur et n'est jamais exposé par toPublic().
 */

/** Styles musicaux proposés (liste fermée : utile pour filtrer la recherche). */
export const STYLES = [
  "rock", "blues", "jazz", "funk", "pop", "metal", "folk",
  "reggae", "hiphop", "electro", "classical", "other",
];

/** Mission 3 : visibilité d'un fichier. */
export const VISIBILITIES = ["private", "public"];

/** Longueurs maximales, partagées par le schéma et la validation des routes. */
export const TITLE_MAX_LENGTH = 100;
export const DESCRIPTION_MAX_LENGTH = 500;

/**
 * Déduit le type de fichier à partir du type MIME.
 * Exemple : "application/pdf" → "pdf", "audio/mpeg" → "audio".
 */
export function kindOf(mimeType) {
  return mimeType === "application/pdf" ? "pdf" : "audio";
}

const schema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: TITLE_MAX_LENGTH },
    originalName: { type: String, required: true },
    storedName: { type: String, required: true, select: false },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true, min: 0 },

    // ---------- Jam Club — Mission 2 ----------
    // Type de fichier : calculé par le serveur à partir du type MIME (jamais
    // envoyé par le client, qui pourrait mentir).
    kind: { type: String, enum: ["audio", "pdf"], default: "audio" },
    // Style musical et instrument concerné : null = « non précisé ».
    style: { type: String, enum: [...STYLES, null], default: null },
    instrument: { type: String, enum: [...INSTRUMENTS, null], default: null },
    // Quelques mots pour décrire le fichier (« Groove funk à 95 BPM, en Mi »).
    description: { type: String, trim: true, maxlength: DESCRIPTION_MAX_LENGTH, default: "" },

    // ---------- Jam Club — Mission 3 ----------
    // « private » (par défaut) : seul l'auteur le voit.
    // « public » : tout le monde peut le trouver (recherche, nouveautés) et l'écouter.
    visibility: { type: String, enum: VISIBILITIES, default: "private" },

    // ---------- Jam Club — Mission 5 ----------
    // Amis avec qui l'auteur a partagé ce fichier (même s'il est privé).
    // Retirer un id de cette liste = arrêter le partage : l'accès est coupé
    // immédiatement, car toutes les routes relisent cette liste (canView).
    sharedWith: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      default: [],
      index: true, // « les fichiers partagés avec moi » : recherche rapide
    },

    // ---------- Jam Club — Mission 7 : « Réponds à mon riff » ----------
    // Si ce fichier est une RÉPONSE (ex. la ligne de basse de Karim jouée sur
    // le groove d'Emili), replyTo contient l'identifiant du morceau d'origine.
    // Une réponse reste un fichier normal : mêmes règles d'accès que les autres.
    replyTo: { type: mongoose.Schema.Types.ObjectId, ref: "Track", default: null, index: true },
  },
  { timestamps: true },
);

schema.index({ ownerId: 1, createdAt: -1 });
// Mission 3 : accélère « les derniers fichiers publics » (page Explorer).
schema.index({ visibility: 1, createdAt: -1 });

/**
 * Convertit un document Mongoose en objet sûr pour le frontend.
 * L'identifiant MongoDB devient la propriété simple `id` attendue par Angular.
 * Les fichiers importés avant la Mission 2 n'ont pas de `kind` en base :
 * on le recalcule à partir du type MIME pour qu'ils restent compatibles.
 */
schema.methods.toPublic = function () {
  console.debug(`[track-model] Préparation de la piste publique ${this.id}`);
  return {
    id: this.id,
    ownerId: String(this.ownerId),
    title: this.title,
    originalName: this.originalName,
    mimeType: this.mimeType,
    size: this.size,
    kind: kindOf(this.mimeType),
    style: this.style ?? null,
    instrument: this.instrument ?? null,
    description: this.description ?? "",
    // Les fichiers créés avant la Mission 3 n'ont pas ce champ : ils restent privés.
    visibility: this.visibility ?? "private",
    // Mission 5 : seulement le NOMBRE d'amis ayant accès. La liste elle-même
    // (qui a accès ?) n'est donnée qu'à l'auteur, par GET /api/tracks/:id/shares.
    sharedCount: this.sharedWith?.length ?? 0,
    // Mission 7 : identifiant du morceau auquel ce fichier répond (ou null).
    replyTo: this.replyTo ? String(this.replyTo) : null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

export const Track = mongoose.model("Track", schema);
