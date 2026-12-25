"use client";

import { FileUp, Highlighter, MessageSquareText, NotebookPen, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent } from "react";
import { messageOf, request } from "@/components/client";
import { count, day, fileSize } from "@/components/format";
import { Button, cx, Notice } from "@/components/ui";
import type { DocumentInfo, DocumentSummary } from "@/lib/documents.ts";
import styles from "./Library.module.css";

/** All PDFs, and the place to add one. */
export function Library({ documents }: { documents: DocumentSummary[] }) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function upload(files: FileList | null) {
    const file = files?.[0];
    if (!file || uploading) return;
    setProblem(null);
    setUploading(file.name);
    try {
      const { document } = await request<{ document: DocumentInfo }>("/api/documents", {
        method: "POST",
        body: file,
        headers: { "content-type": "application/pdf", "x-file-name": encodeURIComponent(file.name) },
      });
      // The reader is a page of its own, with its own layout.
      window.location.assign(`/read/${document.id}`);
    } catch (error) {
      setProblem(messageOf(error));
      setUploading(null);
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    void upload(event.dataTransfer.files);
  }

  return (
    <>
      <header className={styles.header}>
        <h1>Your PDFs</h1>
        <p className={styles.lead}>Open a PDF to read it, mark it, take notes and ask AI about it.</p>
      </header>

      <div
        className={cx(styles.drop, over && styles.over)}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <FileUp size={22} aria-hidden />
        <p>{uploading ? <>Reading “{uploading}”…</> : "Drop a PDF here"}</p>
        <Button look="primary" busy={uploading !== null} onClick={() => picker.current?.click()}>
          Choose a PDF
        </Button>
        <input
          ref={picker}
          type="file"
          accept="application/pdf,.pdf"
          className="visually-hidden"
          aria-label="PDF file"
          tabIndex={-1}
          onChange={(event) => {
            void upload(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {problem && <Notice tone="problem">{problem}</Notice>}

      {documents.length > 0 && (
        <ul className={styles.grid}>
          {documents.map((document) => (
            <DocumentCard key={document.id} document={document} onChanged={() => router.refresh()} onProblem={setProblem} />
          ))}
        </ul>
      )}
    </>
  );
}

type CardProps = { document: DocumentSummary; onChanged: () => void; onProblem: (message: string | null) => void };

function DocumentCard({ document, onChanged, onProblem }: CardProps) {
  const [mode, setMode] = useState<"show" | "rename" | "delete">("show");
  const [busy, setBusy] = useState(false);

  async function change(init: RequestInit & { json?: unknown }) {
    setBusy(true);
    onProblem(null);
    try {
      await request(`/api/documents/${document.id}`, init);
      setMode("show");
      onChanged();
    } catch (error) {
      onProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={styles.card}>
      <a href={`/read/${document.id}`} className={styles.cover} tabIndex={-1} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element -- a local picture, already small */}
        <img src={`/api/documents/${document.id}/cover`} alt="" loading="lazy" />
      </a>
      <div className={styles.about}>
        {mode === "rename" ? (
          <form
            className={styles.rename}
            onSubmit={(event) => {
              event.preventDefault();
              const title = String(new FormData(event.currentTarget).get("title") ?? "");
              void change({ method: "PATCH", json: { title } });
            }}
          >
            <input name="title" defaultValue={document.title} aria-label="Title" autoFocus maxLength={200} />
            <div className={styles.actions}>
              <Button small look="primary" type="submit" busy={busy}>
                Save
              </Button>
              <Button small look="quiet" onClick={() => setMode("show")}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <a href={`/read/${document.id}`} className={styles.title}>
            {document.title}
          </a>
        )}

        {mode === "show" && (
          <>
            <p className={styles.facts}>
              {count(document.pageCount, "page")} · {fileSize(document.size)} · opened {day(document.openedAt)}
            </p>
            <ul className={styles.work}>
              {document.highlights > 0 && (
                <li>
                  <Highlighter size={13} aria-hidden /> {count(document.highlights, "highlight")}
                </li>
              )}
              {document.hasNotes && (
                <li>
                  <NotebookPen size={13} aria-hidden /> Notes
                </li>
              )}
              {document.chats > 0 && (
                <li>
                  <MessageSquareText size={13} aria-hidden /> {count(document.chats, "chat")}
                </li>
              )}
            </ul>
            <div className={styles.actions}>
              <Button small iconOnly look="quiet" aria-label={`Rename ${document.title}`} title="Rename" onClick={() => setMode("rename")}>
                <Pencil size={14} aria-hidden />
              </Button>
              <Button small iconOnly look="danger" aria-label={`Delete ${document.title}`} title="Delete" onClick={() => setMode("delete")}>
                <Trash2 size={14} aria-hidden />
              </Button>
            </div>
          </>
        )}

        {mode === "delete" && (
          <div className={styles.confirm}>
            <p>Delete this PDF with its highlights, notes, explanations and chats?</p>
            <div className={styles.actions}>
              <Button small look="danger" busy={busy} onClick={() => void change({ method: "DELETE" })}>
                Delete
              </Button>
              <Button small look="quiet" onClick={() => setMode("show")}>
                Keep it
              </Button>
            </div>
          </div>
        )}
      </div>
    </li>
  );
}
