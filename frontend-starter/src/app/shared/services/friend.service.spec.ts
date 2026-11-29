import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FriendService } from './friend.service';

/* Jam Club — Mission 4 : URL, méthode et corps de chaque requête « amis ». */

const lea = { id: 'u2', name: 'Léa', instrument: 'piano', bio: '', avatarUrl: null };

describe('FriendService', () => {
  let service: FriendService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(FriendService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('overview() fait GET /api/friends et met à jour la pastille (demandes reçues)', () => {
    service.overview().subscribe();
    const req = http.expectOne('/api/friends');
    expect(req.request.method).toBe('GET');
    req.flush({ friends: [], incoming: [{ id: 'f1', user: lea, since: null }, { id: 'f2', user: lea, since: null }], outgoing: [] });
    expect(service.incomingCount()).toBe(2);
  });

  it('refreshCount() ne plante pas si le serveur répond une erreur', () => {
    service.incomingCount.set(3);
    service.refreshCount();
    http.expectOne('/api/friends').flush({ message: 'Erreur' }, { status: 500, statusText: 'Server Error' });
    expect(service.incomingCount()).toBe(3); // valeur précédente conservée
  });

  it('searchMusicians() envoie ?q= nettoyé, rien si le texte est vide', () => {
    service.searchMusicians('  léa ').subscribe();
    const withQ = http.expectOne((r) => r.url === '/api/users/search');
    expect(withQ.request.params.get('q')).toBe('léa');
    withQ.flush([]);

    service.searchMusicians('   ').subscribe();
    const all = http.expectOne((r) => r.url === '/api/users/search');
    expect(all.request.params.has('q')).toBe(false);
    all.flush([]);
  });

  it('sendRequest() fait POST /api/friends/requests { userId }', () => {
    service.sendRequest('u2').subscribe();
    const req = http.expectOne('/api/friends/requests');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ userId: 'u2' });
    req.flush({ id: 'f1', relation: 'outgoing', user: lea }, { status: 201, statusText: 'Created' });
  });

  it('accept() fait POST /api/friends/requests/:id/accept', () => {
    service.accept('f1').subscribe();
    const req = http.expectOne('/api/friends/requests/f1/accept');
    expect(req.request.method).toBe('POST');
    req.flush({ id: 'f1', relation: 'friends', user: lea });
  });

  it('cancelOrDecline() fait DELETE /api/friends/requests/:id', () => {
    service.cancelOrDecline('f1').subscribe();
    const req = http.expectOne('/api/friends/requests/f1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('profile() fait GET /api/users/:id/profile', () => {
    service.profile('u2').subscribe();
    const req = http.expectOne('/api/users/u2/profile');
    expect(req.request.method).toBe('GET');
    req.flush({ musician: lea, relation: 'none', friendshipId: null, stats: { friends: 0, tracks: 0, scores: 0, jams: 0 }, files: [] });
  });

  it('removeFriend() fait DELETE /api/friends/:userId', () => {
    service.removeFriend('u2').subscribe();
    const req = http.expectOne('/api/friends/u2');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
