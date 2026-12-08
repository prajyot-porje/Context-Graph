import { Network } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import { Brand } from "@/components/ui/Brand";
export function WorkspaceSkeleton({
  kind = "notes",
}: {
  kind?: "graph" | "notes" | "connections" | "setup";
}) {
  const label =
    kind === "graph"
      ? "Loading graph"
      : kind === "connections"
        ? "Loading connections"
        : kind === "setup"
          ? "Loading connection setup"
          : "Loading your context";
  return (
    <div
      className={`cg-workspace-skeleton cg-workspace-skeleton-${kind}`}
      role="status"
      aria-label={label}
    >
      <span className="sr-only">{label}…</span>
      {kind === "graph" ? (
        <>
          <div className="cg-graph-skeleton-center" aria-hidden="true">
            <Network size={48} strokeWidth={1} />
            <Skeleton width={136} height={12} />
            <Skeleton width={88} height={12} />
          </div>
          <div className="cg-graph-skeleton-tools" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} width={44} height={44} />
            ))}
          </div>
        </>
      ) : (
        <div className="cg-content-skeleton" aria-hidden="true">
          <Skeleton width="38%" height={28} />
          <Skeleton width="60%" height={16} />
          {[0, 1, 2].map((i) => (
            <div className="cg-skeleton-row" key={i}>
              <Skeleton
                width={kind === "connections" ? 44 : "30%"}
                height={kind === "connections" ? 44 : 16}
              />
              <Skeleton width="84%" height={16} />
              <Skeleton width="65%" height={16} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
export function SettingsContentSkeleton() {
  return (
    <div
      className="cg-settings-skeleton"
      role="status"
      aria-label="Loading settings"
      data-testid="settings-loading"
    >
      <span className="sr-only">Loading settings…</span>
      <div aria-hidden="true">
        <Skeleton width={80} height={80} borderRadius="var(--radius-full)" />
        <Skeleton width="40%" height={16} />
        <Skeleton width="80%" height={44} />
        <Skeleton width="35%" height={16} />
        <Skeleton width="65%" height={16} />
        <Skeleton width={128} height={44} />
      </div>
    </div>
  );
}
export function WorkspaceEntrySkeleton() {
  return (
    <div
      className="cg-entry-skeleton"
      role="status"
      aria-label="Loading workspace"
    >
      <Brand />
      <Skeleton width={160} height={8} />
      <span className="sr-only">Loading workspace…</span>
    </div>
  );
}
