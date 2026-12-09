"use client";
import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  useLayoutEffect,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { NodeDetailPanel } from "./NodeDetailPanel";
import { NoteInspector } from "./NoteInspector";
import { useGraph } from "@/components/providers/GraphProvider";
import { buildGraphView, noteCategories } from "@/lib/graph-view";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { WorkspaceSkeleton } from "./WorkspaceLoading";
import type { ContextEntry } from "@/types";
const ContextGraph3D = dynamic(
  () => import("@/components/graph/ContextGraph3D"),
  { ssr: false, loading: () => <WorkspaceSkeleton kind="graph" /> },
);
export default function DashboardClient() {
  const {
    nodes,
    setNodes,
    edges,
    entries,
    isLoading,
    error,
    refreshNodes,
    selectedNodeId,
    setSelectedNodeId,
  } = useGraph();
  const {
    activeView,
    setActiveView,
    noteId,
    setNoteId,
    showLabels,
    setShowLabels,
    graphMemoryRef,
    notesScrollRef,
  } = useWorkspace();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [defaultView, setDefaultView] = useState<string | null>(null);
  const notesPanel = useRef<HTMLDivElement>(null);
  const listView = activeView === "notes";
  useEffect(() => {
    const requested = params.get("view");
    if (
      pathname === "/dashboard" &&
      (requested === "graph" || requested === "notes")
    )
      setActiveView(requested);
  }, [pathname, params, setActiveView]);
  const [displayedNodeId, setDisplayedNodeId] = useState<string | null>(null),
    [isClosing, setIsClosing] = useState(false);
  const view = useMemo(
    () => buildGraphView(nodes, entries, edges),
    [nodes, entries, edges],
  );
  const entriesByNode = useMemo(() => {
    const groups = new Map<string, ContextEntry[]>();
    for (const entry of entries) {
      const group = groups.get(entry.node_id);
      if (group) group.push(entry);
      else groups.set(entry.node_id, [entry]);
    }
    return groups;
  }, [entries]);
  useEffect(() => {
    const preferred =
      localStorage.getItem("cg-default-view") === "notes" ? "notes" : "graph";
    setDefaultView(preferred);
    if (pathname === "/dashboard" && !params.has("view")) {
      setActiveView(preferred);
      window.history.replaceState(null, "", "/dashboard?view=" + preferred);
    } else if (pathname === "/settings" && defaultView === null)
      setActiveView(preferred);
  }, [pathname, params, setActiveView, defaultView]);
  useLayoutEffect(() => {
    if (listView && notesPanel.current)
      notesPanel.current.scrollTop = notesScrollRef.current;
  }, [listView, isLoading, notesScrollRef]);
  const note = entries.find((e) => e.id === noteId);
  const closeNote = useCallback(() => setNoteId(null), [setNoteId]);
  useEffect(() => {
    if (selectedNodeId) {
      setNoteId(null);
      setDisplayedNodeId(selectedNodeId);
      setIsClosing(false);
    } else if (displayedNodeId) setIsClosing(true);
  }, [selectedNodeId, displayedNodeId, setNoteId]);
  const displayedNode = nodes.find((n) => n.id === displayedNodeId);
  const selectGraphItem = useCallback(
    (item: { id: string }) => {
      const entry = view.entryByNode.get(item.id);
      if (entry) {
        setSelectedNodeId(null);
        setNoteId(entry.id);
      } else {
        setNoteId(null);
        setSelectedNodeId(view.scopeByGroup.get(item.id) || item.id);
      }
    },
    [view, setSelectedNodeId, setNoteId],
  );
  return (
    <div className="cg-dashboard-grid flex h-full w-full">
      <section
        className="flex min-h-0 min-w-0 flex-1 flex-col"
        aria-label="Context workspace"
      >
        {error && (
          <p role="alert" className="px-6 py-3 text-body-sm">
            {error}
          </p>
        )}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          {isLoading || (!params.has("view") && defaultView === null) ? (
            <WorkspaceSkeleton kind={listView ? "notes" : "graph"} />
          ) : !nodes.length ? (
            <div className="p-6">
              <h2 className="mb-4 text-heading-md">Your context starts here</h2>
              <p className="mb-4 text-body-md text-[var(--text-secondary)]">
                No saved notes yet. With capture enabled, your connected
                assistant can submit useful facts as you chat. Notes appear
                after processing; importing old memories is optional.
              </p>
              <Link href="/connect" className="cg-nav-button mr-4">
                Manage connections & optional imports
              </Link>
              <Link href="/settings#capture" className="cg-nav-button mt-4">
                Manage capture & processing queue
              </Link>
            </div>
          ) : listView ? (
            <div
              className="h-full overflow-y-auto overscroll-contain px-6 py-6"
              data-lenis-prevent
              ref={notesPanel}
              onScroll={(event) => {
                notesScrollRef.current = event.currentTarget.scrollTop;
              }}
              data-testid="notes-scroll"
            >
              {nodes.map((node) => (
                <section key={node.id} className="mb-8">
                  <h2 className="mb-4 text-heading-md">{node.title}</h2>
                  {node.content.trim() && (
                    <button
                      className="mb-4 w-full rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--card)] p-5 text-left text-body-md whitespace-pre-wrap [overflow-wrap:anywhere]"
                      onClick={() => setSelectedNodeId(node.id)}
                    >
                      {node.content}
                    </button>
                  )}
                  <div className="grid gap-3">
                    {(entriesByNode.get(node.id) || []).map((entry) => (
                      <button
                        key={entry.id}
                        className="w-full rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--card)] p-5 text-left hover:border-[var(--border-strong)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                        onClick={() => {
                          setSelectedNodeId(null);
                          setNoteId(entry.id);
                        }}
                      >
                        <span className="mb-2 block text-body-sm text-[var(--text-secondary)]">
                          {noteCategories[entry.kind]}
                          {entry.source ? ` · ${entry.source}` : ""}
                        </span>
                        <span className="block whitespace-pre-wrap text-body-md [overflow-wrap:anywhere]">
                          {entry.entry_text}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <ErrorBoundary
              fallback={
                <div className="p-6">
                  <p>Graph could not load.</p>
                  <button
                    className="cg-nav-button mt-4"
                    onClick={() => router.push("/dashboard?view=notes")}
                  >
                    Open notes view
                  </button>
                </div>
              }
            >
              <ContextGraph3D
                nodes={view.nodes}
                edges={view.edges}
                onNodeClick={selectGraphItem}
                selectedNodeId={note ? `note:${note.id}` : selectedNodeId}
                showLabels={showLabels}
                memoryRef={graphMemoryRef}
                onShowLabelsChange={setShowLabels}
              />
            </ErrorBoundary>
          )}
        </div>
      </section>
      {displayedNode && (
        <NodeDetailPanel
          node={displayedNode}
          isClosing={isClosing}
          onClose={() => setSelectedNodeId(null)}
          onClosed={() => {
            setIsClosing(false);
            setDisplayedNodeId(null);
          }}
          onNodeUpdate={(id, updates) => {
            setNodes((prev) =>
              prev.map((n) => (n.id === id ? { ...n, ...updates } : n)),
            );
            void refreshNodes();
          }}
          onNodeDelete={(id) => {
            setNodes((prev) => prev.filter((n) => n.id !== id));
            setSelectedNodeId(null);
            void refreshNodes();
          }}
        />
      )}
      {note && (
        <NoteInspector
          entry={note}
          node={nodes.find((n) => n.id === note.node_id)}
          onClose={closeNote}
          onOpenContext={() => {
            setNoteId(null);
            setSelectedNodeId(note.node_id);
          }}
        />
      )}
    </div>
  );
}
