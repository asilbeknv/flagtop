# FlagTop

Telegram Mini App for learning the flags, capitals and continents of the world's 195 countries. Uzbek and English, mobile first.

This repository is the MVP: Home, Explore Flags, Guess the Country (Multiple Choice, Word Guess, Timed Challenge), Quiz Mode, Daily Challenge, My Progress, Settings, and five achievements. Scores are calculated on the server. The browser never writes results.

## Stack

- Next.js App Router, TypeScript, Tailwind CSS
- Telegram Mini Apps (`@tma.js/sdk`)
- Supabase (PostgreSQL) with Row Level Security
- Vercel

## What you need

Create these yourself. This project does not create accounts or deploy.

1. A Telegram bot from [@BotFather](https://t.me/BotFather). Keep the bot token.
2. A [Supabase](https://supabase.com) project. Copy the project URL and the **service role** key (Settings → API).
3. A [Vercel](https://vercel.com) account, or any Node host, if you want a public URL.

Flags are SVG files in `public/flags` (from [flag-icons](https://github.com/lipis/flag-icons), MIT). The app does not call an external flag API per question.

## Local setup

Requires Node.js 22+.

```bash
cp .env.example .env.local
```

Fill in:

| Variable | Where it is used |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | Server only. Verifies Telegram `initData`. |
| `SUPABASE_URL` | Server only. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only. Never expose this to the browser. |
| `TELEGRAM_INIT_DATA_MAX_AGE` | Optional. Seconds. Default `86400`. |

Optional scoring overrides are listed in `.env.example`.

Apply the database migrations in the Supabase SQL editor, in filename order:

1. `supabase/migrations/20261228000000_schema.sql`
2. `supabase/migrations/20261228000100_seed.sql`

Or, with the [Supabase CLI](https://supabase.com/docs/guides/cli) linked to your project:

```bash
supabase db push
```

Then:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Without Telegram the app asks you to open it from the bot. For local testing, print a signed launch URL (uses the token in `.env.local`, never a production token in a shared log):

```bash
npm run dev:url -- 1001 Ali uz
```

Open the printed URL in a browser. Use a new Telegram id per test user.

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

## Deploy on Vercel

1. Push this repository and import it in Vercel. Framework preset: Next.js.
2. Set the environment variables `TELEGRAM_BOT_TOKEN`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for Production (and Preview if you use previews).
3. Deploy. Copy the HTTPS URL, for example `https://flagtop.vercel.app`.
4. Apply both SQL migrations to the Supabase project if you have not already. Vercel does not run them.

## Telegram bot setup

1. Talk to [@BotFather](https://t.me/BotFather), send `/newbot`, and save the token. Put that token in Vercel as `TELEGRAM_BOT_TOKEN`.
2. Send `/newapp` or `/setmenubutton` and set the Mini App URL to your HTTPS deployment. Telegram requires HTTPS.
3. Send `/setdomain` if BotFather asks for the Mini App domain, and use the Vercel host.
4. Open the bot in Telegram (phone and Telegram Desktop) and launch the Mini App. The first request registers the user from verified `initData`.

The server rejects requests whose `Authorization: tma <initData>` header is missing, altered, expired, or signed with another bot token.

## Data and access

| Table | Purpose |
| --- | --- |
| `countries` | 195 countries. Set `is_hidden` to true in the Supabase dashboard to remove one from the catalog and games. |
| `users` | Telegram profile, language, sound, vibration, total score. |
| `game_sessions` | In-progress games. Correct answers stay on the server. |
| `game_results` | Finished games. |
| `user_flags` | Flags the user has identified correctly. |
| `achievements`, `user_achievements` | First Victory, Flag Beginner, Geography Master, Perfect Round, World Explorer. |

RLS lets `anon` and `authenticated` read visible countries and achievements. A user JWT with a `telegram_id` claim can read only that user's rows. There are no client write policies. The Next.js server uses the service role. Game sessions have no client policies.

Daily Challenge uses the UTC date, so the set of flags changes at 00:00 UTC.

## Admin

The Supabase dashboard is enough for the MVP: hide a country, edit a name, or inspect results. There is no in-app admin.

## Not in this MVP

Leaderboard, dark mode, extra achievements, friends, multiplayer and notifications.
