import { TestBed } from '@angular/core/testing';
import { HttpEventType, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Track } from '../../shared/models/track.model';
import { TracksPageComponent } from './tracks-page';

const track: Track = {
  id: 't1',
  ownerId: 'u1',
  title: 'Morceau 1',
  originalName: 'song1.mp3',
  mimeType: 'audio/mpeg',
  size: 3_600_000,
  kind: 'audio',
  style: null,
  instrument: null,
  description: '',
  visibility: 'private',
  sharedCount: 0,
  replyTo: null,
  createdAt: '2026-10-08T10:00:00Z',
  updatedAt: '2026-10-08T10:00:00Z',
};

/** Répond à la requête de liste lancée par le composant (constructeur ou rechargement). */
function flushList(http: HttpTestingController, items = [track]) {
  http
    .expectOne((r) => r.url === '/api/tracks' && r.method === 'GET')
    .flush({ items, page: 1, limit: 5, total: items.length, pages: 1 });
}

describe('TracksPageComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TracksPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('la suppression appelle DELETE /api/tracks/:id puis recharge la liste', () => {
    const component = TestBed.createComponent(TracksPageComponent).componentInstance;
    flushList(http);
    vi.spyOn(window, 'confirm').mockReturnValue(true); // l'utilisateur clique sur OK

    component.remove(track);
    expect(component.deletingId()).toBe('t1'); // bouton bloqué pendant la requête

    const req = http.expectOne('/api/tracks/t1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(component.deletingId()).toBe('');
    flushList(http, []); // la liste est bien rechargée (nouvelle requête GET)
    expect(component.tracks()).toEqual([]);
  });

  it('une piste déjà supprimée (404) recharge la liste sans planter', () => {
    const component = TestBed.createComponent(TracksPageComponent).componentInstance;
    flushList(http);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    component.remove(track);
    http
      .expectOne('/api/tracks/t1')
      .flush({ message: 'Piste inconnue' }, { status: 404, statusText: 'Not Found' });

    expect(component.deletingId()).toBe('');
    flushList(http, []);
  });

  it('l’upload met à jour la progression puis traite l’erreur du serveur', () => {
    const component = TestBed.createComponent(TracksPageComponent).componentInstance;
    flushList(http);

    const file = new File(['abc'], 'song.mp3', { type: 'audio/mpeg' });
    component.file.set(file);
    component.upload(document.createElement('input'));
    expect(component.uploadState()).toBe('uploading');

    const req = http.expectOne((r) => r.url === '/api/tracks' && r.method === 'POST');
    req.event({ type: HttpEventType.UploadProgress, loaded: 40, total: 100 });
    expect(component.progress()).toBe(40);

    // Une seconde soumission pendant l'envoi est ignorée.
    component.upload(document.createElement('input'));
    http.expectNone((r) => r.url === '/api/tracks' && r.method === 'POST');

    req.flush({ message: 'Format audio non accepté' }, { status: 400, statusText: 'Bad Request' });
    expect(component.uploadState()).toBe('error');
    expect(component.uploadError()).toBe('Format audio non accepté');
  });

  // ---------- Jam Club — Mission 2 ----------

  it('le filtre « Partitions » recharge la page 1 avec ?kind=pdf', () => {
    const component = TestBed.createComponent(TracksPageComponent).componentInstance;
    flushList(http);
    component.page.set(2);

    component.changeKind('pdf');
    const req = http.expectOne((r) => r.url === '/api/tracks' && r.method === 'GET');
    expect(req.request.params.get('kind')).toBe('pdf');
    expect(req.request.params.get('page')).toBe('1');
    req.flush({ items: [], page: 1, limit: 5, total: 0, pages: 1 });

    // Re-cliquer sur le filtre déjà actif ne relance pas de requête.
    component.changeKind('pdf');
    http.expectNone((r) => r.url === '/api/tracks');
  });

  it('un PDF est accepté et part avec ses informations (style, instrument, description)', () => {
    const component = TestBed.createComponent(TracksPageComponent).componentInstance;
    flushList(http);

    const pdf = new File(['%PDF'], 'tab.pdf', { type: 'application/pdf' });
    const input = document.createElement('input');
    component.file.set(pdf);
    component.info.setValue({ title: '', style: 'blues', instrument: '', description: ' En La ', visibility: 'public' });
    component.upload(input);

    const req = http.expectOne((r) => r.url === '/api/tracks' && r.method === 'POST');
    const body = req.request.body as FormData;
    expect((body.get('file') as File).name).toBe('tab.pdf');
    expect(body.get('title')).toBe('tab.pdf'); // titre vide → nom du fichier
    expect(body.get('style')).toBe('blues');
    expect(body.get('instrument')).toBe(''); // « non précisé »
    expect(body.get('description')).toBe('En La');
    expect(body.get('visibility')).toBe('public'); // Mission 3
    expect(component.info.disabled).toBe(true); // formulaire bloqué pendant l'envoi

    req.flush({ ...track, id: 't2', title: 'tab.pdf', kind: 'pdf' }, { status: 201, statusText: 'Created' });
    expect(component.uploadState()).toBe('success');
    expect(component.info.enabled).toBe(true);
    expect(component.info.getRawValue().style).toBe(''); // formulaire vidé
    expect(component.info.getRawValue().visibility).toBe('private'); // retour au choix par défaut
    flushList(http);
  });

  it('refuse côté navigateur un fichier ni audio ni PDF', () => {
    const component = TestBed.createComponent(TracksPageComponent).componentInstance;
    flushList(http);

    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'notes.txt', { type: 'text/plain' })] });
    component.choose({ target: input } as unknown as Event);

    expect(component.uploadError()).toContain('Format non accepté');
    component.upload(input);
    http.expectNone((r) => r.url === '/api/tracks' && r.method === 'POST');
  });

  // ---------- Jam Club — Mission 5 ----------

  it('l’onglet « Partagés avec moi » charge GET /api/shared depuis la page 1', () => {
    const component = TestBed.createComponent(TracksPageComponent).componentInstance;
    flushList(http);
    component.page.set(3);

    component.changeScope('shared');
    const req = http.expectOne((r) => r.url === '/api/shared');
    expect(req.request.params.get('page')).toBe('1');
    req.flush({ items: [{ ...track, owner: { id: 'u2', name: 'Karim', avatarUrl: null } }], page: 1, limit: 5, total: 1, pages: 1 });
    expect(component.tracks()[0].owner?.name).toBe('Karim');

    component.changeScope('shared'); // déjà actif : rien
    http.expectNone((r) => r.url === '/api/shared');
  });

  it('dans « Partagés avec moi », pas de bouton Supprimer (fichiers des amis)', () => {
    const fixture = TestBed.createComponent(TracksPageComponent);
    flushList(http);
    fixture.componentInstance.changeScope('shared');
    http
      .expectOne((r) => r.url === '/api/shared')
      .flush({ items: [{ ...track, owner: { id: 'u2', name: 'Karim', avatarUrl: null } }], page: 1, limit: 5, total: 1, pages: 1 });
    fixture.detectChanges();

    const card = (fixture.nativeElement as HTMLElement).querySelector('.track-card');
    expect(card?.textContent).toContain('par Karim');
    expect(card?.querySelector('button.danger')).toBeNull();
  });

  it('affiche une erreur si le chargement de la liste échoue', () => {
    const component = TestBed.createComponent(TracksPageComponent).componentInstance;
    http
      .expectOne((r) => r.url === '/api/tracks')
      .flush({ message: 'Erreur serveur' }, { status: 500, statusText: 'Server Error' });

    expect(component.loading()).toBe(false);
    expect(component.error()).toBe('Erreur serveur');
  });
});