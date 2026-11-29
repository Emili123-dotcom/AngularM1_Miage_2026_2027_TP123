import { TestBed } from '@angular/core/testing';
import { HttpEventType, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Track } from '../../shared/models/track.model';
import { JamPanelComponent, ROOT } from './jam-panel';

/*
 * Jam Club — Mission 7 : panneau « Jam » (réponses + jouer ensemble).
 * jsdom ne sait ni créer d'URL blob ni lire de l'audio : on simule
 * URL.createObjectURL et HTMLMediaElement.play / pause.
 */

function reply(id: string, title: string, ownerName: string, createdAt: string): Track {
  return {
    id, ownerId: 'u-' + id, title, originalName: `${id}.mp3`, mimeType: 'audio/mpeg', size: 10, kind: 'audio',
    style: null, instrument: null, description: '', visibility: 'private', sharedCount: 1, replyTo: 'root1',
    owner: { id: 'u-' + id, name: ownerName, avatarUrl: null }, createdAt, updatedAt: createdAt,
  };
}

const basse = reply('r1', 'Ligne de basse', 'Karim', '2026-11-20T10:00:00Z');
const guitare = reply('r2', 'Solo de guitare', 'Yanis', '2026-11-20T11:00:00Z');

describe('JamPanelComponent', () => {
  let http: HttpTestingController;
  let play: ReturnType<typeof vi.fn>;
  let pause: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    let n = 0;
    URL.createObjectURL = vi.fn(() => `blob:son-${++n}`);
    URL.revokeObjectURL = vi.fn();
    play = vi.fn(() => Promise.resolve());
    pause = vi.fn();
    Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: play });
    Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: pause });

    TestBed.configureTestingModule({
      imports: [JamPanelComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  /** Crée le panneau pour le morceau « root1 » et répond aux requêtes (réponses + fichiers). */
  function open(replies: Track[] = [basse, guitare]) {
    const fixture = TestBed.createComponent(JamPanelComponent);
    fixture.componentRef.setInput('trackId', 'root1');
    fixture.componentRef.setInput('rootUrl', 'blob:groove');
    fixture.componentRef.setInput('rootTitle', 'Groove funk');
    fixture.componentRef.setInput('rootOwnerName', 'Emili');
    fixture.detectChanges(); // → ngOnInit → GET /api/tracks/root1/replies
    http.expectOne('/api/tracks/root1/replies').flush(replies);
    for (const r of replies) http.expectOne(`/api/tracks/${r.id}/file`).flush(new Blob(['son']));
    fixture.detectChanges();
    return fixture;
  }

  it('charge les réponses puis leurs fichiers, et affiche une piste par partie', () => {
    const fixture = open();
    const panel = fixture.componentInstance;
    expect(panel.replies().map((r) => r.title)).toEqual(['Ligne de basse', 'Solo de guitare']);
    expect(Object.keys(panel.urls())).toEqual(['r1', 'r2']);

    const html = fixture.nativeElement as HTMLElement;
    expect(html.querySelectorAll('audio').length).toBe(3); // morceau + 2 réponses
    expect(html.textContent).toContain('Karim');
  });

  it('aucune réponse : message d’invitation, seul le morceau d’origine est dans le mix', () => {
    const fixture = open([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Personne n’a encore répondu');
    expect(fixture.componentInstance.mixCount()).toBe(1);
  });

  it('cocher / décocher une partie change le mix', () => {
    const panel = open().componentInstance;
    expect(panel.selected().has(ROOT)).toBe(true); // le morceau d'origine est coché par défaut
    panel.toggle('r1');
    expect(panel.mixCount()).toBe(2);
    panel.toggle(ROOT);
    expect([...panel.selected()]).toEqual(['r1']);
  });

  it('« Jouer ensemble » remet les pistes cochées à 0 et les lance TOUTES ; les autres restent arrêtées', async () => {
    const fixture = open();
    const panel = fixture.componentInstance;
    panel.toggle('r2'); // morceau + guitare (pas la basse)

    const audios = [...(fixture.nativeElement as HTMLElement).querySelectorAll('audio')];
    audios.forEach((a) => (a.currentTime = 30)); // on était au milieu du morceau
    await panel.playTogether();

    const started = play.mock.contexts.map((el) => (el as HTMLAudioElement).dataset['id']).sort();
    expect(started).toEqual(['r2', ROOT].sort());
    expect(audios.filter((a) => a.dataset['id'] !== 'r1').every((a) => a.currentTime === 0)).toBe(true);
    expect(panel.playingTogether()).toBe(true);

    panel.stopAll();
    expect(pause).toHaveBeenCalled();
    expect(panel.playingTogether()).toBe(false);
  });

  it('refuse une réponse qui n’est pas un fichier audio (aucune requête)', () => {
    const panel = open([]).componentInstance;
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [new File(['%PDF'], 'tab.pdf', { type: 'application/pdf' })] });
    panel.choose({ target: input } as unknown as Event);

    expect(panel.uploadError()).toContain('enregistrement audio');
    panel.submit(input);
    http.expectNone('/api/tracks');
  });

  it('« Envoyer ma réponse » fait POST /api/tracks avec replyTo, puis recharge les réponses', () => {
    const panel = open([]).componentInstance;
    const input = document.createElement('input');
    const file = new File(['son'], 'basse.mp3', { type: 'audio/mpeg' });
    Object.defineProperty(input, 'files', { value: [file] });
    panel.choose({ target: input } as unknown as Event);
    panel.form.setValue({ title: ' Ma basse ', visibility: 'private' });
    panel.submit(input);

    const req = http.expectOne('/api/tracks');
    const body = req.request.body as FormData;
    expect(body.get('replyTo')).toBe('root1');
    expect(body.get('title')).toBe('Ma basse');
    expect(body.get('visibility')).toBe('private');
    expect(panel.uploading()).toBe(true);

    req.event({ type: HttpEventType.UploadProgress, loaded: 50, total: 100 });
    expect(panel.progress()).toBe(50);
    req.flush({ ...basse, id: 'r9', title: 'Ma basse' }, { status: 201, statusText: 'Created' });

    expect(panel.uploading()).toBe(false);
    expect(panel.file()).toBeNull();
    http.expectOne('/api/tracks/root1/replies').flush([{ ...basse, id: 'r9', title: 'Ma basse' }]);
    http.expectOne('/api/tracks/r9/file').flush(new Blob(['son']));
    expect(panel.replies()[0].title).toBe('Ma basse');
  });

  it('affiche le message du serveur si la réponse est refusée (404 morceau introuvable)', () => {
    const panel = open([]).componentInstance;
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [new File(['son'], 'b.mp3', { type: 'audio/mpeg' })] });
    panel.choose({ target: input } as unknown as Event);
    panel.submit(input);
    http.expectOne('/api/tracks').flush({ message: "Morceau d'origine introuvable" }, { status: 404, statusText: 'Not Found' });
    expect(panel.uploadError()).toBe("Morceau d'origine introuvable");
    expect(panel.form.enabled).toBe(true);
  });
});
