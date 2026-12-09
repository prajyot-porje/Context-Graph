"use client";

/**
 * ContextGraph3D — WebGL 3D Force Graph
 *
 * Key improvements vs v1:
 *  - ResizeObserver drives explicit width/height → graph always fills container
 *  - CSS-overlay label layer replaces SpriteText (no WebGL z-fighting / overlap)
 *  - Labels fade by depth: root always visible, agency visible, leaf on hover
 *  - Consolidated camera toolbar (no inline onMouseEnter style hacks)
 *  - Tooltip promoted to DESIGN.md tokens (no inline style strings for colors)
 *  - Lucide icon set with strokeWidth 1.5 for the control toolbar
 *  - console.log removed
 *  - Tooltip keyframes moved out of per-render <style> tags
 */

import dynamic from "next/dynamic";
import {
  useRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  useMemo,
  type MutableRefObject,
} from "react";
import type { GraphNode } from "@/lib/graph-utils";
import { computeDepths } from "@/lib/graph-utils";
import type { ContextNode, ContextEdge } from "@/types";
import { Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import type { ForceGraphMethods } from "react-force-graph-3d";
import type { PerspectiveCamera } from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { GraphMemory } from "@/components/providers/WorkspaceProvider";
import { prefersReducedMotion } from "@/lib/gsap";
import { registerThemePainter } from "@/components/ui/theme-transition";
import { WorkspaceSkeleton } from "@/components/dashboard/WorkspaceLoading";

// react-force-graph-3d uses Three.js/WebGL — client-only, no SSR
const ForceGraph3D = dynamic(() => import("react-force-graph-3d"), {
  ssr: false,
});

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

interface Props {
  nodes: ContextNode[];
  edges: ContextEdge[];
  onNodeClick: (node: GraphNode) => void;
  selectedNodeId?: string | null;
  relevanceFilter?: number;
  showLabels?: boolean;
  memoryRef: MutableRefObject<GraphMemory>;
  onShowLabelsChange: (value: boolean) => void;
}

interface ScreenLabel {
  id: string;
  label: string;
  depth: number;
  relevance: number;
  x: number;
  y: number;
  visible: boolean;
  offsetY: number;
}

interface ForceGraphNode extends GraphNode {
  x?: number;
  y?: number;
  z?: number;
  fx?: number;
  fy?: number;
  fz?: number;
}

/* ------------------------------------------------------------------ */
/*  Theme palette (CSS custom property values)                        */
/* ------------------------------------------------------------------ */

function readGraphColors(theme: ThemeMode) {
  const element =
    document.querySelector('[data-theme="' + theme + '"]') ||
    document.documentElement;
  const css = getComputedStyle(element);
  const value = (name: string) => css.getPropertyValue(name).trim();
  return {
    bg: value("--bg"),
    root: value("--accent"),
    selected: value("--accent"),
    agency: value("--text-primary"),
    project: value("--text-secondary"),
    link: value("--graph-edge"),
  };
}

type ThemeMode = "dark" | "light";

function getTheme(): ThemeMode {
  if (typeof document === "undefined") return "dark";
  return (
    (document.documentElement.getAttribute("data-theme") as ThemeMode) || "dark"
  );
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

function nodeSize(node: GraphNode): number {
  const base = node.depth === 0 ? 8 : node.depth === 1 ? 5 : 3.5;
  return base + node.relevance * 2;
}

const formatDate = (dateString?: string) => {
  if (!dateString) return "Updated --";
  try {
    const d = new Date(dateString);
    return `Updated ${d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
  } catch {
    return "Updated --";
  }
};

function relevanceColor(r: number) {
  if (r >= 0.7) return "var(--accent)";
  if (r >= 0.4) return "var(--warning)";
  return "var(--text-muted)";
}

/* ------------------------------------------------------------------ */
/*  Component                                                         */
/* ------------------------------------------------------------------ */

export default function ContextGraph3D({
  nodes,
  edges,
  onNodeClick,
  selectedNodeId,
  relevanceFilter = 0,
  showLabels = true,
  memoryRef,
  onShowLabelsChange,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<ForceGraphMethods | undefined>(undefined);
  const hasZoomedRef = useRef(false);
  const userMoved = useRef(false);
  const restored = useRef(false);
  const provisionalFit = useRef(false);
  const settledFit = useRef(false);
  const [framed, setFramed] = useState(false);
  const [settled, setSettled] = useState(false);
  const [replayLayout, setReplayLayout] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  const animFrameRef = useRef<number>(0);

  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [screenLabels, setScreenLabels] = useState<ScreenLabel[]>([]);
  const publishedLabelsRef = useRef<ScreenLabel[]>([]);

  /* ---- Graph data ---- */
  const graphData = useMemo(() => {
    const withDepth = computeDepths(nodes);
    const filtered = withDepth.filter((n) => n.relevance >= relevanceFilter);
    const nodeIds = new Set(filtered.map((n) => n.id));

    return {
      nodes: filtered.map((n) => {
        const value = {
          id: n.id,
          label: n.title,
          depth: n.depth,
          relevance: n.relevance,
          scope: n.scope,
          tags: n.tags,
          content: n.content,
          last_updated: n.last_updated,
        };
        return value;
      }),
      links: edges
        .filter(
          (e) => nodeIds.has(e.source_node_id) && nodeIds.has(e.target_node_id),
        )
        .map((e) => ({
          source: e.source_node_id,
          target: e.target_node_id,
          type: e.edge_type,
        })),
    };
  }, [nodes, edges, relevanceFilter]);

  // D3 owns positions; restore them after commit, outside React rendering.
  useLayoutEffect(() => {
    const replay =
      !!memoryRef.current.camera &&
      graphData.nodes.length > 0 &&
      graphData.nodes.every((node) => {
        const position = memoryRef.current.positions.get(node.id);
        return (
          position && Number.isFinite(position.x) && Number.isFinite(position.y)
        );
      });
    const ids = new Set(graphData.nodes.map((n) => n.id));
    for (const node of graphData.nodes as ForceGraphNode[]) {
      const previous = memoryRef.current.positions.get(node.id);
      if (previous)
        Object.assign(node, {
          x: previous.x,
          y: previous.y,
          z: previous.z,
          fx: memoryRef.current.camera ? previous.x : previous.fx,
          fy: memoryRef.current.camera ? previous.y : previous.fy,
          fz: memoryRef.current.camera ? previous.z : previous.fz,
        });
      memoryRef.current.positions.set(node.id, node);
    }
    for (const id of memoryRef.current.positions.keys())
      if (!ids.has(id)) memoryRef.current.positions.delete(id);
    setReplayLayout(replay);
  }, [graphData, memoryRef]);

  /* ---- Container dimensions via ResizeObserver ---- */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setDimensions({
            width: Math.floor(width),
            height: Math.floor(height),
          });
        }
      }
    });
    ro.observe(el);
    // Seed immediately in case observer fires late
    const { width, height } = el.getBoundingClientRect();
    if (width > 0 && height > 0)
      setDimensions({ width: Math.floor(width), height: Math.floor(height) });
    return () => ro.disconnect();
  }, []);

  /* ---- Theme detection ---- */
  useEffect(() => {
    const update = () => setTheme(getTheme());
    update();

    const observer = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === "attributes" && m.attributeName === "data-theme")
          update();
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    window.addEventListener("cg-theme-change", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("cg-theme-change", update);
    };
  }, []);

  /* ---- Configure OrbitControls + guard against stale-pointer crash ---- */
  useEffect(() => {
    const timer = setTimeout(() => {
      const fg = graphRef.current;
      if (!fg || typeof fg.controls !== "function") return;
      /* eslint-disable @typescript-eslint/no-explicit-any */
      const ctrl = fg.controls() as any;
      if (!ctrl) return;

      ctrl.enableRotate = true;
      ctrl.enablePan = true;
      ctrl.screenSpacePanning = true;
      ctrl.panSpeed = 0.8;

      // Patch _onPointerUp to prevent the stale-pointer crash.
      //
      // Root cause: DragControls and OrbitControls share the same pointer ID.
      // When DragControls takes over a drag it can remove the pointer from
      // OrbitControls' _pointerPositions. Then OrbitControls' onPointerUp
      // (case 1 branch) tries to access _pointerPositions[id].x → crash.
      //
      // Fix: wrap the bound handler so any TypeError from that access is caught
      // and controls state is cleaned up gracefully. We also re-register the
      // canvas 'pointercancel' listener because the constructor registered it
      // with the original (now-replaced) function reference.
      const origUp: ((e: Event) => void) | undefined = ctrl._onPointerUp;
      if (typeof origUp === "function") {
        const safeUp = (e: Event) => {
          try {
            origUp.call(ctrl, e);
          } catch {
            // Pointer position was undefined — reset OrbitControls state cleanly
            try {
              (ctrl._pointers as unknown[]).length = 0;
            } catch {}
            try {
              ctrl.state = 0;
            } catch {}
          }
        };
        ctrl._onPointerUp = safeUp;
        // The constructor registered origUp with 'pointercancel' on the canvas —
        // swap it for safeUp so future pointercancel events use the safe version.
        const canvas = ctrl.domElement as HTMLElement | undefined;
        if (canvas) {
          canvas.removeEventListener("pointercancel", origUp);
          canvas.addEventListener("pointercancel", safeUp);
        }
      }
      /* eslint-enable @typescript-eslint/no-explicit-any */
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  /* ---- CSS-overlay labels: project 3D positions to screen ---- */
  useEffect(() => {
    if (!showLabels || graphData.nodes.length === 0) {
      publishedLabelsRef.current = [];
      setScreenLabels([]);
      return;
    }

    let active = true;
    const tick = () => {
      const fg = graphRef.current;
      if (!fg || !containerRef.current) {
        if (active) animFrameRef.current = requestAnimationFrame(tick);
        return;
      }

      const labels: ScreenLabel[] = [];

      for (const node of graphData.nodes as ForceGraphNode[]) {
        // Depth 0+1 are always visible; depth 2+ only when that specific node is hovered
        const isHoveredNode = hoveredNode?.id === node.id;
        const depthVisible =
          graphData.nodes.length <= 12 || node.depth <= 1 || isHoveredNode;
        if (!depthVisible) continue;

        try {
          // Returns canvas-relative CSS pixel coords (0..canvasWidth, 0..canvasHeight)
          const pos = fg.graph2ScreenCoords?.(
            node.x ?? 0,
            node.y ?? 0,
            node.z ?? 0,
          );
          if (!pos) continue;

          const { x, y } = pos;

          // Cull nodes outside the canvas + small margin
          if (
            x < -40 ||
            x > dimensions.width + 40 ||
            y < -20 ||
            y > dimensions.height + 20
          )
            continue;

          labels.push({
            offsetY:
              -Math.max(
                12,
                Math.abs(
                  (fg.graph2ScreenCoords?.(
                    (node.x ?? 0) + Math.cbrt(nodeSize(node)) * 4,
                    node.y ?? 0,
                    node.z ?? 0,
                  )?.x ?? pos.x + 12) - pos.x,
                ),
              ) - 18,
            id: node.id,
            label: node.label ?? "",
            depth: node.depth,
            relevance: node.relevance,
            x,
            y,
            visible: true,
          });
        } catch {
          // Swallow projection errors during physics warm-up
        }
      }

      const previous = publishedLabelsRef.current;
      const changed =
        labels.length !== previous.length ||
        labels.some((label, index) => {
          const old = previous[index];
          return (
            !old ||
            label.id !== old.id ||
            label.label !== old.label ||
            label.depth !== old.depth ||
            label.relevance !== old.relevance ||
            Math.abs(label.x - old.x) > 0.25 ||
            Math.abs(label.y - old.y) > 0.25 ||
            Math.abs(label.offsetY - old.offsetY) > 0.25
          );
        });
      if (changed) {
        publishedLabelsRef.current = labels;
        setScreenLabels(labels);
      }
      if (active) animFrameRef.current = requestAnimationFrame(tick);
    };

    animFrameRef.current = requestAnimationFrame(tick);
    return () => {
      active = false;
      cancelAnimationFrame(animFrameRef.current);
    };
  }, [
    showLabels,
    graphData.nodes,
    hoveredNode,
    dimensions.width,
    dimensions.height,
  ]);

  /* ---- Colors ---- */
  const colors = useMemo(() => readGraphColors(theme), [theme]);

  /* ---- Callbacks ---- */
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      setMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    },
    [setMousePos],
  );

  const handleNodeHover = useCallback(
    (node: object | null) => {
      setHoveredNode((node as GraphNode) ?? null);
      if (containerRef.current) {
        containerRef.current.style.cursor = node ? "pointer" : "default";
      }
    },
    [setHoveredNode],
  );

  const handleNodeDrag = useCallback(() => {
    const controls = graphRef.current?.controls?.() as
      OrbitControls | undefined;
    if (controls?.enabled) controls.enabled = false;
  }, []);

  const handleNodeDragEnd = useCallback((node: object | null) => {
    const fn = node as ForceGraphNode | null;
    if (fn) {
      fn.fx = undefined;
      fn.fy = undefined;
      fn.fz = undefined;
    }
    const controls = graphRef.current?.controls?.() as
      OrbitControls | undefined;
    if (controls) controls.enabled = true;
  }, []);

  const handleNodeClick = useCallback(
    (node: object) => onNodeClick(node as GraphNode),
    [onNodeClick],
  );

  const getNodeColor = useCallback(
    (node: object) => {
      const n = node as GraphNode;
      if (n.id === selectedNodeId) return colors.selected;
      if (n.depth === 0) return colors.root;
      if (n.depth === 1) return colors.agency;
      return colors.project;
    },
    [selectedNodeId, colors],
  );
  const getNodeValue = useCallback(
    (node: object) => nodeSize(node as GraphNode),
    [],
  );
  const getLinkColor = useCallback(() => colors.link, [colors.link]);

  // Suppress the library's built-in Three.js tooltip — we use our own React overlay
  const nodeLabel = useCallback(() => "", []);

  /* The first frame uses real bounds; the settled layout corrects it once.
     Browser navigation restores camera and orbit target from the shared workspace. */
  const saveCamera = useCallback(() => {
    const fg = graphRef.current;
    if (!fg || !hasZoomedRef.current) return;
    const position = fg.camera().position;
    const target = (fg.controls() as OrbitControls).target;
    if (!target) return;
    memoryRef.current.camera = {
      position: { x: position.x, y: position.y, z: position.z },
      target: { x: target.x, y: target.y, z: target.z },
    };
  }, [memoryRef]);
  const restoreCamera = useCallback(() => {
    const fg = graphRef.current;
    const saved = memoryRef.current.camera;
    if (!fg || !saved || restored.current || hasZoomedRef.current) return false;
    fg.cameraPosition(saved.position, saved.target, 0);
    restored.current = true;
    hasZoomedRef.current = true;
    setFramed(true);
    return true;
  }, [memoryRef]);
  const fitView = useCallback(
    (animate = true) => {
      const fg = graphRef.current;
      if (
        !fg ||
        !dimensions.width ||
        !dimensions.height ||
        !graphData.nodes.length
      )
        return;
      // Meshes can briefly be at the origin during a palette update. Fit the
      // actual simulation positions, not those transient render objects.
      const points = (graphData.nodes as ForceGraphNode[]).filter(
        (node) => Number.isFinite(node.x) && Number.isFinite(node.y),
      );
      if (!points.length) return;
      const bounds = points.reduce(
        (box, node) => {
          const radius = Math.cbrt(nodeSize(node)) * 4;
          const position = { x: node.x!, y: node.y!, z: node.z ?? 0 };
          for (const axis of ["x", "y", "z"] as const) {
            box[axis][0] = Math.min(box[axis][0], position[axis] - radius);
            box[axis][1] = Math.max(box[axis][1], position[axis] + radius);
          }
          return box;
        },
        {
          x: [Infinity, -Infinity],
          y: [Infinity, -Infinity],
          z: [Infinity, -Infinity],
        },
      );
      const target = {
        x: (bounds.x[0] + bounds.x[1]) / 2,
        y: (bounds.y[0] + bounds.y[1]) / 2,
        z: (bounds.z[0] + bounds.z[1]) / 2,
      };
      if (!Object.values(target).every(Number.isFinite)) return;
      const camera = fg.camera() as PerspectiveCamera;
      const padding = Math.min(
        80,
        Math.min(dimensions.width, dimensions.height) / 5,
      );
      const usableWidth = dimensions.width - padding * 2;
      const usableHeight = dimensions.height - padding * 2;
      const tangent = Math.tan((camera.fov * Math.PI) / 360);
      const halfWidth = Math.max(32, (bounds.x[1] - bounds.x[0]) / 2 + 16);
      const halfHeight = Math.max(32, (bounds.y[1] - bounds.y[0]) / 2 + 16);
      const distance = Math.max(
        120,
        ((halfHeight / tangent) * dimensions.height) / usableHeight,
        ((halfWidth / tangent) * dimensions.height) / usableWidth,
      );
      fg.cameraPosition(
        { x: target.x, y: target.y, z: target.z + distance },
        target,
        animate && !prefersReducedMotion() ? 320 : 0,
      );
      hasZoomedRef.current = true;
      setFramed(true);
      if (!animate || prefersReducedMotion()) saveCamera();
    },
    [dimensions, graphData.nodes, saveCamera],
  );
  const zoom = useCallback(
    (factor: number) => {
      const fg = graphRef.current;
      if (!fg) return;
      userMoved.current = true;
      const target = (fg.controls() as OrbitControls).target;
      const position = fg.camera().position;
      const delta = position.clone().sub(target).multiplyScalar(factor);
      fg.cameraPosition(
        { x: target.x + delta.x, y: target.y + delta.y, z: target.z + delta.z },
        target,
        0,
      );
      saveCamera();
    },
    [saveCamera],
  );
  const canRender = dimensions.width > 0 && dimensions.height > 0;
  useEffect(
    () =>
      registerThemePainter(
        () =>
          new Promise<void>((resolve, reject) => {
            // Kapsule queues material updates as a task. Draw once after that task,
            // including while native View Transitions suppress animation frames.
            setTimeout(() => {
              try {
                const fg = graphRef.current;
                if (fg) fg.renderer().render(fg.scene(), fg.camera());
                resolve();
              } catch (error) {
                reject(error);
              }
            }, 0);
          }),
      ),
    [],
  );
  const engineTick = useCallback(() => {
    if (restoreCamera() || userMoved.current || hasZoomedRef.current) return;
    if (!provisionalFit.current) {
      provisionalFit.current = true;
      fitView(false);
    }
  }, [restoreCamera, fitView]);
  const engineStop = useCallback(() => {
    setSettled(true);
    if (
      !restoreCamera() &&
      !restored.current &&
      !userMoved.current &&
      !settledFit.current
    )
      fitView(false);
    settledFit.current = true;
    saveCamera();
  }, [restoreCamera, fitView, saveCamera]);
  useEffect(() => {
    if (!canRender) return;
    let frame = 0;
    let cleanup = () => {};
    const attach = () => {
      const fg = graphRef.current;
      if (!fg) {
        frame = requestAnimationFrame(attach);
        return;
      }
      const controls = fg.controls() as OrbitControls;
      controls.enableRotate = true;
      controls.enablePan = true;
      const start = () => {
        userMoved.current = true;
      };
      controls.addEventListener("start", start);
      controls.addEventListener("end", saveCamera);
      restoreCamera();
      cleanup = () => {
        saveCamera();
        controls.removeEventListener("start", start);
        controls.removeEventListener("end", saveCamera);
      };
    };
    frame = requestAnimationFrame(attach);
    return () => {
      cancelAnimationFrame(frame);
      cleanup();
    };
  }, [canRender, restoreCamera, saveCamera]);
  // Fit a resized canvas only before the user has chosen a camera of their own.
  useEffect(() => {
    if (!canRender || userMoved.current || memoryRef.current.camera) return;
    if (hasZoomedRef.current) fitView(false);
  }, [canRender, dimensions, fitView, memoryRef]);

  return (
    <div
      ref={containerRef}
      data-testid="context-graph"
      data-framed={framed}
      data-settled={settled}
      className="relative w-full h-full overflow-hidden"
      onMouseMove={handleMouseMove}
    >
      {!framed && (
        <div className="cg-graph-loading-overlay">
          <WorkspaceSkeleton kind="graph" />
        </div>
      )}
      {/* ---- 3D Graph canvas ---- */}
      {canRender && (
        <ForceGraph3D
          ref={graphRef}
          graphData={graphData}
          width={dimensions.width}
          height={dimensions.height}
          backgroundColor={colors.bg}
          /* Node */
          nodeColor={getNodeColor}
          nodeVal={getNodeValue}
          nodeLabel={nodeLabel}
          nodeOpacity={0.95}
          nodeResolution={32}
          /* We handle labels ourselves in the CSS overlay — no sprites */
          nodeThreeObjectExtend={false}
          /* Link */
          linkColor={getLinkColor}
          linkWidth={1.2}
          linkOpacity={0.9}
          /* Interaction */
          onNodeClick={handleNodeClick}
          onNodeDrag={handleNodeDrag}
          onNodeDragEnd={handleNodeDragEnd}
          onNodeHover={handleNodeHover}
          enableNavigationControls
          enablePointerInteraction
          controlType="orbit"
          /* Physics */
          numDimensions={2}
          warmupTicks={replayLayout ? 0 : reduceMotion ? 220 : 100}
          cooldownTicks={replayLayout || reduceMotion ? 0 : 120}
          onEngineTick={engineTick}
          d3AlphaDecay={0.02}
          d3VelocityDecay={0.3}
          onEngineStop={engineStop}
          showNavInfo={false}
        />
      )}

      {/* ---- CSS overlay label layer ---- */}
      {showLabels && (
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          aria-hidden="true"
        >
          {screenLabels.map((lbl) => {
            const isRoot = lbl.depth === 0;
            const isAgency = lbl.depth === 1;
            const isHovered = hoveredNode?.id === lbl.id;
            const isSelected = lbl.id === selectedNodeId;

            const offsetY = lbl.offsetY;

            return (
              <span
                key={lbl.id}
                className="cg-graph-label"
                data-node-id={lbl.id}
                data-tier={isRoot ? "root" : isAgency ? "agency" : "leaf"}
                data-selected={isSelected || undefined}
                data-hovered={isHovered || undefined}
                style={{
                  transform: `translate(-50%, ${offsetY}px)`,
                  left: `${lbl.x}px`,
                  top: `${lbl.y}px`,
                }}
              >
                {lbl.label}
              </span>
            );
          })}
        </div>
      )}

      {/* ---- Hover tooltip ---- */}
      {hoveredNode && (
        <div
          className="cg-graph-tooltip pointer-events-none absolute z-[60]"
          style={{
            left: `${mousePos.x + 16}px`,
            top: `${mousePos.y - 12}px`,
          }}
        >
          <div className="cg-graph-tooltip__title">{hoveredNode.label}</div>
          {hoveredNode.scope && (
            <div className="cg-graph-tooltip__scope">{hoveredNode.scope}</div>
          )}
          <div className="cg-graph-tooltip__row">
            <span className="cg-graph-tooltip__label">Relevance</span>
            <span
              className="cg-graph-tooltip__dot"
              style={{ color: relevanceColor(hoveredNode.relevance) }}
            >
              ●
            </span>
            <span className="cg-graph-tooltip__value">
              {Math.round(hoveredNode.relevance * 100)}%
            </span>
          </div>
          <div className="cg-graph-tooltip__date">
            {formatDate(hoveredNode.last_updated)}
          </div>
          <div className="cg-graph-tooltip__divider" />
          <div className="cg-graph-tooltip__hint">Click to open</div>
        </div>
      )}

      {/* ---- Camera controls toolbar ---- */}
      <div className="cg-graph-controls absolute bottom-5 right-5 z-20 flex flex-col gap-1">
        <button
          onClick={() => {
            userMoved.current = true;
            fitView(false);
          }}
          title="Fit to view"
          className="cg-graph-controls__btn"
          aria-label="Fit graph"
          disabled={!framed}
        >
          <Maximize2 size={18} strokeWidth={1.5} />
        </button>
        <button
          onClick={() => zoom(1 / 1.3)}
          title="Zoom in"
          className="cg-graph-controls__btn"
          aria-label="Zoom in"
          disabled={!framed}
        >
          <ZoomIn size={18} strokeWidth={1.5} />
        </button>
        <button
          onClick={() => zoom(1.3)}
          title="Zoom out"
          className="cg-graph-controls__btn"
          aria-label="Zoom out"
          disabled={!framed}
        >
          <ZoomOut size={18} strokeWidth={1.5} />
        </button>
        <label className="cg-graph-label-toggle">
          <input
            type="checkbox"
            checked={showLabels}
            disabled={!framed}
            onChange={(event) => onShowLabelsChange(event.target.checked)}
          />
          Show labels
        </label>
      </div>
    </div>
  );
}
