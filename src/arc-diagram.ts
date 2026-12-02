/**
 * Geometry for drawing the graph as an arc diagram (DFS's topological sort): the
 * vertices in a left-to-right line, wrapping into rows like text when they don't fit,
 * and edges as half circles whose diameter runs from one vertex to the other. Also the
 * layout of DFS's forest view (forestLayout), whose curved edges are flatter half
 * ellipses. Pure functions, no DOM.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  width: number;
  height: number;
}

export interface RowLayoutOptions {
  /** Space kept free at the left and right edges (from the vertex centres). */
  padX: number;
  /** Space kept free at the top (e.g. under the canvas toolbar) and bottom (the status bar). */
  padTop: number;
  padBottom: number;
  /** Preferred gap between neighbouring vertices; never more. */
  maxGap: number;
  /** Narrowest gap allowed; below it the line wraps into another row. */
  minGap: number;
}

export const ROW_DEFAULTS: RowLayoutOptions = { padX: 56, padTop: 80, padBottom: 96, maxGap: 150, minGap: 88 };

export interface RowLayout {
  /** Position of each vertex, in the given order. */
  positions: Point[];
  rows: number;
  /** How far an arc may bulge from its line before it would run into a neighbouring row or the edges. */
  maxBulge: number;
}

/**
 * Lays `count` vertices out left to right, centred in `bounds`. If they don't fit at
 * `minGap` apart, they continue on the next row (left to right again, top to bottom),
 * with the rows spread evenly over the height. Arcs above the first row and below the
 * last get the room up to the canvas edges.
 */
export function rowLayout(count: number, bounds: Bounds, options: Partial<RowLayoutOptions> = {}): RowLayout {
  const o = { ...ROW_DEFAULTS, ...options };
  if (count === 0) return { positions: [], rows: 0, maxBulge: 0 };
  const usable = Math.max(0, bounds.width - 2 * o.padX);
  const perRow = Math.max(1, Math.min(count, Math.floor(usable / o.minGap) + 1));
  const rows = Math.ceil(count / perRow);
  const gap = perRow > 1 ? Math.min(o.maxGap, usable / (perRow - 1)) : 0;
  const left = (bounds.width - gap * (perRow - 1)) / 2;
  const top = o.padTop;
  const height = Math.max(0, bounds.height - o.padTop - o.padBottom);
  const rowHeight = height / rows;
  const positions: Point[] = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / perRow);
    positions.push({ x: left + (i % perRow) * gap, y: top + rowHeight * (row + 0.5) });
  }
  return { positions, rows, maxBulge: Math.max(0, rowHeight / 2 - 4) };
}

export interface ForestLayoutOptions {
  padX: number;
  padTop: number;
  padBottom: number;
  /** Widest a time unit may be (px): siblings are at least two units apart. */
  maxUnit: number;
  /** Tallest a row may be (px). */
  maxRowHeight: number;
  /** The x range the vertex centres may use (default: padX in from each side). */
  left?: number;
  right?: number;
}

export const FOREST_DEFAULTS: ForestLayoutOptions = { padX: 56, padTop: 80, padBottom: 96, maxUnit: 72, maxRowHeight: 120 };

export interface ForestPlace {
  /** Across, in time units (DFS: the middle of the vertex's [d, f] interval). */
  column: number;
  /** Down: the depth (roots 0). */
  row: number;
}

/**
 * Places a forest as on the timestamp chart: rows top to bottom by depth, and columns
 * left to right on a time scale, both as large as fits (up to `maxUnit` px per time unit
 * and `maxRowHeight` per row) and centred in `bounds`.
 */
export function forestLayout(places: readonly ForestPlace[], bounds: Bounds, options: Partial<ForestLayoutOptions> = {}): Point[] {
  const o = { ...FOREST_DEFAULTS, ...options };
  if (places.length === 0) return [];
  const columns = places.map((p) => p.column);
  const [first, last] = [Math.min(...columns), Math.max(...columns)];
  const rows = Math.max(...places.map((p) => p.row)) + 1;
  const left = o.left ?? o.padX;
  const right = o.right ?? bounds.width - o.padX;
  const usableX = Math.max(0, right - left);
  const unit = last > first ? Math.min(o.maxUnit, usableX / (last - first)) : 0;
  const usableY = Math.max(0, bounds.height - o.padTop - o.padBottom);
  const rowHeight = Math.min(o.maxRowHeight, usableY / rows);
  const top = o.padTop + (usableY - rowHeight * rows) / 2;
  const centre = (first + last) / 2;
  return places.map((p) => ({
    x: (left + right) / 2 + (p.column - centre) * unit,
    y: top + rowHeight * (p.row + 0.5),
  }));
}

/** Space between the vertices of the group set aside (centre to centre), and before it. */
export const ASIDE_GAP = 64;
export const ASIDE_MARGIN = 56;

/**
 * A tree (laid out as forestLayout does) on the left, and the vertices `aside` (BFS: not
 * reached yet) in a compact group on the right: a grid, column by column, at ASIDE_GAP
 * px, vertically centred. With nothing aside, the tree has the whole width.
 */
export function treeLayout(
  places: readonly ForestPlace[],
  aside: number,
  bounds: Bounds,
  options: Partial<ForestLayoutOptions> = {},
): { tree: Point[]; aside: Point[] } {
  const o = { ...FOREST_DEFAULTS, ...options };
  if (aside === 0) return { tree: forestLayout(places, bounds, o), aside: [] };
  const usableY = Math.max(0, bounds.height - o.padTop - o.padBottom);
  const perColumn = Math.max(1, Math.floor(usableY / ASIDE_GAP) + 1);
  const columns = Math.ceil(aside / perColumn);
  const rows = Math.min(aside, perColumn);
  // The group's columns, rightmost at the right pad; never more than half the width.
  const right = bounds.width - o.padX;
  const groupLeft = Math.max(bounds.width / 2, right - (columns - 1) * ASIDE_GAP);
  const gapX = columns > 1 ? (right - groupLeft) / (columns - 1) : 0;
  const top = o.padTop + (usableY - (rows - 1) * ASIDE_GAP) / 2;
  const group: Point[] = [];
  for (let i = 0; i < aside; i++) {
    const [c, r] = [Math.floor(i / perColumn), i % perColumn];
    group.push({ x: groupLeft + c * gapX, y: top + r * ASIDE_GAP });
  }
  const tree = forestLayout(places, bounds, { ...o, right: Math.max(o.padX, groupLeft - ASIDE_MARGIN - ASIDE_GAP / 2) });
  return { tree, aside: group };
}

/** Show by distance: the nearest a vertex other than the centre is drawn to it (px). */
export const MIN_RADIUS = 64;
/** Show by distance: the least space between two vertices' centres (px: a vertex's width and a gap). */
export const RADIAL_GAP = 54;

/**
 * Places vertices around a centre by distance (Dijkstra's Show by distance): the centre
 * vertex (`centre`, an index into `places`) in the middle of the free space, every other
 * vertex in the direction of its `angle`, at a radius in proportion to its `radius` — the
 * farthest at the edge of the space — but never nearer than MIN_RADIUS, so vertices at
 * distance 0 do not cover the centre. `aside` vertices go in a group on the right, as in
 * treeLayout, and the circle is centred in the space to their left.
 *
 * Vertices at similar distances in similar directions would overlap (near the centre
 * especially, where the scale crowds them), so pairs closer than RADIAL_GAP are then
 * spread apart along their own circles: only their angles change, never their radii, so
 * the picture still reads distance as distance from the centre.
 */
export function radialLayout(
  places: ReadonlyArray<{ radius: number; angle: number }>,
  centre: number,
  aside: number,
  bounds: Bounds,
  options: Partial<ForestLayoutOptions & RadialOptions> = {},
): { points: Point[]; aside: Point[]; centre: Point; scale: number; rings: Ring[] } {
  const o = { ...FOREST_DEFAULTS, minRadius: MIN_RADIUS, gap: RADIAL_GAP, zoom: 1, ...options };
  const group = aside ? treeLayout([], aside, bounds, o).aside : [];
  const left = o.padX;
  const right = group.length ? Math.min(...group.map((p) => p.x)) - ASIDE_MARGIN - ASIDE_GAP / 2 : bounds.width - o.padX;
  const top = o.padTop;
  const bottom = bounds.height - o.padBottom;
  const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
  const room = Math.max(0, Math.min((right - left) / 2, (bottom - top) / 2));
  const farthest = Math.max(0, ...places.map((p) => p.radius).filter(Number.isFinite));
  // Zoom > 1 magnifies the distances (the farthest vertices then leave the canvas).
  const scale = farthest > 0 ? (room / farthest) * o.zoom : 0;
  const drawn = (radius: number) => Math.max(Math.min(o.minRadius, room), radius * scale);
  const radii = places.map((p, i) => (i === centre ? 0 : drawn(p.radius)));
  const angles = places.map((p) => p.angle);
  spreadAlongRings(radii, angles, centre, o.gap);
  const points = places.map((_, i) =>
    i === centre ? { ...middle } : { x: middle.x + radii[i] * Math.cos(angles[i]), y: middle.y + radii[i] * Math.sin(angles[i]) },
  );
  // One circle per distance the vertices are at (distances drawn at the same radius — those
  // held out at MIN_RADIUS — share one), innermost first.
  const rings: Ring[] = [];
  const distances = [...new Set(places.filter((_, i) => i !== centre).map((p) => p.radius))].filter(Number.isFinite).sort((a, b) => a - b);
  for (const distance of distances) {
    const radius = drawn(distance);
    const last = rings.at(-1);
    if (last && Math.abs(last.radius - radius) < 0.5) last.distances.push(distance);
    else rings.push({ radius, distances: [distance] });
  }
  return { points, aside: group, centre: middle, scale, rings };
}

/** Show by distance: how small vertices are allowed to sit, and how much the distances are magnified. */
export interface RadialOptions {
  /** The nearest a vertex other than the centre is drawn to it (px); default MIN_RADIUS. */
  minRadius: number;
  /** The least space between two vertices' centres (px); default RADIAL_GAP. */
  gap: number;
  /** Magnifies every distance by this (1: the farthest vertex at the edge of the space). */
  zoom: number;
}

/** Show by distance: a circle round the centre through the vertices at these distances. */
export interface Ring {
  /** Its radius on screen (px). */
  radius: number;
  /** The distances of the vertices on it (several when held out at MIN_RADIUS together). */
  distances: number[];
}

/**
 * Separates points given in polar form (radius, angle) that are closer than `gap` by
 * turning them apart along their circles — each pair half the missing arc each way — over
 * a few passes. Radii never change; the point at `fixed` (the centre) does not move.
 */
function spreadAlongRings(radii: number[], angles: number[], fixed: number, gap = RADIAL_GAP): void {
  const at = (i: number) => ({ x: radii[i] * Math.cos(angles[i]), y: radii[i] * Math.sin(angles[i]) });
  for (let pass = 0; pass < 200; pass++) {
    let moved = false;
    for (let i = 0; i < radii.length; i++) {
      for (let j = i + 1; j < radii.length; j++) {
        if (i === fixed || j === fixed) continue;
        const [p, q] = [at(i), at(j)];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        const dr = Math.abs(radii[i] - radii[j]);
        if (d >= gap - 0.5 || dr >= gap) continue;
        // The sideways (along-the-ring) distance they need, given how far apart their rings are.
        const need = Math.sqrt(gap * gap - dr * dr) - Math.sqrt(Math.max(0, d * d - dr * dr));
        let diff = angles[j] - angles[i];
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        const side = diff === 0 ? (i < j ? 1 : -1) : Math.sign(diff); // j turns this way, i the other
        angles[i] -= (side * need) / 2 / Math.max(1, radii[i]);
        angles[j] += (side * need) / 2 / Math.max(1, radii[j]);
        moved = true;
      }
    }
    if (!moved) break;
  }
}

export interface ArcPath {
  /** SVG path data, from the rim of `a` to the rim of `b`. */
  d: string;
  /** The arc's middle (its apex), where a label goes. */
  mid: Point;
}

/**
 * A half ellipse from a to b whose major axis is the segment a–b (a half circle when
 * |bulge| reaches half the distance), bulging `bulge` px to the left of the direction
 * a → b (screen coordinates: for a left-to-right edge, positive is up), negative to the
 * right. Bulge 0 is a straight line, so animating the bulge morphs a line into the arc.
 *
 * The path starts `trimStart` px from a and ends `trimEnd` px from b (measured straight,
 * i.e. at the node circles' rims), and is sampled into short segments so an arrowhead
 * marker at its end points along the curve.
 */
export function halfEllipse(a: Point, b: Point, bulge: number, trimStart: number, trimEnd: number, segments = 40): ArcPath {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  if (len < 1e-6) return { d: `M ${a.x} ${a.y}`, mid: m };
  const rx = len / 2;
  const ry = Math.max(-rx, Math.min(rx, bulge));
  const ux = dx / len;
  const uy = dy / len;
  // Left of the direction of travel, in y-down screen coordinates: (1, 0) → (0, -1).
  const nx = uy;
  const ny = -ux;
  // t = 0 at a, π/2 at the apex, π at b.
  const at = (t: number): Point => ({
    x: m.x - ux * rx * Math.cos(t) + nx * ry * Math.sin(t),
    y: m.y - uy * rx * Math.cos(t) + ny * ry * Math.sin(t),
  });
  const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
  // Distance from an end grows steadily towards the apex (ry ≤ rx), so bisect for the trims.
  const solve = (from: Point, lo: number, hi: number, target: number, rising: boolean): number => {
    for (let i = 0; i < 40; i++) {
      const midT = (lo + hi) / 2;
      const d = dist(at(midT), from);
      if (d < target === rising) lo = midT;
      else hi = midT;
    }
    return (lo + hi) / 2;
  };
  const apex = at(Math.PI / 2);
  const t0 = dist(apex, a) <= trimStart ? Math.PI / 2 : solve(a, 0, Math.PI / 2, trimStart, true);
  const t1 = dist(apex, b) <= trimEnd ? Math.PI / 2 : solve(b, Math.PI / 2, Math.PI, trimEnd, false);
  const points: string[] = [];
  for (let i = 0; i <= segments; i++) {
    const p = at(t0 + ((t1 - t0) * i) / segments);
    points.push(`${round(p.x)} ${round(p.y)}`);
  }
  return { d: `M ${points.join(' L ')}`, mid: apex };
}

function round(v: number): number {
  return Math.round(v * 100) / 100;
}
