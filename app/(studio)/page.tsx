import { connection } from "next/server";
import { Library } from "@/components/home/Library";
import { listDocuments } from "@/lib/documents.ts";

export default async function HomePage() {
  await connection();
  return <Library documents={listDocuments()} />;
}
