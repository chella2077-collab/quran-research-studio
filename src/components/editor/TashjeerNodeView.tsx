'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import {
  Check,
  Eye,
  GitBranch,
  Maximize2,
  Minimize2,
  Move,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  addChild,
  addSibling,
  computeTashjeerLayout,
  createDefaultTashjeerData,
  createNodeId,
  deleteNode,
  findNode,
  resetOffsets,
  resolveTashjeerPalette,
  TASHJEER_COLOR_PALETTES,
  updateNode,
  type TashjeerArrowMode,
  type TashjeerColorTheme,
  type TashjeerData,
  type TashjeerLayout,
  type TashjeerNodeShape,
} from '@/lib/tashjeerLayout';

const LAYOUT_OPTIONS: { id: TashjeerLayout; label: string }[] = [
  { id: 'vertical', label: 'عمودي' },
  { id: 'horizontal', label: 'أفقي' },
  { id: 'orthogonal', label: 'متعامد' },
  { id: 'curved', label: 'منحني' },
];

const SHAPE_OPTIONS: { id: TashjeerNodeShape; label: string }[] = [
  { id: 'rounded', label: 'ناعم' },
  { id: 'pill', label: 'بيضاوي' },
  { id: 'sharp', label: 'كلاسيكي' },
  { id: 'ornate', label: 'مزخرف' },
];

const ARROW_MODE_OPTIONS: { id: TashjeerArrowMode; label: string }[] = [
  { id: 'static', label: 'ثابتة' },
  { id: 'animated', label: 'متحركة (تدفق)' },
  { id: 'movable', label: 'قابلة للتحريك (سحب)' },
];

const NODE_QUICK_COLORS = [
  '#4F4E2F',
  '#A68338',
  '#1E40AF',
  '#065F46',
  '#6D28D9',
  '#9F1239',
  '#334155',
];

type DragSession =
  | {
      kind: 'node';
      nodeId: string;
      startClientX: number;
      startClientY: number;
      origDx: number;
      origDy: number;
    }
  | {
      kind: 'arrow';
      childId: string;
      startClientX: number;
      startClientY: number;
      origBendX: number;
      origBendY: number;
    };

export function TashjeerNodeView({
  node,
  selected,
  updateAttributes,
  deleteNode: deleteTreeBlock,
}: NodeViewProps) {
  const rawId = useId();
  const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const markerId = `tashjeer-arrow-${cleanId}`;
  const lightboxMarkerId = `tashjeer-arrow-lb-${cleanId}`;

  const data: TashjeerData = useMemo(() => {
    const raw = node.attrs.data as Partial<TashjeerData> | undefined;
    const def = createDefaultTashjeerData();
    if (!raw || !raw.root) return def;
    return { ...def, ...raw };
  }, [node.attrs.data]);

  const [editMode, setEditMode] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(data.root.id);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [inlineLabel, setInlineLabel] = useState('');

  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoom, setLightboxZoom] = useState<number>(1);

  const [dragDelta, setDragDelta] = useState<{
    kind: 'node' | 'arrow';
    targetId: string;
    x: number;
    y: number;
  } | null>(null);

  const dragSessionRef = useRef<DragSession | null>(null);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const lightboxScrollRef = useRef<HTMLDivElement>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  const scale = Math.min(1.25, Math.max(0.35, Number(data.scale ?? 1) || 1));
  const boxWidth = Math.min(
    100,
    Math.max(40, Number(data.boxWidth ?? 100) || 100)
  );

  const updateData = (updater: (prev: TashjeerData) => TashjeerData) => {
    updateAttributes({ data: updater(dataRef.current) });
  };

  const setScale = (next: number) => {
    const clamped = Math.min(1.25, Math.max(0.35, Math.round(next * 100) / 100));
    updateData((prev) => ({ ...prev, scale: clamped }));
  };

  const setBoxWidth = (next: number) => {
    const clamped = Math.min(100, Math.max(40, Math.round(next)));
    updateData((prev) => ({ ...prev, boxWidth: clamped }));
  };

  useEffect(() => {
    if (!findNode(data.root, selectedNodeId)) {
      setSelectedNodeId(data.root.id);
    }
  }, [data.root, selectedNodeId]);

  useEffect(() => {
    const el = canvasContainerRef.current;
    if (!el) return;
    const measure = () => setContainerWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const selectedTreeNode = useMemo(
    () => findNode(data.root, selectedNodeId) ?? data.root,
    [data.root, selectedNodeId]
  );

  const effectiveRoot = useMemo(() => {
    if (!dragDelta) return data.root;
    if (dragDelta.kind === 'node') {
      return updateNode(data.root, dragDelta.targetId, {
        dx: dragDelta.x,
        dy: dragDelta.y,
      });
    }
    return updateNode(data.root, dragDelta.targetId, {
      arrowBendX: dragDelta.x,
      arrowBendY: dragDelta.y,
    });
  }, [data.root, dragDelta]);

  const palette = useMemo(
    () => resolveTashjeerPalette(data.colorTheme, data.customColor),
    [data.colorTheme, data.customColor]
  );

  const computed = useMemo(
    () => computeTashjeerLayout(effectiveRoot, data.layout, data.arrowMode),
    [effectiveRoot, data.layout, data.arrowMode]
  );

  // Auto-fit inside the card / phone viewport so the tree never causes horizontal scroll
  const availableWidth =
    containerWidth > 0 ? Math.max(180, containerWidth - 20) : computed.width;
  const autoFitScale =
    containerWidth > 0 && computed.width > availableWidth
      ? availableWidth / computed.width
      : 1;
  const renderScale = Math.min(scale, autoFitScale);
  const renderScaleRef = useRef(renderScale);
  renderScaleRef.current = renderScale;

  const isArrowsAnimated =
    data.arrowMode === 'animated' ||
    (data.arrowMode === 'movable' && Boolean(data.animatedFlow));
  const isMovable = editMode && data.arrowMode === 'movable';

  // Close lightbox on Escape
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setLightboxOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen]);

  // Set sensible initial zoom when opening lightbox
  const openLightbox = () => {
    const viewportAvail =
      typeof window !== 'undefined' ? Math.max(260, window.innerWidth - 48) : 800;
    const fit = Math.min(
      1.15,
      Math.max(0.45, Math.floor((viewportAvail / computed.width) * 100) / 100)
    );
    setLightboxZoom(computed.width > viewportAvail ? fit : 1);
    setLightboxOpen(true);
  };

  // Window pointer move/up listeners during drag
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;
      const currentScale = Math.max(0.25, renderScaleRef.current || 1);
      const deltaX = (e.clientX - session.startClientX) / currentScale;
      const deltaY = (e.clientY - session.startClientY) / currentScale;

      if (session.kind === 'node') {
        setDragDelta({
          kind: 'node',
          targetId: session.nodeId,
          x: Math.round(session.origDx + deltaX),
          y: Math.round(session.origDy + deltaY),
        });
      } else {
        setDragDelta({
          kind: 'arrow',
          targetId: session.childId,
          x: Math.round(session.origBendX + deltaX),
          y: Math.round(session.origBendY + deltaY),
        });
      }
    };

    const handlePointerUp = () => {
      const session = dragSessionRef.current;
      if (!session) return;
      dragSessionRef.current = null;

      setDragDelta((current) => {
        if (current) {
          if (current.kind === 'node') {
            updateData((prev) => ({
              ...prev,
              root: updateNode(prev.root, current.targetId, {
                dx: current.x,
                dy: current.y,
              }),
            }));
          } else {
            updateData((prev) => ({
              ...prev,
              root: updateNode(prev.root, current.targetId, {
                arrowBendX: current.x,
                arrowBendY: current.y,
              }),
            }));
          }
        }
        return null;
      });
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddChildTo = (parentId: string) => {
    const newId = createNodeId();
    const nextNode = {
      id: newId,
      label: 'فرع جديد',
      note: '',
      children: [],
    };
    updateData((prev) => ({
      ...prev,
      root: addChild(prev.root, parentId, nextNode),
    }));
    setSelectedNodeId(newId);
  };

  const handleAddSiblingTo = (targetId: string) => {
    if (targetId === data.root.id) return;
    const newId = createNodeId();
    const nextNode = {
      id: newId,
      label: 'فرع مجاور',
      note: '',
      children: [],
    };
    updateData((prev) => ({
      ...prev,
      root: addSibling(prev.root, targetId, nextNode),
    }));
    setSelectedNodeId(newId);
  };

  const handleDeleteSelected = () => {
    if (selectedNodeId === data.root.id) return;
    updateData((prev) => ({
      ...prev,
      root: deleteNode(prev.root, selectedNodeId),
    }));
    setSelectedNodeId(data.root.id);
  };

  const shapeRadiusClass =
    data.nodeShape === 'pill'
      ? 'rounded-full px-4'
      : data.nodeShape === 'sharp'
      ? 'rounded-none'
      : data.nodeShape === 'ornate'
      ? 'rounded-xl ring-1 ring-inset ring-gold/40'
      : 'rounded-xl';

  const renderTreeStage = (activeScale: number, interactive: boolean, activeMarkerId: string) => (
    <div
      className="relative mx-auto"
      style={{
        width: `${Math.ceil(computed.width * activeScale)}px`,
        height: `${Math.ceil(computed.height * activeScale)}px`,
      }}
    >
      <div
        dir="ltr"
        className="absolute left-0 top-0"
        style={{
          width: `${computed.width}px`,
          height: `${computed.height}px`,
          transform: `scale(${activeScale})`,
          transformOrigin: 'top left',
        }}
      >
        {/* SVG Arrows Layer */}
        <svg
          width={computed.width}
          height={computed.height}
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          <defs>
            <marker
              id={activeMarkerId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill={palette.arrowColor} />
            </marker>
          </defs>

          {computed.edges.map((edge) => (
            <g key={edge.id}>
              <path
                d={edge.pathD}
                fill="none"
                stroke={palette.arrowColor}
                strokeWidth={2.1}
                strokeLinecap="round"
                markerEnd={`url(#${activeMarkerId})`}
                className={isArrowsAnimated ? 'tashjeer-arrow-animated' : ''}
              />

              {interactive && isMovable && (
                <circle
                  cx={edge.handleX}
                  cy={edge.handleY}
                  r={6.5}
                  fill="#FFFFFF"
                  stroke={palette.arrowColor}
                  strokeWidth={2.2}
                  className="pointer-events-auto cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    const childNode = findNode(data.root, edge.childId);
                    dragSessionRef.current = {
                      kind: 'arrow',
                      childId: edge.childId,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origBendX: childNode?.arrowBendX ?? 0,
                      origBendY: childNode?.arrowBendY ?? 0,
                    };
                  }}
                >
                  <title>اسحب لتغيير انحناء السهم</title>
                </circle>
              )}
            </g>
          ))}
        </svg>

        {/* HTML Nodes Layer */}
        {computed.nodes.map((pNode) => {
          const tNode = pNode.node;
          const isSelected = interactive && editMode && selectedNodeId === tNode.id;
          const isEditingInline = interactive && editMode && editingNodeId === tNode.id;

          const bg = tNode.color
            ? tNode.color
            : pNode.isRoot
            ? palette.rootBg
            : pNode.isLeaf
            ? palette.leafBg
            : palette.branchBg;
          const fg = tNode.color
            ? '#FFFFFF'
            : pNode.isRoot
            ? palette.rootFg
            : pNode.isLeaf
            ? palette.leafFg
            : palette.branchFg;
          const border = tNode.color
            ? tNode.color
            : pNode.isRoot
            ? palette.rootBorder
            : pNode.isLeaf
            ? palette.leafBorder
            : palette.branchBorder;

          return (
            <div
              key={tNode.id}
              dir="rtl"
              onPointerDown={(e) => {
                if (!interactive || !editMode || isEditingInline) return;
                const target = e.target as HTMLElement;
                if (target.closest('button') || target.closest('input')) {
                  return;
                }
                setSelectedNodeId(tNode.id);
                if (data.arrowMode === 'movable') {
                  e.stopPropagation();
                  dragSessionRef.current = {
                    kind: 'node',
                    nodeId: tNode.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origDx: tNode.dx ?? 0,
                    origDy: tNode.dy ?? 0,
                  };
                }
              }}
              onClick={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                if (editMode) setSelectedNodeId(tNode.id);
              }}
              onDoubleClick={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                if (!editMode) return;
                setSelectedNodeId(tNode.id);
                setEditingNodeId(tNode.id);
                setInlineLabel(tNode.label);
              }}
              style={{
                left: `${pNode.x}px`,
                top: `${pNode.y}px`,
                width: `${pNode.width}px`,
                minHeight: `${pNode.height}px`,
                backgroundColor: bg,
                color: fg,
                borderColor: border,
              }}
              className={`group/node absolute flex flex-col items-center justify-center border-2 px-3 py-1.5 text-center shadow-sm transition-shadow ${shapeRadiusClass} ${
                interactive && isMovable
                  ? 'cursor-grab active:cursor-grabbing'
                  : interactive
                  ? 'cursor-pointer'
                  : ''
              } ${
                isSelected
                  ? 'ring-2 ring-gold ring-offset-2 ring-offset-parchment-card shadow-md'
                  : ''
              }`}
            >
              {data.nodeShape === 'ornate' && (
                <span
                  className="pointer-events-none absolute inset-x-3 top-0 h-0.5 rounded-full opacity-75"
                  style={{ backgroundColor: palette.arrowColor }}
                />
              )}

              {isEditingInline ? (
                <input
                  type="text"
                  autoFocus
                  value={inlineLabel}
                  onChange={(e) => setInlineLabel(e.target.value)}
                  onBlur={() => {
                    updateData((prev) => ({
                      ...prev,
                      root: updateNode(prev.root, tNode.id, {
                        label: inlineLabel.trim() || 'عنصر',
                      }),
                    }));
                    setEditingNodeId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      updateData((prev) => ({
                        ...prev,
                        root: updateNode(prev.root, tNode.id, {
                          label: inlineLabel.trim() || 'عنصر',
                        }),
                      }));
                      setEditingNodeId(null);
                    } else if (e.key === 'Escape') {
                      setEditingNodeId(null);
                    }
                  }}
                  className="w-full rounded bg-white/90 px-1.5 py-0.5 text-center text-xs font-bold text-[#1E293B] focus:outline-none"
                />
              ) : (
                <>
                  <span className="line-clamp-2 text-xs font-bold leading-snug">
                    {tNode.label || 'عنصر'}
                  </span>
                  {tNode.note && tNode.note.trim().length > 0 && (
                    <span className="mt-0.5 line-clamp-1 text-[10px] opacity-80">
                      {tNode.note}
                    </span>
                  )}
                </>
              )}

              {interactive && editMode && !isEditingInline && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddChildTo(tNode.id);
                  }}
                  title="إضافة فرع لهذا العنصر"
                  className={`no-print absolute -bottom-2.5 left-1/2 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border border-parchment-border bg-parchment-card text-ink shadow-sm transition-opacity hover:bg-olive hover:text-white ${
                    isSelected
                      ? 'opacity-100'
                      : 'opacity-0 group-hover/node:opacity-100'
                  }`}
                >
                  <Plus className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <NodeViewWrapper
      className="my-5 select-none"
      data-tashjeer={JSON.stringify(data)}
    >
      <div
        contentEditable={false}
        data-tashjeer-interactive="true"
        style={{ width: `${boxWidth}%`, maxWidth: '100%' }}
        className={`mx-auto overflow-hidden rounded-2xl border bg-parchment-card shadow-paper transition-all ${
          selected
            ? 'border-gold ring-2 ring-gold/25'
            : 'border-parchment-border'
        }`}
      >
        {/* Top Bar: Title + Fullscreen Expand Button + Edit/Preview Toggle + Delete Block */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-parchment-border bg-parchment/75 px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-parchment-border bg-parchment-card"
              style={{ color: palette.arrowColor }}
            >
              <GitBranch className="h-4 w-4" />
            </span>

            {editMode ? (
              <input
                type="text"
                value={data.title}
                onChange={(e) =>
                  updateData((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="عنوان التشجير..."
                className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-bold text-ink focus:border-parchment-border focus:bg-parchment-card focus:outline-none"
              />
            ) : (
              <h4 className="truncate text-sm font-bold text-ink">
                {data.title || 'تشجير علمي'}
              </h4>
            )}
          </div>

          <div className="no-print flex items-center gap-1.5">
            {/* Image-style Expand Lightbox button (always visible) */}
            <button
              type="button"
              onClick={openLightbox}
              title="تكبير الشجرة كصورة بملء الشاشة"
              aria-label="تكبير الشجرة"
              className="inline-flex items-center gap-1 rounded-xl border border-gold/40 bg-gold-soft px-2.5 py-1 text-xs font-bold text-ink transition-colors hover:bg-parchment-active"
            >
              <Maximize2 className="h-3.5 w-3.5 text-gold" />
              <span className="hidden sm:inline">تكبير</span>
            </button>

            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold transition-colors ${
                editMode
                  ? 'border-olive/40 bg-olive-soft text-olive-dark'
                  : 'border-parchment-border bg-parchment-card text-ink-muted hover:text-ink'
              }`}
            >
              {editMode ? (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">معاينة نظيفة</span>
                </>
              ) : (
                <>
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">تخصيص الشجرة</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={deleteTreeBlock}
              title="حذف التشجير من البحث"
              className="inline-flex items-center gap-1 rounded-xl border border-transparent px-2 py-1 text-xs text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Customization Controls Toolbar (Edit Mode Only) */}
        {editMode && (
          <div className="no-print space-y-2.5 border-b border-parchment-border bg-parchment-deep/45 px-3 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {/* Layout Style */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="ml-1 font-bold text-ink-muted">النمط:</span>
                {LAYOUT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      updateData((prev) => ({ ...prev, layout: opt.id }))
                    }
                    className={`rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                      data.layout === opt.id
                        ? 'bg-olive text-[#FAF7F0] shadow-sm'
                        : 'border border-parchment-border bg-parchment-card text-ink-muted hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Node Shape */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="ml-1 font-bold text-ink-muted">الشكل:</span>
                {SHAPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      updateData((prev) => ({ ...prev, nodeShape: opt.id }))
                    }
                    className={`rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                      data.nodeShape === opt.id
                        ? 'bg-gold text-[#FAF7F0] shadow-sm'
                        : 'border border-parchment-border bg-parchment-card text-ink-muted hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              {/* Color Theme Picker */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="ml-1 font-bold text-ink-muted">اللون:</span>
                {(
                  Object.keys(TASHJEER_COLOR_PALETTES) as Exclude<
                    TashjeerColorTheme,
                    'custom'
                  >[]
                ).map((key) => {
                  const p = TASHJEER_COLOR_PALETTES[key];
                  const active = data.colorTheme === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        updateData((prev) => ({ ...prev, colorTheme: key }))
                      }
                      title={p.label}
                      aria-label={p.label}
                      className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-transform ${
                        active
                          ? 'scale-110 border-ink shadow-sm'
                          : 'border-parchment-border hover:scale-105'
                      }`}
                      style={{ backgroundColor: p.swatch }}
                    >
                      {active && <Check className="h-3 w-3 text-white" />}
                    </button>
                  );
                })}

                <label
                  title="لون مخصص"
                  className={`flex h-6 cursor-pointer items-center gap-1 rounded-full border px-2 text-[10px] font-bold ${
                    data.colorTheme === 'custom'
                      ? 'border-ink bg-parchment-active text-ink'
                      : 'border-parchment-border bg-parchment-card text-ink-muted'
                  }`}
                >
                  <span>مخصص</span>
                  <input
                    type="color"
                    value={data.customColor || '#2563EB'}
                    onChange={(e) =>
                      updateData((prev) => ({
                        ...prev,
                        colorTheme: 'custom',
                        customColor: e.target.value,
                      }))
                    }
                    className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
              </div>

              {/* Arrow Mode */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="ml-1 font-bold text-ink-muted">الأسهم:</span>
                {ARROW_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      updateData((prev) => ({ ...prev, arrowMode: opt.id }))
                    }
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                      data.arrowMode === opt.id
                        ? 'bg-ink text-parchment-card shadow-sm'
                        : 'border border-parchment-border bg-parchment-card text-ink-muted hover:text-ink'
                    }`}
                  >
                    {opt.id === 'movable' && <Move className="h-3 w-3" />}
                    {opt.id === 'animated' && <Sparkles className="h-3 w-3" />}
                    <span>{opt.label}</span>
                  </button>
                ))}

                {data.arrowMode === 'movable' && (
                  <>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-parchment-border bg-parchment-card px-2 py-1 text-[11px] font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={Boolean(data.animatedFlow)}
                        onChange={(e) =>
                          updateData((prev) => ({
                            ...prev,
                            animatedFlow: e.target.checked,
                          }))
                        }
                        className="accent-olive"
                      />
                      <span>تدفق</span>
                    </label>

                    <button
                      type="button"
                      onClick={() =>
                        updateData((prev) => ({
                          ...prev,
                          root: resetOffsets(prev.root),
                        }))
                      }
                      title="إعادة ترتيب المواضع والأسهم"
                      className="inline-flex items-center gap-1 rounded-lg border border-parchment-border bg-parchment-card px-2 py-1 text-[11px] font-medium text-ink-muted hover:text-ink"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>إعادة ضبط</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Box Width (Whole Card) + Tree Scale Row */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-parchment-border/60 pt-2">
              {/* Whole Box Width */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="ml-1 font-bold text-ink-muted">عرض المربع:</span>
                <input
                  type="range"
                  min={40}
                  max={100}
                  step={5}
                  value={boxWidth}
                  onChange={(e) => setBoxWidth(Number(e.target.value))}
                  aria-label="عرض مربع الشجرة بالكامل"
                  className="h-1.5 w-20 cursor-pointer accent-gold sm:w-28"
                />
                <span className="min-w-[34px] text-center font-mono text-[11px] font-bold text-ink">
                  {boxWidth}%
                </span>
                {[50, 75, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setBoxWidth(pct)}
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                      boxWidth === pct
                        ? 'bg-gold text-[#FAF7F0]'
                        : 'border border-parchment-border bg-parchment-card text-ink-muted hover:text-ink'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>

              {/* Tree Inner Scale */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="ml-1 font-bold text-ink-muted">حجم الشجرة:</span>
                <button
                  type="button"
                  onClick={() => setScale(scale - 0.1)}
                  disabled={scale <= 0.35}
                  title="تصغير الشجرة"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-parchment-border bg-parchment-card text-ink hover:bg-parchment-active disabled:opacity-40"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <input
                  type="range"
                  min={35}
                  max={125}
                  step={5}
                  value={Math.round(scale * 100)}
                  onChange={(e) => setScale(Number(e.target.value) / 100)}
                  aria-label="نسبة حجم التشجير"
                  className="h-1.5 w-20 cursor-pointer accent-olive sm:w-28"
                />
                <button
                  type="button"
                  onClick={() => setScale(scale + 0.1)}
                  disabled={scale >= 1.25}
                  title="تكبير الشجرة"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-parchment-border bg-parchment-card text-ink hover:bg-parchment-active disabled:opacity-40"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[34px] text-center font-mono text-[11px] font-bold text-ink">
                  {Math.round(renderScale * 100)}%
                </span>

                {Math.abs(scale - 1) > 0.01 && (
                  <button
                    type="button"
                    onClick={() => setScale(1)}
                    className="rounded-md border border-parchment-border bg-parchment-card px-1.5 py-0.5 text-[10px] font-bold text-ink-muted hover:text-ink"
                  >
                    100%
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Responsive Auto-Fit Tree Canvas (Zero Horizontal Scroll on Mobile) */}
        <div
          ref={canvasContainerRef}
          className="overflow-hidden bg-parchment/30 p-2.5"
        >
          {renderTreeStage(renderScale, true, markerId)}
        </div>

        {/* Selected Node Inspector Bar (Edit Mode Only) */}
        {editMode && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2.5 border-t border-parchment-border bg-parchment/75 px-3 py-2.5 text-xs">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="flex min-w-[140px] flex-1 items-center gap-1.5">
                <span className="shrink-0 font-bold text-ink-muted">النص:</span>
                <input
                  type="text"
                  value={selectedTreeNode.label}
                  onChange={(e) =>
                    updateData((prev) => ({
                      ...prev,
                      root: updateNode(prev.root, selectedTreeNode.id, {
                        label: e.target.value,
                      }),
                    }))
                  }
                  placeholder="نص العقدة..."
                  className="w-full rounded-lg border border-parchment-border bg-parchment-card px-2.5 py-1 text-xs font-bold text-ink focus:border-gold focus:outline-none"
                />
              </div>

              <div className="flex min-w-[140px] flex-1 items-center gap-1.5">
                <span className="shrink-0 font-bold text-ink-muted">
                  ملاحظة:
                </span>
                <input
                  type="text"
                  value={selectedTreeNode.note ?? ''}
                  onChange={(e) =>
                    updateData((prev) => ({
                      ...prev,
                      root: updateNode(prev.root, selectedTreeNode.id, {
                        note: e.target.value,
                      }),
                    }))
                  }
                  placeholder="توضيح فرعي اختياري..."
                  className="w-full rounded-lg border border-parchment-border bg-parchment-card px-2.5 py-1 text-xs text-ink focus:border-gold focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Per-node quick color override */}
              <div className="flex items-center gap-1 border-l border-parchment-border pl-2">
                {NODE_QUICK_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      updateData((prev) => ({
                        ...prev,
                        root: updateNode(prev.root, selectedTreeNode.id, {
                          color: selectedTreeNode.color === c ? undefined : c,
                        }),
                      }))
                    }
                    title="تلوين هذه العقدة"
                    className={`h-4 w-4 rounded-full border transition-transform ${
                      selectedTreeNode.color === c
                        ? 'scale-125 border-ink'
                        : 'border-parchment-border hover:scale-110'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => handleAddChildTo(selectedTreeNode.id)}
                className="inline-flex items-center gap-1 rounded-lg bg-olive px-2.5 py-1 text-[11px] font-bold text-[#FAF7F0] hover:bg-olive-dark"
              >
                <Plus className="h-3 w-3" />
                <span>فرع جديد</span>
              </button>

              {selectedTreeNode.id !== data.root.id && (
                <>
                  <button
                    type="button"
                    onClick={() => handleAddSiblingTo(selectedTreeNode.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-parchment-border bg-parchment-card px-2.5 py-1 text-[11px] font-bold text-ink hover:bg-parchment-active"
                  >
                    <Plus className="h-3 w-3" />
                    <span>موازٍ</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDeleteSelected}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-800 hover:bg-rose-100"
                    title="حذف العقدة وفروعها"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>حذف</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Image-Style Lightbox Viewer */}
      {lightboxOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex flex-col bg-black/75 p-2 backdrop-blur-sm sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-label={data.title || 'معاينة التشجير'}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setLightboxOpen(false);
            }}
          >
            <div className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-parchment-border bg-parchment-card shadow-elevated">
              {/* Lightbox Header with Zoom & Minimize Button */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-parchment-border bg-parchment px-3 py-2.5 sm:px-5">
                <div className="flex min-w-0 items-center gap-2">
                  <GitBranch
                    className="h-4 w-4 shrink-0"
                    style={{ color: palette.arrowColor }}
                  />
                  <h3 className="truncate text-sm font-bold text-ink sm:text-base">
                    {data.title || 'تشجير علمي'}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxZoom((z) =>
                        Math.max(0.4, Math.round((z - 0.15) * 100) / 100)
                      )
                    }
                    title="تصغير"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-parchment-border bg-parchment-card text-ink hover:bg-parchment-active"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>

                  <input
                    type="range"
                    min={40}
                    max={200}
                    step={5}
                    value={Math.round(lightboxZoom * 100)}
                    onChange={(e) =>
                      setLightboxZoom(Number(e.target.value) / 100)
                    }
                    aria-label="تكبير الشجرة في وضع ملء الشاشة"
                    className="h-1.5 w-20 cursor-pointer accent-olive sm:w-32"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setLightboxZoom((z) =>
                        Math.min(2, Math.round((z + 0.15) * 100) / 100)
                      )
                    }
                    title="تكبير"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-parchment-border bg-parchment-card text-ink hover:bg-parchment-active"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>

                  <span className="min-w-[42px] text-center font-mono text-xs font-bold text-ink">
                    {Math.round(lightboxZoom * 100)}%
                  </span>

                  <button
                    type="button"
                    onClick={() => setLightboxZoom(1)}
                    className="rounded-lg border border-parchment-border bg-parchment-card px-2 py-1 text-xs font-bold text-ink-muted hover:text-ink"
                  >
                    100%
                  </button>

                  <button
                    type="button"
                    onClick={() => setLightboxOpen(false)}
                    title="تصغير وإغلاق العرض المكبر"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-olive px-3 py-1.5 text-xs font-bold text-[#FAF7F0] shadow-sm hover:bg-olive-dark"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span>تصغير</span>
                  </button>
                </div>
              </div>

              {/* Scrollable High-Res Tree Viewer */}
              <div
                ref={lightboxScrollRef}
                className="flex-1 overflow-auto bg-parchment/40 p-4 sm:p-8"
              >
                {renderTreeStage(lightboxZoom, false, lightboxMarkerId)}
              </div>
            </div>
          </div>,
          document.body
        )}
    </NodeViewWrapper>
  );
}
