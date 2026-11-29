import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../services/auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => controller.verify());

  it('ajoute Authorization: Bearer <token> lorsqu’un token existe', () => {
    auth.token.set('faux-jwt');
    http.get('/api/users/me').subscribe();

    const req = controller.expectOne('/api/users/me');
    expect(req.request.headers.get('Authorization')).toBe('Bearer faux-jwt');
    req.flush({});
  });

  it('n’ajoute pas Authorization sans token', () => {
    auth.token.set(null);
    http.get('/api/health').subscribe();

    const req = controller.expectOne('/api/health');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ status: 'ok' });
  });

  // Ajouté pendant la Mission 8 : ce comportement existait, mais n'était pas testé.
  it('un 401 sur une route protégée (jeton expiré) déconnecte et renvoie vers /login', () => {
    localStorage.setItem('gpc_token', 'jeton-expire');
    auth.token.set('jeton-expire');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    let received = 0;

    http.get('/api/messages').subscribe({ error: (e: HttpErrorResponse) => (received = e.status) });
    controller.expectOne('/api/messages').flush({ message: 'Jeton invalide ou expiré' }, { status: 401, statusText: 'Unauthorized' });

    expect(auth.token()).toBeNull();
    expect(localStorage.getItem('gpc_token')).toBeNull();
    expect(navigate).toHaveBeenCalledWith('/login');
    expect(received).toBe(401); // l'erreur est quand même transmise au composant
  });

  it('un 401 sur /api/auth/login (mauvais mot de passe) ne déconnecte PAS', () => {
    auth.token.set(null);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

    http.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/auth/login').flush({ message: 'Identifiants incorrects' }, { status: 401, statusText: 'Unauthorized' });

    expect(navigate).not.toHaveBeenCalled();
  });
});