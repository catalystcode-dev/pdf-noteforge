import { CircleAlert, CircleCheck, Info, LoaderCircle } from "lucide-react";
import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import styles from "./ui.module.css";

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

type Look = "plain" | "primary" | "quiet" | "danger";
type Shape = { look?: Look; small?: boolean; iconOnly?: boolean };

const classOf = ({ look = "plain", small, iconOnly }: Shape, extra?: string) =>
  cx(
    styles.button,
    look === "primary" && styles.primary,
    (look === "quiet" || look === "danger") && styles.quiet,
    look === "danger" && styles.danger,
    small && styles.small,
    iconOnly && styles.icon,
    extra,
  );

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & Shape & { busy?: boolean };

export function Button({ look, small, iconOnly, busy, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={classOf({ look, small, iconOnly }, className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export function ButtonLink({ look, small, iconOnly, className, ...rest }: ComponentProps<typeof Link> & Shape) {
  return <Link className={classOf({ look, small, iconOnly }, className)} {...rest} />;
}

export const Spinner = ({ size = 15 }: { size?: number }) => (
  <LoaderCircle size={size} className={styles.spinner} aria-hidden />
);

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className={styles.field}>
      <span className={styles.label}>{label}</span>
      {children}
      {hint && <span className={styles.hint}>{hint}</span>}
    </label>
  );
}

export const inputClass = styles.input!;
export const hintClass = styles.hint!;

export function Notice({ tone = "info", children }: { tone?: "info" | "problem" | "good"; children: ReactNode }) {
  const Icon = tone === "problem" ? CircleAlert : tone === "good" ? CircleCheck : Info;
  return (
    <div
      className={cx(styles.notice, tone === "problem" && styles.problem, tone === "good" && styles.good)}
      role={tone === "problem" ? "alert" : "status"}
    >
      <Icon size={17} aria-hidden />
      <div className={styles.noticeBody}>{children}</div>
    </div>
  );
}
