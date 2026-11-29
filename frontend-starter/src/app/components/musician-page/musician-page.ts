import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { MusicianProfile } from '../../shared/models/friend.model';
import { STYLE_LABELS, Style, Track, VISIBILITY_LABELS } from '../../shared/models/track.model';
import { INSTRUMENT_LABELS, Instrument } from '../../shared/models/user.model';
import { FriendService } from '../../shared/services/friend.service';
import { httpErrorMessage } from '../../shared/utils/http-error-message';
import { timeAgo } from '../../shared/utils/format';

/**
 * Jam Club — page profil d'un musicien (/musiciens/:id), comme sur Instagram :
 *   - sa photo, son nom, son instrument et sa bio (jamais son email) ;
 *   - ses chiffres : amis, morceaux, partitions, jams ;
 *   - le bon bouton selon notre relation (+ Ajouter, Accepter, Écrire…) ;
 *   - SES fichiers, mais seulement ceux que j'ai le droit de voir.
 * C'est le SERVEUR qui choisit ces fichiers (même règle que partout).
 */
@Component({
  imports: [RouterLink],
  templateUrl: './musician-page.html',
  styleUrl: './musician-page.css',
})
export class MusicianPageComponent {
  private readonly friends = inject(FriendService);

  readonly visibilityLabels = VISIBILITY_LABELS;

  readonly profile = signal<MusicianProfile | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  /** Vrai pendant une action (ajout, acceptation…) : bloque le double clic. */
  readonly busy = signal(false);

  private userId = '';

  constructor() {
    // La page est RÉUTILISÉE quand on passe d'un profil à un autre
    // (ex. depuis le fil d'activité) : on écoute donc l'identifiant dans l'URL.
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.userId = params.get('id') ?? '';
        this.load();
      });
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.friends.profile(this.userId).subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        console.error('[Musicien] Profil impossible à charger', error);
        this.profile.set(null);
        this.loading.set(false);
        this.error.set(httpErrorMessage(error, 'Impossible de charger ce profil'));
      },
    });
  }

  /** « + Ajouter » : envoie une demande d'ami. */
  add(): void {
    this.act(this.friends.sendRequest(this.userId));
  }

  /** « Accepter » : accepte la demande qu'il m'a envoyée. */
  accept(): void {
    const id = this.profile()?.friendshipId;
    if (id) this.act(this.friends.accept(id));
  }

  /** « Annuler » : annule la demande que je lui ai envoyée. */
  cancel(): void {
    const id = this.profile()?.friendshipId;
    if (id) this.act(this.friends.cancelOrDecline(id));
  }

  /** Lance une action d'amitié, puis recharge le profil (le serveur fait foi). */
  private act(request: Observable<unknown>): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.friends.refreshCount(); // la pastille « Amis » de l'en-tête
        this.load();
      },
      error: (error: unknown) => {
        console.error('[Musicien] Action impossible', error);
        this.busy.set(false);
        this.error.set(httpErrorMessage(error, 'Action impossible'));
        this.load();
      },
    });
  }

  instrumentLabel(instrument: Instrument | null): string {
    return instrument ? INSTRUMENT_LABELS[instrument] : 'Instrument non précisé';
  }

  styleLabel(style: Style | null): string {
    return style ? STYLE_LABELS[style] : '';
  }

  initial(name: string): string {
    return name.charAt(0).toUpperCase();
  }

  /**
   * Sur le profil de QUELQU'UN D'AUTRE, un fichier privé n'apparaît que s'il
   * est partagé avec moi (le serveur cache les autres) : on le dit clairement,
   * pour ne pas afficher « Privé » sur un fichier que je peux pourtant ouvrir.
   */
  visibilityLabel(file: Track, myProfile: boolean): string {
    if (file.visibility === 'private' && !myProfile) return '🔒 Privé · partagé avec vous';
    return this.visibilityLabels[file.visibility];
  }

  icon(file: Track): string {
    if (file.replyTo) return '💬';
    return file.kind === 'pdf' ? '📄' : '🎵';
  }

  ago(iso: string): string {
    return timeAgo(iso);
  }

  /** « 1 morceau » / « 3 morceaux » : le mot s'accorde avec le chiffre. */
  word(count: number, one: string, many: string): string {
    return count > 1 ? many : one;
  }
}
