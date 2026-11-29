import { inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Feed, FeedItem } from '../models/activity.model';

/** Nombre d'activités regardées pour la pastille (au-delà, on affiche « 20+ »). */
export const UNSEEN_SCAN_LIMIT = 20;

/** Clé du localStorage : date de ma dernière visite sur la page Activité (une par musicien). */
export const feedSeenKey = (userId: string) => `jamclub.feedSeen.${userId}`;

/** Jam Club — Mission 6 : lecture du fil d'activité des amis (+ pastille des nouveautés). */
@Injectable({ providedIn: 'root' })
export class ActivityService {
  private readonly http = inject(HttpClient);

  /**
   * Pastille « Activité » de l'en-tête : nombre d'activités de mes amis arrivées
   * depuis ma dernière visite sur la page Activité (comme le cœur d'Instagram).
   */
  readonly unseenCount = signal(0);

  /** GET /api/feed?limit=20 — les activités récentes de mes amis (le serveur filtre ce que j'ai le droit de voir). */
  feed(limit = 20): Observable<Feed> {
    return this.http.get<Feed>('/api/feed', { params: { limit } });
  }

  /**
   * Recalcule la pastille. On relit le même fil que la page Activité : aucune
   * nouvelle route n'est nécessaire, et le serveur continue de décider ce que
   * j'ai le droit de voir.
   * Première fois (aucune visite enregistrée) : on ne compte rien, pour ne pas
   * afficher « 20 » à quelqu'un qui découvre l'application.
   */
  refreshUnseen(userId: string): void {
    this.feed(UNSEEN_SCAN_LIMIT).subscribe({
      next: (feed) => {
        const lastSeen = this.readLastSeen(userId);
        if (lastSeen === null) {
          this.markSeen(userId, feed.items);
          return;
        }
        this.unseenCount.set(countUnseen(feed.items, userId, lastSeen));
      },
      error: (error: unknown) => console.warn('[ActivityService] Pastille non mise à jour', error),
    });
  }

  /**
   * J'ai ouvert la page Activité : tout est « vu », la pastille disparaît.
   * On retient la date la plus récente entre maintenant et la dernière activité
   * reçue (au cas où l'horloge du serveur serait un peu en avance).
   */
  markSeen(userId: string, items: FeedItem[]): void {
    const newest = Math.max(Date.now(), ...items.map((item) => Date.parse(item.createdAt) || 0));
    try {
      localStorage.setItem(feedSeenKey(userId), new Date(newest).toISOString());
    } catch (error) {
      console.warn('[ActivityService] Date de visite non enregistrée', error);
    }
    this.unseenCount.set(0);
  }

  private readLastSeen(userId: string): number | null {
    try {
      const value = localStorage.getItem(feedSeenKey(userId));
      const time = value ? Date.parse(value) : NaN;
      return Number.isNaN(time) ? null : time;
    } catch {
      return null;
    }
  }
}

/**
 * Activités plus récentes que ma dernière visite. Mes propres actions ne comptent
 * pas (« vous êtes maintenant ami avec Sarah » n'est pas une nouveauté pour moi).
 */
export function countUnseen(items: FeedItem[], userId: string, lastSeen: number): number {
  return items.filter((item) => item.actor.id !== userId && Date.parse(item.createdAt) > lastSeen).length;
}
