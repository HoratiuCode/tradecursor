#!/usr/bin/env node
import { llmConfig } from "@tradecursor/core";
import { loadEnvFiles } from "./env";
import { loadSession, resolveMint } from "./session";
import { formatSnapshot } from "./snapshot";
import { launchWeb } from "./web";

function printHelp() {
  console.log(`tradecursor — Cursor for trading (Solana, paper only)

Usage:
  tradecursor                     Open the terminal IDE
  tradecursor <mint|ticker>       Open a token in the terminal IDE
  tradecursor web                 Open the browser IDE
  tradecursor <mint> --snapshot   Print stats, chart, and safety facts
  tradecursor --help

Mouse (primary):
  Click tokens, timeframe tabs, agent chips, paper buy/sell
  Wheel to scroll chat, token list, and pan the chart
  Drag the cyan/magenta splitters to resize panes

Keyboard (secondary):
  / search    b buy    s sell    tab focus    q quit
  load BONK · buy · sell · tf 1h · web · quit

Not financial advice. Memecoins are extremely risky. No wallet, no real transactions, no private keys.`);
}

async function main() {
  loadEnvFiles();
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    printHelp();
    return;
  }

  if (args[0] === "web") {
    const portFlag = args.findIndex((arg) => arg === "--port");
    const port = portFlag >= 0 ? Number(args[portFlag + 1]) : 3000;
    await launchWeb({ port, open: !args.includes("--no-open") });
    return;
  }

  const snapshotMode = args.includes("--snapshot");
  const query = args.find((arg) => !arg.startsWith("-"));

  if (snapshotMode) {
    if (!query) throw new Error("Pass a mint or ticker with --snapshot.");
    const mint = await resolveMint(query);
    const session = await loadSession(mint, "15m");
    const width = process.stdout.columns ?? 100;
    console.log(formatSnapshot(session, width));
    return;
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    if (query) {
      const mint = await resolveMint(query);
      const session = await loadSession(mint, "15m");
      console.log(formatSnapshot(session, process.stdout.columns ?? 100));
      return;
    }
    printHelp();
    console.log("\nNo TTY detected. Use --snapshot <mint> or tradecursor web.");
    return;
  }

  const { renderTui } = await import("./tui");
  await renderTui({ initialQuery: query, llmConfigured: llmConfig().configured });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
