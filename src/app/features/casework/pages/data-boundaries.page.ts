import { Component } from '@angular/core';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './data-boundaries.page.html',
  imports: [IonContent, IonIcon, CaseworkPageHeaderComponent],
})
export class DataBoundariesPage extends CaseworkPageState {}
