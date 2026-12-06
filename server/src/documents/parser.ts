import path from "node:path";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { AppError } from "../errors.js";

export const ALLOWED_EXTENSIONS = new Set([".txt", ".md", ".markdown", ".csv", ".json", ".pdf", ".docx"]);

export interface UploadedFileLike {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export function validateUpload(file: UploadedFileLike, maxMb: number): void {
  if (file.size > maxMb * 1024 * 1024) {
    throw new AppError(413, "FILE_TOO_LARGE", `El archivo supera el límite de ${maxMb} MB.`);
  }
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new AppError(
      415,
      "UNSUPPORTED_FILE",
      `Formato no soportado (${ext || "sin extensión"}). Formatos permitidos: ${[...ALLOWED_EXTENSIONS].join(", ")}.`,
    );
  }
}

function decodeText(buffer: Buffer): string {
  const text = buffer.toString("utf8").replace(/^\uFEFF/, "").replace(/\u0000/g, "");
  const printable = text.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\uFFFF]/g, "").length;
  if (text.length > 0 && printable / text.length < 0.85) {
    throw new AppError(415, "BINARY_FILE", "El archivo parece binario o tiene una codificación no soportada. Usa texto UTF-8.");
  }
  return text;
}

export async function extractDocumentText(file: UploadedFileLike): Promise<string> {
  const ext = path.extname(file.originalname).toLowerCase();
  try {
    if (ext === ".pdf") {
      const pdf = await getDocumentProxy(new Uint8Array(file.buffer));
      const { text } = await extractText(pdf, { mergePages: true });
      return normalizeText(text);
    }
    if (ext === ".docx") {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      return normalizeText(result.value);
    }
    return normalizeText(decodeText(file.buffer));
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(422, "EXTRACTION_FAILED", "No se pudo extraer texto del documento.", error instanceof Error ? error.message : undefined);
  }
}

export function normalizeText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Divide el texto en fragmentos con solapamiento para indexación y RAG.
 */
export function chunkText(text: string, size = 1400, overlap = 200): string[] {
  const clean = normalizeText(text);
  if (!clean) return [];
  const paragraphs = clean.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = "";

  const push = () => {
    if (current.trim().length > 0) chunks.push(current.trim());
    current = "";
  };

  for (const paragraph of paragraphs) {
    if (paragraph.length > size) {
      push();
      let start = 0;
      while (start < paragraph.length) {
        const end = Math.min(start + size, paragraph.length);
        chunks.push(paragraph.slice(start, end).trim());
        if (end === paragraph.length) break;
        start = end - overlap;
      }
      continue;
    }
    if ((current + "\n\n" + paragraph).length > size) push();
    current = current ? `${current}\n\n${paragraph}` : paragraph;
  }
  push();
  return chunks.filter((c) => c.length > 0);
}

function terms(text: string): string[] {
  return [...new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((t) => t.length > 2),
  )];
}

/**
 * Selecciona los fragmentos más relevantes de un documento para una pregunta,
 * sin dependencias externas: puntuación por coincidencia de términos.
 */
export function selectRelevantChunks(text: string, question: string, maxChars: number): string {
  const chunks = chunkText(text, 1200, 150);
  if (chunks.length === 0) return "";
  const queryTerms = terms(question);
  if (queryTerms.length === 0) return chunks.join("\n\n").slice(0, maxChars);

  const scored = chunks.map((chunk, index) => {
    const lower = chunk.toLowerCase();
    let score = 0;
    for (const term of queryTerms) {
      if (lower.includes(term)) score += 1;
    }
    return { chunk, index, score };
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  const selected: string[] = [];
  let used = 0;
  for (const item of scored) {
    if (used + item.chunk.length > maxChars) continue;
    selected.push(item.chunk);
    used += item.chunk.length;
    if (used >= maxChars * 0.9) break;
  }
  if (selected.length === 0) return chunks[0].slice(0, maxChars);
  return selected.join("\n\n---\n\n");
}
