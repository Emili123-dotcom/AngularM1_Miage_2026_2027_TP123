import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FriendsOverview, MusicianResult } from '../../shared/models/friend.model';
import { FriendsPageComponent } from './friends-page';

/*
 * Jam Club — Mission 4 : page Amis.
 * À l'ouverture, la page fait GET /api/friends. Après CHAQUE action, elle
 * recharge cette liste (le serveur fait foi).
 */

const karim = { id: 'u1', name: 'Karim', instrument: 'bass' as const, bio: 'Bassiste', avatarUrl: null };
const lea = { id: 'u2', name: 'Léa', instrument: 'piano' as const, bio: '', avatarUrl: null };
const tom = { id: 'u3', name: 'Tom', instrument: 'drums' as const, bio: '', avatarUrl: null };

const overview: FriendsOverview = {
  friends: [{ id: 'f1', user: karim, since: '2026-11-20T10:00:00Z' }],
  incoming: [{ id: 'f2', user: lea, since: '2026-11-20T11:00:00Z' }],
  outgoing: [{ id: 'f3', user: tom, since: '2026-11-20T12:00:00Z' }],
};

describe('FriendsPageComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FriendsPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])], // Mission 8 : lien « Écrire »
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  function open(data: FriendsOverview = overview) {
    const fixture = TestBed.createComponent(FriendsPageComponent);
    http.expectOne('/api/friends').flush(data);
    return fixture;
  }

  /** Répond au rechargement automatique qui suit chaque action. */
  function flushReload(data: FriendsOverview = overview) {
    http.expectOne('/api/friends').flush(data);
  }

  it('charge amis, demandes reçues et envoyées à l’ouverture', () => {
    const page = open().componentInstance;
    expect(page.overview().friends[0].user.name).toBe('Karim');
    expect(page.overview().incoming[0].user.name).toBe('Léa');
    expect(page.overview().outgoing[0].user.name).toBe('Tom');
    expect(page.tab()).toBe('friends');
  });

  it('affiche la pastille du nombre de demandes reçues sur l’onglet « Demandes »', () => {
    const fixture = open();
    fixture.detectChanges();
    const badge = (fixture.nativeElement as HTMLElement).querySelector('.count.hot');
    expect(badge?.textContent?.trim()).toBe('1');
  });

  it('« Accepter » appelle l’API, bloque le bouton puis recharge la liste', () => {
    const page = open().componentInstance;
    page.accept(overview.incoming[0]);
    expect(page.busyId()).toBe('f2');

    page.accept(overview.incoming[0]); // double clic : ignoré
    const req = http.expectOne('/api/friends/requests/f2/accept');
    expect(req.request.method).toBe('POST');
    req.flush({ id: 'f2', relation: 'friends', user: lea });

    expect(page.busyId()).toBe('');
    flushReload({ friends: [...overview.friends, { id: 'f2', user: lea, since: null }], incoming: [], outgoing: overview.outgoing });
    expect(page.overview().friends.map((f) => f.user.name)).toEqual(['Karim', 'Léa']);
    expect(page.overview().incoming).toEqual([]);
  });

  it('« Refuser » et « Annuler » font DELETE /api/friends/requests/:id', () => {
    const page = open().componentInstance;
    page.decline(overview.incoming[0]);
    const decline = http.expectOne('/api/friends/requests/f2');
    expect(decline.request.method).toBe('DELETE');
    decline.flush(null, { status: 204, statusText: 'No Content' });
    flushReload();

    page.cancel(overview.outgoing[0]);
    const cancel = http.expectOne('/api/friends/requests/f3');
    expect(cancel.request.method).toBe('DELETE');
    cancel.flush(null, { status: 204, statusText: 'No Content' });
    flushReload();
  });

  it('« Retirer » demande confirmation, puis DELETE /api/friends/:userId', () => {
    const page = open().componentInstance;
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    page.removeFriend(karim);
    http.expectNone('/api/friends/u1'); // annulé : rien n'est envoyé

    confirmSpy.mockReturnValue(true);
    page.removeFriend(karim);
    const req = http.expectOne('/api/friends/u1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    flushReload({ ...overview, friends: [] });
    expect(page.overview().friends).toEqual([]);
  });

  it('une erreur (409) affiche le message et recharge quand même la liste', () => {
    const page = open().componentInstance;
    page.add({ ...lea, relation: 'none', friendshipId: null });
    http.expectOne('/api/friends/requests').flush({ message: 'Demande déjà envoyée' }, { status: 409, statusText: 'Conflict' });
    expect(page.busyId()).toBe('');
    flushReload();
  });

  it('la recherche de musiciens affiche le bon bouton selon la relation', () => {
    const fixture = open();
    const page = fixture.componentInstance;
    page.tab.set('find');
    page.query.setValue('a');
    page.search();

    const results: MusicianResult[] = [
      { ...karim, relation: 'friends', friendshipId: 'f1' },
      { ...lea, relation: 'incoming', friendshipId: 'f2' },
      { ...tom, relation: 'outgoing', friendshipId: 'f3' },
      { id: 'u4', name: 'Sarah', instrument: 'voice', bio: '', avatarUrl: null, relation: 'none', friendshipId: null },
    ];
    http.expectOne((r) => r.url === '/api/users/search' && r.params.get('q') === 'a').flush(results);
    fixture.detectChanges();

    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.person')].map((li) =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(rows[0]).toContain('✓ Amis');
    expect(rows[1]).toContain('Accepter');
    expect(rows[2]).toContain('Demande envoyée');
    expect(rows[3]).toContain('+ Ajouter');
  });

  it('soumettre le formulaire lance la recherche SANS recharger la page (bug corrigé)', () => {
    const fixture = open();
    fixture.componentInstance.tab.set('find');
    fixture.detectChanges();

    const form = (fixture.nativeElement as HTMLElement).querySelector('form.find') as HTMLFormElement;
    fixture.componentInstance.query.setValue('léa');
    const event = new Event('submit', { cancelable: true });
    form.dispatchEvent(event);

    // Angular a bien intercepté l'envoi : le navigateur ne recharge pas la page…
    expect(event.defaultPrevented).toBe(true);
    // …et la recherche est partie vers l'API.
    http.expectOne((r) => r.url === '/api/users/search' && r.params.get('q') === 'léa').flush([]);
  });

  it('« + Ajouter » depuis la recherche envoie la demande puis relance la recherche', () => {
    const page = open().componentInstance;
    page.search();
    http.expectOne((r) => r.url === '/api/users/search').flush([{ ...lea, relation: 'none', friendshipId: null }]);

    page.add(page.results()[0]);
    const req = http.expectOne('/api/friends/requests');
    expect(req.request.body).toEqual({ userId: 'u2' });
    req.flush({ id: 'f9', relation: 'outgoing', user: lea }, { status: 201, statusText: 'Created' });

    flushReload();
    http.expectOne((r) => r.url === '/api/users/search').flush([{ ...lea, relation: 'outgoing', friendshipId: 'f9' }]);
    expect(page.results()[0].relation).toBe('outgoing');
  });
});
