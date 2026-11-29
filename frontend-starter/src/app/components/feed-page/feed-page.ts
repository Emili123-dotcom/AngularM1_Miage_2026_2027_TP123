import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Feed, FeedItem } from '../../shared/models/activity.model';
import { STYLE_LABELS } from '../../shared/models/track.model';
import { ActivityService } from '../../shared/services/activity.service';
import { AuthService } from '../../shared/services/auth.service';
import { httpErrorMessage } from '../../shared/utils/http-error-message';
import { timeAgo } from '../../shared/utils/format';

/** Nombre d'activités chargées en plus à chaque clic sur « Voir plus ». */
const PAGE_SIZE = 20;

/**
 * Jam Club — Mission 6 : page « Activité » (/feed).
 * Affiche ce que mes amis ont fait récemment :
 *   - « Karim a publié Ligne de basse funk » ;
 *   - « Emili vous a partagé Mon solo (brouillon) » ;
 *   - « Léa et Inès sont maintenant amies ».
 * C'est le SERVEUR qui décide ce que je peux voir (fichiers privés exclus).
 */
@Component({
  imports: [RouterLink],
  templateUrl: './feed-page.html',
  styleUrl: './feed-page.css',
})
export class FeedPageComponent {
  private readonly service = inject(ActivityService);
  private readonly auth = inject(AuthService);

  readonly styleLabels = STYLE_LABELS;

  readonly feed = signal<Feed>({ items: [], hasMore: false });
  readonly limit = signal(PAGE_SIZE);
  readonly loading = signal(false);
  readonly error = signal('');

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.service.feed(this.limit()).subscribe({
      next: (feed) => {
        this.feed.set(feed);
        this.loading.set(false);
        // J'ai vu le fil : la pastille « Activité » de l'en-tête disparaît.
        const userId = this.auth.currentUser()?.id;
        if (userId) this.service.markSeen(userId, feed.items);
      },
      error: (error: unknown) => {
        console.error('[Feed] Chargement impossible', error);
        this.loading.set(false);
        this.error.set(httpErrorMessage(error, 'Impossible de charger l’activité'));
      },
    });
  }

  /** « Voir plus » : on redemande le fil avec 20 activités de plus. */
  more(): void {
    this.limit.update((limit) => limit + PAGE_SIZE);
    this.load();
  }

  /** « il y a 5 min » (la date exacte est dans l'info-bulle). */
  ago(iso: string): string {
    return timeAgo(iso);
  }

  /** Vrai si ce musicien est l'utilisateur connecté (pour écrire « vous »). */
  isMe(id: string | undefined): boolean {
    return !!id && id === this.auth.currentUser()?.id;
  }

  /** Icône affichée à gauche de l'activité. */
  icon(item: FeedItem): string {
    if (item.type === 'friend_added') return '🤝';
    if (item.type === 'track_shared') return '🔗';
    if (item.type === 'track_replied') return '💬';
    return item.track?.kind === 'pdf' ? '📄' : '🎵';
  }
}
