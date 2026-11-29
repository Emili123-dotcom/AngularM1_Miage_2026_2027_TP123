import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpEvent } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Page } from '../models/page.model';
import { SearchCriteria, Track, TrackInfo, TrackKind } from '../models/track.model';
import { Musician } from '../models/friend.model';

/**
 * Toutes les opérations HTTP sur les fichiers musicaux (audio et PDF).
 * Le composant ne parle jamais directement à HttpClient : il passe par ce service.
 * Le JWT est ajouté automatiquement par authInterceptor sur chaque requête.
 */
@Injectable({ providedIn: 'root' })
export class TrackService {
  private readonly http = inject(HttpClient);

  /**
   * GET /api/tracks?page=...&limit=...[&kind=audio|pdf] — pagination CÔTÉ SERVEUR.
   * Chaque changement de page ou de filtre déclenche une NOUVELLE requête.
   */
  list(page = 1, limit = 5, kind: TrackKind | '' = ''): Observable<Page<Track>> {
    const params: Record<string, string | number> = { page, limit };
    if (kind) params['kind'] = kind; // pas de filtre = tous les fichiers
    return this.http.get<Page<Track>>('/api/tracks', { params });
  }

  /**
   * Mission 3 — GET /api/search : fichiers publics de tous les musiciens + les miens.
   * Seuls les critères remplis sont envoyés (pas de « ?style= » vide dans l'URL).
   */
  search(criteria: SearchCriteria, page = 1, limit = 10): Observable<Page<Track>> {
    const params: Record<string, string | number> = { page, limit };
    const q = criteria.q?.trim();
    if (q) params['q'] = q;
    if (criteria.kind) params['kind'] = criteria.kind;
    if (criteria.style) params['style'] = criteria.style;
    if (criteria.instrument) params['instrument'] = criteria.instrument;
    return this.http.get<Page<Track>>('/api/search', { params });
  }

  /** Mission 3 — GET /api/recent : les derniers fichiers PUBLICS (« Nouveautés »). */
  recent(limit = 6): Observable<Track[]> {
    return this.http.get<Track[]>('/api/recent', { params: { limit } });
  }

  // ---------- Mission 5 : partage avec des amis ----------

  /** GET /api/shared — les fichiers que mes amis ont partagés avec moi (paginé). */
  sharedWithMe(page = 1, limit = 5, kind: TrackKind | '' = ''): Observable<Page<Track>> {
    const params: Record<string, string | number> = { page, limit };
    if (kind) params['kind'] = kind;
    return this.http.get<Page<Track>>('/api/shared', { params });
  }

  /** GET /api/tracks/:id/shares — avec qui ce fichier est partagé (auteur seulement). */
  shares(id: string): Observable<Musician[]> {
    return this.http.get<Musician[]>(`/api/tracks/${id}/shares`);
  }

  /** PUT /api/tracks/:id/shares/:userId — partager avec un ami. Renvoie la nouvelle liste. */
  share(id: string, userId: string): Observable<Musician[]> {
    return this.http.put<Musician[]>(`/api/tracks/${id}/shares/${userId}`, {});
  }

  /** DELETE /api/tracks/:id/shares/:userId — ARRÊTER le partage. Renvoie la nouvelle liste. */
  unshare(id: string, userId: string): Observable<Musician[]> {
    return this.http.delete<Musician[]>(`/api/tracks/${id}/shares/${userId}`);
  }

  /** Mission 7 — GET /api/tracks/:id/replies : les réponses que je peux écouter (plus anciennes d'abord). */
  replies(id: string): Observable<Track[]> {
    return this.http.get<Track[]>(`/api/tracks/${id}/replies`);
  }

  /** GET /api/tracks/:id — informations d'un fichier (page détail). */
  get(id: string): Observable<Track> {
    return this.http.get<Track>(`/api/tracks/${id}`);
  }

  /**
   * POST /api/tracks en multipart/form-data, AVEC PROGRESSION (TP3).
   * - reportProgress: true → Angular émet des événements UploadProgress pendant l'envoi ;
   * - observe: 'events'    → on reçoit TOUS les événements HTTP (envoi, progression,
   *   réponse) et pas seulement la réponse finale.
   *
   * Jam Club — Mission 2 : le fichier part dans le champ « file » (audio OU PDF),
   * accompagné de ses informations. FormData ne transporte que du texte :
   * une valeur null (« non précisé ») est envoyée comme "".
   */
  upload(file: File, info: TrackInfo, replyTo?: string): Observable<HttpEvent<Track>> {
    const body = new FormData();
    // Mission 7 : si replyTo est donné, ce fichier est une RÉPONSE à ce morceau.
    if (replyTo) body.append('replyTo', replyTo);
    body.append('file', file);
    body.append('title', info.title ?? '');
    body.append('style', info.style ?? '');
    body.append('instrument', info.instrument ?? '');
    body.append('description', info.description ?? '');
    body.append('visibility', info.visibility ?? 'private'); // Mission 3 : privé par défaut
    return this.http.post<Track>('/api/tracks', body, {
      reportProgress: true,
      observe: 'events',
    });
  }

  /** PUT /api/tracks/:id — modifie titre, style, instrument et/ou description. */
  update(id: string, info: TrackInfo): Observable<Track> {
    return this.http.put<Track>(`/api/tracks/${id}`, info);
  }

  /**
   * GET /api/tracks/:id/file — le fichier complet (audio ou PDF) reçu sous forme de Blob.
   * Une balise <audio> ou <iframe> ne peut pas envoyer le JWT : on télécharge donc
   * le fichier avec HttpClient (l'intercepteur ajoute le JWT), puis on l'affiche
   * avec URL.createObjectURL(blob).
   */
  file(id: string): Observable<Blob> {
    return this.http.get(`/api/tracks/${id}/file`, { responseType: 'blob' });
  }

  /**
   * DELETE /api/tracks/:id — réponse 204 sans contenu.
   * Le backend vérifie le JWT ET que le fichier appartient à l'utilisateur :
   * sinon il répond 404 (« Piste inconnue »).
   */
  remove(id: string): Observable<void> {
    return this.http.delete<void>(`/api/tracks/${id}`);
  }
}
