import { Musician } from './friend.model';
import { Style, TrackKind } from './track.model';
import { Instrument } from './user.model';

/** Les sortes d'activités (Mission 6, + « a répondu » en Mission 7). */
export type ActivityType = 'track_published' | 'track_shared' | 'friend_added' | 'track_replied';

/** Un élément du fil d'activité (GET /api/feed). */
export interface FeedItem {
  id: string;
  type: ActivityType;
  createdAt: string;
  /** Qui a fait l'action. */
  actor: Musician;
  /** L'autre personne (nouvel ami, ou destinataire d'un partage), sinon null. */
  target: Musician | null;
  /** Le fichier concerné, sinon null. */
  track: { id: string; title: string; kind: TrackKind; style: Style | null; instrument: Instrument | null } | null;
}

export interface Feed {
  items: FeedItem[];
  /** Vrai s'il reste des activités plus anciennes (bouton « Voir plus »). */
  hasMore: boolean;
}
