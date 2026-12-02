import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isAuthenticated() || !auth.getRol() || !auth.getUsuarioId()) {
    auth.logout();
    return router.createUrlTree(['/login']);
  }
  return auth.getRol() === 'ADMIN' ? true : router.createUrlTree(['/dashboard']);
};
