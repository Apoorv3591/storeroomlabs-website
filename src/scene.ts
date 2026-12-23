import * as THREE from 'three';
import { buildAllShapes, mulberry32, SHAPE_COUNT } from './shapes';

const vertexShader = /* glsl */ `
  attribute vec3 aPos1;
  attribute vec3 aPos2;
  attribute vec3 aPos3;
  attribute vec3 aPos4;
  attribute float aSeed;

  uniform float uShape;      // 0..SHAPE_COUNT-1, fractional = morphing
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform float uScatter;    // 0..1 extra scatter while morphing

  varying float vAlpha;
  varying float vSeed;
  varying float vDepth;

  // cheap 3D hash-noise
  vec3 hash3(vec3 p) {
    p = vec3(dot(p, vec3(127.1, 311.7, 74.7)),
             dot(p, vec3(269.5, 183.3, 246.1)),
             dot(p, vec3(113.5, 271.9, 124.6)));
    return fract(sin(p) * 43758.5453123) * 2.0 - 1.0;
  }

  vec3 shapeAt(int idx) {
    if (idx <= 0) return position;
    if (idx == 1) return aPos1;
    if (idx == 2) return aPos2;
    if (idx == 3) return aPos3;
    return aPos4;
  }

  void main() {
    float s = clamp(uShape, 0.0, float(${SHAPE_COUNT - 1}));
    int i0 = int(floor(s));
    int i1 = min(i0 + 1, ${SHAPE_COUNT - 1});
    float f = fract(s);

    // stagger per particle so the cloud peels across rather than snapping
    float window = 0.55;
    float start = aSeed * (1.0 - window);
    float t = smoothstep(0.0, 1.0, clamp((f - start) / window, 0.0, 1.0));

    vec3 a = shapeAt(i0);
    vec3 b = shapeAt(i1);
    vec3 p = mix(a, b, t);

    // bulge outward mid-transition so the morph reads as an explosion/reform
    float mid = sin(t * 3.14159265);
    vec3 n = hash3(vec3(aSeed * 91.7, aSeed * 13.1, 2.0));
    p += n * mid * (0.35 + 0.6 * uScatter);

    // idle breathing
    float breathe = sin(uTime * 0.6 + aSeed * 6.2831) * 0.012;
    p += normalize(p + 0.0001) * breathe;
    p += hash3(vec3(aSeed * 7.0, uTime * 0.05, 1.0)) * 0.006;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float sizeJitter = 0.65 + aSeed * 0.9;
    gl_PointSize = uSize * sizeJitter * uPixelRatio * (3.2 / -mv.z);

    vDepth = clamp((-mv.z - 3.0) / 6.0, 0.0, 1.0);
    vAlpha = (1.0 - mid * 0.45);
    vSeed = aSeed;
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  varying float vAlpha;
  varying float vSeed;
  varying float vDepth;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    // soft core with a faint halo
    float core = smoothstep(0.5, 0.0, d);
    float glow = pow(core, 2.2);
    vec3 col = mix(uColorA, uColorB, step(0.86, vSeed));
    float depthFade = mix(1.0, 0.45, vDepth);
    gl_FragColor = vec4(col, glow * vAlpha * depthFade * uOpacity);
  }
`;

export interface SceneHandle {
  /** Target shape index, fractional allowed; the scene eases toward it. */
  setTarget(shape: number): void;
  /** Jump instantly (used for reduced motion and dev screenshots). */
  snapTo(shape: number): void;
  renderOnce(): void;
  start(): void;
  stop(): void;
  dispose(): void;
}

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
}

export function createScene({ canvas, reducedMotion }: SceneOptions): SceneHandle | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
  camera.position.set(0, 0, 6.4);

  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const count = small || coarse ? 9000 : 26000;

  const shapes = buildAllShapes(count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(shapes[0], 3));
  for (let i = 1; i < SHAPE_COUNT; i++) {
    geometry.setAttribute(`aPos${i}`, new THREE.BufferAttribute(shapes[i], 3));
  }
  const seedRng = mulberry32(99);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) seeds[i] = seedRng();
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.computeBoundingSphere();

  const uniforms = {
    uShape: { value: 0 },
    uTime: { value: 0 },
    uSize: { value: small ? 2.6 : 2.7 },
    uPixelRatio: { value: 1 },
    uScatter: { value: 0 },
    uOpacity: { value: 1 },
    uColorA: { value: new THREE.Color('#f1e7d6') },
    uColorB: { value: new THREE.Color('#f0b86a') },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  const group = new THREE.Group();
  group.add(points);
  scene.add(group);

  /** Each shape has a flattering resting angle; we interpolate between them. */
  const YAW = [0.62, 0.3, 0.9, 0.0, 0.5];
  const PITCH = [0.16, 0.1, 0.1, 0.02, 0.1];
  const lerpTable = (table: number[], s: number): number => {
    const i = Math.floor(s);
    const j = Math.min(i + 1, table.length - 1);
    return table[i] + (table[j] - table[i]) * (s - i);
  };
  const restingYaw = (s: number) => lerpTable(YAW, s);
  const restingPitch = (s: number) => lerpTable(PITCH, s);

  let target = 0;
  let current = 0;
  let running = false;
  let raf = 0;
  let lastT = performance.now();
  let scrollVel = 0;

  function layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.6);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    uniforms.uPixelRatio.value = dpr;

    // Wide screens: the object owns the right half. Narrow: it floats above the copy.
    if (w > 900) {
      const halfWidth = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z * camera.aspect;
      group.position.set(halfWidth * 0.47, 0.05, 0);
      group.scale.setScalar(0.76);
    } else {
      group.position.set(0, 1.15, 0);
      group.scale.setScalar(0.44);
    }
  }

  function render(now: number) {
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;

    const delta = target - current;
    current += delta * Math.min(1, dt * 4.5);
    scrollVel += (Math.abs(delta) - scrollVel) * Math.min(1, dt * 3);

    uniforms.uShape.value = current;
    uniforms.uTime.value = now / 1000;
    uniforms.uScatter.value = Math.min(1, scrollVel * 2.5);

    const t = now / 1000;
    group.rotation.y = restingYaw(current) + Math.sin(t * 0.22) * 0.26;
    group.rotation.x = restingPitch(current) + Math.sin(t * 0.17) * 0.06;
    group.rotation.z = Math.sin(t * 0.09) * 0.03;

    renderer.render(scene, camera);
  }

  function loop(now: number) {
    if (!running) return;
    render(now);
    raf = requestAnimationFrame(loop);
  }

  function renderStatic() {
    uniforms.uShape.value = current;
    uniforms.uTime.value = 0;
    uniforms.uScatter.value = 0;
    group.rotation.set(restingPitch(current), restingYaw(current), 0);
    renderer.render(scene, camera);
  }

  layout();
  window.addEventListener('resize', () => {
    layout();
    if (reducedMotion) renderStatic();
  });

  // pause when tab hidden
  document.addEventListener('visibilitychange', () => {
    if (reducedMotion) return;
    if (document.hidden) {
      cancelAnimationFrame(raf);
    } else if (running) {
      lastT = performance.now();
      raf = requestAnimationFrame(loop);
    }
  });

  return {
    setTarget(shape) {
      target = Math.max(0, Math.min(SHAPE_COUNT - 1, shape));
      if (reducedMotion) {
        current = target;
        renderStatic();
      }
    },
    snapTo(shape) {
      target = current = Math.max(0, Math.min(SHAPE_COUNT - 1, shape));
      scrollVel = 0;
      if (reducedMotion) renderStatic();
      else render(performance.now());
    },
    renderOnce() {
      renderStatic();
    },
    start() {
      if (reducedMotion) {
        renderStatic();
        return;
      }
      if (running) return;
      running = true;
      lastT = performance.now();
      raf = requestAnimationFrame(loop);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    dispose() {
      this.stop();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
