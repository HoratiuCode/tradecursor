# Social backend

tradecursor ships a local demo adapter today. A hosted backend can replace it later without changing the leaderboard, radar, or profile UI.

## Interface

`SocialStore` in `packages/core/src/social/types.ts` reads and writes:

- trader profiles (`id`, `displayName`, `optedIn`, `isDemo`)
- verified paper fills
- each trader's paper book

`createSocialService` owns the rules:

- A trader appears publicly only after choosing a display name and opting in.
- Demo traders are seeded with `isDemo: true` and names that start with `Demo ·`.
- Trade requests may include mint, side, USD size, or quantity. Any client `price` is discarded.
- The server calls a price oracle (DexScreener today), stores that price, source, and fetch time, then computes PnL from those stored fills.
- Web identity is an httpOnly `tc_session` cookie with a random token. The server stores only the token hash and maps it to the public trader id. A public profile id is not accepted as authorization.
- Paper-trade mutations are serialized across the full read, market-price check, update, and write so overlapping fills are not dropped.
- Each trader gets a deterministic preset avatar. The session owner can pick another preset or upload a JPEG, PNG, or WebP. Uploads are resized to 256×256, re-encoded as WebP, and stored by `SocialStore.writeAvatar`.

## Avatar storage

The local adapter writes uploaded avatars to `~/.tradecursor/avatars/<traderId>.webp`.

A future Supabase adapter should:

1. Resize and strip metadata on the server, same as the local path.
2. Upload the WebP object to a private or public Storage bucket at `avatars/<traderId>.webp`.
3. Save `avatar_kind`, `avatar_id`, and `avatar_updated_at` on `traders`.
4. Serve the object through the app, or a signed URL, without hotlinking third-party image hosts.

```sql
alter table traders
  add column avatar_id text not null default 'avatar-01',
  add column avatar_kind text not null default 'preset' check (avatar_kind in ('preset', 'upload')),
  add column avatar_updated_at timestamptz not null default now();
```

The local adapter persists to `~/.tradecursor/social.json`, or `TRADECURSOR_SOCIAL_PATH` when set. It is a single-machine demo store, not a multi-user public backend.

`supabaseSocialStore()` is a stub. It throws until a real client is wired in. It does not read credentials.

## Proposed SQL schema

```sql
create table traders (
  id text primary key,
  display_name text not null default '',
  opted_in boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  constraint display_name_when_public check (not opted_in or char_length(display_name) between 2 and 24)
);

create table paper_books (
  trader_id text primary key references traders(id),
  cash_usd numeric not null,
  updated_at timestamptz not null default now()
);

create table paper_positions (
  trader_id text not null references traders(id),
  mint text not null,
  symbol text not null,
  qty numeric not null,
  avg_price numeric not null,
  opened_at timestamptz not null,
  primary key (trader_id, mint)
);

create table trader_sessions (
  token_hash text primary key,
  trader_id text not null references traders(id),
  created_at timestamptz not null default now()
);

create table paper_fills (
  id text primary key,
  trader_id text not null references traders(id),
  mint text not null,
  symbol text not null,
  side text not null check (side in ('buy', 'sell')),
  qty numeric not null,
  price numeric not null,
  usd numeric not null,
  price_source text not null,
  price_fetched_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index paper_fills_trader_ts on paper_fills (trader_id, created_at desc);
create index paper_fills_recent_buys on paper_fills (created_at desc) where side = 'buy';
```

Enable row level security. Clients may read public opted-in profiles and fills. Clients must not insert or update `price`, `price_source`, or `price_fetched_at`. Those columns are written only by the server role.

## Server-side PnL verification

1. The browser or TUI sends `{ mint, side, usd }` or `{ mint, side, qty }`.
2. The API rejects the trade if the trader has not opted in.
3. The server fetches the current market price from DexScreener or another quote source. If the quote is missing, non-finite, or older than the allowed freshness window, the trade fails.
4. The server writes the fill with that quote. It does not trust a price from the client, localStorage, or the TUI session.
5. Cash, quantity, and average price are updated from the stored fill.
6. Leaderboard PnL % is recomputed from stored fills plus a fresh server mark. 24h and 7d windows compare current marked equity with equity at the window start, using the last verified fill price before that window as the start mark.
7. Win rate uses closed sells only: a sell wins when its verified price is above the average verified cost.
8. Copy-to-paper creates a new fill for the copier at the current server quote, not at the original trader's historical price.

Demo seed fills use `price_source = demo-seed` and stay labeled as demo data in every UI.
