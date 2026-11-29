import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Chat, ChatMessage, ConversationSummary } from '../../shared/models/message.model';
import { MessagesPageComponent } from './messages-page';

/*
 * Jam Club — Mission 8 (bonus) : page Messages.
 * L'identifiant du correspondant vient de l'URL : on simule ActivatedRoute avec
 * un BehaviorSubject pour pouvoir « changer de discussion » pendant le test.
 */

const karim = { id: 'u2', name: 'Karim', instrument: 'bass' as const, bio: '', avatarUrl: null };
const lea = { id: 'u3', name: 'Léa', instrument: 'piano' as const, bio: '', avatarUrl: null };

function message(id: string, mine: boolean, text: string, createdAt: string): ChatMessage {
  return { id, mine, text, createdAt, senderId: mine ? 'u1' : 'u2' };
}

const conversations: ConversationSummary[] = [
  { id: 'c1', other: karim, lastMessage: message('m2', false, 'Tu as écouté ma basse ?', '2026-11-21T10:01:00Z'), unread: 1, lastMessageAt: '2026-11-21T10:01:00Z' },
];

const chatWithKarim: Chat = {
  other: karim,
  canSend: true,
  messages: [
    message('m1', true, 'Salut Karim !', '2026-11-21T10:00:00Z'),
    message('m2', false, 'Tu as écouté ma basse ?', '2026-11-21T10:01:00Z'),
  ],
};

describe('MessagesPageComponent', () => {
  let http: HttpTestingController;
  let params: BehaviorSubject<ParamMap>;

  beforeEach(() => {
    params = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [MessagesPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params.asObservable() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Ouvre la page : liste des discussions + amis (pour « Nouvelle discussion »). */
  function open() {
    const fixture = TestBed.createComponent(MessagesPageComponent);
    http.expectOne('/api/messages').flush(conversations);
    http.expectOne('/api/friends').flush({
      friends: [{ id: 'f1', user: karim, since: null }, { id: 'f2', user: lea, since: null }],
      incoming: [],
      outgoing: [],
    });
    fixture.detectChanges();
    return fixture;
  }

  /** Ouvre la discussion avec Karim et répond aux requêtes (discussion + « lu »). */
  function openKarim(fixture: ReturnType<typeof open>, chat: Chat = chatWithKarim) {
    params.next(convertToParamMap({ userId: 'u2' }));
    http.expectOne((r) => r.url === '/api/messages/u2' && r.method === 'GET').flush(chat);
    http.expectOne('/api/messages/u2/read').flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/messages/unread').flush({ count: 0 });
    fixture.detectChanges();
  }

  it('affiche mes discussions et propose les amis sans discussion', () => {
    const fixture = open();
    const page = fixture.componentInstance;
    expect(page.conversations()[0].other.name).toBe('Karim');
    expect(page.newContacts().map((f) => f.name)).toEqual(['Léa']); // Karim a déjà une discussion
    const html = fixture.nativeElement as HTMLElement;
    expect(html.querySelector('.threads .dot')?.textContent?.trim()).toBe('1');
    expect(html.querySelector('.placeholder')).not.toBeNull(); // aucune discussion ouverte
  });

  it('ouvrir une discussion : bulles à gauche/droite, marquée comme lue, non lus remis à 0', () => {
    const fixture = open();
    openKarim(fixture);
    const html = fixture.nativeElement as HTMLElement;
    const bubbles = [...html.querySelectorAll('.bubble')];
    expect(bubbles.map((b) => b.classList.contains('mine'))).toEqual([true, false]);
    expect(bubbles[1].textContent).toContain('Tu as écouté ma basse ?');
    expect(fixture.componentInstance.conversations()[0].unread).toBe(0);
  });

  it('envoyer : POST, la bulle apparaît, le champ se vide, la liste est rechargée', () => {
    const fixture = open();
    openKarim(fixture);
    const page = fixture.componentInstance;

    page.form.setValue({ text: '  Oui, trop bien !  ' });
    page.send();
    const req = http.expectOne((r) => r.url === '/api/messages/u2' && r.method === 'POST');
    expect(req.request.body).toEqual({ text: 'Oui, trop bien !' });
    req.flush(message('m3', true, 'Oui, trop bien !', '2026-11-21T10:02:00Z'));

    expect(page.chat()?.messages.at(-1)?.text).toBe('Oui, trop bien !');
    expect(page.form.controls.text.value).toBe('');
    http.expectOne('/api/messages').flush(conversations);
  });

  it('Entrée envoie, Maj+Entrée ne fait rien (retour à la ligne) ; message vide jamais envoyé', () => {
    const fixture = open();
    openKarim(fixture);
    const page = fixture.componentInstance;

    page.form.setValue({ text: '   ' });
    page.onKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
    http.expectNone((r) => r.method === 'POST' && r.url === '/api/messages/u2');

    page.form.setValue({ text: 'Ligne 1' });
    page.onKeydown(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true }));
    http.expectNone((r) => r.method === 'POST' && r.url === '/api/messages/u2');

    page.onKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
    http.expectOne((r) => r.method === 'POST' && r.url === '/api/messages/u2').flush(message('m3', true, 'Ligne 1', '2026-11-21T10:03:00Z'));
    http.expectOne('/api/messages').flush(conversations);
  });

  it('polling : demande les messages APRÈS le dernier affiché, ajoute les nouveaux sans doublon', () => {
    const fixture = open();
    openKarim(fixture);
    const page = fixture.componentInstance;

    page.poll();
    http.expectOne('/api/messages').flush(conversations);
    const req = http.expectOne((r) => r.url === '/api/messages/u2' && r.method === 'GET');
    expect(req.request.params.get('after')).toBe('2026-11-21T10:01:00Z');
    req.flush({
      ...chatWithKarim,
      messages: [
        message('m2', false, 'Tu as écouté ma basse ?', '2026-11-21T10:01:00Z'), // déjà affiché
        message('m4', false, 'On répète jeudi ?', '2026-11-21T10:05:00Z'), // nouveau
      ],
    });
    expect(page.chat()?.messages.map((m) => m.id)).toEqual(['m1', 'm2', 'm4']);
    // Un nouveau message de l'ami → la discussion est marquée comme lue.
    http.expectOne('/api/messages/u2/read').flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/messages/unread').flush({ count: 0 });
  });

  it('plus amis : on relit la discussion mais la zone d’écriture est remplacée par un message', () => {
    const fixture = open();
    openKarim(fixture, { ...chatWithKarim, canSend: false });
    const html = fixture.nativeElement as HTMLElement;
    expect(html.querySelector('.composer')).toBeNull();
    expect(html.querySelector('.readonly')?.textContent).toContain('plus amis');
  });

  it('un message contenant du HTML est affiché comme du TEXTE (pas exécuté)', () => {
    const fixture = open();
    openKarim(fixture, { ...chatWithKarim, messages: [message('m9', false, '<b>gras</b><script>x</script>', '2026-11-21T10:00:00Z')] });
    const bubble = (fixture.nativeElement as HTMLElement).querySelector('.bubble p') as HTMLElement;
    expect(bubble.textContent).toBe('<b>gras</b><script>x</script>');
    expect(bubble.querySelector('b')).toBeNull();
  });

  it('erreur à l’envoi (403 « qu’à vos amis ») : message affiché, texte conservé', () => {
    const fixture = open();
    openKarim(fixture);
    const page = fixture.componentInstance;
    page.form.setValue({ text: 'Coucou' });
    page.send();
    http
      .expectOne((r) => r.url === '/api/messages/u2' && r.method === 'POST')
      .flush({ message: "Vous ne pouvez écrire qu'à vos amis" }, { status: 403, statusText: 'Forbidden' });
    expect(page.sendError()).toBe("Vous ne pouvez écrire qu'à vos amis");
    expect(page.form.controls.text.value).toBe('Coucou');
  });
});
