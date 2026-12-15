import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './comment-conversion.page.html',
  imports: [IonContent, IonIcon, FormsModule, CaseworkPageHeaderComponent],
})
export class CommentConversionPage extends CaseworkPageState {}
