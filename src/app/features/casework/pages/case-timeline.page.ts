import { Component } from '@angular/core';
import { UpperCasePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './case-timeline.page.html',
  imports: [IonContent, IonIcon, RouterLink, UpperCasePipe, CaseworkPageHeaderComponent],
})
export class CaseTimelinePage extends CaseworkPageState {}
