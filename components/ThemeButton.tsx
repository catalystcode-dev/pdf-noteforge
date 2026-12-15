"use client";

import { Moon, Sun } from "lucide-react";
import { chooseTheme, isDark } from "./theme";
import { Button } from "./ui";

/** Turns the app dark or light. Both faces are always there and `base.css` shows the right one, so it never flickers. */
export function ThemeButton({ iconOnly }: { iconOnly?: boolean }) {
  return (
    <Button
      small
      look="quiet"
      iconOnly={iconOnly}
      aria-label={iconOnly ? "Light or dark" : undefined}
      title={iconOnly ? "Light or dark" : undefined}
      onClick={() => chooseTheme(isDark() ? "light" : "dark")}
    >
      <Moon size={15} className="when-light" aria-hidden />
      <Sun size={15} className="when-dark" aria-hidden />
      {!iconOnly && (
        <>
          <span className="when-light">Dark mode</span>
          <span className="when-dark">Light mode</span>
        </>
      )}
    </Button>
  );
}
