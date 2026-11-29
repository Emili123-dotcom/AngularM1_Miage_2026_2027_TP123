import { TestBed } from '@angular/core/testing';
import { HttpEventType, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TrackService } from './track.service';

describe('TrackService', () => {
  let service: TrackService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TrackService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('list() transmet page et limit en paramètres de GET /api/tracks', () => {
    let total = -1;
    service.list(2, 5).subscribe((page) => (total = page.total));

    const req = http.expectOne((r) => r.url === '/api/tracks');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('5');

    req.flush({ items: [], page: 2, limit: 5, total: 7, pages: 2 });
    expect(total).toBe(7);
  });

  it('remove() appelle DELETE /api/tracks/:id', () => {
    let done = false;
    service.remove('abc123').subscribe(() => (done = true));

    const req = http.expectOne('/api/tracks/abc123');
    expect(req.request.method).toBe('DELETE');

    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(done).toBe(true);
  });

  it('upload() envoie un FormData {file, title, style, instrument, description} et émet la progression', () => {
    const file = new File(['abc'], 'song.mp3', { type: 'audio/mpeg' });
    const types: HttpEventType[] = [];
    service
      .upload(file, { title: 'Mon titre', style: 'funk', instrument: 'bass', description: '95 BPM' })
      .subscribe((event) => types.push(event.type));

    const req = http.expectOne('/api/tracks');
    expect(req.request.method).toBe('POST');
    expect(req.request.reportProgress).toBe(true);

    const body = req.request.body as FormData;
    expect((body.get('file') as File).name).toBe('song.mp3');
    expect(body.get('title')).toBe('Mon titre');
    expect(body.get('style')).toBe('funk');
    expect(body.get('instrument')).toBe('bass');
    expect(body.get('description')).toBe('95 BPM');

    req.event({ type: HttpEventType.UploadProgress, loaded: 50, total: 100 });
    req.flush({ id: 't1', title: 'Mon titre' }, { status: 201, statusText: 'Created' });

    expect(types).toContain(HttpEventType.UploadProgress);
    expect(types).toContain(HttpEventType.Response);
  });

  // ---------- Jam Club — Mission 2 ----------

  it('upload() envoie "" pour un style ou un instrument non précisé (null)', () => {
    const file = new File(['%PDF'], 'tab.pdf', { type: 'application/pdf' });
    service.upload(file, { title: 'Tab', style: null, instrument: null }).subscribe();

    const body = http.expectOne('/api/tracks').request.body as FormData;
    expect(body.get('style')).toBe('');
    expect(body.get('instrument')).toBe('');
    expect(body.get('description')).toBe('');
  });

  it('list() ajoute ?kind=pdf seulement si un filtre est choisi', () => {
    service.list(1, 5, 'pdf').subscribe();
    const filtered = http.expectOne((r) => r.url === '/api/tracks');
    expect(filtered.request.params.get('kind')).toBe('pdf');
    filtered.flush({ items: [], page: 1, limit: 5, total: 0, pages: 1 });

    service.list(1, 5).subscribe();
    const all = http.expectOne((r) => r.url === '/api/tracks');
    expect(all.request.params.has('kind')).toBe(false);
    all.flush({ items: [], page: 1, limit: 5, total: 0, pages: 1 });
  });

  it('get() fait GET /api/tracks/:id', () => {
    let title = '';
    service.get('t1').subscribe((track) => (title = track.title));

    const req = http.expectOne('/api/tracks/t1');
    expect(req.request.method).toBe('GET');
    req.flush({ id: 't1', title: 'Blues en La' });
    expect(title).toBe('Blues en La');
  });

  it('update() fait PUT /api/tracks/:id avec les informations', () => {
    service.update('t1', { title: 'Nouveau', style: 'jazz' }).subscribe();

    const req = http.expectOne('/api/tracks/t1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ title: 'Nouveau', style: 'jazz' });
    req.flush({ id: 't1', title: 'Nouveau' });
  });

  // ---------- Jam Club — Mission 3 ----------

  it('upload() envoie la visibilité choisie, « private » par défaut', () => {
    const file = new File(['a'], 'a.mp3', { type: 'audio/mpeg' });
    service.upload(file, { title: 'A', visibility: 'public' }).subscribe();
    expect((http.expectOne('/api/tracks').request.body as FormData).get('visibility')).toBe('public');

    service.upload(file, { title: 'B' }).subscribe();
    expect((http.expectOne('/api/tracks').request.body as FormData).get('visibility')).toBe('private');
  });

  it('search() n’envoie que les critères remplis (texte nettoyé)', () => {
    service.search({ q: '  blues ', kind: '', style: 'blues', instrument: '' }, 2, 10).subscribe();

    const req = http.expectOne((r) => r.url === '/api/search');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('q')).toBe('blues');
    expect(req.request.params.get('style')).toBe('blues');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.has('kind')).toBe(false);
    expect(req.request.params.has('instrument')).toBe(false);
    req.flush({ items: [], page: 2, limit: 10, total: 0, pages: 1 });
  });

  it('search() sans critère envoie seulement la pagination', () => {
    service.search({ q: '   ' }).subscribe();
    const req = http.expectOne((r) => r.url === '/api/search');
    expect(req.request.params.keys().sort()).toEqual(['limit', 'page']);
    req.flush({ items: [], page: 1, limit: 10, total: 0, pages: 1 });
  });

  it('recent() fait GET /api/recent?limit=6', () => {
    let count = -1;
    service.recent(6).subscribe((tracks) => (count = tracks.length));
    const req = http.expectOne((r) => r.url === '/api/recent');
    expect(req.request.params.get('limit')).toBe('6');
    req.flush([{ id: 't1' }, { id: 't2' }]);
    expect(count).toBe(2);
  });

  // ---------- Jam Club — Mission 5 ----------

  it('sharedWithMe() fait GET /api/shared avec pagination et filtre facultatif', () => {
    service.sharedWithMe(2, 5, 'pdf').subscribe();
    const req = http.expectOne((r) => r.url === '/api/shared');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('kind')).toBe('pdf');
    req.flush({ items: [], page: 2, limit: 5, total: 0, pages: 1 });

    service.sharedWithMe().subscribe();
    const all = http.expectOne((r) => r.url === '/api/shared');
    expect(all.request.params.has('kind')).toBe(false);
    all.flush({ items: [], page: 1, limit: 5, total: 0, pages: 1 });
  });

  it('shares() / share() / unshare() appellent GET, PUT et DELETE /api/tracks/:id/shares[/:userId]', () => {
    service.shares('t1').subscribe();
    expect(http.expectOne('/api/tracks/t1/shares').request.method).toBe('GET');

    service.share('t1', 'u2').subscribe();
    const put = http.expectOne('/api/tracks/t1/shares/u2');
    expect(put.request.method).toBe('PUT');
    put.flush([]);

    service.unshare('t1', 'u2').subscribe();
    const del = http.expectOne('/api/tracks/t1/shares/u2');
    expect(del.request.method).toBe('DELETE');
    del.flush([]);
  });

  it('file() télécharge GET /api/tracks/:id/file en Blob', () => {
    let received: Blob | null = null;
    service.file('t1').subscribe((blob) => (received = blob));

    const req = http.expectOne('/api/tracks/t1/file');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['%PDF'], { type: 'application/pdf' }));
    expect(received).toBeInstanceOf(Blob);
  });
});