import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Feed, FeedItem } from '../../shared/models/activity.model';
import { Musician } from '../../shared/models/friend.model';
import { AuthService } from '../../shared/services/auth.service';
import { ActivityService, feedSeenKey } from '../../shared/services/activity.service';
import { FeedPageComponent } from './feed-page';

/*
 * Jam Club — Mission 6 : page Activité.
 * À l'ouverture : GET /api/feed?limit=20. Le serveur décide de ce qui est visible ;
 * la page vérifie surtout les PHRASES affichées selon le type d'activité.
 */

const karim = { id: 'u2', name: 'Karim', instrument: 'bass' as const, bio: '', avatarUrl: null };
const tom = { id: 'u3', name: 'Tom', instrument: 'drums' as const, bio: '', avatarUrl: null };
const emili = { id: 'u1', name: 'Emili', instrument: null, bio: '', avatarUrl: null };

const now = new Date().toISOString();
const items: FeedItem[] = [
  {
    id: 'a1', type: 'track_published', createdAt: now, actor: karim, target: null,
    track: { id: 't1', title: 'Ligne de basse funk', kind: 'audio', style: 'funk', instrument: 'bass' },
  },
  {
    id: 'a2', type: 'track_shared', createdAt: now, actor: karim, target: emili,
    track: { id: 't2', title: 'Ma reprise', kind: 'audio', style: null, instrument: null },
  },
  { id: 'a3', type: 'friend_added', createdAt: now, actor: tom, target: karim, track: null },
  { id: 'a4', type: 'friend_added', createdAt: now, actor: karim, target: emili, track: null },
];

describe('FeedPageComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FeedPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).currentUser.set({ ...emili, email: 'e@example.com', createdAt: '' });
  });

  afterEach(() => http.verify());

  function open(feed: Feed = { items, hasMore: false }) {
    const fixture = TestBed.createComponent(FeedPageComponent);
    const req = http.expectOne((r) => r.url === '/api/feed');
    expect(req.request.params.get('limit')).toBe('20');
    req.flush(feed);
    fixture.detectChanges();
    return fixture;
  }

  function sentences(fixture: ReturnType<typeof open>): string[] {
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('.sentence')].map(
      (p) => p.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    );
  }

  it('affiche une phrase claire pour chaque type d’activité', () => {
    const lines = sentences(open());
    expect(lines[0]).toBe('Karim a publié le morceau Ligne de basse funk');
    expect(lines[1]).toBe('Karim vous a partagé Ma reprise 🔒 privé');
    expect(lines[2]).toBe('Tom et Karim sont maintenant amis');
    expect(lines[3]).toBe('Karim a accepté votre demande : vous êtes amis'); // la cible, c'est moi
  });

  it('écrit « Vous » quand c’est moi qui ai agi', () => {
    const fixture = open({
      items: [{ id: 'a5', type: 'friend_added', createdAt: now, actor: emili, target: karim, track: null }],
      hasMore: false,
    });
    expect(sentences(fixture)[0]).toBe('Vous et Karim êtes maintenant amis');
  });

  it('Mission 7 : « a répondu à votre morceau » (ou « à X » si ce n’est pas moi)', () => {
    const replied = (target: Musician): FeedItem => ({
      id: 'r-' + target.id, type: 'track_replied', createdAt: now, actor: karim, target,
      track: { id: 'r1', title: 'Ligne de basse', kind: 'audio', style: null, instrument: 'bass' },
    });
    const fixture = open({ items: [replied(emili), replied(tom)], hasMore: false });
    const [toMe, toTom] = sentences(fixture);
    expect(toMe).toBe('Karim a répondu à votre morceau avec Ligne de basse');
    expect(toTom).toBe('Karim a répondu à Tom avec Ligne de basse');
    expect(fixture.componentInstance.icon(replied(emili))).toBe('💬');
  });

  it('les titres mènent à la page du fichier, et la date est relative', () => {
    const html = open().nativeElement as HTMLElement;
    expect(html.querySelector('.sentence a')?.getAttribute('href')).toBe('/tracks/t1');
    expect(html.querySelector('time')?.textContent?.trim()).toBe('à l’instant');
  });

  it('« Voir plus » redemande le fil avec 20 activités de plus', () => {
    const fixture = open({ items, hasMore: true });
    const more = (fixture.nativeElement as HTMLElement).querySelector('button.more') as HTMLButtonElement;
    expect(more).not.toBeNull();
    more.click();
    const req = http.expectOne((r) => r.url === '/api/feed');
    expect(req.request.params.get('limit')).toBe('40');
    req.flush({ items, hasMore: false });
  });

  it('fil vide : message + lien vers « Trouver des musiciens »', () => {
    const html = open({ items: [], hasMore: false }).nativeElement as HTMLElement;
    expect(html.querySelector('.empty')?.textContent).toContain('Rien de nouveau');
    expect(html.querySelector('.empty a')?.getAttribute('href')).toBe('/friends');
  });

  it('affiche le message du serveur en cas d’erreur', () => {
    const fixture = TestBed.createComponent(FeedPageComponent);
    http.expectOne((r) => r.url === '/api/feed').flush({ message: 'Erreur serveur' }, { status: 500, statusText: 'Error' });
    expect(fixture.componentInstance.error()).toBe('Erreur serveur');
    expect(fixture.componentInstance.loading()).toBe(false);
  });

  it('ouvrir la page Activité fait disparaître la pastille de l’en-tête', () => {
    localStorage.removeItem(feedSeenKey(emili.id));
    const activity = TestBed.inject(ActivityService);
    activity.unseenCount.set(4);
    open();
    expect(activity.unseenCount()).toBe(0);
    expect(localStorage.getItem(feedSeenKey(emili.id))).not.toBeNull();
    localStorage.removeItem(feedSeenKey(emili.id));
  });
});
