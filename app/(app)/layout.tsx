import { requireSessionUser } from "@/lib/auth/server";
import { getSetupStatus } from "@/lib/db";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

export default async function AppLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  const user = await requireSessionUser();
  return (
    <DashboardShell initialStatus={await getSetupStatus(user.id)} modal={modal}>
      {children}
    </DashboardShell>
  );
}
