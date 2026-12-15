import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  try {
    if (await auth.getSession()) return true;
  } catch {
    // If Auth is unavailable or misconfigured, don't let the route appear authenticated.
  }

  return router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
};
