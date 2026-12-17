export type TashjeerLayout = 'vertical' | 'horizontal' | 'orthogonal' | 'curved';
export type TashjeerNodeShape = 'rounded' | 'pill' | 'sharp' | 'ornate';
export type TashjeerColorTheme =
  | 'olive'
  | 'gold'
  | 'blue'
  | 'emerald'
  | 'purple'
  | 'crimson'
  | 'slate'
  | 'custom';
export type TashjeerArrowMode = 'static' | 'animated' | 'movable';

export interface TashjeerTreeNode {
  id: string;
  label: string;
  note?: string;
  color?: string;
  dx?: number;
  dy?: number;
  arrowBendX?: number;
  arrowBendY?: number;
  children: TashjeerTreeNode[];
}

export interface TashjeerData {
  id?: string;
  title: string;
  layout: TashjeerLayout;
  nodeShape: TashjeerNodeShape;
  colorTheme: TashjeerColorTheme;
  customColor?: string;
  arrowMode: TashjeerArrowMode;
  animatedFlow?: boolean;
  scale?: number;
  boxWidth?: number;
  root: TashjeerTreeNode;
}

export interface TashjeerPalette {
  id: TashjeerColorTheme;
  label: string;
  swatch: string;
  rootBg: string;
  rootFg: string;
  rootBorder: string;
  branchBg: string;
  branchFg: string;
  branchBorder: string;
  leafBg: string;
  leafFg: string;
  leafBorder: string;
  arrowColor: string;
}

export const TASHJEER_COLOR_PALETTES: Record<
  Exclude<TashjeerColorTheme, 'custom'>,
  TashjeerPalette
> = {
  olive: {
    id: 'olive',
    label: 'زيتوني',
    swatch: '#6B6A42',
    rootBg: '#4F4E2F',
    rootFg: '#FAF7F0',
    rootBorder: '#3C3B22',
    branchBg: '#ECECE0',
    branchFg: '#2B2620',
    branchBorder: '#6B6A42',
    leafBg: '#FAF7F0',
    leafFg: '#2B2620',
    leafBorder: '#A9A87E',
    arrowColor: '#6B6A42',
  },
  gold: {
    id: 'gold',
    label: 'ذهبي',
    swatch: '#A68338',
    rootBg: '#8C6B25',
    rootFg: '#FAF7F0',
    rootBorder: '#6E5218',
    branchBg: '#F4EDDA',
    branchFg: '#2B2620',
    branchBorder: '#A68338',
    leafBg: '#FCF9F2',
    leafFg: '#2B2620',
    leafBorder: '#CFAF66',
    arrowColor: '#A68338',
  },
  blue: {
    id: 'blue',
    label: 'أزرق',
    swatch: '#2563EB',
    rootBg: '#1E40AF',
    rootFg: '#FFFFFF',
    rootBorder: '#1E3A8A',
    branchBg: '#DBEAFE',
    branchFg: '#1E293B',
    branchBorder: '#3B82F6',
    leafBg: '#F8FAFC',
    leafFg: '#1E293B',
    leafBorder: '#93C5FD',
    arrowColor: '#2563EB',
  },
  emerald: {
    id: 'emerald',
    label: 'زمردي',
    swatch: '#059669',
    rootBg: '#065F46',
    rootFg: '#FFFFFF',
    rootBorder: '#064E3B',
    branchBg: '#D1FAE5',
    branchFg: '#064E3B',
    branchBorder: '#10B981',
    leafBg: '#F4FBF8',
    leafFg: '#064E3B',
    leafBorder: '#6EE7B7',
    arrowColor: '#059669',
  },
  purple: {
    id: 'purple',
    label: 'بنفسجي',
    swatch: '#7C3AED',
    rootBg: '#5B21B6',
    rootFg: '#FFFFFF',
    rootBorder: '#4C1D95',
    branchBg: '#EDE9FE',
    branchFg: '#2E1065',
    branchBorder: '#8B5CF6',
    leafBg: '#FAF8FF',
    leafFg: '#2E1065',
    leafBorder: '#C4B5FD',
    arrowColor: '#7C3AED',
  },
  crimson: {
    id: 'crimson',
    label: 'عنابي',
    swatch: '#BE123C',
    rootBg: '#881337',
    rootFg: '#FFFFFF',
    rootBorder: '#6B0F2B',
    branchBg: '#FFE4E6',
    branchFg: '#4C0519',
    branchBorder: '#E11D48',
    leafBg: '#FFF8F9',
    leafFg: '#4C0519',
    leafBorder: '#FDA4AF',
    arrowColor: '#BE123C',
  },
  slate: {
    id: 'slate',
    label: 'رمادي',
    swatch: '#475569',
    rootBg: '#1E293B',
    rootFg: '#F8FAFC',
    rootBorder: '#0F172A',
    branchBg: '#E2E8F0',
    branchFg: '#0F172A',
    branchBorder: '#64748B',
    leafBg: '#F8FAFC',
    leafFg: '#1E293B',
    leafBorder: '#CBD5E1',
    arrowColor: '#475569',
  },
};

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const cleaned = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return null;
  return {
    r: parseInt(cleaned.slice(0, 2), 16),
    g: parseInt(cleaned.slice(2, 4), 16),
    b: parseInt(cleaned.slice(4, 6), 16),
  };
}

function mixWithWhite(hex: string, whiteRatio: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#F3EFE6';
  const r = Math.round(rgb.r + (255 - rgb.r) * whiteRatio);
  const g = Math.round(rgb.g + (255 - rgb.g) * whiteRatio);
  const b = Math.round(rgb.b + (255 - rgb.b) * whiteRatio);
  return `rgb(${r}, ${g}, ${b})`;
}

export function resolveTashjeerPalette(
  colorTheme: TashjeerColorTheme,
  customColor?: string
): TashjeerPalette {
  if (colorTheme !== 'custom') {
    return TASHJEER_COLOR_PALETTES[colorTheme] ?? TASHJEER_COLOR_PALETTES.olive;
  }
  const base = customColor && /^#[0-9a-fA-F]{6}$/.test(customColor) ? customColor : '#2563EB';
  return {
    id: 'custom',
    label: 'مخصص',
    swatch: base,
    rootBg: base,
    rootFg: '#FFFFFF',
    rootBorder: base,
    branchBg: mixWithWhite(base, 0.86),
    branchFg: '#1E293B',
    branchBorder: base,
    leafBg: mixWithWhite(base, 0.94),
    leafFg: '#1E293B',
    leafBorder: mixWithWhite(base, 0.45),
    arrowColor: base,
  };
}

export function createNodeId(): string {
  return `n-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-3)}`;
}

export function createTreeId(): string {
  return `tree-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultTashjeerData(): TashjeerData {
  return {
    id: createTreeId(),
    title: 'تشجير المسألة العلمية',
    layout: 'vertical',
    nodeShape: 'rounded',
    colorTheme: 'olive',
    arrowMode: 'static',
    animatedFlow: false,
    scale: 1,
    boxWidth: 100,
    root: {
      id: 'root-1',
      label: 'المسألة الرئيسية',
      note: 'أصل التقسيم',
      children: [
        {
          id: 'branch-1',
          label: 'القسم الأول',
          note: 'تفصيل أو دليل',
          children: [],
        },
        {
          id: 'branch-2',
          label: 'القسم الثاني',
          note: 'تفصيل أو دليل',
          children: [],
        },
      ],
    },
  };
}

export function findNode(
  node: TashjeerTreeNode,
  id: string
): TashjeerTreeNode | null {
  if (node.id === id) return node;
  for (const child of node.children) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

export function updateNode(
  node: TashjeerTreeNode,
  id: string,
  patch: Partial<TashjeerTreeNode>
): TashjeerTreeNode {
  if (node.id === id) {
    return { ...node, ...patch };
  }
  if (node.children.length === 0) return node;
  return {
    ...node,
    children: node.children.map((c) => updateNode(c, id, patch)),
  };
}

export function addChild(
  node: TashjeerTreeNode,
  parentId: string,
  newChild: TashjeerTreeNode
): TashjeerTreeNode {
  if (node.id === parentId) {
    return { ...node, children: [...node.children, newChild] };
  }
  return {
    ...node,
    children: node.children.map((c) => addChild(c, parentId, newChild)),
  };
}

export function addSibling(
  node: TashjeerTreeNode,
  targetId: string,
  newSibling: TashjeerTreeNode
): TashjeerTreeNode {
  const idx = node.children.findIndex((c) => c.id === targetId);
  if (idx !== -1) {
    const nextChildren = [...node.children];
    nextChildren.splice(idx + 1, 0, newSibling);
    return { ...node, children: nextChildren };
  }
  return {
    ...node,
    children: node.children.map((c) => addSibling(c, targetId, newSibling)),
  };
}

export function deleteNode(
  node: TashjeerTreeNode,
  targetId: string
): TashjeerTreeNode {
  return {
    ...node,
    children: node.children
      .filter((c) => c.id !== targetId)
      .map((c) => deleteNode(c, targetId)),
  };
}

export function resetOffsets(node: TashjeerTreeNode): TashjeerTreeNode {
  return {
    ...node,
    dx: 0,
    dy: 0,
    arrowBendX: 0,
    arrowBendY: 0,
    children: node.children.map(resetOffsets),
  };
}

export function treeToOutlineLines(
  node: TashjeerTreeNode,
  depth = 0
): string[] {
  const indent = '  '.repeat(depth);
  const noteSuffix = node.note?.trim() ? ` — (${node.note.trim()})` : '';
  const lines = [`${indent}- ${node.label || 'عنصر'}${noteSuffix}`];
  for (const child of node.children) {
    lines.push(...treeToOutlineLines(child, depth + 1));
  }
  return lines;
}

export interface PositionedNode {
  node: TashjeerTreeNode;
  depth: number;
  isRoot: boolean;
  isLeaf: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PositionedEdge {
  id: string;
  parentId: string;
  childId: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  handleX: number;
  handleY: number;
  pathD: string;
}

export interface ComputedTashjeerLayout {
  nodes: PositionedNode[];
  edges: PositionedEdge[];
  width: number;
  height: number;
}

const NODE_W = 166;
const NODE_H_BASE = 54;
const NODE_H_NOTE = 70;
const H_GAP = 26;
const V_GAP = 58;
const HORIZ_LEVEL_GAP = 72;
const HORIZ_V_GAP = 22;
const STAGE_PAD = 42;

function getNodeHeight(node: TashjeerTreeNode): number {
  return node.note && node.note.trim().length > 0 ? NODE_H_NOTE : NODE_H_BASE;
}

function measureVerticalSubtreeWidth(node: TashjeerTreeNode): number {
  if (node.children.length === 0) return NODE_W;
  const childrenSum = node.children.reduce(
    (sum, c) => sum + measureVerticalSubtreeWidth(c),
    0
  );
  return Math.max(
    NODE_W,
    childrenSum + (node.children.length - 1) * H_GAP
  );
}

function measureHorizontalSubtreeHeight(node: TashjeerTreeNode): number {
  const ownH = getNodeHeight(node);
  if (node.children.length === 0) return ownH;
  const childrenSum = node.children.reduce(
    (sum, c) => sum + measureHorizontalSubtreeHeight(c),
    0
  );
  return Math.max(
    ownH,
    childrenSum + (node.children.length - 1) * HORIZ_V_GAP
  );
}

export function computeTashjeerLayout(
  root: TashjeerTreeNode,
  layout: TashjeerLayout,
  arrowMode: TashjeerArrowMode
): ComputedTashjeerLayout {
  const rawNodes: PositionedNode[] = [];
  const rawEdgesList: { parentId: string; childId: string }[] = [];

  if (layout === 'horizontal') {
    const placeHorizontal = (
      node: TashjeerTreeNode,
      depth: number,
      topY: number,
      boxHeight: number
    ) => {
      const h = getNodeHeight(node);
      const baseX = -depth * (NODE_W + HORIZ_LEVEL_GAP);
      const baseY = topY + boxHeight / 2 - h / 2;
      rawNodes.push({
        node,
        depth,
        isRoot: depth === 0,
        isLeaf: node.children.length === 0,
        x: baseX + (node.dx ?? 0),
        y: baseY + (node.dy ?? 0),
        width: NODE_W,
        height: h,
      });

      if (node.children.length > 0) {
        const childHeights = node.children.map(measureHorizontalSubtreeHeight);
        const totalH =
          childHeights.reduce((a, b) => a + b, 0) +
          (node.children.length - 1) * HORIZ_V_GAP;
        let cursorY = topY + (boxHeight - totalH) / 2;

        node.children.forEach((child, idx) => {
          rawEdgesList.push({ parentId: node.id, childId: child.id });
          placeHorizontal(child, depth + 1, cursorY, childHeights[idx]);
          cursorY += childHeights[idx] + HORIZ_V_GAP;
        });
      }
    };

    const totalH = measureHorizontalSubtreeHeight(root);
    placeHorizontal(root, 0, 0, totalH);
  } else {
    // Top-down layouts (vertical, orthogonal, curved) with RTL sibling ordering (right to left)
    const placeVertical = (
      node: TashjeerTreeNode,
      depth: number,
      leftX: number,
      boxWidth: number,
      topY: number
    ) => {
      const h = getNodeHeight(node);
      const baseX = leftX + boxWidth / 2 - NODE_W / 2;
      const baseY = topY;

      rawNodes.push({
        node,
        depth,
        isRoot: depth === 0,
        isLeaf: node.children.length === 0,
        x: baseX + (node.dx ?? 0),
        y: baseY + (node.dy ?? 0),
        width: NODE_W,
        height: h,
      });

      if (node.children.length > 0) {
        const childWidths = node.children.map(measureVerticalSubtreeWidth);
        const totalW =
          childWidths.reduce((a, b) => a + b, 0) +
          (node.children.length - 1) * H_GAP;
        // RTL: first child placed on the right, last child on the left
        let cursorRight = leftX + (boxWidth + totalW) / 2;
        const nextY = topY + h + V_GAP;

        node.children.forEach((child, idx) => {
          rawEdgesList.push({ parentId: node.id, childId: child.id });
          const cw = childWidths[idx];
          const childLeft = cursorRight - cw;
          placeVertical(child, depth + 1, childLeft, cw, nextY);
          cursorRight = childLeft - H_GAP;
        });
      }
    };

    const totalW = measureVerticalSubtreeWidth(root);
    placeVertical(root, 0, 0, totalW, 0);
  }

  // Normalize coordinates into positive padded stage
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of rawNodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }

  // Account for custom arrow bend handles so curves aren't clipped
  const tempById = new Map(rawNodes.map((n) => [n.node.id, n]));
  for (const e of rawEdgesList) {
    const p = tempById.get(e.parentId);
    const c = tempById.get(e.childId);
    if (!p || !c) continue;
    const midX = (p.x + p.width / 2 + c.x + c.width / 2) / 2 + (c.node.arrowBendX ?? 0);
    const midY = (p.y + p.height / 2 + c.y + c.height / 2) / 2 + (c.node.arrowBendY ?? 0);
    minX = Math.min(minX, midX - 24);
    minY = Math.min(minY, midY - 24);
    maxX = Math.max(maxX, midX + 24);
    maxY = Math.max(maxY, midY + 24);
  }

  const shiftX = STAGE_PAD - minX;
  const shiftY = STAGE_PAD - minY;

  const nodes: PositionedNode[] = rawNodes.map((n) => ({
    ...n,
    x: n.x + shiftX,
    y: n.y + shiftY,
  }));

  const nodeById = new Map(nodes.map((n) => [n.node.id, n]));
  const edges: PositionedEdge[] = [];

  for (const rel of rawEdgesList) {
    const parent = nodeById.get(rel.parentId);
    const child = nodeById.get(rel.childId);
    if (!parent || !child) continue;

    let startX: number;
    let startY: number;
    let endX: number;
    let endY: number;

    if (layout === 'horizontal') {
      // Parent on right -> child on left
      startX = parent.x;
      startY = parent.y + parent.height / 2;
      endX = child.x + child.width;
      endY = child.y + child.height / 2;
    } else {
      startX = parent.x + parent.width / 2;
      startY = parent.y + parent.height;
      endX = child.x + child.width / 2;
      endY = child.y;
    }

    const bendX = child.node.arrowBendX ?? 0;
    const bendY = child.node.arrowBendY ?? 0;
    const midX = (startX + endX) / 2;
    const midY = (startY + endY) / 2;
    const handleX = midX + bendX;
    const handleY = midY + bendY;

    let pathD: string;
    const hasCustomBend = Math.abs(bendX) > 1 || Math.abs(bendY) > 1;

    if (hasCustomBend || arrowMode === 'movable') {
      // Quadratic bezier passing smoothly near the user-controlled handle
      const ctrlX = 2 * handleX - 0.5 * (startX + endX);
      const ctrlY = 2 * handleY - 0.5 * (startY + endY);
      pathD = `M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`;
    } else if (layout === 'orthogonal') {
      const elbowY = startY + (endY - startY) * 0.5;
      pathD = `M ${startX} ${startY} L ${startX} ${elbowY} L ${endX} ${elbowY} L ${endX} ${endY}`;
    } else if (layout === 'horizontal') {
      const dx = (endX - startX) * 0.52;
      pathD = `M ${startX} ${startY} C ${startX + dx} ${startY} ${endX - dx} ${endY} ${endX} ${endY}`;
    } else if (layout === 'curved') {
      const dy = (endY - startY) * 0.65;
      pathD = `M ${startX} ${startY} C ${startX} ${startY + dy} ${endX} ${endY - dy} ${endX} ${endY}`;
    } else {
      // vertical (clean slight S-curve)
      const dy = (endY - startY) * 0.5;
      pathD = `M ${startX} ${startY} C ${startX} ${startY + dy} ${endX} ${endY - dy} ${endX} ${endY}`;
    }

    edges.push({
      id: `${parent.node.id}->${child.node.id}`,
      parentId: parent.node.id,
      childId: child.node.id,
      startX,
      startY,
      endX,
      endY,
      handleX,
      handleY,
      pathD,
    });
  }

  return {
    nodes,
    edges,
    width: Math.max(460, Math.ceil(maxX - minX + STAGE_PAD * 2)),
    height: Math.max(240, Math.ceil(maxY - minY + STAGE_PAD * 2)),
  };
}
