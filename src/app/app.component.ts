import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { ThemeService } from './ui/theme/theme.service';

@Component({
  host: { class: 'uts', '[attr.data-theme]': 'theme.current()' },
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
  imports: [RouterOutlet],
})
export class AppComponent {
  readonly theme = inject(ThemeService);
}
