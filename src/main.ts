import './styles/tokens.css';
import './styles/marketing.css';
import './styles/app.css';
import { parseRoute } from './core/router';
import { renderMarketingPage } from './views/marketing';
import { renderAppShell } from './views/app/shell';

const root = document.getElementById('app');
let activeCleanup: (() => void) | null = null;

function renderCurrentRoute(): void {
  if (!root) return;
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  const route = parseRoute(window.location.hash);
  if (route.area === 'app') {
    activeCleanup = renderAppShell(root, route.page);
  } else {
    activeCleanup = renderMarketingPage(root, route.page);
  }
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
