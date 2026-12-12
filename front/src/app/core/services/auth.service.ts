import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  LoginRequest,
  RegisterRequest,
  RegisterResponse,
} from '../models/auth.model';
import { decodeJwtPayload, isJwtExpired } from '../utils/jwt.util';

const TOKEN_STORAGE_KEY = 'tcc_auth_token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly baseUrl = `${environment.apiUrl}/auth`;

  /** Fonte única de verdade do token: um signal, lido no boot a partir do localStorage. */
  private readonly tokenSignal = signal<string | null>(this.readValidTokenFromStorage());

  readonly isAuthenticated = computed(() => this.tokenSignal() !== null);

  readonly currentUserEmail = computed(() => {
    const token = this.tokenSignal();
    if (!token) return null;
    return decodeJwtPayload(token)?.sub ?? null;
  });

  login(dto: LoginRequest): Observable<string> {
    // A API responde com o token JWT como texto puro (não é um JSON),
    // então o responseType precisa ser 'text' para não quebrar o parser.
    return this.http
      .post(`${this.baseUrl}/login`, dto, { responseType: 'text' })
      .pipe(tap((token) => this.setToken(token)));
  }

  register(dto: RegisterRequest): Observable<RegisterResponse> {
    return this.http.post<RegisterResponse>(`${this.baseUrl}/register`, dto);
  }

  logout(): void {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    this.tokenSignal.set(null);
    this.router.navigate(['/login']);
  }

  getToken(): string | null {
    return this.tokenSignal();
  }

  private setToken(token: string): void {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    this.tokenSignal.set(token);
  }

  private readValidTokenFromStorage(): string | null {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token || isJwtExpired(token)) {
      if (token) localStorage.removeItem(TOKEN_STORAGE_KEY);
      return null;
    }
    return token;
  }
}
