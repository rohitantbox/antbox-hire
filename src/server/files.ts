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

/**
 * The browser says what type a file is; the bytes say what it really is. A PDF starts with "%PDF-", a .docx is a zip
 * ("PK\x03\x04"). Anything else is refused, whatever its name or claimed type.
 */
export async function cvContentProblem(file: File | null): Promise<string | null> {
  if (!file || file.size === 0) return null;
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const ascii = String.fromCharCode(...head);
  if (file.type === "application/pdf" && ascii === "%PDF-") return null;
  if (CV_TYPES[file.type] === "docx" && head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04) return null;
  return "That file isn't a real PDF or Word document.";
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
