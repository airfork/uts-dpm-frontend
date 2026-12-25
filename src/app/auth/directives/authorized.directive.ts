import { Directive, input, TemplateRef, ViewContainerRef, inject, effect } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { Roles } from '../roles.types';

@Directive({ selector: '[appAuthorized]' })
export class AuthorizedDirective {
  readonly roles = input.required<Roles[]>({ alias: 'appAuthorized' });

  constructor() {
    const template = inject(TemplateRef<unknown>);
    const views = inject(ViewContainerRef);
    const auth = inject(AuthService);
    effect(() => {
      const { role, changeRequired } = auth.userData;
      if (!role || changeRequired || !this.roles().includes(role)) views.clear();
      else if (!views.length) views.createEmbeddedView(template);
    });
  }
}
