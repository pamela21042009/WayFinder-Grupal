import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent, IonIcon } from '@ionic/angular';

import { DateTimePickerComponent } from '../../../shared/components/date-time-picker/date-time-picker.component';
import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './moderation-detail.page.html',
  imports: [IonContent, IonIcon, FormsModule, DateTimePickerComponent, CaseworkPageHeaderComponent],
})
export class ModerationDetailPage extends CaseworkPageState {}
