import { DecimalPipe } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';

import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './cases-list.page.html',
  imports: [IonContent, IonIcon, DecimalPipe, RouterLink, BottomNavigationComponent, CaseworkPageHeaderComponent],
})
export class CasesListPage extends CaseworkPageState {}
