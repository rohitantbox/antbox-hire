import "server-only";
import { randomUUID } from "node:crypto";
import { del, get, put } from "@vercel/blob";

/**
 * Candidate CVs live in Vercel Blob as private objects, never in Postgres (the shared Neon database has a 1 GB cap
 * per branch). They're served only through /cv/[id], which checks who's asking.
 */
export const CV_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};
// Vercel caps a request at 4.5 MB, and the form carries the other fields too.
export const CV_MAX_BYTES = 4 * 1024 * 1024;

export const blobConnected = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

export function cvProblem(file: File | null): string | null {
  if (!file || file.size === 0) return null;
  if (!CV_TYPES[file.type]) return "Upload the CV as a PDF or Word (.docx) file.";
  if (file.size > CV_MAX_BYTES) return "Keep the CV under 4 MB.";
  if (!blobConnected()) return "CV uploads aren't switched on yet (BLOB_READ_WRITE_TOKEN isn't set).";
  return null;
}

export async function storeCv(candidateCode: string, file: File) {
  const ext = CV_TYPES[file.type];
  const res = await put(`cv/${candidateCode}/${randomUUID()}.${ext}`, file, { access: "private", contentType: file.type, addRandomSuffix: false });
  return { key: res.pathname, name: file.name.slice(0, 160), mime: file.type, size: file.size };
}

export async function readCv(key: string) {
  const res = await get(key, { access: "private" });
  return res ? { stream: res.stream } : null;
}

export async function deleteCv(key: string | null | undefined) {
  if (!key || !blobConnected()) return;
  await del(key).catch((e) => console.error("CV delete failed", e));
}
