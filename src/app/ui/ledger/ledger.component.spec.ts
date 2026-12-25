import { TestBed } from '@angular/core/testing';
import { LedgerComponent } from './ledger.component';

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
