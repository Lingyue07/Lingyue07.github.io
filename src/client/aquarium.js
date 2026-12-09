import * as THREE from 'three';
import { createFish } from './fish-model.js';
import { createSwimmer, advanceSwimmer, targetSwimmer } from './motion.js';
import { createWater } from './water.js';

// A soft studio reflection gives the curved scales a readable highlight even
// on the unlit flank. Only the fish reflects it; the canvas remains transparent.
function reflectionMap() {
  const w = 128,
    h = 64,
    pixels = new Uint16Array(w * h * 4);
  const panels = [
    [0.65, 0.63, 0.42, 22, 2.1, 1.68, 1.75],
    [-0.72, 0.38, -0.58, 11, 0.64, 1.1, 2.2],
    [0.12, -0.39, 0.91, 34, 0.55, 0.38, 0.65],
  ];
  for (let j = 0; j < h; j++) {
    const v = ((j + 0.5) / h) * Math.PI;
    for (let i = 0; i < w; i++) {
      const u = ((i + 0.5) / w) * Math.PI * 2 - Math.PI;
      const x = Math.sin(v) * Math.cos(u),
        y = -Math.cos(v),
        z = Math.sin(v) * Math.sin(u);
      const base = 0.095 + 0.17 * Math.max(0, y);
      const channels = [base * 0.91, base * 0.96, base * 1.18];
      for (const [px, py, pz, power, r, g, b] of panels) {
        const lobe = Math.max(0, x * px + y * py + z * pz) ** power;
        channels[0] += lobe * r;
        channels[1] += lobe * g;
        channels[2] += lobe * b;
      }
      const k = 4 * (j * w + i);
      for (let c = 0; c < 3; c++) pixels[k + c] = THREE.DataUtils.toHalfFloat(channels[c]);
      pixels[k + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const map = new THREE.DataTexture(pixels, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  map.mapping = THREE.EquirectangularReflectionMapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function mountAquarium(stage) {
  const canvas = stage.querySelector('canvas');
  const fallback = stage.querySelector('[data-fish-fallback]');
  const button = stage.querySelector('[data-pause]');
  if (!canvas || !fallback) return () => {};
  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = media.matches,
    explicit = false,
    visible = true,
    disposed = false;
  let viewport = { width: 1, height: 1, ratio: 1 },
    viewWidth = 4,
    viewHeight = 3;
  let scene, camera, renderer, model, water, fish, studio, fill, key, rim, bounce;
  let frame = 0,
    last = 0,
    light = document.documentElement.dataset.theme === 'light';
  const nosePoint = new THREE.Vector3(),
    wakePoint = new THREE.Vector3();
  let resize, observer, theme;

  function state() {
    stage.dataset.paused = String(paused);
    if (!button) return;
    button.setAttribute('aria-pressed', String(paused));
    const play = button.querySelector('[data-playing-label]'),
      stop = button.querySelector('[data-paused-label]');
    if (play) play.hidden = paused;
    if (stop) stop.hidden = !paused;
  }
  function showFallback() {
    stage.dataset.renderer = 'static';
    delete stage.dataset.engine;
    fallback.hidden = false;
    if (button) button.disabled = true;
  }
  function release() {
    water?.dispose();
    model?.dispose?.();
    studio?.dispose();
    renderer?.dispose();
    renderer = null;
  }
  function frameAt(dt) {
    advanceSwimmer(fish, dt);
    model.object.position.set(fish.x, fish.y, fish.z);
    model.object.rotation.set(fish.roll, -fish.yaw, fish.pitch, 'YZX');
    model.update({
      time: fish.time,
      dt,
      speed: fish.speed,
      turn: fish.turn,
      swimPhase: fish.swimPhase,
      tailYaw: fish.tailYaw,
      tailPitch: fish.tailPitch,
    });
    model.object.updateWorldMatrix(true, false);
    if (model.getWakePoint) model.getWakePoint(wakePoint);
    else wakePoint.set(-2.23, 0, 0);
    model.object.localToWorld(wakePoint);
    water.update(dt, fish, wakePoint);
    renderer.render(scene, camera);
  }
  function tick(now) {
    frame = 0;
    if (disposed || !renderer || !visible || paused || document.hidden) {
      last = 0;
      return;
    }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    frameAt(dt);
    frame = requestAnimationFrame(tick);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    if (!disposed && renderer && visible && !paused && !document.hidden)
      frame = requestAnimationFrame(tick);
  }
  function applyLighting() {
    fill.intensity = light ? 0.64 : 0.73;
    key.intensity = light ? 1.81 : 2.28;
    rim.intensity = light ? 2.06 : 2.46;
    bounce.intensity = light ? 0.2 : 0.24;
    scene.environmentIntensity = light ? 0.7 : 0.84;
    renderer.toneMappingExposure = light ? 0.93 : 1.05;
  }
  function size() {
    if (!renderer) return;
    const r = canvas.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const ratio = Math.min(devicePixelRatio || 1, 1.8);
    viewport = { width: r.width, height: r.height, ratio };
    camera.aspect = r.width / r.height;
    viewWidth = Math.max(r.width < 500 ? 3.12 : 3.39, camera.aspect * 2.22);
    viewHeight = viewWidth / camera.aspect;
    camera.fov = (2 * Math.atan(viewHeight / (2 * camera.position.z)) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    if (fish) {
      fish.width = viewWidth;
      fish.height = viewHeight;
    } else fish = createSwimmer(viewWidth, viewHeight);
    renderer.setPixelRatio(ratio);
    renderer.setSize(r.width, r.height, false);
    water.configure(r.width, r.height, ratio, light);
    frameAt(0);
  }
  function toggle() {
    if (!renderer) return;
    paused = !paused;
    explicit = true;
    state();
    refresh();
  }
  function steer(nx, ny, duration) {
    if (!fish || paused || !renderer) return;
    // Intersect the perspective ray with the gentle depth corridor used by a
    // guided fish. Converting to world space keeps the nose close to the cursor.
    nosePoint.set(nx, ny, 0.5).unproject(camera).sub(camera.position);
    const distance = (0.2 - camera.position.z) / nosePoint.z;
    targetSwimmer(
      fish,
      camera.position.x + nosePoint.x * distance,
      camera.position.y + nosePoint.y * distance,
      duration,
    );
  }
  function pointer(event) {
    const r = canvas.getBoundingClientRect();
    steer(
      ((event.clientX - r.left) / r.width) * 2 - 1,
      1 - ((event.clientY - r.top) / r.height) * 2,
      event.pointerType === 'mouse' ? Infinity : 3.6,
    );
  }
  function keydown(event) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      toggle();
      return;
    }
    const axis = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[
      event.key
    ];
    if (!axis || !fish || paused || !renderer) return;
    event.preventDefault();
    targetSwimmer(
      fish,
      (fish.goal?.x ?? fish.x) + axis[0] * viewWidth * 0.13,
      (fish.goal?.y ?? fish.y) + axis[1] * viewHeight * 0.14,
      4.2,
    );
  }
  function instantiate() {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: 'low-power',
      depth: true,
      stencil: false,
    });
    if (!gl) return false;
    renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl,
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
    });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(33, 1, 0.15, 25);
    camera.position.set(0, 0, 6.2);
    camera.updateMatrixWorld();
    studio = reflectionMap();
    scene.environment = studio;
    fill = new THREE.HemisphereLight(0xe5e8ff, 0x8b829f, 1.2);
    key = new THREE.DirectionalLight(0xffe1e8, 2.2);
    key.position.set(2.4, 5.2, 2.65);
    rim = new THREE.DirectionalLight(0x9bcfff, 2);
    rim.position.set(-2.5, 2.1, -3.2);
    bounce = new THREE.DirectionalLight(0xffa9d0, 0.4);
    bounce.position.set(1.6, -2.3, 1.2);
    scene.add(fill, key, rim, bounce);
    water = createWater(THREE);
    model = createFish(THREE);
    scene.add(water.object, model.object);
    applyLighting();
    size();
    return !!fish && renderer.info.render.triangles > 0;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    lifetime.abort();
    resize?.disconnect();
    observer?.disconnect();
    theme?.disconnect();
    release();
    showFallback();
  }
  showFallback();
  state();
  try {
    if (!instantiate()) {
      dispose();
      return dispose;
    }
  } catch {
    dispose();
    return dispose;
  }
  stage.dataset.renderer = 'canvas';
  stage.dataset.engine = 'webgl2';
  fallback.hidden = true;
  if (button) button.disabled = false;
  canvas.addEventListener('pointermove', pointer, options);
  canvas.addEventListener('pointerdown', pointer, options);
  canvas.addEventListener(
    'pointerleave',
    (e) => {
      if (e.pointerType === 'mouse' && fish) fish.goal = null;
    },
    options,
  );
  canvas.addEventListener(
    'pointercancel',
    () => {
      if (fish) fish.goal = null;
    },
    options,
  );
  canvas.addEventListener('keydown', keydown, options);
  canvas.addEventListener(
    'blur',
    () => {
      if (fish) fish.goal = null;
    },
    options,
  );
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      dispose();
      canvas.addEventListener(
        'webglcontextrestored',
        () => {
          if (stage.isConnected) mountAquarium(stage);
        },
        { once: true },
      );
    },
    options,
  );
  button?.addEventListener('click', toggle, options);
  document.addEventListener('visibilitychange', refresh, options);
  document.addEventListener('astro:before-swap', dispose, { ...options, once: true });
  media.addEventListener(
    'change',
    () => {
      if (!explicit) {
        paused = media.matches;
        state();
        refresh();
      }
    },
    options,
  );
  resize = new ResizeObserver(size);
  resize.observe(canvas);
  observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  });
  observer.observe(stage);
  theme = new MutationObserver(() => {
    const next = document.documentElement.dataset.theme === 'light';
    if (next !== light) {
      light = next;
      applyLighting();
      water.configure(viewport.width, viewport.height, viewport.ratio, light);
      frameAt(0);
    }
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  refresh();
  return dispose;
}
