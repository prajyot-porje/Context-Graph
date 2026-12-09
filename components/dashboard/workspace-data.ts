import { cache } from "react";
import { requireSessionUser } from "@/lib/auth/server";
import { getSetupStatus } from "@/lib/db";
// React shares these reads only within one Server Component request.
export const getWorkspaceUser = cache(requireSessionUser);
export const getWorkspaceStatus = cache(async () => {
  const user = await getWorkspaceUser();
  return getSetupStatus(user.id);
});
