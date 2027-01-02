# tradecursor

**Cursor for trading.** A terminal-first research IDE for Solana tokens, with a mouse-driven TUI and a separate browser app. Live chart and stats, plus Safety / Market / Strategy agents.

This is a proof-of-work portfolio project by [@HoratiuCode](https://github.com/HoratiuCode). v1 is intentionally small: one chain, three agents, paper trading only.

## Terminal (primary)

```
tradecursor  Bonk  Bonk  DezXA…PB263
price $0.00000193   24h +2.51%   orca   15m   200 bars · jupiter
mcap $169.66M   fdv $171.34M   liq $208.7K   vol $50.6K   txns 6937   age 4y
```

Full braille-candle capture: [`docs/terminal-snapshot.txt`](docs/terminal-snapshot.txt). Reproduce it with:

```bash
npm install
npx tradecursor BONK --snapshot
```

![tradecursor terminal TUI with BONK chart, token list, and agents pane](docs/tui-screenshot.png)

### Launch the TUI

```bash
npm install
npx tradecursor
npx tradecursor BONK
npx tradecursor DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263
```

The TUI is built with **[neo-blessed](https://github.com/blessedjs/neo-blessed)** (`@blessed/neo-blessed`), which has first-class mouse support: click, hover, wheel, and drag.

**Mouse is primary**

- Click a token in the left list
- Click timeframe tabs (`5m` `15m` `1h` `4h` `1d`)
- Click agent chips (`all` `safety` `market` `strategy`)
- Click **Paper buy** / **Paper sell** / **Reset**
- Wheel over chat, the token list, or the chart
- Click a pane to focus it
- Drag the cyan / magenta splitters to resize panes

**Keyboard is secondary:** `/` search, `b` buy, `s` sell, `Tab` focus, `q` quit. The prompt also accepts `load BONK`, `search WIF`, `buy`, `sell`, `tf 1h`, `web`, `help`.

Paper state for the TUI lives in `~/.tradecursor/paper.json`.

## Web (independent)

The browser IDE is its own Next.js app. It shares `@tradecursor/core` and does **not** need the CLI.

```bash
npm install
npm run web:dev
# or
cd apps/web && npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Build and start with `cd apps/web && npm run build && npm start`.

`tradecursor web` can still launch this app, but Vercel or any Node host can deploy `apps/web` directly. See [`apps/web/README.md`](apps/web/README.md).

![tradecursor web IDE](docs/screenshot.png)

## What both modes share

- Solana only. Paste a mint or search a ticker.
- Chart + stats: price, 24h change, mcap/FDV, liquidity, volume, txns, age
- Agents: Safety (mint/freeze authority, holders, liquidity), Market (tape), Strategy (paper plans only)
- Orchestrator routes the question and combines answers
- Paper trading only. **No wallet, no transactions, no private keys.**
- Optional paper social layer: leaderboard, top-trader radar, copy-to-paper, and public profiles. Demo traders are labeled examples, not real users.

## Risk disclaimer

**Not financial advice.** Memecoins and new tokens are extremely risky and can go to zero. Agent output is research commentary from public data, not a recommendation to buy or sell. tradecursor never connects a wallet and never signs a transaction.

## AI providers

Chart and stats run with **no API keys**. Agents stay offline until a provider is available.

tradecursor auto-detects, in this order:

1. `OPENAI_API_KEY` — OpenAI-compatible API
2. `ANTHROPIC_API_KEY` — Anthropic Messages API
3. Local **Claude Code** CLI (`claude`)
4. Local **Codex** CLI (`codex`)

```bash
npx tradecursor providers
npx tradecursor --provider claude-cli BONK
npx tradecursor --provider codex-cli BONK
```

In the TUI, click **Connect** in the agents pane and pick a provider. In the web app, click **Connect** and choose a provider card. Each card shows a bundled brand icon and a status badge: connected, detected, needs key, or not available.

![tradecursor TUI Connect panel](docs/tui-connect.png)

![tradecursor web Connect panel](docs/web-connect.png)

The browser cannot spawn `claude` or `codex`. Those CLIs work in the web UI only when the Next.js server is running on the same machine, for example `npx tradecursor web`. A remote deploy such as Vercel needs an API key.

```bash
cp .env.example .env.local
# OPENAI_API_KEY=...
# ANTHROPIC_API_KEY=...
# TRADECURSOR_PROVIDER=auto
```

The CLI also reads `~/.tradecursor/.env`. Optional: `SOLANA_RPC_URL`, `BIRDEYE_API_KEY`.

## MCP

tradecursor exposes its core as a paper-only MCP server. Tools cover search, lookup, stats, candles, safety, agents, and paper positions. There are no wallet, swap, sign, or transfer tools.

### Claude Code / Codex / Cursor (stdio)

```bash
npx tradecursor mcp
```

Claude Code (`~/.claude.json` or project MCP config):

```json
{
  "mcpServers": {
    "tradecursor": {
      "command": "npx",
      "args": ["tradecursor", "mcp"]
    }
  }
}
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.tradecursor]
command = "npx"
args = ["tradecursor", "mcp"]
```

### Web (streamable HTTP)

With the web app running, point an MCP client at:

```
http://127.0.0.1:3000/api/mcp
```

The web **Connect** panel shows this endpoint, the snippets above, and a probe for an external MCP server URL.

## Paper social

The web IDE has a **Social** panel. The TUI has **Board** and **Radar** buttons, plus `name YourName` to opt in.

- Leaderboard ranks opted-in paper traders by PnL %, win rate, or trade count, with 24h, 7d, and all-time windows.
- Radar shows recent paper opens and closes from the top 20, plus tokens those traders bought in the last hour. This is not a financial signal.
- **Copy to paper** repeats a radar trade in your own paper book at the current market price.
- Public profiles live at `/traders/<id>` and include a downloadable share card for X.
- Every trader gets a generated avatar and can pick another preset or upload an image. Avatars show on the leaderboard, radar, profile, and share card.
- You stay private until you choose a display name and opt in.

PnL uses prices recorded by the server at trade time. The browser does not get to submit the fill price. Until a hosted backend exists, this runs on the local demo adapter in `SocialStore`. Demo rows are example traders so the board is not empty. See [`docs/social-backend.md`](docs/social-backend.md) for the Supabase stub, SQL schema, and verification rules.

![tradecursor web paper leaderboard](docs/web-leaderboard.png)

![tradecursor web top-trader radar](docs/web-radar.png)

## Architecture

```
packages/core     DexScreener, Jupiter/Gecko/Paprika candles, Solana RPC,
                  safety facts, paper math, social store, agent orchestrator
apps/cli          neo-blessed TUI + `tradecursor web` launcher
apps/web          Next.js IDE, deployable on its own
```

```
question → orchestrator → Safety / Market / Strategy → combined answer
                ↑
        shared core facts (price, candles, mint/freeze, holders, LP)
```

Without a key the orchestrator returns live facts and a clear “key needed” message.

## Scripts

| Command | Purpose |
| --- | --- |
| `npx tradecursor` | Terminal IDE |
| `npx tradecursor mcp` | Paper-only MCP server on stdio |
| `npx tradecursor providers` | Show detected AI providers |
| `npx tradecursor BONK --snapshot` | One-shot terminal capture |
| `npm run web:dev` | Browser IDE from the repo root |
| `cd apps/web && npm run dev` | Browser IDE from the web package |
| `cd apps/web && npm run build` | Production web build |
| `npm test` | Unit tests |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |

## Roadmap

- EVM support (Base, Ethereum)
- More agents: holders/smart money, social, unlocks
- Price and safety alerts
- Richer LP lock / burn detection
- Streaming agent traces

## License

[MIT](LICENSE)
