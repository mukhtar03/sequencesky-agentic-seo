import './styles/tokens.css';
import './styles/marketing.css';
import './styles/app.css';
import { navigate, parseRoute } from './core/router';
import { renderMarketingPage } from './views/marketing';
import { renderAuthPage, type AuthPage } from './views/auth';
import { renderAppShell } from './views/app/shell';
import {
  getSessionState,
  isAuthEnforced,
  isAuthenticated,
  restoreSessionOnBoot,
} from './auth/session';

const root = document.getElementById('app');
let activeCleanup: (() => void) | null = null;

function renderCurrentRoute(): void {
  if (!root) return;
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  const route = parseRoute(window.location.hash);

  if (route.area === 'auth') {
    activeCleanup = renderAuthPage(root, route.page as AuthPage);
    return;
  }

  if (route.area === 'app') {
    const s = getSessionState();
    if (isAuthEnforced() && !s.initialized) {
      root.innerHTML = `<div class="auth-page"><main class="auth-main"><div class="auth-card"><h2>Restoring your session…</h2><p class="auth-sub">Validating your Supabase Auth token and workspace memberships.</p></div></main></div>`;
      return;
    }
    if (isAuthEnforced() && !isAuthenticated()) {
      navigate('/signin');
      return;
    }
    activeCleanup = renderAppShell(root, route.page);
    return;
  }

  activeCleanup = renderMarketingPage(root, route.page);
}

// Clear any legacy service worker from earlier browser sessions if present
if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      regs.forEach((reg) => {
        void reg.unregister();
      });
    })
    .catch(() => {
      // ignore
    });
}

window.addEventListener('hashchange', renderCurrentRoute);
renderCurrentRoute();
void restoreSessionOnBoot().then(() => {
  renderCurrentRoute();
});
