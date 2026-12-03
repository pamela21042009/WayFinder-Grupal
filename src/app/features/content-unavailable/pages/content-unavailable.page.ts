import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { banOutline, bulbOutline, homeOutline, imageOutline, searchOutline } from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';

addIcons({ banOutline, bulbOutline, homeOutline, imageOutline, searchOutline });

@Component({
  selector: 'app-content-unavailable',
  templateUrl: './content-unavailable.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, IonContent, IonIcon, RouterLink],
})
export class ContentUnavailablePage {}
