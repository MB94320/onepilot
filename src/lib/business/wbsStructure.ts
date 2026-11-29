export type WbsRow = {
  id?: unknown;
  parent_task_id?: unknown;
  wbs_code?: unknown;
  code?: unknown;
  name?: unknown;
  sequence_order?: unknown;
};

export type WbsNode<T> = {
  task: T;
  key: string;
  parentKey: string | null;
  sourceParentKey: string | null;
  depth: number;
  level: number | null;
  hasChildren: boolean;
  orphan: boolean;
  cycle: boolean;
};

function taskId(value: unknown) {
  return typeof value === "string" && value.trim() ? value : null;
}

/** Parent references define a single project's hierarchy. The project is level 1. */
export function orderedWbs<T extends WbsRow>(rows: readonly T[]): WbsNode<T>[] {
  const byId = new Map<string, string>();
  const duplicateIds = new Set<string>();
  const entries = rows.map((task, index) => {
    const id = taskId(task.id);
    const key = id && !byId.has(id) ? id : `invalid-task:${index}`;
    if (id && byId.has(id)) duplicateIds.add(id);
    else if (id) byId.set(id, key);
    return { task, id, key };
  });
  const entriesByKey = new Map(entries.map(entry => [entry.key, entry]));
  const parents = new Map(entries.map(entry => {
    const parentId = taskId(entry.task.parent_task_id);
    return [entry.key, parentId && !duplicateIds.has(parentId) ? byId.get(parentId) ?? null : null];
  }));

  const visited = new Set<string>();
  const cycles = new Set<string>();
  for (const { key } of entries) {
    const path: string[] = [];
    const indexes = new Map<string, number>();
    let cursor: string | null = key;
    while (cursor && !visited.has(cursor)) {
      const repeated = indexes.get(cursor);
      if (repeated !== undefined) {
        path.slice(repeated).forEach(id => cycles.add(id));
        break;
      }
      indexes.set(cursor, path.length);
      path.push(cursor);
      cursor = parents.get(cursor) ?? null;
    }
    path.forEach(id => visited.add(id));
  }

  const siblings = new Map<string | null, string[]>();
  for (const { key } of entries) {
    const parentKey = cycles.has(key) ? null : parents.get(key) ?? null;
    const group = siblings.get(parentKey);
    if (group) group.push(key);
    else siblings.set(parentKey, [key]);
  }
  const natural = new Intl.Collator("fr", { numeric: true });
  const sequence = (task: T) => typeof task.sequence_order === "number" && Number.isFinite(task.sequence_order)
    ? task.sequence_order : Infinity;
  const sortKey = (key: string) => {
    const task = entriesByKey.get(key)!.task;
    return String(task.wbs_code || task.code || key);
  };
  for (const group of siblings.values()) {
    group.sort((a, b) => sequence(entriesByKey.get(a)!.task) - sequence(entriesByKey.get(b)!.task)
      || natural.compare(sortKey(a), sortKey(b)) || natural.compare(a, b));
  }

  const result: WbsNode<T>[] = [];
  const pending = (siblings.get(null) ?? []).slice().reverse()
    .map(key => ({ key, parentKey: null as string | null, depth: 0, orphan: false, cycle: false }));
  while (pending.length) {
    const { key, parentKey, depth, orphan: orphanAncestor, cycle: cycleAncestor } = pending.pop()!;
    const { task, id } = entriesByKey.get(key)!;
    const nodeCycle = cycles.has(key);
    const cycle = cycleAncestor || nodeCycle;
    const orphan = orphanAncestor || !id || duplicateIds.has(id)
      || (!parentKey && !nodeCycle && Boolean(task.parent_task_id));
    const children = siblings.get(key) ?? [];
    result.push({ task, key, parentKey, sourceParentKey: parentKey, depth, orphan, cycle, level: orphan || cycle ? null : depth + 2, hasChildren: children.length > 0 });
    for (let index = children.length - 1; index >= 0; index--) {
      pending.push({ key: children[index], parentKey: key, depth: depth + 1, orphan, cycle });
    }
  }
  return result;
}

export function expandedWbsRows<T>(nodes: readonly WbsNode<T>[], collapsedKeys: ReadonlySet<string>) {
  const hidden = new Set<string>();
  return nodes.filter(node => {
    if (!node.parentKey || (!collapsedKeys.has(node.parentKey) && !hidden.has(node.parentKey))) return true;
    hidden.add(node.key);
    return false;
  });
}

/** Keep the canonical level while linking the current display only through matching rows. */
export function filteredWbsRows<T>(nodes: readonly WbsNode<T>[], matches: (node: WbsNode<T>) => boolean) {
  const nearestVisible = new Map<string, WbsNode<T> | null>();
  const result: WbsNode<T>[] = [];
  for (const node of nodes) {
    const visibleParent = node.parentKey ? nearestVisible.get(node.parentKey) ?? null : null;
    if (!matches(node)) {
      nearestVisible.set(node.key, visibleParent);
      continue;
    }
    if (visibleParent) visibleParent.hasChildren = true;
    const visibleNode = { ...node, parentKey: visibleParent?.key ?? null, hasChildren: false };
    nearestVisible.set(node.key, visibleNode);
    result.push(visibleNode);
  }
  return result;
}

export const wbsGraphCard = { width: 196, height: 84 };
const graphGap = { x: 18, y: 32 };
const graphPadding = 16;

/** Position the visible forest without recursion. Each branch owns a distinct span. */
export function layoutWbsGraph<T>(nodes: readonly WbsNode<T>[]) {
  type Position = { x: number; y: number };
  const children = new Map<string | null, WbsNode<T>[]>();
  for (const node of nodes) {
    const group = children.get(node.parentKey);
    if (group) group.push(node);
    else children.set(node.parentKey, [node]);
  }
  const spans = new Map<string, number>();
  const branchWidth = (key: string | null) =>
    (children.get(key) ?? []).reduce((sum, child) => sum + spans.get(child.key)!, 0) || 1;
  for (let index = nodes.length - 1; index >= 0; index--) spans.set(nodes[index].key, branchWidth(nodes[index].key));

  const step = { x: wbsGraphCard.width + graphGap.x, y: wbsGraphCard.height + graphGap.y };
  const total = branchWidth(null);
  const root: Position = { x: graphPadding + (total - 1) * step.x / 2, y: graphPadding };
  const offsets = new Map<string | null, number>([[null, 0]]);
  const positions = new Map<string | null, Position>([[null, root]]);
  const cards = nodes.map(node => {
    const offset = offsets.get(node.parentKey)!;
    const span = spans.get(node.key)!;
    const position = {
      x: graphPadding + (offset + (span - 1) / 2) * step.x,
      y: graphPadding + (node.depth + 1) * step.y,
    };
    offsets.set(node.key, offset);
    offsets.set(node.parentKey, offset + span);
    positions.set(node.key, position);
    return { ...position, node };
  });
  const lines: Array<{ x: number; y: number; width: number; height: number }> = [];
  for (const [parentKey, group] of children) {
    // Filters can omit an intermediate node. Never draw a substitute parent link.
    const connected = group.filter(node => node.sourceParentKey === parentKey && (parentKey !== null || node.level === 2));
    if (!connected.length) continue;
    const parent = positions.get(parentKey)!;
    const y = parent.y + wbsGraphCard.height;
    const trunk = y + graphGap.y / 2;
    const center = parent.x + wbsGraphCard.width / 2;
    const endpoints = connected.map(node => positions.get(node.key)!.x + wbsGraphCard.width / 2);
    const left = Math.min(center, endpoints[0]);
    const right = Math.max(center, endpoints[endpoints.length - 1]);
    lines.push({ x: center, y, width: 1, height: trunk - y });
    if (right > left) lines.push({ x: left, y: trunk, width: right - left + 1, height: 1 });
    for (const x of endpoints) lines.push({ x, y: trunk, width: 1, height: y + graphGap.y - trunk });
  }
  return {
    root, cards, lines,
    width: graphPadding * 2 + wbsGraphCard.width + (total - 1) * step.x,
    height: graphPadding + cards.reduce((bottom, card) => Math.max(bottom, card.y), root.y) + wbsGraphCard.height,
  };
}
