import { advanceSwimmer, makeSwimmer, resizeSwimmer, rig, seek } from './motion.js';

const TAU = 2 * Math.PI;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const colors = {
  dark: [
    [0.4, 0.77, 1],
    [0.62, 0.57, 1],
    [1, 0.64, 0.88],
    [0.82, 0.95, 1],
  ],
  light: [
    [0.12, 0.42, 0.7],
    [0.45, 0.32, 0.72],
    [0.66, 0.32, 0.52],
    [0.22, 0.56, 0.68],
  ],
};

function waterPoint(u, arm, spread, w, h) {
  const a = u * TAU * 1.19 + arm * Math.PI + 0.64;
  const r = 0.44 + 0.68 * u + spread;
  const ca = Math.cos(a),
    sa = Math.sin(a);
  return [
    w * (0.508 + (0.392 * ca + 0.055 * sa) * r),
    h * (0.48 + (0.36 * sa - 0.083 * ca + 0.032 * Math.sin(2 * a + arm)) * r),
  ];
}

// The painted layers are cached. Only the glints, suspended motes and wake
// advance each frame, so small particles stay crisp without a full-screen blur.
function paintWater(w, h, dpr, light) {
  const layer = document.createElement('canvas');
  layer.width = Math.max(1, Math.round(w * dpr));
  layer.height = Math.max(1, Math.round(h * dpr));
  const ctx = layer.getContext('2d');
  ctx.scale(dpr, dpr);
  const rand = randomStream(511);
  const palette = colors[light ? 'light' : 'dark'];
  const ink = (color, alpha) =>
    'rgba(' + color.map((v) => Math.round(255 * v)).join(',') + ',' + alpha + ')';
  const glow = (x, y, rx, ry, color, alpha) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, ink(color, alpha));
    g.addColorStop(0.36, ink(color, alpha * 0.49));
    g.addColorStop(1, ink(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  glow(w * 0.53, h * 0.52, w * 0.46, h * 0.43, palette[1], light ? 0.08 : 0.083);
  // Uneven plumes trace two currents; leaving gaps keeps the water airy.
  for (let i = 0; i < 62; i++) {
    const arm = i % 2;
    const u = rand();
    const [x, y] = waterPoint(u, arm, (rand() - 0.5) * 0.17, w, h);
    const power = 0.4 + 0.6 * Math.sin(Math.PI * u) ** 2;
    glow(
      x,
      y,
      w * (0.032 + rand() * 0.066),
      h * (0.018 + rand() * 0.051),
      palette[arm ? 0 : 2],
      (0.024 + rand() * 0.041) * power,
    );
  }
  for (let i = 0; i < 29; i++) {
    const arm = i % 2;
    const start = rand() * 0.91;
    const span = 0.012 + rand() * 0.11;
    const spread = (rand() - 0.5) * 0.16;
    ctx.beginPath();
    for (let j = 0; j <= 18; j++) {
      const p = waterPoint(
        start + (j / 18) * span,
        arm,
        spread + 0.006 * Math.sin((j / 18) * Math.PI),
        w,
        h,
      );
      if (j === 0) ctx.moveTo(...p);
      else ctx.lineTo(...p);
    }
    ctx.lineWidth = 0.36 + rand() * 0.48;
    ctx.strokeStyle = ink(palette[arm ? 0 : 2], 0.045 + rand() * 0.14);
    ctx.stroke();
  }
  for (let i = 0; i < 670; i++) {
    const arm = i % 2;
    const u = rand();
    const spread = (rand() - 0.5) * (rand() * 0.53 + 0.028);
    const [x, y] = waterPoint(u, arm, spread, w, h);
    const radius = 0.22 + 0.6 * rand() ** 2;
    const alpha = (0.16 + 0.61 * rand() ** 3) * Math.sin(Math.PI * u) ** 0.5;
    ctx.fillStyle = ink(palette[arm ? 0 : 2], alpha);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fill();
  }
  return layer;
}

function makeCloud() {
  const rand = randomStream(8051);
  const stars = Array.from({ length: 390 }, (_, i) => ({
    u: rand(),
    v: rand(),
    a: rand() * TAU,
    speed: rand(),
    size: rand() ** 3,
    color: i % 11 < 3 ? 3 : i % 2 ? 0 : 2,
    orbit: i % 4 !== 0,
    spread: (rand() - 0.5) * (rand() ** 2 * 0.3 + 0.024),
    arm: i % 2,
  }));
  const wake = Array.from({ length: 88 }, () => ({ life: 0 }));
  return {
    rand,
    stars,
    wake,
    next: 0,
    credit: 0,
    data: new Float32Array((stars.length + wake.length) * 8),
    count: 0,
  };
}

function updateCloud(cloud, fish, dt, light) {
  const { width: w, height: h, time, length } = fish;
  const palette = colors[light ? 'light' : 'dark'];
  cloud.count = 0;
  const put = (x, y, dia, tint, alpha, flare) => {
    const data = cloud.data,
      j = cloud.count++ * 8;
    data[j] = x;
    data[j + 1] = y;
    data[j + 2] = dia;
    data[j + 3] = tint[0];
    data[j + 4] = tint[1];
    data[j + 5] = tint[2];
    data[j + 6] = alpha;
    data[j + 7] = flare;
  };
  const starCount = Math.min(cloud.stars.length, Math.round(w * 0.39 + 80));
  for (let i = 0; i < starCount; i++) {
    const s = cloud.stars[i];
    let x, y, fade;
    if (s.orbit) {
      const u = (s.u + time * (0.0025 + s.speed * 0.0035)) % 1;
      [x, y] = waterPoint(u, s.arm, s.spread + 0.006 * Math.sin(s.a + time * 0.19), w, h);
      fade = Math.sin(Math.PI * u) ** 0.6;
    } else {
      x = w * (0.047 + 0.91 * s.u + 0.009 * Math.sin(time * 0.09 + s.a));
      y = h * (0.065 + 0.84 * s.v + 0.019 * Math.cos(time * 0.16 + s.a));
      fade = Math.sin(s.u * Math.PI) * Math.sin(s.v * Math.PI) * 0.7;
    }
    const glimmer = 0.76 + 0.24 * Math.sin(s.a + time * (0.3 + s.speed));
    const dia = 2.8 + s.size * (w < 440 ? 9.4 : 13.2);
    put(
      x,
      y,
      dia,
      palette[s.color],
      fade * glimmer * (0.49 + s.size * 0.46),
      s.size > 0.95 ? 1 : 0,
    );
  }
  cloud.credit += dt * (9 + (34 * fish.speed) / length);
  while (cloud.credit >= 1) {
    cloud.credit--;
    const dot = cloud.wake[cloud.next++ % cloud.wake.length];
    const joint = Math.floor(rig.spans * (0.58 + cloud.rand() * 0.41));
    Object.assign(dot, {
      x: fish.spineX[joint],
      y: fish.spineY[joint] + length * (cloud.rand() - 0.34) * 0.14,
      vx: -Math.cos(fish.heading) * (fish.speed * 0.15 + length * 0.014),
      vy: -Math.sin(fish.heading) * fish.speed * 0.12,
      life: 1,
      duration: 1.7 + cloud.rand() * 1.6,
      phase: cloud.rand() * TAU,
      size: 3.4 + cloud.rand() ** 2 * 7,
      tint: Math.floor(cloud.rand() * 4),
    });
  }
  for (const d of cloud.wake) {
    if (d.life <= 0) continue;
    d.life = Math.max(0, d.life - dt / d.duration);
    d.x += dt * (d.vx + length * 0.021 * Math.cos(d.phase + time * 1.8));
    d.y += dt * (d.vy + length * 0.028 * Math.sin(d.phase + time * 1.6) - length * 0.01);
    put(d.x, d.y, d.size, palette[d.tint], Math.sin(Math.PI * d.life) * 0.66, 0);
  }
}

const meshVertex = `
  attribute vec2 pos; attribute vec2 uv; uniform vec2 viewport; varying vec2 tex;
  void main() { tex = uv; gl_Position = vec4(pos / viewport * vec2(2., -2.) + vec2(-1.,1.), 0., 1.); }
`;
const meshFragment = `
  precision mediump float; varying vec2 tex; uniform sampler2D image;
  void main() { gl_FragColor = texture2D(image, tex); }
`;
const dustVertex = `
  attribute vec2 pos; attribute float size; attribute vec4 tint; attribute float flare;
  uniform vec2 viewport; uniform float dpr; varying vec4 c; varying float f;
  void main() { c=tint; f=flare; gl_PointSize=size*dpr;
    gl_Position=vec4(pos/viewport*vec2(2.,-2.)+vec2(-1.,1.),0.,1.); }
`;
const dustFragment = `
  precision mediump float; varying vec4 c; varying float f;
  void main() {
    vec2 p = gl_PointCoord * 2. - 1.; float r=dot(p,p);
    float core=exp(-r*18.5); float halo=max(0.,exp(-r*4.3)-0.014)*0.33;
    float rays=(exp(-abs(p.x)*24.)+exp(-abs(p.y)*24.))*exp(-r*4.9)*f*0.29;
    float a=min(1.,core+halo+rays)*c.a;
    gl_FragColor=vec4(mix(c.rgb,vec3(1.),core*.28)*a,a);
  }
`;

function webglPainter(gl, image, fish) {
  const disposables = [];
  function program(vertex, fragment) {
    const p = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    disposables.push(() => gl.deleteProgram(p));
    return p;
  }
  function buffer(target, value, dynamic = false) {
    const b = gl.createBuffer();
    gl.bindBuffer(target, b);
    gl.bufferData(target, value, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    disposables.push(() => gl.deleteBuffer(b));
    return b;
  }
  function texture() {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const parameter of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, parameter, gl.CLAMP_TO_EDGE);
    for (const parameter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, parameter, gl.LINEAR);
    disposables.push(() => gl.deleteTexture(t));
    return t;
  }
  function upload(t, bitmap) {
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
  }
  const mesh = program(meshVertex, meshFragment),
    dust = program(dustVertex, dustFragment);
  const mPos = gl.getAttribLocation(mesh, 'pos'),
    mUV = gl.getAttribLocation(mesh, 'uv');
  const meshView = gl.getUniformLocation(mesh, 'viewport');
  const dustView = gl.getUniformLocation(dust, 'viewport'),
    pixel = gl.getUniformLocation(dust, 'dpr');
  const attrs = [
    ['pos', 2, 0],
    ['size', 1, 2],
    ['tint', 4, 3],
    ['flare', 1, 7],
  ].map(([name, width, offset]) => [gl.getAttribLocation(dust, name), width, offset * 4]);
  const points = buffer(gl.ARRAY_BUFFER, (390 + 88) * 32, true);
  const imagePos = buffer(gl.ARRAY_BUFFER, fish.vertices, true);
  const imageUV = buffer(gl.ARRAY_BUFFER, fish.uvs);
  const index = buffer(gl.ELEMENT_ARRAY_BUFFER, fish.indices);
  const rect = buffer(gl.ARRAY_BUFFER, 8 * 4, true);
  const rectUV = buffer(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  const portrait = texture(),
    atmosphere = texture();
  upload(portrait, image);
  gl.enable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  function attribute(b, location) {
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
  }
  return {
    resize(w, h, water) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.bindBuffer(gl.ARRAY_BUFFER, rect);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array([0, 0, w, 0, 0, h, w, h]));
      upload(atmosphere, water);
    },
    draw(swimmer, cloud, scale, light) {
      const { width: w, height: h } = swimmer;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(mesh);
      gl.uniform2f(meshView, w, h);
      attribute(rect, mPos);
      attribute(rectUV, mUV);
      gl.bindTexture(gl.TEXTURE_2D, atmosphere);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.useProgram(dust);
      gl.uniform2f(dustView, w, h);
      gl.uniform1f(pixel, scale);
      gl.bindBuffer(gl.ARRAY_BUFFER, points);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloud.data.subarray(0, cloud.count * 8));
      for (const [location, width, offset] of attrs) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, width, gl.FLOAT, false, 32, offset);
      }
      if (!light) gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.POINTS, 0, cloud.count);
      for (const [location] of attrs) gl.disableVertexAttribArray(location);
      gl.useProgram(mesh);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      attribute(imagePos, mPos);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, swimmer.vertices);
      attribute(imageUV, mUV);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
      gl.bindTexture(gl.TEXTURE_2D, portrait);
      gl.drawElements(gl.TRIANGLES, swimmer.indices.length, gl.UNSIGNED_SHORT, 0);
    },
    dispose() {
      for (const release of disposables) release();
    },
  };
}

function canvasPainter(ctx, image) {
  let water;
  return {
    resize(_w, _h, layer) {
      water = layer;
    },
    draw(fish, cloud, scale, light) {
      const { width: w, height: h, vertices } = fish;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(water, 0, 0, w, h);
      ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      for (let i = 0; i < cloud.count; i++) {
        const j = i * 8,
          data = cloud.data;
        const r = Math.max(0.33, data[j + 2] * 0.105);
        ctx.fillStyle =
          'rgba(' +
          [3, 4, 5].map((k) => Math.round(data[j + k] * 255)).join(',') +
          ',' +
          data[j + 6] +
          ')';
        ctx.beginPath();
        ctx.arc(data[j], data[j + 1], r, 0, TAU);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      const sw = image.naturalWidth / rig.spans,
        sh = image.naturalHeight;
      // The fallback samples the same curved mesh a strip at a time.
      for (let i = rig.spans - 1; i >= 0; i--) {
        const a = i * (rig.rows + 1) * 2,
          b = a + (rig.rows + 1) * 2,
          low = b + rig.rows * 2;
        const sx = (rig.spans - i - 1) * sw;
        const ax = (vertices[a] - vertices[b]) / sw,
          ay = (vertices[a + 1] - vertices[b + 1]) / sw;
        const bx = (vertices[low] - vertices[b]) / sh,
          by = (vertices[low + 1] - vertices[b + 1]) / sh;
        ctx.setTransform(
          scale * ax,
          scale * ay,
          scale * bx,
          scale * by,
          scale * vertices[b],
          scale * vertices[b + 1],
        );
        ctx.drawImage(image, sx, 0, sw, sh, 0, 0, sw + 0.85, sh);
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    },
    dispose() {},
  };
}

// Read the sprite once, at rig resolution. Transparent corners can extend
// beyond the water; the actual fin silhouette remains within the banks.
function sampleOutline(image) {
  const sample = document.createElement('canvas');
  const w = (sample.width = rig.spans + 1),
    h = (sample.height = rig.rows + 1);
  const ctx = sample.getContext('2d');
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const indices = [];
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) {
      if (pixels[4 * (j * w + w - 1 - i) + 3] > 9) indices.push(2 * (i * h + j));
    }
  }
  return indices;
}

/** Mount one water surface. Returns a cleanup function for clients using soft navigation. */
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
    destroyed = false;
  let painter = null,
    fish = null,
    scale = 1,
    frame = 0,
    previous = 0;
  let light = document.documentElement.dataset.theme === 'light';
  const cloud = makeCloud();
  const image = new Image();
  image.decoding = 'async';
  const showState = () => {
    stage.dataset.paused = String(paused);
    if (button) {
      button.setAttribute('aria-pressed', String(paused));
      const playing = button.querySelector('[data-playing-label]');
      const stopped = button.querySelector('[data-paused-label]');
      if (playing) playing.hidden = paused;
      if (stopped) stopped.hidden = !paused;
    }
  };
  function draw(dt) {
    if (!painter || !fish) return;
    if (dt > 0) advanceSwimmer(fish, dt);
    updateCloud(cloud, fish, dt, light);
    painter.draw(fish, cloud, scale, light);
  }
  function tick(now) {
    frame = 0;
    if (paused || !visible || document.hidden || destroyed || !painter) {
      previous = 0;
      return;
    }
    const dt = previous ? Math.min(0.05, (now - previous) / 1000) : 0;
    previous = now;
    draw(dt);
    frame = requestAnimationFrame(tick);
  }
  function refresh() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
    if (painter && visible && !paused && !document.hidden && !destroyed)
      frame = requestAnimationFrame(tick);
  }
  function size() {
    if (!painter) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * scale));
    canvas.height = Math.max(1, Math.round(rect.height * scale));
    resizeSwimmer(fish, rect.width, rect.height);
    painter.resize(
      rect.width,
      rect.height,
      paintWater(rect.width, rect.height, Math.min(scale, 1.65), light),
    );
    draw(0);
  }
  function switchPause() {
    if (!painter) return;
    explicit = true;
    paused = !paused;
    showState();
    refresh();
  }
  function staticMode() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
    painter = null;
    stage.dataset.renderer = 'static';
    fallback.hidden = false;
    if (button) button.disabled = true;
  }
  function initialize() {
    if (destroyed) return;
    const rect = canvas.getBoundingClientRect();
    try {
      fish = makeSwimmer(
        Math.max(1, rect.width),
        Math.max(1, rect.height),
        image.naturalWidth / image.naturalHeight,
        sampleOutline(image),
      );
      const gl = canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: 'low-power',
      });
      if (gl) painter = webglPainter(gl, image, fish);
      else {
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          staticMode();
          return;
        }
        painter = canvasPainter(ctx, image);
      }
      size();
      stage.dataset.renderer = 'canvas';
      fallback.hidden = true;
      if (button) button.disabled = false;
      showState();
      refresh();
    } catch {
      staticMode();
    }
  }
  function point(event) {
    if (!fish || paused) return;
    const rect = canvas.getBoundingClientRect();
    seek(
      fish,
      event.clientX - rect.left,
      event.clientY - rect.top,
      event.pointerType === 'mouse' ? Infinity : 2.8,
    );
  }
  canvas.addEventListener('pointermove', point, options);
  canvas.addEventListener('pointerdown', point, options);
  canvas.addEventListener(
    'pointerleave',
    (e) => {
      if (fish && e.pointerType === 'mouse') fish.goal = null;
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
  canvas.addEventListener(
    'keydown',
    (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        switchPause();
        return;
      }
      const directions = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const offset = directions[e.key];
      if (!fish || paused || !offset) return;
      e.preventDefault();
      const x = fish.goal?.x ?? fish.x,
        y = fish.goal?.y ?? fish.y;
      seek(fish, x + offset[0] * fish.width * 0.12, y + offset[1] * fish.height * 0.14, 3.5);
    },
    options,
  );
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
      staticMode();
    },
    options,
  );
  canvas.addEventListener('webglcontextrestored', initialize, options);
  button?.addEventListener('click', switchPause, options);
  document.addEventListener('visibilitychange', refresh, options);
  media.addEventListener(
    'change',
    () => {
      if (!explicit) {
        paused = media.matches;
        showState();
        refresh();
      }
    },
    options,
  );
  const resize = new ResizeObserver(size);
  resize.observe(canvas);
  const intersection = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    refresh();
  });
  intersection.observe(stage);
  const theme = new MutationObserver(() => {
    const current = document.documentElement.dataset.theme === 'light';
    if (current !== light) {
      light = current;
      size();
    }
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  showState();
  if (button) button.disabled = true;
  image.onload = initialize;
  image.onerror = staticMode;
  image.src = stage.dataset.fishSrc || fallback.currentSrc || fallback.src;
  return () => {
    destroyed = true;
    if (frame) cancelAnimationFrame(frame);
    lifetime.abort();
    resize.disconnect();
    intersection.disconnect();
    theme.disconnect();
    image.onload = image.onerror = null;
    painter?.dispose();
    staticMode();
  };
}
