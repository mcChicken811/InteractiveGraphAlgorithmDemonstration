import type { NodeId } from '../graph.js';
import type { ForestDiagram } from './types.js';

/**
 * Places a tree, given by each vertex's parent (the root's is null), as a tidy tree for
 * "Show as tree": rows by depth (the root on row 0); leaves two column units apart, in the
 * order a depth-first walk meets them (children in the order they appear in `parent`);
 * each parent centred over its first and last child. Vertices not connected to `root`
 * through `parent` are left out, and so is any loop in `parent` (a negative-weight cycle
 * can make Bellman–Ford's predecessors loop, even back to the root): each vertex is
 * placed once. Pure.
 */
export function tidyTree(root: NodeId, parent: ReadonlyMap<NodeId, NodeId | null>): ForestDiagram['places'] {
  const children = new Map<NodeId, NodeId[]>();
  for (const [v, u] of parent) {
    if (u === null) continue;
    children.set(u, [...(children.get(u) ?? []), v]);
  }
  const places: ForestDiagram['places'] = [];
  const placed = new Set<NodeId>([root]);
  let slot = 0;
  const place = (v: NodeId, row: number): number => {
    const kids = (children.get(v) ?? []).filter((kid) => !placed.has(kid));
    for (const kid of kids) placed.add(kid);
    let column: number;
    if (kids.length === 0) column = 2 * slot++;
    else {
      const cols = kids.map((kid) => place(kid, row + 1));
      column = (cols[0] + cols[cols.length - 1]) / 2;
    }
    places.push({ id: v, column, row });
    return column;
  };
  place(root, 0);
  return places;
}

/**
 * Angles for a radial tree (Eades, "Drawing Free Trees", 1992): the root in the middle, and
 * each vertex in the middle of an angular wedge that its parent's wedge shares out among
 * the children by how many leaves each one's subtree has, so subtrees fan out side by side
 * without crossing. The root's wedge is the full circle, from straight up, clockwise.
 * Vertices not connected to `root` through `parent` (or caught in a loop) get no angle.
 */
export function radialAngles(root: NodeId, parent: ReadonlyMap<NodeId, NodeId | null>): Map<NodeId, number> {
  const children = new Map<NodeId, NodeId[]>();
  for (const [v, u] of parent) {
    if (u === null) continue;
    children.set(u, [...(children.get(u) ?? []), v]);
  }
  // The tree reachable from the root, each vertex once.
  const kids = new Map<NodeId, NodeId[]>();
  const seen = new Set<NodeId>([root]);
  const order: NodeId[] = [root];
  for (let i = 0; i < order.length; i++) {
    const own = (children.get(order[i]) ?? []).filter((c) => !seen.has(c));
    for (const c of own) seen.add(c);
    kids.set(order[i], own);
    order.push(...own);
  }
  const leaves = new Map<NodeId, number>();
  for (const v of [...order].reverse()) {
    const own = kids.get(v)!;
    leaves.set(v, own.length ? own.reduce((sum, c) => sum + leaves.get(c)!, 0) : 1);
  }
  const angles = new Map<NodeId, number>();
  const assign = (v: NodeId, start: number, span: number): void => {
    angles.set(v, start + span / 2);
    let at = start;
    for (const c of kids.get(v)!) {
      const share = (span * leaves.get(c)!) / leaves.get(v)!;
      assign(c, at, share);
      at += share;
    }
  };
  assign(root, -Math.PI / 2, 2 * Math.PI);
  return angles;
}
