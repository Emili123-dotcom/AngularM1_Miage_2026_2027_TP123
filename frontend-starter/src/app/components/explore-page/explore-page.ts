import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SearchCriteria, Style, STYLE_LABELS, STYLES, Track, TrackKind } from '../../shared/models/track.model';
import { Instrument, INSTRUMENT_LABELS, INSTRUMENTS } from '../../shared/models/user.model';
import { TrackService } from '../../shared/services/track.service';
import { AuthService } from '../../shared/services/auth.service';
import { httpErrorMessage } from '../../shared/utils/http-error-message';
import { formatDate, formatType } from '../../shared/utils/format';

/**
 * Jam Club — Mission 3 : page « Explorer » (page d'accueil).
 *
 * - « Nouveautés » : GET /api/recent → les derniers fichiers PUBLICS de tous les musiciens ;
 * - Recherche     : GET /api/search?q=...&kind=...&style=...&instrument=...&page=...
 *   → fichiers publics de tout le monde + mes propres fichiers.
 *
 * Le serveur décide de ce qui est visible (règle canView) : cette page se
 * contente d'afficher ce qu'il renvoie.
 */
@Component({
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './explore-page.html',
  styleUrl: './explore-page.css',
})
export class ExplorePageComponent {
  private readonly service = inject(TrackService);
  readonly auth = inject(AuthService);

  readonly styles = STYLES;
  readonly styleLabels = STYLE_LABELS;
  readonly instruments = INSTRUMENTS;
  readonly instrumentLabels = INSTRUMENT_LABELS;
  readonly formatType = formatType;
  readonly formatDate = formatDate;

  // ---------- Nouveautés ----------
  readonly recent = signal<Track[]>([]);
  readonly recentLoading = signal(false);
  readonly recentError = signal('');

  // ---------- Recherche ----------
  readonly criteria = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    kind: new FormControl<TrackKind | ''>('', { nonNullable: true }),
    style: new FormControl<Style | ''>('', { nonNullable: true }),
    instrument: new FormControl<Instrument | ''>('', { nonNullable: true }),
  });
  /** Critères de la DERNIÈRE recherche lancée (utilisés par la pagination). */
  private lastCriteria: SearchCriteria = {};
  readonly results = signal<Track[]>([]);
  readonly page = signal(1);
  readonly pages = signal(1);
  readonly total = signal(0);
  readonly searching = signal(false);
  readonly searchError = signal('');
  /** Vrai dès qu'au moins un critère est rempli : change le titre de la section. */
  readonly filtered = signal(false);

  // ---------- Lecture rapide d'un fichier audio ----------
  readonly audioUrl = signal('');
  readonly playing = signal<Track | null>(null);
  readonly loadingAudioId = signal('');
  readonly audioError = signal('');

  constructor() {
    this.loadRecent();
    this.runSearch(1);
    inject(DestroyRef).onDestroy(() => this.revokeAudioUrl());
  }

  loadRecent(): void {
    this.recentLoading.set(true);
    this.recentError.set('');
    this.service.recent(6).subscribe({
      next: (tracks) => {
        this.recent.set(tracks);
        this.recentLoading.set(false);
      },
      error: (error: unknown) => {
        console.error('[Explore] Nouveautés indisponibles', error);
        this.recentLoading.set(false);
        this.recentError.set(httpErrorMessage(error, 'Impossible de charger les nouveautés'));
      },
    });
  }

  /** Bouton « Rechercher » : on mémorise les critères et on repart de la page 1. */
  search(): void {
    this.lastCriteria = this.criteria.getRawValue();
    this.runSearch(1);
  }

  /** Bouton « Effacer » : plus aucun critère. */
  reset(): void {
    this.criteria.reset();
    this.search();
  }

  go(page: number): void {
    if (page < 1 || page > this.pages()) return;
    this.runSearch(page);
  }

  private runSearch(page: number): void {
    const c = this.lastCriteria;
    this.filtered.set(!!(c.q?.trim() || c.kind || c.style || c.instrument));
    this.searching.set(true);
    this.searchError.set('');

    this.service.search(c, page, 10).subscribe({
      next: (response) => {
        this.results.set(response.items);
        this.page.set(response.page);
        this.pages.set(response.pages);
        this.total.set(response.total);
        this.searching.set(false);
      },
      error: (error: unknown) => {
        console.error('[Explore] Recherche impossible', error);
        this.searching.set(false);
        this.searchError.set(httpErrorMessage(error, 'Recherche impossible'));
      },
    });
  }

  /** Vrai si le fichier est à moi (affiché « par vous »). */
  isMine(track: Track): boolean {
    return track.ownerId === this.auth.currentUser()?.id;
  }

  play(track: Track): void {
    this.loadingAudioId.set(track.id);
    this.audioError.set('');
    this.service.file(track.id).subscribe({
      next: (blob) => {
        this.revokeAudioUrl();
        this.audioUrl.set(URL.createObjectURL(blob));
        this.playing.set(track);
        this.loadingAudioId.set('');
      },
      error: (error: unknown) => {
        console.error('[Explore] Lecture impossible', error);
        this.loadingAudioId.set('');
        this.audioError.set(httpErrorMessage(error, 'Impossible de lire ce morceau'));
      },
    });
  }

  private revokeAudioUrl(): void {
    const url = this.audioUrl();
    if (url) {
      URL.revokeObjectURL(url);
      this.audioUrl.set('');
    }
  }
}
