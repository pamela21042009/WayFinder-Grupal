import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AccountRestrictionService } from '../services/account-restriction.service';

/** UX demonstration only; server authorization must enforce real restrictions. */
export const accountRestrictionGuard: CanActivateFn = (route) => {
  const restrictions = inject(AccountRestrictionService);
  const router = inject(Router);
  const action = route.data['restrictionAction'];
  return restrictions.isActive && (!action || restrictions.restriction?.restrictedActions.includes(action))
    ? router.createUrlTree(['/account/restricted'])
    : true;
};
