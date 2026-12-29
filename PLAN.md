# Recipe App — Plan

## Context

A phone-first recipe app for our household (me + partner) to store dinner recipes, scale them to the number of people, and keep a shared shopping list. We want to avoid paying for an Apple Developer account, so the app is a **Progressive Web App (PWA)**: a website that is added to the iPhone home screen ("Share → Add to Home Screen") and runs full screen like a native app.

### Decisions so far

| Topic | Decision |
|---|---|
| Platform | PWA, phone-first, installed to home screen |
| Users | Household (2+ people) sharing recipes and a shopping list, synced live |
| Shopping list | Inside the app, synced via backend. Plain-text items ("toalettpapir", "2 l melk"), typed or added from a recipe |
| List sorting | Order added (unchecked on top, checked at the bottom) |
| Adding recipes | Manual form, import from URL, paste text / photo parsed by AI |
| Language | UI in Norwegian. Recipe text stays in its original language (e.g. English) |
| Units | Converted to Norwegian units **on import** (cups → dl, oz/lb → g, °F → °C, tbsp/tsp → ss/ts). Original source URL kept |
| Extras in v1 | Dish photos, tags + search, cooking mode |
| Dinner plan | A shared list of dinners without fixed days (decided 2026-12-26) |
| Later | Custom store order / categories, "what can we make" from what's in the fridge |

## Stack

- **Frontend:** React + Vite + TypeScript, static web app manifest, React Router, `lucide-react` icons.
- **Backend:** Supabase (free tier): Postgres, Auth (email + password), Realtime (live shopping list), Storage (dish photos), Row Level Security.
- **Server functions:** Vercel serverless functions under `/api` (keeps the Anthropic API key secret, and avoids CORS when fetching recipe sites).
- **AI:** Claude API (`claude-haiku-5-5`) with structured output to return a recipe in our exact schema.
- **Hosting:** Vercel (free), same project as the API functions.

## Data model (Supabase)

- `recipes` — id, title, language (`no`/`en`), servings (base), source_url, image_path, tags `text[]`, notes, prep/cook time, created_at, updated_at
- `ingredients` — id, recipe_id, position, section (optional heading, e.g. "Saus"), quantity `numeric null`, quantity_max `numeric null` (upper end of a range such as "2–3 ss"), unit `text null`, name (in the recipe's original language, e.g. "onions"), note ("sliced", "finhakket"). Every amount scales; there is no fixed-amount flag (dropped 2026-11-15)
- `steps` — id, recipe_id, position, section (optional heading, e.g. "Saus"), text
- `planned_dinners` — id, recipe_id, servings, created_at, shopped_at `null` (when its ingredients were put on the shopping list). A recipe can only be on the plan once. The row is deleted when the dinner is made or dropped; no history of what was cooked (decided 2026-12-26)
- `shopping_items` — id, name (free text, amount included), recipe_ids `uuid[]` (the recipes it came from, empty when typed by hand; replaces recipe_id, which is dropped once both phones run the new version), checked, created_at, checked_at

**Accounts (decided 2026-11-09):** no households or invites. Users are created by hand in the Supabase dashboard (Auto Confirm on), sign-ups are disabled, and credentials are shared privately. Every logged-in user shares all data; RLS allows `authenticated` only. No emails are sent, so no SMTP is needed.

## Core logic

### Units (`src/lib/parseIngredient.ts`, `src/lib/temperature.ts`)
- Canonical Norwegian units: `g`, `kg`, `ml`, `dl`, `l`, `ss`, `ts`, `krm`, `stk`, `fedd`, `boks`, `pakke`, `klype`, `neve`.
- Conversion table from imperial/US units used at import time (1 cup = 2.4 dl, 1 oz = 28 g, 1 lb = 454 g, 1 tbsp = 1 ss, 1 tsp = 1 ts, °F → °C in step text).
- Volume stays volume (cup flour → dl, not grams) — no per-ingredient density table.

### Scaling (`src/lib/scale.ts`)
- `factor = desiredServings / recipe.servings`, applied to every `quantity` and `quantity_max`; ingredients without one ("salt etter smak") are left as they are.
- Smart rounding: counted items (`stk`, `fedd`, `boks` or no unit) show the real amount with up to two decimals (0,67 løk); small spoon amounts shown as fractions (½, ¼); large amounts promote units (1000 g → 1 kg, 10 dl → 1 l, 15 ml ↔ 1 ss where sensible).
- Display with Norwegian number formatting (comma decimal).

### Shopping list
- Items are plain text, amounts included ("2 l melk"). No quantity or unit fields (decided 2026-11-15).
- Adding a recipe's ingredients (at the chosen servings) inserts one text row per ingredient: the scaled amount + unit + original-language name ("300 g pasta"). Prep notes stay on the recipe, not the list. Not merged with what is already on the list; duplicates are edited by hand.
- Shopping for all planned dinners (`src/lib/combineIngredients.ts`) adds up ingredients with the same name when the units allow it (g/kg, dl/l, stk/none, or the same unit). "1 boks" and "400 g" stay as rows next to each other, and so do different names (løk, rødløk). An item for several dinners shows no recipe name on the list, since it can only point to one.
- User can deselect ingredients before adding ("we already have salt").
- Free-form items: quick-add input at the top of the list.
- Actions: tick off, edit, delete, "clear checked".
- Realtime subscription so both phones update instantly.

## Recipe import (`/api`)

- `POST /api/import-url` — fetch page server-side, extract schema.org `Recipe` JSON-LD (most recipe sites have it). Claude then moves preparation into notes and finds the parts on the page; if it fails or changes a number, the site's own data is used and the editor says so. Without recipe data, Claude reads the page's text instead, and the photo is the page's `og:image`. Download the recipe image into Supabase Storage.
- `POST /api/parse` — input is pasted text or up to three photos of one recipe (cookbook page / handwritten note), shrunk on the phone and not stored. Claude returns the structured recipe.
- Both keep the source text and add a Norwegian version of each ingredient, which is what the editor fills in, with the source shown below. Loanwords such as "hot sauce" stay. If Claude isn't sure of the name, or the translation changes the amount, the ingredient stays as written and is marked. The title and steps are not translated.
- Claude copies amounts and units as written; the app splits and converts them (`parseIngredient.ts`, `temperature.ts`), so the arithmetic is never left to the AI.
- The ingredients and the steps are read in two calls at the same time, which shortens the wait. Both use thinking: without it the ingredients got more needless doubts and untranslated notes. In a translation, the amount is always taken from the source line, since Claude tends to convert it.
- The AI splits each ingredient into name + note ("onions, sliced" → name "onions", note "sliced").
- Both return a **draft** that opens in the normal recipe editor for review before saving — the AI never saves directly.
- Anything the import couldn't read is left empty and pointed out in the editor, never filled with a default (decided 2026-12-25). A recipe can't be saved without servings.
- Claude says what it is unsure about on each ingredient and step, in Norwegian. The editor marks those rows until they are ticked as checked; the doubts are not saved.
- `POST /api/suggest-tags` — for every import, Claude picks fitting tags among the ones already in use, never new ones. They are only suggestions; you tap the ones you want.
- Claude copies the steps word for word, and only changes one to leave out ingredient amounts, which don't scale, to split it between stages, or to drop chatter. An amount goes only when the step uses all of that ingredient; otherwise it becomes a share ("halvparten", "resten"), with the original amounts shown for checking. Ingredients only mentioned in a step, such as water, are added to the list. Times and temperatures must survive, and numbers that aren't in the source are marked.
- Requests require a valid Supabase session (so the endpoint isn't open to the world and burning API credits).

## Design — "Papir"

Mockups (tab "Combined" is the chosen one): https://claude.ai/artifact/7wbNBRXdFFgJS1VKSJGW99

Warm paper, serif headings, hairline rows and one accent, aubergine. Everything is flat: the earlier liquid glass was dropped. Light and dark follow the system setting (`prefers-color-scheme`).

**Tokens**

| Token | Light | Dark |
|---|---|---|
| `bg` | `#F5EFE6` | `#221A1B` |
| `field` (inputs, raised controls) | `#FFFBF4` | `#302527` |
| `tile` (recipe without a photo) | `#D6BFC8` | `#4A2C3B` |
| `ink` | `#2C1A22` | `#F3E8DC` |
| `muted` | `#6B565C` | `#ACA0A1` |
| `line` (hairlines) | `#DCCFC4` | `#43363A` |
| `ring` (unchecked box, control borders) | `#8B7378` | `#96808A` |
| `accent` (aubergine text and icons) | `#6B2E4A` | `#C598A9` |
| `fill` (aubergine behind text) | `#6B2E4A` | `#7A3654` |
| `on-fill` | `#FFF6EC` | `#FFF6EC` |

**Type:** Vollkorn for headings and step numbers; Schibsted Grotesk for UI, body and recipe steps; tabular figures for amounts.

**Controls:**
- One filled button (main action), one outlined (second choice), text links for smaller actions, round icon buttons, and a tinted toggle used only for the dinner plan.
- Gaps: 4, 8, 12, 16, 24, 32, 48, 64. 8-16 within a group, 24-32 between groups.
- Buttons, search, add field and servings control are fully rounded on every screen size. Photos have 8px corners.
- Phone: flat tab bar at the bottom, with the add field or the recipe's two buttons in an opaque dock above it.
- From 640px: the menu is text only, along the top.
- Respect iOS safe areas; nothing may show through or hide under the bars.

**Rules:** one accent colour; no cards-with-shadows, gradients, or emoji; tap targets ≥ 44px; ticked items move to a "Handlet" section (undoable) with strike-through.

## Screens

1. **Handleliste** (home — the screen opened most often, so the app launches here) — shared list, quick-add input (above the menu on phone, under the title from 640px, where the menu moves to the top), tick off, clear checked. Items added from a recipe show a small recipe label, or "3 middager" when they come from several.
2. **Oppskrifter** — recipe cards with photo, search box (matches title, tags and ingredient names; every word must match, title matches first), tag filter chips.
3. **Recipe view** — photo, servings stepper (− 4 +) that rescales live, ingredients, steps, "Legg i handleliste" button, "Start matlaging" button. While unticked items from the recipe are on the list, it says "Ligger i handlelisten" and the button is "Legg til på nytt".
4. **Cooking mode** — the whole recipe on one page (no tab bar, no step-by-step paging), steps can be ticked off, screen kept awake via the Wake Lock API, ingredient amounts at the servings chosen on the recipe.
5. **Recipe editor** — title, servings, tags, photo upload, ingredient rows (amount / unit picker / name / note), steps, reorder.
6. **Ny oppskrift** — choose: type manually / paste link / paste text / take or pick photo.
7. **Innstillinger** — log in (email + password), log out.
8. **Middag** — the dinner plan: the dinners to make in the next days, in no fixed order, each with its servings and an X that takes it off. The recipe page uses and changes the planned servings while the dinner is on the plan. Handleliste shows a card with the planned dinners. "Legg i handleliste" opens one combined ingredient list for the dinners that aren't on the shopping list yet, at their servings. Dinners already added are listed below, unticked, so they can be added again. What is ticked is added in one go, and you are back on Middag with the dinners marked "Lagt i handleliste". Adding from the recipe page marks a planned dinner too.
9. **Finn middag** (opened from Middag) — one dinner suggestion at a time, swiped on the phone and changed with buttons from 640px, without breakfast and side dishes. With nothing typed, or one wish ("kylling", "asiatisk"), the order is random. With several, only recipes that match all of them are shown. If none do, the page says so and shows the ones that match the most first. Ties go to those missing the fewest ingredients ("Mangler 2: fløte, parmesan"). Pantry basics (salt, pepper, olje, smør, sukker, mel, vann) never count as missing. Matching runs on the phone, on ingredients, tags and titles, without Claude (`src/lib/dinnerPicker.ts`). "Legg i plan" here or on a recipe adds the dinner to the plan; you stay on the page, so several can be picked in a row. Dinners already on the plan when the page is opened are left out.

Menu: Handleliste (default) · Middag · Oppskrifter · Innstillinger.

## Computer (secondary)

Phone-first, but the same app works in a desktop browser (and can be installed as a desktop PWA from Chrome/Edge/Safari). Handy for typing in and editing recipes, pasting links, and planning.

- One responsive codebase; design at 390px first, then add breakpoints.
- ≥ 768px: content centred with a max width, menu along the top.
- Oppskrifter: 2 columns on phone, 3 from 640px, 4 from 1024px.
- Recipe view ≥ 1024px: two columns — ingredients (sticky) left, steps right; above them, the photo over the ingredients and the title and buttons over the steps.
- Recipe editor gets the most from the extra space: wider ingredient rows, keyboard-friendly (Tab between fields, Enter adds a new row).
- Shopping list stays a single centred column — it's a list either way.
- Hover states and visible focus rings for mouse/keyboard use.

## Offline

- Service worker (`public/sw.js`) caches the app shell: the page is fetched network-first with a 3 s timeout, then falls back to the cached copy; hashed assets are cache-first and pruned on each new deploy.
- When the app comes back to the foreground it checks for a new version and reloads itself, but waits while someone is editing or cooking a recipe, has text in a field, or is importing a photo (`src/lib/updates.ts`).
- The shopping list is kept in `localStorage` so it's readable offline (e.g. bad reception in the store).
- Shopping-list edits are queued in `localStorage` and sent in order when back online; the list shows the server copy with queued edits on top. Last write wins (conflicts are rare with two users).
- Offline with an expired login token, the app stays open on the stored login instead of showing the login form.
- Recipes need a connection; they are not stored on the device (decided 2026-12-25).

## Build phases

**Status (2026-12-25):** phases 1-5 are done. Phase 6 is started.

**Priority (decided 2026-11-09): a fully working shopping list first, recipe integration later.** The recipe screens stay as they are (example data, scaling) until the list app is complete and shared between phones. The phases below are the original order; the list work now comes first.

1. **Foundation** — Vite/React/TS project, PWA manifest + icons, Supabase project, schema + RLS, email + password login, deploy to Vercel. Verify it installs on iPhone.
2. **Recipes** — CRUD editor, recipe view, scaling + unit display, photos, tags + search.
3. **Shopping list** — list screen, quick-add, add-from-recipe, realtime sync, offline cache.
4. **Import** — URL import (JSON-LD + Claude), paste text, photo parsing, unit conversion on import.
5. **Cooking mode** + polish (empty states, loading, haptics-feel, dark mode).
6. **Later** — categories / store order.

## Secrets

| Value | Secret? | Lives in |
|---|---|---|
| Supabase URL + publishable key | No — public by design, committed in `.env`; protection comes from RLS + disabled sign-ups | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` |
| Anthropic API key | **Yes** | `ANTHROPIC_API_KEY` — server functions only |
| Supabase service-role key | **Yes** (bypasses RLS) | Not used in v1; if ever needed, server only |

- Vite only exposes `VITE_`-prefixed vars to the browser, so secrets must never get that prefix.
- Local dev: `.env.local` (gitignored). Commit `.env.example` with names only.
- Production: Vercel project → Environment Variables.
- `/api` functions verify the caller's Supabase session token before calling Claude.
- Set a monthly spend limit on the Anthropic key in the Anthropic Console.
- Secret keys are typed into `.env.local` / Vercel by you, not pasted into chat.

## Things you'll need to set up

- Supabase account (free) — project URL + anon key.
- Vercel account (free), linked to a GitHub repo.
- Anthropic API key (pay-as-you-go; parsing a recipe costs well under 1 kr).
