// The swimmer carries a continuous 3D heading. Its local +X axis points to the
// nose and +Y to its back. Turning through ±Z reveals either flank of the mesh.
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const toward = (rate, dt) => 1 - Math.exp(-rate * dt);
const angleBetween = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const bodyLength = 2.4;

function circuit(t, width, height) {
  const u = t * 0.205 + 0.55;
  const dx = Math.cos(u);
  const dz = 0.56 * Math.sin(u + 0.23);
  const yaw = Math.atan2(dz, dx);
  const pitch = 0.11 + 0.13 * Math.sin(u * 1.85 + 0.2);
  // Compose the orbit around the torso; this keeps the whole train of fins in
  // frame as the head traces the wider arc at each end of the pool.
  return {
    yaw,
    pitch,
    x: width * 0.094 * Math.sin(u) + 1.05 * Math.cos(yaw) * Math.cos(pitch),
    y: height * 0.061 * Math.sin(u * 1.8) + 0.9 * Math.sin(pitch),
    z: -0.32 * Math.cos(u + 0.23) + 0.52 * Math.sin(yaw),
  };
}

export function createSwimmer(width, height) {
  const pose = circuit(0, width, height);
  return {
    ...pose,
    width,
    height,
    time: 0,
    swimPhase: 0.6,
    speed: 0.15,
    turn: 0,
    roll: 0,
    goal: null,
    side: 1,
    yawJoints: new Float32Array(3).fill(pose.yaw),
    pitchJoints: new Float32Array(3).fill(pose.pitch),
    tailYaw: 0,
    tailPitch: 0,
  };
}

export function targetSwimmer(fish, x, y, duration = Infinity) {
  fish.goal = {
    x: clamp(x, -fish.width * 0.43, fish.width * 0.43),
    y: clamp(y, -fish.height * 0.34, fish.height * 0.39),
    expires: fish.time + duration,
  };
}

export function advanceSwimmer(fish, dt) {
  if (dt === 0) return;
  fish.time += dt;
  if (fish.goal && fish.time > fish.goal.expires) fish.goal = null;
  let target,
    distance = 0;
  if (!fish.goal) {
    target = circuit(fish.time, fish.width, fish.height);
  } else {
    const dx = fish.goal.x - fish.x;
    const dy = fish.goal.y - fish.y;
    distance = Math.hypot(dx, dy);
    let yaw = fish.yaw,
      pitch = fish.pitch;
    if (distance > 0.13) {
      const horizontal = dx / distance;
      if (Math.abs(horizontal) > 0.19) fish.side = Math.sign(horizontal);
      // A head-on turn passes through the camera-facing hemisphere. Dives
      // retain some depth so the viewer can still see the leading eye.
      const zrate = (0.2 + 0.6 * (1 - Math.abs(horizontal))) * distance;
      yaw = Math.atan2(zrate, dx + fish.side * Math.abs(dy) * 0.24);
      pitch = Math.atan2(dy, Math.hypot(dx, zrate));
      const leftRoom = (fish.x + fish.width * 0.46) / bodyLength;
      const rightRoom = (fish.width * 0.46 - fish.x) / bodyLength;
      yaw = Math.acos(clamp(Math.cos(yaw), Math.max(-1, -rightRoom), Math.min(1, leftRoom)));
      const topRoom = (fish.height * 0.46 - fish.y) / bodyLength - 0.13;
      const bottomRoom = (fish.y + fish.height * 0.44) / bodyLength - 0.2;
      pitch = Math.asin(
        clamp(Math.sin(pitch), Math.max(-0.68, -topRoom), Math.min(0.68, bottomRoom)),
      );
    }
    target = { ...fish.goal, yaw, pitch, z: 0.1 + 0.12 * Math.sin(yaw) };
  }

  const oldYaw = fish.yaw;
  const difference = angleBetween(fish.yaw, target.yaw);
  fish.yaw += clamp(difference * toward(4.0, dt), -dt * 2.45, dt * 2.45);
  fish.pitch += (target.pitch - fish.pitch) * toward(3.6, dt);
  // Each joint follows the previous segment's old rotation. The tail therefore
  // continues the old arc for a moment when the rigid skull changes heading.
  for (let i = 2; i >= 0; i--) {
    const delayed = toward(7.4 - i * 0.9, dt);
    fish.yawJoints[i] +=
      angleBetween(fish.yawJoints[i], i ? fish.yawJoints[i - 1] : fish.yaw) * delayed;
    fish.pitchJoints[i] +=
      ((i ? fish.pitchJoints[i - 1] : fish.pitch) - fish.pitchJoints[i]) * delayed;
  }
  fish.tailYaw = clamp(angleBetween(fish.yawJoints[2], fish.yaw), -1.15, 1.15);
  fish.tailPitch = clamp(fish.pitch - fish.pitchJoints[2], -0.8, 0.8);
  const angularSpeed = angleBetween(oldYaw, fish.yaw) / dt;
  fish.turn += (clamp(angularSpeed / 2.3, -1, 1) - fish.turn) * toward(4, dt);
  fish.roll +=
    (Math.sin(fish.swimPhase * 0.55) * 0.04 - fish.turn * 0.14 - fish.roll) * toward(3.0, dt);

  let ease = toward(fish.goal ? 2.6 : 2.3, dt);
  if (fish.goal && distance > 0.025) {
    const alignment = 0.3 + 0.7 * Math.max(0, Math.cos(difference));
    ease = Math.min(ease, (dt * (bodyLength * 0.84) * alignment) / distance);
  }
  const dx = (target.x - fish.x) * ease;
  const dy = (target.y - fish.y) * ease;
  const dz = (target.z - fish.z) * toward(2.1, dt);
  fish.x += dx;
  fish.y += dy;
  fish.z += dz;
  fish.speed += (Math.min(1, Math.hypot(dx, dy, dz) / dt / 1.8) - fish.speed) * toward(3.5, dt);
  fish.swimPhase += dt * (3.15 + fish.speed * 3.4 + Math.abs(fish.turn) * 0.75);
}
