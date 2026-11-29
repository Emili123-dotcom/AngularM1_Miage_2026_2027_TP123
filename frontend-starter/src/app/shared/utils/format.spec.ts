import { describe, expect, it } from 'vitest';
import { formatSize, formatType, timeAgo } from './format';

/* Fonctions d'affichage partagées (Missions 2 et 6). */

describe('format', () => {
  // Date fixe : le test donne toujours le même résultat, quel que soit le jour.
  const now = new Date('2026-11-20T12:00:00Z');
  const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000).toISOString();

  it('timeAgo() : « à l’instant », minutes, heures, hier, jours', () => {
    expect(timeAgo(ago(10), now)).toBe('à l’instant');
    expect(timeAgo(ago(5 * 60), now)).toBe('il y a 5 min');
    expect(timeAgo(ago(2 * 3600), now)).toBe('il y a 2 h');
    expect(timeAgo(ago(26 * 3600), now)).toBe('hier');
    expect(timeAgo(ago(3 * 86400), now)).toBe('il y a 3 j');
  });

  it('timeAgo() affiche la date au-delà d’une semaine', () => {
    expect(timeAgo('2026-11-01T12:00:00Z', now)).toBe('01/11/2026');
  });

  it('formatSize() et formatType()', () => {
    expect(formatSize(500)).toBe('500 o');
    expect(formatSize(2048)).toBe('2,0 Ko');
    expect(formatSize(3_600_000)).toBe('3,4 Mo');
    expect(formatType('application/pdf')).toBe('PDF');
    expect(formatType('audio/mpeg')).toBe('MP3');
  });
});
