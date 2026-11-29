import mongoose from "mongoose";

/*
 * Jam Club — Mission 4 : une relation d'amitié entre deux musiciens.
 *
 *   requesterId → recipientId, status "pending"   : demande envoyée, en attente ;
 *   requesterId ↔ recipientId, status "accepted"  : ils sont amis.
 *
 * Refuser ou annuler une demande, ou supprimer un ami, SUPPRIME le document :
 * on peut alors se renvoyer une demande plus tard.
 *
 * pairKey = les deux identifiants triés et collés (« a_b »). Avec un index
 * UNIQUE, MongoDB garantit qu'il n'existe jamais deux relations entre les
 * mêmes personnes, quel que soit celui qui a envoyé la demande.
 */

export const FRIENDSHIP_STATUSES = ["pending", "accepted"];

const schema = new mongoose.Schema(
  {
    requesterId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: { type: String, enum: FRIENDSHIP_STATUSES, default: "pending" },
    pairKey: { type: String, required: true, unique: true },
    // Date à laquelle la demande a été acceptée (« amis depuis le … »).
    acceptedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const Friendship = mongoose.model("Friendship", schema);
