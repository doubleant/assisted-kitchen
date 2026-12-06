<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## Deployment responsibilities

The project retains Lovable's build integration and GitHub sync. Recipe AI
uses the owner-approved OpenRouter integration, and external hosting uses
Vercel. Do not revert those integrations to Lovable-managed AI.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **Recipe AI.** Recipe and shopping advice calls use OpenRouter from the
  server only. Keep `OPENROUTER_API_KEY` out of browser code and git.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Configure runtime secrets in the deployment host (Vercel for
  the external deployment), or a local ignored environment file. Do not put
  secret values in the repo. Lovable connector secrets remain separate.
<!-- LOVABLE:END -->

- AI calls go through the shared server-only OpenRouter helper in src/lib/ from authenticated src/lib/*.functions.ts handlers, with strict JSON schema output and local validation. Do not restore the Lovable AI gateway dependency.
- Every paid generation reserves a persistent request allowance through reserve_ai_request before calling OpenRouter. Apply deploy/001_ai_request_limits.sql to the existing backend before enabling generation; missing limiter setup must fail closed. Daily counts are shared across recipe and shopping generation, with a user cooldown and a project-wide cap.
- Kitchen data (kitchen_items, grocery_orders) is per-user via RLS on user_id = auth.uid(); browser client reads/writes directly — no shared data.
- Kitchen quantities use one row per user and case/whitespace-normalized product name; invoker database functions atomically merge additions and adjust quantities, deleting zero-count rows, to prevent duplicate rows and lost concurrent updates while retaining RLS.
- Kitchen quantity controls use the shared Button component and semantic theme classes to keep interactive states consistent.
- Kitchen categories use keyword defaults with an optional owner-selected category_override on kitchen_items; manual moves persist while uncategorized additions still classify instantly without AI cost.
- KitchenCategoryList uses dnd-kit pointer and keyboard sensors with all category headings as drop targets, including empty and minimized categories, so moves work with mouse, touch, or keyboard.
- Recipe favorites store complete recipe snapshots in the existing owner-scoped recipe_favorites table; generated ideas and saved history share RecipeCard so recipes can reopen without another AI request.
- Kitchen priority checkboxes persist is_priority on owner-scoped items; suggestions pass only checked ingredient names through the validated priorityItems field, and the server prompt favors them without overriding dietary notes or food safety.
- Generated recipe highlights match used ingredients against the selection captured for that request, not the current checkboxes, so later changes do not relabel existing ideas.
- About Me preferences live in owner-scoped cooking_profiles and share one query cache between the form and generator; recipe requests omit personal names and validate cooking needs so saved dietary exclusions guide all suggestions.
- Premium is a dedicated /premium content route using the shared kitchen-tools workspace; tools require authentication and owner-scoped RLS only.
- Quantity decreases/removal record usage through a protected database trigger, separately from order frequency; Premium shopping purchases atomically move list quantities to kitchen — no fabricated consumption or lost updates.
- Premium recommendations use authenticated server functions reading stored kitchen, recent orders and name-free cooking needs, saving validated suggestions privately; cart additions require an explicit user action and remain an in-app list until a real per-user store connection is configured.
- Meal planning stores complete dated recipe snapshots in owner-scoped planned_meals, reuses the kitchen recipe generator and saved cooking needs, and never adjusts inventory when scheduling — keeps plans private and separates intentions from actual usage.
- Restock declines persist normalized product names in owner-scoped restock_declines and suppress suggestions without a visible decline history or restore control; they never alter usage, inventory, or shopping items — keeps removed suggestions from reappearing without deleting unrelated data.
- Pasted grocery orders are cleaned client-side by parseGroceryOrder in src/lib/kitchen.ts (prices, receipt totals/fees stripped, quantities read, duplicates combined) before saving, then merged into the kitchen via add_kitchen_items — keeps names matching existing items.
- My Favorite Recipes groups meal/drink snapshots by keyword category and matches kitchen ingredient presence, ignoring quantities and units without AI.
- Item names pass through cleanItemName (src/lib/kitchen.ts) on every add path — pasted orders, manual kitchen adds, shopping list — and past orders display through parseGroceryOrder, so package sizes never split one product into separate line items.
- Uploaded recipes are parsed client-side and marked is_uploaded in recipe_favorites for owner-scoped removal.
- Recipe Highlights persist owner-scoped snapshots keyed by normalized dish name; they never change favorites, inventory or meals.
- Shopping tab recommendations (src/components/shopping-recommendations.tsx) list items bought in 2+ orders or used 2+ times that are missing from kitchen and list, computed client-side; the X dismiss reuses restock_declines.
- Add More Flavor (sauce) suggestions show 4 at a time from the saved AI pool; X dismiss reuses restock_declines. Refreshes require an explicit user action; short or empty results must never trigger automatic paid generation.
- Goal Getters (Premium "goals" tab) food suggestions use the same saved AI pool as flavor: 4 shown, X dismiss via restock_declines, explicit refresh only. The prompt also reads upcoming planned_meals and recipe_favorites (names + ingredients only) — complements plans and favorites without extra tables.
- Flavor favorites are recipe_favorites rows with kind "flavor" (name, reason, recipeIdeas), shown in the Favorites dialog; matching, planner and AI prompts read only meal/drink kinds.
- Kitchen renames use rename_kitchen_item: merges into a same-name item, skipping usage tracking — no duplicates or fake usage.
