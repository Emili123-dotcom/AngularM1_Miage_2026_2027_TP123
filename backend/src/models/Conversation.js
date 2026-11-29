import mongoose from "mongoose";

/*
 * Jam Club — Mission 8 (bonus) : une discussion privée entre DEUX musiciens.
 *
 * pairKey = les deux identifiants triés (comme pour Friendship) avec un index
 * UNIQUE : il n'existe jamais deux discussions entre les mêmes personnes.
 *
 * lastReadAt : pour chaque participant, la date à laquelle il a lu la
 * discussion pour la dernière fois. Un message est « non lu » s'il vient de
 * l'autre ET qu'il est plus récent que cette date.
 */
const schema = new mongoose.Schema(
  {
    participants: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      validate: { validator: (ids) => ids.length === 2, message: "Une discussion a exactement 2 participants" },
      index: true,
    },
    pairKey: { type: String, required: true, unique: true },
    // Date du dernier message : sert à trier la liste des discussions.
    lastMessageAt: { type: Date, default: null, index: true },
    // Map « identifiant du musicien → date de dernière lecture ».
    lastReadAt: { type: Map, of: Date, default: {} },
  },
  { timestamps: true },
);

export const Conversation = mongoose.model("Conversation", schema);
