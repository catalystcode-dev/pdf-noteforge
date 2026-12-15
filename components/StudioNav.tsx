"use client";

import { BookOpen, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./StudioNav.module.css";
import { ThemeButton } from "./ThemeButton";
import { cx } from "./ui";

const LINKS = [
  { href: "/", label: "PDFs", icon: BookOpen },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function StudioNav() {
  const path = usePathname();
  return (
    <nav className={styles.nav} aria-label="PDF Noteforge">
      <Link href="/" className={styles.brand}>
        PDF <span>Noteforge</span>
      </Link>
      <ul className={styles.links}>
        {LINKS.map(({ href, label, icon: Icon }) => {
          const current = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <li key={href}>
              <Link href={href} className={cx(styles.link, current && styles.current)} aria-current={current ? "page" : undefined}>
                <Icon size={17} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className={styles.foot}>
        <ThemeButton />
        <p>Runs only on this computer.</p>
      </div>
    </nav>
  );
}
