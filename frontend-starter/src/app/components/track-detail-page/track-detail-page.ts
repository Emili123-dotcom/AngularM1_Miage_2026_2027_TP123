import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { forkJoin } from 'rxjs';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MatSnackBar } from '@angular/material/snack-bar';
import {
  DESCRIPTION_MAX_LENGTH,
  Style,
  STYLE_LABELS,
  STYLES,
  TITLE_MAX_LENGTH,
  Track,
  Visibility,
  VISIBILITY_LABELS,
} from '../../shared/models/track.model';
import { Instrument, INSTRUMENT_LABELS, INSTRUMENTS } from '../../shared/models/user.model';
import { TrackService } from '../../shared/services/track.service';
import { AuthService } from '../../shared/services/auth.service';
import { FriendService } from '../../shared/services/friend.service';
import { Musician } from '../../shared/models/friend.model';
import { JamPanelComponent } from '../jam-panel/jam-panel';
import { httpErrorMessage } from '../../shared/utils/http-error-message';
import { formatDate, formatSize, formatType } from '../../shared/utils/format';

/**
 * Jam Club — Mission 2 : page détail d'un fichier musical (/tracks/:id).
 *
 * 1. GET /api/tracks/:id       → informations (titre, style, instrument…) ;
 * 2. GET /api/tracks/:id/file  → le fichier en Blob (JWT ajouté par l'intercepteur),
 *    affiché dans un <audio> ou un <iframe> (PDF) grâce à URL.createObjectURL() ;
 * 3. PUT /api/tracks/:id       → modification des informations ;
 * 4. DELETE /api/tracks/:id    → suppression, puis retour à la liste.
 * 5. Mission 5 : panneau « Partage » (auteur) → PUT / DELETE /api/tracks/:id/shares/:userId.
 */
@Component({
  imports: [ReactiveFormsModule, RouterLink, JamPanelComponent],
  templateUrl: './track-detail-page.html',
  styleUrl: './track-detail-page.css',
})
export class TrackDetailPageComponent {
  private readonly service = inject(TrackService);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly snackBar = inject(MatSnackBar);
  private readonly auth = inject(AuthService);
  private readonly friendService = inject(FriendService);

  /** Identifiant lu dans l'URL /tracks/:id. */
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  readonly styles = STYLES;
  readonly styleLabels = STYLE_LABELS;
  readonly instruments = INSTRUMENTS;
  readonly instrumentLabels = INSTRUMENT_LABELS;
  readonly descriptionMaxLength = DESCRIPTION_MAX_LENGTH;
  readonly visibilityLabels = VISIBILITY_LABELS;
  readonly formatSize = formatSize;
  readonly formatType = formatType;
  readonly formatDate = formatDate;

  readonly track = signal<Track | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');

  /** URL locale (blob:...) du fichier téléchargé, '' tant qu'il n'est pas chargé. */
  readonly fileUrl = signal('');
  readonly fileLoading = signal(false);
  readonly fileError = signal('');

  /**
   * Angular bloque par sécurité toute URL non vérifiée dans <iframe [src]>.
   * Ici l'URL a été créée par NOUS (URL.createObjectURL sur un fichier reçu de
   * notre API) : on peut donc l'autoriser explicitement.
   */
  readonly pdfUrl = computed<SafeResourceUrl | null>(() =>
    this.fileUrl() && this.track()?.kind === 'pdf'
      ? this.sanitizer.bypassSecurityTrustResourceUrl(this.fileUrl())
      : null,
  );

  /**
   * Mission 3 : je peux ouvrir le fichier PUBLIC d'un autre musicien.
   * Dans ce cas la page est en lecture seule (pas de modification ni de
   * suppression). Le backend refuse de toute façon (404) si j'essaie quand même.
   */
  readonly isOwner = computed(() => {
    const track = this.track();
    const me = this.auth.currentUser();
    return !!track && !!me && track.ownerId === me.id;
  });

  /** Mission 5 : fichier PRIVÉ d'un autre musicien que je peux voir → il me l'a partagé. */
  readonly sharedWithMe = computed(() => {
    const track = this.track();
    return !!track && !!this.auth.currentUser() && !this.isOwner() && track.visibility === 'private';
  });

  // ---------- Mission 5 : panneau « Partage » (auteur seulement) ----------
  /** Mes amis (candidats au partage). */
  readonly friends = signal<Musician[]>([]);
  /** Les amis qui ont DÉJÀ accès à ce fichier. */
  readonly shares = signal<Musician[]>([]);
  readonly sharedIds = computed(() => new Set(this.shares().map((m) => m.id)));
  readonly sharesLoading = signal(false);
  readonly sharesError = signal('');
  /** Ami en cours de partage / retrait : son bouton est bloqué. */
  readonly sharingId = signal('');
  private sharesLoaded = false;

  readonly saving = signal(false);
  readonly saveError = signal('');
  readonly deleting = signal(false);

  readonly form = new FormGroup({
    title: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(TITLE_MAX_LENGTH)],
    }),
    style: new FormControl<Style | ''>('', { nonNullable: true }),
    instrument: new FormControl<Instrument | ''>('', { nonNullable: true }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(DESCRIPTION_MAX_LENGTH)],
    }),
    visibility: new FormControl<Visibility>('private', { nonNullable: true }),
  });

  constructor() {
    this.load();
    // L'URL blob: garde le fichier en mémoire : on la libère en quittant la page.
    inject(DestroyRef).onDestroy(() => this.revokeFileUrl());

    // Mission 5 : le panneau Partage n'est chargé QUE pour l'auteur. Après un
    // F5, l'utilisateur connecté arrive un peu après le fichier : effect()
    // attend que isOwner() devienne vrai, puis charge une seule fois.
    effect(() => {
      if (this.isOwner() && !this.sharesLoaded) {
        this.sharesLoaded = true;
        untracked(() => this.loadShares());
      }
    });
  }

  /** Charge en parallèle mes amis et la liste des amis qui ont accès (forkJoin). */
  loadShares(): void {
    this.sharesLoading.set(true);
    this.sharesError.set('');
    forkJoin({ overview: this.friendService.overview(), shares: this.service.shares(this.id) }).subscribe({
      next: ({ overview, shares }) => {
        this.friends.set(overview.friends.map((entry) => entry.user));
        this.shares.set(shares);
        this.sharesLoading.set(false);
      },
      error: (error: unknown) => {
        console.error('[TrackDetail] Partages indisponibles', error);
        this.sharesLoading.set(false);
        this.sharesError.set(httpErrorMessage(error, 'Impossible de charger le partage'));
      },
    });
  }

  /** Partager avec un ami, ou ARRÊTER le partage s'il a déjà accès. */
  toggleShare(friend: Musician): void {
    if (this.sharingId()) return; // une action est déjà en cours
    const hasAccess = this.sharedIds().has(friend.id);
    this.sharingId.set(friend.id);

    const request = hasAccess ? this.service.unshare(this.id, friend.id) : this.service.share(this.id, friend.id);
    request.subscribe({
      next: (shares) => {
        this.sharingId.set('');
        this.shares.set(shares); // le serveur renvoie la nouvelle liste : elle fait foi
        this.track.update((track) => (track ? { ...track, sharedCount: shares.length } : track));
        this.snackBar.open(
          hasAccess ? `${friend.name} n’a plus accès à ce fichier.` : `Fichier partagé avec ${friend.name}.`,
          'OK',
          { duration: 3000 },
        );
      },
      error: (error: unknown) => {
        console.error('[TrackDetail] Partage impossible', error);
        this.sharingId.set('');
        this.snackBar.open(httpErrorMessage(error, 'Partage impossible'), 'OK', { duration: 5000 });
      },
    });
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');

    this.service.get(this.id).subscribe({
      next: (track) => {
        console.debug('[TrackDetail] Informations chargées', track.id);
        this.loading.set(false);
        this.track.set(track);
        this.fillForm(track);
        this.loadFile();
      },
      error: (error: unknown) => {
        console.error('[TrackDetail] Chargement impossible', error);
        this.loading.set(false);
        this.error.set(httpErrorMessage(error, 'Impossible de charger ce fichier'));
      },
    });
  }

  /** Télécharge le fichier (audio ou PDF) pour l'afficher dans la page. */
  loadFile(): void {
    this.fileLoading.set(true);
    this.fileError.set('');

    this.service.file(this.id).subscribe({
      next: (blob) => {
        this.revokeFileUrl();
        this.fileUrl.set(URL.createObjectURL(blob));
        this.fileLoading.set(false);
      },
      error: (error: unknown) => {
        console.error('[TrackDetail] Fichier indisponible', error);
        this.fileLoading.set(false);
        this.fileError.set(httpErrorMessage(error, 'Impossible de récupérer le fichier'));
      },
    });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.saveError.set('');
    const { title, style, instrument, description, visibility } = this.form.getRawValue();

    this.service
      .update(this.id, {
        title: title.trim(),
        style: style || null,
        instrument: instrument || null,
        description: description.trim(),
        visibility,
      })
      .subscribe({
        next: (track) => {
          console.debug('[TrackDetail] Informations enregistrées', track.id);
          this.saving.set(false);
          this.track.set(track);
          this.fillForm(track);
          this.snackBar.open('Informations mises à jour.', 'OK', { duration: 3000 });
        },
        error: (error: unknown) => {
          console.error('[TrackDetail] Enregistrement impossible', error);
          this.saving.set(false);
          this.saveError.set(httpErrorMessage(error, 'Impossible d’enregistrer les informations'));
        },
      });
  }

  remove(): void {
    const track = this.track();
    if (!track || this.deleting()) return;
    if (!confirm(`Supprimer « ${track.title} » ?`)) return;

    this.deleting.set(true);
    this.service.remove(track.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.snackBar.open(`« ${track.title} » a été supprimé.`, 'OK', { duration: 3000 });
        void this.router.navigateByUrl('/tracks');
      },
      error: (error: unknown) => {
        console.error('[TrackDetail] Suppression impossible', error);
        this.deleting.set(false);
        this.snackBar.open(httpErrorMessage(error, 'Suppression impossible'), 'OK', { duration: 5000 });
      },
    });
  }

  private fillForm(track: Track): void {
    this.form.setValue({
      title: track.title,
      style: track.style ?? '',
      instrument: track.instrument ?? '',
      description: track.description ?? '',
      visibility: track.visibility ?? 'private',
    });
    this.form.markAsPristine();
  }

  private revokeFileUrl(): void {
    const url = this.fileUrl();
    if (url) {
      URL.revokeObjectURL(url);
      this.fileUrl.set('');
    }
  }
}
