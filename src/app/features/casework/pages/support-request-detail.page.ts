import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './support-request-detail.page.html',
  imports: [IonContent, IonIcon, RouterLink, CaseworkPageHeaderComponent],
})
export class SupportRequestDetailPage extends CaseworkPageState {}
