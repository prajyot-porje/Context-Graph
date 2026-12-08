import type { Metadata } from "next";
import DashboardClient from "@/components/dashboard/DashboardClient";
import { requireSessionUser } from "@/lib/auth/server";
import { getSetupStatus } from "@/lib/db";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  const user = await requireSessionUser();
  if (!(await getSetupStatus(user.id)).dashboardAccessible)
    redirect("/connect");
  return <DashboardClient />;
}
