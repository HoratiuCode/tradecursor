import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { emptyBook, loadPaperBook } from "./paper";
import type { PaperBook } from "./types";

export type PaperStore = {
  read: () => PaperBook;
  write: (book: PaperBook) => void;
};

export function memoryPaperStore(initial: PaperBook = emptyBook()): PaperStore {
  let book = initial;
  return {
    read: () => book,
    write: (next) => {
      book = next;
    },
  };
}

export function filePaperStore(filePath = path.join(os.homedir(), ".tradecursor", "paper.json")): PaperStore {
  return {
    read: () => {
      try {
        return loadPaperBook(readFileSync(filePath, "utf8"));
      } catch {
        return emptyBook();
      }
    },
    write: (book) => {
      mkdirSync(path.dirname(filePath), { recursive: true });
      writeFileSync(filePath, JSON.stringify(book, null, 2));
    },
  };
}
