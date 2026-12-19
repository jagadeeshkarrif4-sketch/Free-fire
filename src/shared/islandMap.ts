export const WORLD_SIZE = 2400;
export const ISLAND_CENTER = WORLD_SIZE / 2;

export interface IslandPOI {
  id: string;
  name: string;
  x: number;
  y: number;
  radius: number;
}

export interface RectObstacle {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'building' | 'container' | 'wall' | 'bunker';
  color: string;
  roofColor: string;
  label?: string;
}

export interface CircleObstacle {
  id: string;
  x: number;
  y: number;
  r: number; // collision radius
  canopyR?: number; // visual tree canopy radius
  kind: 'tree' | 'rock' | 'palm';
}

export interface RoadSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
}

export const ISLAND_POIS: IslandPOI[] = [
  { id: 'clock-tower', name: 'Clock Tower', x: 860, y: 1180, radius: 190 },
  { id: 'peak', name: 'Peak', x: 1470, y: 1120, radius: 190 },
  { id: 'factory', name: 'Factory', x: 1180, y: 630, radius: 195 },
  { id: 'mill', name: 'Mill', x: 760, y: 1640, radius: 165 },
  { id: 'shipyard', name: 'Shipyard', x: 1610, y: 1640, radius: 185 },
  { id: 'pochinok', name: 'Pochinok', x: 1690, y: 780, radius: 165 },
];

export const ISLAND_ROADS: RoadSegment[] = [
  { x1: 860, y1: 1180, x2: 1470, y2: 1120, width: 64 },
  { x1: 860, y1: 1180, x2: 1180, y2: 630, width: 58 },
  { x1: 1470, y1: 1120, x2: 1180, y2: 630, width: 56 },
  { x1: 1470, y1: 1120, x2: 1690, y2: 780, width: 52 },
  { x1: 860, y1: 1180, x2: 760, y2: 1640, width: 54 },
  { x1: 1470, y1: 1120, x2: 1610, y2: 1640, width: 54 },
  { x1: 760, y1: 1640, x2: 1610, y2: 1640, width: 48 },
];

export const RECT_OBSTACLES: RectObstacle[] = [
  // Clock Tower central landmark
  { id: 'ct-main', x: 805, y: 1110, w: 110, h: 120, kind: 'building', color: '#78716c', roofColor: '#57534e', label: 'Tower' },
  { id: 'ct-west', x: 660, y: 1090, w: 72, h: 110, kind: 'building', color: '#6b7280', roofColor: '#4b5563' },
  { id: 'ct-north', x: 765, y: 970, w: 150, h: 52, kind: 'wall', color: '#9ca3af', roofColor: '#6b7280' },
  { id: 'ct-c1', x: 965, y: 1125, w: 54, h: 24, kind: 'container', color: '#b45309', roofColor: '#92400e' },
  { id: 'ct-c2', x: 965, y: 1225, w: 26, h: 66, kind: 'container', color: '#1d4ed8', roofColor: '#1e40af' },
  { id: 'ct-south', x: 780, y: 1295, w: 128, h: 54, kind: 'bunker', color: '#64748b', roofColor: '#475569' },

  // Peak compound
  { id: 'pk-hall', x: 1410, y: 1045, w: 138, h: 86, kind: 'building', color: '#8a7e6e', roofColor: '#655a4c', label: 'Peak' },
  { id: 'pk-east', x: 1595, y: 1070, w: 68, h: 120, kind: 'building', color: '#71717a', roofColor: '#52525b' },
  { id: 'pk-w1', x: 1350, y: 1185, w: 110, h: 26, kind: 'wall', color: '#78716c', roofColor: '#57534e' },
  { id: 'pk-c1', x: 1510, y: 1220, w: 64, h: 26, kind: 'container', color: '#991b1b', roofColor: '#7f1d1d' },
  { id: 'pk-n1', x: 1400, y: 945, w: 80, h: 42, kind: 'bunker', color: '#64748b', roofColor: '#475569' },

  // Factory industrial zone
  { id: 'fc-wh1', x: 1060, y: 550, w: 160, h: 78, kind: 'building', color: '#64748b', roofColor: '#3f4f61', label: 'Factory' },
  { id: 'fc-wh2', x: 1265, y: 565, w: 96, h: 118, kind: 'building', color: '#52525b', roofColor: '#3f3f46' },
  { id: 'fc-c1', x: 1085, y: 695, w: 68, h: 28, kind: 'container', color: '#c2410c', roofColor: '#9a3412' },
  { id: 'fc-c2', x: 1185, y: 710, w: 28, h: 66, kind: 'container', color: '#0369a1', roofColor: '#075985' },
  { id: 'fc-c3', x: 1280, y: 735, w: 72, h: 26, kind: 'container', color: '#4d7c0f', roofColor: '#3f6212' },

  // Mill southwest
  { id: 'ml-1', x: 690, y: 1560, w: 128, h: 68, kind: 'building', color: '#854d0e', roofColor: '#713f12', label: 'Mill' },
  { id: 'ml-2', x: 855, y: 1585, w: 74, h: 105, kind: 'building', color: '#78716c', roofColor: '#57534e' },
  { id: 'ml-c1', x: 705, y: 1695, w: 78, h: 26, kind: 'container', color: '#b45309', roofColor: '#92400e' },

  // Shipyard southeast
  { id: 'sy-1', x: 1510, y: 1560, w: 80, h: 30, kind: 'container', color: '#0284c7', roofColor: '#0369a1' },
  { id: 'sy-2', x: 1620, y: 1545, w: 92, h: 32, kind: 'container', color: '#b91c1c', roofColor: '#991b1b' },
  { id: 'sy-3', x: 1530, y: 1665, w: 136, h: 72, kind: 'building', color: '#475569', roofColor: '#334155', label: 'Dock' },
  { id: 'sy-4', x: 1710, y: 1615, w: 30, h: 98, kind: 'container', color: '#d97706', roofColor: '#b45309' },

  // Pochinok northeast
  { id: 'po-1', x: 1625, y: 710, w: 96, h: 66, kind: 'building', color: '#a16207', roofColor: '#713f12', label: 'Pochinok' },
  { id: 'po-2', x: 1755, y: 745, w: 72, h: 88, kind: 'building', color: '#78716c', roofColor: '#57534e' },
  { id: 'po-3', x: 1640, y: 840, w: 88, h: 42, kind: 'bunker', color: '#64748b', roofColor: '#475569' },

  // Mid-island tactical cover barriers
  { id: 'cov-1', x: 1125, y: 1090, w: 86, h: 24, kind: 'wall', color: '#9ca3af', roofColor: '#6b7280' },
  { id: 'cov-2', x: 1185, y: 1255, w: 26, h: 90, kind: 'wall', color: '#9ca3af', roofColor: '#6b7280' },
  { id: 'cov-3', x: 1135, y: 1475, w: 84, h: 28, kind: 'container', color: '#b45309', roofColor: '#92400e' },
  { id: 'cov-4', x: 1005, y: 845, w: 74, h: 26, kind: 'wall', color: '#9ca3af', roofColor: '#6b7280' },
  { id: 'cov-5', x: 1320, y: 830, w: 26, h: 72, kind: 'container', color: '#0369a1', roofColor: '#075985' },
  { id: 'cov-6', x: 560, y: 1320, w: 72, h: 46, kind: 'bunker', color: '#64748b', roofColor: '#475569' },
  { id: 'cov-7', x: 1840, y: 1260, w: 66, h: 80, kind: 'bunker', color: '#64748b', roofColor: '#475569' },
];

// Deterministic island coast radius for organic scalloped shape
export function getIslandRadiusAtAngle(angle: number): number {
  return (
    1025 +
    Math.sin(angle * 3 + 0.4) * 58 +
    Math.cos(angle * 5 - 0.9) * 34 +
    Math.sin(angle * 8 + 1.2) * 18
  );
}

export function isPointOnLand(x: number, y: number, margin = 0): boolean {
  const dx = x - ISLAND_CENTER;
  const dy = y - ISLAND_CENTER;
  const dist = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  return dist < getIslandRadiusAtAngle(angle) - margin;
}

// Deterministic pseudo-random helper for placing trees/rocks consistently on server & client
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointNearRect(x: number, y: number, r: RectObstacle, pad: number): boolean {
  return x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad;
}

function pointOnRoad(x: number, y: number, pad = 20): boolean {
  for (const s of ISLAND_ROADS) {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const lenSq = dx * dx + dy * dy;
    const t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / lenSq));
    const px = s.x1 + t * dx;
    const py = s.y1 + t * dy;
    if (Math.hypot(x - px, y - py) < s.width * 0.5 + pad) return true;
  }
  return false;
}

export const CIRCLE_OBSTACLES: CircleObstacle[] = (() => {
  const rng = mulberry32(20261219);
  const items: CircleObstacle[] = [];

  for (let i = 0; i < 140; i++) {
    const angle = rng() * Math.PI * 2;
    const maxR = getIslandRadiusAtAngle(angle) - 85;
    const dist = Math.sqrt(rng()) * maxR;
    const x = ISLAND_CENTER + Math.cos(angle) * dist;
    const y = ISLAND_CENTER + Math.sin(angle) * dist;

    if (pointOnRoad(x, y, 28)) continue;
    if (RECT_OBSTACLES.some((r) => pointNearRect(x, y, r, 46))) continue;
    if (items.some((c) => Math.hypot(x - c.x, y - c.y) < 62)) continue;

    const roll = rng();
    if (dist > maxR - 140) {
      items.push({
        id: `palm-${i}`,
        x,
        y,
        r: 13,
        canopyR: 34 + rng() * 10,
        kind: 'palm',
      });
    } else if (roll < 0.28) {
      items.push({
        id: `rock-${i}`,
        x,
        y,
        r: 18 + rng() * 14,
        kind: 'rock',
      });
    } else {
      items.push({
        id: `tree-${i}`,
        x,
        y,
        r: 14,
        canopyR: 32 + rng() * 14,
        kind: 'tree',
      });
    }
  }
  return items;
})();

export function clampToWalkableLand(x: number, y: number, radius = 16): { x: number; y: number } {
  let nx = x;
  let ny = y;

  // Keep inside coastline
  const dx = nx - ISLAND_CENTER;
  const dy = ny - ISLAND_CENTER;
  const angle = Math.atan2(dy, dx);
  const maxR = getIslandRadiusAtAngle(angle) - radius - 18;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) {
    nx = ISLAND_CENTER + Math.cos(angle) * maxR;
    ny = ISLAND_CENTER + Math.sin(angle) * maxR;
  }

  // Push out of rect obstacles
  for (const r of RECT_OBSTACLES) {
    const closestX = Math.max(r.x, Math.min(nx, r.x + r.w));
    const closestY = Math.max(r.y, Math.min(ny, r.y + r.h));
    const ox = nx - closestX;
    const oy = ny - closestY;
    const dSq = ox * ox + oy * oy;
    if (dSq < radius * radius) {
      if (dSq === 0) {
        const dLeft = nx - r.x;
        const dRight = r.x + r.w - nx;
        const dTop = ny - r.y;
        const dBottom = r.y + r.h - ny;
        const m = Math.min(dLeft, dRight, dTop, dBottom);
        if (m === dLeft) nx = r.x - radius;
        else if (m === dRight) nx = r.x + r.w + radius;
        else if (m === dTop) ny = r.y - radius;
        else ny = r.y + r.h + radius;
      } else {
        const d = Math.sqrt(dSq);
        nx = closestX + (ox / d) * radius;
        ny = closestY + (oy / d) * radius;
      }
    }
  }

  // Push out of circle obstacles
  for (const c of CIRCLE_OBSTACLES) {
    const ox = nx - c.x;
    const oy = ny - c.y;
    const minDist = radius + c.r;
    const dSq = ox * ox + oy * oy;
    if (dSq < minDist * minDist && dSq > 0.0001) {
      const d = Math.sqrt(dSq);
      nx = c.x + (ox / d) * minDist;
      ny = c.y + (oy / d) * minDist;
    }
  }

  return { x: nx, y: ny };
}

export function rayIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r: RectObstacle
): number | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let tmin = 0;
  let tmax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (x1 < r.x || x1 > r.x + r.w) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (r.x - x1) * inv;
    let t2 = (r.x + r.w - x1) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dy) < 1e-8) {
    if (y1 < r.y || y1 > r.y + r.h) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (r.y - y1) * inv;
    let t2 = (r.y + r.h - y1) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin >= 0 && tmin <= 1 ? tmin : null;
}

export function rayIntersectsCircle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number
): number | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fx = x1 - cx;
  const fy = y1 - cy;
  const a = dx * dx + dy * dy;
  if (a < 1e-8) return null;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  let disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  disc = Math.sqrt(disc);
  const t1 = (-b - disc) / (2 * a);
  if (t1 >= 0 && t1 <= 1) return t1;
  const t2 = (-b + disc) / (2 * a);
  if (t2 >= 0 && t2 <= 1) return t2;
  return null;
}

export function findRandomLandPoint(margin = 90): { x: number; y: number } {
  for (let i = 0; i < 60; i++) {
    const x = ISLAND_CENTER + (Math.random() - 0.5) * 1900;
    const y = ISLAND_CENTER + (Math.random() - 0.5) * 1900;
    if (!isPointOnLand(x, y, margin)) continue;
    if (RECT_OBSTACLES.some((r) => pointNearRect(x, y, r, 24))) continue;
    if (CIRCLE_OBSTACLES.some((c) => Math.hypot(x - c.x, y - c.y) < c.r + 22)) continue;
    return { x, y };
  }
  return { x: ISLAND_CENTER, y: ISLAND_CENTER };
}
