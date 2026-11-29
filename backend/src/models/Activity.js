import mongoose from "mongoose";

/*
 * Jam Club — Mission 6 : une ACTIVITÉ = une trace d'une action importante,
 * affichée dans le fil d'activité des amis.
 *
 *   track_published : actorId a publié (ou rendu public) le fichier trackId ;
 *   track_shared    : actorId a partagé le fichier trackId avec targetUserId ;
 *   friend_added    : actorId et targetUserId sont devenus amis.
 *
 * On enregistre un simple « fait ». QUI peut le voir est décidé au moment de
 * lire le fil (src/activity.js), avec les règles d'accès actuelles : si un
 * fichier redevient privé ou est supprimé, l'activité disparaît du fil.
 */

//   track_replied   : (Mission 7) actorId a répondu au morceau de targetUserId,
//                     trackId = la RÉPONSE.
export const ACTIVITY_TYPES = ["track_published", "track_shared", "friend_added", "track_replied"];

const schema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    trackId: { type: mongoose.Schema.Types.ObjectId, ref: "Track", default: null, index: true },
    targetUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Le fil lit toujours « les plus récentes d'abord ».
schema.index({ createdAt: -1 });

export const Activity = mongoose.model("Activity", schema);
