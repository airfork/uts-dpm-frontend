import { InjectionToken } from '@angular/core';

const eastern = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' });

export function easternDay(instant: Date): string {
  return eastern.format(instant);
}

export const EASTERN_TODAY = new InjectionToken<() => string>('Eastern service day', {
  providedIn: 'root',
  factory: () => () => easternDay(new Date()),
});

// UTC is only a calendar arithmetic workspace. An ISO day never becomes a local instant.
function calendarDate(day: string): Date {
  return new Date(day + 'T00:00:00Z');
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function parseDay(text: string): string | null {
  const day = text.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$1-$2');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith('0000')) return null;
  const date = calendarDate(day);
  return Number.isFinite(date.getTime()) && iso(date) === day ? day : null;
}

export function displayDay(day: string): string {
  return day.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$2/$3/$1');
}

export function shiftDay(day: string, days: number): string {
  const date = calendarDate(day);
  date.setUTCDate(date.getUTCDate() + days);
  return date.getUTCFullYear() > 0 && date.getUTCFullYear() <= 9999 ? iso(date) : day;
}

export function shiftMonth(day: string, months: number): string {
  const date = calendarDate(day);
  const original = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
  date.setUTCDate(Math.min(original, date.getUTCDate()));
  return date.getUTCFullYear() > 0 && date.getUTCFullYear() <= 9999 ? iso(date) : day;
}

const heading = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
});
const fullDay = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'long' });

export function monthView(day: string) {
  const date = calendarDate(day);
  date.setUTCDate(1);
  const first = date.getUTCDay();
  const title = heading.format(date);
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  const days = Array.from({ length: date.getUTCDate() }, (_, index) => {
    date.setUTCDate(index + 1);
    return { value: iso(date), label: fullDay.format(date), number: index + 1 };
  });
  return { first, title, days };
}
