import blessed from "@blessed/neo-blessed";
import {
  buyPaper,
  emptyBook,
  formatAge,
  formatCompactUsd,
  formatPct,
  formatUsd,
  listProviders,
  providerStatus,
  setRuntimeProvider,
  type ProviderId,
  markToMarket,
  runAgents,
  type LeaderboardWindow,
  type RadarTrade,
  avatarInitials,
  searchSolanaTokens,
  sellPaper,
  shortenAddress,
  type AgentId,
  type PaperBook,
  type SearchHit,
  type Timeframe,
} from "@tradecursor/core";
import { renderCandleChart, renderPriceScale } from "./chart";
import { readPaperBook, writePaperBook } from "./paper-store";
import { loadSession, resolveMint, type Session } from "./session";
import { localSocial, localTraderId } from "./social-local";
import { launchWeb } from "./web";

const TIMEFRAMES: Timeframe[] = ["5m", "15m", "1h", "4h", "1d"];
const EXAMPLES: SearchHit[] = [
  {
    mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    name: "Bonk",
    symbol: "BONK",
    pairAddress: "",
    dexId: "",
    priceUsd: null,
    liquidityUsd: null,
    volume24h: null,
  },
  {
    mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
    name: "dogwifhat",
    symbol: "WIF",
    pairAddress: "",
    dexId: "",
    priceUsd: null,
    liquidityUsd: null,
    volume24h: null,
  },
  {
    mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    name: "Jupiter",
    symbol: "JUP",
    pairAddress: "",
    dexId: "",
    priceUsd: null,
    liquidityUsd: null,
    volume24h: null,
  },
];

const AGENT_PROMPTS: Record<AgentId | "all", string> = {
  all: "Analyze this token",
  safety: "Is this token safe?",
  market: "Summarize the tape",
  strategy: "Give me a paper-trade plan",
};

type ChatLine = { role: "you" | "ai" | "sys"; text: string };
type PaneId = "tokens" | "chart" | "agents";

type Props = {
  initialQuery?: string;
  llmConfigured: boolean;
};

export async function renderTui(props: Props) {
  const screen = blessed.screen({
    smartCSR: true,
    mouse: true,
    fullUnicode: true,
    title: "tradecursor",
    dockBorders: true,
    style: { bg: "black", fg: "white" },
  });

  let session: Session | null = null;
  let timeframe: Timeframe = "15m";
  let book: PaperBook = readPaperBook();
  let hits: SearchHit[] = EXAMPLES;
  let chat: ChatLine[] = [
    {
      role: "sys",
      text: props.llmConfigured
        ? "Click an agent or type a question. Orchestrator routes to Safety, Market, Strategy."
        : "LLM key needed. Chart and safety facts still work. Set OPENAI_API_KEY.",
    },
  ];
  let status = "Click a token, or type a mint / ticker.";
  let focused: PaneId = "tokens";
  let selectedAgent: AgentId | "all" = "all";
  let tokenWidth = 24;
  let agentWidth = 38;
  let chartOffset = 0;
  const prices: Record<string, number> = {};

  const social = localSocial();
  const traderId = localTraderId();
  let boardWindow: LeaderboardWindow = "all";
  let radarTrades: RadarTrade[] = [];

  const boardBox = blessed.list({
    parent: screen,
    top: "center",
    left: "center",
    width: 72,
    height: 16,
    border: "line",
    label: " paper leaderboard · demo rows are examples ",
    hidden: true,
    mouse: true,
    keys: true,
    style: {
      bg: "black",
      fg: "white",
      border: { fg: "cyan" },
      selected: { bg: "cyan", fg: "black" },
    },
  });

  const radarBox = blessed.list({
    parent: screen,
    top: "center",
    left: "center",
    width: 78,
    height: 18,
    border: "line",
    label: " radar · paper only · not a signal · click to copy ",
    hidden: true,
    mouse: true,
    keys: true,
    style: {
      bg: "black",
      fg: "white",
      border: { fg: "magenta" },
      selected: { bg: "magenta", fg: "black" },
    },
  });

  const connectBox = blessed.list({
    parent: screen,
    top: "center",
    left: "center",
    width: 64,
    height: 14,
    border: "line",
    label: " connect · AI provider ",
    hidden: true,
    mouse: true,
    keys: true,
    style: {
      bg: "black",
      fg: "white",
      border: { fg: "cyan" },
      selected: { bg: "cyan", fg: "black" },
      item: { fg: "white", bg: "black" },
    },
  });

  const header = blessed.box({
    parent: screen,
    top: 0,
    left: 0,
    height: 2,
    width: "100%",
    tags: true,
    mouse: false,
    style: { fg: "white", bg: "black" },
  });

  const tokens = blessed.box({
    parent: screen,
    top: 2,
    left: 0,
    width: tokenWidth,
    bottom: 6,
    border: "line",
    label: " tokens ",
    mouse: true,
    clickable: true,
    keys: true,
    style: { border: { fg: "cyan" }, bg: "black", fg: "white" },
  });

  const searchBtn = blessed.button({
    parent: tokens,
    top: 0,
    left: 1,
    height: 1,
    width: 10,
    mouse: true,
    clickable: true,
    content: " Search ",
    style: { fg: "black", bg: "cyan", hover: { bg: "white" } },
  });

  const tokenList = blessed.list({
    parent: tokens,
    top: 1,
    left: 0,
    right: 0,
    bottom: 0,
    mouse: true,
    keys: true,
    vi: true,
    scrollable: true,
    alwaysScroll: true,
    scrollbar: { ch: " ", style: { bg: "cyan" } },
    style: {
      bg: "black",
      fg: "white",
      selected: { bg: "cyan", fg: "black" },
      item: { fg: "white", bg: "black" },
    },
  });

  const chartPane = blessed.box({
    parent: screen,
    top: 2,
    left: tokenWidth,
    right: agentWidth,
    bottom: 6,
    border: "line",
    label: " chart ",
    mouse: true,
    clickable: true,
    scrollable: true,
    alwaysScroll: true,
    keys: true,
    style: { border: { fg: "gray" }, bg: "black", fg: "white" },
  });

  const tfButtons = TIMEFRAMES.map((tf, index) =>
    blessed.button({
      parent: chartPane,
      top: 0,
      left: 1 + index * 6,
      height: 1,
      width: 5,
      mouse: true,
      clickable: true,
      content: ` ${tf} `,
      style: { fg: "white", bg: "black", hover: { bg: "cyan", fg: "black" } },
    }),
  );

  const statsLine = blessed.box({
    parent: chartPane,
    top: 1,
    left: 1,
    right: 1,
    height: 2,
    tags: true,
    mouse: true,
    style: { fg: "white", bg: "black" },
  });

  const chartView = blessed.box({
    parent: chartPane,
    top: 3,
    left: 1,
    right: 1,
    bottom: 3,
    tags: false,
    mouse: true,
    scrollable: true,
    alwaysScroll: true,
    style: { fg: "green", bg: "black" },
  });

  const paperBar = blessed.box({
    parent: chartPane,
    bottom: 0,
    left: 1,
    right: 1,
    height: 3,
    tags: true,
    mouse: true,
    style: { fg: "white", bg: "black" },
  });

  const buyBtn = blessed.button({
    parent: paperBar,
    top: 1,
    left: 0,
    height: 1,
    width: 12,
    mouse: true,
    clickable: true,
    content: " Paper buy ",
    style: { fg: "black", bg: "green", hover: { bg: "white" } },
  });

  const sellBtn = blessed.button({
    parent: paperBar,
    top: 1,
    left: 13,
    height: 1,
    width: 13,
    mouse: true,
    clickable: true,
    content: " Paper sell ",
    style: { fg: "black", bg: "red", hover: { bg: "white" } },
  });

  const resetBtn = blessed.button({
    parent: paperBar,
    top: 1,
    left: 27,
    height: 1,
    width: 9,
    mouse: true,
    clickable: true,
    content: " Reset ",
    style: { fg: "white", bg: "blue", hover: { bg: "white", fg: "black" } },
  });

  const boardBtn = blessed.button({
    parent: paperBar,
    top: 1,
    left: 37,
    height: 1,
    width: 9,
    mouse: true,
    clickable: true,
    content: " Board ",
    style: { fg: "black", bg: "cyan", hover: { bg: "white" } },
  });

  const radarBtn = blessed.button({
    parent: paperBar,
    top: 1,
    left: 47,
    height: 1,
    width: 9,
    mouse: true,
    clickable: true,
    content: " Radar ",
    style: { fg: "black", bg: "magenta", hover: { bg: "white" } },
  });

  const agents = blessed.box({
    parent: screen,
    top: 2,
    right: 0,
    width: agentWidth,
    bottom: 6,
    border: "line",
    label: " agents ",
    mouse: true,
    clickable: true,
    style: { border: { fg: "gray" }, bg: "black", fg: "white" },
  });

  const agentButtons = (["all", "safety", "market", "strategy"] as const).map((id, index) =>
    blessed.button({
      parent: agents,
      top: index < 2 ? 0 : 1,
      left: 1 + (index % 2) * 12,
      height: 1,
      width: 11,
      mouse: true,
      clickable: true,
      content: ` ${id} `,
      style: { fg: "white", bg: "black", hover: { bg: "cyan", fg: "black" } },
    }),
  );

  const connectBtn = blessed.button({
    parent: agents,
    top: 2,
    left: 1,
    height: 1,
    width: 12,
    mouse: true,
    clickable: true,
    content: " Connect ",
    style: { fg: "black", bg: "cyan", hover: { bg: "white" } },
  });

  const safetyBox = blessed.box({
    parent: agents,
    top: 3,
    left: 1,
    right: 1,
    height: 6,
    tags: true,
    mouse: true,
    scrollable: true,
    style: { fg: "white", bg: "black" },
  });

  const chatBox = blessed.box({
    parent: agents,
    top: 9,
    left: 1,
    right: 1,
    bottom: 0,
    tags: true,
    mouse: true,
    keys: true,
    scrollable: true,
    alwaysScroll: true,
    scrollbar: { ch: " ", style: { bg: "magenta" } },
    style: { fg: "white", bg: "black" },
  });

  const splitLeft = blessed.box({
    parent: screen,
    top: 2,
    left: tokenWidth - 1,
    width: 1,
    bottom: 6,
    mouse: true,
    clickable: true,
    draggable: true,
    style: { bg: "cyan" },
  });

  const splitRight = blessed.box({
    parent: screen,
    top: 2,
    right: agentWidth - 1,
    width: 1,
    bottom: 6,
    mouse: true,
    clickable: true,
    draggable: true,
    style: { bg: "magenta" },
  });

  const prompt = blessed.textbox({
    parent: screen,
    bottom: 3,
    left: 0,
    height: 3,
    width: "100%",
    border: "line",
    label: " ask / command ",
    mouse: true,
    keys: true,
    inputOnFocus: true,
    style: { border: { fg: "cyan" }, bg: "black", fg: "white" },
  });

  const footer = blessed.box({
    parent: screen,
    bottom: 0,
    left: 0,
    height: 3,
    width: "100%",
    tags: true,
    mouse: true,
    style: { fg: "gray", bg: "black" },
  });

  function setFocus(pane: PaneId) {
    focused = pane;
    tokens.style.border.fg = pane === "tokens" ? "cyan" : "gray";
    chartPane.style.border.fg = pane === "chart" ? "cyan" : "gray";
    agents.style.border.fg = pane === "agents" ? "cyan" : "gray";
    screen.render();
  }

  function layout() {
    const width = Number(screen.width);
    tokenWidth = Math.max(18, Math.min(tokenWidth, width - 50));
    agentWidth = Math.max(28, Math.min(agentWidth, width - tokenWidth - 30));
    tokens.width = tokenWidth;
    chartPane.left = tokenWidth;
    chartPane.right = agentWidth;
    agents.width = agentWidth;
    splitLeft.left = tokenWidth - 1;
    splitRight.right = agentWidth - 1;
    screen.render();
  }

  function renderTokens() {
    tokenList.setItems(
      hits.map((hit) => `${hit.symbol.padEnd(6, " ")} ${shortenAddress(hit.mint, 3)}`),
    );
  }

  function visibleCandles() {
    if (!session) return [];
    const candles = session.candles;
    const end = Math.max(8, candles.length - chartOffset);
    const start = Math.max(0, end - 80);
    return candles.slice(start, end);
  }

  function renderChart() {
    if (!session) {
      statsLine.setContent("{gray-fg}Open a token from the list.{/}");
      chartView.setContent("Click BONK, WIF, or JUP.\nWheel over this pane to pan history.");
      paperBar.setContent("{gray-fg}Paper book idle{/}");
      return;
    }
    const pair = session.snapshot.pair;
    const change = pair.priceChange.h24;
    statsLine.setContent(
      `{bold}${formatUsd(pair.priceUsd)}{/}  ${change != null && change < 0 ? "{red-fg}" : "{green-fg}"}${formatPct(change)}{/}  mcap ${formatCompactUsd(pair.marketCap)}  liq ${formatCompactUsd(pair.liquidityUsd)}  vol ${formatCompactUsd(pair.volume.h24)}  age ${formatAge(pair.pairCreatedAt)}\nfdv ${formatCompactUsd(pair.fdv)}  txns ${(pair.txns.h24?.buys ?? 0) + (pair.txns.h24?.sells ?? 0)}  ${session.snapshot.pair.dexId}  ${timeframe}  ${session.candles.length} bars · ${session.candleSource}`,
    );
    const width = Math.max(16, Number(chartView.width) - 12);
    const height = Math.max(6, Number(chartView.height));
    const candles = visibleCandles();
    const rows = renderCandleChart(candles, { width, height });
    const scale = renderPriceScale(candles, height);
    chartView.setContent(rows.map((row, i) => `${(scale[i] ?? "").padStart(10, " ")} │${row}`).join("\n"));
    if (pair.priceUsd != null) prices[session.snapshot.mint] = pair.priceUsd;
    const marks = markToMarket(book, prices);
    const position = book.positions.find((item) => item.mint === session!.snapshot.mint);
    paperBar.setContent(
      `cash ${formatUsd(marks.cashUsd)}  equity ${formatUsd(marks.equity)}  uPnL ${formatUsd(marks.unrealized)}${
        position ? `  ${position.symbol} ${position.qty.toPrecision(5)}` : ""
      }`,
    );
    tfButtons.forEach((button, index) => {
      button.style.bg = TIMEFRAMES[index] === timeframe ? "cyan" : "black";
      button.style.fg = TIMEFRAMES[index] === timeframe ? "black" : "white";
    });
  }

  function renderAgents() {
    agentButtons.forEach((button, index) => {
      const id = (["all", "safety", "market", "strategy"] as const)[index];
      button.style.bg = selectedAgent === id ? "cyan" : "black";
      button.style.fg = selectedAgent === id ? "black" : "white";
    });
    if (!session) {
      safetyBox.setContent("{gray-fg}Safety facts appear after a token loads.{/}");
    } else {
      safetyBox.setContent(
        session.safety.flags
          .slice(0, 4)
          .map((flag) => {
            const color = flag.level === "danger" ? "red" : flag.level === "warn" ? "yellow" : "green";
            return `{${color}-fg}${flag.level}{/} ${flag.title}`;
          })
          .join("\n"),
      );
    }
    chatBox.setContent(
      chat
        .map((line) => `{gray-fg}${line.role}{/} ${line.text.replace(/[{}]/g, "")}`)
        .join("\n\n"),
    );
    chatBox.setScrollPerc(100);
  }

  function providerLines() {
    const status = providerStatus();
    return [
      `active: ${status.active ?? "none"}  requested: ${status.requested}`,
      ...listProviders().map((provider) => {
        const badge =
          status.active === provider.id
            ? "connected"
            : provider.available
              ? "detected"
              : provider.id === "openai" || provider.id === "anthropic"
                ? "needs key"
                : "not available";
        const mark =
          provider.id === "claude-cli"
            ? "Claude"
            : provider.id === "codex-cli"
              ? "Codex"
              : provider.id === "anthropic"
                ? "Anthropic"
                : "OpenAI";
        return `${provider.available ? "●" : "○"} ${mark}  ${provider.label}  [${badge}]`;
      }),
      "MCP: tradecursor mcp   web: /api/mcp",
      "Paper only. No wallet, no real transactions.",
    ];
  }

  function openConnect() {
    try {
      connectBox.setItems(providerLines());
      connectBox.hidden = false;
      connectBox.show();
      if (typeof connectBox.setFront === "function") connectBox.setFront();
      connectBox.focus();
      status = "Connect panel open. Click a provider or press Escape.";
      screen.render();
    } catch (error) {
      status = error instanceof Error ? error.message : "Could not open Connect panel";
      paint();
    }
  }

  function renderChrome() {
    const providers = providerStatus();
    const llm = providers.configured ? providers.active ?? "LLM ready" : "key needed";
    header.setContent(
      `{cyan-fg}{bold}tradecursor{/}  ${
        session
          ? `${session.snapshot.symbol} ${session.snapshot.name} {gray-fg}${shortenAddress(session.snapshot.mint, 4)}{/}`
          : "{gray-fg}no token open{/}"
      }\n{gray-fg}Solana · paper only · ${llm} · mouse-first · neo-blessed{/}`,
    );
    footer.setContent(
      `{gray-fg}${status}\nNot financial advice. Memecoins are extremely risky. Paper trading only — no wallet, no real orders, no private keys.{/}`,
    );
  }

  function paint() {
    renderTokens();
    renderChart();
    renderAgents();
    renderChrome();
    screen.render();
  }

  async function refreshPositionPrices() {
    const { loadTokenSnapshot } = await import("@tradecursor/core");
    await Promise.all(
      book.positions.map(async (position) => {
        if (prices[position.mint] != null) return;
        try {
          const snap = await loadTokenSnapshot(position.mint);
          if (snap?.pair.priceUsd != null) prices[position.mint] = snap.pair.priceUsd;
        } catch {
          prices[position.mint] = position.avgPrice;
        }
      }),
    );
  }

  async function openMint(mintOrQuery: string, nextTf = timeframe) {
    status = `Loading ${mintOrQuery}…`;
    paint();
    try {
      const mint = await resolveMint(mintOrQuery);
      session = await loadSession(mint, nextTf);
      timeframe = nextTf;
      chartOffset = 0;
      if (session.snapshot.pair.priceUsd != null) {
        prices[session.snapshot.mint] = session.snapshot.pair.priceUsd;
      }
      await refreshPositionPrices();
      status = `${session.snapshot.symbol} loaded · click agents or paper buttons`;
    } catch (error) {
      status = error instanceof Error ? error.message : "Load failed";
    } finally {
      paint();
    }
  }

  async function ask(question: string) {
    if (!session) {
      await openMint(question);
      return;
    }
    chat = [...chat, { role: "you", text: question }];
    status = "Routing to agents…";
    paint();
    try {
      const result = await runAgents({
        mint: session.snapshot.mint,
        question,
        timeframe,
      });
      const text = result.configured
        ? (result.answer ?? "No answer.")
        : `${result.message ?? "API key needed."}\n${result.answer ?? ""}`;
      chat = [...chat, { role: "ai", text }];
      status = result.configured ? "Agents replied" : "Key needed — live facts shown";
    } catch (error) {
      chat = [...chat, { role: "sys", text: error instanceof Error ? error.message : "Agent run failed" }];
      status = "Agent run failed";
    } finally {
      paint();
    }
  }

  async function paperBuy() {
    if (!session?.snapshot.pair.priceUsd) {
      status = "Load a token with a price first.";
      paint();
      return;
    }
    try {
      const profile = await social.ensureProfile(traderId);
      if (profile.optedIn) {
        const result = await social.executeTrade(traderId, {
          mint: session.snapshot.mint,
          side: "buy",
          usd: 250,
        });
        book = result.book;
        prices[session.snapshot.mint] = result.fill.price;
        status = `Verified paper buy $250 of ${session.snapshot.symbol} @ ${result.fill.price}`;
      } else {
        book = buyPaper(book, {
          mint: session.snapshot.mint,
          symbol: session.snapshot.symbol,
          usd: 250,
          price: session.snapshot.pair.priceUsd,
        });
        if (session.snapshot.pair.priceUsd != null) {
          prices[session.snapshot.mint] = session.snapshot.pair.priceUsd;
        }
        status = `Paper bought $250 of ${session.snapshot.symbol}`;
      }
      writePaperBook(book);
    } catch (error) {
      status = error instanceof Error ? error.message : "Paper buy failed";
    }
    paint();
  }

  async function paperSell() {
    if (!session?.snapshot.pair.priceUsd) {
      status = "Load a token with a price first.";
      paint();
      return;
    }
    const position = book.positions.find((item) => item.mint === session!.snapshot.mint);
    if (!position) {
      status = "No paper position to sell.";
      paint();
      return;
    }
    try {
      const profile = await social.ensureProfile(traderId);
      if (profile.optedIn) {
        const result = await social.executeTrade(traderId, {
          mint: session.snapshot.mint,
          side: "sell",
        });
        book = result.book;
        status = `Verified paper sell ${session.snapshot.symbol} @ ${result.fill.price}`;
      } else {
        book = sellPaper(book, {
          mint: session.snapshot.mint,
          qty: position.qty,
          price: session.snapshot.pair.priceUsd,
        });
        status = `Paper sold ${session.snapshot.symbol}`;
      }
      writePaperBook(book);
    } catch (error) {
      status = error instanceof Error ? error.message : "Paper sell failed";
    }
    paint();
  }

  async function openBoard() {
    try {
      const board = await social.leaderboard(boardWindow, "pnl");
      boardBox.setItems([
        `window ${boardWindow} · click a row to cycle 24h / 7d / all-time · Esc closes`,
        ...board.rows.map(
          (row) =>
            `${String(row.rank).padStart(2, " ")} [${avatarInitials(row.displayName)}] ${row.displayName}${row.isDemo ? " [Demo]" : ""}  ${row.pnlPct.toFixed(2)}%  win ${row.winRate == null ? "—" : `${row.winRate.toFixed(0)}%`}  n ${row.trades}`,
        ),
        "Paper only. Demo traders are examples, not real users.",
      ]);
      boardBox.hidden = false;
      boardBox.show();
      boardBox.setFront();
      boardBox.focus();
      status = "Leaderboard open. Not financial advice.";
    } catch (error) {
      status = error instanceof Error ? error.message : "Could not open leaderboard";
    }
    paint();
  }

  async function openRadar() {
    try {
      const radar = await social.radar();
      radarTrades = radar.trades;
      const bought = radar.topBought
        .slice(0, 3)
        .map((token) => `${token.symbol} $${token.buyUsd.toFixed(0)}`)
        .join(" · ");
      radarBox.setItems([
        `most bought 1h: ${bought || "none"} · click a trade to copy to paper`,
        ...radar.trades.map(
          (trade) =>
            `[${avatarInitials(trade.displayName)}] ${trade.displayName}${trade.isDemo ? " [Demo]" : ""}  ${trade.side} ${trade.symbol}  $${trade.usd.toFixed(0)}`,
        ),
        "Paper only. Radar is not a financial signal.",
      ]);
      radarBox.hidden = false;
      radarBox.show();
      radarBox.setFront();
      radarBox.focus();
      status = "Radar open. Copy uses the current market price.";
    } catch (error) {
      status = error instanceof Error ? error.message : "Could not open radar";
    }
    paint();
  }

  async function handleCommand(raw: string) {
    const line = raw.trim();
    if (!line) return;
    const [cmd, ...rest] = line.split(/\s+/);
    const arg = rest.join(" ");
    if (cmd === "quit" || cmd === "exit" || cmd === "q") {
      screen.destroy();
      return;
    }
    if (cmd === "help") {
      chat = [
        ...chat,
        {
          role: "sys",
          text: "Mouse: click tokens, timeframes, agents, Connect, Board, Radar, buy/sell, drag splitters, wheel to scroll. Keys: / search, b buy, s sell, q quit. Command: name YourName to opt in.",
        },
      ];
      paint();
      return;
    }
    if (cmd === "load" || cmd === "open") {
      await openMint(arg || line);
      return;
    }
    if (cmd === "tf" && TIMEFRAMES.includes(arg as Timeframe) && session) {
      await openMint(session.snapshot.mint, arg as Timeframe);
      return;
    }
    if (cmd === "buy") {
      paperBuy();
      return;
    }
    if (cmd === "sell") {
      paperSell();
      return;
    }
    if (cmd === "reset") {
      book = emptyBook();
      writePaperBook(book);
      status = "Paper book reset.";
      paint();
      return;
    }
    if (cmd === "connect") {
      openConnect();
      return;
    }
    if (cmd === "board") {
      await openBoard();
      return;
    }
    if (cmd === "radar") {
      await openRadar();
      return;
    }
    if (cmd === "name" && arg) {
      try {
        await social.ensureProfile(traderId);
        await social.updateProfile(traderId, { displayName: rest.join(" "), optedIn: true });
        status = `Opted in as ${rest.join(" ")}. Leaderboard fills use server market prices.`;
      } catch (error) {
        status = error instanceof Error ? error.message : "Could not opt in";
      }
      paint();
      return;
    }
    if (cmd === "provider" && arg) {
      setRuntimeProvider(arg as ProviderId);
      status = `Provider requested: ${arg}`;
      paint();
      return;
    }
    if (cmd === "web") {
      status = "Starting web IDE…";
      paint();
      void launchWeb({ open: true }).catch((error) => {
        status = error instanceof Error ? error.message : "Web launch failed";
        paint();
      });
      return;
    }
    if (cmd === "search") {
      hits = arg ? await searchSolanaTokens(arg) : EXAMPLES;
      status = hits.length ? `Search: ${hits.length} tokens` : "No matches";
      paint();
      return;
    }
    await ask(line);
  }

  tokens.on("click", () => setFocus("tokens"));
  chartPane.on("click", () => setFocus("chart"));
  agents.on("click", () => setFocus("agents"));
  chatBox.on("click", () => setFocus("agents"));
  chartView.on("click", () => setFocus("chart"));

  tokenList.on("select", (_item: unknown, index: number) => {
    const hit = hits[index];
    if (hit) void openMint(hit.mint);
  });

  searchBtn.on("press", () => {
    prompt.focus();
    prompt.setValue("search ");
    screen.render();
  });

  tfButtons.forEach((button, index) => {
    button.on("press", () => {
      if (session) void openMint(session.snapshot.mint, TIMEFRAMES[index]);
      else timeframe = TIMEFRAMES[index];
      paint();
    });
  });

  agentButtons.forEach((button, index) => {
    const id = (["all", "safety", "market", "strategy"] as const)[index];
    button.on("press", () => {
      selectedAgent = id;
      paint();
      if (session) void ask(AGENT_PROMPTS[id]);
    });
  });

  buyBtn.on("press", () => void paperBuy());
  sellBtn.on("press", () => void paperSell());
  boardBtn.on("press", () => void openBoard());
  radarBtn.on("press", () => void openRadar());
  boardBox.on("select", () => {
    boardWindow = boardWindow === "all" ? "24h" : boardWindow === "24h" ? "7d" : "all";
    void openBoard();
  });
  boardBox.key(["escape"], () => {
    boardBox.hide();
    screen.render();
  });
  radarBox.on("select", (_item: unknown, index: number) => {
    const trade = radarTrades[index - 1];
    radarBox.hide();
    if (!trade) {
      paint();
      return;
    }
    void social
      .ensureProfile(traderId)
      .then((profile) => {
        if (!profile.optedIn) throw new Error("Type name YourName to opt in before copying.");
        return social.copyTrade(traderId, trade.id);
      })
      .then((result) => {
        book = result.book;
        writePaperBook(book);
        status = `Copied ${trade.symbol} to paper @ ${result.fill.price}`;
        paint();
      })
      .catch((error: unknown) => {
        status = error instanceof Error ? error.message : "Copy failed";
        paint();
      });
  });
  radarBox.key(["escape"], () => {
    radarBox.hide();
    screen.render();
  });
  resetBtn.on("press", () => {
    book = emptyBook();
    writePaperBook(book);
    status = "Paper book reset.";
    paint();
  });

  chatBox.on("wheelup", () => {
    chatBox.scroll(-2);
    screen.render();
  });
  chatBox.on("wheeldown", () => {
    chatBox.scroll(2);
    screen.render();
  });
  tokenList.on("wheelup", () => {
    tokenList.scroll(-1);
    screen.render();
  });
  tokenList.on("wheeldown", () => {
    tokenList.scroll(1);
    screen.render();
  });
  chartView.on("wheelup", () => {
    chartOffset = Math.min((session?.candles.length ?? 0) - 8, chartOffset + 4);
    renderChart();
    screen.render();
  });
  chartView.on("wheeldown", () => {
    chartOffset = Math.max(0, chartOffset - 4);
    renderChart();
    screen.render();
  });

  splitLeft.on("drag", (data: { x: number }) => {
    tokenWidth = Math.max(18, data.x);
    layout();
    renderChart();
  });
  splitRight.on("drag", (data: { x: number }) => {
    agentWidth = Math.max(28, Number(screen.width) - data.x);
    layout();
    renderChart();
  });

  connectBtn.on("press", openConnect);
  connectBtn.on("click", openConnect);
  connectBox.on("select", (_item: unknown, index: number) => {
    const providers = listProviders();
    const chosen = providers[index - 1];
    if (chosen) {
      setRuntimeProvider(chosen.id as ProviderId);
      status = chosen.available
        ? `Provider set to ${chosen.id}`
        : `${chosen.label} is unavailable. ${chosen.detail}`;
    }
    connectBox.hide();
    paint();
  });
  connectBox.key(["escape"], () => {
    connectBox.hide();
    screen.render();
  });

  prompt.on("submit", (value: string) => {
    prompt.clearValue();
    prompt.focus();
    void handleCommand(value);
  });

  screen.key(["q", "C-c"], () => {
    if (screen.focused === prompt && prompt.getValue()) return;
    screen.destroy();
  });
  screen.key(["b"], () => {
    if (screen.focused === prompt) return;
    void paperBuy();
  });
  screen.key(["s"], () => {
    if (screen.focused === prompt) return;
    void paperSell();
  });
  screen.key(["/"], () => {
    prompt.focus();
    prompt.setValue("search ");
  });
  screen.key(["tab"], () => {
    const order: PaneId[] = ["tokens", "chart", "agents"];
    setFocus(order[(order.indexOf(focused) + 1) % order.length]);
  });
  screen.on("resize", () => {
    layout();
    paint();
  });

  screen.append(connectBox);
  screen.append(boardBox);
  screen.append(radarBox);
  layout();
  paint();
  tokenList.focus();
  void refreshPositionPrices().then(() => paint());

  if (props.initialQuery) {
    void openMint(props.initialQuery);
  }

  await new Promise<void>((resolve) => {
    screen.on("destroy", () => resolve());
  });
}
