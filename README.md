# Assisted Kitchen

Recipe ideas, saved recipes, kitchen inventory, and shopping advice built with React and TanStack Start. Supabase provides authentication and stored data. Authenticated server functions call OpenRouter; recipe generation no longer uses Lovable AI credits. Lovable's supported build wrapper remains in place.

## Setup: keep the existing backend first

Use the existing Supabase-compatible backend for the first deployment. Moving hosting and changing the AI provider do not require a new database. A newly created, empty Supabase project is not a drop-in replacement: this archive's historical migrations do not include the initial creation of `recipe_favorites`, and existing users and data are not included.

If the existing backend is managed by Lovable Cloud, confirm that you can access its database administration and obtain connection settings that work outside Lovable. Do not substitute a new project's credentials until its complete schema, policies, database functions, users, and data have been migrated and checked.

### 1. Configure environment variables

Copy `.env.example` to `.env.local` for local work, and enter values privately. The supplied template contains no credentials. If using the original repository's public Supabase settings, copy them from your own original file; do not paste any private API key into chat, source code, or a screenshot.

The updated ZIP intentionally excludes the original `.env`, installed dependencies, and build output. Extract it into a new folder. If applying it over an existing Git checkout instead, also remove the obsolete `src/ai-gateway.types.ts` and `src/generated/ai-gateway/models.d.ts` / `models.d.cts` files; these are no longer part of the project. Preserve your existing backend settings privately.

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Browser-accessible URL for the existing backend; included in the browser build. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Public Supabase publishable/anon key; included in the browser build. |
| `SUPABASE_URL` | Server-accessible URL for that same backend. |
| `SUPABASE_PUBLISHABLE_KEY` | Public key used with the signed-in user's token on the server. |
| `OPENROUTER_API_KEY` | Private OpenRouter key, available only to server functions. |
| `OPENROUTER_MODEL` | Optional model ID; defaults to `google/gemini-3.1-flash-lite`. The model must support strict JSON schema output. |
| `OPENROUTER_MAX_OUTPUT_TOKENS` | Optional output cap, 512–8192; default 4096. |
| `OPENROUTER_TIMEOUT_MS` | Optional request timeout, 5000–55000 milliseconds; default 45000. |

For a regular Supabase project, the browser/server URL values normally match, as do the publishable key values. They must identify the same backend even if a managed service provides different public and server URLs. `SUPABASE_PROJECT_ID` and `VITE_SUPABASE_PROJECT_ID` in the original export are metadata and are not read by the application at runtime.

Do not prefix `OPENROUTER_API_KEY` with `VITE_`: Vite exposes those variables to visitors. No Supabase service-role/admin secret or `LOVABLE_API_KEY` is required for these recipe and shopping flows.

Set a spending limit on the OpenRouter key before enabling paid requests. The app's request quotas below do not cap dollar spending. Model availability and prices can change; check the [OpenRouter model page](https://openrouter.ai/google/gemini-3.1-flash-lite) before switching models or changing limits.

### 2. Install the request limiter in the existing database

Review and apply `deploy/001_ai_request_limits.sql` once using the existing backend's SQL editor as its database owner. This is a separate additive deployment migration; do not blindly replay the incomplete historical `drizzle/migrations` directory against an existing database. The limiter script can be rerun without resetting its counters or configuration.

The database enforces shared limits across recipe and shopping advice:

- 20 generation attempts per signed-in user per day.
- 200 generation attempts total per day.
- A 30-second cooldown per user, including across midnight.
- Daily counters reset at 00:00 UTC. A reserved attempt counts even if the provider request fails.

The server calls `reserve_ai_request` with the user's existing authenticated Supabase client; it does not need an administrator key. If this database setup is missing or unavailable, the app blocks paid generation. Database owners can adjust the singleton row in `public.ai_request_limit_config`; ordinary users cannot access its tables or change limits.

### 3. Install and check locally

Use Node.js 22.12 or newer (prefer a supported LTS version) and Bun. Keep the supplied `bun.lock` when installing:

```sh
bun install --frozen-lockfile
bun run test
bun run typecheck
bun run build
bun run dev
```

Tests mock provider requests and do not require spending OpenRouter credits. Starting the app does not validate a live provider key; clicking a generation button can make a paid request once configuration and the database limiter are ready.

## Deploy on Vercel

1. Import the GitHub repository into a Vercel project. Installing the Vercel GitHub App only grants access; verify that a project and deployment actually exist.
2. Use the detected **TanStack Start / Lovable** framework and its default build/output settings. The build script is `vite build`. Do not configure this full-stack application as a static Vite site or add a duplicate Nitro plugin.
3. Select a supported Node.js LTS runtime, at least 22.12. The repository already uses `@lovable.dev/vite-tanstack-config` 2.28.0, above Vercel's documented minimum for automatic Lovable deployment. No manual hosting rewrite is required. See [Vercel's Lovable deployment guide](https://vercel.com/docs/integrations/lovable).
4. Add the environment variables above in Vercel Project Settings for each environment you intend to use. Keep the OpenRouter key server-only. Prefer separate limited provider keys for Preview and Production. Changes to browser `VITE_` settings require a new build; redeploy after configuring variables.
5. Ensure the limiter SQL has been applied to the backend used by that environment. Preview and Production share quotas and data if they use the same backend.
6. In the backend's authentication settings, set the production Site URL and allow the exact production and intended preview redirect URLs. The signup flow redirects to the current website origin.
7. Review deployment logs and test sign-in, inventory, saved recipes, and privacy between two accounts. Then make one deliberate generation request, confirm a valid result and the expected provider usage, and test the cooldown before routing production traffic to it.

No live database migration, deployment, provider key validation, or paid recipe test is performed by these files.

## Cost controls and expected behavior

All generation requires sign-in, server validation, and a successful database quota reservation. The OpenRouter request uses strict structured output, a bounded response size and timeout, and a combined prompt limit of 30,000 characters. Provider fallback and automatic retries are disabled.

Shopping, Flavor, and Goals reuse saved suggestions. Opening these screens, refreshing saved data, dismissing suggestions, or receiving too few suggestions does not automatically generate more. Only the generation buttons make new AI requests. Saved recipe snapshots can be reopened without another AI call.

Shopping context is sampled to keep requests bounded; dietary restrictions are retained in full. Recipe requests allow up to 50 priority ingredients, 5,000 characters of kitchen information, and 500 characters of notes. Provider usage logs include token/cost metadata only, not the recipes, dietary information, or credentials.

Check both the application's attempt counts and OpenRouter usage when investigating costs. A 402 provider response concerns provider funds or account billing; a 429 may concern provider rate limits. Application quota messages are separate from these provider errors. Do not log authorization headers, environment values, or private prompt content while investigating.

## Continuing development

The project was originally built with [Lovable](https://lovable.dev). If GitHub remains connected to Lovable, changes on the connected branch can sync back into its editor. Preserve the OpenRouter integration and request limiter when accepting generated changes. Use a review branch for changes and keep production credentials out of git. The `.gitignore` excludes local environment files, but it does not remove secrets that were already committed in older history.

## Validation of this update

- All 121 tests across 18 test files passed, including mocked OpenRouter requests, provider errors, timeouts, quota failures, and no-automatic-generation regressions.
- TypeScript checks and focused checks of changed code passed. The original application's broad formatting was not rewritten.
- The lockfile was refreshed with Bun and verified with a frozen offline install.
- A Vercel production build passed, and its built server returned HTML successfully for `/` and `/premium` with external network access disabled.
- The browser output contained no OpenRouter key references, provider request endpoint, or quota implementation.
- The database script passed isolated PGlite checks for SQL execution, permissions, caps, cooldown, UTC reset, safe reapplication, and rejected reservations. PGlite queues one session; actual multi-session contention and Supabase authentication/API integration still need a test deployment.

No live backend was changed and no real OpenRouter key was used. The first live request and recipe quality check remain deployment steps.
