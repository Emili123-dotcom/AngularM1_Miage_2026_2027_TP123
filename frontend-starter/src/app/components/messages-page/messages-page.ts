import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { interval } from 'rxjs';
import { Chat, ConversationSummary, MESSAGE_MAX_LENGTH } from '../../shared/models/message.model';
import { Musician } from '../../shared/models/friend.model';
import { MessageService } from '../../shared/services/message.service';
import { FriendService } from '../../shared/services/friend.service';
import { httpErrorMessage } from '../../shared/utils/http-error-message';
import { timeAgo } from '../../shared/utils/format';

/** Intervalle du « polling » : on demande les nouveaux messages toutes les 5 secondes. */
export const POLL_MS = 5000;

/**
 * Jam Club — Mission 8 (bonus) : page « Messages » (/messages et /messages/:userId).
 *
 * À gauche : mes discussions (dernier message, non lus) + « Nouvelle discussion »
 * avec un ami. À droite : la discussion ouverte, en bulles, et la zone d'écriture
 * (Entrée = envoyer, Maj+Entrée = retour à la ligne).
 *
 * Toutes les 5 s, la page demande au serveur les messages plus récents que le
 * dernier affiché (`?after=`) : les messages de l'ami apparaissent sans recharger.
 */
@Component({
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './messages-page.html',
  styleUrl: './messages-page.css',
})
export class MessagesPageComponent {
  private readonly service = inject(MessageService);
  private readonly friendService = inject(FriendService);
  private readonly router = inject(Router);

  readonly ago = timeAgo;
  readonly maxLength = MESSAGE_MAX_LENGTH;

  // ---------- Liste des discussions ----------
  readonly conversations = signal<ConversationSummary[]>([]);
  readonly listError = signal('');
  /** Mes amis, pour démarrer une nouvelle discussion. */
  readonly friends = signal<Musician[]>([]);
  /** Amis avec qui je n'ai pas encore de discussion. */
  readonly newContacts = computed(() => {
    const existing = new Set(this.conversations().map((c) => c.other.id));
    return this.friends().filter((f) => !existing.has(f.id));
  });

  // ---------- Discussion ouverte ----------
  /** Identifiant du correspondant (lu dans l'URL), '' si aucune discussion n'est ouverte. */
  readonly activeId = signal('');
  readonly chat = signal<Chat | null>(null);
  readonly chatLoading = signal(false);
  readonly chatError = signal('');
  readonly sending = signal(false);
  readonly sendError = signal('');
  readonly form = new FormGroup({
    text: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(MESSAGE_MAX_LENGTH)],
    }),
  });
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  constructor() {
    this.loadConversations();
    this.friendService.overview().subscribe({
      next: (overview) => this.friends.set(overview.friends.map((entry) => entry.user)),
      error: (error: unknown) => console.warn('[Messages] Amis indisponibles', error),
    });

    // /messages/:userId → on ouvre la discussion. Le composant est RÉUTILISÉ quand
    // on passe d'une discussion à l'autre : on écoute donc les changements d'URL.
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => this.open(params.get('userId') ?? ''));

    // Polling : nouveaux messages de la discussion ouverte + mise à jour de la liste.
    interval(POLL_MS)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.poll());
  }

  loadConversations(): void {
    this.service.conversations().subscribe({
      next: (list) => {
        this.conversations.set(list);
        this.listError.set('');
      },
      error: (error: unknown) => {
        console.error('[Messages] Discussions indisponibles', error);
        this.listError.set(httpErrorMessage(error, 'Impossible de charger vos discussions'));
      },
    });
  }

  /** Ouvre la discussion avec un musicien (ou aucune si userId est vide). */
  open(userId: string): void {
    this.activeId.set(userId);
    this.chat.set(null);
    this.chatError.set('');
    this.sendError.set('');
    this.form.reset();
    if (!userId) return;

    this.chatLoading.set(true);
    this.service.chat(userId).subscribe({
      next: (chat) => {
        this.chat.set(chat);
        this.chatLoading.set(false);
        this.markRead();
        this.scrollToBottom();
      },
      error: (error: unknown) => {
        console.error('[Messages] Discussion indisponible', error);
        this.chatLoading.set(false);
        this.chatError.set(httpErrorMessage(error, 'Impossible d’ouvrir cette discussion'));
      },
    });
  }

  /** « Nouvelle discussion » : on navigue vers /messages/:id (l'URL ouvre la discussion). */
  startWith(event: Event): void {
    const select = event.target as HTMLSelectElement;
    if (select.value) void this.router.navigate(['/messages', select.value]);
    select.value = '';
  }

  send(): void {
    const userId = this.activeId();
    const text = this.form.controls.text.value.trim();
    if (!userId || !text || this.sending() || this.form.invalid || !this.chat()?.canSend) return;

    this.sending.set(true);
    this.sendError.set('');
    this.service.send(userId, text).subscribe({
      next: (message) => {
        this.sending.set(false);
        this.form.reset();
        this.chat.update((chat) => (chat ? { ...chat, messages: [...chat.messages, message] } : chat));
        this.scrollToBottom();
        this.loadConversations(); // la discussion remonte en haut de la liste
      },
      error: (error: unknown) => {
        console.error('[Messages] Envoi impossible', error);
        this.sending.set(false);
        this.sendError.set(httpErrorMessage(error, 'Message non envoyé'));
      },
    });
  }

  /** Entrée = envoyer ; Maj+Entrée = retour à la ligne (comme dans les messageries). */
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  /** Toutes les 5 s : messages plus récents que le dernier affiché, et liste à jour. */
  poll(): void {
    this.loadConversations();
    const chat = this.chat();
    const userId = this.activeId();
    if (!chat || !userId) return;

    const last = chat.messages.at(-1)?.createdAt;
    this.service.chat(userId, last).subscribe({
      next: (fresh) => {
        // On ignore les messages déjà affichés (sécurité si deux réponses se croisent).
        const known = new Set(this.chat()?.messages.map((m) => m.id));
        const added = fresh.messages.filter((m) => !known.has(m.id));
        this.chat.update((current) =>
          current ? { ...current, canSend: fresh.canSend, messages: [...current.messages, ...added] } : current,
        );
        if (added.some((m) => !m.mine)) {
          this.markRead();
          this.scrollToBottom();
        }
      },
      error: (error: unknown) => console.warn('[Messages] Polling impossible', error),
    });
  }

  private markRead(): void {
    const userId = this.activeId();
    if (!userId) return;
    this.service.markRead(userId).subscribe({
      next: () => {
        // La discussion n'a plus de non lus, et la pastille de l'en-tête se met à jour.
        this.conversations.update((list) => list.map((c) => (c.other.id === userId ? { ...c, unread: 0 } : c)));
        this.service.refreshUnread();
      },
      error: (error: unknown) => console.warn('[Messages] Lecture non enregistrée', error),
    });
  }

  /** Fait défiler la discussion jusqu'au dernier message (après l'affichage). */
  private scrollToBottom(): void {
    setTimeout(() => {
      const element = this.scroller()?.nativeElement;
      if (element) element.scrollTop = element.scrollHeight;
    });
  }
}
