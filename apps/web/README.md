# tradecursor web

The browser IDE. This package runs and deploys on its own. It shares `@tradecursor/core` with the terminal app, and it does not need the CLI.

```bash
# from the repo root, once
npm install

# then either
npm run web:dev

# or from this package
cd apps/web
npm run dev
npm run build
npm start
```

Open [http://localhost:3000](http://localhost:3000).

## Vercel

1. Import the GitHub repo.
2. Set **Root Directory** to `apps/web`.
3. Enable **Include source files outside of the Root Directory**.
4. Install command: `cd ../.. && npm install`
5. Build command: `npm run build`
6. Add `OPENAI_API_KEY` if you want the agents panel to call a model.

Chart and stats work without a key. Paper trading stays in the browser unless you opt in to the paper leaderboard. Opted-in fills are priced by this server. No wallet, no real transactions.

Social routes: `/api/social/leaderboard`, `/api/social/radar`, `/traders/<id>`. The local adapter writes `~/.tradecursor/social.json`. Demo traders are labeled examples.

MCP endpoint: `/api/mcp` (streamable HTTP). Claude Code and Codex CLIs can power the agents only when this server runs locally, for example via `tradecursor web`. A remote deploy needs `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`.

Not financial advice. Memecoins are extremely risky.
