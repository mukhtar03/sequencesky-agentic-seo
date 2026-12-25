export type RouteInfo = {
  area: 'marketing' | 'auth' | 'app';
  page: string;
  raw: string;
};

const AUTH_PAGES = new Set(['signin', 'signup', 'forgot-password', 'reset-password', 'verify-email']);

export function parseRoute(hash: string = window.location.hash): RouteInfo {
  const cleaned = hash.replace(/^#/, '');
  if (!cleaned || cleaned === '/') {
    return { area: 'marketing', page: 'home', raw: '/' };
  }
  if (!cleaned.startsWith('/')) {
    return { area: 'marketing', page: 'home', raw: `/${cleaned}` };
  }
  // Support Supabase recovery hash fragments like #/reset-password#access_token=...
  const primary = cleaned.split('#')[0];
  const parts = primary.split('?')[0].split('/').filter(Boolean);
  if (parts[0] === 'app') {
    return {
      area: 'app',
      page: parts[1] || 'overview',
      raw: cleaned,
    };
  }
  if (AUTH_PAGES.has(parts[0])) {
    return {
      area: 'auth',
      page: parts[0],
      raw: cleaned,
    };
  }
  return {
    area: 'marketing',
    page: parts[0] || 'home',
    raw: cleaned,
  };
}

export function navigate(path: string): void {
  const target = path.startsWith('#') ? path : `#${path.startsWith('/') ? path : `/${path}`}`;
  if (window.location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  window.location.hash = target;
}
