import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MessageService } from './message.service';

/* Jam Club — Mission 8 (bonus) : URL, méthode et corps des requêtes de la messagerie. */

describe('MessageService', () => {
  let service: MessageService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(MessageService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('conversations() fait GET /api/messages', () => {
    service.conversations().subscribe();
    expect(http.expectOne('/api/messages').request.method).toBe('GET');
  });

  it('chat() fait GET /api/messages/:userId, avec ?after= seulement pour le polling', () => {
    service.chat('u2').subscribe();
    const first = http.expectOne((r) => r.url === '/api/messages/u2');
    expect(first.request.params.has('after')).toBe(false);
    first.flush({ other: {}, canSend: true, messages: [] });

    service.chat('u2', '2026-11-21T10:00:00Z').subscribe();
    const poll = http.expectOne((r) => r.url === '/api/messages/u2');
    expect(poll.request.params.get('after')).toBe('2026-11-21T10:00:00Z');
    poll.flush({ other: {}, canSend: true, messages: [] });
  });

  it('send() fait POST /api/messages/:userId { text }', () => {
    service.send('u2', 'On répète jeudi ?').subscribe();
    const req = http.expectOne('/api/messages/u2');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ text: 'On répète jeudi ?' });
  });

  it('markRead() fait POST /api/messages/:userId/read', () => {
    service.markRead('u2').subscribe();
    expect(http.expectOne('/api/messages/u2/read').request.method).toBe('POST');
  });

  it('refreshUnread() met à jour la pastille, et garde l’ancienne valeur en cas d’erreur', () => {
    service.refreshUnread();
    http.expectOne('/api/messages/unread').flush({ count: 3 });
    expect(service.unreadCount()).toBe(3);

    service.refreshUnread();
    http.expectOne('/api/messages/unread').flush({ message: 'Erreur' }, { status: 500, statusText: 'Error' });
    expect(service.unreadCount()).toBe(3);
  });
});
