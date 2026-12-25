import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { IdentityLookupComponent } from './identity-lookup.component';

@Component({
  imports: [IdentityLookupComponent, ReactiveFormsModule],
  template: `<app-identity-lookup
    inputId="who"
    label="Driver"
    [options]="drivers()"
    [formControl]="driver"
  />`,
})
class HostComponent {
  readonly driver = new FormControl<number | null>(null, Validators.required);
  readonly drivers = signal([
    { id: 11, label: 'Alex Kim', detail: 'Driver 11' },
    { id: 12, label: 'Alex Kim', detail: 'Driver 12' },
  ]);
}

describe('Explicit lookup by ID', () => {
  it('rejects a missing restored ID and withdraws a retired choice without stale text', () => {
    const fixture = TestBed.createComponent(HostComponent);
    const { driver, drivers } = fixture.componentInstance;
    fixture.detectChanges();
    driver.setValue(99);
    fixture.detectChanges();
    expect(driver.invalid).toBeTrue();
    driver.setValue(11);
    fixture.detectChanges();
    expect(driver.valid).toBeTrue();
    drivers.update((rows) => rows.filter((row) => row.id !== 11));
    fixture.detectChanges();
    expect(driver.value).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Driver 11');
  });

  it('follows the active ID through reorder, clears on any edit and resets stale text', () => {
    const fixture = TestBed.createComponent(HostComponent);
    const { driver, drivers } = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    const input = root.querySelector('input')!;
    const key = (key: string) => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      fixture.detectChanges();
    };
    key('ArrowDown');
    const active = input.getAttribute('aria-activedescendant');
    drivers.update((rows) => [...rows].reverse());
    fixture.detectChanges();
    expect(input.getAttribute('aria-activedescendant')).toBe(active);
    expect(root.querySelector('[aria-selected="true"]')?.getAttribute('aria-posinset')).toBe('2');
    key('Enter');
    expect(driver.value).toBe(11);
    const choice = root.querySelector<HTMLButtonElement>('.choice')!;
    expect(choice.textContent).toContain('Driver 11');
    choice.click();
    fixture.detectChanges();
    input.value = 'Alex Kim';
    input.dispatchEvent(new Event('input'));
    expect(driver.value).toBeNull();
    key('Enter');
    expect(driver.invalid).toBeTrue();
    key('ArrowDown');
    drivers.update((rows) => rows.filter((row) => row.id !== 12));
    fixture.detectChanges();
    expect(input.hasAttribute('aria-activedescendant')).toBeFalse();
    key('Enter');
    expect(driver.value).toBeNull();
    driver.reset();
    fixture.detectChanges();
    expect(input.value).toBe('');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    driver.disable();
    fixture.detectChanges();
    expect(input.disabled).toBeTrue();
  });
});
