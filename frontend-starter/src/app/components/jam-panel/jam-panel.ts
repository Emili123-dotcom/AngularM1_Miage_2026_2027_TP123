import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  OnInit,
  signal,
  viewChildren,
} from '@angular/core';
import { HttpEventType } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Track, TITLE_MAX_LENGTH, Visibility } from '../../shared/models/track.model';
import { TrackService } from '../../shared/services/track.service';
import { AuthService } from '../../shared/services/auth.service';
import { httpErrorMessage } from '../../shared/utils/http-error-message';
import { timeAgo } from '../../shared/utils/format';

/** Formats acceptés pour une réponse : de l'AUDIO seulement (on joue par-dessus). */
export const REPLY_TYPES = ['audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/x-m4a'];
const MAX_FILE_SIZE = 25 * 1024 * 1024;

/** Identifiant spécial du morceau d'origine dans le mix. */
export const ROOT = 'root';

/**
 * Jam Club — Mission 7 : « Réponds à mon riff » + « Jouer ensemble ».
 *
 * Composant affiché sous un morceau AUDIO dans la page détail :
 *  1. liste les réponses (GET /api/tracks/:id/replies) ;
 *  2. permet de répondre avec SON enregistrement (POST /api/tracks avec replyTo) ;
 *  3. lance la lecture SYNCHRONISÉE du morceau et des réponses cochées :
 *     tous les <audio> repartent de 0 et démarrent en même temps → on entend
 *     le groove + la basse + la guitare… comme un groupe.
 *
 * Composant séparé : la page détail reste lisible, et ce composant se teste seul.
 */
@Component({
  selector: 'app-jam-panel',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './jam-panel.html',
  styleUrl: './jam-panel.css',
})
export class JamPanelComponent implements OnInit {
  private readonly service = inject(TrackService);
  private readonly auth = inject(AuthService);
  private readonly snackBar = inject(MatSnackBar);

  /** Entrées données par la page détail (signal inputs d'Angular). */
  readonly trackId = input.required<string>();
  readonly rootUrl = input.required<string>();
  readonly rootTitle = input<string>('Morceau d’origine');
  readonly rootOwnerName = input<string>('l’auteur');
  /** Vrai si le morceau d'origine est le mien (le texte « Moi et … » n'a alors pas de sens). */
  readonly mine = input<boolean>(false);

  readonly root = ROOT;
  readonly ago = timeAgo;

  // ---------- Réponses ----------
  readonly replies = signal<Track[]>([]);
  /** URL blob: de chaque réponse (chargée avec le JWT). */
  readonly urls = signal<Record<string, string>>({});
  readonly loading = signal(false);
  readonly error = signal('');

  // ---------- Mix (lecture synchronisée) ----------
  /** Pistes cochées « dans le mix ». Le morceau d'origine est coché par défaut. */
  readonly selected = signal<Set<string>>(new Set([ROOT]));
  readonly playingTogether = signal(false);
  readonly mixCount = computed(() => this.selected().size);
  /** Tous les <audio #mix> du composant (morceau + réponses). */
  private readonly audios = viewChildren<ElementRef<HTMLAudioElement>>('mix');

  // ---------- Formulaire « Répondre » ----------
  readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(TITLE_MAX_LENGTH)] }),
    visibility: new FormControl<Visibility>('private', { nonNullable: true }),
  });
  readonly file = signal<File | null>(null);
  readonly uploading = signal(false);
  readonly progress = signal(0);
  readonly uploadError = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revokeAll());
  }

  /** Les inputs (trackId…) ne sont pas encore connus dans le constructeur : on charge ici. */
  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.service.replies(this.trackId()).subscribe({
      next: (replies) => {
        this.replies.set(replies);
        this.loading.set(false);
        this.loadUrls(replies);
      },
      error: (error: unknown) => {
        console.error('[Jam] Réponses indisponibles', error);
        this.loading.set(false);
        this.error.set(httpErrorMessage(error, 'Impossible de charger les réponses'));
      },
    });
  }

  /** Télécharge en parallèle (forkJoin) les fichiers des réponses pas encore chargées. */
  private loadUrls(replies: Track[]): void {
    const missing = replies.filter((reply) => !this.urls()[reply.id]);
    if (missing.length === 0) return;
    const requests = Object.fromEntries(missing.map((reply) => [reply.id, this.service.file(reply.id)]));
    forkJoin(requests).subscribe({
      next: (blobs) => {
        const next = { ...this.urls() };
        for (const [id, blob] of Object.entries(blobs)) next[id] = URL.createObjectURL(blob as Blob);
        this.urls.set(next);
      },
      error: (error: unknown) => {
        console.error('[Jam] Fichiers des réponses indisponibles', error);
        this.error.set(httpErrorMessage(error, 'Impossible de charger une réponse'));
      },
    });
  }

  /** Nom affiché de l'auteur d'une réponse (« Vous » si c'est moi). */
  author(reply: Track): string {
    return reply.ownerId === this.auth.currentUser()?.id ? 'Vous' : (reply.owner?.name ?? 'Un musicien');
  }

  // =====================================================================
  // Mix : lecture synchronisée
  // =====================================================================

  toggle(id: string): void {
    const next = new Set(this.selected());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.selected.set(next);
  }

  /**
   * « Jouer ensemble » : on met TOUTES les pistes cochées à 0, puis on les
   * démarre ensemble. Les pistes non cochées sont arrêtées.
   */
  async playTogether(): Promise<void> {
    const chosen = this.audios().filter((ref) => this.selected().has(ref.nativeElement.dataset['id'] ?? ''));
    if (chosen.length === 0) return;
    this.stopAll();
    for (const ref of chosen) ref.nativeElement.currentTime = 0;
    try {
      await Promise.all(chosen.map((ref) => ref.nativeElement.play()));
      this.playingTogether.set(true);
    } catch (error) {
      console.error('[Jam] Lecture impossible', error);
      this.snackBar.open('Le navigateur a refusé de lancer la lecture.', 'OK', { duration: 4000 });
    }
  }

  stopAll(): void {
    for (const ref of this.audios()) ref.nativeElement.pause();
    this.playingTogether.set(false);
  }

  // =====================================================================
  // Répondre avec mon enregistrement
  // =====================================================================

  choose(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.uploadError.set('');
    if (file && !REPLY_TYPES.includes(file.type)) {
      this.uploadError.set('Une réponse doit être un enregistrement audio (MP3, WAV, OGG ou M4A).');
    } else if (file && file.size > MAX_FILE_SIZE) {
      this.uploadError.set('Fichier trop volumineux (25 Mo maximum).');
    }
    this.file.set(file);
  }

  submit(input: HTMLInputElement): void {
    const file = this.file();
    if (!file || this.uploading() || this.uploadError() || this.form.invalid) return;

    const { title, visibility } = this.form.getRawValue();
    this.uploading.set(true);
    this.progress.set(0);
    this.form.disable();

    this.service
      .upload(file, { title: title.trim() || file.name, visibility }, this.trackId())
      .subscribe({
        next: (event) => {
          if (event.type === HttpEventType.UploadProgress) {
            this.progress.set(Math.round((100 * event.loaded) / (event.total ?? file.size)));
          } else if (event.type === HttpEventType.Response) {
            this.uploading.set(false);
            this.form.enable();
            this.form.reset();
            this.file.set(null);
            input.value = '';
            this.snackBar.open('Votre réponse a été ajoutée ! 🎶', 'OK', { duration: 3000 });
            this.load();
          }
        },
        error: (error: unknown) => {
          console.error('[Jam] Réponse impossible', error);
          this.uploading.set(false);
          this.form.enable();
          this.uploadError.set(httpErrorMessage(error, 'Envoi de la réponse impossible'));
        },
      });
  }

  private revokeAll(): void {
    for (const url of Object.values(this.urls())) URL.revokeObjectURL(url);
  }
}
