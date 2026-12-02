import { describe, expect, it } from 'vitest';
import {
  ASIDE_GAP,
  ASIDE_MARGIN,
  FOREST_DEFAULTS,
  MIN_RADIUS,
  RADIAL_GAP,
  ROW_DEFAULTS,
  forestLayout,
  halfEllipse,
  radialLayout,
  rowLayout,
  treeLayout,
  type Point,
} from '../src/arc-diagram.js';
import { radialAngles } from '../src/algorithms/tidy-tree.js';

const BOUNDS = { width: 1000, height: 600 };

describe('forestLayout', () => {
  const tree = [
    { column: 3.5, row: 0 },
    { column: 2.5, row: 1 },
    { column: 5.5, row: 1 },
    { column: 9.5, row: 0 },
  ];

  it('maps columns to x at up to maxUnit per time unit, centred, and rows to evenly spaced y', () => {
    const p = forestLayout(tree, BOUNDS);
    expect(p[2].x - p[1].x).toBeCloseTo(3 * FOREST_DEFAULTS.maxUnit);
    expect((p[1].x + p[3].x) / 2).toBeCloseTo(500); // the span is centred
    expect(p[0].y).toBeCloseTo(p[3].y);
    expect(p[1].y - p[0].y).toBeCloseTo(FOREST_DEFAULTS.maxRowHeight);
    // The rows are centred in the space between the pads.
    const middle = (FOREST_DEFAULTS.padTop + 600 - FOREST_DEFAULTS.padBottom) / 2;
    expect((p[0].y + p[1].y) / 2).toBeCloseTo(middle);
  });

  it('shrinks the unit and the rows to fit', () => {
    const wide = Array.from({ length: 40 }, (_, i) => ({ column: i * 2 + 1.5, row: i % 12 }));
    const p = forestLayout(wide, BOUNDS);
    const xs = p.map((q) => q.x);
    const ys = p.map((q) => q.y);
    expect(Math.min(...xs)).toBeCloseTo(FOREST_DEFAULTS.padX);
    expect(Math.max(...xs)).toBeCloseTo(1000 - FOREST_DEFAULTS.padX);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(FOREST_DEFAULTS.padTop);
    expect(Math.max(...ys)).toBeLessThanOrEqual(600 - FOREST_DEFAULTS.padBottom);
  });

  it('one vertex sits in the middle; no vertices, no places', () => {
    const [p] = forestLayout([{ column: 1.5, row: 0 }], BOUNDS, { padTop: 0, padBottom: 0 });
    expect(p.x).toBeCloseTo(500);
    expect(forestLayout([], BOUNDS)).toEqual([]);
  });
});

describe('treeLayout', () => {
  const tree = [
    { column: 2, row: 0 },
    { column: 0, row: 1 },
    { column: 4, row: 1 },
  ];

  it('with nothing aside, is the forest layout', () => {
    expect(treeLayout(tree, 0, BOUNDS)).toEqual({ tree: forestLayout(tree, BOUNDS), aside: [] });
  });

  it('groups the vertices aside on the right, and centres the tree in the space left of them', () => {
    const { tree: t, aside } = treeLayout(tree, 3, BOUNDS);
    expect(aside).toHaveLength(3);
    // One column at the right pad, ASIDE_GAP apart, vertically centred between the pads.
    for (const p of aside) expect(p.x).toBeCloseTo(1000 - FOREST_DEFAULTS.padX);
    expect(aside[1].y - aside[0].y).toBeCloseTo(ASIDE_GAP);
    expect(aside[1].y).toBeCloseTo((FOREST_DEFAULTS.padTop + 600 - FOREST_DEFAULTS.padBottom) / 2);
    const right = 1000 - FOREST_DEFAULTS.padX - ASIDE_MARGIN - ASIDE_GAP / 2;
    for (const p of t) expect(p.x).toBeLessThanOrEqual(right);
    expect((t[1].x + t[2].x) / 2).toBeCloseTo((FOREST_DEFAULTS.padX + right) / 2);
  });

  it('wraps a large group into more columns, leftwards, never past the middle', () => {
    const { tree: t, aside } = treeLayout(tree, 30, BOUNDS);
    const xs = [...new Set(aside.map((p) => Math.round(p.x)))];
    expect(xs.length).toBeGreaterThan(1);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(500);
    for (const p of aside) {
      expect(p.y).toBeGreaterThanOrEqual(FOREST_DEFAULTS.padTop - 0.01);
      expect(p.y).toBeLessThanOrEqual(600 - FOREST_DEFAULTS.padBottom + 0.01);
    }
    for (const p of t) expect(p.x).toBeLessThan(Math.min(...xs));
  });
});

describe('rowLayout', () => {
  it('puts a few vertices on one centred row, at most maxGap apart', () => {
    const { positions, rows } = rowLayout(4, BOUNDS);
    expect(rows).toBe(1);
    const gaps = positions.slice(1).map((p, i) => p.x - positions[i].x);
    expect(gaps.every((g) => g === ROW_DEFAULTS.maxGap)).toBe(true);
    expect((positions[0].x + positions[3].x) / 2).toBeCloseTo(500);
    expect(new Set(positions.map((p) => p.y)).size).toBe(1);
  });

  it('spreads out to the edges before wrapping, never closer than minGap', () => {
    const { positions, rows } = rowLayout(10, BOUNDS);
    expect(rows).toBe(1);
    expect(positions[0].x).toBeCloseTo(ROW_DEFAULTS.padX);
    expect(positions[9].x).toBeCloseTo(1000 - ROW_DEFAULTS.padX);
    expect(positions[1].x - positions[0].x).toBeGreaterThanOrEqual(ROW_DEFAULTS.minGap);
  });

  it('wraps like text when the line would not fit: left to right, then the next row down', () => {
    const { positions, rows } = rowLayout(25, BOUNDS);
    const perRow = Math.floor((1000 - 2 * ROW_DEFAULTS.padX) / ROW_DEFAULTS.minGap) + 1;
    expect(rows).toBe(Math.ceil(25 / perRow));
    for (let i = 1; i < 25; i++) {
      const [p, q] = [positions[i - 1], positions[i]];
      if (i % perRow === 0) {
        expect(q.y).toBeGreaterThan(p.y); // next row…
        expect(q.x).toBeCloseTo(positions[0].x); // …starting at the left again
      } else {
        expect(q.y).toBe(p.y);
        expect(q.x).toBeGreaterThan(p.x);
      }
    }
    for (const p of positions) {
      expect(p.x).toBeGreaterThanOrEqual(ROW_DEFAULTS.padX - 1e-9);
      expect(p.x).toBeLessThanOrEqual(1000 - ROW_DEFAULTS.padX + 1e-9);
      expect(p.y).toBeGreaterThan(ROW_DEFAULTS.padTop);
      expect(p.y).toBeLessThan(600 - ROW_DEFAULTS.padBottom);
    }
  });

  it('limits arcs to half a row, so they stay clear of the neighbouring rows', () => {
    const one = rowLayout(3, BOUNDS);
    const three = rowLayout(25, BOUNDS);
    expect(three.rows).toBe(3);
    expect(three.maxBulge).toBeLessThan(one.maxBulge);
    const rowGap = three.positions[three.positions.length - 1].y - three.positions[0].y;
    expect(three.maxBulge).toBeLessThan(rowGap / (three.rows - 1) / 2);
  });

  it('handles nothing and a single vertex', () => {
    expect(rowLayout(0, BOUNDS).positions).toEqual([]);
    expect(rowLayout(1, BOUNDS).positions[0].x).toBeCloseTo(500);
  });
});

describe('halfEllipse', () => {
  const a = { x: 100, y: 300 };
  const b = { x: 500, y: 300 };
  const points = (d: string): Point[] => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ x: +m[1], y: +m[2] }));
  const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);

  it('a full bulge is a half circle with the segment a–b as its diameter', () => {
    const { d, mid } = halfEllipse(a, b, 200, 0, 0);
    const centre = { x: 300, y: 300 };
    for (const p of points(d)) expect(dist(p, centre)).toBeCloseTo(200, 1);
    expect(mid).toEqual({ x: 300, y: 100 }); // apex above (left of a → b)
    const ps = points(d);
    expect(ps[0]).toEqual(a);
    expect(ps[ps.length - 1]).toEqual(b);
  });

  it('a negative bulge goes below; going right to left flips the sides', () => {
    expect(halfEllipse(a, b, -200, 0, 0).mid).toEqual({ x: 300, y: 500 });
    expect(halfEllipse(b, a, 200, 0, 0).mid).toEqual({ x: 300, y: 500 });
  });

  it('never bulges past a half circle, and flattens when told to', () => {
    expect(halfEllipse(a, b, 900, 0, 0).mid.y).toBeCloseTo(100);
    const flat = halfEllipse(a, b, 80, 0, 0);
    expect(flat.mid.y).toBeCloseTo(220);
    expect(Math.min(...points(flat.d).map((p) => p.y))).toBeCloseTo(220, 0);
  });

  it('bulge 0 is a straight line', () => {
    expect(points(halfEllipse(a, b, 0, 0, 0).d).every((p) => p.y === 300)).toBe(true);
  });

  it('starts and ends at the given distances from the vertices (their rims)', () => {
    const ps = points(halfEllipse(a, b, 200, 20, 21).d);
    expect(dist(ps[0], a)).toBeCloseTo(20, 1);
    expect(dist(ps[ps.length - 1], b)).toBeCloseTo(21, 1);
  });
});

describe('radialAngles (Show by distance: directions)', () => {
  it('a star spreads its leaves evenly round the full circle, from straight up', () => {
    const parent = new Map<number, number | null>([[0, null], [1, 0], [2, 0], [3, 0], [4, 0]]);
    const angles = radialAngles(0, parent);
    const leaves = [1, 2, 3, 4].map((v) => angles.get(v)!);
    for (let i = 1; i < 4; i++) expect(leaves[i] - leaves[i - 1]).toBeCloseTo(Math.PI / 2);
    expect(leaves[0]).toBeCloseTo(-Math.PI / 2 + Math.PI / 4); // the middle of the first quarter
  });

  it('each subtree gets a wedge sized by its leaves, inside its parent’s wedge', () => {
    // 0 → 1 → {3, 4, 5}; 0 → 2 (a leaf): 1's subtree has 3 of the 4 leaves.
    const parent = new Map<number, number | null>([[0, null], [1, 0], [2, 0], [3, 1], [4, 1], [5, 1]]);
    const a = radialAngles(0, parent);
    const start = -Math.PI / 2;
    expect(a.get(1)).toBeCloseTo(start + (2 * Math.PI * 3) / 4 / 2); // the middle of its ¾ wedge
    expect(a.get(2)).toBeCloseTo(start + (2 * Math.PI * 3) / 4 + Math.PI / 4);
    for (const v of [3, 4, 5]) {
      expect(a.get(v)!).toBeGreaterThan(start);
      expect(a.get(v)!).toBeLessThan(start + (2 * Math.PI * 3) / 4);
    }
  });

  it('leaves out vertices not hanging from the root, and survives a loop', () => {
    const parent = new Map<number, number | null>([[0, null], [1, 0], [2, 3], [3, 2]]);
    expect([...radialAngles(0, parent).keys()].sort()).toEqual([0, 1]);
  });
});

describe('radialLayout (Show by distance: positions)', () => {
  const BOUNDS = { width: 1000, height: 700 };
  const opts = { padX: 56, padTop: 80, padBottom: 96 };
  const middle = { x: 500, y: 80 + (700 - 80 - 96) / 2 };

  it('puts the centre in the middle and the others out in proportion to their distance', () => {
    const places = [
      { radius: 0, angle: 0 },
      { radius: 10, angle: 0 }, // right
      { radius: 20, angle: Math.PI / 2 }, // down
      { radius: 40, angle: Math.PI }, // left: the farthest, at the edge of the room
    ];
    const { points, centre, scale } = radialLayout(places, 0, 0, BOUNDS, opts);
    expect(centre).toEqual(middle);
    expect(points[0]).toEqual(middle);
    const room = Math.min((1000 - 112) / 2, (700 - 80 - 96) / 2);
    expect(scale).toBeCloseTo(room / 40);
    const r = (p: Point) => Math.hypot(p.x - middle.x, p.y - middle.y);
    expect(r(points[3])).toBeCloseTo(room);
    expect(r(points[2]) / r(points[1])).toBeCloseTo(2);
    expect(points[1].y).toBeCloseTo(middle.y); // its direction kept
    expect(points[3].x).toBeLessThan(middle.x);
  });

  it('never nearer the centre than MIN_RADIUS (distance 0 included)', () => {
    const { points } = radialLayout([{ radius: 0, angle: 0 }, { radius: 0, angle: 1 }, { radius: 100, angle: 3 }], 0, 0, BOUNDS, opts);
    expect(Math.hypot(points[1].x - middle.x, points[1].y - middle.y)).toBeCloseTo(MIN_RADIUS);
  });

  it('spreads crowded vertices along their circles: radii kept, every pair RADIAL_GAP apart', () => {
    // Twelve vertices at about the same distance and direction.
    const places = [{ radius: 0, angle: 0 }, ...Array.from({ length: 12 }, (_, i) => ({ radius: 50 + (i % 3), angle: 0.01 * i }))];
    places.push({ radius: 100, angle: 2 });
    const { points, scale } = radialLayout(places, 0, 0, BOUNDS, opts);
    places.forEach((p, i) => {
      if (i === 0) return;
      expect(Math.hypot(points[i].x - middle.x, points[i].y - middle.y)).toBeCloseTo(Math.max(MIN_RADIUS, p.radius * scale), 6);
    });
    for (let i = 1; i < points.length; i++)
      for (let j = i + 1; j < points.length; j++)
        expect(Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y)).toBeGreaterThan(RADIAL_GAP - 1);
  });

  it('gives one circle per distance, through the vertices at it; distances held out at MIN_RADIUS share one', () => {
    const places = [
      { radius: 0, angle: 0 }, // the centre: no circle
      { radius: 1, angle: 0 }, // 1 and 2 are both nearer than MIN_RADIUS: one circle
      { radius: 2, angle: 1 },
      { radius: 30, angle: 2 },
      { radius: 30, angle: 3 }, // the same distance: the same circle
      { radius: 60, angle: 4 },
    ];
    const { rings, points, scale } = radialLayout(places, 0, 0, BOUNDS, opts);
    expect(rings).toEqual([
      { radius: MIN_RADIUS, distances: [1, 2] },
      { radius: 30 * scale, distances: [30] },
      { radius: 60 * scale, distances: [60] },
    ]);
    // Each vertex lies on the circle of its distance.
    expect(Math.hypot(points[3].x - middle.x, points[3].y - middle.y)).toBeCloseTo(rings[1].radius);
    expect(Math.hypot(points[5].x - middle.x, points[5].y - middle.y)).toBeCloseTo(rings[2].radius);
  });

  it('zoom magnifies every distance about the centre; distances sharing the smallest circle then part', () => {
    const places = [
      { radius: 0, angle: 0 },
      { radius: 1, angle: 0 },
      { radius: 2, angle: 2 },
      { radius: 60, angle: 4 },
    ];
    const at1 = radialLayout(places, 0, 0, BOUNDS, { ...opts, minRadius: 14, gap: 16 });
    expect(at1.rings.map((r) => r.distances)).toEqual([[1, 2], [60]]); // 1 and 2 both held out at 14 px
    const at8 = radialLayout(places, 0, 0, BOUNDS, { ...opts, minRadius: 14, gap: 16, zoom: 8 });
    expect(at8.scale).toBeCloseTo(at1.scale * 8);
    expect(at8.rings.map((r) => r.distances)).toEqual([[1], [2], [60]]); // each its own circle
    expect(at8.rings[1].radius / at8.rings[0].radius).toBeCloseTo(2);
    expect(at8.centre).toEqual(at1.centre); // about the centre
  });

  it('with vertices set aside, the circle moves into the space to their left', () => {
    const { centre, aside } = radialLayout([{ radius: 0, angle: 0 }, { radius: 5, angle: 0 }], 0, 3, BOUNDS, opts);
    expect(aside).toHaveLength(3);
    for (const p of aside) expect(p.x).toBeGreaterThan(centre.x);
    expect(centre.x).toBeLessThan(500);
  });
});
