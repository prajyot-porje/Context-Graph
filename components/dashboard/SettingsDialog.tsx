"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { gsap, prefersReducedMotion } from "@/lib/gsap";
import type { UserProfile } from "@/lib/db";
import type { SetupStatus } from "@/lib/setup";
import SettingsClient from "./SettingsClient";

export function SettingsDialog({
  initialProfile,
  initialStatus,
  direct = false,
}: {
  initialProfile: UserProfile;
  initialStatus: SetupStatus;
  direct?: boolean;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const dirty = useRef(false);
  const busy = useRef(false);
  const allowed = useRef(false);
  const restoringHistory = useRef(false);
  const destination = useRef<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const leave = useCallback(() => {
    allowed.current = true;
    if (destination.current) router.push(destination.current);
    else if (direct)
      router.replace(
        initialStatus.dashboardAccessible ? "/dashboard" : "/connect",
      );
    else router.back();
  }, [direct, initialStatus.dashboardAccessible, router]);
  const requestClose = useCallback(
    (href: string | null = null) => {
      if (busy.current) return;
      destination.current = href;
      if (dirty.current) setConfirmDiscard(true);
      else leave();
    },
    [leave],
  );
  const onDirtyChange = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);
  const onBusyChange = useCallback((value: boolean) => {
    busy.current = value;
    setIsBusy(value);
  }, []);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    if (!element) return;
    element.showModal();
    closeButton.current?.focus();
    const context = gsap.context(() => {
      if (!prefersReducedMotion())
        gsap.fromTo(
          ".cg-settings-frame",
          { opacity: 0, y: 8 },
          { opacity: 1, y: 0, duration: 0.2, ease: "power3.out" },
        );
    }, element);
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty.current || busy.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    // The Navigation API runs before App Router starts a history traversal.
    // Keep the mounted form in place while the user decides about its draft.
    const navigation = (window as Window & { navigation?: EventTarget })
      .navigation;
    const navigate = (event: Event) => {
      const traversal = event as Event & { navigationType?: string };
      if (
        traversal.navigationType !== "traverse" ||
        !event.cancelable ||
        allowed.current ||
        (!dirty.current && !busy.current)
      )
        return;
      event.preventDefault();
      if (dirty.current && !busy.current) {
        destination.current = null;
        setConfirmDiscard(true);
      }
    };
    const pop = (event: PopStateEvent) => {
      if (restoringHistory.current) {
        restoringHistory.current = false;
        return;
      }
      if (!allowed.current && (dirty.current || busy.current)) {
        event.stopImmediatePropagation();
        restoringHistory.current = true;
        window.history.go(1);
        if (dirty.current && !busy.current) {
          destination.current = null;
          setConfirmDiscard(true);
        }
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    navigation?.addEventListener("navigate", navigate);
    window.addEventListener("popstate", pop, true);
    return () => {
      context.revert();
      element.close();
      window.removeEventListener("beforeunload", beforeUnload);
      navigation?.removeEventListener("navigate", navigate);
      window.removeEventListener("popstate", pop, true);
      const canFocus = (element: HTMLElement | null): element is HTMLElement =>
        !!element?.isConnected &&
        element !== document.body &&
        getComputedStyle(element).visibility !== "hidden" &&
        getComputedStyle(element).display !== "none";
      if (canFocus(previous)) previous.focus();
      else {
        const mobileTrigger = document.querySelector<HTMLElement>(
          ".cg-mobile-menu-btn",
        );
        if (canFocus(mobileTrigger)) mobileTrigger.focus();
        else
          document
            .querySelector<HTMLElement>('button[aria-label="Account menu"]')
            ?.focus();
      }
    };
  }, []);
  useEffect(() => {
    if (confirmDiscard) keepButton.current?.focus();
    else closeButton.current?.focus();
  }, [confirmDiscard]);
  return (
    <dialog
      ref={dialog}
      className="cg-settings-dialog"
      aria-label="Settings"
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (confirmDiscard) {
          setConfirmDiscard(false);
          closeButton.current?.focus();
        } else requestClose();
      }}
      onClick={(event) => {
        if (event.target === dialog.current) requestClose();
      }}
    >
      <div className="cg-settings-frame">
        <div className="cg-settings-dialog-heading">
          <span>Settings</span>
          <button
            ref={closeButton}
            className="cg-icon-button"
            aria-label="Close settings"
            disabled={isBusy || confirmDiscard}
            onClick={() => requestClose()}
          >
            <X size={20} />
          </button>
        </div>
        <div
          className="cg-settings-content"
          inert={confirmDiscard}
          onClickCapture={(event) => {
            const anchor = (event.target as Element).closest<HTMLAnchorElement>(
              "a[href]",
            );
            if (
              !anchor ||
              event.button !== 0 ||
              event.metaKey ||
              event.ctrlKey ||
              anchor.target === "_blank"
            )
              return;
            const href = anchor.getAttribute("href");
            if (!href || href.startsWith("#")) return;
            if (href.startsWith("/")) {
              event.preventDefault();
              event.stopPropagation();
              requestClose(href);
            }
          }}
        >
          <SettingsClient
            initialProfile={initialProfile}
            initialStatus={initialStatus}
            embedded
            onDirtyChange={onDirtyChange}
            onBusyChange={onBusyChange}
          />
        </div>
        {confirmDiscard && (
          <div
            className="cg-discard-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="discard-profile-title"
            aria-describedby="discard-profile-description"
          >
            <h2 id="discard-profile-title">Discard profile changes?</h2>
            <p id="discard-profile-description">
              Your name or photo has unsaved changes.
            </p>
            <div>
              <button
                ref={keepButton}
                className="cg-nav-button"
                onClick={() => {
                  setConfirmDiscard(false);
                  closeButton.current?.focus();
                }}
              >
                Keep editing
              </button>
              <button className="cg-nav-button" onClick={leave}>
                Discard changes
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
