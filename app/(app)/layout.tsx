import { Suspense } from "react";
import { getWorkspaceStatus } from "@/components/dashboard/workspace-data";
import { WorkspaceEntrySkeleton } from "@/components/dashboard/WorkspaceLoading";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

async function AuthorizedWorkspace({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <DashboardShell initialStatus={await getWorkspaceStatus()} modal={modal}>
      {children}
    </DashboardShell>
  );
}
export default function AppLayout(props: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <Suspense fallback={<WorkspaceEntrySkeleton />}>
      <AuthorizedWorkspace {...props} />
    </Suspense>
  );
}
