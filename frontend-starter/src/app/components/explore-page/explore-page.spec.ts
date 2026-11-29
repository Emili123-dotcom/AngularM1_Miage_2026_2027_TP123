import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Track } from '../../shared/models/track.model';
import { AuthService } from '../../shared/services/auth.service';
import { ExplorePageComponent } from './explore-page';

/*
 * Jam Club — Mission 3 : page Explorer (nouveautés + recherche).
 * À l'ouverture, la page lance DEUX requêtes : GET /api/recent et GET /api/search.
 */

const karimTrack: Track = {
  id: 't1',
  ownerId: 'u2',
  title: 'Blues en La',
  originalName: 'blues.mp3',
  mimeType: 'audio/mpeg',
  size: 1000,
  kind: 'audio',
  style: 'blues',
  instrument: 'guitar',
  description: '',
  visibility: 'public',
  sharedCount: 0,
  replyTo: null,
  owner: { id: 'u2', name: 'Karim', avatarUrl: null },
  createdAt: '2026-11-20T10:00:00Z',
  updatedAt: '2026-11-20T10:00:00Z',
};

function page(items: Track[], total = items.length, pageNumber = 1, pages = 1) {
  return { items, page: pageNumber, limit: 10, total, pages };
}

describe('ExplorePageComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:son');
    URL.revokeObjectURL = vi.fn();
    TestBed.configureTestingModule({
      imports: [ExplorePageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  /** Répond aux deux requêtes lancées à l'ouverture de la page. */
  function open(recent: Track[] = [karimTrack], results: Track[] = [karimTrack]) {
    const fixture = TestBed.createComponent(ExplorePageComponent);
    http.expectOne((r) => r.url === '/api/recent').flush(recent);
    http.expectOne((r) => r.url === '/api/search').flush(page(results));
    return fixture;
  }

  function expectSearch(): TestRequest {
    return http.expectOne((r) => r.url === '/api/search');
  }

  it('charge les nouveautés et tous les fichiers visibles à l’ouverture', () => {
    const explore = open().componentInstance;
    expect(explore.recent().length).toBe(1);
    expect(explore.results()[0].owner?.name).toBe('Karim');
    expect(explore.total()).toBe(1);
    expect(explore.filtered()).toBe(false); // aucun critère : titre « Tout ce que vous pouvez écouter »
  });

  it('affiche « par Karim » dans les nouveautés et les résultats', () => {
    const fixture = open();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('par Karim');
    expect(text).toContain('Blues en La');
  });

  it('« Rechercher » envoie les critères et repart de la page 1', () => {
    const explore = open().componentInstance;
    explore.criteria.setValue({ q: 'blues', kind: 'audio', style: '', instrument: 'guitar' });
    explore.search();

    const req = expectSearch();
    expect(req.request.params.get('q')).toBe('blues');
    expect(req.request.params.get('kind')).toBe('audio');
    expect(req.request.params.get('instrument')).toBe('guitar');
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.has('style')).toBe(false);
    req.flush(page([], 0));

    expect(explore.filtered()).toBe(true);
    expect(explore.results()).toEqual([]);
  });

  it('la pagination garde les critères de la dernière recherche', () => {
    const explore = open().componentInstance;
    explore.criteria.controls.q.setValue('funk');
    explore.search();
    expectSearch().flush(page([karimTrack], 25, 1, 3));

    // L'utilisateur modifie le champ SANS relancer la recherche, puis change de page.
    explore.criteria.controls.q.setValue('jazz');
    explore.go(2);
    const req = expectSearch();
    expect(req.request.params.get('q')).toBe('funk');
    expect(req.request.params.get('page')).toBe('2');
    req.flush(page([karimTrack], 25, 2, 3));
    expect(explore.page()).toBe(2);

    explore.go(4); // au-delà de la dernière page : rien
    http.expectNone((r) => r.url === '/api/search');
  });

  it('« Effacer la recherche » vide les critères et relance une recherche complète', () => {
    const explore = open().componentInstance;
    explore.criteria.setValue({ q: 'x', kind: 'pdf', style: 'jazz', instrument: 'piano' });
    explore.reset();

    const req = expectSearch();
    expect(req.request.params.keys().sort()).toEqual(['limit', 'page']);
    req.flush(page([karimTrack]));
    expect(explore.filtered()).toBe(false);
  });

  it('affiche le message du serveur si la recherche est refusée (400)', () => {
    const explore = open().componentInstance;
    explore.search();
    expectSearch().flush({ message: 'Style invalide' }, { status: 400, statusText: 'Bad Request' });
    expect(explore.searching()).toBe(false);
    expect(explore.searchError()).toBe('Style invalide');
  });

  it('isMine() reconnaît les fichiers de l’utilisateur connecté', () => {
    TestBed.inject(AuthService).currentUser.set({
      id: 'u2', name: 'Karim', email: 'k@example.com', instrument: null, bio: '', avatarUrl: null, createdAt: '',
    });
    const explore = open().componentInstance;
    expect(explore.isMine(karimTrack)).toBe(true);
    expect(explore.isMine({ ...karimTrack, ownerId: 'u9' })).toBe(false);
  });

  it('▶ télécharge le fichier audio avec le JWT et le lit', () => {
    const explore = open().componentInstance;
    explore.play(karimTrack);
    expect(explore.loadingAudioId()).toBe('t1');

    http.expectOne('/api/tracks/t1/file').flush(new Blob(['son']));
    expect(explore.audioUrl()).toBe('blob:son');
    expect(explore.playing()?.id).toBe('t1');
    expect(explore.loadingAudioId()).toBe('');
  });
});
