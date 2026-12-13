import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';
import { TurnstileWidgetComponent } from '../../../shared/components/turnstile-widget/turnstile-widget.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './new-report.page.html',
  imports: [IonContent, IonIcon, FormsModule, CaseworkPageHeaderComponent, TurnstileWidgetComponent],
})
export class NewReportPage extends CaseworkPageState {}
