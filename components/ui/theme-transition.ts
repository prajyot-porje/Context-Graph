"use client";
import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { setThemePreference, type ThemePreference } from "@/lib/theme";
const painters = new Set<() => Promise<void>>();
let active: { cancel: () => void } | null = null;
export function registerThemePainter(paint: () => Promise<void>) {
  painters.add(paint);
  return () => {
    painters.delete(paint);
  };
}
export function useAnimatedTheme() {
  const own = useRef<(() => void) | null>(null);
  useEffect(() => () => own.current?.(), []);
  return (preference: ThemePreference, button: HTMLElement) => {
    active?.cancel();
    const root = document.documentElement;
    const next =
      preference === "system"
        ? matchMedia("(prefers-color-scheme: light)").matches
          ? "light"
          : "dark"
        : preference;
    if (
      !document.startViewTransition ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      next === root.dataset.theme
    ) {
      setThemePreference(preference);
      return;
    }
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2;
    const radius = Math.hypot(
      Math.max(x, innerWidth - x),
      Math.max(y, innerHeight - y),
    );
    const origin = `${(x / innerWidth) * 100}% ${(y / innerHeight) * 100}%`;
    const from = `circle(0% at ${origin})`;
    const to = `circle(${(radius / (Math.hypot(innerWidth, innerHeight) / Math.SQRT2)) * 100}% at ${origin})`;
    const owner = crypto.randomUUID();
    root.dataset.cgThemeTransition = owner;
    root.style.setProperty("--theme-reveal-from", from);
    let animation: Animation | null = null;
    let transition: ViewTransition | null = null;
    const finish = () => {
      animation?.cancel();
      animation = null;
      if (root.dataset.cgThemeTransition === owner) {
        delete root.dataset.cgThemeTransition;
        root.style.removeProperty("--theme-reveal-from");
      }
      if (active === operation) active = null;
      if (own.current === operation.cancel) own.current = null;
    };
    const operation = {
      cancel: () => {
        transition?.skipTransition();
        finish();
      },
    };
    active = operation;
    own.current = operation.cancel;
    try {
      transition = document.startViewTransition(() => {
        flushSync(() => setThemePreference(preference));
        // Rendering is suppressed here. Finish material tasks, never await animation frames.
        return Promise.allSettled([...painters].map((paint) => paint())).then(
          () => {},
        );
      });
      void transition.ready
        .then(() => {
          if (active !== operation) return;
          animation = root.animate(
            { clipPath: [from, to] },
            {
              duration: 400,
              easing: "ease-in-out",
              fill: "forwards",
              pseudoElement: "::view-transition-new(root)",
            },
          );
        animation.id = "cg-theme-reveal";
        })
        .catch(() => {});
      void transition.finished.finally(finish).catch(() => {});
    } catch {
      setThemePreference(preference);
      finish();
    }
  };
}
