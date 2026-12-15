import { addDocument, listDocuments, MAX_PDF_BYTES } from "@/lib/documents.ts";
import { UserError } from "@/lib/errors.ts";
import { api } from "@/lib/guard.ts";

export const GET = api(() => Response.json({ documents: listDocuments() }));

export const POST = api(async (request) => {
  if (!request.body) throw new UserError("Choose a PDF file first.");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_PDF_BYTES) {
    throw new UserError("This PDF is larger than 200 MB, which is the limit.", 413);
  }
  const name = decodeName(request.headers.get("x-file-name"));
  const { document, existing } = await addDocument(request.body, name);
  return Response.json({ document, existing }, { status: existing ? 200 : 201 });
});

function decodeName(header: string | null): string {
  try {
    const name = decodeURIComponent(header ?? "").replace(/[\u0000-\u001f/\\]/g, " ").trim();
    return name.slice(0, 200) || "document.pdf";
  } catch {
    return "document.pdf";
  }
}
