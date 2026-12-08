"use client";
import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
function Pending({ label }: { label: string }) {
  const { pending } = useLinkStatus();
  return pending ? (
    <>
      <span
        className="cg-link-pending"
        data-navigation-pending
        aria-hidden="true"
      />
      <span className="sr-only" role="status">
        Loading {label}…
      </span>
    </>
  ) : null;
}
export function WorkspaceLink({
  children,
  loadingLabel,
  ...props
}: ComponentProps<typeof Link> & { loadingLabel?: string }) {
  return (
    <Link {...props} aria-label={props["aria-label"] || loadingLabel}>
      {children}
      <Pending label={loadingLabel || "page"} />
    </Link>
  );
}
