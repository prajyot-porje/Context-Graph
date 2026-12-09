"use client";
import { Menu, RefreshCw } from "lucide-react";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Brand } from "@/components/ui/Brand";
import { useGraph } from "@/components/providers/GraphProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
export function TopBar() {
  const [refreshing, setRefreshing] = useState(false);
  const pathname = usePathname();
  const { mobileOpen, setMobileOpen, refreshStatus, activeView } =
    useWorkspace();
  const { refreshNodes } = useGraph();
  const title =
    pathname === "/connect"
      ? "Connections"
      : pathname === "/settings"
        ? "Settings"
        : activeView === "notes"
          ? "Notes"
          : "Graph";
  return (
    <header className="cg-topbar cg-app-topbar">
      <div className="cg-header-leading">
        <button
          className="cg-icon-button cg-mobile-menu-btn"
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileOpen}
          aria-controls="context-sidebar"
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          <Menu size={20} />
        </button>
        <Brand />
        <span className="cg-header-divider" aria-hidden="true" />
        <h1 className="cg-view-title">{title}</h1>
      </div>
      <button
        className="cg-icon-button"
        aria-label="Refresh context"
        title="Refresh context"
        disabled={refreshing}
        aria-busy={refreshing}
        onClick={async () => {
          if (refreshing) return;
          setRefreshing(true);
          try {
            await Promise.all([refreshNodes(), refreshStatus()]);
          } catch {
            // Existing providers keep the last data and expose their retry state.
          } finally {
            setRefreshing(false);
          }
        }}
      >
        <RefreshCw
          size={18}
          className={refreshing ? "cg-refreshing" : undefined}
        />
        {refreshing && (
          <span role="status" className="sr-only">
            Refreshing context…
          </span>
        )}
      </button>
    </header>
  );
}
