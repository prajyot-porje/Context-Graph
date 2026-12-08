"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import { SettingsContentSkeleton } from "./WorkspaceLoading";

export function SettingsLoadingDialog({
  direct = false,
}: {
  direct?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const close = () => (direct ? router.replace("/dashboard") : router.back());
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="cg-settings-dialog"
      aria-label="Settings"
      aria-busy="true"
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === dialog.current) close();
      }}
    >
      <div className="cg-settings-frame">
        <div className="cg-settings-dialog-heading">
          <span>Settings</span>
          <button
            className="cg-icon-button"
            aria-label="Close settings"
            onClick={close}
            autoFocus
          >
            <X size={20} />
          </button>
        </div>
        <div className="cg-settings-loading-layout">
          <div className="cg-settings-loading-nav" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} height={44} />
            ))}
          </div>
          <SettingsContentSkeleton />
        </div>
      </div>
    </dialog>
  );
}
