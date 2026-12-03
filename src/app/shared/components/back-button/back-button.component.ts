import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowBackOutline } from 'ionicons/icons';

addIcons({ arrowBackOutline });

export type BackButtonVariant = 'small' | 'medium' | 'large' | 'outlined-large' | 'hero';

@Component({
  selector: 'app-back-button',
  standalone: true,
  imports: [IonIcon, RouterLink],
  template: `
    @if (routerLink) {
      <a class="back-control" [class.hero-control]="variant === 'hero'" [class.small-control]="variant === 'small'" [class.large-control]="variant === 'large'" [class.outlined-large-control]="variant === 'outlined-large'" [routerLink]="routerLink" [queryParams]="queryParams" [attr.aria-label]="ariaLabel">
        <ion-icon name="arrow-back-outline" aria-hidden="true"></ion-icon>
      </a>
    } @else {
      <button class="back-control" [class.hero-control]="variant === 'hero'" [class.small-control]="variant === 'small'" [class.large-control]="variant === 'large'" [class.outlined-large-control]="variant === 'outlined-large'" type="button" [attr.aria-label]="ariaLabel" (click)="pressed.emit()">
        <ion-icon name="arrow-back-outline" aria-hidden="true"></ion-icon>
      </button>
    }
  `,
  styleUrl: './back-button.component.scss',
})
export class BackButtonComponent {
  @Input() ariaLabel = 'Volver';
  @Input() variant: BackButtonVariant = 'medium';
  @Input() routerLink: string | (string | number)[] | null = null;
  @Input() queryParams: Record<string, string> | null = null;
  @Output() pressed = new EventEmitter<void>();
}
