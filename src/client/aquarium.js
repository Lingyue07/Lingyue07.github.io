import * as THREE from 'three';
import { createSwimmer, sizeSwimmer, advanceSwimmer, nudgeSwimmer } from './motion.js';
import { createWater } from './water.js';

export async function mountAquarium(stage) {
  const canvas = stage.querySelector('[data-fish-canvas]');
  const waterCanvas = stage.querySelector('[data-water-canvas]');
  const sprite = stage.querySelector('[data-fish-fallback]');
  const button = stage.querySelector('[data-pause]');
  if (!canvas || !waterCanvas || !sprite) return;

  try {
    await sprite.decode();
  } catch {
    return;
  }
  if (!stage.isConnected) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const spriteWidth = sprite.naturalWidth;
  const spriteHeight = sprite.naturalHeight;
  const mask = document.createElement('canvas');
  mask.width = spriteWidth;
  mask.height = spriteHeight;
  const maskContext = mask.getContext('2d');
  maskContext.drawImage(sprite, 0, 0);
  const pixels = maskContext.getImageData(0, 0, spriteWidth, spriteHeight).data;

  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const fish = createSwimmer();
  const ripples = [];
  let paused = media.matches;
  let explicit = false;
  let visible = true;
  let light = document.documentElement.dataset.theme === 'light';
  let pointer = null;
  let width = 0;
  let height = 0;
  let frame = 0;
  let last = 0;
  let water;

  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(
      sprite,
      width / 2 + fish.x - fish.spriteWidth / 2,
      height / 2 + fish.y - fish.spriteHeight / 2,
      fish.spriteWidth,
      fish.spriteHeight,
    );

    for (const ripple of ripples) {
      for (let ring = 0; ring < 3; ring++) {
        const progress = (fish.time - ripple.time - ring * 0.11) / 0.78;
        if (progress < 0 || progress >= 1) continue;
        const radius = 4 + Math.min(110, width * 0.22) * progress ** 0.8;
        const alpha = (1 - progress) ** 1.6 * (1 - ring * 0.16);
        ctx.beginPath();
        ctx.ellipse(width / 2 + ripple.x, height / 2 + ripple.y, radius, radius * 0.76, 0, 0, Math.PI * 2);
        ctx.lineWidth = 1.6 - progress * 0.7;
        ctx.shadowBlur = 7;
        ctx.shadowColor = light ? '#5274bc' : '#8ebdff';
        ctx.strokeStyle = light
          ? `rgba(47, 91, 159, ${alpha})`
          : `rgba(190, 225, 255, ${alpha})`;
        ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;
  }

  function drawFrame(dt) {
    if (!width || !height) return;
    advanceSwimmer(fish, dt, pointer);
    while (ripples.length && fish.time - ripples[0].time >= 1) ripples.shift();
    water?.draw(dt, fish);
    draw();
  }

  function tick(now) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    drawFrame(dt);
    frame = requestAnimationFrame(tick);
  }

  function refresh() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    if (visible && !paused && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function size() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    width = rect.width;
    height = rect.height;
    const ratio = Math.min(devicePixelRatio || 1, 1.8);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    sizeSwimmer(fish, width, height, spriteWidth / spriteHeight);
    water?.size(width, height, ratio, light);
    drawFrame(0);
  }

  function setPaused(next) {
    paused = next;
    stage.dataset.paused = String(paused);
    button?.setAttribute('aria-pressed', String(paused));
    refresh();
  }

  function toggle() {
    explicit = true;
    setPaused(!paused);
  }

  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left - rect.width / 2,
      y: event.clientY - rect.top - rect.height / 2,
    };
  }

  function trackPointer(event) {
    if (event.pointerType !== 'touch') pointer = point(event);
  }

  function clearPointer() {
    pointer = null;
    fish.dodgeSide = 0;
  }

  function click(event) {
    if (paused || !width || !height) return;
    const { x, y } = point(event);
    const u = (x - fish.x) / fish.spriteWidth + 0.5;
    const v = (y - fish.y) / fish.spriteHeight + 0.5;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return;
    const pixel = (Math.floor(v * spriteHeight) * spriteWidth + Math.floor(u * spriteWidth)) * 4;
    if (pixels[pixel + 3] < 24) return;
    if (ripples.length === 8) ripples.shift();
    ripples.push({ x, y, time: fish.time });
    draw();
  }

  function keydown(event) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      toggle();
      return;
    }
    const axis = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      event.key
    ];
    if (!axis || paused) return;
    event.preventDefault();
    nudgeSwimmer(fish, ...axis);
  }

  function startWater() {
    water = mountWater(waterCanvas);
    if (water) stage.dataset.water = 'webgl';
  }

  startWater();
  waterCanvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    water?.dispose();
    water = null;
    delete stage.dataset.water;
  }, options);
  waterCanvas.addEventListener('webglcontextrestored', () => {
    startWater();
    size();
  }, options);

  canvas.addEventListener('pointerenter', trackPointer, options);
  canvas.addEventListener('pointermove', trackPointer, options);
  canvas.addEventListener('pointerleave', clearPointer, options);
  canvas.addEventListener('pointercancel', clearPointer, options);
  canvas.addEventListener('click', click, options);
  canvas.addEventListener('keydown', keydown, options);
  canvas.addEventListener('blur', () => { fish.goal = null; }, options);
  button?.addEventListener('click', toggle, options);
  document.addEventListener('visibilitychange', refresh, options);
  media.addEventListener('change', () => {
    if (!explicit) setPaused(media.matches);
  }, options);

  const resize = new ResizeObserver(size);
  resize.observe(canvas);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  });
  observer.observe(stage);
  const theme = new MutationObserver(() => {
    light = document.documentElement.dataset.theme === 'light';
    size();
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('astro:before-swap', () => {
    cancelAnimationFrame(frame);
    lifetime.abort();
    resize.disconnect();
    observer.disconnect();
    theme.disconnect();
    water?.dispose();
  }, { ...options, once: true });

  size();
  stage.dataset.renderer = 'canvas';
  sprite.hidden = true;
  setPaused(paused);
}

function mountWater(canvas) {
  let renderer;
  try {
    const context = canvas.getContext('webgl2', { alpha: true, powerPreference: 'low-power' });
    if (!context) return;
    renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true });
  } catch {
    return;
  }
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(33, 1, 0.15, 25);
  camera.position.z = 6.2;
  const water = createWater(THREE);
  scene.add(water.object);
  const tail = new THREE.Vector3();
  let scale;

  return {
    size(width, height, ratio, light) {
      camera.aspect = width / height;
      const viewWidth = Math.max(width < 500 ? 3.12 : 3.39, camera.aspect * 2.22);
      scale = viewWidth / width;
      const viewHeight = height * scale;
      camera.fov = (2 * Math.atan(viewHeight / (2 * camera.position.z)) * 180) / Math.PI;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      water.configure(ratio, light);
    },
    draw(dt, fish) {
      tail.set((fish.x - fish.spriteWidth * 0.45) * scale, -fish.y * scale, 0);
      water.update(dt, fish, tail);
      renderer.render(scene, camera);
    },
    dispose() {
      water.dispose();
      renderer.dispose();
    },
  };
}
