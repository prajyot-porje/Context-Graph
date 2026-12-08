"use client";
import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { Sun, Moon } from "lucide-react";
import { useThemePreference } from "@/lib/theme";
export function ThemeToggle({ minimal = false }: { minimal?: boolean }) {
  const { theme, setPreference } = useThemePreference();
  const animation = useRef<Animation | null>(null);
  const running = useRef(false);
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);
  function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    const root = document.documentElement;
    if (running.current || root.dataset.cgThemeTransition) return;
    const next = theme === "dark" ? "light" : "dark";
    if (
      !document.startViewTransition ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setPreference(next);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const width = innerWidth,
      height = innerHeight;
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    const origin = (x / width) * 100 + "% " + (y / height) * 100 + "%";
    const from = "circle(0% at " + origin + ")";
    const to =
      "circle(" +
      (radius / (Math.hypot(width, height) / Math.SQRT2)) * 100 +
      "% at " +
      origin +
      ")";
    running.current = true;
    const owner = crypto.randomUUID();
    root.dataset.cgThemeTransition = owner;
    root.style.setProperty("--theme-reveal-from", from);
    const finish = () => {
      animation.current?.cancel();
      animation.current = null;
      if (root.dataset.cgThemeTransition === owner) {
        delete root.dataset.cgThemeTransition;
        root.style.removeProperty("--theme-reveal-from");
      }
      running.current = false;
      cleanup.current = null;
    };
    cleanup.current = finish;
    try {
      const transition = document.startViewTransition(async () => {
        flushSync(() => setPreference(next));
        // Let theme subscribers and the WebGL canvas paint before the new snapshot.
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      });
      void transition.ready
        .then(() => {
          if (!running.current) return;
          animation.current = root.animate(
            { clipPath: [from, to] },
            {
              duration: 400,
              easing: "ease-in-out",
              fill: "forwards",
              pseudoElement: "::view-transition-new(root)",
            },
          );
        })
        .catch(() => {});
      void transition.finished.finally(finish).catch(() => {});
    } catch {
      setPreference(next);
      finish();
    }
  }
  return (
    <button
      type="button"
      data-minimal-theme={minimal || undefined}
      className="cg-theme-toggle"
      aria-label={
        "Switch to " + (theme === "dark" ? "light" : "dark") + " mode"
      }
      title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggle}
    >
      <span className="cg-theme-glyph">
        {theme === "dark" ? (
          <Sun size={20} strokeWidth={1.75} />
        ) : (
          <Moon size={20} strokeWidth={1.75} />
        )}
      </span>
    </button>
  );
}
