import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ThemeScript } from "@/components/ThemeScript";
import "../base.css";
import { heading } from "../fonts";

export const metadata: Metadata = { title: { default: "PDF Noteforge", template: "%s · PDF Noteforge" } };

/**
 * The PDF reader has a root layout of its own, so going to or from it is always a full page load. That way the browser can warn before something unsaved is lost, even on
 * the Back button.
 */
export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={heading.variable} suppressHydrationWarning>
      <body>
        <ThemeScript />
        {children}
      </body>
    </html>
  );
}
