import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StudioNav } from "@/components/StudioNav";
import { ThemeScript } from "@/components/ThemeScript";
import "../base.css";
import { heading } from "../fonts";
import styles from "./studio.module.css";

export const metadata: Metadata = {
  title: { default: "PDF Noteforge", template: "%s · PDF Noteforge" },
  description: "Read PDFs, take notes and ask AI. Runs only on this computer.",
};

export default function StudioLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={heading.variable} suppressHydrationWarning>
      <body>
        <ThemeScript />
        <div className={styles.shell}>
          <StudioNav />
          <main className={styles.main}>{children}</main>
        </div>
      </body>
    </html>
  );
}
