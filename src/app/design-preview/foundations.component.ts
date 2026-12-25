import { Component, DOCUMENT, inject, signal, ViewEncapsulation } from '@angular/core';
import { SignedPointsPipe } from '../shared/pipes/signed-points.pipe';

@Component({
  selector: 'app-foundations',
  standalone: true,
  imports: [SignedPointsPipe],
  encapsulation: ViewEncapsulation.None,
  styleUrl: '../../../docs/design-system/system.css',
  template: `
    <main
      class="uts"
      data-testid="uts-foundations-fixture"
      [attr.data-theme]="dark() ? 'dark' : 'light'"
    >
      <div
        class="stack"
        style="max-width: 42rem; margin: auto; padding: var(--space-6) var(--space-4)"
      >
        <header class="group between">
          <h1>UTS DPM · Foundations</h1>
          <button type="button" class="action outline" (click)="dark.set(!dark())">
            {{ dark() ? 'Use light theme' : 'Use dark theme' }}
          </button>
        </header>
        <section aria-labelledby="points-heading">
          <h2 id="points-heading">Point amounts</h2>
          <ul class="numbers" aria-labelledby="points-heading">
            @for (amount of amounts; track amount) {
              <li style="padding: var(--space-3) 0; border-bottom: 1px solid var(--line)">
                {{ amount | signedPoints }}
              </li>
            }
          </ul>
        </section>
      </div>
    </main>
  `,
})
export class FoundationsComponent {
  readonly dark = signal(inject(DOCUMENT).documentElement.getAttribute('data-theme') === 'dark');
  readonly amounts = [2, -1, 0, null];
}
