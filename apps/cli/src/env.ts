import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

function applyEnvFile(filePath: string) {
  if (!existsSync(filePath)) return;
  const text = readFileSync(filePath, "utf8");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] == null || process.env[key] === "") {
      process.env[key] = value;
    }
  }
}

export function loadEnvFiles(cwd = process.cwd()) {
  applyEnvFile(path.join(cwd, ".env.local"));
  applyEnvFile(path.join(cwd, ".env"));
  applyEnvFile(path.join(os.homedir(), ".tradecursor", ".env"));
}

export function paperStorePath() {
  return path.join(os.homedir(), ".tradecursor", "paper.json");
}
