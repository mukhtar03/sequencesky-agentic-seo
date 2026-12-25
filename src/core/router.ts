export type RouteInfo = {
  area: 'marketing' | 'app';
  page: string;
  raw: string;
};

export function parseRoute(hash: string = window.location.hash): RouteInfo {
  const cleaned = hash.replace(/^#/, '');
  if (!cleaned || cleaned === '/') {
    return { area: 'marketing', page: 'home', raw: '/' };
  }
  if (!cleaned.startsWith('/')) {
    // Anchor link inside home page (e.g. #platform)
    return { area: 'marketing', page: 'home', raw: `/${cleaned}` };
  }
  const parts = cleaned.split('?')[0].split('/').filter(Boolean);
  if (parts[0] === 'app') {
    return {
      area: 'app',
      page: parts[1] || 'overview',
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
