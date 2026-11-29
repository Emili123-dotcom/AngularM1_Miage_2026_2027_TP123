import { Instrument } from './user.model';

/**
 * Styles musicaux proposés dans Jam Club.
 * Cette liste DOIT rester identique à STYLES dans backend/src/models/Track.js.
 */
export const STYLES = [
  'rock', 'blues', 'jazz', 'funk', 'pop', 'metal', 'folk',
  'reggae', 'hiphop', 'electro', 'classical', 'other',
] as const;

export type Style = (typeof STYLES)[number];

/** Libellés affichés (l'API échange les codes anglais). */
export const STYLE_LABELS: Record<Style, string> = {
  rock: 'Rock',
  blues: 'Blues',
  jazz: 'Jazz',
  funk: 'Funk',
  pop: 'Pop',
  metal: 'Metal',
  folk: 'Folk',
  reggae: 'Reggae',
  hiphop: 'Hip-hop',
  electro: 'Électro',
  classical: 'Classique',
  other: 'Autre',
};

/** Type de fichier : calculé par le serveur à partir du type MIME. */
export type TrackKind = 'audio' | 'pdf';

/** Mission 3 : « private » = moi seul ; « public » = tout le monde peut le trouver. */
export type Visibility = 'private' | 'public';

export const VISIBILITY_LABELS: Record<Visibility, string> = {
  private: '🔒 Privé',
  public: '🌍 Public',
};

/** Auteur d'un fichier, renvoyé par la recherche, les nouveautés et le détail. */
export interface TrackOwner {
  id: string;
  name: string;
  avatarUrl: string | null;
}

/** Limites partagées avec le backend (validation immédiate dans le navigateur). */
export const TITLE_MAX_LENGTH = 100;
export const DESCRIPTION_MAX_LENGTH = 500;

/** Un fichier musical (backing track, enregistrement ou partition PDF) renvoyé par l'API. */
export interface Track {
  id: string;
  ownerId: string;
  title: string;
  originalName: string;
  mimeType: string;
  size: number;
  kind: TrackKind;
  style: Style | null;
  instrument: Instrument | null;
  description: string;
  visibility: Visibility;
  /** Mission 5 : nombre d'amis avec qui le fichier est partagé (la liste est réservée à l'auteur). */
  sharedCount: number;
  /** Mission 7 : identifiant du morceau auquel ce fichier répond, sinon null. */
  replyTo: string | null;
  /** Mission 7 (détail seulement) : titre du morceau d'origine, si je peux le voir. */
  replyToTrack?: { id: string; title: string } | null;
  /** Présent dans les réponses de recherche, de nouveautés et de détail. */
  owner?: TrackOwner;
  createdAt: string;
  updatedAt: string;
}

/** Informations envoyées avec un fichier (upload) ou modifiées (PUT). */
export interface TrackInfo {
  title?: string;
  style?: Style | null;
  instrument?: Instrument | null;
  description?: string;
  visibility?: Visibility;
}

/** Critères de la recherche (GET /api/search). Un critère vide est ignoré. */
export interface SearchCriteria {
  q?: string;
  kind?: TrackKind | '';
  style?: Style | '';
  instrument?: Instrument | '';
}
