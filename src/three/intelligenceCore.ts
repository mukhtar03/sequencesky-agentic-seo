import {
  mountIntelligenceAvatar,
  renderAvatarFallbackSvg,
  type AvatarController,
  type AvatarState,
} from '../avatar/IntelligenceAvatar';

export type CoreMode = 'listening' | 'analyzing' | 'verifying';

export interface CoreController {
  setMode: (mode: CoreMode) => void;
  dispose: () => void;
  isWebGLActive: () => boolean;
}

export function renderFallbackSvg(): string {
  return renderAvatarFallbackSvg();
}

export function mountIntelligenceCore(
  stage: HTMLElement,
  canvas: HTMLCanvasElement,
  options: { reducedMotion?: boolean; onStatusChange?: (status: { webgl: boolean; message: string }) => void } = {},
): CoreController {
  const mapMode = (m: CoreMode): AvatarState =>
    m === 'analyzing' ? 'executing' : m === 'verifying' ? 'verifying' : 'listening';
  const ctrl: AvatarController = mountIntelligenceAvatar(stage, canvas, {
    initialState: 'listening',
    reducedMotion: options.reducedMotion,
    onStatusChange: (s) => options.onStatusChange?.({ webgl: s.webgl, message: s.message }),
  });
  return {
    setMode: (m) => ctrl.setState(mapMode(m)),
    dispose: () => ctrl.dispose(),
    isWebGLActive: () => ctrl.isWebGLActive(),
  };
}
