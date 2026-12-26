import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LedgerComponent } from './ledger.component';

@Component({
  imports: [LedgerComponent],
  template: `
    <app-ledger [records]="records" [selectedId]="selection()" [detailActions]="actions" />
    <ng-template #actions><a href="/next">View next step</a></ng-template>
  `,
})
class WithActionsComponent {
  records = [
    {
      id: '1',
      reference: 'R1',
      shiftDate: 'Apr 3',
      name: 'Type',
      block: '1',
      points: 0,
      notes: '',
    },
  ];
  selection = signal<string | null>(null);
}

describe('LedgerComponent', () => {
  const records = Array.from({ length: 21 }, (_, index) => ({
    id: String(index),
    reference: 'DPM-' + index,
    shiftDate: 'Dec 1, 2026',
    name: 'Same label',
    block: '14',
    points: index === 0 ? 0 : null,
    notes: 'Notes for ' + index,
  }));

  it('restores the collapsed reading position from a fresh list and reports paging', () => {
    const fixture = TestBed.createComponent(LedgerComponent);
    const el: HTMLElement = fixture.nativeElement;
    const moved = jasmine.createSpy();
    fixture.componentInstance.positionChange.subscribe(moved);
    fixture.componentRef.setInput('records', records);
    fixture.componentRef.setInput('restoreId', '15');
    fixture.detectChanges();
    expect(el.querySelector('.record:focus')?.textContent).toContain('DPM-15');
    expect(el.querySelector('.record[aria-expanded=true]')).toBeNull();
    el.querySelector<HTMLButtonElement>('[aria-label="Next page"]')!.click();
    fixture.detectChanges();
    expect(moved).toHaveBeenCalledWith('20');
    expect(el.querySelector('.record:focus')?.textContent).toContain('DPM-20');
  });

  it('keeps personal page-size changes local by default', () => {
    const fixture = setup();
    const page = jasmine.createSpy();
    fixture.componentInstance.pageRequest.subscribe(page);
    const size = fixture.nativeElement.querySelector('.page-size') as HTMLSelectElement;
    size.value = '25';
    size.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(page).not.toHaveBeenCalled();
    expect(fixture.componentInstance.desktopSize()).toBe(25);
    expect(fixture.nativeElement.querySelector('.record:focus')?.textContent).toContain('DPM-20');
  });

  it('shows an optional action only within a confirmed expanded row', () => {
    const fixture = TestBed.createComponent(WithActionsComponent);
    const el: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    expect(el.querySelector('a')).toBeNull();
    fixture.componentInstance.selection.set('1');
    fixture.detectChanges();
    expect(el.querySelector('.extra a')?.textContent).toContain('View next step');
    fixture.componentInstance.selection.set('missing');
    fixture.detectChanges();
    expect(el.querySelector('a')).toBeNull();
  });

  function setup() {
    const fixture = TestBed.createComponent(LedgerComponent);
    fixture.componentRef.setInput('records', records);
    fixture.componentRef.setInput('selectedId', '20');
    fixture.detectChanges();
    return fixture;
  }

  it('keeps the same ID on reorder and discards stale details after removal', () => {
    const fixture = setup();
    const element: HTMLElement = fixture.nativeElement;
    const expanded = () => element.querySelector('.record[aria-expanded="true"]');
    expect(element.querySelector('[role=status]')?.textContent).toContain('21–21 of 21');
    expect(expanded()?.textContent).toContain('DPM-20');
    fixture.componentRef.setInput('records', [...records].reverse());
    fixture.detectChanges();
    expect(element.querySelector('[role=status]')?.textContent).toContain('1–10 of 21');
    expect(expanded()?.textContent).toContain('DPM-20');
    fixture.componentRef.setInput('records', records.slice(0, 20));
    fixture.detectChanges();
    expect(expanded()).toBeNull();
    expect(element.textContent).not.toContain('Notes for 20');
    expect(element.textContent).toContain('This record is unavailable.');
    expect(element.querySelector('.notice button')).toBe(document.activeElement);
    expect(element.querySelector('.record:focus')).toBeNull();
  });

  it('clamps shrinking pages, keeps zero distinct from unavailable and handles empty results', () => {
    const fixture = setup();
    const element: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('selectedId', null);
    fixture.componentRef.setInput('records', records.slice(0, 2));
    fixture.detectChanges();
    expect(element.querySelector('[role=status]')?.textContent).toContain('1–2 of 2');
    expect(element.querySelectorAll('.amount')[0].textContent).toContain('0 pts');
    expect(element.querySelectorAll('.amount')[1].textContent).toContain('Unavailable');
    fixture.componentRef.setInput('records', []);
    fixture.detectChanges();
    expect(element.textContent).toContain('No records.');
    expect(element.querySelector('.pager')).toBeNull();
  });
});
