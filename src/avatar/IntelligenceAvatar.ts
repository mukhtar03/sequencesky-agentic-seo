import { AVATAR_STATES, type AvatarState } from './states';
import { createMicroSurfaceTexture, createVolumetricShellMaterial } from './materials';
import { attachAvatarInteractions } from './interactions';

export type { AvatarState };

export interface AvatarController {
  setState: (next: AvatarState) => void;
  getState: () => AvatarState;
  dispose: () => void;
  isWebGLActive: () => boolean;
}

export interface AvatarOptions {
  initialState?: AvatarState;
  reducedMotion?: boolean;
  onTap?: () => void;
  onStatusChange?: (status: { webgl: boolean; state: AvatarState; message: string }) => void;
}

function detectWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') || probe.getContext('webgl') || probe.getContext('experimental-webgl'));
  } catch {
    return false;
  }
}

export function renderAvatarFallbackSvg(): string {
  return `
    <div class="core-fallback" role="img" aria-label="SequenceSky Intelligence Avatar (2D fallback visual)">
      <svg viewBox="0 0 360 360" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <radialGradient id="ss-av-glow" cx="50%" cy="46%" r="54%">
            <stop offset="0%" stop-color="#e2e8f0" stop-opacity="0.88"/>
            <stop offset="30%" stop-color="#8b5cf6" stop-opacity="0.52"/>
            <stop offset="72%" stop-color="#1e1535" stop-opacity="0.18"/>
            <stop offset="100%" stop-color="#08070c" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="ss-av-core" cx="35%" cy="28%" r="68%">
            <stop offset="0%" stop-color="#f1f5f9"/>
            <stop offset="28%" stop-color="#a78bfa"/>
            <stop offset="68%" stop-color="#312059"/>
            <stop offset="100%" stop-color="#0f0b1d"/>
          </radialGradient>
          <linearGradient id="ss-av-fil" x1="0" y1="0" x2="360" y2="360">
            <stop offset="0%" stop-color="#c4b5fd" stop-opacity="0.85"/>
            <stop offset="50%" stop-color="#7dd3fc" stop-opacity="0.55"/>
            <stop offset="100%" stop-color="#e2e8f0" stop-opacity="0.72"/>
          </linearGradient>
        </defs>
        <circle cx="180" cy="180" r="158" fill="url(#ss-av-glow)"/>
        <g class="fallback-spin-slow">
          <ellipse cx="180" cy="180" rx="126" ry="48" transform="rotate(-28 180 180)" stroke="url(#ss-av-fil)" stroke-width="1.3"/>
          <ellipse cx="180" cy="180" rx="126" ry="48" transform="rotate(32 180 180)" stroke="url(#ss-av-fil)" stroke-width="0.9" stroke-opacity="0.55"/>
        </g>
        <g class="fallback-spin-rev">
          <circle cx="180" cy="180" r="108" stroke="rgba(125,211,252,0.28)" stroke-width="1" stroke-dasharray="5 9"/>
        </g>
        <ellipse cx="180" cy="180" rx="74" ry="82" fill="url(#ss-av-core)" stroke="rgba(226,232,240,0.42)" stroke-width="1.2"/>
        <polygon points="180,126 218,180 180,234 142,180" fill="rgba(125,211,252,0.12)" stroke="rgba(226,232,240,0.52)" stroke-width="1"/>
        <circle cx="180" cy="180" r="10" fill="#bae6fd"/>
      </svg>
    </div>
  `;
}

export function mountIntelligenceAvatar(
  stage: HTMLElement,
  canvas: HTMLCanvasElement,
  options: AvatarOptions = {},
): AvatarController {
  let disposed = false;
  let webglActive = false;
  let currentState: AvatarState = options.initialState ?? 'listening';
  const cleanupFns: Array<() => void> = [];

  canvas.setAttribute('tabindex', '0');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `SequenceSky Intelligence Avatar — ${AVATAR_STATES[currentState].label}. Drag to rotate or press Enter to focus command bar.`);
  canvas.style.touchAction = 'pan-y';

  const interactions = attachAvatarInteractions(canvas, options.onTap);
  cleanupFns.push(interactions.dispose);

  const activateFallback = (reason: string) => {
    if (disposed) return;
    webglActive = false;
    stage.classList.add('core-fallback-active');
    canvas.style.display = 'none';
    options.onStatusChange?.({ webgl: false, state: currentState, message: reason });
  };

  stage.dataset.mode = currentState;

  const reduceMotion =
    options.reducedMotion ??
    (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  if (!detectWebGL()) {
    activateFallback('2D interactive view active — WebGL is unavailable on this browser.');
    return {
      setState: (next) => {
        currentState = next;
        stage.dataset.mode = next;
      },
      getState: () => currentState,
      dispose: () => { disposed = true; cleanupFns.forEach((fn) => fn()); },
      isWebGLActive: () => false,
    };
  }

  let applyState = (next: AvatarState) => {
    currentState = next;
    stage.dataset.mode = next;
    canvas.setAttribute('aria-label', `SequenceSky Intelligence Avatar — ${AVATAR_STATES[next].label}: ${AVATAR_STATES[next].description}`);
  };

  import('three')
    .then((THREE) => {
      if (disposed) return;
      const isMobile = window.innerWidth < 768;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !isMobile, powerPreference: 'default' });
      } catch {
        activateFallback('2D interactive view active — GPU rendering could not initialize.');
        return;
      }

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
      camera.position.set(0, 0, 8.0);

      const root = new THREE.Group();
      scene.add(root);

      // Studio lighting: restrained silver, violet & ice-cyan rim
      scene.add(new THREE.AmbientLight(0x94a3b8, 0.85));
      const key = new THREE.PointLight(0xe2e8f0, 44, 24);
      key.position.set(3.4, 3.8, 4.6);
      scene.add(key);
      const cyanRim = new THREE.PointLight(0x7dd3fc, 34, 18);
      cyanRim.position.set(-3.6, -1.6, 2.8);
      scene.add(cyanRim);
      const violetRim = new THREE.PointLight(0x8b5cf6, 38, 18);
      violetRim.position.set(0.4, 2.6, -3.6);
      scene.add(violetRim);

      // 1. Sculpted obsidian-silver inner neural crystal (octahedral prism)
      const bumpTex = createMicroSurfaceTexture(THREE);
      const crystalGeo = new THREE.OctahedronGeometry(0.76, 1);
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: 0x262038,
        emissive: AVATAR_STATES[currentState].innerEmissive,
        emissiveIntensity: 1.05,
        metalness: 0.78,
        roughness: 0.18,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
        bumpMap: bumpTex ?? undefined,
        bumpScale: 0.015,
      });
      const crystal = new THREE.Mesh(crystalGeo, crystalMat);
      crystal.scale.set(0.9, 1.18, 0.9);
      root.add(crystal);

      // 2. Luminous core filament nucleus
      const nucGeo = new THREE.IcosahedronGeometry(0.26, 2);
      const nucMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd });
      const nucleus = new THREE.Mesh(nucGeo, nucMat);
      root.add(nucleus);

      // 3. Sculpted translucent volumetric Fresnel shell
      const shellGeo = new THREE.IcosahedronGeometry(1.16, isMobile ? 3 : 4);
      const { mat: shellMat, uniforms: shellUniforms } = createVolumetricShellMaterial(THREE);
      const shell = new THREE.Mesh(shellGeo, shellMat);
      root.add(shell);

      // 4. Precision geometric filaments (restrained, state-reactive)
      const filamentGroup = new THREE.Group();
      root.add(filamentGroup);
      const filGeos: InstanceType<typeof THREE.BufferGeometry>[] = [];
      const filMats: InstanceType<typeof THREE.Material>[] = [];
      const ringSpecs: Array<[number, number, number, [number, number, number]]> = [
        [1.58, 0.006, 0xcbd5e1, [1.1, 0.35, 0.15]],
        [1.72, 0.005, 0x7dd3fc, [0.45, 1.12, 0.6]],
        [1.44, 0.004, 0xa78bfa, [1.4, -0.5, 0.85]],
      ];
      for (const [r, t, color, rot] of ringSpecs) {
        const g = new THREE.TorusGeometry(r, t, 10, isMobile ? 96 : 160);
        const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.44 });
        const mesh = new THREE.Mesh(g, m);
        mesh.rotation.set(rot[0], rot[1], rot[2]);
        filamentGroup.add(mesh);
        filGeos.push(g);
        filMats.push(m);
      }

      // 5. Instanced precision micro-nodes along harmonic shell
      const nodeCount = isMobile ? 48 : 96;
      const nodeGeo = new THREE.SphereGeometry(0.022, 8, 8);
      const nodeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.72 });
      const instanced = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < nodeCount; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / nodeCount);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        const rad = 1.62 + (i % 3) * 0.18;
        dummy.position.set(rad * Math.sin(phi) * Math.cos(theta), rad * Math.cos(phi) * 0.92, rad * Math.sin(phi) * Math.sin(theta));
        dummy.scale.setScalar(i % 6 === 0 ? 1.55 : 0.75);
        dummy.updateMatrix();
        instanced.setMatrixAt(i, dummy.matrix);
      }
      instanced.instanceMatrix.needsUpdate = true;
      root.add(instanced);

      const resize = () => {
        const rect = stage.getBoundingClientRect();
        const w = Math.max(1, Math.floor(rect.width));
        const h = Math.max(1, Math.floor(rect.height));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      const ro = new ResizeObserver(resize);
      ro.observe(stage);
      resize();

      let targetPrimary = new THREE.Color(AVATAR_STATES[currentState].primaryColor);
      let targetSecondary = new THREE.Color(AVATAR_STATES[currentState].secondaryColor);
      let targetEmissive = new THREE.Color(AVATAR_STATES[currentState].innerEmissive);
      let targetSpread = AVATAR_STATES[currentState].filamentSpread;

      let rafId: number | null = null;
      let isInView = true;
      let isDocVisible = !document.hidden;
      let isContextLost = false;
      let simTime = 0;
      let lastNow = performance.now();

      const draw = (dt: number) => {
        const spec = AVATAR_STATES[currentState];
        simTime += dt * spec.speed;
        shellUniforms.uTime.value = simTime;
        shellUniforms.uColorA.value.lerp(targetPrimary, 0.06);
        shellUniforms.uColorB.value.lerp(targetSecondary, 0.06);
        shellUniforms.uRim.value += (spec.rimIntensity - shellUniforms.uRim.value) * 0.06;
        crystalMat.emissive.lerp(targetEmissive, 0.06);
        nodeMat.color.lerp(targetSecondary, 0.05);

        // Inertia damping when not dragging
        if (!interactions.state.dragging) {
          interactions.state.velocityX *= 0.92;
          interactions.state.velocityY *= 0.92;
          interactions.state.targetRotY += interactions.state.velocityY;
          interactions.state.targetRotX = Math.max(-0.85, Math.min(0.85, interactions.state.targetRotX + interactions.state.velocityX));
        }

        const rx = interactions.state.targetRotX - interactions.state.pointerY * 0.14;
        const ry = interactions.state.targetRotY + interactions.state.pointerX * 0.22;
        root.rotation.x += (rx - root.rotation.x) * 0.08;
        root.rotation.y += (ry - root.rotation.y) * 0.08;
        root.position.y = Math.sin(simTime * 0.85) * 0.05;

        crystal.rotation.y = -simTime * 0.42;
        crystal.rotation.z = Math.sin(simTime * 0.4) * 0.14;
        shell.rotation.y = simTime * 0.16;
        filamentGroup.rotation.y = simTime * 0.2;
        filamentGroup.rotation.x = Math.sin(simTime * 0.25) * 0.12;
        filamentGroup.scale.setScalar(filamentGroup.scale.x + (targetSpread - filamentGroup.scale.x) * 0.06);
        instanced.rotation.y = -simTime * 0.09;
        nucleus.scale.setScalar(1 + Math.sin(simTime * 2.1) * 0.1);
        renderer.render(scene, camera);
      };

      const stopLoop = () => {
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      };
      const tick = (now: number) => {
        if (disposed || !isInView || !isDocVisible || isContextLost || reduceMotion) { rafId = null; return; }
        const dt = Math.min((now - lastNow) * 0.001, 0.05);
        lastNow = now;
        draw(dt);
        rafId = requestAnimationFrame(tick);
      };
      const startLoop = () => {
        if (disposed || reduceMotion || !isInView || !isDocVisible || isContextLost || rafId !== null) return;
        lastNow = performance.now();
        rafId = requestAnimationFrame(tick);
      };

      const onVisibility = () => { isDocVisible = !document.hidden; if (isDocVisible) startLoop(); else stopLoop(); };
      document.addEventListener('visibilitychange', onVisibility);
      const io = new IntersectionObserver((entries) => {
        isInView = entries.some((e) => e.isIntersecting);
        if (isInView) startLoop(); else stopLoop();
      }, { threshold: 0.05 });
      io.observe(stage);

      const onLost = (e: Event) => { e.preventDefault(); isContextLost = true; stopLoop(); activateFallback('2D interactive view active — graphics context paused.'); };
      const onRestored = () => { isContextLost = false; stage.classList.remove('core-fallback-active'); canvas.style.display = 'block'; webglActive = true; resize(); draw(0); startLoop(); };
      canvas.addEventListener('webglcontextlost', onLost);
      canvas.addEventListener('webglcontextrestored', onRestored);

      applyState = (next: AvatarState) => {
        currentState = next;
        stage.dataset.mode = next;
        const spec = AVATAR_STATES[next];
        targetPrimary = new THREE.Color(spec.primaryColor);
        targetSecondary = new THREE.Color(spec.secondaryColor);
        targetEmissive = new THREE.Color(spec.innerEmissive);
        targetSpread = spec.filamentSpread;
        canvas.setAttribute('aria-label', `SequenceSky Intelligence Avatar — ${spec.label}: ${spec.description}`);
        options.onStatusChange?.({ webgl: true, state: next, message: `${spec.label} · ${spec.description}` });
        if (reduceMotion) {
          shellUniforms.uColorA.value.copy(targetPrimary);
          shellUniforms.uColorB.value.copy(targetSecondary);
          crystalMat.emissive.copy(targetEmissive);
          draw(0);
        }
      };

      webglActive = true;
      stage.classList.remove('core-fallback-active');
      canvas.style.display = 'block';
      options.onStatusChange?.({ webgl: true, state: currentState, message: `${AVATAR_STATES[currentState].label} · Drag or touch to orbit` });
      draw(0.016);
      if (!reduceMotion) startLoop();

      cleanupFns.push(() => {
        stopLoop();
        ro.disconnect();
        io.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
        bumpTex?.dispose();
        crystalGeo.dispose();
        crystalMat.dispose();
        nucGeo.dispose();
        nucMat.dispose();
        shellGeo.dispose();
        shellMat.dispose();
        filGeos.forEach((g) => g.dispose());
        filMats.forEach((m) => m.dispose());
        nodeGeo.dispose();
        nodeMat.dispose();
        renderer.dispose();
      });
    })
    .catch(() => {
      activateFallback('2D interactive view active — 3D engine could not load.');
    });

  return {
    setState: (next) => applyState(next),
    getState: () => currentState,
    dispose: () => { disposed = true; cleanupFns.forEach((fn) => fn()); },
    isWebGLActive: () => webglActive,
  };
}
