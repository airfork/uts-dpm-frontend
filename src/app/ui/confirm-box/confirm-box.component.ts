import { Component, input, model, output } from '@angular/core';
import { ModalComponent } from '../modal/modal.component';

@Component({
  selector: 'app-confirm-box',
  templateUrl: './confirm-box.component.html',
  imports: [ModalComponent],
})
export class ConfirmBoxComponent {
  isOpen = model.required<boolean>();
  title = input('Are you sure?');
  message = input.required<string>();
  confirmText = input<string>('');
  outputKey = input<string>('');
  onConfirm = input<() => void>();

  confirmed = output<string>();

  confirm() {
    if (!this.isOpen()) return;
    this.confirmed.emit(this.outputKey());
    this.isOpen.set(false);

    const onConfirm = this.onConfirm();
    if (onConfirm) onConfirm();
  }

  requestClose() {
    this.isOpen.set(false);
  }
}
