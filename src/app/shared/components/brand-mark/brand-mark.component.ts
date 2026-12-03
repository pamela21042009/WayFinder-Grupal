import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-brand-mark',
  templateUrl: './brand-mark.component.html',
  imports: [RouterLink],
})
export class BrandMarkComponent {
  @Input() destination: string | string[] = '/home';
  @Input() brandClass = '';
  @Input() imageSize = 44;
}
