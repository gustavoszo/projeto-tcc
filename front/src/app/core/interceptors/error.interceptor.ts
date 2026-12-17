import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { NotificationService } from '../services/notification.service';
import { ApiError } from '../models/api-error.model';

/** Requisições opcionais (ex.: sugestão de categoria): se falharem, a tela segue sem avisar o usuário. */
export const SILENT_ERRORS = new HttpContextToken<boolean>(() => false);

/**
 * Tratamento centralizado de erros HTTP:
 * - 401 -> sessão expirada/inválida, desloga e redireciona ao login
 * - 403 -> sem permissão para o recurso
 * - demais erros -> exibe a mensagem vinda da API (ou uma mensagem genérica)
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const authService = inject(AuthService);
  const notification = inject(NotificationService);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (req.context.get(SILENT_ERRORS)) return throwError(() => error);
      if (error instanceof HttpErrorResponse) {
        const isAuthEndpoint = req.url.includes('/auth/login') || req.url.includes('/auth/register');

        if (error.status === 401) {
          if (isAuthEndpoint) {
            notification.error('E-mail ou senha inválidos.');
          } else {
            notification.error('Sua sessão expirou. Faça login novamente.');
            authService.logout();
            router.navigate(['/login']);
          }
        } else if (error.status === 403) {
          notification.error('Você não tem permissão para realizar essa ação.');
        } else if (error.status === 0) {
          notification.error('Não foi possível conectar à API. Verifique se ela está em execução.');
        } else {
          notification.error(extractMessage(error));
        }
      } else {
        notification.error('Ocorreu um erro inesperado.');
      }

      return throwError(() => error);
    })
  );
};

function extractMessage(error: HttpErrorResponse): string {
  const body = error.error as ApiError | string | undefined;

  if (body && typeof body === 'object') {
    if (body.errors) {
      const firstFieldMessage = Object.values(body.errors)[0];
      if (firstFieldMessage) return firstFieldMessage;
    }
    if (body.message) return body.message;
  }

  if (typeof body === 'string' && body.trim().length > 0) {
    return body;
  }

  return 'Não foi possível concluir a operação.';
}
