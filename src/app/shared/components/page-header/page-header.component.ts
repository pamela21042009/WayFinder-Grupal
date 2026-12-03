import { Component, Input } from '@angular/core';
import { BackButtonComponent } from '../back-button/back-button.component';
import { BrandMarkComponent } from '../brand-mark/brand-mark.component';

@Component({
  selector: 'app-page-header',
  standalone: true,
  imports: [BackButtonComponent, BrandMarkComponent],
  templateUrl: './page-header.component.html',
  styleUrl: './page-header.component.scss',
})
export class PageHeaderComponent {
  @Input() backLink: string | string[] = '/home';
  @Input() backQueryParams: Record<string, string> | null = null;
  @Input() backLabel = 'Volver';
  @Input() brandDestination: string | string[] = '/home';
  @Input() imageSize = 36;
  @Input() headerClass = '';
}
