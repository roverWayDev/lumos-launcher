import { type AsciiSceneDef, chars, density } from '../engine';

// Тонкая плавная световая полоса для шапки и разделителей — без громоздких символов.
export function auroraStrip(): AsciiSceneDef {
  let t = 0;
  return {
    id: 'aurora-strip',
    init() { t = 0; },
    update(_step, now) { t = now; },
    render(grid, c, r) {
      const glyphs = ['·', '∙', '∘', '✦', '∘', '∙', '·'];
      const center = (Math.sin(t * 0.85) * 0.5 + 0.5) * Math.max(1, c - 1);
      for (let y = 0; y < r; y++) {
        for (let x = 0; x < c; x++) {
          const dist = Math.abs(x - center);
          const wave = Math.sin(x * 0.42 - t * 2.1 + y * 0.8);
          if (dist < 1.2 && y === Math.floor(r / 2)) {
            grid[y][x] = '✦';
          } else if (wave > 0.35 || dist < 3.4) {
            const idx = Math.floor(((wave + 1) * 0.5) * (glyphs.length - 1));
            grid[y][x] = glyphs[Math.max(0, Math.min(glyphs.length - 1, idx))];
          }
        }
      }
    },
  };
}

// Анимированное северное сияние.
export function northernLights(): AsciiSceneDef {
  let t = 0;
  let stars: Array<{ x: number; y: number; phase: number }> = [];
  return {
    id: 'northern-lights',
    init(c, r, rng) {
      t = 0;
      const count = Math.max(4, Math.round(c * r * 0.025 * density()));
      stars = Array.from({ length: count }, () => ({
        x: Math.floor(rng() * c),
        y: Math.floor(rng() * Math.max(1, Math.floor(r * 0.55))),
        phase: rng() * 6.28,
      }));
    },
    update(_step, now) { t = now; },
    render(grid, c, r) {
      for (const s of stars) {
        if (s.y < r && s.x < c && Math.sin(t * 1.4 + s.phase) > 0.1) {
          grid[s.y][s.x] = Math.sin(t * 2 + s.phase) > 0.7 ? '✦' : '·';
        }
      }
      const mid = chars('mid');
      for (let x = 0; x < c; x++) {
        const band = r * (0.35 + 0.2 * Math.sin(x * 0.14 + t * 0.55) + 0.1 * Math.cos(x * 0.27 - t * 0.4));
        const height = 2.6 + Math.sin(x * 0.11 - t * 0.8) * 1.4;
        for (let y = 0; y < r; y++) {
          const d = Math.abs(y - band);
          if (d < height) {
            const intensity = 1 - d / height;
            grid[y][x] = intensity > 0.72 ? '▓' : intensity > 0.42 ? '▒' : mid[x % mid.length] || '░';
          }
        }
      }
    },
  };
}

// Мерцающие созвездия.
export function constellationScene(): AsciiSceneDef {
  let t = 0;
  let nodes: Array<{ x: number; y: number; vx: number; vy: number; phase: number }> = [];
  return {
    id: 'constellation',
    init(c, r, rng) {
      t = 0;
      const count = Math.max(6, Math.round(c * r * 0.03 * density()));
      nodes = Array.from({ length: count }, () => ({
        x: rng() * c,
        y: rng() * r,
        vx: (rng() - 0.5) * 0.8,
        vy: (rng() - 0.5) * 0.4,
        phase: rng() * 6.28,
      }));
    },
    update(step, now) {
      t = now;
      for (const n of nodes) {
        n.x += n.vx * step;
        n.y += n.vy * step;
      }
    },
    render(grid, c, r) {
      for (const n of nodes) {
        const x = ((Math.round(n.x) % c) + c) % c;
        const y = ((Math.round(n.y) % r) + r) % r;
        const glow = Math.sin(t * 1.7 + n.phase);
        grid[y][x] = glow > 0.55 ? '✦' : glow > 0 ? '✧' : glow > -0.45 ? '+' : '·';
        if (glow > 0.65 && x + 1 < c && grid[y][x + 1] === ' ') {
          grid[y][x + 1] = '·';
        }
      }
    },
  };
}
