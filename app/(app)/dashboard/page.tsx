import type { Metadata } from "next";
import DashboardClient from "@/components/dashboard/DashboardClient";
import { getWorkspaceStatus } from "@/components/dashboard/workspace-data";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  if (!(await getWorkspaceStatus()).dashboardAccessible) redirect("/connect");
  return <DashboardClient />;
}
