import { Musician } from './friend.model';

/** Jam Club — Mission 8 (bonus) : un message d'une discussion privée. */
export interface ChatMessage {
  id: string;
  text: string;
  senderId: string;
  /** Vrai si c'est MOI qui l'ai envoyé (bulle à droite). */
  mine: boolean;
  createdAt: string;
}

/** Une ligne de la liste « Mes discussions » (GET /api/messages). */
export interface ConversationSummary {
  id: string;
  other: Musician;
  lastMessage: ChatMessage | null;
  unread: number;
  lastMessageAt: string | null;
}

/** Une discussion ouverte (GET /api/messages/:userId). */
export interface Chat {
  other: Musician;
  /** Faux si nous ne sommes plus amis : on peut relire, plus répondre. */
  canSend: boolean;
  messages: ChatMessage[];
}

/** Longueur maximale d'un message (identique au backend). */
export const MESSAGE_MAX_LENGTH = 1000;
