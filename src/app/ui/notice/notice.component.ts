import { Component, input } from '@angular/core';

@Component({
  selector: 'app-notice',
  template: `
    <div class="notice">
      <p role="status" aria-atomic="true">{{ failure() ? '' : message() }}</p>
      <p role="alert" aria-atomic="true">{{ failure() ? message() : '' }}</p>
      <ng-content />
    </div>
  `,
  styles: `
    [role='alert'] {
      color: var(--issue);
    }
  `,
})
export class NoticeComponent {
  readonly message = input.required<string>();
  readonly failure = input(false);
}
