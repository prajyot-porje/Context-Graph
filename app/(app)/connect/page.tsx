import { z } from "zod";
import type { Metadata } from "next";
import { requireSessionUser } from "@/lib/auth/server";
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
  const user = await requireSessionUser();
  const initial = await getSetupStatus(user.id, selected);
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
