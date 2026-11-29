import { Routes } from '@angular/router';
import { authGuard } from './shared/guards/auth.guard';
import { LoginPageComponent } from './components/login-page/login-page';
import { ProfilePageComponent } from './components/profile-page/profile-page';
import { RegisterPageComponent } from './components/register-page/register-page';
import { TracksPageComponent } from './components/tracks-page/tracks-page';
import { TrackDetailPageComponent } from './components/track-detail-page/track-detail-page';
import { ExplorePageComponent } from './components/explore-page/explore-page';
import { FriendsPageComponent } from './components/friends-page/friends-page';
import { FeedPageComponent } from './components/feed-page/feed-page';
import { MessagesPageComponent } from './components/messages-page/messages-page';
import { MusicianPageComponent } from './components/musician-page/musician-page';

export const routes: Routes = [
  // Jam Club — Mission 3 : la page d'accueil est désormais « Explorer ».
  { path: '', pathMatch: 'full', redirectTo: 'explore' },
  { path: 'login', component: LoginPageComponent },
  { path: 'register', component: RegisterPageComponent },
  { path: 'explore', component: ExplorePageComponent, canActivate: [authGuard] },
  { path: 'profile', component: ProfilePageComponent, canActivate: [authGuard] },
  // Jam Club — Mission 4 : amis (demandes, acceptation, recherche de musiciens).
  { path: 'friends', component: FriendsPageComponent, canActivate: [authGuard] },
  // Jam Club — page profil d'un musicien, comme sur Instagram (chiffres + ses fichiers).
  { path: 'musiciens/:id', component: MusicianPageComponent, canActivate: [authGuard] },
  // Jam Club — Mission 6 : fil d'activité des amis.
  { path: 'feed', component: FeedPageComponent, canActivate: [authGuard] },
  // Jam Club — Mission 8 (bonus) : messagerie privée (liste + discussion ouverte).
  { path: 'messages', component: MessagesPageComponent, canActivate: [authGuard] },
  { path: 'messages/:userId', component: MessagesPageComponent, canActivate: [authGuard] },
  { path: 'tracks', component: TracksPageComponent, canActivate: [authGuard] },
  // Jam Club — Mission 2 : page détail d'un fichier (lecture, partition, modification).
  { path: 'tracks/:id', component: TrackDetailPageComponent, canActivate: [authGuard] },
  { path: '**', redirectTo: 'explore' },
];
