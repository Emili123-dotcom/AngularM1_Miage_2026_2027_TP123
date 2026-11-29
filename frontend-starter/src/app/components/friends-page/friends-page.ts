import { Component, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Observable } from 'rxjs';
import { FriendEntry, FriendsOverview, Musician, MusicianResult } from '../../shared/models/friend.model';
import { Instrument, INSTRUMENT_LABELS } from '../../shared/models/user.model';
import { FriendService } from '../../shared/services/friend.service';
import { httpErrorMessage } from '../../shared/utils/http-error-message';
import { formatDate } from '../../shared/utils/format';

/** Les trois onglets de la page. */
export type FriendsTab = 'friends' | 'requests' | 'find';

/**
 * Jam Club — Mission 4 : page « Mon groupe » (/friends).
 *
 * - Onglet « Mes amis »        : liste des amis, bouton « Retirer » ;
 * - Onglet « Demandes »        : demandes reçues (Accepter / Refuser)
 *                                et envoyées (Annuler) ;
 * - Onglet « Trouver »         : recherche de musiciens par nom, avec le
 *                                bon bouton selon la relation actuelle.
 *
 * Après chaque action, la liste est RECHARGÉE depuis le serveur : c'est lui
 * qui fait foi (pas de calcul « à la main » qui pourrait se tromper).
 */
@Component({
  // NgTemplateOutlet : réutilise le petit modèle « identité d'un musicien » dans les 3 onglets.
  imports: [ReactiveFormsModule, NgTemplateOutlet, RouterLink],
  templateUrl: './friends-page.html',
  styleUrl: './friends-page.css',
})
export class FriendsPageComponent {
  private readonly service = inject(FriendService);
  private readonly snackBar = inject(MatSnackBar);

  readonly formatDate = formatDate;

  readonly tab = signal<FriendsTab>('friends');

  // ---------- Amis et demandes ----------
  readonly overview = signal<FriendsOverview>({ friends: [], incoming: [], outgoing: [] });
  readonly loading = signal(false);
  readonly error = signal('');
  /** Identifiant de la relation (ou du musicien) en cours de traitement : son bouton est bloqué. */
  readonly busyId = signal('');

  // ---------- Recherche de musiciens ----------
  readonly query = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(50)] });
  /**
   * Le formulaire DOIT être relié à un FormGroup ([formGroup]) : c'est cette
   * directive qui intercepte l'envoi (ngSubmit) et empêche le navigateur de
   * recharger toute la page (bug trouvé pendant les tests dans le navigateur).
   */
  readonly searchForm = new FormGroup({ q: this.query });
  readonly results = signal<MusicianResult[]>([]);
  readonly searching = signal(false);
  readonly searchError = signal('');
  readonly searched = signal(false);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.service.overview().subscribe({
      next: (overview) => {
        this.overview.set(overview);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        console.error('[Friends] Chargement impossible', error);
        this.loading.set(false);
        this.error.set(httpErrorMessage(error, 'Impossible de charger vos amis'));
      },
    });
  }

  /** Recherche de musiciens (bouton « Chercher »). Une recherche vide liste tout le monde. */
  search(): void {
    if (this.query.invalid) return;
    this.searching.set(true);
    this.searchError.set('');
    this.service.searchMusicians(this.query.value).subscribe({
      next: (results) => {
        this.results.set(results);
        this.searching.set(false);
        this.searched.set(true);
      },
      error: (error: unknown) => {
        console.error('[Friends] Recherche impossible', error);
        this.searching.set(false);
        this.searchError.set(httpErrorMessage(error, 'Recherche impossible'));
      },
    });
  }

  // =====================================================================
  // Actions
  // =====================================================================

  /** « Ajouter » depuis la recherche. */
  add(musician: MusicianResult): void {
    this.run(musician.id, this.service.sendRequest(musician.id), (result) =>
      result.relation === 'friends'
        ? `Vous êtes maintenant amis avec ${musician.name} !` // il m'avait déjà envoyé une demande
        : `Demande envoyée à ${musician.name}.`,
    );
  }

  accept(entry: FriendEntry): void {
    this.run(entry.id, this.service.accept(entry.id), () => `Vous êtes maintenant amis avec ${entry.user.name} !`);
  }

  decline(entry: FriendEntry): void {
    this.run(entry.id, this.service.cancelOrDecline(entry.id), () => `Demande de ${entry.user.name} refusée.`);
  }

  cancel(entry: FriendEntry): void {
    this.run(entry.id, this.service.cancelOrDecline(entry.id), () => `Demande à ${entry.user.name} annulée.`);
  }

  /** Version « recherche » : la demande est identifiée par friendshipId. */
  acceptFromSearch(musician: MusicianResult): void {
    if (!musician.friendshipId) return;
    this.accept({ id: musician.friendshipId, user: musician, since: null });
  }

  cancelFromSearch(musician: MusicianResult): void {
    if (!musician.friendshipId) return;
    this.cancel({ id: musician.friendshipId, user: musician, since: null });
  }

  removeFriend(friend: Musician): void {
    if (!confirm(`Retirer ${friend.name} de vos amis ?`)) return;
    this.run(friend.id, this.service.removeFriend(friend.id), () => `${friend.name} a été retiré de vos amis.`);
  }

  /**
   * Lance une action, bloque son bouton pendant la requête, affiche un message,
   * puis recharge les amis (et la recherche si elle est affichée).
   */
  private run<T>(busyId: string, request: Observable<T>, message: (result: T) => string): void {
    if (this.busyId()) return; // une action est déjà en cours
    this.busyId.set(busyId);
    request.subscribe({
      next: (result) => {
        this.busyId.set('');
        this.snackBar.open(message(result), 'OK', { duration: 3000 });
        this.refreshAll();
      },
      error: (error: unknown) => {
        console.error('[Friends] Action impossible', error);
        this.busyId.set('');
        this.snackBar.open(httpErrorMessage(error, 'Action impossible'), 'OK', { duration: 5000 });
        this.refreshAll(); // l'état a peut-être changé ailleurs (autre onglet, autre musicien)
      },
    });
  }

  private refreshAll(): void {
    this.load();
    if (this.searched()) this.search();
  }

  /** Libellé lisible de l'instrument (« 🎹 Piano »). */
  instrumentLabel(instrument: Instrument | null): string {
    return instrument ? INSTRUMENT_LABELS[instrument] : 'Instrument non précisé';
  }

  /** Initiale affichée quand un musicien n'a pas de photo. */
  initial(name: string): string {
    return name.charAt(0).toUpperCase();
  }
}
