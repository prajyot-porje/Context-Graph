"use client";
import { Sun, Moon } from "lucide-react";
import { useThemePreference } from "@/lib/theme";
import { useAnimatedTheme } from "./theme-transition";
export function ThemeToggle({ minimal = false }: { minimal?: boolean }) {
  const { theme } = useThemePreference();
  const changeTheme = useAnimatedTheme();
  const label = `Switch to ${theme === "dark" ? "light" : "dark"} mode`;
  return (
    <button
      type="button"
      data-minimal-theme={minimal || undefined}
      className="cg-theme-toggle"
      aria-label={label}
      title={label}
      onClick={(event) =>
        changeTheme(theme === "dark" ? "light" : "dark", event.currentTarget)
      }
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
