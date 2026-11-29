import mongoose from "mongoose";
import bcrypt from "bcryptjs";

/**
 * Instruments proposés dans Jam Club. La même liste est utilisée par le
 * schéma (validation en base) et par la route PUT /api/users/me (réponse 400
 * claire AVANT d'interroger MongoDB). Le frontend en garde une copie typée.
 */
export const INSTRUMENTS = ["guitar", "bass", "piano", "drums", "voice", "violin", "other"];

/** Longueur maximale de la bio, partagée par le schéma et la route. */
export const BIO_MAX_LENGTH = 300;

/*
 * Un schéma Mongoose décrit la forme des documents MongoDB et leurs règles de
 * validation. `timestamps` ajoute automatiquement createdAt et updatedAt.
 */
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    // select:false empêche de renvoyer le hash par défaut dans les requêtes.
    passwordHash: { type: String, required: true, select: false },

    // ---------- Projet Jam Club (TP4 — Mission 1 : profil du musicien) ----------
    // Instrument principal du musicien. null = « non précisé ».
    // L'enum refuse toute valeur hors de la liste INSTRUMENTS (ex. "kazoo").
    instrument: { type: String, enum: [...INSTRUMENTS, null], default: null },
    // Petite présentation affichée sur le profil (« Batteuse depuis 3 ans »).
    bio: { type: String, trim: true, maxlength: BIO_MAX_LENGTH, default: "" },
    // Photo de profil : le fichier reste sur le disque, comme les pistes audio.
    // Le nom technique (avatarStoredName) n'est jamais exposé au frontend.
    avatarStoredName: { type: String, select: false },
    avatarMimeType: { type: String },
  },
  { timestamps: true },
);

/**
 * Virtual property : `password` n'est pas stocké dans MongoDB.
 * Le setter conserve temporairement le mot de passe en mémoire pour que le
 * hook pre('validate') puisse le hacher avant la sauvegarde.
 */
schema.virtual("password").set(function (value) {
  this._plainPassword = value;
});

/**
 * Hook exécuté avant la validation d'un nouvel utilisateur.
 * bcrypt transforme le mot de passe en hash irréversible ; le mot de passe
 * original ne doit jamais être écrit dans la base ni dans les logs.
 */
schema.pre("validate", async function () {
  if (this.isNew && this._plainPassword) {
    console.debug(`[user-model] Hachage du mot de passe pour ${this.email}`);
    this.passwordHash = await bcrypt.hash(this._plainPassword, 10);
  }
});

/** Compare un mot de passe reçu avec le hash stocké. */
schema.methods.verifyPassword = function (value) {
  console.debug(`[user-model] Vérification du mot de passe pour ${this.email}`);
  return bcrypt.compare(value, this.passwordHash);
};

/** Retourne uniquement les champs qu'une réponse HTTP peut exposer. */
schema.methods.toPublic = function () {
  return {
    id: this.id,
    name: this.name,
    email: this.email,
    instrument: this.instrument ?? null,
    bio: this.bio ?? "",
    // URL publique de la photo : une balise <img> ne peut pas envoyer de JWT.
    // ?v=... change à chaque mise à jour : le navigateur recharge la nouvelle photo.
    avatarUrl: this.avatarMimeType
      ? `/api/users/${this.id}/avatar?v=${this.updatedAt?.getTime() ?? 0}`
      : null,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model("User", schema);