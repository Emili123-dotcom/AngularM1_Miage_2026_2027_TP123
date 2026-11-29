import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../shared/services/auth.service';
import { httpErrorMessage } from '../../shared/utils/http-error-message';
import { Instrument, INSTRUMENT_LABELS, INSTRUMENTS, User } from '../../shared/models/user.model';

/** Mêmes limites que le backend : on prévient l'utilisateur AVANT l'envoi. */
export const BIO_MAX_LENGTH = 300;
export const AVATAR_MAX_SIZE = 5 * 1024 * 1024; // 5 Mo
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/**
 * Page « Mon profil » de Jam Club (Mission 1 : profil du musicien).
 *
 * - À l'ouverture : GET /api/users/me (le JWT est ajouté par l'intercepteur).
 * - « Enregistrer » : PUT /api/users/me { name, instrument, bio }.
 * - « Changer la photo » : POST /api/users/me/avatar (multipart, champ « avatar »).
 *
 * Le template lit auth.currentUser() : quand ce Signal change (après un
 * enregistrement ou un upload), l'affichage se met à jour tout seul, ici ET
 * dans l'en-tête de l'application.
 */
@Component({
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.css',
})
export class ProfilePageComponent {
  readonly auth = inject(AuthService);

  /** Exposés au template pour construire la liste déroulante. */
  readonly instruments = INSTRUMENTS;
  readonly instrumentLabels = INSTRUMENT_LABELS;
  readonly bioMaxLength = BIO_MAX_LENGTH;

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly uploadingAvatar = signal(false);
  readonly error = signal('');
  readonly success = signal('');

  /** Initiales affichées quand le musicien n'a pas encore de photo (« Emili Merahi » → « EM »). */
  readonly initials = computed(() =>
    (this.auth.currentUser()?.name ?? '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join(''),
  );

  readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2)],
    }),
    // '' = « non précisé » dans la liste déroulante ; converti en null pour l'API.
    instrument: new FormControl<Instrument | ''>('', { nonNullable: true }),
    bio: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(BIO_MAX_LENGTH)],
    }),
  });

  constructor() {
    // Le profil est chargé automatiquement dès qu'on ouvre la page.
    this.load();
  }

  /** Libellé lisible d'un instrument (ou texte par défaut). */
  instrumentLabel(instrument: Instrument | null): string {
    return instrument ? INSTRUMENT_LABELS[instrument] : 'Instrument non précisé';
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');

    this.auth.profile().subscribe({
      next: (user) => {
        console.debug('[ProfilePage] Profil chargé', user.id);
        this.loading.set(false);
        this.fillForm(user);
      },
      error: (error: unknown) => {
        console.error('[ProfilePage] Chargement impossible', error);
        this.loading.set(false);
        this.error.set(httpErrorMessage(error, 'Impossible de charger le profil'));
      },
    });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.success.set('');

    const { name, instrument, bio } = this.form.getRawValue();

    this.auth
      .update({ name: name.trim(), instrument: instrument || null, bio: bio.trim() })
      .subscribe({
        next: (user) => {
          console.debug('[ProfilePage] Profil enregistré', user.id);
          this.saving.set(false);
          this.success.set('Profil mis à jour.');
          this.fillForm(user);
        },
        error: (error: unknown) => {
          console.error('[ProfilePage] Enregistrement impossible', error);
          this.saving.set(false);
          this.error.set(httpErrorMessage(error, 'Impossible d’enregistrer le profil'));
        },
      });
  }

  /**
   * Appelé quand l'utilisateur choisit une image dans <input type="file">.
   * On vérifie le type et la taille côté navigateur pour donner un message
   * immédiat ; le backend refait de toute façon les mêmes vérifications.
   */
  onAvatarSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // On vide le champ : choisir deux fois le même fichier relancera bien l'événement.
    input.value = '';
    if (!file || this.uploadingAvatar()) return;

    this.error.set('');
    this.success.set('');

    if (!AVATAR_TYPES.includes(file.type)) {
      this.error.set('Format d’image non accepté (JPG, PNG, WEBP ou GIF).');
      return;
    }
    if (file.size > AVATAR_MAX_SIZE) {
      this.error.set('Image trop lourde (5 Mo maximum).');
      return;
    }

    this.uploadingAvatar.set(true);
    this.auth.uploadAvatar(file).subscribe({
      next: (user) => {
        console.debug('[ProfilePage] Photo mise à jour', user.id);
        this.uploadingAvatar.set(false);
        this.success.set('Photo de profil mise à jour.');
      },
      error: (error: unknown) => {
        console.error('[ProfilePage] Envoi de la photo impossible', error);
        this.uploadingAvatar.set(false);
        this.error.set(httpErrorMessage(error, 'Impossible d’envoyer la photo'));
      },
    });
  }

  /** Recopie le profil reçu de l'API dans le formulaire, puis le marque « non modifié ». */
  private fillForm(user: User): void {
    this.form.setValue({
      name: user.name,
      instrument: user.instrument ?? '',
      bio: user.bio ?? '',
    });
    this.form.markAsPristine();
  }
}
