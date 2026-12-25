import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalComponent } from './modal.component';
import { Component, signal } from '@angular/core';

// Test host component to test modal with inputs and outputs
@Component({
  template: `
    <button type="button" class="trigger">Show</button>
    <app-modal
      [open]="isOpen()"
      [size]="size()"
      [closeOnBackdrop]="closeOnBackdrop()"
      [closeOnEscape]="closeOnEscape()"
      (close)="onClose()"
    >
      <div modal-header>Test Modal</div>
      <div modal-body>Modal content</div>
      <div modal-footer>Footer content</div>
    </app-modal>
  `,
  standalone: true,
  imports: [ModalComponent],
})
class TestHostComponent {
  isOpen = signal(false);
  size = signal<'sm' | 'md' | 'lg' | 'xl'>('md');
  closeOnBackdrop = signal(true);
  closeOnEscape = signal(true);
  closeCalled = false;

  onClose(): void {
    this.closeCalled = true;
  }
}

describe('ModalComponent', () => {
  let component: ModalComponent;
  let fixture: ComponentFixture<ModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('Input signals', () => {
    it('should have default size of md', () => {
      expect(component.size()).toBe('md');
    });

    it('should have default closeOnBackdrop of true', () => {
      expect(component.closeOnBackdrop()).toBe(true);
    });

    it('should have default closeOnEscape of true', () => {
      expect(component.closeOnEscape()).toBe(true);
    });
  });

  describe('Output signals', () => {
    it('should emit close event when handleClose is called', () => {
      let closeCalled = false;
      component.close.subscribe(() => {
        closeCalled = true;
      });

      component.handleClose();

      expect(closeCalled).toBe(true);
    });
  });

  describe('Open/close behavior', () => {
    let hostFixture: ComponentFixture<TestHostComponent>;
    let hostComponent: TestHostComponent;

    beforeEach(async () => {
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [TestHostComponent],
      }).compileComponents();

      hostFixture = TestBed.createComponent(TestHostComponent);
      hostComponent = hostFixture.componentInstance;
    });

    it('should not render modal when open is false', () => {
      hostComponent.isOpen.set(false);
      hostFixture.detectChanges();

      const modalElement = hostFixture.nativeElement.querySelector('dialog');
      expect(modalElement).toBeNull();
    });

    it('should render modal when open is true', () => {
      hostComponent.isOpen.set(true);
      hostFixture.detectChanges();

      const modalElement = hostFixture.nativeElement.querySelector('dialog');
      expect(modalElement).toBeTruthy();
    });

    it('should emit close event when close button is clicked', () => {
      hostComponent.isOpen.set(true);
      hostFixture.detectChanges();

      const closeButton = hostFixture.nativeElement.querySelector(
        'button[aria-label="Close modal"]'
      );
      closeButton?.click();
      hostFixture.detectChanges();

      expect(hostComponent.closeCalled).toBe(true);
    });

    it('should emit close event when backdrop is clicked', () => {
      hostComponent.isOpen.set(true);
      hostComponent.closeOnBackdrop.set(true);
      hostFixture.detectChanges();

      const backdrop = hostFixture.nativeElement.querySelector('dialog');
      backdrop?.click();
      hostFixture.detectChanges();

      expect(hostComponent.closeCalled).toBe(true);
    });

    it('should not emit close event when backdrop is clicked and closeOnBackdrop is false', () => {
      hostComponent.isOpen.set(true);
      hostComponent.closeOnBackdrop.set(false);
      hostFixture.detectChanges();

      const backdrop = hostFixture.nativeElement.querySelector('dialog');
      backdrop?.click();
      hostFixture.detectChanges();

      expect(hostComponent.closeCalled).toBe(false);
    });
  });

  describe('Accessibility', () => {
    let hostFixture: ComponentFixture<TestHostComponent>;
    let hostComponent: TestHostComponent;

    beforeEach(async () => {
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [TestHostComponent],
      }).compileComponents();

      hostFixture = TestBed.createComponent(TestHostComponent);
      hostComponent = hostFixture.componentInstance;
    });

    it('names a native modal with a visible title and describes its scope', () => {
      hostComponent.isOpen.set(true);
      hostFixture.detectChanges();

      const dialog = hostFixture.nativeElement.querySelector('dialog');
      expect(dialog?.matches(':modal')).toBeTrue();
      expect(dialog?.closest('[aria-hidden="true"]')).toBeNull();
      const title = document.getElementById(dialog?.getAttribute('aria-labelledby'));
      const scope = document.getElementById(dialog?.getAttribute('aria-describedby'));
      expect(title?.textContent).toContain('Test Modal');
      expect(scope?.textContent).toContain('Modal content');
    });

    it('respects closeOnEscape and lets Angular own dismissal', () => {
      hostComponent.isOpen.set(true);
      hostComponent.closeOnEscape.set(false);
      hostFixture.detectChanges();
      const dialog = hostFixture.nativeElement.querySelector('dialog');
      expect(dialog?.dispatchEvent(new Event('cancel', { cancelable: true }))).toBeFalse();
      expect(hostComponent.closeCalled).toBeFalse();
      hostComponent.closeOnEscape.set(true);
      hostFixture.detectChanges();
      dialog?.dispatchEvent(new Event('cancel', { cancelable: true }));
      expect(hostComponent.closeCalled).toBeTrue();
    });

    it('restores focus and the previous scroll lock on close and releases it on destroy', () => {
      const original = document.body.style.overflow;
      try {
        document.body.style.overflow = 'auto';
        hostFixture.detectChanges();
        const trigger = hostFixture.nativeElement.querySelector('.trigger');
        trigger.focus();
        hostComponent.isOpen.set(true);
        hostFixture.detectChanges();
        trigger.focus();
        expect(document.activeElement).not.toBe(trigger);
        expect(document.body.style.overflow).toBe('hidden');
        hostComponent.isOpen.set(false);
        hostFixture.detectChanges();
        expect(document.activeElement).toBe(trigger);
        expect(document.body.style.overflow).toBe('auto');
        hostComponent.isOpen.set(true);
        hostFixture.detectChanges();
        hostFixture.destroy();
        expect(document.body.style.overflow).toBe('auto');
      } finally {
        document.body.style.overflow = original;
      }
    });
  });
});
