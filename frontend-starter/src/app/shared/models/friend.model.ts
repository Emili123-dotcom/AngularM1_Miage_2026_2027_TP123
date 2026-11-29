import { Instrument } from './user.model';
import { Track } from './track.model';

/** Ce qu'on voit d'un autre musicien (jamais son email). */
export interface Musician {
  id: string;
  name: string;
  instrument: Instrument | null;
  bio: string;
  avatarUrl: string | null;
}

/**
 * Ma relation avec un musicien :
 * - none     : aucune ;
 * - outgoing : je lui ai envoyé une demande ;
 * - incoming : il m'a envoyé une demande ;
 * - friends  : nous sommes amis.
 */
export type Relation = 'none' | 'outgoing' | 'incoming' | 'friends';

/** Un résultat de GET /api/users/search. */
export interface MusicianResult extends Musician {
  relation: Relation;
  /** Identifiant de la demande ou de l'amitié (null si aucune relation). */
  friendshipId: string | null;
}

/** Une entrée de la page Amis : un ami, ou une demande reçue / envoyée. */
export interface FriendEntry {
  /** Identifiant de la relation (sert à accepter / refuser / annuler). */
  id: string;
  user: Musician;
  /** « amis depuis » ou « demande envoyée le ». */
  since: string | null;
}

/** Réponse de GET /api/friends. */
export interface FriendsOverview {
  friends: FriendEntry[];
  incoming: FriendEntry[];
  outgoing: FriendEntry[];
}

/** Les chiffres en haut d'un profil, comme sur Instagram. */
export interface ProfileStats {
  friends: number;
  /** Enregistrements audio. */
  tracks: number;
  /** Partitions PDF. */
  scores: number;
  /** Réponses faites + réponses reçues (les « jams »). */
  jams: number;
}

/** Réponse de GET /api/users/:id/profile : la page profil d'un musicien. */
export interface MusicianProfile {
  musician: Musician;
  /** « self » quand c'est mon propre profil. */
  relation: Relation | 'self';
  friendshipId: string | null;
  stats: ProfileStats;
  /** SES fichiers que j'ai le droit de voir (les plus récents d'abord). */
  files: Track[];
}

/** Réponse de POST /api/friends/requests et de l'acceptation. */
export interface FriendshipResult {
  id: string;
  relation: Relation;
  user: Musician | null;
}
