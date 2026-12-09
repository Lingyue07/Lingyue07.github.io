const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

export function createSwimmer() {
  return { x: 0, y: 0, time: 0, speed: 0, goal: null, dodgeSide: 0 };
}

export function sizeSwimmer(fish, width, height, aspect) {
  fish.spriteWidth = Math.min(width * 0.75, height * 0.54 * aspect);
  fish.spriteHeight = fish.spriteWidth / aspect;
  fish.limitX = width * 0.11;
  fish.limitY = height * 0.135;
  fish.x = clamp(fish.x, fish.limitX);
  fish.y = clamp(fish.y, fish.limitY);
}

export function nudgeSwimmer(fish, dx, dy) {
  fish.goal = {
    x: clamp((fish.goal?.x ?? fish.x) + dx * fish.limitX * 0.55, fish.limitX),
    y: clamp((fish.goal?.y ?? fish.y) + dy * fish.limitY * 0.55, fish.limitY),
    expires: fish.time + 3,
  };
}

export function advanceSwimmer(fish, dt, pointer) {
  if (!dt) return;
  fish.time += dt;
  if (fish.goal && fish.time >= fish.goal.expires) fish.goal = null;

  let x = fish.goal?.x ?? fish.limitX * 0.54 * Math.sin(fish.time * 0.47);
  let y = fish.goal?.y ?? fish.limitY * 0.41 * Math.sin(fish.time * 0.68);
  let dodge = 0;

  if (pointer) {
    const dx = x - pointer.x;
    const dy = y - pointer.y;
    const radiusX = fish.spriteWidth * 0.5 + 28;
    const radiusY = fish.spriteHeight * 0.5 + 28;
    const distance = Math.min(
      Math.hypot(dx / radiusX, dy / radiusY),
      Math.hypot((fish.x - pointer.x) / radiusX, (fish.y - pointer.y) / radiusY),
    );
    dodge = Math.max(0, Math.min(1, (1.18 - distance) / 0.65));

    if (dodge > 0) {
      // Hold the chosen side while passing the cursor to keep the detour smooth.
      if (!fish.dodgeSide) {
        fish.dodgeSide = Math.sign(fish.y - pointer.y) || 1;
        if (fish.limitY - fish.dodgeSide * fish.y < fish.limitY * 0.35) {
          fish.dodgeSide *= -1;
        }
      }
      x += Math.max(-1, Math.min(1, dx / radiusX)) * fish.limitX * dodge;
      const edge = fish.dodgeSide * fish.limitY;
      y += (edge - y) * dodge;
    }
  }
  if (!dodge) fish.dodgeSide = 0;

  const ease = 1 - Math.exp(-dt * (dodge > 0 ? 4 : 2.4));
  const dx = (clamp(x, fish.limitX) - fish.x) * ease;
  const dy = (clamp(y, fish.limitY) - fish.y) * ease;
  fish.x += dx;
  fish.y += dy;
  const speed = Math.min(1, Math.hypot(dx, dy) / dt / 180);
  fish.speed += (speed - fish.speed) * (1 - Math.exp(-dt * 3.5));
}
