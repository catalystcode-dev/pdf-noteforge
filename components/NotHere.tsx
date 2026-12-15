import { ButtonLink } from "./ui";

/** For an old or wrong address, such as the one of a deleted PDF. */
export function NotHere() {
  return (
    <div style={{ display: "grid", gap: 14, justifyItems: "start", maxWidth: 520, margin: "12vh auto 0", padding: 24 }}>
      <h1>This page isn&apos;t here</h1>
      <p>The address is wrong, or the PDF was deleted.</p>
      <ButtonLink look="primary" href="/">
        Your PDFs
      </ButtonLink>
    </div>
  );
}
