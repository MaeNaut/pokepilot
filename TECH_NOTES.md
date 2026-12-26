# PokePilot Technical Notes

> Architecture in this revision, 2026-11-16: Cloudflare Workers
> with D1, Durable Objects, Google OAuth, and Regulation M-D data. See
> `docs/ANALYSIS_OPERATIONS.md` for migration rollout status. Detailed M-B
> data experiments and early persistence alternatives below are retained as
> implementation history unless a later section explicitly supersedes them.
> Public AI access requires a personal key after login. Old deterministic-response
> descriptions are implementation history, not the current error-handling policy.

## Recommended Stack

- Frontend: Vite + React + TypeScript
- Styling: the current custom CSS design system
- Server: Cloudflare Worker serving static assets and same-origin API routes
- AI: OpenAI API through the Worker, never directly from browser code
- Data: Cloudflare D1 for accounts, sessions, and bounded account sync; browser
  localStorage for device state; Durable Objects for shared request/capacity state
- Damage engine: a typed Pokemon Champions adapter around `@smogon/calc`
- Image export: `html-to-image` for rendering dedicated share-card DOM into PNG blobs
- Deployment: Cloudflare Workers at `https://pokepilot.app`

## Refactoring Boundaries

Operational API metrics use bounded daily D1 aggregates and a versioned JSON
report CLI. See [operational metrics](docs/OPERATIONAL_METRICS.md) for activation,
retention, privacy boundaries, report commands, and interpretation limits.
Server-side [service usage metrics](docs/PRODUCT_USAGE_METRICS.md) separately count
actual functional API operations, HTTP outcomes and duration buckets, without
identifiers, raw logs, geography or team/analysis contents. There is no custom
browser event collector or unique-user/return-visit measurement. A preference
header on functional calls allows users to refuse these additional counters.

Account collection hydration and write lifetimes are shared through
`useAccountCollection` and `accountSyncSession`. Optimization hooks use
`workerTask` for cancellation and cleanup. Worker response handling lives in
`worker/http`, while share-image model preparation lives in `teamShareBuilds`.
See [refactoring QA](docs/REFACTORING_QA.md) for preserved contracts, regression
coverage, browser checks, and remaining verification limits.

## Skills This Project Can Demonstrate

- TypeScript
- React component architecture
- API route design
- AI prompt / response structuring
- JSON parsing and validation
- data visualization
- responsive UI
- product thinking
- game-system analysis
- deployment workflow

## Skill Gap Coverage

This project is also meant to fill practical skill gaps that have appeared repeatedly in job postings.

- TypeScript: Build the app in TypeScript from the start so the project can support TypeScript claims honestly.
- API routes: Keep AI calls server-side through API routes instead of calling model APIs directly from browser code.
- SQL / server persistence: Cloudflare D1 now stores account sessions and bounded
  cross-device team, analysis-history, and preference records.
- AI API integration: Use an LLM API for structured team analysis and recommendations, then render the output as product UI.
- Deployment: Operate a public Cloudflare Worker deployment with a custom domain,
  D1 binding, OAuth callback, secret configuration, and rollback procedure.
- GitHub Actions: Add a simple lint/build workflow later to demonstrate basic CI/CD experience.
- Testing: Use Vitest for deterministic stat, parser, alias, legality, team-diagnostic,
  and local Copilot-contract regression tests. Keep live PokeAPI, Showdown, and
  ChampionsBattleData requests out of the unit-test suite.
- Legality fixtures: Keep small Showdown, PokeAPI, and compact M-B snapshot
  fixtures under `src/test/fixtures`. Use them to exercise snapshot hydration,
  source normalization, and form aliases without making network requests during
  tests. Add cases when a newly fixed Pokemon, form, item, ability, or move could regress.
- Data visualization: Use type coverage, weakness matrices, and team balance charts to show frontend and product depth.

Avoid forcing these skills into the project too early:

- Python: Not necessary for the MVP unless a later backend or data-processing need clearly appears.
- AWS: Useful in some job postings, but too heavy for the current application
  compared with Cloudflare Workers/D1 and Durable Objects.
- Custom ML training: Out of scope; the goal is AI-assisted product development, not model training.

## Pokemon Selection Boundary

- `src/utils/pokemonSelection.ts` resolves team Pokemon choices and usage-set
  patches without committing React state. `App` retains request/context guards,
  recommendation legality checks, and the decision to apply or save to the bench.
- Builder and calculator share usage target-form loading and canonical ability
  matching. Missing ability defaults remain caller-specific; calculator item
  selection and manual-form behavior remain in the calculator.
- Offline selection tests cover format forwarding, optional usage fields,
  item/form load failures, Mega provenance, stale sprite refresh, and preservation
  of other slots. They do not call live data providers or the AI API.

## Analysis Session Boundaries

- `copilotAnalysisExecution.ts` owns hosted execution and attaches the
  selected optimization snapshots. The session hook owns React state, and history persistence; no request or cache contract changed.
- `copilotAnalysisState.ts` builds ready states consistently for new analyses,
  automatic restoration, and manual history selection. Only new analyses reveal
  with animation; restoration must not overwrite loading or manually selected states.
- Offline tests mock hosted/local generation to verify failure classification,
  locale forwarding, and history restoration rules.

## Bench Build Transfers

- Bench transfers use the same `clearBuildStateSlot` and `patchBuildStateSlot`
  helpers as regular team editing rather than maintaining a second slot updater.
- Restoring a bench snapshot replaces every build field, including explicit empty
  values, and clears only the destination's candidate filters. EV and move arrays
  are copied in both directions so later edits cannot mutate the source snapshot.
- Offline transfer tests cover full-build round trips, occupied-slot swaps at the
  bench limit, unrelated-slot preservation, empty fields, and array independence.

## Data Strategy

Current direction:

- Start a first-time session with six empty team slots. Restore the last active
  saved team when one exists, but do not hydrate a bundled demo team on cold start.
- Build the full Pokemon picker index from the locally cached Showdown Pokedex
  snapshot instead of issuing a separate PokeAPI `/pokemon?limit=5000` request.
- Keep canonical Showdown IDs on index entries while preserving the current dashed
  Pokemon IDs required by saved teams, imports, UI form logic, and PokeAPI assets.
- Preserve each hydrated Pokemon's canonical Showdown species ID and display name
  separately from PokePilot's UI ID and label. Showdown text export must use the
  canonical name, while gender markers such as Pyroar `(M)` or `(F)` remain explicit
  header metadata and survive import/export round trips.
- Load and normalize Showdown `pokedex.json` and `moves.json` through one shared,
  in-flight-deduplicated loader with a 12-hour local cache.
- Use Showdown as the selected Pokemon's primary source for types, abilities,
  base stats, legal move IDs, move metadata, descriptions, and tags.
- Fetch PokeAPI Pokemon details only when the user selects a Pokemon, using the
  response for artwork and icon sprite URLs and as a fallback when Showdown data
  is unavailable. Cache fully hydrated Showdown-backed Pokemon in `localStorage`.
- Remove legacy per-move PokeAPI caches during the battle-data cache migration;
  move details now come from the single Showdown move snapshot instead of one
  PokeAPI request per move.
- Generate compact item and ability catalogs plus the Regulation M-B legality
  snapshot with `npm run data:showdown`, then serve the checked-in JSON from
  `public/data`. The generator may consume Showdown's large teambuilder table,
  base learnsets, and Champions mod files, but end-user browsers do not. The
  downloaded item and ability modules are parsed as syntax and reduced to
  approved scalar fields; the generator never executes remote Showdown code.
  browser loads each compact artifact once through an
  in-flight-deduplicated promise and normal HTTP caching rather than issuing one
  PokeAPI request per item or ability.
- Keep only canonical legal and known Pokemon IDs, legal item IDs, and the
  ability/move maps needed by legal Pokemon and their base species in the M-B
  snapshot. Hydrate these arrays into Set/Map structures at runtime. Do not keep
  a second localStorage legality cache for the checked-in file; normal HTTP cache
  and the in-memory request promise are sufficient.
- Keep canonical compact Showdown IDs beside dashed PokeAPI-compatible item asset
  IDs. Detect Mega Stones from Showdown's actual `megaStone` metadata instead of
  category requests or item-name heuristics.
- Keep canonical ID normalization and fallback display-label formatting in
  `src/api/showdownIds.ts`. Data, legality, catalog, usage, and editor code should
  not maintain separate punctuation-stripping implementations.
- Run the one-time browser-cache migration through `legacyDataCache.ts` instead of
  making each data adapter rescan localStorage independently. Current Pokemon
  cache entries remain intact while obsolete Pokemon, move, item, ability, index,
  and legality keys are removed.
- Construct item image URLs from the `PokeAPI/sprites` generation-9 item directory
  and fall back to the general item directory when an image is missing. PokeAPI
  remains an asset source here, not the item metadata source. The generation-9
  directory already includes the added Z-A Mega Stones; Pokemon Showdown's small
  legacy item PNGs are not a higher-quality or more complete replacement.
- Normalize the Showdown Pokemon index into UI metadata:
  - regional forms stay in the main Pokemon picker but sort under the original
    species dex number
  - form-change variants generally stay in the main Pokemon picker so usage stats,
    legal moves, and form-specific data can load independently
  - cosmetic or battle-only forms that should not be selected directly, such as
    Pikachu caps, Castform weather forms, Mimikyu Busted, Mimikyu Totem forms,
    Aegislash Blade, Palafin Hero, and Sinistcha Masterpiece are hidden from the
    main picker
  - battle-triggered Aegislash, Morpeko, and Palafin forms use compact controls
    beside the Pokemon name while Shield, Full Belly, and Zero remain their
    main-picker defaults
  - default-form suffixes are hidden from picker display names for Aegislash
    Shield, Mimikyu Disguised, Morpeko Full Belly, Palafin Zero, Furfrou Natural,
    Gourgeist Average, Lycanroc Midday, and Maushold Family of Four; their
    internal form IDs remain unchanged, and regional/gender qualifiers stay visible
  - Korean picker labels place regional and gender qualifiers before the species
    name, such as `히스이 윈디` and `암컷 냐오닉스`, without changing canonical IDs
  - mega evolutions are hidden from the main picker and exposed through the
    selected Pokemon's mega control
- Keep PokeAPI as the current selected-Pokemon sprite/artwork source and as the
  item-image repository. Item metadata and ability descriptions now come from
  the generated Showdown catalogs.
- Use PokeAPI's Pokemon Champions icon sprites first, followed by the current
  generation icon, `front_default`, and older generation icon paths. Retain the
  ordered fallback list on hydrated and saved Pokemon. At render time, derive a
  Champions candidate from known PokeAPI sprite URLs so legacy saved-team previews
  adopt the new priority without requiring a load-and-resave migration. Generation
  IX icons use `/icons/*.png`; normalize legacy non-icon paths and `.webp` URLs
  to that icon path rather than substituting the full-size 3D render. Preserve
  gender-specific icon paths. Keep large card artwork separate on PokeAPI
  artwork/front sprite URLs.
- Use Pokemon Showdown as the current battle-data and Regulation M-B legality
  source for:
  - Pokemon types, base stats, and abilities
  - move type, category, power, accuracy, PP, description, and tags
  - legal Pokemon
  - legal items
  - legal abilities per Pokemon
  - legal moves per Pokemon
- Use Pokemon Champions Battle Data for daily rankings and automatic samples.
  The same-origin `/api/battle-usage/{singles|doubles}` adapter serves compact
  summaries and per-Pokemon detail in both Vite and Cloudflare. See
  `docs/REGULATION_DATA.md` for cache policy and statistical interpretation.
- Keep external-data feedback local to the control that needs it. Pokemon and
  item pickers show loading or Retry rows, battle usage-order failures leave
  normal Pokemon search available, and Showdown failures are retried from the
  validity popover instead of occupying the global footer. Preserve already
  loaded data while a retry is in progress so the builder does not blank itself.
- Keep Showdown battle-data normalization, compact legality hydration, and
  PokeAPI asset lookup as separate adapters so source mapping stays maintainable.
- Generate Mega Floette's move map from Eternal Floette's learnset. The current
  Champions source exposes the Mega form without that parent relationship, so
  this explicit generation-time override keeps Light of Ruin legal and selected
  across Mega toggles without adding a UI-only exception.
- Retain a successfully hydrated Regulation M-B snapshot for the browser session.
  Failed loads are not memoized, so the existing Retry flow can request the file
  again. Form Pokemon already receive their legal base-species move union from the
  Pokemon data adapter; the editor should not issue a second base-form request.
- Keep set validation in a deterministic utility separate from picker filtering.
  The first pass validates configured Pokemon, items, abilities, moves, natures,
  Champions EV limits, active Mega Stone matching, Species Clause, and Item
  Clause. Missing optional items and sets with fewer than four configured moves
  are intentionally not treated as errors. A failed or incomplete legality
  snapshot produces an unavailable state rather than a false invalid result.
- Treat this validity layer as coverage for the current editor surface, not as a
  complete replacement for Pokemon Showdown's full team validator. Add level,
  gender, and complex rule checks only when those fields enter the app model.

### Known Showdown / PokeAPI Mapping Exceptions

- PokePilot keeps dashed UI and asset IDs while Showdown uses compact canonical
  IDs. Shared lookup helpers normalize pairs such as `rotom-wash` / `rotomwash`
  instead of letting individual adapters invent their own punctuation rules.
- Showdown represents several gender forms with a base male ID and an `f`
  suffix for the female form. PokePilot exposes explicit `-male` / `-female`
  IDs for Basculegion, Indeedee, Meowstic, and Oinkologne. Pyroar Female is a
  synthetic display and sprite variant based on the shared Pyroar battle-data
  entry; gender remains separate Showdown header metadata during text export.
- Showdown base entries map to explicit PokeAPI-compatible default-form IDs for
  Aegislash Shield, Mimikyu Disguised, Morpeko Full Belly, Palafin Zero,
  Furfrou Natural, Gourgeist Average, Lycanroc Midday, and Maushold Family of
  Four. Their default-state suffixes may be hidden in picker labels without
  changing the stored ID.
- Aegislash Blade, Morpeko Hangry, and Palafin Hero are battle-only alternates.
  They share usage lookup identity with their default forms and are selected
  through compact form controls rather than separate main-picker entries.
- Paldean Tauros IDs add the PokeAPI-style `-breed` suffix in PokePilot while
  lookup aliases also accept the corresponding Showdown name without it.
- Mega forms retain their canonical Showdown species name separately from the
  PokePilot UI ID so exported Showdown text does not reconstruct a name from a
  display label. Mega Floette is also a learnset-source exception: the generated
  M-B snapshot explicitly inherits Eternal Floette's learnset so Light of Ruin
  survives Mega toggles.
- Asset lookup prefers the explicit default-form PokeAPI IDs for Aegislash,
  Mimikyu, Morpeko, and Palafin when the canonical Showdown base ID does not
  identify the intended sprite directly.

The user is comfortable using Pokemon names and sprites/artwork for this unofficial
portfolio tool. Continue to avoid official logos, official UI branding, and any
claim of affiliation.

## Calculator Strategy

- Keep My Pokemon on the left and Opponent Pokemon on the right. Reversing the
  damage direction changes the attacker and defender roles without moving either
  panel, preserving spatial memory while the user tunes a matchup.
- Reuse the active team, selected slot, header team controls, and
  `useTeamBuildState` for My Pokemon. Calculator edits therefore participate in
  the existing unsaved-change and saved-team flow. Keep the opponent build and
  temporary battle state local to `Calculator.tsx`; do not silently add them to a
  saved team.
- Lazy-load `Calculator.tsx` and its `@smogon/calc` dependency so opening the Team
  Builder does not require parsing the damage engine. After the first Calculator
  visit, keep its component mounted while hidden so the local opponent, field, and
  battle state survive normal Builder/Calculator navigation.
- Render the shared `CopilotPanel` outside the app-mode branch so the same PokePilot
  workspace remains available in both Builder and Calculator modes, including the
  existing tablet and mobile drawer behavior.
- Reuse `PokemonIcon`, `TypeBadge`, `ItemSprite`, and `MoveSummary` in Calculator
  surfaces. Keep the opponent picker searchable and keyboard-navigable rather than
  falling back to a browser-native species select.
- Treat `src/calculator/damageCalculator.ts` as the boundary between PokePilot's
  canonical data model and the third-party engine. Pass local species base stats,
  typing, and abilities through overrides for newly added Champions records.
  Keep the engine's move flags and targeting for known moves; supply local move
  metadata only for missing records or explicit differences.
- Use the `@smogon/calc` Champions engine (generation 0), passing 0-32 stat
  points directly rather than converting them to generation-9 EVs. Its level-50
  stat formulas match the displayed values: HP is `base + 75 + stat points`
  (or 1 when base HP is 1); other stats are `base + 20 + stat points`, followed
  by the nature modifier. IVs are fixed at 31 in the app's build model.
- Treat the header Singles/Doubles control as shared team context. Persist it with
  each saved team and as the latest browser preference, pass it to PokePilot
  requests, and use separate ChampionsBattleData Singles/Doubles snapshots.
  The calculator follows this shared format, enabling spread damage by default
  only in doubles and removing partner-only controls in singles.
- The field model currently supports singles/doubles, weather, terrain, Magic
  Room, Wonder Room, Gravity, Fairy Aura,
  critical hits, Helping Hand, Tailwind, Friend Guard, Plus/Minus activation,
  burn, a unified defensive-wall control, current HP, and Attack/Defense/Special
  Attack/Special Defense stages. The wall control maps to Reflect for physical
  moves and Light Screen for special moves. Plus/Minus only activates when the
  current attacker actually has Plus or Minus.
- Return structured ranges and KO data from the adapter. React localizes the KO
  summary rather than parsing the engine's English description.
- Status moves and missing battle data return explicit unsupported results.
  The upstream Champions engine covers its implemented mechanics, but newly
  introduced or unimplemented Champions move, item, and ability behavior still
  needs a checked local override and a focused regression fixture before it is
  claimed as exact.
- Keep external calculator checks offline and repeatable in
  `src/test/fixtures/damageCalculatorFixtures.ts`. The initial suite captures
  eight Regulation M-B singles matchups with complete builds, combat stats, and
  damage ranges. It uses the
  [Pokemon Champions battle-mechanics research](https://www.smogon.com/forums/threads/champions-battle-mechanics-research.3780372/)
  as the mechanics reference and records live
  [PkmnChamps](https://pkmnchamps.com/calculator) ranges only as comparison
  metadata.
- Do not change modifier ordering merely to match a third-party calculator. The
  initial comparison exposed three one-point boundary differences, while the
  mechanics research reports that Champions follows the Scarlet/Violet damage
  formula and includes the full 0.85-1.00 random range. Keep the standard
  `@smogon/calc` results unless an in-game capture demonstrates a real
  Champions-specific exception.
- Do not persist damage output. It is derived from the two current builds, battle
  state, direction, and field controls and should be recalculated whenever an input
  changes.

## Builder UX Notes

Desktop UX decisions after the wide-builder layout change:

- Use six always-visible vertical EV sliders in the card's right-side stat editor.
  Each stat column reads from base stat to EV allocation to final displayed stat,
  while retaining direct numeric entry and keyboard slider controls.
- The compact header team-management group shares the Pokemon card's left edge,
  the team-name field is capped at 240px, and the PokePilot wordmark occupies the
  original left-side header position.
- Keep the single-Pokemon editor as the sole active build surface. The former
  compact Team View and view switch were removed because the persistent Team Rail
  already provides whole-team context without duplicating the editing UI.
- Team members are shown in the vertical Team Rail to the left of the card. The
  rail changes the displayed Pokemon, reorders active sets, opens empty-slot search,
  and remains the entry point for Bench interactions.
- Filled Team Rail entries can be reordered with desktop drag, touch hold-and-drag, or
  `Alt+Arrow` keyboard controls. The Pokemon and its item, ability, nature, EVs,
  moves, and Mega/form state move together, including when moved through empty slots.
- The Pokemon name itself is the selector. Filled slots show large text until the
  picker is opened; empty slots keep the editable field and candidate list visible.
- With usage stats available, the empty-query name dropdown shows Pokemon in
  ChampionsBattleData usage order and labels each result with its usage rank rather than its
  Pokedex number. It loads 20 entries at a time and appends more on scroll.
- Opening/closing the name picker must not shift the rest of the card layout.
- Clicking outside or pressing Escape closes a filled-slot picker and clears its
  temporary query. For an empty slot, those actions clear the query but keep the
  picker visible so Pokemon selection remains the primary task.
- Form-change variants are selected from the main Pokemon dropdown, while Mega
  evolutions remain adjacent controls next to the Pokemon name.
- Keep selected move pills optimized for quick scanning: show the type icon,
  move name, and power in the pill, while PP, accuracy, category, description,
  and tags remain available in the hover and keyboard-selection detail tooltip.
- If the selected Pokemon has mega evolutions, show compact original mega controls
  beside the Pokemon name rather than listing mega Pokemon in the main search.
- The large Pokemon name header should show only the base species name; regional,
  form-change, gender, and mega state should avoid lengthening the header text
  unnecessarily.
- The item control should render as an icon-only button inside the card. Opening
  it should show a searchable dropdown backed by the compact Showdown item catalog.
- Pokemon-specific Mega Stones should be filtered from the item dropdown unless
  they belong to the currently selected Pokemon. Use Showdown's explicit Mega
  Stone metadata so newly added stones stay hidden by default. If a Mega form is selected, the held item should
  automatically lock to that Mega Stone when it can be matched. New Mega forms
  whose stone names are not exact species-name matches use a best-prefix match
  against known Mega Stone names.
- Z-A and Champions Mega forms now enter the picker metadata through Showdown
  rather than depending on high-numbered PokeAPI index entries. PokeAPI remains
  responsible for their selected artwork and icon lookup where assets exist.
- The Pokemon sprite/artwork should sit on the right side of the card and be
  intentionally cropped off the card edge.
- The card should contain only Pokemon editing information. Avoid putting app
  metadata such as "Team Builder", "Build your six", sample buttons, validity
  status, or data-source notices inside the Pokemon card.
- Keep image sharing outside the editor card as a card-toolbar utility. Render a
  dedicated 540-by-540 Pokemon share component in a portal-backed preview rather
  than screenshotting the live editor, then use `html-to-image` at pixel ratio 2
  for a stable 1080-by-1080 PNG. Clipboard copy and file download must share the
  same blob-generation path so their output cannot drift. The same dialog also
  renders a 960-by-540 active-team card and navigates between the team and all six
  available Pokemon previews without resizing the dialog shell.

## Current Builder Data Model

- Team has six slots.
- Slots can be empty. Each filled slot stores a selected Pokemon plus local UI
  choices for item, ability, nature, EVs, moves, and Mega/form state.
- `useTeamBuildState` owns slot-level patch, clear, reorder, replacement, and
  snapshot operations. Callers should not repeat the same mutation across all six
  per-slot records.
- IV is fixed through the Pokemon Champions-style displayed stat assumption.
- Stat calculation uses Pokemon Champions-style EV limits, fixed IV assumptions,
  and nature modifiers.
- Nature definitions, EV limits, and displayed-stat calculation live in
  `src/data/natures.ts` so the editor and role diagnostics use the same rules.
- EV columns pair a native vertical range with direct numeric entry. Pointer,
  touch, and keyboard changes share the same update path, which clamps every edit
  against the 32-point per-stat maximum and remaining 66-point budget.
- Nature options use the full nature table with raised/lowered stat visualization.
- Item options are filtered through the Regulation M-B legality layer, with
  Pokemon-specific Mega Stone hiding and Mega form auto-lock behavior on top.
- Move options are filtered through the Regulation M-B legality layer and display
  Showdown-backed type, power, accuracy, PP, description, and tags.
- Shared move-pill content and tooltip markup live in `MoveDetails.tsx`; the
  selected move and dropdown preview should not maintain separate copies.
- Move category icons use local Lucide SVGs and type icons use the local custom
  SVG set in `src/assets/icons`. The previous EssentiarumVG font is not used.
- Both editors share `useAbilityPreview` and `usePokemonArtworkPreview`.
  Preview identity is separate from fetched details; closing a picker or moving
  to another option invalidates the pending effect. The builder keeps its
  140ms artwork debounce and current-member sprite shortcut, while calculator
  artwork loads immediately.
- Pokemon, item, ability, nature, and move pickers support keyboard navigation
  with hover-to-keyboard active selection continuity.
- Result surfaces hide visual scrollbars while retaining wheel, touch, and
  keyboard scrolling. Large Pokemon, item, move, and empty-slot candidate-filter
  lists render 20 options initially and append 20 near the scroll boundary.
  A selected Pokemon's small ability list renders directly without pagination.
- The move picker opens scrolled to the current move, uses natural nearest-scroll
  behavior for keyboard navigation, and prevents mouse hover from triggering
  scroll loops.
- Selected moves can be reordered from the card. Mouse pointers activate after a
  short movement threshold, touch pointers activate after a brief hold, and
  `Alt+ArrowUp` / `Alt+ArrowDown` provides the keyboard equivalent. Reordering
  updates the stored move array, so saved teams and Showdown export preserve it.
- Move, active-team-slot, bench, and saved-team reordering share
  `useLongPressReorder`. The hook owns mouse thresholds, touch hold activation,
  click suppression, keyboard-independent pointer state, and the short drop
  settling animation so all four surfaces keep the same interaction feel. A
  drop swaps only the source and target entries; intervening entries stay in
  place while both swap targets animate to their new positions.
- Pokemon picked from the main name dropdown can auto-apply a popular ChampionsBattleData
  moveset usage sample. Form changes, Mega toggles, saved-team loads, and
  Showdown imports do not trigger usage auto-application.
- Saved teams are cached in localStorage with a schema version,
  team name, timestamps, six active slots, bench entries, and per-Pokemon build
  details. Saved-team types, normalization, serialization helpers, fallback
  hydration data, and localStorage keys live in `src/utils/teamStorage.ts` rather
  than the app shell. Signed-in accounts sync the plain-JSON library to D1 through
  `/api/pokepilot/teams`; localStorage is not the cross-device source of truth.
- `useSavedTeams` owns saved-list mutations and persistence; its current-list
  reference prevents an async import from rebuilding the list from an old
  render. Storage writes stay outside React's replayable state updater.
  `savedTeamLibrary.ts` owns record creation and Pokemon/bench hydration,
  including legacy-sprite refresh and offline identity fallback.
  `App.tsx` retains unsaved-change prompts and active-editor replacement.
  A request generation prevents late saved-team loads or new-team imports from
  replacing a newer team choice. Creating a blank team invalidates pending loads.
- Bench entries store a Pokemon identity and a complete build snapshot. Moving an
  active Pokemon to the seventh Bench tab clears its active slot; moving a bench
  entry onto an occupied slot swaps the two complete sets. Bench entries remain
  outside active-team previews, Showdown export, validity, diagnostics, and
  PokePilot input unless a future feature explicitly opts into bench analysis.
- Saved-team cards can be reordered with desktop drag, touch hold-and-drag, or
  `Alt+Arrow` keyboard controls. The new array order is written to localStorage
  immediately, while expanded rename, delete, or Showdown tools temporarily lock
  reordering to avoid accidental edits.
- Showdown text import/export exists at both Pokemon-slot and saved-team level.
  The compact header new-team menu also accepts a full Showdown team without an
  intermediate save. A successful direct import becomes an unsaved
  `Imported Team`, clears the bench, and still uses the normal discard warning
  before replacing another unsaved draft. Saved-team-card imports continue to
  overwrite that saved team's active six instead. `NewTeamControl.tsx` owns only
  the menu and import-form presentation; `App.tsx` remains responsible for
  parsing, unsaved-change protection, and team-state replacement.
- Empty move slots are stored as empty strings inside the fixed four-position
  move array. This preserves slot order for saving and reordering while
  Showdown export, validity, and diagnostics ignore the empty entries. Showdown
  imports pad missing moves to the same four-position representation.
- Held items may be explicitly cleared. Active Mega forms keep their required
  Mega Stone locked and do not expose the no-item action.

## Server Persistence Direction

- Cloudflare D1 is the current account store. `accounts` and `account_sessions`
  support Google OAuth, while `account_storage` holds bounded serialized rows for
  each saved team (`team:<id>`), team ordering, analysis history, and account preferences.
- The browser remains the working editor model. It keeps local copies for
  continuity, migrates unclaimed teams/history on first sign-in, and treats the
  signed-in account copy as authoritative on another device.
- Saved teams retain complete editable build state, including active and bench
  Pokemon. The account limit is 30 teams; browser and server validation preserve
  the same bound. Analysis history is capped at 60 entries.
- Account preferences synchronize only language, theme, default battle format,
  tutorial completion, and the latest analysis tab/model/reasoning choice. Current app mode, selected slots, open panels,
  last-opened team, unsaved drafts, and data caches deliberately remain local.
- Do not store PokeAPI caches, generated Showdown catalogs, M-D legality data,
  complete usage snapshots, unlimited calculator history, raw chat transcripts, or
  unbounded model output in user-owned D1 rows.
- Showdown text, calculated stats, validity, diagnostics, and PokePilot request
  data are derived from the current saved build so regulation updates do not
  leave persisted derived values stale. Analysis history is an explicit bounded
  product feature, separate from temporary request/capacity controls.
- Analysis confirmation discloses automatic team saving. The browser waits for
  server save success before preparing and submitting a paid AI request, passing
  the returned team ID directly to the history session. It never infers a draft's
  saved identity from matching Pokemon rosters. Legacy draft records remain
  readable but are not moved when another saved team is loaded.
- An unchanged saved team is checked against the remote library without a write
  or commit broadcast. Pending sync notices, failed saves, changed revisions,
  workspace/account transitions, and edits during preparation prevent the call.
  A successfully saved team remains saved if the later AI request fails. Manual
  saving remains available without analysis.
- Usage-based history stores a bounded `usageSource` containing provider,
  season, source date, generated timestamp, and stale flag. History restoration
  displays that original source, not today's statistics label. Unknown legacy
  provenance is explicitly marked as not recorded. A source rollover during
  preparation blocks the AI call; new statistics never rewrite old results.
- Add normalized D1 tables only if a future feature needs queries D1's current
  serialized storage cannot answer efficiently, such as public share links,
  folders, tags, or collaboration. Any such design needs a new privacy and
  migration review.

## Localization Strategy

- Keep UI copy in the typed flat dictionaries under `src/i18n/translations.ts`.
  The Korean dictionary must satisfy the complete English key set at build time,
  so missing keys and misspelled identifiers fail TypeScript verification.
- Use concise Korean labels for controls and polite declarative endings
  (`~합니다`, `~입니다`) for app-owned sentences. Preserve full prose for official
  game descriptions and legal or attribution text where it improves clarity.
- Persist the selected locale under `pokepilot:locale` for immediate browser
  startup, then synchronize it for signed-in accounts with the bounded account
  preference row. Never duplicate team or Pokemon data per language; saved
  builds and Showdown import/export continue to use canonical English IDs.
- Generate `src/i18n/data/ko-game-data.json` with `npm run data:locales` from the
  official PokeAPI CSV dataset. The checked-in snapshot covers Pokemon species and
  forms, moves, items, abilities, types, natures, and available Korean flavor text,
  so ordinary app use does not request localization records from PokeAPI.
- Put deliberate terminology corrections in `src/i18n/data/koOverrides.ts` rather
  than editing generated data. Missing or newly introduced game records fall back
  to their English display text.
- The Korean desktop QA baseline covers the empty builder, configured sets,
  selection popovers, validity, Showdown text, image previews, team management,
  and PokePilot analysis at 1440x900 and 1920x1080 without page overflow.
- Keep grammar-heavy deterministic PokePilot output in the typed locale packs in
  `src/i18n/copilotText.ts`. Generate the local response in the active locale while
  leaving the provider-independent request data and canonical game IDs unchanged.
- Validity issues retain a stable issue code, canonical fallback message, and
  structured display values. `validityTranslations.ts` localizes the visible
  message and resolves Pokemon, item, ability, move, nature, and stat names through
  the same game-data catalogs used by the editor.
- Anchor the validity popover inside the validity control so its panel and pointer
  follow the trigger instead of relying on Team Rail or card-width offsets.

## Theme Strategy

- Keep theme state independent from team persistence. Store the `system`,
  `light`, or `dark` preference under `pokepilot:theme` for immediate browser
  startup and synchronize it for signed-in accounts with the bounded preference
  row. When no supported value exists, use `system`. System mode resolves from
  `prefers-color-scheme` and listens for operating-system changes while the app is open.
- Apply `data-theme="light"` or `data-theme="dark"` to the document root and keep
  the browser `color-scheme` property in sync. Components should consume shared
  semantic surface, border, text, and muted-color tokens instead of branching in
  React for visual styling.
- Keep state and game-meaning colors more specific than generic dark surface
  overrides. Nature increase/decrease axes, validity states, destructive actions,
  move-type rows, and matchup weak/resist values must retain their semantic colors;
  saved-team text, slots, and actions need explicit dark contrast rather than
  inheriting light-only values.
- Keep the header theme control icon-only and expose system, light, and dark in a
  localized menu. Its desktop, sun, or moon icon reflects the stored preference.
- Scope dark overrides away from the Pokemon and team share-card templates. Their
  captured PNG output remains a stable light design while the surrounding preview
  dialog follows the active app theme.
- Recheck all three preferences and both resolved visual themes with English and
  Korean UI at the 1440x900 and 1920x1080 desktop baselines. Include theme-menu
  selection and dismissal, semantic status colors, pickers, popovers, saved-team
  management, PokePilot output, image previews, and document-level overflow.

## Regulation Target

The active competitive target is Pokemon Champions Regulation M-D. The current
implementation uses Pokemon Showdown data as the M-D legality source for:

- legal Pokemon
- legal items
- legal moves per Pokemon
- legal abilities per Pokemon

Still needed:

- extend representative fixtures whenever a new legality-sensitive Pokemon, item,
  ability, move, or mechanically distinct fixed form is discovered
- any newly discovered Pokemon Champions-specific battle-rule differences

## Desktop QA Baseline

- The bounded September refactor is complete: editor previews, saved-team
  persistence/hydration, and stylesheet ownership were consolidated. Do not
  continue splitting modules solely to reduce line counts. Calculation stages,
  AI validation, prompts, and deployment safeguards were not redesigned.
- `src/styles.css` is the ordered entry point for feature styles under
  `src/styles/`. Preserve its import order: responsive, theme, and touch-dialog
  overrides intentionally follow base feature rules. Asset URLs are relative
  to the feature stylesheet, not the entry point. The cleanup removed seven
  redundant/overridden declarations while retaining all other declaration order.
- Verification included 434 unit tests, delayed-response Chrome checks for both
  previews and saved-team replacement, and batched saved-list mutations.
  Independent Chrome pages produced pixel-identical builder/calculator
  screenshots at 1600x1000, 1024x900, and 390x844 in light and dark themes.
  Touch ability/search dialogs and privacy-dialog layout were also checked.
  Temporary QA scripts, screenshots, and baseline styles remain ignored under
  `.tmp/`; no paid model calls were needed.

- Run `npm run lint`, `npm run test:run`, and `npm run build` before closing a
  major Team Builder refactor.
- Manually recheck Pokemon, item, ability, nature, and move pickers for mouse-to-
  keyboard continuity. Move selection must open at the current move without a
  hover scroll loop, and keyboard navigation must keep its natural nearest-scroll
  behavior.
- Recheck Mega form changes for matching-stone auto-selection, locking while Mega,
  and editable stone state after returning to the base form.
- Recheck Pokemon Showdown text as a round trip: opening the popover focuses and
  selects the full text, canonical form names import again, and the complete build
  survives the import.
- Recheck saved-team order, bench persistence, last-opened restore, and the rule
  that bench Pokemon remain outside team Showdown export.
- Keep horizontal overflow clipped at the app shell. The right-side background
  extension intentionally reaches beyond the capped 1920px workspace on ultrawide
  displays, but must never create a document-level horizontal scrollbar at the
  1920px boundary.

## Team Diagnostics

- Keep deterministic team diagnostics as a compact factual surface directly
  below the selected Pokemon editor in the left desktop workspace.
- Render the visible surface as a headerless type report: a 6-by-3 defensive
  matchup matrix on the left and a circular offensive-coverage score on the right.
  Label uncovered-type icons so their meaning is clear without restoring a larger
  explanatory panel.
- Keep the diagnostics panel visually consistent with the builder: use one-line
  panel and section headers, shared 6-8px radii, thin neutral borders, restrained
  gray surfaces, and semantic accent colors only for matchup meaning. Matchup
  cells and coverage gaps should read as parts of one compact reference surface.
- Limit the visible panel to defensive matchups and uncovered defending types.
  Do not show the attacking-type inventory, role summaries, role placeholders,
  or a duplicate alert list.
- Continue calculating roles and alerts as structured PokePilot inputs even
  though they are no longer rendered inside Team Diagnostics.
- Calculate defensive matchups from the shared type chart and the current form's
  displayed typing, then apply selected abilities that fully negate an attacking
  type: Levitate and Earth Eater for Ground; Lightning Rod, Volt Absorb, and Motor
  Drive for Electric; Water Absorb, Storm Drain, and Dry Skin for Water; Flash Fire
  and Well-Baked Body for Fire; and Sap Sipper for Grass. Use the same adjusted
  matchup counts for the defensive table and alert generation. Conditional
  move-family immunities and non-immunity damage modifiers remain outside this
  calculation.
- Calculate offensive coverage from the currently selected damaging move types.
  The displayed score measures how many of the 18 single types can be hit super
  effectively; it is not a full dual-type matchup or damage simulation.
- Classify set roles from the current calculated stats, EVs, nature, and selected
  moves. Roles are multi-label: one Pokemon can be both an attacker and supporter.
  Keep role assignment conservative: attacker roles require offensive EV or nature
  commitment plus matching attacks and a clear physical/special lean. Wall roles
  require at least 24 direct defensive EVs, 48 combined HP-plus-defense EVs,
  sufficient bulk, multiple defensive moves, and a nature or stat lean toward that
  defense. Supporter roles use a maintained list of doubles-oriented support moves
  and can also recognize a support ability paired with utility.
- Treat Setter as a separate sixth role. A selected weather or terrain ability, or
  a field, weather, screen, terrain, or entry-hazard move, is enough to assign it.
  Setter and Supporter remain independent labels so offensive weather setters and
  utility-heavy screen setters can be described accurately.
- Analyze Trick Room, Tailwind, Gravity, rain, sun, sand, and snow as deterministic
  team concepts. Record setup slots, compatible ace candidates, strongly dependent
  aces, and independently classified attackers that can function outside the mode.
  Field concepts require an actual setter before they are inferred; only explicit
  weather-dependent abilities may produce a beneficiary-without-setter warning.
- Keep setup-only concepts observational. Weather, field, or room setup may be used
  for a setter's own value or as counterplay, so its presence alone must not demand
  a dedicated ace. Warn only for explicit weather dependency without setup, or a
  completed mode whose dependent aces have no independently classified attacker
  behind them. Feed the same concept summaries into the local PokePilot playstyle,
  strengths, and recommendation output.
- Continue calculating alerts for shared weaknesses, open team slots, repeated
  typing, and role-based attacker or wall imbalance, but pass them to PokePilot
  instead of repeating them in the visible diagnostics panel. Only flag role
  imbalance when one
  physical/special side has at least two classified members and the opposite side
  has none; teams with neither side represented should not be warned. Prioritize
  danger and warning alerts over informational alerts before applying the display
  limit. Do not treat missing held items or fewer than four moves as automatically
  incomplete because both can be intentional set choices.
- Keep role and concept analysis independent from React rendering so they can be
  regression-tested and reused as structured input for PokePilot.

## AI Response Shape Idea

The preferred AI shape is a team-aware Copilot, not a generic ChatGPT clone. Keep
the Copilot constrained to the current team data and deterministic builder analysis.

The current implementation keeps a provider-independent hosted analysis
contract. Failed requests no longer generate a rules-based replacement:

- `src/utils/copilotAnalysis.ts` re-exports the current request contract,
  builder, labels, and fingerprint helpers. `copilotRequestBuilder.ts` prepares active
  sets, the selected slot, deterministic diagnostics, field/weather concept
  summaries, validity summaries, and all 18 localized type labels.
- Failed hosted requests show an explicit error, never a local rules-based
  replacement. Deterministic diagnostics remain inputs, not substitute AI output.
- `POST /api/pokepilot/analyze` sends the validated request through the shared
  compact input serializer to Luna with low reasoning by default or medium when
  selected. Both require login and a registered personal key. Stable common
  instructions are placed at the first explicit cache breakpoint, stable
  Team/Pokemon/Recommend/Sample instructions
  at a second breakpoint, and variable request JSON after both. The cache key is
  versioned by the shared core and reasoning effort; scope revisions invalidate
  their later segment. A matching cache key does not guarantee a cache hit or
  cross-account cache sharing. The local estimate assumes no cache discount.
- `server/pokepilotModelInput.ts` shares exact repeated damage outcomes, Speed
  states, move/ability details, and current/Mega defensive profiles in a flat
  `sharedData` table. Occurrences use `dataRef`; full records remain in the table.
  Matching uses complete serialized values, never element IDs alone. Every
  candidate, selected-move owner, direction, HP condition, KO probability, and
  strategic fact survives expansion. Small requests stay inline when references
  plus their explanation do not save enough text. The explanation follows both
  cache breakpoints. The browser
  contract, fingerprints, response validation, candidate application, and request admission
  accounting still use the complete original request. Every scope
  uses the original output schema; the audit field-name compression trial was
  reverted before release.
- `server/pokepilotPromptParts.ts` is shared by the provider and the browser's
  lazy estimate Worker, so prompt instructions, serialization and output-schema
  metadata are public bundle contents, not secrets. Only keys, authentication,
  paid dispatch and authoritative validation stay server-side. The browser
  tokenizes prepared inputs locally; historical output/time profiles supply
  heuristic ranges. Confirmation submits that same snapshot after authentication
  and a successful team save. See `docs/personal-api-key.md` for limitations.
- Hosted Team and Pokemon output includes a private strategy audit. The server
  validates selected-element ownership, legal active states, Mega states,
  defensive facts, supported Speed comparisons, and recommendation evidence,
  then strips the audit before returning the public analysis. Pokemon-scope
  validation also cross-checks public exact-weakness coverage prose and negative
  "no teammate covers this type" claims against every current defensive profile.
- After auditing the original response, v117 derives up to two defensive
  matchups from the submitted profiles, separately identifying changed Mega
  states on the selected Pokemon. Candidate notes use the common ability and
  actual types. These are type relations, not switch-in or damage guarantees.
  Sample headings compare the exact candidate with its submitted baseline.
  The card shows allocated points separately from final stats. Meta cards
  without set-current can use consistent saved deltas; never use the live editor
  as a historical baseline. The v2 history contract is unchanged.
- The renderer only corrects narrowly matched, unambiguous prose conflicts.
  It does not transfer facts between owners, mark prose verified, remove
  audit warnings, run a second model call or rewrite stored narratives.
  See [offline replay](docs/AI_MODEL_EVALUATION.md) for the scope and limits.
- Production review keeps a structurally valid, correctly scoped public AI
  analysis when only private grounding is incomplete. It removes unknown or
  duplicate actionable candidates, repairs deterministic optimization wording,
  and records compact quality-warning codes internally without displaying a
  fallback notice. Explicit errors remain for transport/provider failures, an unusable public
  response, a scope mismatch, or a Recommend/Sample result with no valid
  actionable candidate. The stricter evaluation adapter still treats every
  grounding warning as a failed case so production recovery cannot hide model
  quality regression. Cache-write failures after a
  completed model call keep the reviewed analysis and add a service warning;
  pre-call safeguard storage failures still fail closed. Cache contract v3
  stores warnings with the reviewed text.
- Team and selected-Pokemon scopes keep separate results. A request fingerprint marks
  an existing result stale after relevant edits without rerunning analysis on every
  keystroke; changing only the displayed slot does not stale team-scope analysis.
- `CopilotPanel.tsx` renders the structured response and owns idle, loading,
  hosted error, refresh, stale, and persisted-history states.
- On the desktop workspace, cap the content shell at 1920px. Stack a wider,
  shorter builder and compact diagnostics in the left column, and keep the
  full-height PokePilot panel visible in the right column. The Pokemon editor
  places moves and stats side by side.
  Long analysis and future chat history scroll inside `copilot-content` so they
  do not increase the document height.
- Keep the edge-filled PokePilot treatment through 1920px-wide desktop
  viewports. Above 1920px, preserve the same 480px panel width but render it as
  a self-contained dark card with 16px vertical margins, rounded corners, and a
  height that stretches to the footer. This keeps QHD and UHD layouts centered
  without turning the panel into an oversized wall.
- From 761px through 1420px, remove PokePilot from the workspace grid and expose
  it as a right-edge overlay drawer. The persistent handle keeps the feature and
  brand visible without shrinking the Pokemon card, so the duplicate header
  wordmark is hidden at this breakpoint. The drawer closes through
  the handle, backdrop, or Escape. When open, it spans the full dynamic viewport,
  dims the header, workspace, and footer together, locks background scrolling,
  and keeps analysis scrolling internal so document scroll cannot clip the panel.
- On short landscape tablets, preserve the 490px editor card and compact the
  secondary matchup report and footer so the document fits the dynamic viewport.
  Portrait tablets may continue below the fold for diagnostics, but the complete
  Pokemon card must remain visible in the initial viewport. Widths at or below
  760px remain provisional until the dedicated mobile pass.

For the first AI route, ask the AI to return structured JSON such as:

```json
{
  "summary": "Short team assessment.",
  "strengths": ["..."],
  "weaknesses": ["..."],
  "recommendations": [
    {
      "title": "Add a defensive pivot",
      "reason": "...",
      "priority": "high"
    }
  ],
  "playstyle": "balanced"
}
```

Validate and handle bad AI responses gracefully.

## Meta Benchmarks, Threats, And Set Optimization

Treat the future meta benchmark pool as a reusable domain layer, not as a list
owned by one PokePilot feature. Meta-backed team threat analysis, empty-slot and
replacement recommendations, calculator opponent presets, and robust set
optimization should refer to the same versioned set identities and deterministic
evidence. Exact-target Calculator flows must remain usable without this pool.

Threat analysis and set optimization form a symmetric product matrix:

| Feature | General mode | Dedicated mode |
| --- | --- | --- |
| Threat analysis | Scan weighted meta sets for team-wide risks | Audit the active six against one configured opponent and battle state |
| Set optimization | Balance several weighted meta targets | Tune one current member for explicit damage, survival, Speed, or ally-order goals |

Both modes normalize their inputs into the same contract:

```ts
type MatchupScenario = {
  opponentBuild: PokemonBuild
  battleState: BattleState
  direction: "attack" | "defend" | "speed"
  objective: "ohko" | "two-hit-ko" | "survive" | "outspeed" | "ally-order"
  moveId?: string
  weight: number
  source: "meta" | "explicit"
}
```

The Calculator creates an explicit scenario directly from user input. The meta
layer is an adapter that produces an array of the same scenarios with usage and
confidence weights. Deterministic engines should depend on `MatchupScenario`,
not on `MetaBenchmarkSet`, so exact optimization can ship first and meta support
can be added without creating a second optimizer.

The current exact-target optimizer also evaluates a bounded loadout layer after
its Stat Point frontier. The usage adapter preserves the first four observed item
names; the Calculator resolves at most three against the legal item catalog and
removes items already held by another active team member. The optimizer tests at
most two changed-item branches. For moves, it combines at most two observed
usage moves with every equipped damaging-move slot, up to four slots per move
and eight replacement branches total. Status moves remain outside this initial
replacement slice.

The optimization path does not keep a manual support-move list or assign move
roles before the model call. The request supplies each changed move's exact
type, category, power, effect, and tags, plus a neutral same-type-and-category
comparison. The model must compare all supplied slot siblings for a proposed
move, infer the utility lost and gained from those mechanics and the full team
context, and either select the complete candidate with the best tradeoff or keep
the current set. The replacement benchmark is always retained for disclosure,
even when the move trades raw damage for utility. Item and move branches are not
cross-multiplied, so candidate growth remains bounded. Applying or saving a
candidate writes its complete verified nature, Stat Points, item, and four move
slots. Speed-only item effects, status-move replacement, and ally-order
objectives remain outside this slice until the shared scenario contract models
them directly.

A benchmark entry represents an observed or curated set rather than a species:

```ts
type MetaBenchmarkSet = {
  id: string
  regulation: string
  format: "singles" | "doubles"
  usageMonth: string
  pokemonId: string
  itemId?: string
  abilityId: string
  natureId: string
  statPoints: Record<string, number>
  moveIds: string[]
  finalStats: Record<string, number>
  usageWeight: number
  confidence: "observed" | "inferred" | "curated"
  roleIds: string[]
  mechanicIds: string[]
}
```

- Monthly usage is a soft prior for finding plausible sets, not an authoritative
  answer. Preserve whether a complete set was observed together or assembled
  from marginal item, move, nature, or spread distributions.
- Freeze opponents to the selected monthly distribution. Do not recursively
  optimize opposing spreads in response to the user's optimization, which would
  create an unbounded Speed and bulk adjustment race.
- Include simple extreme-investment sets in every optimization frontier. A tuned
  spread is preferred only when deterministic breakpoints show a meaningful gain
  without losing a more important outcome; returning "no justified tuning" is a
  valid result.
- Generate Speed, offense, and bulk candidates from stat and damage breakpoints
  rather than brute-forcing every cross-product. Evaluate item, ability, move-core,
  and field choices as separate supported branches, then remove candidates that
  cost at least as many points while satisfying no additional benchmark.
- Treat hard Trick Room, dual-mode Trick Room, pre-room support, mirror Speed,
  and ally action order as distinct Speed objectives. Ordinary outspeed coverage
  must not be applied automatically to a Trick Room set.

Threat findings should separate fast offensive losses from progress denial and
strategy disruption. Usage can raise exposure, but a lower-usage wall or control
set can still rank highly when the team has no reliable answer. Deterministic
evidence should distinguish hard counters, reliable checks, conditional checks,
and unsupported matchups. A finding should retain the benchmark set, failure
mode, current responders, confidence, and supported next actions.

The dedicated threat-audit decision ladder is:

1. Check whether a current set already provides a reliable answer.
2. Search EV and nature breakpoints without changing the set's tools.
3. Search supported legal move and item changes when tuning alone is insufficient.
4. Check whether another current team member can take over the responsibility.
5. Offer a targeted Pokemon recommendation only when the roster has no verified
   answer under the entered assumptions.

Avoid claiming that a new Pokemon is categorically required. State that the
current roster has no verified answer against the configured opponent and battle
state. In Doubles, preserve partner and field assumptions and later allow a two-
Pokemon opposing core when a one-on-one scenario cannot represent the threat.

The connected meta product flow is:

1. PokePilot identifies and explains a grounded team threat.
2. If the roster cannot answer it, open a targeted Pokemon recommendation.
3. If an existing member can plausibly answer it, open the Calculator with the
   opponent set, battle state, direction, move, and objective prefilled.
4. The deterministic engine produces extreme, minimal-investment, balanced, and
   robust candidates. PokePilot ranks and explains only those verified options.
5. The user previews gained and lost benchmarks, then applies the set or stores
   it as a bench variant.

### Payload And Runtime Budget

The compact benchmark catalog itself should remain manageable. The main risks
are shipping raw upstream statistics, duplicating localized display data, or
embedding a detailed all-versus-all matchup matrix in the browser.

- Generate normalized snapshots offline or on the server and keep only canonical
  IDs, numeric stats, weights, confidence, roles, and mechanics. Resolve names,
  descriptions, and assets through catalogs already shipped by the app.
- Split snapshots by regulation, format, and month. Keep only a small manifest in
  the initial application and lazy-load the requested Singles or Doubles snapshot
  when a benchmark-backed feature opens.
- Cache versioned snapshots in Cache Storage or IndexedDB rather than localStorage,
  whose synchronous reads and smaller practical quota are a poor fit for this data.
- Do not ship a complete pairwise matrix. Evaluate the active six against the
  relevant benchmark subset on demand, cache repeated damage/stat results, and
  move heavier scans to a Web Worker or server job if profiling shows main-thread
  stalls.
- Send only ranked threat evidence or a small target subset to the model. The LLM
  interprets and prioritizes verified facts; it does not receive raw monthly data
  or calculate damage combinations itself.
- Measure compressed snapshot size, parse time, scan latency, and cache hit rate
  before selecting the final pool depth. Reduce equivalent spreads and low-value
  tails before sacrificing important strategic archetypes solely by usage rank.

## Security Notes

- Keep development/evaluation keys in ignored environment files. Public personal
  keys are encrypted in D1, never stored in browser storage or `VITE_` variables.
- Do not call paid AI APIs directly from browser code.
- Keep keys and paid model calls server-side. The local estimate bundles shared
  prompt construction; never put secrets into prompt instructions or schemas.
- Sign the anonymous analysis cookie on the server and hash IP addresses before
  they enter limiter state. Never log raw IP addresses, cookie IDs, or team
  request contents.
- Public analysis requires login and a registered personal key. No site-funded
  fallback, usage quota, or post-analysis waiting period is applied. Provider
  rate-limit errors and bounded in-flight deduplication remain. The generic
  local/evaluation adapter retains short request-admission protection.
- Use the SQLite-backed `PokePilotAnalysisGate` Durable Object for atomic
  account/IP sliding-window admission and account/global expiring permits.
  The gate receives opaque identities and random tokens, not keys, teams,
  prompts or analysis text. RPC retries with the same token are idempotent.
  Scheduled alarms remove expired rows even when no user returns.
- The Worker uses `personal`: no shared analysis cache or distributed result
  storage. Deduplication is process-local and account/model/effort scoped.
  Only the local leader acquires a global permit. Provider execution stays in
  the regular Worker; the gate does not wait through a paid model request.
- Missing bindings, invalid environment scope, or gate failures reject before
  the provider call; never fall back to local-only protection in production.
  Permit cleanup failure preserves the paid result and logs only a generic
  warning. Abandoned permits expire after 450 seconds.
- Keep routine Vite development/evaluation on process-local memory. Local
  result caching remains available to evaluation modes; no Upstash adapter,
  external Redis credentials or `dev:shared` mode remain in the active code.
- The production and separate QA Worker configs share a Worker class namespace but use
  distinct named objects (`analysis-v1:production` / `analysis-v1:qa`). Keep
  those stable across releases to preserve limits. See
  [analysis operations](docs/ANALYSIS_OPERATIONS.md) for tests and cutover checks.
- Keep OpenAI project budgets and alerts as a separate operational safeguard.
- Use `npm run verify:deployment -- --url <target>` for the no-cost deployment
  checks. On the login-required Worker it checks the guest boundary, not
  authenticated analysis or paid concurrency. Those require browser QA. The
  optional `--allow-paid-call` concurrency mode is for development endpoints
  without account authentication, not a substitute for signed-in Worker QA.
- Select local safeguard test behavior only through server-start Vite modes:
  production-like `dev`, cached/unlimited `dev:ai`, uncached/unlimited
  `dev:ai:fresh`. Unknown and production
  modes always fall back to enforced safeguards; never accept a browser query,
  cookie, or localStorage override for this setting.

## Resume Angle

Possible future resume bullet direction:

- Built an AI-assisted team-building web app in React and TypeScript with structured API responses and interactive team analysis.
- Implemented type coverage and weakness visualization to help users evaluate team composition and strategy.
- Designed a deployable product workflow that converts AI-generated recommendations into structured, user-facing UI.
