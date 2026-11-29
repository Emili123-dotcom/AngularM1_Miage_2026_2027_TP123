import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProfilePageComponent } from './profile-page';

/*
 * Jam Club — Mission 1 : tests de la page « Mon profil de musicien ».
 * HttpTestingController intercepte les requêtes : aucun backend n'est lancé.
 */

const musician = {
  id: 'u1',
  name: 'Emili Merahi',
  email: 'emili@example.com',
  instrument: null,
  bio: '',
  avatarUrl: null,
  createdAt: '2026-11-20T10:00:00Z',
};

/** Répond au GET /api/users/me lancé par le constructeur de la page. */
function flushProfile(http: HttpTestingController, user: object = musician) {
  http.expectOne((r) => r.url === '/api/users/me' && r.method === 'GET').flush(user);
}

/** Simule le choix d'un fichier dans <input type="file">. */
function fileEvent(file: File): Event {
  const input = document.createElement('input');
  input.type = 'file';
  Object.defineProperty(input, 'files', { value: [file] });
  return { target: input } as unknown as Event;
}

describe('ProfilePageComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [ProfilePageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('charge le profil à l’ouverture et remplit le formulaire (instrument null → « Non précisé »)', () => {
    const page = TestBed.createComponent(ProfilePageComponent).componentInstance;
    flushProfile(http, { ...musician, instrument: 'drums', bio: 'Batteuse' });

    expect(page.form.getRawValue()).toEqual({ name: 'Emili Merahi', instrument: 'drums', bio: 'Batteuse' });
    expect(page.form.pristine).toBe(true);
    expect(page.initials()).toBe('EM');

    // Instrument absent : la liste déroulante affiche « Non précisé » ('').
    page.load();
    flushProfile(http);
    expect(page.form.controls.instrument.value).toBe('');
  });

  it('enregistre nom, instrument et bio avec PUT /api/users/me ("" devient null)', () => {
    const page = TestBed.createComponent(ProfilePageComponent).componentInstance;
    flushProfile(http);

    page.form.setValue({ name: '  Emili  ', instrument: 'guitar', bio: ' Guitariste rock ' });
    page.form.markAsDirty();
    page.save();
    expect(page.saving()).toBe(true);

    const req = http.expectOne('/api/users/me');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ name: 'Emili', instrument: 'guitar', bio: 'Guitariste rock' });
    req.flush({ ...musician, name: 'Emili', instrument: 'guitar', bio: 'Guitariste rock' });

    expect(page.saving()).toBe(false);
    expect(page.success()).toBe('Profil mis à jour.');
    expect(page.auth.currentUser()?.instrument).toBe('guitar');

    // Revenir à « Non précisé » envoie instrument: null.
    page.form.controls.instrument.setValue('');
    page.save();
    const reset = http.expectOne('/api/users/me');
    expect(reset.request.body.instrument).toBeNull();
    reset.flush(musician);
  });

  it('une bio de plus de 300 caractères bloque l’envoi (aucune requête)', () => {
    const page = TestBed.createComponent(ProfilePageComponent).componentInstance;
    flushProfile(http);

    page.form.controls.bio.setValue('a'.repeat(301));
    page.save();

    expect(page.form.controls.bio.hasError('maxlength')).toBe(true);
    http.expectNone('/api/users/me'); // aucun PUT n'est parti
  });

  it('affiche le message du backend si l’enregistrement échoue (400)', () => {
    const page = TestBed.createComponent(ProfilePageComponent).componentInstance;
    flushProfile(http);

    page.save();
    http
      .expectOne('/api/users/me')
      .flush({ message: 'Instrument invalide' }, { status: 400, statusText: 'Bad Request' });

    expect(page.saving()).toBe(false);
    expect(page.error()).toBe('Instrument invalide');
  });

  it('envoie la photo choisie avec POST /api/users/me/avatar', () => {
    const page = TestBed.createComponent(ProfilePageComponent).componentInstance;
    flushProfile(http);

    page.onAvatarSelected(fileEvent(new File(['png'], 'moi.png', { type: 'image/png' })));
    expect(page.uploadingAvatar()).toBe(true);

    const req = http.expectOne('/api/users/me/avatar');
    expect(req.request.method).toBe('POST');
    expect((req.request.body as FormData).get('avatar')).toBeInstanceOf(File);
    req.flush({ ...musician, avatarUrl: '/api/users/u1/avatar?v=2' });

    expect(page.uploadingAvatar()).toBe(false);
    expect(page.success()).toBe('Photo de profil mise à jour.');
    expect(page.auth.currentUser()?.avatarUrl).toBe('/api/users/u1/avatar?v=2');
  });

  it('refuse côté navigateur un fichier qui n’est pas une image, ou trop lourd', () => {
    const page = TestBed.createComponent(ProfilePageComponent).componentInstance;
    flushProfile(http);

    page.onAvatarSelected(fileEvent(new File(['%PDF'], 'cv.pdf', { type: 'application/pdf' })));
    expect(page.error()).toContain('Format d’image non accepté');

    const huge = new File(['x'], 'enorme.png', { type: 'image/png' });
    Object.defineProperty(huge, 'size', { value: 6 * 1024 * 1024 });
    page.onAvatarSelected(fileEvent(huge));
    expect(page.error()).toContain('5 Mo maximum');

    http.expectNone('/api/users/me/avatar'); // aucun envoi
  });
});
