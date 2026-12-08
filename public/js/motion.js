// Headings live in the screen plane. The rig projects yaw and pitch in 3D
// so the same portrait can turn left, right, or away without rolling upside down.
const TAU = Math.PI * 2;
const SPANS = 40;
const ROWS = 12;
const SIZE = (SPANS + 1) * (ROWS + 1);
const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
const follow = (rate, dt) => 1 - Math.exp(-rate * dt);
const deltaAngle = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const noseV = 0.425;

export function makeSwimmer(width, height, aspect, outline = []) {
  const fish = {
    width,
    height,
    aspect,
    outline,
    side: 1,
    length: 1,
    time: 0,
    beat: 0,
    heading: -0.12,
    speed: 0,
    x: width * 0.74,
    y: height * 0.45,
    goal: null,
    yaw: new Float32Array(SPANS + 1),
    pitch: new Float32Array(SPANS + 1).fill(-0.08),
    spineX: new Float32Array(SPANS + 1),
    spineY: new Float32Array(SPANS + 1),
    vertices: new Float32Array(SIZE * 2),
    uvs: new Float32Array(SIZE * 2),
    indices: new Uint16Array(SPANS * ROWS * 6),
  };
  let k = 0;
  for (let i = 0; i <= SPANS; i++) {
    for (let j = 0; j <= ROWS; j++) {
      const a = i * (ROWS + 1) + j;
      fish.uvs[a * 2] = 1 - i / SPANS;
      fish.uvs[a * 2 + 1] = j / ROWS;
      if (i < SPANS && j < ROWS) {
        const b = a + ROWS + 1;
        for (const index of [a, b, a + 1, a + 1, b, b + 1]) fish.indices[k++] = index;
      }
    }
  }
  resizeSwimmer(fish, width, height);
  return fish;
}

export function resizeSwimmer(fish, width, height) {
  fish.x *= width / fish.width;
  fish.y *= height / fish.height;
  if (fish.goal) {
    fish.goal.x *= width / fish.width;
    fish.goal.y *= height / fish.height;
  }
  fish.width = width;
  fish.height = height;
  fish.length = Math.min(width * (width < 500 ? 0.69 : 0.62), height * 1.18);
  shape(fish);
}

export function seek(fish, x, y, duration = Infinity) {
  fish.goal = {
    x: clamp(x, 0.065 * fish.width, 0.935 * fish.width),
    y: clamp(y, 0.1 * fish.height, 0.87 * fish.height),
    expires: fish.time + duration,
  };
}

export function advanceSwimmer(fish, dt) {
  fish.time += dt;
  if (fish.goal && fish.time > fish.goal.expires) fish.goal = null;
  const { time, width, height, length, goal } = fish;
  let pitch, yaw;
  if (goal) {
    const dx = goal.x - fish.x,
      dy = goal.y - fish.y;
    const distance = Math.hypot(dx, dy);
    const rest = length * 0.014;
    const settling = distance < length * 0.085;
    const direction = settling ? fish.heading : Math.atan2(dy, dx);
    const turn = deltaAngle(fish.heading, direction);
    // Brake before the target instead of orbiting the pointer on arrival.
    const desired =
      Math.min(length * 0.83, Math.max(0, distance - rest) * 1.8) *
      (0.23 + 0.77 * Math.max(0, Math.cos(turn)));
    fish.speed += (desired - fish.speed) * follow(3.8, dt);
    fish.heading += clamp(turn * follow(4.4, dt), -dt * 2.85, dt * 2.85);
    const travel = Math.min(fish.speed * dt, Math.max(0, distance - rest));
    const bearing = settling ? Math.atan2(dy, dx) : fish.heading;
    fish.x = clamp(fish.x + Math.cos(bearing) * travel, 0.05 * width, 0.95 * width);
    fish.y = clamp(fish.y + Math.sin(bearing) * travel, 0.08 * height, 0.9 * height);
    const topRoom = (fish.y - height * 0.035) / length - 0.2;
    const bottomRoom = (height * 0.935 - fish.y) / length - 0.28;
    const dive = Math.atan(0.96 * Math.sin(fish.heading));
    pitch = Math.asin(clamp(Math.sin(dive), Math.max(-0.75, -bottomRoom), Math.min(0.75, topRoom)));
    const horizontal = Math.cos(fish.heading);
    if (Math.abs(horizontal) > 0.18) fish.side = Math.sign(horizontal);
    // A vertical dive retains a three-quarter profile. Handedness changes
    // only through an actual turn and the delayed joints smooth that turn.
    const rightRoom = (width * 0.976 - fish.x) / length;
    const leftRoom = (fish.x - width * 0.024) / length;
    const profile = 0.67 * horizontal + 0.33 * fish.side;
    yaw = Math.acos(clamp(profile, Math.max(-1, -rightRoom), Math.min(1, leftRoom)));
  } else {
    // Compose a wide, shallow circuit around the centre of the whole portrait.
    // The nose leads the circuit by nearly half a body; at the far bank it
    // turns through depth rather than swinging the entire veil off the stage.
    const lap = time * 0.17;
    yaw = Math.PI / 2 - 1.51 * Math.tanh(2.7 * Math.cos(lap));
    pitch = -0.1 + 0.16 * Math.sin(time * 0.24);
    const cx = width * (0.5 + (width < 500 ? 0.078 : 0.108) * Math.sin(lap));
    const cy = height * (0.48 + 0.072 * Math.sin(time * 0.22));
    const destX = cx + length * 0.41 * Math.cos(yaw) * Math.cos(pitch);
    const destY = cy + length * 0.41 * Math.sin(pitch);
    const ease = follow(1.35, dt);
    const vx = (destX - fish.x) * ease,
      vy = (destY - fish.y) * ease;
    fish.x += vx;
    fish.y += vy;
    fish.speed += (Math.hypot(vx, vy) / Math.max(dt, 0.0001) - fish.speed) * follow(2.8, dt);
    fish.heading = Math.atan2(Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    fish.side = Math.cos(yaw) < 0 ? -1 : 1;
  }
  fish.beat = (fish.beat + dt * (2.9 + Math.min(1, fish.speed / length) * 4.1)) % TAU;
  fish.yaw[0] += (yaw - fish.yaw[0]) * follow(7, dt);
  fish.pitch[0] += (pitch - fish.pitch[0]) * follow(8, dt);
  // Update tail-to-head: each joint sees the previous joint's actual prior pose.
  for (let i = SPANS; i > 0; i--) {
    const rate = 1 / (0.014 + (0.018 * i) / SPANS);
    const ease = follow(rate, dt);
    fish.yaw[i] += (fish.yaw[i - 1] - fish.yaw[i]) * ease;
    fish.pitch[i] += (fish.pitch[i - 1] - fish.pitch[i]) * ease;
  }
  shape(fish);
}

function shape(fish) {
  const { length, aspect, vertices, beat } = fish;
  const step = length / SPANS;
  let x = fish.x;
  let y = fish.y;
  for (let i = 0; i <= SPANS; i++) {
    const t = i / SPANS;
    const veil = clamp((t - 0.35) / 0.65, 0, 1);
    const wave = beat - 6.7 * t;
    const yaw = fish.yaw[i] + t * t * (0.51 * Math.sin(wave) + 0.09 * Math.sin(wave * 1.7 - t));
    const pitch = fish.pitch[i] + (0.014 * t + 0.26 * veil) * Math.sin(wave + 0.6);
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    if (i) {
      x -= step * cy * cp;
      y -= step * sp;
    }
    fish.spineX[i] = x;
    fish.spineY[i] = y;
    for (let j = 0; j <= ROWS; j++) {
      const v = j / ROWS;
      const d = v - noseV;
      const membrane = Math.min(1, Math.abs(d) * 2.7);
      // Fin rays flex progressively outwards from the central filament.
      const flutter = 1 + veil * membrane * 0.12 * Math.sin(wave - d * 3.4);
      const offset = (length / aspect) * d * flutter;
      // Give the cheeks a little volume when the fish turns through camera.
      const body = Math.exp(-((t - 0.17) ** 2) / 0.022 - (v - 0.48) ** 2 / 0.025);
      const depth =
        length * (0.058 * body + 0.044 * veil * membrane * Math.sin(wave - 0.9 + 3.2 * d));
      const index = (i * (ROWS + 1) + j) * 2;
      vertices[index] = x - offset * cy * sp - depth * sy;
      vertices[index + 1] = y + offset * cp + depth * 0.12;
    }
  }
  keepFinsInWater(fish);
}

function keepFinsInWater(fish) {
  if (!fish.outline.length) return;
  const xy = fish.vertices;
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const index of fish.outline) {
    left = Math.min(left, xy[index]);
    right = Math.max(right, xy[index]);
    top = Math.min(top, xy[index + 1]);
    bottom = Math.max(bottom, xy[index + 1]);
  }
  const dx = Math.max(0, fish.width * 0.024 - left) + Math.min(0, fish.width * 0.976 - right);
  const dy = Math.max(0, fish.height * 0.035 - top) + Math.min(0, fish.height * 0.935 - bottom);
  if (dx === 0 && dy === 0) return;
  // As the silhouette sweeps towards a bank, displace the rig as one object.
  // The tail keeps its delayed pose and the portrait never changes scale.
  for (let i = 0; i <= SPANS; i++) {
    fish.spineX[i] += dx;
    fish.spineY[i] += dy;
  }
  for (let i = 0; i < xy.length; i += 2) {
    xy[i] += dx;
    xy[i + 1] += dy;
  }
}

export const rig = { spans: SPANS, rows: ROWS };
