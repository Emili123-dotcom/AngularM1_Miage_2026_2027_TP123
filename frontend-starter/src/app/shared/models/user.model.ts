/**
 * Instruments proposés dans Jam Club.
 * Cette liste DOIT rester identique à INSTRUMENTS dans backend/src/models/User.js :
 * le backend refuse (400) toute autre valeur.
 */
export const INSTRUMENTS = ['guitar', 'bass', 'piano', 'drums', 'voice', 'violin', 'other'] as const;

/** Type calculé à partir de la liste : 'guitar' | 'bass' | ... | 'other'. */
export type Instrument = (typeof INSTRUMENTS)[number];

/**
 * Libellés affichés à l'écran (l'API, elle, échange les codes anglais).
 * Record<Instrument, string> oblige TypeScript à vérifier qu'aucun instrument n'est oublié.
 */
export const INSTRUMENT_LABELS: Record<Instrument, string> = {
  guitar: '🎸 Guitare',
  bass: '🎸 Basse',
  piano: '🎹 Piano',
  drums: '🥁 Batterie',
  voice: '🎤 Chant',
  violin: '🎻 Violon',
  other: '🎵 Autre',
};

/** Données publiques d'un musicien renvoyées par l'API. */
export interface User {
  id: string;
  name: string;
  email: string;
  /** Instrument principal, ou null s'il n'est pas précisé. */
  instrument: Instrument | null;
  /** Petite présentation (300 caractères max). */
  bio: string;
  /** URL de la photo de profil, ou null s'il n'y en a pas. */
  avatarUrl: string | null;
  createdAt: string;
}

/** Champs modifiables du profil (PUT /api/users/me). Tous sont optionnels. */
export interface ProfileChanges {
  name?: string;
  bio?: string;
  instrument?: Instrument | null;
}
