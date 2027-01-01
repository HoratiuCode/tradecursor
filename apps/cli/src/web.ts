import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function repoRoot() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, "../../..");
}

function openBrowser(url: string) {
  const platform = process.platform;
  const command = platform === "darwin" ? "open" : platform === "win32" ? "cmd" : "xdg-open";
  const args = platform === "win32" ? ["/c", "start", "", url] : [url];
  spawn(command, args, { stdio: "ignore", detached: true }).unref();
}

async function waitFor(url: string, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // still booting
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Web UI did not start at ${url}`);
}

export async function launchWeb(options: { port?: number; open?: boolean } = {}) {
  const port = options.port ?? 3000;
  const root = repoRoot();
  const webDir = path.join(root, "apps/web");
  if (!existsSync(webDir)) {
    throw new Error("Could not find apps/web. Run this command from the tradecursor repo.");
  }

  const url = `http://127.0.0.1:${port}`;
  const child = spawn("npm", ["run", "dev", "-w", "@tradecursor/web", "--", "--port", String(port), "--hostname", "127.0.0.1"], {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  });

  const shutdown = () => {
    child.kill("SIGTERM");
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await waitFor(url);
  if (options.open !== false) openBrowser(url);
  console.log(`tradecursor web  ${url}`);
  console.log("Paper trading only. Not financial advice.");

  await new Promise<void>((resolve, reject) => {
    child.on("exit", (code) => {
      if (code && code !== 0) reject(new Error(`Web UI exited with code ${code}`));
      else resolve();
    });
  });
}
