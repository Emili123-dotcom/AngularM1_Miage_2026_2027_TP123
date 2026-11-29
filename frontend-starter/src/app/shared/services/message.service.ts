import { inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { Chat, ChatMessage, ConversationSummary } from '../models/message.model';

/**
 * Jam Club — Mission 8 (bonus) : requêtes HTTP de la messagerie privée.
 *
 * Pas de WebSocket : le navigateur interroge le serveur régulièrement
 * (« polling ») pour voir arriver les nouveaux messages. C'est plus simple à
 * comprendre et suffit pour un mini-projet (voir REPORT.md).
 */
@Injectable({ providedIn: 'root' })
export class MessageService {
  private readonly http = inject(HttpClient);

  /** Nombre total de messages non lus : pastille « Messages » de l'en-tête. */
  readonly unreadCount = signal(0);

  /** GET /api/messages — mes discussions, la plus récente d'abord. */
  conversations(): Observable<ConversationSummary[]> {
    return this.http.get<ConversationSummary[]>('/api/messages');
  }

  /**
   * GET /api/messages/:userId — la discussion avec ce musicien.
   * `after` (date ISO) : seulement les messages plus récents (polling).
   */
  chat(userId: string, after?: string): Observable<Chat> {
    return this.http.get<Chat>(`/api/messages/${userId}`, { params: after ? { after } : {} });
  }

  /** POST /api/messages/:userId { text } — envoyer un message. */
  send(userId: string, text: string): Observable<ChatMessage> {
    return this.http.post<ChatMessage>(`/api/messages/${userId}`, { text });
  }

  /** POST /api/messages/:userId/read — j'ai lu la discussion. */
  markRead(userId: string): Observable<void> {
    return this.http.post<void>(`/api/messages/${userId}/read`, {});
  }

  /** GET /api/messages/unread puis mise à jour de la pastille (erreur ignorée : simple indicateur). */
  refreshUnread(): void {
    this.http
      .get<{ count: number }>('/api/messages/unread')
      .pipe(tap((result) => this.unreadCount.set(result.count)))
      .subscribe({ error: (error: unknown) => console.warn('[MessageService] Pastille non mise à jour', error) });
  }
}
