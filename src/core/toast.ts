import { escapeHtml } from './utils';

let toastTimer: number | null = null;

export function toast(message: string, variant: 'info' | 'success' | 'warning' | 'error' = 'info'): void {
  let el = document.getElementById('ss-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ss-toast';
    el.className = 'ss-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.dataset.variant = variant;
  el.classList.add('open');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el?.classList.remove('open');
  }, 3600);
}

export interface ModalOptions {
  title: string;
  subtitle?: string;
  bodyHtml: string;
  wide?: boolean;
  onMount?: (container: HTMLElement, close: () => void) => void;
}

export function openModal(opts: ModalOptions): () => void {
  closeModal();
  const backdrop = document.createElement('div');
  backdrop.id = 'ss-modal-backdrop';
  backdrop.className = 'ss-modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', opts.title);
  backdrop.innerHTML = `
    <div class="ss-modal ${opts.wide ? 'ss-modal-wide' : ''}">
      <div class="ss-modal-head">
        <div>
          <h3>${escapeHtml(opts.title)}</h3>
          ${opts.subtitle ? `<p>${escapeHtml(opts.subtitle)}</p>` : ''}
        </div>
        <button type="button" class="ss-icon-btn" id="ss-modal-close" aria-label="Close modal">×</button>
      </div>
      <div class="ss-modal-body" id="ss-modal-body">${opts.bodyHtml}</div>
    </div>
  `;
  document.body.appendChild(backdrop);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', onKey);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  backdrop.querySelector('#ss-modal-close')?.addEventListener('click', closeModal);
  const body = backdrop.querySelector('#ss-modal-body') as HTMLElement;
  opts.onMount?.(body, closeModal);
  const focusTarget = backdrop.querySelector<HTMLElement>('button, input, select, textarea, a');
  focusTarget?.focus();

  return () => {
    document.removeEventListener('keydown', onKey);
    closeModal();
  };
}

export function closeModal(): void {
  document.getElementById('ss-modal-backdrop')?.remove();
}
