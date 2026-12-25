export type CoreMode = 'listening' | 'analyzing' | 'verifying';

export interface CoreController {
  setMode: (mode: CoreMode) => void;
  dispose: () => void;
  isWebGLActive: () => boolean;
}

export interface CoreOptions {
  reducedMotion?: boolean;
  onStatusChange?: (status: { webgl: boolean; message: string }) => void;
}

function detectWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl =
      probe.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      probe.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      probe.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

export function renderFallbackSvg(): string {
  return `
    <div class="core-fallback" aria-label="SequenceSky Intelligence Core (2D fallback visual)">
      <svg viewBox="0 0 360 360" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">
        <defs>
          <radialGradient id="ss-core-glow" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stop-color="#c4b5fd" stop-opacity="0.92"/>
            <stop offset="32%" stop-color="#7c3aed" stop-opacity="0.58"/>
            <stop offset="70%" stop-color="#1e1535" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#08070c" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="ss-sphere" cx="34%" cy="28%" r="68%">
            <stop offset="0%" stop-color="#e9d5ff"/>
            <stop offset="28%" stop-color="#9b6dff"/>
            <stop offset="68%" stop-color="#3b2068"/>
            <stop offset="100%" stop-color="#120b21"/>
          </radialGradient>
          <linearGradient id="ss-ring-a" x1="0" y1="0" x2="360" y2="360">
            <stop offset="0%" stop-color="#c4a1ff" stop-opacity="0.85"/>
            <stop offset="50%" stop-color="#8be5ff" stop-opacity="0.35"/>
            <stop offset="100%" stop-color="#c4a1ff" stop-opacity="0.75"/>
          </linearGradient>
          <linearGradient id="ss-ring-b" x1="360" y1="0" x2="0" y2="360">
            <stop offset="0%" stop-color="#8be5ff" stop-opacity="0.75"/>
            <stop offset="100%" stop-color="#9f75ff" stop-opacity="0.18"/>
          </linearGradient>
        </defs>
        <circle cx="180" cy="180" r="160" fill="url(#ss-core-glow)"/>
        <g class="fallback-spin-slow">
          <ellipse cx="180" cy="180" rx="134" ry="52" transform="rotate(-24 180 180)" stroke="url(#ss-ring-a)" stroke-width="1.4"/>
          <circle cx="58" cy="134" r="4" fill="#8be5ff"/>
          <circle cx="302" cy="226" r="3" fill="#e9d5ff"/>
        </g>
        <g class="fallback-spin-rev">
          <ellipse cx="180" cy="180" rx="116" ry="44" transform="rotate(34 180 180)" stroke="url(#ss-ring-b)" stroke-width="1.2" stroke-dasharray="6 7"/>
          <circle cx="268" cy="112" r="3.5" fill="#c4a1ff"/>
          <circle cx="96" cy="248" r="2.8" fill="#8be5ff"/>
        </g>
        <circle cx="180" cy="180" r="76" fill="url(#ss-sphere)" stroke="rgba(233,213,255,0.35)" stroke-width="1"/>
        <ellipse cx="180" cy="180" rx="76" ry="26" stroke="rgba(220,200,255,0.22)" stroke-width="1"/>
        <ellipse cx="180" cy="180" rx="28" ry="76" stroke="rgba(139,229,255,0.2)" stroke-width="1"/>
        <circle cx="180" cy="180" r="24" fill="rgba(139,229,255,0.16)" stroke="rgba(196,161,255,0.65)" stroke-width="1"/>
        <circle cx="180" cy="180" r="7" fill="#c4f1ff"/>
      </svg>
    </div>
  `;
}

export function mountIntelligenceCore(
  stage: HTMLElement,
  canvas: HTMLCanvasElement,
  options: CoreOptions = {},
): CoreController {
  let disposed = false;
  let webglActive = false;
  let mode: CoreMode = 'listening';
  let cleanupFns: Array<() => void> = [];

  const activateFallback = (reason: string) => {
    if (disposed) return;
    webglActive = false;
    stage.classList.add('core-fallback-active');
    canvas.style.display = 'none';
    options.onStatusChange?.({ webgl: false, message: reason });
  };

  const reduceMotion =
    options.reducedMotion ??
    (typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  if (!detectWebGL()) {
    activateFallback('2D interactive view active — WebGL is disabled or unavailable in this browser.');
    return {
      setMode: (next) => {
        mode = next;
        stage.dataset.mode = next;
      },
      dispose: () => {
        disposed = true;
      },
      isWebGLActive: () => false,
    };
  }

  stage.dataset.mode = mode;

  // Lazy-load the locally bundled Three.js chunk (never a runtime CDN script!)
  import('three')
    .then((THREE) => {
      if (disposed) return;

      const isMobile = window.innerWidth < 768;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: !isMobile,
          powerPreference: 'default',
        });
      } catch {
        activateFallback('2D interactive view active — GPU rendering could not initialize.');
        return;
      }

      const dprCap = isMobile ? 1.5 : 2;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
      camera.position.set(0, 0, 8.2);

      const root = new THREE.Group();
      scene.add(root);

      // Studio lighting setup — restrained amethyst + optical cyan rim
      scene.add(new THREE.AmbientLight(0x8c7ab8, 0.95));
      const keyLight = new THREE.PointLight(0xd8b4fe, 46, 22);
      keyLight.position.set(3.2, 3.0, 4.4);
      scene.add(keyLight);

      const rimCyan = new THREE.PointLight(0x67e8f9, 32, 18);
      rimCyan.position.set(-3.4, -1.8, 3.1);
      scene.add(rimCyan);

      const backViolet = new THREE.PointLight(0x7c3aed, 36, 18);
      backViolet.position.set(0.2, 2.8, -3.5);
      scene.add(backViolet);

      // 1. Inner pulsing intelligence prism
      const innerGeo = new THREE.OctahedronGeometry(0.68, 2);
      const innerMat = new THREE.MeshStandardMaterial({
        color: 0x3b1e68,
        emissive: 0x7e42d9,
        emissiveIntensity: 0.9,
        metalness: 0.65,
        roughness: 0.18,
      });
      const innerMesh = new THREE.Mesh(innerGeo, innerMat);
      root.add(innerMesh);

      // 2. Sculpted refractive-style Fresnel core shell (fast on all GPUs!)
      const coreGeo = new THREE.IcosahedronGeometry(1.18, isMobile ? 3 : 4);
      const coreUniforms = {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(0xa78bfa) },
        uColorB: { value: new THREE.Color(0x67e8f9) },
        uBase: { value: new THREE.Color(0x160e26) },
      };
      const coreMat = new THREE.ShaderMaterial({
        uniforms: coreUniforms,
        transparent: true,
        depthWrite: true,
        vertexShader: `
          uniform float uTime;
          varying vec3 vNormal;
          varying vec3 vViewPos;
          varying float vDisp;
          void main() {
            float wave = sin(position.x * 3.1 + uTime * 1.1)
                       * cos(position.y * 3.3 - uTime * 0.9)
                       * sin(position.z * 2.9 + uTime * 0.7);
            vDisp = wave;
            vec3 displaced = position + normal * (wave * 0.048);
            vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewPos = -mvPosition.xyz;
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          uniform vec3 uBase;
          varying vec3 vNormal;
          varying vec3 vViewPos;
          varying float vDisp;
          void main() {
            vec3 viewDir = normalize(vViewPos);
            float ndotv = clamp(dot(normalize(vNormal), viewDir), 0.0, 1.0);
            float fresnel = pow(1.0 - ndotv, 2.35);
            float band = smoothstep(-0.35, 0.45, vDisp + vNormal.y * 0.35);
            vec3 rimColor = mix(uColorA, uColorB, band);
            vec3 col = mix(uBase, rimColor, fresnel * 0.92 + 0.14);
            float spec = pow(max(dot(reflect(-normalize(vec3(0.55, 0.75, 0.8)), vNormal), viewDir), 0.0), 22.0);
            col += vec3(0.92, 0.88, 1.0) * spec * 0.45;
            gl_FragColor = vec4(col, 0.76 + fresnel * 0.22);
          }
        `,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      root.add(coreMesh);

      // 3. Precision geodesic lattice shell
      const wireGeo = new THREE.IcosahedronGeometry(1.32, 2);
      const wireMat = new THREE.MeshBasicMaterial({
        color: 0xd8b4fe,
        wireframe: true,
        transparent: true,
        opacity: 0.14,
      });
      const wireMesh = new THREE.Mesh(wireGeo, wireMat);
      root.add(wireMesh);

      // 4. Three nested gyroscopic orbital rings
      const orbitGroup = new THREE.Group();
      root.add(orbitGroup);

      const makeRing = (
        radius: number,
        tube: number,
        color: number,
        opacity: number,
        rot: [number, number, number],
      ) => {
        const geo = new THREE.TorusGeometry(radius, tube, 12, isMobile ? 96 : 180);
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.set(rot[0], rot[1], rot[2]);
        orbitGroup.add(mesh);
        return { mesh, geo, mat };
      };

      const ring1 = makeRing(1.74, 0.008, 0xc4a1ff, 0.62, [0.85, 0.25, 0.15]);
      const ring2 = makeRing(2.04, 0.0055, 0x7dd3fc, 0.46, [1.22, -0.52, 0.45]);
      const ring3 = makeRing(1.52, 0.004, 0xe9d5ff, 0.36, [0.22, 1.05, 0.85]);

      // 5. Eight orbital specialist-department nodes
      const nodeGroup = new THREE.Group();
      root.add(nodeGroup);
      const nodeGeo = new THREE.SphereGeometry(0.052, 16, 16);
      const nodeMatA = new THREE.MeshBasicMaterial({ color: 0x8be5ff });
      const nodeMatB = new THREE.MeshBasicMaterial({ color: 0xd8b4fe });
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const rad = i % 2 === 0 ? 1.74 : 2.04;
        const dot = new THREE.Mesh(nodeGeo, i % 2 === 0 ? nodeMatA : nodeMatB);
        dot.position.set(
          Math.cos(angle) * rad,
          Math.sin(angle) * rad * 0.66,
          Math.sin(angle * 2) * 0.55,
        );
        nodeGroup.add(dot);
      }

      // 6. Adaptive starfield / neural constellation particles
      const navMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
      const lowSpec = isMobile || (typeof navMem === 'number' && navMem <= 4);
      const pCount = lowSpec ? 260 : 620;
      const positions = new Float32Array(pCount * 3);
      const colors = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        const r = 1.48 + Math.random() * 1.25;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = r * Math.cos(phi);
        const c = new THREE.Color(Math.random() > 0.7 ? 0x8be5ff : 0xc4a1ff);
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
      const particleGeo = new THREE.BufferGeometry();
      particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const particleMat = new THREE.PointsMaterial({
        size: lowSpec ? 0.026 : 0.022,
        vertexColors: true,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const particles = new THREE.Points(particleGeo, particleMat);
      root.add(particles);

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

      // Pointer gaze tracking
      const pointer = { x: 0, y: 0 };
      const onPointerMove = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        if (!r.width || !r.height) return;
        pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
        pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
      };
      const onPointerLeave = () => {
        pointer.x = 0;
        pointer.y = 0;
      };
      canvas.addEventListener('pointermove', onPointerMove, { passive: true });
      canvas.addEventListener('pointerleave', onPointerLeave, { passive: true });

      const modeConfig: Record<CoreMode, { speed: number; colorA: number; colorB: number; emissive: number }> = {
        listening: { speed: 1.0, colorA: 0xa78bfa, colorB: 0x67e8f9, emissive: 0x7e42d9 },
        analyzing: { speed: 1.9, colorA: 0x67e8f9, colorB: 0xc084fc, emissive: 0x0ea5e9 },
        verifying: { speed: 0.7, colorA: 0x6ee7b7, colorB: 0x8be5ff, emissive: 0x10b981 },
      };

      let targetColorA = new THREE.Color(modeConfig.listening.colorA);
      let targetColorB = new THREE.Color(modeConfig.listening.colorB);
      let targetEmissive = new THREE.Color(modeConfig.listening.emissive);

      // Single-RAF-loop guard!
      let rafId: number | null = null;
      let isInView = true;
      let isDocVisible = !document.hidden;
      let isContextLost = false;
      let simTime = 0;
      let lastNow = performance.now();

      const drawFrame = (dt: number) => {
        const cfg = modeConfig[mode];
        simTime += dt * cfg.speed;
        coreUniforms.uTime.value = simTime;
        coreUniforms.uColorA.value.lerp(targetColorA, 0.05);
        coreUniforms.uColorB.value.lerp(targetColorB, 0.05);
        innerMat.emissive.lerp(targetEmissive, 0.05);

        root.rotation.y += (pointer.x * 0.28 - root.rotation.y) * 0.03;
        root.rotation.x += (-pointer.y * 0.18 - root.rotation.x) * 0.03;
        root.position.y = Math.sin(simTime * 0.9) * 0.06;

        coreMesh.rotation.y = simTime * 0.22;
        coreMesh.rotation.x = Math.sin(simTime * 0.35) * 0.12;
        wireMesh.rotation.y = -simTime * 0.16;
        wireMesh.rotation.z = simTime * 0.08;
        innerMesh.rotation.y = -simTime * 0.52;
        innerMesh.rotation.x = simTime * 0.34;
        orbitGroup.rotation.y = simTime * 0.24;
        orbitGroup.rotation.x = Math.sin(simTime * 0.28) * 0.1;
        nodeGroup.rotation.y = -simTime * 0.18;
        particles.rotation.y = simTime * 0.07;

        const pulse = 1 + Math.sin(simTime * 1.9) * 0.024;
        innerMesh.scale.setScalar(pulse);
        renderer.render(scene, camera);
      };

      const stopLoop = () => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      };

      const tick = (now: number) => {
        if (disposed || !isInView || !isDocVisible || isContextLost || reduceMotion) {
          rafId = null;
          return;
        }
        const dt = Math.min((now - lastNow) * 0.001, 0.05);
        lastNow = now;
        drawFrame(dt);
        rafId = requestAnimationFrame(tick);
      };

      const startLoop = () => {
        if (disposed || reduceMotion || !isInView || !isDocVisible || isContextLost) return;
        if (rafId !== null) return; // guard against duplicate loops
        lastNow = performance.now();
        rafId = requestAnimationFrame(tick);
      };

      const onVisibility = () => {
        isDocVisible = !document.hidden;
        if (isDocVisible) startLoop();
        else stopLoop();
      };
      document.addEventListener('visibilitychange', onVisibility);

      const io = new IntersectionObserver(
        (entries) => {
          isInView = entries.some((e) => e.isIntersecting);
          if (isInView) startLoop();
          else stopLoop();
        },
        { threshold: 0.05 },
      );
      io.observe(stage);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        isContextLost = true;
        stopLoop();
        activateFallback('2D interactive view active — graphics context paused.');
      };
      const onContextRestored = () => {
        isContextLost = false;
        stage.classList.remove('core-fallback-active');
        canvas.style.display = 'block';
        webglActive = true;
        options.onStatusChange?.({ webgl: true, message: 'Interactive 3D WebGL core active' });
        resize();
        drawFrame(0);
        startLoop();
      };
      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);

      // Mark WebGL active and paint initial frame immediately
      webglActive = true;
      stage.classList.remove('core-fallback-active');
      canvas.style.display = 'block';
      options.onStatusChange?.({
        webgl: true,
        message: reduceMotion
          ? '3D core rendered (static reduced-motion mode)'
          : 'Interactive 3D WebGL core active',
      });
      drawFrame(0.016);
      if (!reduceMotion) startLoop();

      // Update mode setter hook
      modeSetter = (next: CoreMode) => {
        mode = next;
        stage.dataset.mode = next;
        const cfg = modeConfig[next];
        targetColorA = new THREE.Color(cfg.colorA);
        targetColorB = new THREE.Color(cfg.colorB);
        targetEmissive = new THREE.Color(cfg.emissive);
        if (reduceMotion) {
          coreUniforms.uColorA.value.copy(targetColorA);
          coreUniforms.uColorB.value.copy(targetColorB);
          innerMat.emissive.copy(targetEmissive);
          drawFrame(0);
        }
      };

      cleanupFns.push(() => {
        stopLoop();
        ro.disconnect();
        io.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        canvas.removeEventListener('webglcontextlost', onContextLost);
        canvas.removeEventListener('webglcontextrestored', onContextRestored);
        innerGeo.dispose();
        innerMat.dispose();
        coreGeo.dispose();
        coreMat.dispose();
        wireGeo.dispose();
        wireMat.dispose();
        ring1.geo.dispose();
        ring1.mat.dispose();
        ring2.geo.dispose();
        ring2.mat.dispose();
        ring3.geo.dispose();
        ring3.mat.dispose();
        nodeGeo.dispose();
        nodeMatA.dispose();
        nodeMatB.dispose();
        particleGeo.dispose();
        particleMat.dispose();
        renderer.dispose();
      });
    })
    .catch(() => {
      activateFallback('2D interactive view active — 3D engine could not load.');
    });

  let modeSetter: (next: CoreMode) => void = (next) => {
    mode = next;
    stage.dataset.mode = next;
  };

  return {
    setMode: (next: CoreMode) => modeSetter(next),
    dispose: () => {
      disposed = true;
      cleanupFns.forEach((fn) => fn());
      cleanupFns = [];
    },
    isWebGLActive: () => webglActive,
  };
}
