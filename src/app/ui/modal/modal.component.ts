import { CdkTrapFocus } from '@angular/cdk/a11y';
import { afterRenderEffect, Component, ElementRef, input, output, viewChild } from '@angular/core';
import { ModalSize, ModalHeaderStyle } from './modal.types';

let nextId = 0;

@Component({
  selector: 'app-modal',
  templateUrl: './modal.component.html',
  styleUrl: './modal.component.css',
  imports: [CdkTrapFocus],
  host: {
    '(document:keydown.enter)': 'preventHeldActivation($event)',
    '(document:keyup.enter)': 'releaseTrigger()',
  },
})
export class ModalComponent {
  open = input.required<boolean>();
  size = input<ModalSize>('md');
  closeOnBackdrop = input(true);
  closeOnEscape = input(true);
  headerStyle = input<ModalHeaderStyle>('default');

  // eslint-disable-next-line @angular-eslint/no-output-native
  close = output<void>();

  protected readonly id = 'modal-' + ++nextId;
  private trigger: HTMLElement | null = null;
  private readonly modalDialog = viewChild<ElementRef<HTMLDialogElement>>('modalDialog');

  constructor() {
    afterRenderEffect((onCleanup) => {
      const dialog = this.modalDialog()?.nativeElement;
      if (!dialog) return;

      const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.trigger = opener;
      const overflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      dialog.showModal();

      const cancel = dialog.querySelector<HTMLElement>('[data-modal-cancel]');
      const title = dialog.querySelector<HTMLElement>('[data-modal-title]');
      const initial = dialog.scrollHeight > dialog.clientHeight ? title : (cancel ?? title);
      initial?.focus({ preventScroll: true });
      dialog.scrollTop = 0;

      onCleanup(() => {
        dialog.close();
        document.body.style.overflow = overflow;
        if (opener?.isConnected) opener.focus({ preventScroll: true });
      });
    });
  }

  // The browser redirects repeated keydowns to Cancel, then to the restored trigger.
  protected preventHeldActivation(event: Event) {
    if (
      event instanceof KeyboardEvent &&
      event.repeat &&
      (this.open() || event.target === this.trigger)
    )
      event.preventDefault();
  }

  protected releaseTrigger() {
    if (!this.open()) this.trigger = null;
  }

  protected handleEscape(event: Event) {
    event.preventDefault();
    if (this.closeOnEscape()) this.handleClose();
  }

  handleClose() {
    this.close.emit();
  }

  protected handleBackdropClick(event: MouseEvent) {
    if (event.target === event.currentTarget && this.closeOnBackdrop()) this.handleClose();
  }
}
