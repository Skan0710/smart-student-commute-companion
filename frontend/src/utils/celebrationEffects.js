/**
 * Short canvas animations for festive days. Each lasts under five seconds, the
 * longest that moving content may run without a way to pause it.
 */
const DURATION_MS = 4800;
const SPAWN_MS = 3200;
const FADE_MS = 1000;

const between = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function star(ctx, radius) {
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 ? radius * 0.35 : radius;
    ctx.lineTo(Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r);
  }
  ctx.closePath();
  ctx.fill();
}

const dot = (ctx, radius) => {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
};

// `every` is the gap between spawns; speeds are in pixels per second
const EFFECTS = {
  confetti: {
    every: 24,
    spawn: (w, h, color) => [{
      x: between(0, w), y: -12, vx: between(-40, 40), vy: between(160, 300), g: 60,
      size: between(6, 11), angle: between(0, 6), turn: between(-6, 6), color,
    }],
    draw: (ctx, p) => ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2),
  },
  petals: {
    every: 60,
    spawn: (w, h, color) => [{
      x: between(0, w), y: -14, vx: between(-20, 20), vy: between(90, 170), g: 20, sway: between(30, 90),
      size: between(6, 11), angle: between(0, 6), turn: between(-2, 2), color,
    }],
    draw: (ctx, p) => {
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  snow: {
    every: 35,
    spawn: (w, h, color) => [{
      x: between(0, w), y: -8, vx: between(-15, 15), vy: between(70, 150), g: 0, sway: between(20, 60),
      size: between(2, 5), angle: between(0, 6), turn: 0, color,
    }],
    draw: (ctx, p) => dot(ctx, p.size),
  },
  sparkles: {
    every: 50,
    spawn: (w, h, color) => [{
      x: between(0, w), y: between(0, h * 0.75), vx: 0, vy: between(-8, 8), g: 0,
      size: between(5, 13), angle: 0, turn: between(-1, 1), color, life: between(0.8, 1.4),
    }],
    draw: (ctx, p) => star(ctx, p.size * Math.sin(Math.min(1, p.age / p.life) * Math.PI)),
  },
  splashes: {
    every: 220,
    spawn: (w, h, color) => {
      const x = between(w * 0.05, w * 0.95);
      const y = between(h * 0.1, h * 0.85);
      return Array.from({ length: 26 }, () => {
        const angle = between(0, Math.PI * 2);
        const speed = between(20, 260);
        return {
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, g: 90, drag: 3,
          size: between(3, 11), angle: 0, turn: 0, color, life: between(0.9, 1.5),
        };
      });
    },
    draw: (ctx, p) => dot(ctx, p.size),
  },
  fireworks: {
    every: 300,
    spawn: (w, h, color) => {
      const x = between(w * 0.1, w * 0.9);
      const y = between(h * 0.12, h * 0.5);
      return Array.from({ length: 70 }, (_, i) => {
        const angle = (i / 70) * Math.PI * 2;
        const speed = between(90, 360);
        return {
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, g: 110, drag: 1.6,
          size: between(3, 5.5), angle: 0, turn: 0, color, life: between(1.2, 2),
        };
      });
    },
    draw: (ctx, p) => dot(ctx, p.size),
  },
};

/**
 * Plays an effect on a full-window canvas.
 *
 * @returns a function that stops it early, without calling onDone
 */
export function runEffect(canvas, name, colors, onDone) {
  const effect = EFFECTS[name];
  const ctx = canvas.getContext('2d');
  if (!effect || !ctx) {
    onDone();
    return () => {};
  }

  const ratio = window.devicePixelRatio || 1;
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.scale(ratio, ratio);

  // Fewer pieces on a phone, which has less room and less power
  const gap = effect.every * (width < 640 ? 1.6 : 1);
  let particles = [];
  let frame = 0;
  let start = null;
  let last = 0;
  let nextSpawn = 0;

  const tick = (now) => {
    if (start === null) {
      start = now;
      last = now;
    }
    const elapsed = now - start;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    while (elapsed >= nextSpawn && nextSpawn < SPAWN_MS) {
      particles.push(...effect.spawn(width, height, pick(colors)).map((p) => ({ ...p, age: 0 })));
      nextSpawn += gap;
    }

    ctx.clearRect(0, 0, width, height);
    const fade = Math.min(1, (DURATION_MS - elapsed) / FADE_MS);
    particles = particles.filter((p) => p.y < height + 20 && (!p.life || p.age < p.life));
    for (const p of particles) {
      p.age += dt;
      if (p.drag) {
        p.vx -= p.vx * p.drag * dt;
        p.vy -= p.vy * p.drag * dt;
      }
      p.vy += p.g * dt;
      p.x += (p.vx + (p.sway ? Math.sin(p.age * 2 + p.angle) * p.sway : 0)) * dt;
      p.y += p.vy * dt;
      p.angle += p.turn * dt;

      ctx.save();
      ctx.globalAlpha = Math.max(0, fade * (p.drag ? 1 - p.age / p.life : 1));
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      effect.draw(ctx, p);
      ctx.restore();
    }

    if (elapsed < DURATION_MS) frame = requestAnimationFrame(tick);
    else onDone();
  };

  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
