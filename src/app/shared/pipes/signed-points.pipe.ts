import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'signedPoints',
  standalone: true,
})
export class SignedPointsPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable';

    const sign = value > 0 ? '+' : value < 0 ? '−' : '';
    const amount = Math.abs(value);
    return `${sign}${amount} ${amount === 1 ? 'pt' : 'pts'}`;
  }
}
