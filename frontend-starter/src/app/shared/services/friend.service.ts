import { inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { FriendshipResult, FriendsOverview, MusicianProfile, MusicianResult } from '../models/friend.model';

/**
 * Jam Club — Mission 4 : toutes les requêtes HTTP liées aux amis.
 * Le JWT est ajouté par l'intercepteur, comme pour les autres services.
 */
@Injectable({ providedIn: 'root' })
export class FriendService {
  private readonly http = inject(HttpClient);

  /**
   * Nombre de demandes d'ami REÇUES en attente.
   * C'est un Signal partagé : l'en-tête affiche une pastille avec ce nombre,
   * et il se met à jour dès que la page Amis recharge la liste.
   */
  readonly incomingCount = signal(0);

  /** GET /api/friends — amis, demandes reçues, demandes envoyées. */
  overview(): Observable<FriendsOverview> {
    return this.http
      .get<FriendsOverview>('/api/friends')
      .pipe(tap((overview) => this.incomingCount.set(overview.incoming.length)));
  }

  /** Met à jour la pastille de l'en-tête (erreur ignorée volontairement : simple indicateur). */
  refreshCount(): void {
    this.overview().subscribe({
      error: (error: unknown) => console.warn('[FriendService] Pastille non mise à jour', error),
    });
  }

  /** GET /api/users/search?q=... — trouver des musiciens par leur nom. */
  searchMusicians(q: string): Observable<MusicianResult[]> {
    const text = q.trim();
    return this.http.get<MusicianResult[]>('/api/users/search', { params: text ? { q: text } : {} });
  }

  /** GET /api/users/:id/profile — la page profil d'un musicien (chiffres + ses fichiers). */
  profile(userId: string): Observable<MusicianProfile> {
    return this.http.get<MusicianProfile>(`/api/users/${userId}/profile`);
  }

  /** POST /api/friends/requests { userId } — envoyer une demande d'ami. */
  sendRequest(userId: string): Observable<FriendshipResult> {
    return this.http.post<FriendshipResult>('/api/friends/requests', { userId });
  }

  /** POST /api/friends/requests/:id/accept — accepter une demande reçue. */
  accept(requestId: string): Observable<FriendshipResult> {
    return this.http.post<FriendshipResult>(`/api/friends/requests/${requestId}/accept`, {});
  }

  /** DELETE /api/friends/requests/:id — refuser une demande reçue OU annuler une demande envoyée. */
  cancelOrDecline(requestId: string): Observable<void> {
    return this.http.delete<void>(`/api/friends/requests/${requestId}`);
  }

  /** DELETE /api/friends/:userId — retirer un ami. */
  removeFriend(userId: string): Observable<void> {
    return this.http.delete<void>(`/api/friends/${userId}`);
  }
}
