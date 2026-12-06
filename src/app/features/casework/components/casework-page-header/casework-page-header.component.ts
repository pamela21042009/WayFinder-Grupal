import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';

import { BackButtonComponent } from '../../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../../shared/components/brand-mark/brand-mark.component';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import type { CaseworkPageState } from '../../pages/casework-page.state';

@Component({
  selector: 'app-casework-page-header',
  templateUrl: './casework-page-header.component.html',
  imports: [BackButtonComponent, BrandMarkComponent, IonIcon, PageHeaderComponent, RouterLink],
})
export class CaseworkPageHeaderComponent {
  @Input({ required: true }) view!: string;
  @Input({ required: true }) state!: CaseworkPageState;
}
