import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './complaint-form.page.html',
  imports: [IonContent, IonIcon, FormsModule, RouterLink, CaseworkPageHeaderComponent],
})
export class ComplaintFormPage extends CaseworkPageState {}
