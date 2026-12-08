"use client";
import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { GraphProvider } from "@/components/providers/GraphProvider";
import {
  WorkspaceProvider,
  useWorkspace,
} from "@/components/providers/WorkspaceProvider";
import type { SetupStatus } from "@/lib/setup";
import { TopBar } from "./TopBar";
import { Sidebar } from "./Sidebar";
function Shell({ children, modal }: { children: ReactNode; modal: ReactNode }) {
  const pathname = usePathname();
  const { mobileOpen, setMobileOpen, navigationBusy } = useWorkspace();
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname, setMobileOpen]);
  return (
    <div className="cg-app-shell">
      <div inert={navigationBusy}>
        <Sidebar />
      </div>
      <div className="cg-app-body" inert={mobileOpen}>
        <div inert={navigationBusy}>
          <TopBar />
        </div>
        <main id="workspace" className="cg-app-main">
          {children}
        </main>
      </div>
      {modal}
    </div>
  );
}
export function DashboardShell({
  initialStatus,
  children,
  modal,
}: {
  initialStatus: SetupStatus;
  children: ReactNode;
  modal: ReactNode;
}) {
  if (!initialStatus.dashboardAccessible)
    return (
      <>
        {children}
        {modal}
      </>
    );
  return (
    <WorkspaceProvider initialStatus={initialStatus}>
      <GraphProvider>
        <Shell modal={modal}>{children}</Shell>
      </GraphProvider>
    </WorkspaceProvider>
  );
}
