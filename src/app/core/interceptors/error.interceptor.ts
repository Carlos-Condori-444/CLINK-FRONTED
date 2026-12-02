import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { StorageService } from '../services/storage.service';

export const CONSERVAR_SESION_EN_403 = new HttpContextToken<boolean>(() => false);

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const storage = inject(StorageService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && (err.status === 401 || (err.status === 403 && !req.context.get(CONSERVAR_SESION_EN_403)))) {
        storage.remove('token');
        storage.remove('usuarioId');
        router.navigate(['/login']);
      }
      return throwError(() => err);
    })
  );
};
