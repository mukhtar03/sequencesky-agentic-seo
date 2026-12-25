export interface InteractionState {
  targetRotX: number;
  targetRotY: number;
  velocityX: number;
  velocityY: number;
  pointerX: number;
  pointerY: number;
  dragging: boolean;
}

export function attachAvatarInteractions(
  target: HTMLElement,
  onTap?: () => void,
): { state: InteractionState; dispose: () => void } {
  const state: InteractionState = {
    targetRotX: 0,
    targetRotY: 0,
    velocityX: 0,
    velocityY: 0,
    pointerX: 0,
    pointerY: 0,
    dragging: false,
  };

  let lastX = 0;
  let lastY = 0;
  let downX = 0;
  let downY = 0;

  const onPointerDown = (e: PointerEvent) => {
    state.dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    downX = e.clientX;
    downY = e.clientY;
    target.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    const r = target.getBoundingClientRect();
    if (r.width && r.height) {
      state.pointerX = ((e.clientX - r.left) / r.width - 0.5) * 2;
      state.pointerY = ((e.clientY - r.top) / r.height - 0.5) * 2;
    }
    if (!state.dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    state.velocityY = dx * 0.008;
    state.velocityX = dy * 0.006;
    state.targetRotY += state.velocityY;
    state.targetRotX = Math.max(-0.85, Math.min(0.85, state.targetRotX + state.velocityX));
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!state.dragging) return;
    state.dragging = false;
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (dist < 8) onTap?.();
  };

  const onPointerLeave = () => {
    state.pointerX = 0;
    state.pointerY = 0;
    state.dragging = false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); state.targetRotY -= 0.25; }
    else if (e.key === 'ArrowRight') { e.preventDefault(); state.targetRotY += 0.25; }
    else if (e.key === 'ArrowUp') { e.preventDefault(); state.targetRotX = Math.max(-0.85, state.targetRotX - 0.18); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); state.targetRotX = Math.min(0.85, state.targetRotX + 0.18); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap?.(); }
  };

  target.addEventListener('pointerdown', onPointerDown);
  target.addEventListener('pointermove', onPointerMove, { passive: true });
  target.addEventListener('pointerup', onPointerUp);
  target.addEventListener('pointercancel', onPointerUp);
  target.addEventListener('pointerleave', onPointerLeave, { passive: true });
  target.addEventListener('keydown', onKeyDown);

  return {
    state,
    dispose: () => {
      target.removeEventListener('pointerdown', onPointerDown);
      target.removeEventListener('pointermove', onPointerMove);
      target.removeEventListener('pointerup', onPointerUp);
      target.removeEventListener('pointercancel', onPointerUp);
      target.removeEventListener('pointerleave', onPointerLeave);
      target.removeEventListener('keydown', onKeyDown);
    },
  };
}
