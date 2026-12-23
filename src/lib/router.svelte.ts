// Tiny history-based router. The app is a handful of views; state that
// should be shareable (explorer settings) lives in the query string.

export type Route = 'home' | 'explore' | 'about' | 'women-in-space' | 'nations-in-space' | 'generations-in-space';

const PATHS: Record<Route, string> = {
  home: '/',
  explore: '/explore',
  about: '/about',
  // Story pages live at a plain slug each.
  'women-in-space': '/women-in-space',
  'nations-in-space': '/nations-in-space',
  'generations-in-space': '/generations-in-space',
};
/** Pages that became views of the explorer. Their old addresses still work. */
const MOVED: Record<string, Record<string, string>> = { '/missions': { view: 'missions' }, '/people': { view: 'people' } };

// Vite's base URL ('/' locally, '/population-of-space/' on GitHub Pages), without the trailing slash.
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

const pathOf = (pathname: string) => (pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname).replace(/\/+$/, '') || '/';
function parse(): Route {
  const p = pathOf(location.pathname);
  if (MOVED[p]) {
    const params = new URLSearchParams({ ...MOVED[p], ...Object.fromEntries(new URLSearchParams(location.search)) });
    history.replaceState(null, '', `${BASE}${PATHS.explore}?${params}`);
    return 'explore';
  }
  return (Object.keys(PATHS) as Route[]).find((r) => PATHS[r] === p) ?? 'home';
}

class Router {
  route = $state<Route>(parse());
  query = $state<URLSearchParams>(new URLSearchParams(location.search));
  /** Counts navigations, so that a view starts afresh when another address of its own is opened. */
  visit = $state(0);

  constructor() {
    window.addEventListener('popstate', () => this.sync());
  }
  private sync() {
    this.visit++;
    this.route = parse();
    this.query = new URLSearchParams(location.search);
  }
  href(route: Route, params?: Record<string, string>) {
    const qs = params ? new URLSearchParams(params).toString() : '';
    return BASE + PATHS[route] + (qs ? `?${qs}` : '');
  }
  go(route: Route, params?: Record<string, string>) {
    history.pushState(null, '', this.href(route, params));
    this.sync();
    window.scrollTo({ top: 0 });
  }
  /** Update the query string in place without adding a history entry. */
  replaceQuery(params: Record<string, string>) {
    const qs = new URLSearchParams(params).toString();
    history.replaceState(null, '', BASE + PATHS[this.route] + (qs ? `?${qs}` : ''));
    this.query = new URLSearchParams(qs);
  }
  /** Intercepts clicks on in-app links so they don't reload the page. */
  onclick = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return;
    e.preventDefault();
    history.pushState(null, '', url.pathname + url.search);
    this.sync();
    window.scrollTo({ top: 0 });
  };
}

export const router = new Router();
