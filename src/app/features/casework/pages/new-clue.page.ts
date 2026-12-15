import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';

import { DateTimePickerComponent } from '../../../shared/components/date-time-picker/date-time-picker.component';
import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './new-clue.page.html',
  imports: [IonContent, IonIcon, FormsModule, RouterLink, DateTimePickerComponent, CaseworkPageHeaderComponent],
})
export class NewCluePage extends CaseworkPageState {}
