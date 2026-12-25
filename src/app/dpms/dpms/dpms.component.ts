import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavbarComponent } from '../../ui/navbar/navbar.component';

@Component({
  selector: 'app-dpms',
  templateUrl: './dpms.component.html',
  imports: [RouterOutlet, NavbarComponent],
  styles: `
    .task-container:has(.m3-workflow) {
      width: 100%;
      max-width: calc(73.125rem + 2rem);
      padding-inline: 1rem;
      margin-block: 1.5rem;
    }
    @media (width <= 40rem) {
      .task-container:has(.m3-workflow) {
        margin-block: 1rem;
      }
    }
  `,
})
export class DpmsComponent {}
