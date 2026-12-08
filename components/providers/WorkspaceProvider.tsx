"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import type { SetupStatus } from "@/lib/setup";

export type GraphPosition = {
  x?: number;
  y?: number;
  z?: number;
  fx?: number;
  fy?: number;
  fz?: number;
};
export type CameraView = {
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
};
export type GraphMemory = {
  camera: CameraView | null;
  positions: Map<string, GraphPosition>;
};
interface WorkspaceState {
  activeView: "graph" | "notes";
  setActiveView: (view: "graph" | "notes") => void;
  status: SetupStatus;
  refreshStatus: () => Promise<void>;
  graphMemoryRef: MutableRefObject<GraphMemory>;
  notesScrollRef: MutableRefObject<number>;
  noteId: string | null;
  setNoteId: (id: string | null) => void;
  showLabels: boolean;
  setShowLabels: (value: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (value: boolean) => void;
  collapsedScopes: Set<string>;
  toggleScope: (id: string) => void;
  navigationBusy: boolean;
  setNavigationBusy: (busy: boolean) => void;
}
const WorkspaceContext = createContext<WorkspaceState | null>(null);
export function WorkspaceProvider({
  initialStatus,
  children,
}: {
  initialStatus: SetupStatus;
  children: ReactNode;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [activeView, setActiveView] = useState<"graph" | "notes">("graph");
  const [noteId, setNoteId] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navigationBusy, setNavigationBusy] = useState(false);
  const [collapsedScopes, setCollapsedScopes] = useState(new Set<string>());
  const graphMemoryRef = useRef<GraphMemory>({
    camera: null,
    positions: new Map(),
  });
  const notesScrollRef = useRef(0);
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    let active = true;
    let inFlight = false;
    const refresh = async () => {
      if (document.hidden || inFlight) return;
      inFlight = true;
      try {
        const response = await fetch("/api/setup/status", {
          cache: "no-store",
        });
        if (!response.ok)
          throw new Error("Connections could not refresh. Try again.");
        if (active) setStatus(await response.json());
      } finally {
        inFlight = false;
      }
    };
    const safelyRefresh = () => void refresh().catch(() => {});
    refreshRef.current = refresh;
    const timer = setInterval(safelyRefresh, 10_000);
    window.addEventListener("focus", safelyRefresh);
    window.addEventListener("context-updated", safelyRefresh);
    document.addEventListener("visibilitychange", safelyRefresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", safelyRefresh);
      window.removeEventListener("context-updated", safelyRefresh);
      document.removeEventListener("visibilitychange", safelyRefresh);
      refreshRef.current = async () => {};
    };
  }, []);
  return (
    <WorkspaceContext.Provider
      value={{
        activeView,
        setActiveView,
        status,
        refreshStatus: () => refreshRef.current(),
        graphMemoryRef,
        notesScrollRef,
        noteId,
        setNoteId,
        showLabels,
        setShowLabels,
        mobileOpen,
        setMobileOpen,
        collapsedScopes,
        navigationBusy,
        setNavigationBusy,
        toggleScope: (id) =>
          setCollapsedScopes((previous) => {
            const next = new Set(previous);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          }),
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}
export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("WorkspaceProvider is required.");
  return value;
}
