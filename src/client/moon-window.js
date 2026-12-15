// The lake is pre-rendered once per theme. All movement uses the same
// 460-unit square, independent of the display density and window size.
export function mountMoonWindow(root) {
  const pond = root.querySelector('[data-pond]');
  const canvas = pond.querySelector('canvas');
  const pauseButton = root.querySelector('[data-pause]');
  const status = root.querySelector('[data-status]');
  const c = canvas.getContext('2d');
  if (!c) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const W = 460,
    H = 460;
  const horizon = 0.436,
    shore = H * horizon,
    moonX = 0.644,
    moonY = 0.186;
  let lake, dayMode;
  let seed = 59342;
  const { PI, cos, sin, abs, sqrt, hypot, pow, min, max, exp, atan2, floor } = Math;
  const TAU = PI * 2,
    mix = (a, b, f) => a + (b - a) * f,
    clamp = (v, a = 0, b = 1) => max(a, min(b, v));
  const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
  const wrap = (a) => atan2(sin(a), cos(a));
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  let time = 0,
    sway = 1.4,
    dt = 0,
    active = true,
    tick = 0,
    lastFrame = 0;
  let stillness = 0,
    calmAt = 0,
    mooring = null;
  let lights = [{ u: 0.675, v: 0.61, born: -5 }],
    waves = [],
    motes = [],
    flow = [],
    action = null;
  const pose = {
    x: W * (0.494 + 0.278 * sin(-0.34)),
    y: H * (0.715 - 0.106 * cos(-0.34) - 0.058 * sin(-0.68)),
    a: -0.39,
    turn: 0,
  };
  let count = 0;
  const setPhase = (name) => {
    if (root.dataset.phase !== name) root.dataset.phase = name;
  };
  const point = (x, y) => ({ x, y });
  function path(points, fill, stroke, width = 1, closed = false) {
    c.beginPath();
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (i === 0) c.moveTo(p.x, p.y);
      else c.lineTo(p.x, p.y);
    }
    if (closed) c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.lineWidth = width;
      c.strokeStyle = stroke;
      c.stroke();
    }
  }
  function disc(x, y, r, color) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = color;
    c.fill();
  }
  function oval(x, y, rx, ry, color, width = 1, angle = 0, a = 0, b = TAU) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, a, b);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  function aura(x, y, r, color, k = 1, flat = 1) {
    c.save();
    c.translate(x, y);
    c.scale(1, flat);
    c.globalAlpha *= k;
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, color);
    g.addColorStop(0.21, color + '9a');
    g.addColorStop(0.56, color + '34');
    g.addColorStop(1, color + '00');
    c.fillStyle = g;
    c.fillRect(-r, -r, r * 2, r * 2);
    c.restore();
  }
  function gradient(a, b, ...colors) {
    const g = c.createLinearGradient(a.x, a.y, b.x, b.y);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    return g;
  }
  function sparkle(x, y, r, col = '#fff6c7', a = 1, rotation = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(rotation);
    c.globalAlpha *= a;
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(0, -r);
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(r * 0.08, -r * 0.08, r, 0);
      c.rotate(PI / 2);
    }
    c.fill();
    c.restore();
  }
  function arcPoint(p, q, t, h) {
    const l = hypot(q.x - p.x, q.y - p.y) || 1,
      z = 4 * t * (1 - t) * h;
    return point(mix(p.x, q.x, t) - ((q.y - p.y) * z) / l, mix(p.y, q.y, t) + ((q.x - p.x) * z) / l);
  }
  function lakeLight(x, y, w, color, width = 0.52) {
    c.beginPath();
    c.moveTo(x - w, y + 0.17);
    c.quadraticCurveTo(x - 0.24 * w, y - 0.28, x + w, y + 0.02);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  // The travelling wave starts behind the gill, with softer, delayed tail rays.
  const spine = Array.from({ length: 169 }, () => ({ x: 0, y: 0, u: 0, v: 0 }));
  const fishScale = (0.66 + W * 0.00046) * 0.65;
  function at(s, n = 0) {
    const p = spine[clamp(Math.round(s), 0, 168)];
    return point(p.x - p.v * n * fishScale, p.y + p.u * n * fishScale);
  }
  function skeleton() {
    let x = 0,
      y = 0,
      l = 0,
      r = 0,
      top = 0,
      bottom = 0;
    for (let i = 0; i < spine.length; i++) {
      const k = i / 144;
      const traveling = (0.016 + 0.41 * k ** 1.37) * sin(sway - i * 0.057 + 0.74);
      // Once the fish is at the lamp, hold the gills fixed and flex only the tail.
      const fanning = 0.255 * smooth((i - 49) / 77) * sin(sway + 0.18 - (i - 120) * 0.032);
      const offset = mix(traveling, fanning, stillness) + 0.14 * sin(i * 0.058 + 0.3);
      const a = pose.a + offset - pose.turn * (clamp(i / 110) - 0.34);
      const p = spine[i];
      p.x = x;
      p.y = y;
      p.u = cos(a);
      p.v = sin(a);
      const w = (i > 104 ? 23 : i > 18 && i < 64 ? 19 : 9) * fishScale;
      l = min(l, x - abs(p.v) * w);
      r = max(r, x + abs(p.v) * w);
      top = min(top, y - abs(p.u) * w);
      bottom = max(bottom, y + abs(p.u) * w);
      x -= p.u * fishScale;
      y -= p.v * fishScale;
    }
    const cx = pose.x - spine[45].x,
      cy = pose.y - spine[45].y;
    let tx = clamp(cx, 7 - l, W - 7 - r),
      ty = clamp(cy, shore + 6 - top, H - 12 - bottom);
    // Reserve one berth for the whole tail cycle. A fin near the shore must
    // bend locally instead of making the head bob each time it reaches the edge.
    if (stillness > 0) {
      if (!mooring) mooring = { x: tx - cx, y: ty - cy };
      tx = mix(tx, cx + mooring.x, smooth(stillness));
      ty = mix(ty, cy + mooring.y, smooth(stillness));
    } else mooring = null;
    for (let i = 0; i < spine.length; i++) {
      const pt = spine[i];
      pt.x += tx;
      pt.y += ty;
      if (i > 82 && stillness) {
        const margin = shore + 4 + abs(pt.u) * fishScale * 23;
        if (pt.y < margin) pt.y += stillness * (margin - pt.y) * smooth((i - 82) / 29);
      }
    }
  }
  function thread(a, b, d, e, col, width = 0.62) {
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.bezierCurveTo(b.x, b.y, d.x, d.y, e.x, e.y);
    c.strokeStyle = col;
    c.lineWidth = width * fishScale;
    c.stroke();
  }
  const blend = (p, q, t) => point(mix(p.x, q.x, t), mix(p.y, q.y, t));
  function fin(outer, inner, palette, rays) {
    const A = outer.map((p) => at(...p)),
      B = inner.map((p) => at(...p));
    c.beginPath();
    c.moveTo(A[0].x, A[0].y);
    c.bezierCurveTo(A[1].x, A[1].y, A[2].x, A[2].y, A[3].x, A[3].y);
    c.bezierCurveTo(B[2].x, B[2].y, B[1].x, B[1].y, B[0].x, B[0].y);
    c.closePath();
    c.fillStyle = gradient(
      A[0],
      A[3],
      ...(dayMode ? ['#ffd681', '#ff8e38f5', '#ffb860db', '#fff6cadd'] : palette),
    );
    c.fill();
    for (let j = 0; j <= rays; j++) {
      const t = j / rays,
        k = t * t;
      thread(
        blend(A[0], B[0], t),
        blend(A[1], B[1], t),
        blend(A[2], B[2], k),
        A[3],
        dayMode
          ? !j
            ? '#ac4e16ec'
            : j % 4 === 1
              ? '#ea6717dd'
              : '#ffffede0'
          : !j
            ? '#fff9d8dc'
            : j % 4
              ? '#dafffec4'
              : '#6ecdd6bc',
        j ? 0.33 : 0.8,
      );
    }
  }
  const finTone = ['#fffae7eb', '#cfeef3b8', '#86dfde61', '#d4f8f841'];
  const dust = [];
  for (let i = 0; i < 114; i++)
    dust.push([random() * 80 + 5, random() * 1.9 - 0.95, random(), random() * TAU]);
  function widthAt(s) {
    const t = clamp(s / 91);
    return 0.62 + 14.7 * pow(max(0, sin(PI * t ** 0.73)), 0.74) * (1 - 0.82 * t);
  }
  function drawKoi() {
    const tail = sin(sway - 1.1) * (1 - 0.48 * stillness),
      q = cos(sway * 0.72) * (1 - stillness);
    const day = dayMode;
    c.save();
    if (day) {
      for (let i = 0; i < 96; i += 9) {
        const v = at(i);
        aura(v.x + 2.2, v.y + 4.4, widthAt(i) * 1.63 * fishScale + 2.9, '#003c51', 0.39, 0.79);
      }
    } else c.globalCompositeOperation = 'lighter';
    for (const a of [13, 37, 57, 79, 107]) {
      const p = at(a);
      if (!day) aura(p.x, p.y, (a > 75 ? 27 : 38) * fishScale, '#70e3f0', a > 75 ? 0.12 : 0.25);
    }
    c.restore();
    // Unequal, bifurcated caudal fin and filaments.
    const ua = 18 + 6 * tail,
      la = 18 - 5 * tail;
    fin(
      [
        [79, -1],
        [100, -5],
        [112, -31],
        [151, -ua],
      ],
      [
        [82, 1],
        [105, 1],
        [115, -6],
        [151, -ua],
      ],
      finTone,
      14,
    );
    fin(
      [
        [80, 1],
        [103, 1],
        [114, 33],
        [142, la],
      ],
      [
        [84, 0],
        [102, -3],
        [114, 8],
        [142, la],
      ],
      ['#e6ffefe9', '#a8e5e4ad', '#7fd9e85c', '#d4fdff41'],
      13,
    );
    fin(
      [
        [82, 0],
        [108, -5],
        [113, -12],
        [133, -4 + tail * 5],
      ],
      [
        [82, 1],
        [99, 4],
        [112, 4],
        [133, -4 + tail * 5],
      ],
      ['#d7f7ed9d', '#89c6d884', '#78e4ed08'],
      7,
    );
    thread(at(87), at(112, -18), at(119, -28), at(160, -ua + 8 * tail), '#fff1afba', 0.68);
    thread(at(89), at(126, 15), at(123, 30), at(154, la - 9 * tail), '#befffaaa', 0.66);
    thread(at(94), at(111, -10), at(128, -14), at(168, -ua + 10), '#b1edff79', 0.41);
    for (const sign of [-1, 1]) {
      const a = sign * (18 + q * 3 * sign),
        b = sign * (23.5 + q * sign * 3);
      fin(
        [
          [20, sign * 6],
          [26, b],
          [42, b],
          [56, a],
        ],
        [
          [29, sign * 6],
          [35, sign * 11],
          [47, a],
          [56, a],
        ],
        finTone,
        6,
      );
      fin(
        [
          [52, sign * 5],
          [62, sign * 13],
          [66, sign * 14],
          [78, sign * 13],
        ],
        [
          [56, sign * 4],
          [63, sign * 8],
          [69, sign * 10],
          [78, sign * 13],
        ],
        finTone,
        5,
      );
    }
    const body = [];
    for (let i = 0; i <= 90; i++) body.push(at(i, -widthAt(i)));
    for (let i = 90; i >= 0; i--) body.push(at(i, widthAt(i) * 0.91));
    path(
      body,
      day
        ? gradient(at(0), at(91), '#fff5cf', '#ffffe9', '#fff5d7', '#ffcb71')
        : gradient(at(0), at(91), '#fff6d2', '#fcfff2', '#d4eef0', '#9ed4db', '#77bbce', '#ddf6f0'),
      day ? '#b95419' : '#d6fcf7de',
      0.75,
      true,
    );
    c.save();
    c.clip();
    if (day) {
      const bands = [
        [9, 18, -0.88, 0.59],
        [27, 19, -0.14, 1.22],
        [46, 12, -0.93, 0.62],
        [68, 11, -0.5, 1.08],
      ];
      for (const [start, len, lo, hi] of bands) {
        const pigment = [];
        for (let j = 0; j <= len; j++) {
          const t = start + j;
          pigment.push(at(t, widthAt(t) * (lo + 0.22 * sin(0.4 * t) + 0.14 * sin(t * 1.15))));
        }
        for (let j = len; j >= 0; j--) {
          const t = start + j;
          pigment.push(at(t, widthAt(t) * (hi + 0.29 * sin(0.43 * t + 0.62) + 0.17 * sin(t * 1.34))));
        }
        path(
          pigment,
          gradient(at(start, -3), at(start + len, 5), '#ffaf38', '#ff7326', '#e44a22'),
          null,
          1,
          true,
        );
      }
    }
    for (let j = 0; j < 11; j++) {
      const pts = [];
      for (let i = 6; i < 90; i += 2) pts.push(at(i, widthAt(i) * (0.16 + j * 0.081)));
      path(pts, null, day ? '#d7722322' : '#3186a01b', 1.91 * fishScale);
    }
    for (const [s, u, r, k] of dust) {
      const b = at(s, widthAt(s) * u);
      c.globalAlpha = 0.59 + 0.35 * sin(k + sway);
      disc(b.x, b.y, (0.19 + r * 0.53) * fishScale, k > 4.66 ? '#d5953d' : '#fffffc');
    }
    c.restore();
    // Thin silver dorsal line, a few flecks of gold and a single dark eye.
    thread(at(13, -0.45), at(41, -4), at(61, 2), at(90, -0.8), '#ffffe9e0', 1);
    thread(at(21, -2), at(36, -5.1), at(54, 1), at(69, -1.9), '#c79249b8', 0.66);
    thread(at(10, -4.2), at(19, -4.3), at(20, -7.6), at(26, -9.3), '#ce99599e', 0.63);
    const eye = at(8.3, -3.7);
    disc(eye.x, eye.y, 1.03 * fishScale, '#335467');
    for (let i = 0; i < 5; i++) {
      const b = at([18, 27, 40, 57, 74][i], [-2, -2, -3, 1, -1][i]);
      if (!day) aura(b.x, b.y, 6 * fishScale, '#ffc264', 0.48);
      sparkle(b.x, b.y, (i % 2 ? 1.7 : 3.7) * fishScale, '#fffbe4', 0.96, 0.16);
    }
  }
  const capacity = 3;
  function where(l) {
    const y = clamp(l.v, 0.53, 0.808);
    const pad = max(0.19, 0.5 - sqrt(max(0, 0.421 ** 2 - (y - 0.5) ** 2)));
    return point(clamp(l.u, pad, 1 - pad) * W, y * H);
  }
  function loop(x, y, r, alpha) {
    c.save();
    c.globalAlpha *= alpha;
    oval(x, y, r, r * 0.176, '#ffe6aa', 0.68, 0, 0.21, 2.91);
    oval(x, y, r, r * 0.176, '#ffcb8c', 0.55, 0, 3.32, 6.13);
    c.restore();
  }
  function sunLantern(lamp, age) {
    const p = where(lamp),
      phase = time * 1.71 + lamp.u * 7;
    const k = (0.79 + 0.43 * (p.y / H - 0.43)) * (0.59 + 0.41 * smooth(age / 0.41));
    c.save();
    c.translate(p.x, p.y + 0.56 * sin(phase));
    c.scale(k, k);
    c.globalAlpha = smooth(age / 0.28);
    aura(0, 3, 22, '#14506b', 0.49, 0.21);
    for (let j = 0; j < 10; j++) {
      const x = 2 * sin(phase * 3 + j * 6.7),
        t = j / 10;
      c.globalAlpha = (1 - t) * 0.9 * smooth(age / 0.32);
      lakeLight(
        x,
        5 + j * 1.82,
        (4.7 - t * 3) * (1 + 0.39 * sin(j * 17)),
        j % 3 ? '#ffc252' : '#ffe4ac',
        1.08,
      );
    }
    c.globalAlpha = smooth(age / 0.28);
    for (let i = 0; i < 2; i++) {
      const t = (time * 0.25 + lamp.u + i * 0.5) % 1;
      loop(0, 3, 15 + t * 19, 0.81 * (1 - t));
    }
    const f = sin(phase * 1.8);
    c.beginPath();
    c.moveTo(0, -3);
    c.bezierCurveTo(-7.4, -6, -0.4, -12, 1.4 * f, -17 + f * 1.2);
    c.bezierCurveTo(3, -11, 7.4, -6, 0, -3);
    c.fillStyle = '#ffd04d';
    c.fill();
    c.strokeStyle = '#e98417';
    c.lineWidth = 0.95;
    c.stroke();
    aura(0, -7, 9, '#ffcc42', 0.52);
    disc(0, -7, 2.73, '#fffbe0');
    path(
      [
        point(-14, -5),
        point(-6, -2),
        point(0, -5),
        point(5, -2),
        point(14, -5),
        point(7, 2.6),
        point(-7, 2.6),
      ],
      gradient(point(0, -5), point(0, 3), '#ffec93', '#ff9e23', '#c64814'),
      '#ad4219',
      0.85,
      true,
    );
    path([point(-13, -5), point(0, 0.65), point(13, -5)], null, '#fff1b8', 1.45);
    sparkle(2, -15, 4, '#fff6cc', 0.95, 0.09);
    c.restore();
  }
  function lantern(lamp, age) {
    if (dayMode) {
      sunLantern(lamp, age);
      return;
    }
    const p = where(lamp),
      phase = time * 1.64 + lamp.u * 9;
    const pulse = lamp.pulse === undefined ? 0 : sin(PI * clamp((time - lamp.pulse) / 0.86));
    const show = smooth(age / 0.38),
      k = (0.76 + (p.y / H - 0.45) * 0.54) * (1 + 0.21 * pulse);
    c.save();
    c.translate(p.x, p.y + 0.65 * sin(phase));
    c.scale(k, k);
    c.globalAlpha = show;
    c.save();
    c.globalCompositeOperation = 'lighter';
    aura(0, -5, 67, '#ff832b', 0.26 + 0.18 * pulse);
    aura(0, -4, 35, '#f48b2c', 0.5);
    aura(0, 3, 35, '#ff9e3f', 0.57, 0.18);
    for (let i = 0; i < 19; i++) {
      const t = i / 19,
        x = (1.5 + 4 * t) * sin(phase * 1.8 + 3.7 * i);
      c.globalAlpha = show * 0.84 * (1 - t) ** 1.6;
      lakeLight(
        x,
        4 + 1.82 * i,
        (3 + 2 * sin(phase + i * 7)) * (1 - t) + 0.5,
        i % 3 ? '#ffbd5f' : '#ffedae',
        0.78,
      );
    }
    c.restore();
    for (let i = 0; i < 2; i++) {
      const t = (time * 0.235 + lamp.u + i * 0.5) % 1;
      loop(0, 2, 13 + 29 * t, 0.68 * (1 - t));
    }
    c.scale(0.45 + 0.55 * show, 0.45 + 0.55 * show);
    const f = sin(time * 3.6 + lamp.u * 5);
    c.beginPath();
    c.moveTo(0, -2);
    c.bezierCurveTo(-6, -5, 0.2, -10, f * 1.8, -15 + f);
    c.bezierCurveTo(2, -10, 6, -6, 0, -2);
    c.fillStyle = '#fff5c8';
    c.fill();
    path(
      [
        point(-13, -4),
        point(-3, -2),
        point(0, -6),
        point(4, -2),
        point(13, -4),
        point(7, 2),
        point(-7, 2),
      ],
      gradient(point(0, -5), point(0, 3), '#fff6c1', '#ffb143', '#c66527'),
      '#ffe7ab',
      0.72,
      true,
    );
    path([point(-12, -4), point(0, 0.5), point(12, -4)], null, '#ffeb99', 0.67);
    c.globalCompositeOperation = 'lighter';
    aura(0, -5, 14, '#ffb844', 0.84);
    aura(0, -6, 5.4, '#fff6ae', 0.93);
    for (let i = 0; i < 5; i++) {
      const t = (0.25 * time + i * 0.227 + lamp.u) % 1;
      disc(sin(i * 17 + phase * 0.8) * (3 + 12 * t), -10 - t * 26, 0.83 * sin(t * PI), '#ffd28b');
    }
    c.restore();
  }
  function trail() {
    const list = lights.filter((l) => l.born <= time);
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 1; i < list.length; i++) {
      const l = list[i],
        p = where(list[i - 1]),
        q = where(l);
      const n = hypot(q.x - p.x, q.y - p.y);
      if (n < 41) continue;
      const curve = min(n * 0.082, 19) * (q.x > p.x ? 1 : -1);
      const age = time - l.born;
      const pts = [];
      for (let j = 0; j <= 32; j++) pts.push(arcPoint(p, q, j / 32, curve));
      c.globalAlpha = smooth(age / 0.61);
      path(pts, null, '#ffbb4f18', 2);
      path(pts, null, '#ffda8250', 0.65);
      for (let k = 28; k < n - 17; k += 12) {
        const m = arcPoint(p, q, k / n, curve);
        disc(m.x, m.y, 0.62, '#ffda7376');
      }
      const t = (time * 0.15 + i * 0.37) % 1,
        m = arcPoint(p, q, t, curve);
      c.globalAlpha *= sin(t * PI);
      sparkle(m.x, m.y, 4.5, '#ffe6ac');
      aura(m.x, m.y, 10, '#eaa349', 0.5);
      if (age < 0.9) {
        const z = smooth(age / 0.88),
          r = arcPoint(p, q, z, curve);
        sparkle(r.x, r.y, 7, '#fff3c1', sin(z * PI));
        aura(r.x, r.y, 13, '#ffcd67', 0.4 * sin(z * PI));
      }
    }
    c.restore();
  }
  function burst(x, y, big) {
    waves.push({ x, y, at: time, big });
    if (waves.length > 13) waves.shift();
    for (let i = 0; i < (big ? 17 : 7); i++) {
      let a = random() * TAU,
        s = (0.35 + random()) * (big ? 46 : 29);
      motes.push({
        x,
        y,
        vx: cos(a) * s,
        vy: sin(a) * s * 0.75 - 18,
        r: 0.54 + random() * 1.13,
        at: time,
        life: 0.55 + random() * 0.75,
        ray: i % 6 === 0,
      });
    }
    if (motes.length > 186) motes.splice(0, motes.length - 186);
  }
  function sparks() {
    c.save();
    c.globalCompositeOperation = 'lighter';
    waves = waves.filter((v) => time - v.at < 1.65);
    for (const w of waves) {
      const t = (time - w.at) / 1.65;
      for (let i = 0; i < 3; i++) {
        const u = t - i * 0.095;
        if (u < 0) continue;
        const r = (1 - (1 - u) ** 2) * (w.big ? 69 : 55);
        loop(w.x, w.y, r, (1 - u) ** 2 * (0.86 - 0.17 * i));
      }
    }
    motes = motes.filter((p) => time - p.at < p.life);
    for (const q of motes) {
      const t = clamp((time - q.at) / q.life),
        u = 1 - (1 - t) ** 2;
      const x = q.x + q.vx * u,
        y = q.y + q.vy * u;
      c.globalAlpha = 1 - t * t;
      if (q.r > 1.3) aura(x, y, 6, '#f49a36', 0.43);
      if (q.ray) sparkle(x, y, q.r * 4, '#fff4c5', 1 - t * 0.82, t * 0.45);
      else disc(x, y, q.r * (1 - t * 0.6), '#ffcb66');
    }
    c.restore();
  }
  function drawWake() {
    c.save();
    c.globalCompositeOperation = 'lighter';
    if (dt > 0 && velocity > 9 && action && random() < dt * 18) {
      const s = 104 + floor(random() * 34),
        p = at(s, (random() - 0.5) * 29),
        ang = pose.a;
      flow.push({
        x: p.x,
        y: p.y,
        dx: -cos(ang),
        dy: -sin(ang),
        a: time,
        r: 0.2 + random() ** 2 * 1.31,
        z: random() * TAU,
        gold: random() > 0.73,
      });
    }
    flow = flow.filter((p) => time - p.a < 1.32);
    for (const p of flow) {
      const t = (time - p.a) / 1.32;
      const x = p.x + p.dx * t * 33 + sin(t * 3 + p.z) * 4,
        y = p.y + p.dy * t * 22 + cos(t * 4 + p.z) * 6;
      if (y < shore + 2) continue;
      c.globalAlpha = 0.83 * sin(t * PI) ** 0.7;
      const color = p.gold ? '#ffcd7d' : '#99f0ff';
      if (p.r > 1.17) {
        aura(x, y, 6, color, 0.33);
        sparkle(x, y, p.r * 2.65, color, 0.98);
      } else disc(x, y, p.r * (1 - t * 0.58), color);
    }
    c.restore();
  }
  function fallingPoint(a, t) {
    const p = where(a.lamp),
      u = clamp(t);
    return point(mix(a.sx * W, p.x, u) + sin(u * PI) * a.slant, mix(a.sy * H, p.y, u ** 1.65));
  }
  function beacon() {
    const a = action;
    if (!a || root.dataset.phase === 'release') return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    const age = time - a.start,
      k = 1 + 0.09 * sin(time * 8);
    const fly = a.fall > 0 && age < a.fall;
    const p = fly ? fallingPoint(a, age / a.fall) : where(a.lamp);
    if (fly) {
      if (a.moon) {
        const glow = sin((PI * age) / a.fall);
        aura(moonX * W - 6, moonY * H + 7, 53, '#ffdaa1', 0.36 * glow);
        for (let j = 1; j <= 14; j++) {
          const u = age / a.fall - j * 0.035;
          if (u < 0) break;
          const m = fallingPoint(a, u);
          const dx = sin(j * 4.1) * j * 1.7,
            dy = cos(j * 21.7) * j;
          sparkle(m.x + dx, m.y + dy, 2.4 + sin(j * 4), '#ceebff', (1 - j / 15) * glow);
        }
      }
      for (let i = 0; i < 30; i++) {
        const u = age / a.fall - i * 0.0113;
        if (u < 0) break;
        const b = fallingPoint(a, u),
          d = fallingPoint(a, u + 0.014);
        c.globalAlpha = (1 - i / 30) ** 1.9;
        path([b, d], null, '#ffe0a9', 1.83 - i / 26);
        disc(b.x + sin(i * 181) * 3.1, b.y, 0.69, '#fff3bc');
      }
      c.globalAlpha = 1;
    }
    if (dayMode) {
      c.globalCompositeOperation = 'source-over';
      aura(p.x, p.y, 13, '#e58417', 0.49);
      sparkle(p.x, p.y, k * (fly ? 15 : 12), '#d7660f', 1, 0.09);
      sparkle(p.x, p.y, k * (fly ? 12 : 8), '#ffd65d', 1, 0.09);
      disc(p.x, p.y, k * 2.1, '#fffddd');
      c.globalCompositeOperation = 'lighter';
    } else {
      aura(p.x, p.y, 31 * k, '#ff9d3d', 0.33);
      aura(p.x, p.y, 12 * k, '#ffb851', 0.86);
      sparkle(p.x, p.y, k * (fly ? 12 : 9), '#ffedc3', 1, 0.09);
      disc(p.x, p.y, 2.15 * k, '#fffde2');
    }
    if (root.dataset.phase === 'carry') {
      const progress = clamp((time - a.arrived) / a.handoff);
      for (let j = 11; j >= 0; j--) {
        const t = clamp(progress - j * 0.015),
          f = clamp(t / 0.53);
        const m =
          t < 0.53
            ? at(111 * (1 - f), sin(f * PI * 3))
            : arcPoint(at(0), p, smooth((t - 0.53) / 0.47), -10);
        c.globalAlpha = (1 - j / 12) ** 1.53;
        aura(m.x, m.y, 11 - j * 0.64, '#ff9624', 0.77);
        disc(m.x, m.y, 2.6 - j * 0.15, '#fffedf');
        if (!j) sparkle(m.x, m.y, 8.5, '#fff6c4', 1, 0.1);
      }
    }
    c.restore();
  }
  // Ease the approach, pass the spark to the lamp, then anchor the fish.
  let velocity = 28;
  function steer(goal, cruise, sharpness) {
    const dx = goal.x - pose.x,
      dy = goal.y - pose.y;
    const diff = wrap(atan2(dy, dx) - pose.a);
    const omega = clamp(diff * sharpness, -3.45, 3.45);
    pose.a = wrap(pose.a + omega * dt);
    pose.turn = mix(pose.turn, clamp(0.57 * omega, -1.55, 1.55), 1 - exp(-dt * 6.8));
    const aim = clamp((cos(diff) + 0.16) / 1.16);
    const speed = mix(min(cruise, 19), cruise, aim);
    velocity = mix(velocity, speed, 1 - exp(-dt * (speed < velocity ? 11 : 4.5)));
    pose.x = clamp(pose.x + cos(pose.a) * velocity * dt, 34, W - 34);
    pose.y = clamp(pose.y + sin(pose.a) * velocity * dt, shore + 36, H - 31);
  }
  function shine(lamp, immediate = false) {
    const p = where(lamp);
    // Keep old lights until the new one actually glows.
    const near = lights.findIndex((l) => {
      const b = where(l);
      return hypot(p.x - b.x, p.y - b.y) < 40;
    });
    const old = near >= 0 ? lights.splice(near, 1)[0] : null;
    const same = old && hypot(p.x - where(old).x, p.y - where(old).y) < 1;
    lamp.born = same ? old.born : immediate ? time - 5 : time;
    if (same && !immediate) lamp.pulse = time;
    lights.push(lamp);
    if (lights.length > capacity) lights.shift();
    if (!immediate) burst(p.x, p.y, true);
    calmAt = time + 1.72;
  }
  function swim() {
    const a = action;
    const age = time - a.start,
      p = where(a.lamp);
    if (!a.splashed && age >= a.fall) {
      burst(p.x, p.y, false);
      a.splashed = true;
    }
    if (root.dataset.phase === 'seek') {
      const dx = p.x - pose.x,
        dy = p.y - pose.y,
        d = hypot(dx, dy);
      const dN = hypot(p.x - spine[0].x, p.y - spine[0].y);
      const stop = 45 * fishScale + 23;
      const distance = max(0, d - stop);
      const speed = clamp(3.9 * distance, 5, min(465, 0.65 * W));
      if (dN > 25 && (d > stop - 5 || (d > 4 && dN > 32))) steer(p, speed, 5.37);
      else {
        velocity *= exp(-dt * 9);
        pose.turn *= exp(-dt * 5);
        pose.a += clamp(wrap(atan2(dy, dx) - pose.a), -0.38, 0.38) * dt;
      }
      if (age < max(a.fall + 0.08, 0.33)) return;
      if (dN > 32 && d > 4 && age < 2.15) return;
      a.arrived = time;
      setPhase('carry');
    }
    const t = time - a.arrived;
    pose.turn *= exp(-dt * 5.4);
    velocity *= exp(-dt * 9);
    if (t < a.handoff) return;
    if (!Number.isFinite(a.lamp.born)) {
      shine(a.lamp);
      setPhase('release');
      announce();
    }
    if (t > a.handoff + 0.35) {
      action = null;
      velocity = 0;
      setPhase('resting');
    }
  }
  function announce() {
    status.textContent = root.dataset.litLabel;
  }
  let lit = false,
    held = false;
  function updatePause() {
    pauseButton.hidden = !lit || reduce.matches;
    pauseButton.setAttribute('aria-pressed', String(held));
    pauseButton.setAttribute(
      'aria-label',
      held ? pauseButton.dataset.resumeLabel : pauseButton.dataset.pauseLabel,
    );
    pond.dataset.live = lit && !held ? 'yes' : 'no';
  }
  function cast(u, v) {
    const skyTap = v < horizon;
    const moon = skyTap && hypot((u - moonX) * W, (v - moonY) * H) < 46;
    const targetY = moon ? 0.708 : skyTap ? 0.54 + 0.188 * (1 - v / horizon) : v;
    const slant = moon ? -0.191 : skyTap ? (u < 0.5 ? 0.079 : -0.079) : 0;
    const candidate = { u: clamp(u + slant), v: targetY, born: Infinity };
    let pos = where(candidate);
    const close = (lamp, r) => {
      const p = where(lamp);
      return hypot(p.x - pos.x, p.y - pos.y) < r;
    };
    if (action && close(action.lamp, 14)) return;
    const target = lights.find((l) => close(l, 17));
    if (target) {
      candidate.u = target.u;
      candidate.v = target.v;
      pos = where(candidate);
    }
    count++;
    status.textContent = '';
    if (reduce.matches) {
      if (lit) stopMotion();
      shine(candidate, true);
      setPhase('idle');
      announce();
      paint();
      return;
    }
    lit = true;
    const fall = moon ? 0.81 : skyTap ? 0.594 : 0;
    action = {
      start: time,
      lamp: candidate,
      fall,
      moon,
      sx: u,
      sy: v,
      slant: slant * W * 0.42,
      arrived: 0,
      handoff: 0.51,
      splashed: !skyTap,
    };
    if (!skyTap) burst(pos.x, pos.y, false);
    setPhase('seek');
    updatePause();
    paint();
    wake();
  }
  function paint(tailOnly = false) {
    // Once the last ripple fades, redraw just the small area around the fish.
    // Resizing, switching themes and casting always repaint the entire window.
    if (tailOnly) {
      c.save();
      c.beginPath();
      c.rect(spine[45].x - 100, spine[45].y - 100, 200, 200);
      c.clip();
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    if (lake.complete && lake.naturalWidth) c.drawImage(lake, 0, 0, W, H);
    else c.clearRect(0, 0, W, H);
    skeleton();
    drawWake();
    if (lights.length > 1) trail();
    drawKoi();
    for (const l of lights) if (Number.isFinite(l.born)) lantern(l, time - l.born);
    sparks();
    beacon();
    if (tailOnly) c.restore();
    dt = 0;
  }
  function freeze() {
    if (tick) cancelAnimationFrame(tick);
    tick = 0;
    lastFrame = 0;
  }
  function wake() {
    if (!tick && lit && !held && active && !document.hidden) tick = requestAnimationFrame(frame);
  }
  function frame(now) {
    tick = 0;
    if (reduce.matches) {
      stopMotion();
      return;
    }
    if (!active || held || document.hidden || !lit || !root.isConnected) {
      lastFrame = 0;
      return;
    }
    const quiet = !action && time >= calmAt;
    if (lastFrame && now - lastFrame < (quiet ? 46 : 30)) {
      wake();
      return;
    }
    dt = lastFrame ? min(0.068, (now - lastFrame) * 0.001) : 0;
    lastFrame = now;
    if (!quiet) time += dt;
    const resting = !action || root.dataset.phase === 'release';
    stillness = clamp(stillness + dt * (resting ? 1.15 : -2.4));
    sway += dt * mix(2.28 + min(velocity, 260) * 0.013, 1.74, smooth(stillness));
    if (action) swim();
    else pose.turn = 0;
    paint(quiet);
    wake();
  }
  function fit() {
    const width = pond.getBoundingClientRect().width;
    if (!width) return;
    const pixels = Math.min(1150, Math.round(width * clamp(window.devicePixelRatio || 1, 2, 3)));
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = canvas.height = pixels;
      c.setTransform(pixels / W, 0, 0, pixels / H, 0, 0);
      c.lineJoin = c.lineCap = 'round';
    }
    paint();
  }
  function syncTheme() {
    dayMode = document.documentElement.dataset.theme === 'light';
    lake = pond.querySelector(dayMode ? '[data-lake="light"]' : '[data-lake="dark"]');
    fit();
  }
  pauseButton.onclick = () => {
    held = !held;
    updatePause();
    if (held) freeze();
    else wake();
  };
  pond.onclick = (e) => {
    const b = pond.getBoundingClientRect();
    if (e.detail === 0) {
      const keyPoints = [
        [moonX, moonY],
        [0.294, 0.66],
        [0.622, 0.77],
        [0.435, 0.54],
      ];
      cast(...keyPoints[count % keyPoints.length]);
    } else cast(clamp((e.clientX - b.left) / b.width), clamp((e.clientY - b.top) / b.height));
  };
  pond.onkeydown = (e) => {
    const pos = {
      ArrowLeft: [0.26, 0.579],
      ArrowRight: [0.727, 0.71],
      ArrowUp: [moonX, moonY],
      ArrowDown: [0.494, 0.765],
    }[e.key];
    if (pos) {
      e.preventDefault();
      cast(...pos);
    }
  };
  function stopMotion() {
    freeze();
    held = lit = false;
    if (action && !Number.isFinite(action.lamp.born)) {
      shine(action.lamp, true);
      announce();
    }
    for (const lamp of lights) lamp.born = min(lamp.born, time - 2);
    action = null;
    waves = [];
    motes = [];
    flow = [];
    setPhase('idle');
    updatePause();
    paint();
  }
  reduce.addEventListener('change', (e) => {
    if (e.matches && lit) stopMotion();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) freeze();
    else wake();
  });
  new ResizeObserver(fit).observe(pond);
  new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    if (active) wake();
    else freeze();
  }).observe(pond);

  for (const image of pond.querySelectorAll('[data-lake]')) {
    image.addEventListener('load', () => {
      if (lake === image) paint();
    });
  }
  new MutationObserver(syncTheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  setPhase('idle');
  syncTheme();
  pond.disabled = false;
}
