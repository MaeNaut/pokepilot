# Public analysis examples

## Current edition: Regulation M-D, 2026-12-27

The public pages are static, bilingual team reports. Reading them does not
authenticate anyone, change a team or consume an analysis. The team picker loads
the same six builds as each article's full Showdown download.

| Format | Example | Articles | Open slot | Sample target |
| --- | --- | --- | --- | --- |
| Singles | Mega Golisopod Offense | [KO](../public/help/singles-ko.html) / [EN](../public/help/singles-en.html) | Heatran | Primarina |
| Doubles | Regidrago Spam | [KO](../public/help/doubles-ko.html) / [EN](../public/help/doubles-en.html) | Gholdengo | Sneasler |

- Singles is a PokePilot build informed by December M-D partner data from
  [Champions Battle Data](https://championsbattledata.com/), not a tournament
  result. The suggested first three are Garchomp, Golisopod and Primarina.
- Doubles follows [ZerkomVGC's open team sheet](https://play.limitlesstcg.com/tournament/6afff366ada8eea1c94ce8ca/player/zerkomvgc/teamlist)
  from [Alpensee Tour #87](https://play.limitlesstcg.com/tournament/6afff366ada8eea1c94ce8ca/standings).
  The species, abilities, items, natures and moves come from the sheet. The
  stat points are PokePilot examples, not the player's undisclosed spreads.
  Start with Whimsicott and Regidrago, with Charizard and Rillaboom in back.
- Use PokePilot's own card and report layouts. Keep the PokéAPI, Pokémon
  Showdown and team source credits and the unofficial fan-tool notice. Credits
  do not grant commercial rights to third-party assets.

## Inputs and evidence

- `public/help/{singles,doubles}-team.txt` is the source for the six-member
  preset, overview image, Pokemon analysis (slot 1), team analysis and sample
  analysis (singles slot 3, doubles slot 5). The corresponding
  `<format>-five-team.txt` keeps exactly the first five. Only Find uses it,
  targeting an addition to slot 6, not a replacement. JSON indices start at 0.
- Each language was run independently through the hosted analysis path with
  GPT 6 Luna, low reasoning, prompt v121. Four scopes across two formats and
  two languages produce 16 selected results. Sixteen additional same-input
  calls were used for editorial review. Estimated cost from usage: $0.0786
  for all 32 evaluation calls; this is not an invoice or a quality benchmark.
- The articles disclose selection. Check game mechanics and candidate identities
  separately. Keep editorial strategy, corrections and caveats outside the
  original model text. Never repair a response by rewriting the screenshot or
  transcript. A clean automated review alone does not establish factual accuracy.
- In `public/help/analysis-examples/`, each `<format>-<locale>-<scope>-low`
  has one reviewed JSON record and one PNG of the app's analysis component.
  Each `<format>-<locale>-team-input.png` shows the full share card. The JSON
  keeps a request digest, selected input fields, displayed analysis, candidates
  and measured execution data. Do not publish credentials, account information,
  raw prompts, provider IDs or private audits.

## Maintenance

1. Review the current regulation, sources, beginner selections, item clause,
   abilities, moves and 66-point spreads before changing a report. Update the
   downloads, preset data, article copy, translations, captures and records
   together. A daily usage refresh must not rewrite a published example.
2. New model results require explicit evaluation-key approval and a budget.
   Use the app's request builder and hosted review path, and capture the actual
   share-card and result components. Normal builds and tests use only the
   recorded files. Do not use production or visitor credentials.
3. Run `node scripts/sync-analysis-example-text.mjs` to regenerate screen-reader
   text and image dimensions from the local records and PNGs. It does not
   generate model answers, screenshots or editorial copy.
4. Keep the in-app links, static help pages, no-script navigation, sitemap and
   redirects in sync. The retired singles article URLs redirect permanently to
   the same-language singles page. Do not publish the old team or its assets.
   The standalone Hippowdon calculator article is not a team preset.
5. Run `npm run check:cloudflare` (dry run only), then
   `node scripts/verify-public-site.mjs http://127.0.0.1:8792` against a local
   Worker on that port. Check phones, desktops, both locales, image expansion,
   no-JavaScript access, both downloads, team switching and reload. A saved
   team or explicit blank workspace must take precedence over a first-visit
   default.

The M-D edition was verified locally. Publishing and checking the live URLs
are separate release steps.
