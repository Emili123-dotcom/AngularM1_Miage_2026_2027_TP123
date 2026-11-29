import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MusicianProfile } from '../../shared/models/friend.model';
import { Track } from '../../shared/models/track.model';
import { MusicianPageComponent } from './musician-page';

/*
 * Jam Club — page profil d'un musicien (/musiciens/:id).
 * À l'ouverture : GET /api/users/:id/profile. Le serveur choisit les fichiers
 * visibles ; la page affiche les chiffres, la bio, le bon bouton et les fichiers.
 */

const karim = { id: 'u2', name: 'Karim Test', instrument: 'bass' as const, bio: 'Bassiste funk', avatarUrl: null };

function track(id: string, title: string, extra: Partial<Track> = {}): Track {
  return {
    id, ownerId: 'u2', title, originalName: `${id}.wav`, mimeType: 'audio/wav', size: 1000,
    kind: 'audio', style: 'funk', instrument: 'bass', description: '', visibility: 'public',
    sharedCount: 0, replyTo: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    ...extra,
  };
}

function profile(extra: Partial<MusicianProfile> = {}): MusicianProfile {
  return {
    musician: karim,
    relation: 'none',
    friendshipId: null,
    stats: { friends: 2, tracks: 5, scores: 1, jams: 1 },
    files: [track('t1', 'Ligne de basse funk'), track('t2', 'Walking bass', { kind: 'pdf', mimeType: 'application/pdf' })],
    ...extra,
  };
}

describe('MusicianPageComponent', () => {
  let http: HttpTestingController;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(() => {
    params = new BehaviorSubject(convertToParamMap({ id: 'u2' }));
    TestBed.configureTestingModule({
      imports: [MusicianPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function open(body: MusicianProfile = profile()) {
    const fixture = TestBed.createComponent(MusicianPageComponent);
    http.expectOne('/api/users/u2/profile').flush(body);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('affiche le nom, la bio et les chiffres accordés (1 partition, 5 morceaux)', () => {
    const { el } = open();
    expect(el.querySelector('h1')?.textContent).toContain('Karim Test');
    expect(el.querySelector('.bio')?.textContent).toContain('Bassiste funk');
    const stats = [...el.querySelectorAll('.stats li')].map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(stats).toEqual(['2 amis', '5 morceaux', '1 partition', '1 jam']);
  });

  it('liste ses fichiers avec un lien vers chacun', () => {
    const { el } = open();
    const links = [...el.querySelectorAll('.files a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/tracks/t1', '/tracks/t2']);
    expect(el.querySelector('.files')?.textContent).toContain('📄');
  });

  it('un fichier privé visible sur le profil d’un autre est marqué « partagé avec vous »', () => {
    const shared = track('t3', 'Ma reprise', { visibility: 'private' });
    const other = open(profile({ relation: 'friends', files: [shared] }));
    expect(other.el.querySelector('.files small')?.textContent).toContain('🔒 Privé · partagé avec vous');
  });

  it('le profil d’un autre n’affiche pas le bandeau « tel que le voient les autres »', () => {
    const { el } = open();
    expect(el.querySelector('.self-note')).toBeNull();
  });

  it('« + Ajouter » envoie la demande d’ami, puis recharge le profil', () => {
    const { fixture, el } = open();
    (el.querySelector('.actions button') as HTMLButtonElement).click();
    const req = http.expectOne('/api/friends/requests');
    expect(req.request.body).toEqual({ userId: 'u2' });
    req.flush({ id: 'f1', relation: 'outgoing', user: karim }, { status: 201, statusText: 'Created' });
    http.expectOne('/api/friends'); // la pastille « Amis » de l'en-tête se met à jour
    http.expectOne('/api/users/u2/profile').flush(profile({ relation: 'outgoing', friendshipId: 'f1' }));
    fixture.detectChanges();
    expect(el.querySelector('.actions')?.textContent).toContain('Demande envoyée');
  });

  it('un ami : « ✓ Amis » et un lien « Écrire » vers la discussion', () => {
    const { el } = open(profile({ relation: 'friends', friendshipId: 'f1' }));
    expect(el.querySelector('.actions')?.textContent).toContain('✓ Amis');
    expect(el.querySelector('.actions a')?.getAttribute('href')).toBe('/messages/u2');
  });

  it('mon propre profil : « tel que le voient les autres », « Mes fichiers publics », lien vers Mes pistes', () => {
    const { el } = open(profile({ relation: 'self' }));
    expect(el.querySelector('.actions a')?.getAttribute('href')).toBe('/profile');
    expect(el.querySelector('.files h2')?.textContent).toContain('Mes fichiers publics');
    const note = el.querySelector('.self-note');
    expect(note?.textContent).toContain('tel que le voient les autres musiciens');
    expect(note?.querySelector('a')?.getAttribute('href')).toBe('/tracks');
  });

  it('musicien inconnu (404) : message d’erreur affiché', () => {
    const fixture = TestBed.createComponent(MusicianPageComponent);
    http.expectOne('/api/users/u2/profile').flush({ message: 'Musicien inconnu' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.error')?.textContent).toContain('Musicien inconnu');
  });

  it('change de profil sans recréer la page quand l’URL change', () => {
    open();
    params.next(convertToParamMap({ id: 'u3' }));
    http.expectOne('/api/users/u3/profile').flush(profile());
  });
});
