import { BehaviorSubject } from 'rxjs';

// Capture before router initialization. Also handle mail links opened over a
// previous /access page, where only the fragment changes and no reload occurs.
const current = new BehaviorSubject<string | null>(null);
export const accessLink = current.asObservable();

export function captureAccessLink() {
  if (!/^\/access\/?$/.test(location.pathname) || (!location.hash && !location.search)) return;
  const match = /^#token=([A-Za-z0-9_-]{43})$/.exec(location.hash);
  history.replaceState(history.state, '', '/access');
  current.next(match?.[1] ?? null);
}

export function clearAccessLink() {
  current.next(null);
}
