# Luna prompt review: Regulation M-D, 2026-12-26

Decision: keep v116 (core 15, team 10, Pokemon 17) on the development branch.
Keep Luna low as the default and medium optional. No extra model pass, new
response schema, looser validator, model change or deployment is part of this review.

## What changed

- Open with a decision and its trade-off. Tie each recommendation to a distinct
  action. Separate multiple available Mega branches from simultaneous activation,
  and distinguish singles switch sequences from simultaneous doubles actions.
- Attach short, fixed questions only if the roster, scope and selected slot make
  them relevant. Examples: Commander and Order Up, ally hits for Rage Fist,
  Illusion, weather changes, grounded Earthquake targets, type-converting
  abilities, or a general optimization starting at zero points. The common prefix
  stays shared. No player text is interpolated into these instructions.
- Send the current form's abilities separately from its held-stone projection.
  Across six recommendation requests, 47 cross-form ability entries were
  excluded without dropping or reordering any of the 180 candidates. Supply
  automatic field rules using the calculator's mapping. Keep important timing
  conditions when mechanic descriptions are bounded.
- Pack uniform repeated defense and speed rows as columns and rows. Reuse exact
  spread, stat, change and variant records for general sample optimization.
  Only the model representation changes here. Full validated requests still
  drive the application and result checks. The estimate and provider share
  the same prompt builder.

## Paired measurements

[Per-call measurements](evaluations/md-luna-2026-12-26.csv) compare the M-D
working-tree v115 baseline, not an older production regulation, to v116.
These are end-to-end prompt **and evidence** comparisons with the same team,
selection, format, locale and effort on each side. No private teams or product
accounts were used. The 27 low cases cover singles and doubles, Korean and
English, with two runs per case. Medium uses one pass on a subset of ten cases.
This is not a separate benchmark of the matchup scope or targeted optimization.

| Effort / scope | Pairs | Mean input | Mean output | Estimated USD, sum | Change | Flat-input change | Median seconds | Remaining warnings, cases |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Low, all | 54 | 19,745 to 18,899 | 1,476 to 1,461 | 0.122250 to 0.116217 | -4.9% | -3.4% | 9.85 to 11.20 | 7 to 6 |
| Team | 20 | 14,825 to 14,283 | 2,164 to 2,146 | 0.041768 to 0.040220 | -3.7% | -2.5% | 13.83 to 15.67 | 5 to 4 |
| Pokemon | 14 | 14,125 to 13,565 | 1,262 to 1,303 | 0.022949 to 0.022291 | -2.9% | -1.8% | 8.80 to 10.47 | 2 to 2 |
| Addition / replacement | 12 | 33,789 to 32,816 | 1,082 to 954 | 0.041268 to 0.038948 | -5.6% | -4.1% | 7.51 to 7.48 | 0 to 0 |
| General optimization | 8 | 20,813 to 18,900 | 719 to 789 | 0.016264 to 0.014758 | -9.3% | -6.4% | 5.99 to 7.26 | 0 to 0 |
| Medium, subset | 10 | 20,430 to 19,402 | 5,520 to 5,697 | 0.045231 to 0.044645 | -1.3% | -0.3% | 41.17 to 36.74 | 1 to 2 |

All 64 pairs used less input. Only 41/54 low and 7/10 medium calls cost less.
In particular, the medium Staraptor team case became about 56% more expensive.
A smaller input does not bound reasoning or output length. Runs were batched,
not randomized or interleaved. Cache reuse and service latency varied. These
times do not establish a speed improvement.

- Costs use reported token counts and the app's Luna rate table in
  `server/openAiLunaUsage.ts`, not an invoice. Below 272k input, USD per
  million tokens: 0.10 ordinary, 0.01 cache read, 0.125 cache write, 0.50
  output. Subtract reads and writes from input before pricing ordinary input.
  Reasoning is already included in output. Flat-input prices all input at
  0.10 and leaves output unchanged. Low flat totals: $0.146464 to $0.141511.
- Match CSV rows by caseId, effort and round, then compare prompt versions.
  `promptHash` is the first 12 hex characters of the SHA-256 of the JSON
  prompt parts. Results were reused across iterations only for unchanged
  final prompt parts, with reruns where they changed. Eight v115 English
  recommendation runs were replaced after correcting a fixture localization
  bug; the evaluation builder had defaulted to Korean. This was not an app bug.
- The comparison contains 128 calls. All 407 evaluation calls including
  discarded variants and challenge cases totaled approximately $0.9511 at
  the app's rates. Only the evaluation key and cache namespace were used.
  No provider responses, raw prompts or account data are in the CSV.

## Rebuilding the inputs

Use the CSV case suffix for task and locale. Resolve the name prefix against
`src/test/fixtures/aiTeamStrategyFixtures.ts`, `aiMcPublishedTeams.json` or
`aiMcExpandedTeams.json`; `kaba` uses `public/help/kabamanda-team.txt`. These
include historical lineups rechecked with M-D data, not a ranking of M-D teams.
For a repeat comparison, freeze the usage snapshot before changing code.

- Zero-based slot 0 by default. Pokemon exceptions: zoroark 3 and
  mugepome-ko 1. General optimization exceptions: kaba and tagerau 1.
- Additions remove slot 5 before preparing candidates; replacements keep
  the entire team and target slot 5 except rios (3).
- The two custom M-D team cases below use HP/Atk/Def/SpA/SpD/Spe order.

<details>
<summary>Custom M-D fixtures (in slot order)</summary>

```text
singles:
greninja-bond @ Focus Sash | Battle Bond | Timid | 2/0/0/32/0/32 | darkpulse, icebeam, sludgewave, surf
latias @ Latiasite | Levitate | Timid | 32/0/0/2/0/32 | mistball, recover, calmmind, mysticalfire
heatran @ Air Balloon | Flash Fire | Modest | 32/0/0/32/2/0 | earthpower, flashcannon, stealthrock, magmastorm
rillaboom @ Choice Band | Grassy Surge | Adamant | 32/32/0/0/0/2 | grassyglide, uturn, highhorsepower, woodhammer
primarina @ Assault Vest | Torrent | Modest | 32/0/0/32/2/0 | moonblast, sparklingaria, aquajet, flipturn
regieleki @ Choice Specs | Transistor | Timid | 2/0/0/32/0/32 | voltswitch, thunderbolt, hyperbeam, thundercage

doubles:
tatsugiri-stretchy @ Tatsugirinite | Commander | Timid | 2/0/0/32/0/32 | muddywater, protect, dracometeor, icywind
dondozo @ Leftovers | Unaware | Adamant | 32/32/0/0/2/0 | orderup, protect, wavecrash, earthquake
heatran @ Heatranite | Flash Fire | Modest | 32/0/0/32/0/2 | heatwave, earthpower, flashcannon, protect
whimsicott @ Focus Sash | Prankster | Timid | 2/0/0/32/0/32 | tailwind, moonblast, encore, protect
regidrago @ Dragon Fang | Dragon's Maw | Modest | 2/0/0/32/0/32 | dragonenergy, earthpower, dracometeor, protect
rillaboom @ Assault Vest | Grassy Surge | Adamant | 32/32/0/0/0/2 | fakeout, grassyglide, woodhammer, uturn
```

</details>

## Quality findings and limits

- Low responses with any audit warnings before review fell from 13 to 10;
  after review, 7 to 6. Medium went from 1 to 2. The CSV records counts per
  response (rawWarnings, warnings); the table counts responses with any
  remaining warning. No response was rejected or generated card removed in
  these pairs. Generated cards: low 111 to 107, medium 24 to 20.
- In low Korean runs, 6/26 to 0/26 contained three consecutive Latin letters
  in paragraphs, card titles or reasons (latinKo). This catches terms like
  "Stat Points" and "shortlist", not every translation error. The heading
  is excluded.
- In low runs 41/50 to 49/50 case-specific keyword groups were present.
  Examples: Commander plus action and switch restrictions, Order Up plus
  Speed, Illusion plus party order, and sand plus Focus Sash. Both new
  Commander summaries named Order Up and explained the partner-form boost;
  both old ones omitted the move. The remaining literal Mega Latias miss
  used a different phrasing for Mega Evolution. CSV checks counts groups;
  missing lists absent groups separated by pipes. Blank means unscored
  for medium. These are coverage checks on development cases, **not**
  accuracy percentages, blind human preferences or proof of causation.
- Real errors remain. In low froslass-team-ko round 1 the prose incorrectly
  assigned Fire/Rock resistances. In kiran-optimization-ko round 2 the
  title correctly allocated new points but the reason implied an existing
  offensive investment. A medium audit misattributed Dragon Energy without
  doing so in the visible explanation. Verify owner, recipient and form
  against deterministic facts before relying on a natural-language claim.

## Selection and verification

- Shorter generic instructions missed useful interactions. A compulsory snow
  discussion displaced the Beat Up / Rage Fist sequence in a challenge case.
  After narrowing the trigger, the replay discussed move order, friendly
  damage and reset. The extra 23 challenge inputs are not pooled into the
  paired results, and not every intermediate response was rerun on v116.
- A narrower output schema saved 10,494 input tokens across 27 cases but
  only about 1% in estimated cost, while remaining warning cases rose from
  2 to 6. It was dropped. Restoring explicit keys for defensive coverage
  alone did not improve the warning count on 20 low team runs (4 each),
  still produced a wrong immunity claim and cost more. Keep compact rows.
- On the same 50 updated requests, expanding both serializers reproduced
  the same data, including owner associations. No mutation or difference
  across a JSON round trip was observed. Local counts of the prompt parts
  did not increase in any case. The preflight input estimate was 427 tokens
  above the provider count in all 64 v116 runs. Do not hard-code that
  offset: framing, schema and model behavior can change.
- Regression coverage includes schema-safe packing and expansion, field
  effects, exact-form abilities, mechanic checks by scope, Korean labels and
  evaluation locale handling. Full tests: 1,555 passed in 174 files. The
  Cloudflare build and Wrangler dry run passed. Lint passed excluding the
  pre-existing untracked scratch file `.tmp/md-luna-1225/qa.ts`.
