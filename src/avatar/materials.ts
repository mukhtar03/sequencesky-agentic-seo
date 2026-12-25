import type * as ThreeTypes from 'three';

export function createMicroSurfaceTexture(THREE: typeof ThreeTypes): ThreeTypes.CanvasTexture | null {
  try {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const v = 112 + Math.floor(Math.sin(x * 0.08) * Math.cos(y * 0.08) * 18 + (Math.random() - 0.5) * 16);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 4, 4);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    return tex;
  } catch {
    return null;
  }
}

export function createVolumetricShellMaterial(THREE: typeof ThreeTypes) {
  const uniforms = {
    uTime: { value: 0 },
    uColorA: { value: new THREE.Color(0xa78bfa) },
    uColorB: { value: new THREE.Color(0x7dd3fc) },
    uBase: { value: new THREE.Color(0x110e1d) },
    uRim: { value: 1.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: true,
    vertexShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying float vSculpt;
      void main() {
        float ridge = sin(position.x * 2.8 + uTime * 0.9) * cos(position.y * 3.1 - uTime * 0.7) * 0.055;
        float lobe = sin(position.z * 2.2 + uTime * 0.5) * 0.032;
        vSculpt = ridge + lobe;
        vec3 p = position + normal * (ridge + lobe);
        // Subtle tactile vertical elongation (sculpted silhouette, not a plain ball)
        p.y *= 1.07;
        p.x *= 0.96;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uBase;
      uniform float uRim;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying float vSculpt;
      void main() {
        vec3 V = normalize(vViewPos);
        vec3 N = normalize(vNormal);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.2);
        float iridescence = smoothstep(-0.07, 0.07, vSculpt + N.y * 0.06);
        vec3 rimCol = mix(uColorA, uColorB, iridescence);
        vec3 keyDir = normalize(vec3(0.55, 0.85, 0.75));
        vec3 fillDir = normalize(vec3(-0.7, -0.4, 0.6));
        float spec1 = pow(max(dot(reflect(-keyDir, N), V), 0.0), 34.0);
        float spec2 = pow(max(dot(reflect(-fillDir, N), V), 0.0), 18.0);
        vec3 col = mix(uBase, rimCol, fresnel * 0.92 * uRim + 0.1);
        col += vec3(0.95, 0.96, 1.0) * spec1 * 0.52;
        col += uColorB * spec2 * 0.22;
        gl_FragColor = vec4(col, 0.64 + fresnel * 0.32);
      }
    `,
  });
  return { mat, uniforms };
}
