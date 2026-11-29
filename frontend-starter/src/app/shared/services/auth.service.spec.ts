import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('login() fait POST /api/auth/login avec {email, password} puis mémorise token et utilisateur', () => {
    service.login('demo@example.com', 'secret123').subscribe();

    const req = http.expectOne('/api/auth/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'demo@example.com', password: 'secret123' });

    req.flush({
      token: 'faux-jwt',
      user: { id: 'u1', name: 'Demo', email: 'demo@example.com', createdAt: '2026-01-01' },
    });

    expect(service.token()).toBe('faux-jwt');
    expect(service.currentUser()?.name).toBe('Demo');
    expect(localStorage.getItem('gpc_token')).toBe('faux-jwt');
  });

  // ---------- Jam Club — Mission 1 : profil du musicien ----------

  const musician = {
    id: 'u1',
    name: 'Emili',
    email: 'emili@example.com',
    instrument: 'drums' as const,
    bio: 'Batteuse',
    avatarUrl: null,
    createdAt: '2026-11-20',
  };

  it('update() fait PUT /api/users/me avec les champs modifiés puis met à jour currentUser', () => {
    service.update({ instrument: 'drums', bio: 'Batteuse' }).subscribe();

    const req = http.expectOne('/api/users/me');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ instrument: 'drums', bio: 'Batteuse' });
    req.flush(musician);

    expect(service.currentUser()?.instrument).toBe('drums');
    expect(service.currentUser()?.bio).toBe('Batteuse');
  });

  it('uploadAvatar() envoie un FormData avec le champ « avatar » puis met à jour currentUser', () => {
    const file = new File(['png'], 'moi.png', { type: 'image/png' });
    service.uploadAvatar(file).subscribe();

    const req = http.expectOne('/api/users/me/avatar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBeInstanceOf(FormData);
    expect((req.request.body as FormData).get('avatar')).toBe(file);
    req.flush({ ...musician, avatarUrl: '/api/users/u1/avatar?v=1' });

    expect(service.currentUser()?.avatarUrl).toBe('/api/users/u1/avatar?v=1');
  });

  it('register() n’envoie plus de rôle : seulement {name, email, password}', () => {
    service.register('Emili', 'emili@example.com', '12345678').subscribe();

    const req = http.expectOne('/api/auth/register');
    expect(req.request.body).toEqual({ name: 'Emili', email: 'emili@example.com', password: '12345678' });
    req.flush({ token: 'faux-jwt', user: musician });
  });
});