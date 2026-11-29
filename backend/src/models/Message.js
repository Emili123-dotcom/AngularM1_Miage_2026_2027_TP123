import mongoose from "mongoose";

/** Longueur maximale d'un message (partagée par le schéma et la validation de la route). */
export const MESSAGE_MAX_LENGTH = 1000;

/*
 * Jam Club — Mission 8 (bonus) : un message d'une discussion.
 * Le texte est stocké tel quel ; Angular l'affiche avec {{ }}, qui échappe le
 * HTML : un message « <script>… » s'affiche comme du texte, sans s'exécuter.
 */
const schema = new mongoose.Schema(
  {
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, trim: true, maxlength: MESSAGE_MAX_LENGTH },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Les messages d'une discussion sont toujours lus dans l'ordre chronologique.
schema.index({ conversationId: 1, createdAt: 1 });

export const Message = mongoose.model("Message", schema);
