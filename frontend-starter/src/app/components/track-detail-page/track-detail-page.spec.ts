import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Track } from '../../shared/models/track.model';
import { User } from '../../shared/models/user.model';
import { AuthService } from '../../shared/services/auth.service';
import { TrackDetailPageComponent } from './track-detail-page';

/** Utilisateur connecté fictif (son id change selon le test). */
const me: User = {
  id: 'u1',
  name: 'Emili',
  email: 'emili@example.com',
  instrument: null,
  bio: '',
  avatarUrl: null,
  createdAt: '2026-11-20',
};

/*
 * Jam Club — Mission 2 : page détail d'un fichier (/tracks/:id).
 * HttpTestingController remplace le backend ; ActivatedRoute est simulé
 * pour fournir l'identifiant « t1 » lu dans l'URL.
 */

const audioTrack: Track = {
  id: 't1',
  ownerId: 'u1',
  title: 'Groove funk',
  originalName: 'groove.mp3',
  mimeType: 'audio/mpeg',
  size: 2_000_000,
  kind: 'audio',
  style: 'funk',
  instrument: 'drums',
  description: '95 BPM',
  visibility: 'private',
  sharedCount: 0,
  replyTo: null,
  createdAt: '2026-11-20T10:00:00Z',
  updatedAt: '2026-11-20T10:00:00Z',
};
const pdfTrack: Track = { ...audioTrack, title: 'Tab blues', originalName: 'tab.pdf', mimeType: 'application/pdf', kind: 'pdf' };

describe('TrackDetailPageComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    // jsdom ne fournit pas URL.createObjectURL : on le simule.
    URL.createObjectURL = vi.fn(() => 'blob:fichier-local');
    URL.revokeObjectURL = vi.fn();

    TestBed.configureTestingModule({
      imports: [TrackDetailPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 't1' }) } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // Mission 7 : dès que la page s'affiche (detectChanges) pour un morceau audio,
    // le panneau « Jam » demande ses réponses. Ce panneau a ses PROPRES tests
    // (jam-panel.spec.ts) : ici on répond simplement « aucune réponse ».
    http.match((r) => r.url.endsWith('/replies')).forEach((req) => req.flush([]));
    http.verify();
    vi.restoreAllMocks();
  });

  /** Ouvre la page et répond aux deux requêtes : informations puis fichier. */
  function open(track: Track) {
    const page = TestBed.createComponent(TrackDetailPageComponent).componentInstance;
    http.expectOne('/api/tracks/t1').flush(track);
    http.expectOne('/api/tracks/t1/file').flush(new Blob(['data'], { type: track.mimeType }));
    return page;
  }

  it('charge les informations puis le fichier audio (URL blob, pas de PDF)', () => {
    const page = open(audioTrack);

    expect(page.track()?.title).toBe('Groove funk');
    expect(page.form.getRawValue()).toEqual({
      title: 'Groove funk',
      style: 'funk',
      instrument: 'drums',
      description: '95 BPM',
      visibility: 'private',
    });
    expect(page.fileUrl()).toBe('blob:fichier-local');
    expect(page.pdfUrl()).toBeNull(); // un fichier audio n'est pas affiché dans l'iframe
  });

  it('un PDF est préparé pour l’iframe (URL autorisée explicitement)', () => {
    const page = open(pdfTrack);
    expect(page.pdfUrl()).not.toBeNull();
  });

  it('un fichier inconnu (404) affiche le message et ne demande pas le fichier', () => {
    const page = TestBed.createComponent(TrackDetailPageComponent).componentInstance;
    http.expectOne('/api/tracks/t1').flush({ message: 'Piste inconnue' }, { status: 404, statusText: 'Not Found' });

    expect(page.error()).toBe('Piste inconnue');
    expect(page.track()).toBeNull();
    http.expectNone('/api/tracks/t1/file');
  });

  it('enregistre les informations modifiées avec PUT ("" devient null, visibilité incluse)', () => {
    const page = open(audioTrack);

    page.form.setValue({ title: ' Groove funky ', style: '', instrument: 'bass', description: '', visibility: 'public' });
    page.form.markAsDirty();
    page.save();
    expect(page.saving()).toBe(true);

    const req = http.expectOne('/api/tracks/t1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      title: 'Groove funky',
      style: null,
      instrument: 'bass',
      description: '',
      visibility: 'public',
    });
    req.flush({ ...audioTrack, title: 'Groove funky', style: null, instrument: 'bass', description: '', visibility: 'public' });

    expect(page.saving()).toBe(false);
    expect(page.track()?.instrument).toBe('bass');
    expect(page.track()?.visibility).toBe('public');
    expect(page.form.pristine).toBe(true);
  });

  // ---------- Jam Club — Mission 3 : auteur ou simple visiteur ----------

  it('isOwner est vrai quand le fichier appartient à l’utilisateur connecté', () => {
    TestBed.inject(AuthService).currentUser.set({ ...me, id: 'u1' });
    const page = open(audioTrack); // ownerId = 'u1'
    expect(page.isOwner()).toBe(true);
  });

  it('le fichier public d’un autre musicien est en lecture seule (pas de formulaire)', () => {
    TestBed.inject(AuthService).currentUser.set({ ...me, id: 'u2' });
    const fixture = TestBed.createComponent(TrackDetailPageComponent);
    http.expectOne('/api/tracks/t1').flush({
      ...audioTrack,
      visibility: 'public',
      owner: { id: 'u1', name: 'Karim', avatarUrl: null },
    });
    http.expectOne('/api/tracks/t1/file').flush(new Blob(['data']));
    fixture.detectChanges();

    const page = fixture.componentInstance;
    const html = fixture.nativeElement as HTMLElement;
    expect(page.isOwner()).toBe(false);
    // Pas de formulaire de MODIFICATION (le formulaire « Répondre » de la Mission 7, lui, est normal).
    expect(html.querySelector('textarea[formcontrolname="description"]')).toBeNull();
    expect(html.querySelector('app-jam-panel')).not.toBeNull(); // on peut répondre à un morceau public
    expect(html.querySelector('button.danger')).toBeNull(); // pas de suppression
    expect(html.textContent).toContain('Karim');
  });

  it('un titre vide bloque l’enregistrement (aucune requête)', () => {
    const page = open(audioTrack);
    page.form.controls.title.setValue('');
    page.save();
    http.expectNone((r) => r.method === 'PUT');
  });

  it('affiche l’erreur du backend si l’enregistrement échoue (400)', () => {
    const page = open(audioTrack);
    page.save();
    http.expectOne('/api/tracks/t1').flush({ message: 'Style invalide' }, { status: 400, statusText: 'Bad Request' });
    expect(page.saveError()).toBe('Style invalide');
  });

  it('la suppression appelle DELETE puis revient à /tracks', () => {
    const page = open(audioTrack);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    page.remove();
    const req = http.expectOne('/api/tracks/t1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(navigate).toHaveBeenCalledWith('/tracks');
  });

  it('annuler la confirmation ne supprime rien', () => {
    const page = open(audioTrack);
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    page.remove();
    http.expectNone((r) => r.method === 'DELETE');
  });

  // ---------- Jam Club — Mission 5 : partage avec des amis ----------

  const karim = { id: 'u2', name: 'Karim', instrument: 'bass' as const, bio: '', avatarUrl: null };
  const lea = { id: 'u3', name: 'Léa', instrument: 'piano' as const, bio: '', avatarUrl: null };

  /** Ouvre la page EN TANT QU'AUTRICE : le panneau Partage se charge (amis + partages). */
  function openAsOwner(shares = [karim]) {
    TestBed.inject(AuthService).currentUser.set({ ...me, id: 'u1' });
    const fixture = TestBed.createComponent(TrackDetailPageComponent);
    http.expectOne('/api/tracks/t1').flush({ ...audioTrack, sharedCount: shares.length });
    http.expectOne('/api/tracks/t1/file').flush(new Blob(['data']));
    fixture.detectChanges(); // déclenche l'effect() qui charge le panneau Partage
    http.expectOne('/api/friends').flush({
      friends: [
        { id: 'f1', user: karim, since: null },
        { id: 'f2', user: lea, since: null },
      ],
      incoming: [],
      outgoing: [],
    });
    http.expectOne('/api/tracks/t1/shares').flush(shares);
    fixture.detectChanges();
    return fixture;
  }

  it('l’autrice voit ses amis, et qui a déjà accès au fichier', () => {
    const fixture = openAsOwner();
    const page = fixture.componentInstance;
    expect(page.friends().map((f) => f.name)).toEqual(['Karim', 'Léa']);
    expect(page.sharedIds().has('u2')).toBe(true);
    expect(page.sharedIds().has('u3')).toBe(false);

    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.share-list li')].map((li) =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(rows[0]).toContain('Retirer l’accès'); // Karim a accès
    expect(rows[1]).toContain('Partager'); // Léa non
  });

  it('« Partager » fait PUT …/shares/:userId et met à jour la liste et le compteur', () => {
    const page = openAsOwner().componentInstance;
    page.toggleShare(lea);
    expect(page.sharingId()).toBe('u3');

    const req = http.expectOne('/api/tracks/t1/shares/u3');
    expect(req.request.method).toBe('PUT');
    req.flush([karim, lea]);

    expect(page.sharingId()).toBe('');
    expect(page.sharedIds().has('u3')).toBe(true);
    expect(page.track()?.sharedCount).toBe(2);
  });

  it('« Retirer l’accès » fait DELETE …/shares/:userId (arrêt du partage)', () => {
    const page = openAsOwner().componentInstance;
    page.toggleShare(karim);

    const req = http.expectOne('/api/tracks/t1/shares/u2');
    expect(req.request.method).toBe('DELETE');
    req.flush([]);

    expect(page.sharedIds().has('u2')).toBe(false);
    expect(page.track()?.sharedCount).toBe(0);
  });

  it('un refus du serveur (400 « qu’avec vos amis ») ne change pas la liste', () => {
    const page = openAsOwner().componentInstance;
    page.toggleShare(lea);
    page.toggleShare(karim); // une action est déjà en cours : ignorée
    http
      .expectOne('/api/tracks/t1/shares/u3')
      .flush({ message: 'Vous ne pouvez partager qu’avec vos amis' }, { status: 400, statusText: 'Bad Request' });
    expect(page.sharingId()).toBe('');
    expect(page.sharedIds().has('u3')).toBe(false);
  });

  it('un ami qui ouvre un fichier PRIVÉ qu’on lui a partagé : « Partagé avec vous », pas de panneau Partage', () => {
    TestBed.inject(AuthService).currentUser.set({ ...me, id: 'u2' });
    const fixture = TestBed.createComponent(TrackDetailPageComponent);
    http.expectOne('/api/tracks/t1').flush({ ...audioTrack, owner: { id: 'u1', name: 'Emili', avatarUrl: null } });
    http.expectOne('/api/tracks/t1/file').flush(new Blob(['data']));
    fixture.detectChanges();

    const page = fixture.componentInstance;
    const html = fixture.nativeElement as HTMLElement;
    expect(page.sharedWithMe()).toBe(true);
    expect(html.textContent).toContain('Partagé avec vous');
    expect(html.querySelector('.share')).toBeNull();
    http.expectNone('/api/tracks/t1/shares'); // la liste des partages n'est jamais demandée
  });
});
