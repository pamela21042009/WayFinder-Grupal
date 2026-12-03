import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addCircleOutline,
  calendarOutline,
  chatbubbleEllipsesOutline,
  heartOutline,
  helpCircleOutline,
  informationCircleOutline,
  lockClosedOutline,
  megaphoneOutline,
  searchOutline,
  shieldCheckmarkOutline,
  timeOutline,
  warningOutline,
} from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { AccountRestrictionService, type RestrictionAction } from '../../../core/services/account-restriction.service';

addIcons({
  addCircleOutline,
  calendarOutline,
  chatbubbleEllipsesOutline,
  heartOutline,
  helpCircleOutline,
  informationCircleOutline,
  lockClosedOutline,
  megaphoneOutline,
  searchOutline,
  shieldCheckmarkOutline,
  timeOutline,
  warningOutline,
});

interface RestrictedFeature {
  label: string;
  icon: string;
}

@Component({
  selector: 'app-restricted-account',
  templateUrl: './restricted-account.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, IonContent, IonIcon, RouterLink],
})
export class RestrictedAccountPage {
  private readonly router = inject(Router);
  readonly restriction = inject(AccountRestrictionService);
  private readonly featureLabels: Record<RestrictionAction, RestrictedFeature> = {
    search: { label: 'Buscar personas y casos', icon: 'search-outline' },
    'publish-case': { label: 'Registrar o editar casos', icon: 'add-circle-outline' },
    'publish-update': { label: 'Publicar actualizaciones de casos', icon: 'megaphone-outline' },
    comment: { label: 'Comentar publicaciones', icon: 'chatbubble-ellipses-outline' },
    message: { label: 'Enviar mensajes', icon: 'chatbubble-ellipses-outline' },
    like: { label: 'Dar Me gusta', icon: 'heart-outline' },
  };

  get isRestricted(): boolean { return this.restriction.isActive; }
  get restrictedFeatures(): RestrictedFeature[] {
    return (this.restriction.restriction?.restrictedActions ?? []).map((action) => this.featureLabels[action]);
  }
  get endDate(): string {
    const date = this.restriction.restriction?.endsAt;
    return date ? new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(date)) : '';
  }
  get reviewRequested(): boolean { return this.restriction.restriction?.status === 'review-requested'; }

  requestReview(): void {
    void this.router.navigate(['/help'], { queryParams: { supportTopic: 'restriction-review' } });
  }
}
