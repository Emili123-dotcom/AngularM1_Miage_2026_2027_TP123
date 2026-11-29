import { Component, effect, inject, untracked } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../shared/services/auth.service';
import { FriendService } from '../../shared/services/friend.service';
import { MessageService } from '../../shared/services/message.service';
import { ActivityService, UNSEEN_SCAN_LIMIT } from '../../shared/services/activity.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';

/** Composant racine : en-tête, navigation et zone d'affichage des pages (router-outlet). */
@Component({
  selector: 'app-root',
  // RouterLinkActive ajoute la classe « active » au lien de la page affichée.
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class AppComponent {
  readonly auth = inject(AuthService);
  readonly friends = inject(FriendService);
  readonly messages = inject(MessageService);
  readonly activity = inject(ActivityService);
  readonly unseenMax = UNSEEN_SCAN_LIMIT;

  constructor() {
    // Après un F5 : le token est relu depuis le localStorage, mais currentUser
    // repart à null. On recharge donc le profil pour réafficher le nom.
    if (this.auth.token() && !this.auth.currentUser()) {
      this.auth.profile().subscribe({
        next: (user) => console.debug('[App] Session restaurée', user.id),
        error: (error) => console.error('[App] Session non restaurée', error),
      });
    }

    // Mission 4 : à chaque changement d'utilisateur (connexion, F5, déconnexion),
    // on met à jour la pastille « demandes d'ami en attente » de l'en-tête.
    // effect() se relance automatiquement quand l'id du musicien connecté change ;
    // untracked() évite que la requête elle-même crée une nouvelle dépendance.
    effect(() => {
      const userId = this.auth.currentUser()?.id;
      untracked(() => {
        if (userId) {
          this.friends.refreshCount();
          this.messages.refreshUnread(); // Mission 8 : pastille des messages non lus
          this.activity.refreshUnseen(userId); // pastille des nouveautés du fil d'activité
        } else {
          this.friends.incomingCount.set(0);
          this.messages.unreadCount.set(0);
          this.activity.unseenCount.set(0);
        }
      });
    });

    // Mission 8 : toutes les 30 s, on vérifie s'il y a de nouveaux messages
    // (pastille « Messages ») et de nouvelles activités (pastille « Activité »),
    // même quand on est sur une autre page.
    interval(30_000)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        const userId = this.auth.currentUser()?.id;
        if (!userId) return;
        this.messages.refreshUnread();
        this.activity.refreshUnseen(userId);
      });
  }

  logout(): void {
    this.auth.logout();
  }
}
