import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FeedItem } from '../models/activity.model';
import { Musician } from '../models/friend.model';
import { ActivityService, countUnseen, feedSeenKey } from './activity.service';

/*
 * Pastille « Activité » : nombre d'activités de mes amis arrivées depuis ma
 * dernière visite sur la page Activité. La date de visite est gardée dans le
 * localStorage du navigateur ; le serveur n'est pas modifié.
 */

const ME = 'u1';
const karim: Musician = { id: 'u2', name: 'Karim', instrument: 'bass', bio: '', avatarUrl: null };
const me: Musician = { id: ME, name: 'Emili', instrument: null, bio: '', avatarUrl: null };

function item(id: string, minutesAgo: number, actor: Musician = karim): FeedItem {
  return {
    id, type: 'track_published', actor, target: null,
    createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    track: { id: 't' + id, title: 'Morceau ' + id, kind: 'audio', style: null, instrument: null },
  };
}

describe('countUnseen()', () => {
  it('compte seulement les activités plus récentes que la dernière visite', () => {
    const lastSeen = Date.now() - 30 * 60_000; // visite il y a 30 min
    const items = [item('a', 5), item('b', 20), item('c', 60)];
    expect(countUnseen(items, ME, lastSeen)).toBe(2);
  });

  it('ne compte pas mes propres actions', () => {
    const lastSeen = Date.now() - 30 * 60_000;
    expect(countUnseen([item('a', 5, me), item('b', 5)], ME, lastSeen)).toBe(1);
  });
});

describe('ActivityService : pastille « Activité »', () => {
  let service: ActivityService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ActivityService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  function answer(items: FeedItem[]) {
    const req = http.expectOne((r) => r.url === '/api/feed');
    expect(req.request.params.get('limit')).toBe('20');
    req.flush({ items, hasMore: false });
  }

  it('première fois : aucune pastille, et la visite est enregistrée', () => {
    service.refreshUnseen(ME);
    answer([item('a', 5), item('b', 10)]);
    expect(service.unseenCount()).toBe(0);
    expect(localStorage.getItem(feedSeenKey(ME))).not.toBeNull();
  });

  it('affiche le nombre de nouveautés depuis la dernière visite', () => {
    localStorage.setItem(feedSeenKey(ME), new Date(Date.now() - 15 * 60_000).toISOString());
    service.refreshUnseen(ME);
    answer([item('a', 2), item('b', 10), item('c', 40)]);
    expect(service.unseenCount()).toBe(2);
  });

  it('ouvrir la page Activité remet la pastille à zéro', () => {
    localStorage.setItem(feedSeenKey(ME), new Date(Date.now() - 15 * 60_000).toISOString());
    const items = [item('a', 2), item('b', 10)];
    service.refreshUnseen(ME);
    answer(items);
    expect(service.unseenCount()).toBe(2);

    service.markSeen(ME, items);
    expect(service.unseenCount()).toBe(0);

    // Au prochain contrôle, les mêmes activités ne comptent plus.
    service.refreshUnseen(ME);
    answer(items);
    expect(service.unseenCount()).toBe(0);
  });

  it('chaque musicien a sa propre date de visite', () => {
    service.markSeen(ME, []);
    expect(localStorage.getItem(feedSeenKey(ME))).not.toBeNull();
    expect(localStorage.getItem(feedSeenKey('u9'))).toBeNull();
  });

  it('en cas d’erreur du serveur, la pastille ne change pas et rien ne plante', () => {
    service.unseenCount.set(3);
    service.refreshUnseen(ME);
    http.expectOne((r) => r.url === '/api/feed').flush({ message: 'Erreur' }, { status: 500, statusText: 'Server Error' });
    expect(service.unseenCount()).toBe(3);
  });
});
