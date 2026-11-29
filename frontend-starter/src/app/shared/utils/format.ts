/*
 * Petites fonctions d'affichage partagées par plusieurs pages
 * (liste des pistes, page détail). Ce sont des fonctions pures :
 * même entrée → même sortie, faciles à tester et à réutiliser.
 */

/** 3_600_000 → « 3,4 Mo ». */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

/** « audio/mpeg » → « MP3 », « application/pdf » → « PDF ». */
export function formatType(mimeType: string): string {
  const names: Record<string, string> = {
    'audio/mpeg': 'MP3',
    'audio/wav': 'WAV',
    'audio/x-wav': 'WAV',
    'audio/ogg': 'OGG',
    'audio/mp4': 'M4A',
    'audio/x-m4a': 'M4A',
    'application/pdf': 'PDF',
  };
  return names[mimeType] ?? mimeType;
}

/**
 * Mission 6 : date relative, comme sur les réseaux sociaux.
 * « à l'instant », « il y a 5 min », « il y a 2 h », « hier », « il y a 3 j »,
 * puis la date au-delà d'une semaine. `now` est un paramètre pour pouvoir
 * tester la fonction avec une date fixe.
 */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'à l’instant';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'hier';
  if (days < 7) return `il y a ${days} j`;
  return new Date(iso).toLocaleDateString('fr-FR');
}

/** Date ISO → « 20/11/2026 10:42 » (format français). */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}
