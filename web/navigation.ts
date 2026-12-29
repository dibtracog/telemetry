import { useSyncExternalStore } from 'react';

function refresh() {
  window.dispatchEvent(new Event('telemetry-route'));
}
const router = {
  refresh,
  push(href: string) {
    history.pushState(null, '', href);
    refresh();
  },
};
export const useRouter = () => router;
export function subscribe(callback: () => void) {
  window.addEventListener('popstate', callback);
  window.addEventListener('telemetry-route', callback);
  return () => {
    window.removeEventListener('popstate', callback);
    window.removeEventListener('telemetry-route', callback);
  };
}
export const usePathname = () => useSyncExternalStore(subscribe, () => location.pathname);

export class Redirect {
  href: string;
  constructor(href: string) { this.href = href; }
}
export function redirect(href: string): never { throw new Redirect(href); }
export function notFound(): never { throw new Redirect('/forest'); }
