import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { checkmarkCircleOutline } from 'ionicons/icons';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';

addIcons({ checkmarkCircleOutline });

@Component({
  selector: 'app-confirm',
  templateUrl: './confirm.page.html',
  imports: [BrandMarkComponent, IonButton, IonContent, IonIcon, RouterLink],
})
export class ConfirmPage {}
