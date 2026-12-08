import { z } from "zod";
import type { Metadata } from "next";
import {
  getWorkspaceUser,
  getWorkspaceStatus,
} from "@/components/dashboard/workspace-data";
import { getSetupStatus } from "@/lib/db";
import { getBaseUrl } from "@/lib/auth-url";
import SetupClient from "@/components/connect/SetupClient";
import { ConnectionsWorkspace } from "@/components/connect/ConnectionsWorkspace";
export const metadata: Metadata = { title: "Connections" };
export default async function ConnectPage({
  searchParams,
}: {
  searchParams: Promise<{ attempt?: string; add?: string }>;
}) {
  const { attempt, add } = await searchParams;
  const selected = z.uuid().safeParse(attempt).success ? attempt : undefined;
  const user = await getWorkspaceUser();
  const initial = selected
    ? await getSetupStatus(user.id, selected)
    : await getWorkspaceStatus();
  return initial.dashboardAccessible ? (
    <ConnectionsWorkspace
      initial={initial}
      appUrl={getBaseUrl()}
      attempt={selected}
      add={add}
    />
  ) : (
    <SetupClient initial={initial} appUrl={getBaseUrl()} />
  );
}
