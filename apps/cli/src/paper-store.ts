import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { emptyBook, loadPaperBook, type PaperBook } from "@tradecursor/core";
import { paperStorePath } from "./env";

export function readPaperBook(): PaperBook {
  try {
    return loadPaperBook(readFileSync(paperStorePath(), "utf8"));
  } catch {
    return emptyBook();
  }
}

export function writePaperBook(book: PaperBook) {
  const file = paperStorePath();
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(book, null, 2));
}
