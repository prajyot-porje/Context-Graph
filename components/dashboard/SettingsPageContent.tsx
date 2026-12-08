import { requireSessionUser } from "@/lib/auth/server";
import { getSetupStatus, getUserProfile } from "@/lib/db";
import { getBaseUrl } from "@/lib/auth-url";
import { SettingsDialog } from "./SettingsDialog";
import DashboardClient from "./DashboardClient";
import SetupClient from "@/components/connect/SetupClient";
export async function SettingsPageContent({
  direct = false,
}: {
  direct?: boolean;
}) {
  const user = await requireSessionUser();
  const [initialProfile, initialStatus] = await Promise.all([
    getUserProfile(user.id),
    getSetupStatus(user.id),
  ]);
  return (
    <>
      {direct &&
        (initialStatus.dashboardAccessible ? (
          <DashboardClient />
        ) : (
          <SetupClient initial={initialStatus} appUrl={getBaseUrl()} />
        ))}
      <SettingsDialog
        initialProfile={initialProfile}
        initialStatus={initialStatus}
        direct={direct}
      />
    </>
  );
}
