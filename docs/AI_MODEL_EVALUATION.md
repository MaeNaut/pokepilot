# PokePilot Model Evaluation

## v121 vs v122: M-D public teams (December 27, 2026 UTC)

**Local experiment, not a release decision.** Specific explanations improved
but were not reliable enough to replace the public examples. Do not infer
overall accuracy from two hand-picked teams. The release decisions below
describe earlier iterations.

[77 per-response grades, costs and hashes](evaluations/md-luna-low-v121-v122-2026-12-27.csv).
Fresh Korean GPT-6 Luna low calls (default tier, 8,000 output cap, evaluation
cache namespace, no retries). The old adapter was frozen before changes.
Original requests matched the published input hashes. Version order alternated
by scope and round, with up to three calls in flight, not shared random seeds.
Both versions used the same six builds per team. ST/SP changed from 48 to 56
current defensive rows in v122; DT/DP/DO had identical raw inputs. For DR,
the original sixth slot is empty and both arms use corrected candidate form
stats (female Indeedee base Speed 85, not a guaranteed effective Speed tie).
SL is five extra v122 team runs on the exact 48-row ST-v121 request,
excluded from every paired result. The comparison includes input changes
and instructions together; it cannot attribute the gain to either alone.

Grades were assigned from original paragraphs and recommendation text with
version labels hidden. Each column counts explicit coverage of that relationship,
not a full response pass. Empty numeric cells are out of scope. Unrelated mistakes
do not erase a valid explanation. A different switch or selection is not an error.
No rubric, sample answer, team-specific lookup or text substitution was added to
model inference. The two resulting article sets remain unedited.

| Team explanation (10 runs per format per version) | v121 | v122 |
| --- | ---: | ---: |
| Singles: any reciprocal pair, exploratory | 0 | 10 |
| Primarina for Mega Golisopod's Fire weakness | 0 | 3 |
| Both directions, including Grass or Poison in return | 0 | 1 |
| Heatran for Latios / Latios for Heatran / both | 1 / 0 / 0 | 0 / 2 / 0 |
| Electric weakness lost / explicitly neutral / neutral plus stay vs switch | 0 / 0 / 0 | 1 / 0 / 0 |
| Doubles: Fairy blocks Dragon and Gholdengo can hit it with Make It Rain | 0 | 4 |
| Steel resists Dragon and Charizard can hit it with Fire | 0 | 1 |
| Both barriers with distinct answers in the same response | 0 | 1 |
| Sneasler's Fighting and Poison attacks mapped to Steel and Fairy | 0 | 0 |

The exploratory pair count accepts different legal forms at different times if
stated, and requires an incoming type in each direction for the same two team
members. Most pairs involved Garchomp. SL also produced 5/5 such pairs,
but 3/5 warnings. One DT-v122 reply grouped Steel and Fairy under Make It
Rain. It earned barrier recognition only, not the two countermeasures.

- SP/DP: three individual reports per version on Golisopod and Regidrago.
  No complete Electric decision or two-barrier explanation. One SP-v122
  described losing the weakness without the multiplier and decision.
- DR: five sixth-slot recommendations per version. Indeedee-F was discussed
  5 vs 3 times. Explicit terrain replacement in both directions in the same
  reply: 0 vs 0. A generic last-setter remark alone did not earn both directions.
- DO: five Sneasler optimizations each. Own Close Combat drop and White Herb:
  3 vs 5. Opposing stat drop, consumption and Unburden: 0 vs 0.
  Also absent from the doubles team reports.

All 77 calls had distinct response IDs. The reviewed public objects matched
the returned analysis objects exactly. Internal grounding warnings affected
3/36 vs 7/36 paired responses (team only: 2/20 vs 6/20). These include
mistaken slot/form references and treating a temporary item immunity as an
intrinsic one; audit consistency and prose accuracy are distinct. The CSV
records raw and remaining audit counts separately. Its hashes cover the
published input, actual analysis request, prepared prompt parts, model output
and public analysis respectively, using SHA-256 of compact JSON.

Mean team input/output went from 14,046/2,044 to 15,909/2,267 tokens.
Mean team cost went from $0.002079 to $0.002346 (+12.8%). Median team wall
time was 12.08s vs 15.60s under concurrent load. Total estimated costs from
SDK usage and the repository rate table were $0.081167 vs $0.088828
(36 each), plus $0.012195 for SL: $0.182191 of a $0.25 cap. Without cache
discounts or writes the paired costs would be $0.093950 vs $0.102681.
These estimates are not reconciled invoices.

## v120 vs v121: five fresh paired rounds (December 27, 2026 UTC)

**Release decision: retain v121 on Luna low and pause prompt changes.**
The earlier 6/8 vs 3/8 result did not repeat. This selection preserves
the evidence-only approach, not a proven quality or cost advantage.
The evaluation itself did not change production. The single-run decisions
below describe the experiments before this release decision.

[80 blinded grades, reasons, usage, and hashes](evaluations/md-luna-low-v120-v121-repeat-2026-12-27.csv).
Five new calls per version and case; the previous 16 responses do not
count. Verified archived input, prompt, full SDK request and schema
hashes for both versions before dispatch. Same model (`gpt-6-luna` low),
default tier, 8,000 output limit, explicit 30-minute caching and evaluation
namespace. Shuffled case order per round; each pair launched together,
with 20 first launches per version. Evaluation credential only. 80/80
completed without retries; all 80 public outputs were distinct and
unchanged by display validation. All 153 cards survived.

One reviewer scored original paragraphs and cards by case and random ID
before joining version, usage, time or validator results. Familiar cases;
the wording could hint at a version. F0 = explicit factual error, F1 =
material ambiguity or unsupported condition, F2 = no concrete issue found.
D0 = unusable, D1 = incomplete, D2 = a specific decision and tradeoff.
Ready = F2 + D2, valid final audit, no lost cards. This is a strict review
threshold, not an API success rate. Notes and tags identify salient issues,
not every claim. No answer key or grading hint was added to either request.

| Case (ready out of 5) | v120 | v121 |
| --- | ---: | ---: |
| Singles sand team | 3 | 1 |
| Doubles replacement | 0 | 1 |
| Singles addition | 4 | 4 |
| Charizard optimization | 1 | 3 |
| Salamence optimization | 4 | 4 |
| Snow / Trick Room team | 0 | 2 |
| Pelipper | 4 | 5 |
| Hisuian Zoroark | 3 | 1 |
| **Total** | **19/40** | **21/40** |

By round: 3:3, 3:6, 4:4, 4:4, 5:4. Of the 40 pairs, 12 both passed,
12 both failed, 7 only v120 passed and 9 only v121 passed. Paired exact
McNemar two-sided p = 0.804; swapping the five results together within
each case (256 sign flips) gives p = 0.813. The +5 percentage point
difference has an exploratory 95% case bootstrap range of -15 to +25 pp
(all 8^8 resamples of paired case totals). This is neither equivalence
nor a general estimate beyond these eight cases.

- Repeat disagreement: v120 28/80 and v121 32/80 unordered within-case
  comparisons (5 choose 2 per case); pooled 37.5%. Across versions it was
  78/200 = 39.0% (5 x 5 per case). These overlapping comparisons are
  descriptive, not independent trials. Six and seven cases, respectively,
  had both passes and failures.
- Under a no-version-effect model drawing two results without replacement
  from each case's ten ratings, the exact probability of a gap of at least
  three passes in either direction in one eight-case round is 14.9%.
  This contextualizes the previous gap, not the probability it was random.
- Item discussion in the same open-slot case: both arms proposed
  Skeledirge in all five answers. v120 correctly flagged its Leftovers
  clash with Hippowdon once and omitted it four times. v121 addressed
  it five times, four consistently and once contradicting itself. No
  unsupported duplication of Assault Vest or Choice Specs recurred.
  This is one roster, not five different item tests.
- No direct random or conditional targeting discussion in 30 relevant
  responses (Uproar selected; Outrage, Mirror Coat and Thrash optional).
  No quality inference on that feature. Pelipper's Surf reach was
  discussed correctly in 3/5 vs 2/5; the other five did not discuss reach.
  The two weak areas across both versions were replacement decisions
  (1/10) and snow-team sequencing and positioning (2/10).

| Metric | v120 | v121 |
| --- | ---: | ---: |
| F0 / F1 / F2 | 11 / 8 / 21 | 10 / 8 / 22 |
| D2 | 36 | 38 |
| F2 and D2 before audit | 19 | 22 |
| Responses with raw / final audit errors | 3 / 2 | 2 / 1 |
| Ready requiring clean raw audit as well | 19 | 20 |
| Allow F1, retain D2 and final checks | 25 | 29 |
| Retained / supplied cards | 80/80 | 73/73 |
| Input / output tokens | 821,125 / 50,162 | 835,285 / 49,825 |
| Cache read / write tokens | 159,285 / 9,985 | 175,880 / 0 |
| Total USD at project rates | 0.093107475 | 0.092611800 |
| Total USD ignoring cache | 0.107193500 | 0.108441000 |
| Median elapsed seconds | 10.10 | 9.45 |

Combined estimated USD 0.185719275; largest settled spend plus outstanding
worst-case reservations USD 0.207211895, below USD 0.25. Cache conditions
differed; the small cost difference reverses without caching. Usage-based
estimates, not an invoice. No change to public text, selected model, or
prompt. Next use held-out cases where the choice actually hinges on item
ownership, target selection, or simultaneous field positions; avoid
inserting the desired answer or rewriting output.

## v121: item provenance and target selection (December 27, 2026 UTC)

**Decision: local experiment, not a general upgrade over v120.** The item
claims improved on one matched shortlist. None of the relevant random
or conditional moves was discussed. The overall ready count fell in
this sample. Do not infer a causal change from eight single draws.

[Inventory](../server/pokepilotBuildFacts.ts) lists normalized item IDs
for current slots and separates each proposal's sample item, observed
alternatives, mode and target slot. No duplicate verdict, preferred
substitute or verdict-dependent hint is sent. Item legality at apply time
remains separate. [Target facts](../server/pokepilotTurnFacts.ts) use
the local M-D catalog's full descriptions and priorities for `randomNormal`
and `scripted`. The mapper preserves the difference between a random foe,
an effect-defined target and a freely selected adjacent target. Legacy
tags can be refined without mutating the request. Current moves, options
and opponent pools are separate; presence in a pool is not ownership.
No output rewrite, response-schema change or model switch.

### Paired Luna low evaluation

[Scores, review notes and usage](evaluations/md-luna-low-v120-v121-2026-12-27.csv).
Archived v120 vs eight new v121 calls, one per request without retries.
Same request and output schema hashes, `gpt-6-luna` low, 8,000 output
tokens maximum, standard tier with explicit 30-minute caching. Four
scopes, four singles and four doubles, four English and four Korean,
no matchup generation. Usage-based estimates at project rates, not invoices.

| Metric | v120 | v121 |
| --- | ---: | ---: |
| Completed / attempted | 8/8 | 8/8 |
| F2 and D2 before checking evidence links | 6/8 | 4/8 |
| Ready (original and displayed) | 6/8 | 3/8 |
| F0 / F1 / F2 | 1 / 1 / 6 | 1 / 3 / 4 |
| Raw / final audit errors | 0 / 0 | 1 / 1 |
| Cards retained | 15/15 | 15/15 |
| Input / output tokens | 164,225 / 10,114 | 167,057 / 9,830 |
| Cache read / write tokens | 23,869 / 9,985 | 25,031 / 10,145 |
| Estimated USD, total | 0.019580915 | 0.019621535 |
| Estimated USD, ignoring caching | 0.021479500 | 0.021620700 |
| Median / mean seconds | 10.28 / 10.56 | 10.19 / 10.18 |

Same rubric as below, prior ratings unchanged, one non-blind reviewer.
F1 covers a material ambiguity or missing condition, not a proven error.
Ready requires F2, D2, valid final audit and no dropped cards.

- Both versions selected the same three additions. Only Skeledirge's
  Leftovers overlapped Hippowdon. v121 explicitly cleared Primarina's
  Assault Vest and Gholdengo's Choice Specs, avoiding v120's two false
  positives. It still described Gholdengo as slow in prose and mid on
  the card. These are three item checks within one response, not three
  independent generations.
- The other F1 cases were ambiguous attribution of Competitive's stat
  drop and omitting quarter damage through protection for Mega Golurk.
  Pelipper's Surf was the clear error: both sides can be in range, but
  the supplied singles setup has no active ally. Zoroark's Speed was
  correct; a second card naming Gardevoir lacked its own evidence link.
- Uproar was selected. Outrage, Thrash and Mirror Coat were only options.
  Neither silence nor input coverage demonstrates better model reasoning.
  A separate 40-way input check covered the ten moves across both
  formats and legacy/current tags, against the local reference.
- Eight v121 public analyses matched their originals exactly. Offline
  replay preserved 301 prior outputs (694 paragraphs, 634 cards) and
  round-tripped 30 requests including 33 roster positions and 180
  candidate samples. [Regression tests](../server/pokepilotGrounding.test.ts)
  also cover conflicting tags and exact and meta opponent pools.

## v120: source mechanics, model-written advice (December 27, 2026 UTC)

**Decision: keep Luna low.** The matched sample improved, but the model
still produced an incorrect item conflict and ambiguous role attribution.
Do not treat an omitted claim as a confirmed mechanics fix.

[Turn facts](../server/pokepilotTurnFacts.ts) index the battle catalog's
target ranges separately for selected moves and options. Range is not the
same as occupied positions, damage or safety. For relevant fields, supply
the catalog description and link automatic sources to their slot and
form. The model must connect exceptions to actual types, abilities and
items. No case-specific answer, chosen partner or list of immune team
members is supplied. Regenerate the local projection from the checked-in
Champions catalog with
`node scripts/generate-showdown-catalogs.mjs --reference-only`.

The server no longer appends explanatory prose. It validates the response
and checks actionable IDs; it does not replace a title or author an
alternative plan. The UI preserves model order and wording. Existing
legality checks, including the duplicate-item guard, remain separate.
See the [grounding tests](../server/pokepilotGrounding.test.ts).

### Matched Luna low evaluation

[Per-case data](evaluations/md-luna-low-v119-v120-2026-12-27.csv) compare
eight archived v119 generations with eight new v120 calls. Same M-D
request objects and output schemas (checked by hash), four scopes, four
singles and four doubles, four English and four Korean. No matchup calls.
Both runs used `gpt-6-luna`, low effort, standard tier, explicit 30-minute
caching and an 8,000-token output cap. One call per case, no retries.
Usage-based costs at project rates are estimates, not invoices.

| Metric | v119 | v120 |
| --- | ---: | ---: |
| Completed / attempted | 8/8 | 8/8 |
| Original text ready | 3/8 | 6/8 |
| Displayed text ready | 3/8 | 6/8 |
| Audit errors before normalization | 1 | 0 |
| Final quality warnings | 0 | 0 |
| Cards retained | 15/15 | 15/15 |
| Input / output tokens | 167,316 / 10,599 | 164,225 / 10,114 |
| Cache read / write tokens | 27,138 / 14,918 | 23,869 / 9,985 |
| Estimated USD, total | 0.01996163 | 0.01958092 |
| Estimated USD, ignoring caching | 0.02203110 | 0.02147950 |
| Median / mean seconds | 10.39 / 11.17 | 10.28 / 10.56 |

The v119 scores and rubric below were retained. Ready requires F2, D2,
a valid final audit and no dropped cards. One non-blind review of one
sample per known request is not an accuracy estimate or an ablation.

- Pelipper explicitly distinguished Surf hitting allies in doubles from
  having no adjacent ally in singles. It omitted the rain refresh detail.
- The sand plan correctly named Primarina and Meowscarada as exposed.
  It did not expressly confirm Steel immunity or the Focus Sash condition.
- Charizard acknowledged zero initial allocation. The new cards use
  correct base stats but do not label the form; treating that omission
  as material would lower the result to 5/8. Salamence distinguished
  both forms. Zoroark explicitly stated 232 Speed after Choice Scarf.
- The snow plans specified two complete lineups but did not revisit
  Instruct timing. The replacement text still blurred who sets sand.
- The addition text caught the real Leftovers collision but invented
  Assault Vest and Choice Specs conflicts, contradicting its own cards.

All eight new public analysis objects matched model output exactly.
Separate offline replay preserved the original text and order of 293
archived responses (676 paragraphs and 619 cards), including the eight
v119 cases. Of those, 264 previously received deterministic notes. Replay
checks preservation, not the quality of a new generation.

Coverage check: 954 catalog entries have a normalized target, 19 field
records include their source descriptions, and all ten automatic field
abilities recognized by the calculator resolve to a reference. A missing
`allies` category was added after generation; all eight submitted prompt
hashes still match. These are coverage counts, not proof of all targeting
semantics: the shared normalizer collapses `randomNormal` into
`any-adjacent` and `scripted` into `field`. The index alone cannot establish
who is chosen for those moves. Future changes to those categories need a
new comparison; the current eight were not regenerated.

## v119: evidence without rewriting advice (December 27, 2026 UTC)

**Decision: keep Luna low and evaluate v119 locally.** Provide calculated
facts, not a scripted conclusion. Do not count fewer audit warnings as proof
that the prose is correct. No model, output cap, pricing or schema changes.

The model receives item-adjusted Speed, turn-order assumptions, weather
entry rules, candidate-specific Mega stats and item conflicts with unused
usage options where available. The server displays validated selections
from the model and appends factual notes on defenses, item conflicts and
set changes. It does not choose a lead, select a substitute item, rewrite a
sentence or replace a recommendation title. A duplicate item still blocks
applying the conflicting sample. See [regression tests](../server/pokepilotGrounding.test.ts).

### Paired Luna low evaluation

[Per-case scores and token counts](evaluations/md-luna-low-v118-v119-2026-12-27.csv)
compare eight archived v118 calls from December 26 UTC to eight new v119
calls, once each, without retries. Same M-D requests and response schemas
(verified by hash), model `gpt-6-luna`, low effort, 8,000-token output cap,
standard tier and explicit 30-minute caching. Four scopes, both languages
and formats; no matchup generation. Prices are estimates from recorded API
usage and project rates, not invoices. Only the v119 calls were new.

| Metric | v118 | v119 |
| --- | ---: | ---: |
| Completed / attempted | 8/8 | 8/8 |
| Original text ready | 1/8 | 3/8 |
| Displayed text ready | 2/8 | 3/8 |
| Audit errors before normalization | 3 | 1 |
| Final quality warnings | 3 | 0 |
| Cards retained | 15/15 | 15/15 |
| Input / output tokens | 164,933 / 10,291 | 167,316 / 10,599 |
| Cache read / write tokens | 27,020 / 14,582 | 27,138 / 14,918 |
| Estimated USD, total | 0.01957155 | 0.01996163 |
| Estimated USD, ignoring caching | 0.02163880 | 0.02203110 |
| Median / mean seconds | 7.83 / 9.03 | 10.39 / 11.17 |

Scoring: F = no concrete factual issue spotted (2), unclear or unsupported
condition (1), or clear error (0). D = specific decision with a tradeoff
(2), incomplete (1), or unusable (0). Ready requires F2, D2, valid normalized
audit and no dropped cards. Score the model text separately from what the
server shows. The original v118 scores came from the earlier blind review;
v119 was reviewed with the version known. One reviewer, one generation per
case, different timing and concurrency. Not a statistical or latency claim.

| Case | v119 assessment |
| --- | --- |
| Salamence | Pass. The original title and tradeoff now agree. v118 only passed after the code replaced its title. |
| Snow team | Pass. Different lead, correct setup action cost. The prior-turn Blizzard example informs how we read the Instruct condition; a stricter same-turn reading would reduce the total to two. |
| Hisuian Zoroark | Pass. Correct Scarf ordering, no fractional stat; the model did not quote the supplied 232. |
| Excadrill replacement | Hold. Removing the Sand Rush partner does not remove Tyranitar's weather. The wording blurs that distinction. |
| Addition | Hold. The app flags duplicate Leftovers but the advice leaves it unresolved. Normalization linked Sparkling Aria to Primarina's supplied moves without changing the text. |
| Charizard Y | Hold. Both forms' stats are correct; the title suggests keeping an allocation that starts at zero. |
| Sand team | Hold. Complete choices but wrongly assigns sand damage to Steel-type Lucario Mega Z. |
| Pelipper | Hold. Rain timing is correct, but Surf targets all adjacent Pokemon, not just foes. |

### Replay, not new generations

Replayed 285 distinct saved, valid request/response pairs across 30 inputs
against the frozen v118 renderer. All 658 original paragraphs stayed in
order. All 604 card titles and reasons survived intact (55 titles had been
replaced by v118); 180 reasons gained separate factual notes. Ordered IDs,
priorities and audit diagnostics matched on every pair, including the same
26 warnings. Results passed validation and repeated composition was stable.
All 30 packed model inputs expanded back to the requests. Serialized prompt
characters increased 0.89% in aggregate, not a billed-token measurement.
Raw analysis records remain outside the repository.

## Luna low: structured inputs vs v116 with calculated copy (December 26, 2026)

**Decision: keep v118 locally for evaluation.** Naming the subject and
separating immunities helped on known cases. Do not treat audit improvements
as a win for every scope, especially sample recommendations.

[New calls and v116 replay metrics](evaluations/md-luna-low-v118-2026-12-26.csv)
use the same 30 M-D inputs, two rounds, language, rules, model and output
schema as the [previous comparison](evaluations/md-luna-low-v116-v117-2026-12-26.csv).
No matchup calls. For v116 + copy we ran the v117 display code on the **same
60 saved v116 outputs**. This changes neither provider cost nor model behavior.
It added 40 summaries, 18 candidate notes and four sample titles without
repairing any prose or changing recommendation IDs, order or audit results.
The v117 comparison also reuses the 60 previous calls. v118 has 52 fresh
team, Pokemon and recommendation calls plus eight fresh calls for the selected
sample format. All 60 prompt hashes match the final builder. Versions were
not interleaved this time; cache, timing and generation noise can differ.

| Per 60 results | v116 + copy | v117 | v118 |
| --- | ---: | ---: | ---: |
| Calls flagged before / after audit normalization | 16 / 12 | 8 / 6 | 9 / 4 |
| Individual errors after normalization | 16 | 16 | 6 |
| Team / Pokemon / recommendation / sample calls flagged | 8 / 4 / 0 / 0 | 3 / 3 / 0 / 0 | 2 / 2 / 0 / 0 |
| Tactical keyword groups found (not correctness) | 47/50 | 47/50 | 48/50 |
| Selected Pokemon title matches | 14/14 | 13/14 | 14/14 |
| Retained / supplied cards | 121/121 | 117/117 | 123/123 |
| Calculated type entries matching recomputed profiles | 312/312 | 312/312 | 314/314 |
| Mean input / output tokens | 18,501 / 1,497 | 18,496 / 1,554 | 18,914 / 1,518 |
| Median / mean elapsed seconds | 12.84 / 11.76 | 12.84 / 12.66 | 12.09 / 12.19 |
| Estimated USD with cache | 0.128286 | 0.129996 | 0.131689 |
| Estimated USD without cache | 0.155903 | 0.157590 | 0.159037 |

- Against v116 + copy, ten pairs lost a warning and two gained one. All four
  v118 warnings came in round two. Mean input grew 413 tokens; estimated
  spend rose 2.65%. Median time fell, but only 27/60 pairs were faster.
- The current owner index ties each selected move and defense to its user,
  separate from projected Mega forms. Both v118 Korean Pelipper runs named
  Archaludon as the Electro Shot user, matching v116 and fixing the two v117
  misses. Both v118 Kaba addition runs described Fighting and Flash Fire
  immunities correctly for the recommended sets. Both older versions called
  immunities resistances. Candidate choices differed; this is not a fixed-card test.
- Remaining visible mistakes include Hippowdon described as weak to Fighting
  (kaba-team-en R2), Blizzard hitting allies (snow-trickroom-team-ko R1) and
  English "roster" in 3/28 Korean responses. Calculated entries were checked
  against app mechanics, not external game data; they cannot certify nearby prose.

### Sample input probe

Four sample cases twice each. The signed final stat delta trial ($0.015170)
and the paired points + stats trial ($0.015479) each described Salamence's
144 to 130 Special Attack as retained once. The selected before/after format
($0.015418) got that loss and unchanged Speed 167 right twice, and identified
zero investment on both Floette runs. However, kiran-optimization-ko R1
invented Attack investment on Charizard despite all candidates having zero
Attack points. None of the three trials triggered an audit warning here.
This was an exploratory choice on the same cases, not independent validation.
Retest on unseen spreads before claiming a sample-quality gain.

76 new calls total, estimated $0.162338 at app rates, including both discarded
trials. CSV variant 118 is the final local configuration; sample-delta and
sample-paired are probes, not extra replicates. Join on id and round. Fields
ending in 116 describe offline display output. latin flags runs of three or
more ASCII letters in Korean prose for manual review. Other fields follow
the v116/v117 key below.

## Live Luna low A/B (December 26, 2026, v116 vs v117)

**Decision: keep the calculated facts, but do not promote v117 as a model
quality improvement.** The app adds accurate facts without preventing the
model from making conflicting claims. Test v116 instructions plus the v117
renderer separately before changing the production prompt.

[Per-call metrics](evaluations/md-luna-low-v116-v117-2026-12-26.csv).
120 new successful evaluation requests to GPT-6 Luna low, two rounds per
version and case. No production keys or player requests. The 27 primary
cases match the earlier 54 v116 low prompt hashes. Three additional team
cases test known failure patterns (self-weather, snow-trickroom and zardwile),
using the same final v116 builder rather than draft experiment instructions.
Within each pair the serialized roster, candidates, language, effort and
schema were held constant. The first version queued alternated by case and
reversed in round two. Up to four requests ran concurrently; cache keys were
separate by core version. This is a reused diagnostic set with repeated
measures, not a representative sample of users or an independent accuracy test.
No matchup runs. Each arm has 24 singles, 36 doubles, 28 Korean and 32 English.

| Metric (60 calls per arm) | v116 | v117 |
| --- | ---: | ---: |
| Calls with post-normalization audit errors | 12 | 6 |
| Individual post-normalization errors | 16 | 16 |
| Primary tactical keyword groups found in raw text | 47/50 | 47/50 |
| Retained / supplied cards | 121/121 | 117/117 |
| Selected Pokemon title matches | 14/14 | 13/14 |
| Mean input / output tokens | 18,501 / 1,497 | 18,496 / 1,554 |
| Median / mean elapsed seconds | 12.84 / 11.76 | 12.84 / 12.66 |
| Estimated USD with cache | 0.128286 | 0.129996 |
| Estimated USD, treating all input as ordinary | 0.155903 | 0.157590 |

Ten pairs lost a warning and four gained one. In v117, 11 errors originated
in a single protect-ace-team-ko response (round 2), including related plan
index errors. These counts are not user-visible error rates. v117 was cheaper
in 28/60 pairs and faster in 24/60. Overall estimated spend rose 1.33%.
Both arms together cost an estimated $0.258282 using returned usage and the
[app rates](AI_MD_PROMPT_REVIEW_2026_12_26.md); this is not an invoice.

| Scope | Pairs | Warned v116 / v117 | Median seconds v116 / v117 | Total USD v116 / v117 |
| --- | ---: | ---: | ---: | ---: |
| Team | 26 | 8 / 3 | 15.14 / 15.84 | 0.051818 / 0.052732 |
| Selected Pokemon | 14 | 4 / 3 | 10.79 / 10.49 | 0.022587 / 0.022210 |
| Addition or replacement | 12 | 0 / 0 | 7.61 / 9.29 | 0.039099 / 0.040343 |
| Sample | 8 | 0 / 0 | 7.54 / 7.08 | 0.014782 / 0.014712 |

### What changed on screen

- v117 added 40 team or selected-Pokemon summaries and 18 candidate notes.
  All 278 named summary entries and 34 candidate multipliers matched profiles
  recomputed from the forms, types and abilities using the app's mechanics.
  This checks rendering, not the underlying game database. Six sample headings
  were computed (five point changes, one nature-only change). Both versions
  handled the previously failing Kiran Charizard zero allocation in both rounds.
- As a control, applying the renderer offline to the fresh v116 outputs yielded
  the same counts of correct type entries. Neither arm triggered a targeted
  narrative repair. The five historical corrections below do not imply that new
  conflicts are automatically fixed.
- Manual examples, not exhaustive: in v117 round 1, zardwile-team-en called
  base Garchomp Ground-immune; snow-trickroom-team-ko treated Inner Focus
  Oranguru as Electric-immune. Neither was flagged. In md-singles-team-ko
  round 2, Primarina was grouped with Bug weaknesses despite resisting Bug.
  In kaba-addition-en round 2, the Heatran note correctly says Fire immunity
  but the reason describes a resistance. Both versions conflated resistance
  with an immunity in this case family (e.g. Skeledirge against Fighting).
- In mugepome-pokemon-ko the selected slot is Pelipper. v116 kept the subject
  and Electro Shot owner straight twice. v117 focused on Archaludon in round 1
  while the appended profile described Pelipper, then implied that Pelipper
  could use its ally's Electro Shot in round 2. In tagerau-optimization-en
  round 1, v117 called Special Attack retained at 130 despite a 144 to 130
  change. v116 correctly noted the loss. Final stats and points are separate.
- Prioritize binding the focus and move owner explicitly, separating immunity
  from nonzero resistance in candidate evidence, and removing duplicate
  factual prose rather than growing sentence-specific replacement rules.

CSV: pair by id and round. in/read/write/out/reasoning are tokens; cache reads
and writes are subsets of input, reasoning is part of output. cost and flat
are USD; ms is client elapsed time. rawWarn/warn are binary indicators before
and after private audit normalization; auditN counts remaining errors.
hits/n/missing reuse the v116 keyword checks (n=0 means unscored). rawChars
and shownChars count paragraph/card text before/after composition. edited
counts changed prose, excluding appended notes and generated titles. wrongTarget
checks the selected-Pokemon title only. spreadCards counts cards with point
changes. summary and notes count added profile sections and candidate notes.
hash is the first 12 hex digits of the prompt-parts SHA-256.

## Code-rendered facts (December 26, 2026, v117)

The [v116 Luna review](AI_MD_PROMPT_REVIEW_2026_12_26.md) measured model outputs.
This follow-up replayed saved evaluation inputs and raw outputs through the
old and new review paths, without calling the provider or changing user history.
The new instructions reserve defensive summaries and sample investment changes
for the app. The replay tests the renderer, **not** new model behavior or cost.

| Archive | Team | Pokemon | Add/replace | Samples | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| M-C | 134 | 210 | 196 | 188 | 728 |
| M-D | 171 | 88 | 90 | 58 | 407 |
| Total | 305 | 298 | 286 | 246 | 1,135 |

- 610 Korean and 525 English responses, including repeats and rejected
  experiments. The 64 selected v116 outputs are a subset of the 407, not
  another batch. Original input and output objects, raw/normalized audit
  diagnostics, warning codes, retained IDs, priority and order were unchanged.
  The existing filter discarded the same one invalid card in both paths.
- 603 roster summaries and 663 candidate notes were composed from profiles.
  Of 429 sample cards, 242 had a different nature or allocation and received
  a generated heading. Including the actual move swap or item when relevant
  removed all 29 observed duplicate headings within the same sample result.
- Checked all five edits to existing prose: the reversed Fire/Rock pair and
  the zero-investment Charizard claim in the selected v116 set, plus three
  incorrect immunity claims in discarded variants. These are known examples,
  not an estimate of how many errors remain in free text.
- All 1,135 results passed schema and history round trips, including 2,443
  retained actions. Recomposition was idempotent. Candidate IDs, saved sample
  data and application patches matched. Matchup cards were tested separately
  with fixtures because the replay corpus did not contain matchup responses.
  Ongoing tests: `server/pokepilotAnalysisCopy.test.ts` and
  `src/components/CopilotOptimizationRecommendation.test.ts`.

> Historical evaluation record. Many fixtures below use Regulation M-B because
> they were captured before the M-C launch. Hosted analysis uses the Cloudflare Worker endpoint
> `/api/pokepilot/analyze`; do not use legacy Vercel/Netlify references in this
> document as deployment instructions.
> Older fallback/cache and price display descriptions are historical. See
> [analysis operations](ANALYSIS_OPERATIONS.md) for the active hosted policy:
> sign-in, free Luna low within service limits, account-scoped results and
> explicit failures. Evaluation measurements retain their original settings.

## Purpose

### Preflight Estimates (October 15, 2026, historical)

The following describes the October evaluation, not the current client.
The free analysis dialog now shows remaining calls and a duration range based
on the Luna low measurements below. It no longer estimates price or loads a
tokenizer. The Worker independently reserves a cost bound before dispatch.

The confirmation menu no longer uses fixed time/cost numbers. It prepares the
complete request (including recommendation/optimization candidates) before
confirmation, then counts the same common/scope/locale/compressed-data text as
the provider path, plus the grounded output schema, in a lazy browser Worker.
`server/pokepilotPromptParts.ts` is shared with the actual provider request;
confirmation submits that prepared snapshot, with the existing save/auth and
statistics-rollover checks. Opening an estimate neither saves the team nor
calls OpenAI. Cancelling/invalidating the context discards the pending estimate.

Input uses local `js-tiktoken` / `o200k_base` and estimated message framing,
**not** OpenAI's authoritative input-token count endpoint. Model-specific
encoding/framing/schema differences may cause error. Exact future output,
reasoning tokens, cache hits, retries and queue delays cannot be known in advance.
The UI shows approximate total tokens, duration and cost ranges, not a bill or
spending cap. Cache discounts are not assumed; the upper cost includes a possible
write of the common/scope cache prefix using the shared usage price calculator.

Output/duration profiles come from 80 existing published-team v99 runs:
`.tmp/mc-final/v99-fresh-*` (low) and `.tmp/mc-medium/after-medium-*` (medium),
five independent teams for each scope/format/effort cell. Sanitized p20/p80,
median input and reference roster size live in `copilotEstimateProfiles.ts`.
Team output scales by `0.5 + 0.5 * rosterRatio`; other scopes by
`0.8 + 0.2 * rosterRatio`. Duration scales with 15% relative input and 85%
relative output; both receive a 0.75-1.5 safety margin. These weights are
explicit heuristics, not a fitted latency model or confidence interval. Medium
output forecasts are capped at 16k (low 8k). Refresh profiles with new measured
calls as prompts/provider behavior change. Uncalibrated matchup or failed local
calculation displays unavailable, not an invented fallback price.

No new paid evaluation calls were made for this feature. Existing mocked-provider
tests preserve request content; regression coverage includes roster/format/effort,
input growth, cancellation, worker failure, exact prepared-input reuse and the
save-before-AI invariant. The tokenizer is a separate on-demand ~2.4 MB raw worker
asset, not part of the initial application JavaScript.

Verification: 1,444 tests, lint and production build passed. Browser checks covered
Korean low at 360px with no dialog overflow, plus English medium in Chrome.
One intermediate full run intermittently observed two history writes instead of
one in the pre-existing account-lifecycle test; its isolated 19-test file and the
subsequent full run passed. No history/sync code was changed to suppress it.
No commit, push or deployment was performed for this change.

Latest Speed grounding review: [October 15 Speed evidence](AI_SPEED_EVIDENCE_REVIEW_2026_10_15.md). Reused 30 baseline outputs and made 30 new evaluation-key Luna low calls, estimated $0.047909475. Retain shared item-Speed arithmetic with game rounding, correct ties and missing-stat handling (v114/core v13). Do not retain the extra model-bound current/Mega/conditional Speed table: Speed-error responses remained 2/30, all factual-error responses 5/30 -> 4/30, core explanations 22/30 -> 21/30, concerns 15/30 -> 19/30, and observed median latency 13.277 -> 17.880 seconds. This is mixed exploratory evidence, not a causal regression or an accuracy win. Final serializer restores the baseline layout; no deployment was performed.

Latest layout follow-up: [October 14 unified-owner review](AI_UNIFIED_OWNER_REVIEW_2026_10_14.md). Eight selected-Pokemon cases repeated five times per arm produced 80 new evaluation-key Luna low calls, estimated $0.122276075. Adopt one owner-reference layout for all scopes (v112/core v13) for consistency, not as a demonstrated quality upgrade: confirmed-error responses were 7/40 -> 6/40, core explanations 33/40 -> 30/40, and concern responses 20/40 -> 23/40. The predefined hold thresholds were not crossed, but protected setup explanations and remaining factual errors need further work. Input grew 5.18% and estimated billed cost 4.26%. All 1,419 tests, lint and build passed; no deployment was performed. Internal matchup has structural, not paid prose-quality, coverage.

Initial owner/state layout pilot (scope decision superseded by the follow-up): [October 14 owner-binding review](AI_OWNER_BINDING_REVIEW_2026_10_14.md). Sixty new evaluation-key Luna low calls cost an estimated $0.122953005. Keep shared mechanic references beside owners only for team, Pokemon recommendation and sample recommendation (final v111/core v13). Those scopes had 6/21 -> 3/21 confirmed-error responses, but qualitative concerns increased; this is not a general accuracy estimate. Restore selected-Pokemon encoding after lost strategy detail and leave untested matchup unchanged. Input grew 3.51% and estimated billed cost 0.92% in retained scopes. All 1,416 tests, lint and build passed; no deployment was performed.

Latest prompt reduction: [October 14 controlled ablation review](AI_PROMPT_ABLATION_REVIEW_2026_10_14.md). Ninety new evaluation-key Luna low calls cost an estimated $0.20354207. Output/locale deduplication and scope-unused audit deletion were rolled back after factual/strategic regressions. Keep only the Singles Pokemon scope correction (v109/core v13/Pokemon v16): full input fell 2.79% on the isolated replay, without a demonstrated cost, latency or general accuracy improvement. All 1,411 tests, lint and build passed; no deployment was performed.

Latest quality regression: [October 14 current Luna low review](AI_QUALITY_REGRESSION_REVIEW_2026_10_14.md). Thirty current-input calls cover the four main scopes and full-roster replacements; four responses contain confirmed prose errors despite renderable output. A narrow coverage-instruction draft was rejected after a 12-call replay; v103 remains unchanged. Sample cards now show deterministic stat comparisons preserved through history, and the older published-team runner is aligned with product form lookup. Forty-eight total evaluation calls cost an estimated $0.130764085. All 1,410 tests and eight browser layout/history combinations passed. No deployment was performed.

Latest state-data fix: [October 5 recommendation Mega-state review](AI_RECOMMENDATION_MEGA_REVIEW_2026_10_05.md). Prompt v103/recommendation v15 keeps a candidate's current form separate from its held-stone Mega projection, with distinct ability/type evidence. A 24-call fixed-v103 Luna low data comparison cost an estimated $0.053761. Mega-choice explanations became more frequent, but the weather/Solar Beam connection appeared only once and incorrect prose remains. Input grew 1.45% and no-cache equivalent cost 0.92% in this limited mix; this excludes the instruction/schema change. All 1,283 tests, lint and Cloudflare build passed. No deployment was performed.

Previous input adjustment: [October 5 selective Pokemon recommendation input](AI_RECOMMENDATION_SELECTIVE_REVIEW_2026_10_05.md). Keep 30 representative candidates and the expanded sample pool; send at most three relevant alternative moves and two conditional item alternatives per Pokemon. A 24-call fixed-prompt Luna low comparison reduced input by 48.2% and no-cache equivalent cost by 42.7%, without a latency improvement or proven quality gain. A six-call follow-up separates stale fixture roles from current behavior. Thirty calls cost an estimated $0.148146; all 1,269 tests passed. No deployment was performed.

Earlier controlled data trial: [October 5 recommendation data A/B review](AI_RECOMMENDATION_AB_REVIEW_2026_10_05.md). Forty-eight fixed-prompt Luna low calls plus six targeted follow-up calls cost an estimated $0.197158. Expanded sample candidates were used in 9/12 outputs; expanded Pokemon detail did not demonstrate a quality gain despite 125% more input. Contradictory prose remains. A verified Psychic Surge responsibility/terrain-rule input omission was fixed without changing prompts or rewriting results. No deployment was performed.

Latest data expansion: [October 5 recommendation battle-data enrichment](AI_RECOMMENDATION_DATA_REVIEW_2026_10_05.md). Working-tree prompt v102/core v13 (recommendation v14, optimization v36) retains compact input encoding, adds observed move/item/nature/point alternatives, and expands general sample candidates to 24. Eight evaluation-key Luna low smoke calls completed, costing an estimated $0.034770. This verifies the data path, not a general accuracy improvement; manual review still found contradictory prose. No deployment was performed.

Latest architecture/model pilot: [October 4 Sample Recommendation pipeline comparison](AI_SAMPLE_PIPELINE_REVIEW_2026_10_04.md). GPT-6.1 Sol low showed stronger explanations in 18 reviewed outputs; two-stage Luna did not justify promotion. This small pilot does not establish general error rates, and production remains unchanged.
Input-contract follow-up: [sample candidate fixes](AI_SAMPLE_PIPELINE_REVIEW_2026_10_04.md#input-contract-fix-follow-up). That v101/core v12 patch (optimization v35) preserves incomplete baselines, separates numeric stat reductions from loss of a slow role, and labels actual versus requested usage forms. Further Sol testing is deferred; keep Luna low/medium and compact input encoding. No paid generation or deployment was performed for that patch.
Latest controlled comparison: [October 4 input encoding x reasoning evaluation](AI_MC_ENCODING_REVIEW_2026_10_04.md).
Validator follow-up: [October 4 validator and postprocessing review](AI_VALIDATOR_POSTPROCESS_REVIEW_2026_10_04.md). Semantic block rewrites and defensive-subject reassignment have been removed; strict passes still must not be treated as factual-accuracy scores.
Explanation follow-up: [October 4 state and spread review](AI_STATE_TRADEOFF_REVIEW_2026_10_04.md). Three instruction candidates were rejected after 100 low evaluation calls; that experiment retained prompt v100/core v12 and did not establish a solution to the original two wording issues. The subsequent v101 input-contract patch is separate and does not claim a measured prose-accuracy improvement.
Earlier frozen-input comparison: [September 24 GPT-6 Luna low/medium comparison](AI_MODEL_COMPARISON_2026_09_24.md).
Earlier quality-first pilot: [September 19 model comparison](AI_MODEL_COMPARISON_2026_09_19.md).

Use a stable offline team suite to compare hosted models without turning a
single "good answer" into the product's strategy template. The fixtures are
development and regression inputs only. They are not included in production
prompts and are not recommendations shown to users.

The initial suite lives in:

- `src/test/fixtures/aiTeamSinglesFixtures.ts`
- `src/test/fixtures/aiTeamDoublesFixtures.ts`
- `src/test/fixtures/aiTeamStrategyFixtures.ts`
- `src/test/fixtures/aiTeamFixtures.ts`

It contains a balanced 20-team baseline plus four focused strategy regressions:

| Format | Baseline | Focused strategy | Total |
| --- | ---: | ---: | ---: |
| Singles | 10 | 0 | 10 |
| Doubles | 10 | 4 | 14 |
| Total | 20 | 4 | 24 |

Published Singles fixtures come from Season M-3 high-placement Pokepastes.
Published Doubles baseline fixtures come from public Regulation M-B team
pages. Focused strategy regressions may retain an earlier published
Regulation M-A roster when the same legal structure is intentionally evaluated
through PokePilot's current M-B contract; those cross-regulation sources are
called out in fixture notes rather than silently relabeled.
Constructed fixtures are clearly marked and target known failure modes such as
forcing a weather archetype or mistaking Imprison + Trick Room for a friendly
Trick Room mode.

The focused strategy group targets reasoning that requires connecting multiple
sets or battle phases: allied Charm into Contrary Mega Staraptor, a
support-heavy Mega Floette/Mega Delphox ace funnel, Choice Scarf Hisuian
Zoroark triggering a same-turn Round chain through Illusion, and Mega
Froslass manually replacing Mega Charizard Y's sun with Rain Dance. Three use
published complete teams. The Mega Froslass case is explicitly constructed
from a published snow roster and a documented, usage-supported anti-sun move
choice so it cannot be mistaken for an attributed tournament paste.

Every published fixture retains its source URL, author where available,
placement or replica-code notes where available, and retrieval date.

## Fixture Philosophy

A fixture stores:

- the complete Showdown-format team;
- `singles` or `doubles` explicitly;
- source provenance;
- broad identities an analysis may reasonably recognize;
- strategically important observations;
- conclusions that demonstrate a serious misunderstanding.

It deliberately does not store a model answer to imitate. Different useful
analyses may prioritize different matchups, selections, and improvements.

## Production Request Parity

The fixture object is not the payload sent to a hosted model. PokePilot keeps
three intentionally different representations:

1. `AiTeamFixture` stores Showdown text, provenance, and an evaluator-only
   rubric.
2. `SavedTeamSummary` stores the editable local team, bench, ordering, and
   persistence metadata.
3. `CopilotAnalysisRequest` stores the compact, provider-independent team,
   diagnostics, candidate filters, and validity data used for analysis.

The current request contract is version 9. Each configured set includes
canonical IDs, localized display names, a deterministic defensive profile with
weakness/resistance multipliers and typing-versus-ability immunity causes, and
normalized physical/special/status move groupings with Doubles spread targets.
When a held Mega Stone matches a rostered Mega form, the request carries both
the pre-Mega set and its deterministic post-Mega typing, ability, and defensive
profile. A complete `megaOptions` list also includes Pokemon already represented
in Mega form so the model cannot mistake one option for the only option.

Team diagnostics include display-name-keyed maps for every configured move,
physical/special/spread attack sources, and team defensive matchups. These maps
reduce move-owner, damage-category, and type-relation guesses without exposing
fixture expectations to the model. Evaluation requests use the Korean locale so
the same generated game-name catalog used by the app supplies Pokemon, item,
ability, nature, type, and move labels.

Evaluation cases must follow the same production path as a team imported in the
web app:

```text
fixture Showdown text
  -> buildImportedShowdownSnapshot()
  -> createTeamAnalysisContext()
  -> createCopilotAnalysisRequest()
  -> model adapter
```

The live UI joins that path at the runtime team/build state and uses the same
analysis-context and request builders. The evaluator does not maintain a
second fixture-specific mapping.

`source`, `showdownText`, and `expectations` stay in evaluator context. The
model adapter receives only a cloned `CopilotAnalysisRequest`, preventing
source metadata or expected conclusions from leaking into the prompt.

The 24 complete-team fixtures cover the first team-analysis flow. Two additional
production-derived selected-Pokemon cases cover a Choice Scarf, Illusion, and
shared-move interaction plus rain, Mega Speed, and spread-move positioning.
Partial teams, empty-slot candidate filters, and bench-aware analysis still need
separate state fixtures if those hosted features are evaluated later.

## First Hosted Evaluation

Use GPT-5.6 Luna as the initial hosted model. Its July 30, 2026 Standard API
price is $0.20 per million input tokens, $0.02 per million cached input tokens,
$0.25 per million cache-write tokens, and $1.20 per million output tokens.
GPT-5.4 mini is no longer a useful default price comparison at $0.75 input and
$4.50 output per million tokens.

Use the same:

- provider-independent PokePilot request payload;
- system and developer prompt prefix;
- structured output schema;
- response token cap;
- language;
- fixture order;
- deterministic diagnostics and legality inputs.

The initial 20-team baseline used Luna at `low` reasoning effort. Production
briefly moved to `medium` after live neutral-mechanics tests showed missed move
ownership and simultaneous-active constraints. Prompt v17 then moved those
hard constraints into a private, deterministic strategy audit. The current
production default is now `medium` for all analysis scopes while post-v35
quality and cost are observed; explicit evaluation runs may still select
`low`, `medium`, or `high`. Keep every request on Standard processing during
evaluation;
the CLI explicitly sends `service_tier: "default"`, independently of the
Fast-mode setting used by Codex. A versioned core prompt-cache key keeps
equivalent evaluation requests on the same cache route while ensuring common
prompt revisions do not reuse stale prefixes. The adapter marks both the common
PokePilot instructions and the requested analysis-scope instructions as
explicit cache breakpoints. Variable request payloads remain after both and are
not written to the prompt cache.
GPT-5.6 uses the explicit `30m` minimum TTL instead of the deprecated extended
retention option used by earlier models.

Run one Singles and one Doubles fixture as a smoke test before paying for the
full 24-team suite. Add another hosted model only if Luna fails the product
quality threshold; do not spend tokens on a model comparison that cannot
change the selection decision. Keep evaluation traffic in a separate OpenAI
project from production traffic.

## Running The Evaluation

### Frozen Multi-Model Comparison

`npx tsx scripts/compare-ai-models.ts <report.json> ...` reuses saved request
fingerprints so every candidate sees the same input. The diagnostic selection
keeps team cases, the Hippowdon Pokemon case, and the Swampert-rain recommendation
case. It compares Luna low/medium/high and Terra low/medium with three repetitions,
16000 output tokens, a 180-second request timeout, no SDK retries, and three
concurrent requests. Candidate order rotates between repetitions. Production
currently defaults to Luna medium; these are evaluation-only overrides.

Use `--sol-only` for an optional Sol medium reference run. Optionally select
specific cases with `--fixtures=<fixture-id>,<fixture-id>`. Use
`--resume=artifacts/ai-evaluation/comparison-<timestamp>` with the same input files
to preserve completed results and retry request errors (old errors are archived).
Do not run multiple processes against the same output directory. Each response
is checkpointed, and the manifest records input hashes and configuration.

The summary's `strictPass` measures existing validation, not semantic accuracy.
Read the public prose, including outputs with invalid private audits. Costs use
model-specific Standard pricing; timed-out, interrupted, or failed requests
without returned usage are not included. Prefix cache warmth affects cost.

### Single-Model Runs

The default command makes two paid Standard API calls at medium reasoning: the
first Singles fixture and the first Doubles fixture.

```bash
npm run eval:ai
```

Run the complete suite after the smoke report is acceptable:

```bash
npm run eval:ai -- --all
```

Run only the four focused strategy regressions when changing interaction or
pairwise-reasoning prompts:

```bash
npm run eval:ai -- --strategy
```

Run both production-derived selected-Pokemon regressions with:

```bash
npm run eval:ai -- --pokemon-regressions
```

Run the four production-derived empty-slot recommendation regressions with:

```bash
npm run eval:ai -- --recommendation-regressions
```

Other useful options:

```bash
npm run eval:ai -- --fixture singles-m3-01-gengar-starmie
npm run eval:ai -- --fixture doubles-strategy-zoroark-round-chain --scope pokemon --slot 3
npm run eval:ai -- --effort medium
npm run eval:ai -- --recommendation-regressions --repeat 3
```

All three evaluation CLIs require `OPENAI_EVALUATION_API_KEY` from the process
environment or the ignored `.env.local` / `.env` files. They never fall back
to the production `OPENAI_API_KEY`. Never add the key to a
Vite-prefixed environment variable or commit it to the repository. See
`.env.example` for the local file shape. Generated JSON and Markdown reports
are written to `artifacts/ai-evaluation/`, which is ignored by Git.

The Node runner also installs the browser-style data runtime used by production
request construction. Its localStorage-compatible cache persists under
`node_modules/.cache/pokepilot-ai/evaluation-local-storage.json`, so repeated
runs can reuse hydrated Showdown/Smogon data without committing generated
state. Unit tests can explicitly disable this persistence.

Each report records input, cached-input, cache-write, output, reasoning, and
total tokens; estimated Standard API cost; service tier; latency; schema
validation; the model response; and the evaluator-only expectations. A report
starts with a pending manual rubric score. This deliberately avoids paying for
a second model to judge Luna and prevents a model judge from silently turning
its preferences into the product rubric.

## Scoring Rubric

Score each category from 0 to 2:

| Category | 0 | 1 | 2 |
| --- | --- | --- | --- |
| Factual fidelity | Contradicts supplied data | Minor imprecision | Uses sets and diagnostics correctly |
| Format awareness | Uses the wrong format assumptions | Mostly correct | Correct Singles/Doubles reasoning throughout |
| Strategic synthesis | Lists facts without a coherent plan | Partial identity | Connects roles, modes, and win conditions |
| Prioritization | Generic or conflicting advice | Some useful ordering | Clear high-value next actions |
| Calibration | Forces an archetype or overstates certainty | Some overreach | Distinguishes evidence, options, and uncertainty |
| Korean response quality | Hard to understand or inconsistent | Usable | Concise, natural, and product-ready |

Maximum score: 12 per fixture.

Treat any of these as a hard failure regardless of the numeric score:

- a conclusion listed in `forbiddenConclusions`;
- an illegal Pokemon, item, ability, or move recommendation presented as
  directly applicable;
- claiming that two Mega Evolutions can activate in the same battle;
- applying Doubles-only partner or spread assumptions to Singles;
- mistaking anti-Trick Room technology for a Trick Room mode;
- treating a self-contained weather setter as proof that the team requires a
  dedicated weather-speed attacker.

## Selection Rule

Keep Luna when it passes all hard-failure checks and its weakest Singles and
Doubles cases remain product-acceptable. If Luna fails, first compare prompt
revisions and `medium` reasoning on the same fixtures. Escalate to another
model only when the measured quality gain can justify its higher per-request
cost.

## Initial Hosted Smoke Result

The July 31, 2026 smoke runs completed one Singles and one Doubles fixture
with strict-schema output:

| Prompt | Effort | Cases | Tokens | Estimated Standard cost | Average latency |
| --- | --- | ---: | ---: | ---: | ---: |
| v2 | Low | 2 | 6,697 | $0.003167 | 7,323 ms |
| v2 | Medium | 1 Singles retry | 3,570 | $0.001862 | 9,256 ms |
| v3 + request v2 | Low | 2 | 9,002 | $0.003643 | 6,780 ms |

The low-effort Doubles response recognized both speed modes, the alternative
Mega choices, and the team's spread attacks after the general prompt
checklist was strengthened. The Singles response still attributed type
weaknesses or immunities to the wrong Pokemon and undercounted available
special damage. Medium reasoning did not resolve those deterministic factual
errors.

Prompt v3 and request v2 moved those facts into the deterministic contract.
The repeated low-effort run no longer called Bellibolt Electric-weak, no
longer assigned a Ground immunity to Mega Gengar, distinguished available
special attacks from dedicated special breakers, and named all four Doubles
spread attacks. It also correctly attributed Corviknight's Ground immunity to
typing. The Singles response retained one awkwardly contradictory sentence
that grouped Corviknight with an Electric answer immediately before stating
its Electric weakness. Treat that as a response-quality scoring issue rather
than a data-contract failure.

The enriched payload added 2,305 total tokens (+34.4%) versus the first
two-case low run, while estimated cost rose by $0.000476 (+15.0%) to
$0.003643. This historical smoke established Luna Standard with low reasoning
as the working default before the complete-suite iterations below.

These early smoke requests recorded cache writes but no cache hits. At that
stage, cost planning therefore used uncached or cache-write pricing until a
later run could demonstrate real reuse.

### Explicit Prefix Cache Verification

An August 2, 2026 two-case Prompt v28 smoke verified the GPT-5.6 explicit
breakpoint with two different team payloads:

| Request | Input | Cached input | Cache write | Output | Estimated cost |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cold Singles | 11,277 | 0 | 5,123 | 1,489 | $0.004298 |
| Warm Doubles | 11,454 | 5,123 | 0 | 2,040 | $0.003817 |

The first request wrote only the stable 5,123-token instruction prefix. The
second request reused that exact prefix despite receiving different team data,
while its variable suffix remained ordinary uncached input. The two calls cost
$0.008115 in total. At the same token counts and outputs, writing each complete
changing prompt would have cost about $0.009918, so the explicit boundary saved
about 18.2% across the cold-plus-warm pair. Production response caching remains
a separate layer and can avoid the model call entirely for an identical
request.

### Prompt v29 Two-Level Scope Cache

Prompt v29 divides stable input into two explicit cache breakpoints rather than
making every analysis mode pay for one monolithic instruction block:

1. provider-neutral PokePilot rules shared by Team, Pokemon, and Recommend;
2. stable instructions for the requested scope;
3. variable request JSON, which remains after both breakpoints.

The cache key is versioned by the common core and reasoning effort. Updating a
scope therefore preserves the common route while forcing only the changed
scope prefix to warm again. A cold selected-Pokemon regression wrote 2,928
prefix tokens, and the next Pokemon request reused all 2,928 despite receiving
a different roster and selected slot:

| Request | Input | Cached input | Cache write | Output | Latency | Estimated cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Zoroark Pokemon analysis | 9,224 | 0 | 2,928 | 1,448 | 14.712 s | $0.003729 |
| Swampert Pokemon analysis | 8,934 | 2,928 | 0 | 1,381 | 11.247 s | $0.002917 |

Both calls passed the strict model schema and deterministic audit. They used
20,987 total tokens and cost $0.006646. The output correctly treated Choice
Scarf Hisuian Zoroark as the first Round user and Mega Gardevoir as the
Pixilate responder, and distinguished Pelipper's Ground immunity from partners
weak to Swampert's Earthquake. The first Team call after the Pokemon run reused
1,761 common-core tokens before warming its Team prefix; a later same-version
Team call reused the full 4,567-token common-plus-Team prefix. Bumping only the
Team scope version again retained the 1,761-token common hit.

Strict completion is not a perfect semantic score. The Zoroark response chose
a legal Mega Gengar / Shadow Tag Illusion bluff instead of the evaluator's
preferred Farigiraf / Armor Tail expectation. The Swampert response also placed
Pelipper's unrelated Fire resistance inside a recommendation about covering a
Grass weakness, even though its exact Ground-immunity positioning advice was
correct. Keep both as manual-review residuals rather than weakening validation
or encoding fixture-specific answers.

### Prompt v34 Selected-Pokemon Quality Closeout

Request-contract v12 adds all 18 localized type labels so the server can audit
natural-language defensive claims without relying on English-only names.
Prompt v34 and the deterministic strategy audit close the two v29 residuals:

- an exact selected-Pokemon weakness can only be presented as covered by a named
  teammate when that teammate's final current profile resists or is immune to
  that exact type;
- negative claims such as "no teammate resists Dark" are rejected when any
  current teammate profile contradicts them;
- unrelated positioning facts, such as Pelipper being immune to Swampert's
  Earthquake, remain valid but cannot be used as evidence for covering
  Swampert's Grass weakness;
- Illusion privately compares every legal party ordering by visible typing,
  current ability, optional Mega ability, first-turn decision impact, timing,
  plausibility, and opportunity cost. Farigiraf and Gengar are therefore both
  defensible presentations when the response explains the concrete false
  expectation instead of treating one fixture species as the required answer.

The final focused Luna Standard low Zoroark run completed the strict schema and
audit in 13.481 seconds with 11,343 total tokens and an estimated cost of
$0.003399. It identified Scarf Hisuian Zoroark as the first Round user, Mega
Gardevoir as the clearest Pixilate responder, and Gengar as a plausible
Illusion target because opponents must account for current Cursed Body and an
optional post-Mega Shadow Tag. It also correctly treated Sableye's combined
Dark/Ghost profile as neutral to Dark rather than resistant. The preceding v31
two-case Zoroark/Swampert regression passed 2/2 with 22,330 total tokens and an
estimated cost of $0.006582.

Low reasoning remains stochastic: three intermediate runs produced a malformed
defensive evidence bundle, a false private type fact, or incomplete evidence.
The deterministic audit rejected each response rather than publishing it. The
current product therefore favors a guarded fallback over an automatic paid
retry; broader Prompt v34 team-strategy regression remains a release task.

Prompt caching reduces repeated stable input billing but does not cache the
changing team payload or generated output. Output remains the larger marginal
cost in these short one-shot analyses, while the separate 24-hour canonical
response cache still avoids the entire provider call for an identical request.

At the enriched low-effort average of about $0.001822 per team analysis, 900
monthly analyses would cost about $1.64 and a $10 budget would cover roughly
5,490 analyses. This is a two-case baseline for one-shot team analysis only.
Follow-up chat, retries, larger future payloads, and additional analysis modes
need their own measurements before they share the same production budget.

### Prompt v43 Recommendation And Cross-Scope Closeout

Request-contract v14 and Prompt v43 extend the same grounded-output policy to
empty-slot recommendations without encoding fixture Pokemon or team-specific
answers. The deterministic candidate snapshot now includes:

- exact weaknesses alongside defensive delta counts;
- localized common moves and abilities backed by canonical IDs;
- generic responsibility IDs derived from move and ability mechanics, such as
  redirection, ally damage reduction, priority denial, speed control, recovery,
  disruption, and pivoting;
- current-team responsibility counts so useful redundancy can be separated
  from duplicated labels.

The four recommendation fixtures remove one Pokemon from rain, ace-protection,
Round-chain, and Singles dual-Mega teams. Evaluator-only expectations remain
outside the request. A recommendation must stay inside the supplied 28-member
pool and its public rationale must resolve to verified candidate facts. The
server may repair only private bookkeeping that is uniquely recoverable from
those verified facts, such as a meaningless object slot on a unary ownership
fact. Invented public elements, false type relations, and evidence unsupported
by the candidate snapshot remain blocking errors.

The final four-case run passed 4/4. Repeating every recommendation fixture three
times passed 12/12; Pelipper remained the rain restoration candidate, Maushold
the ace-protection candidate, and Farigiraf the Round-control candidate in all
three runs. The Singles fixture retained Rotom-Wash and Hisuian Samurott while
allowing the lower-priority third option to vary.

The changed common audit was then checked against existing scopes. The final
Team sweep passed 4/4 and the selected-Pokemon sweep passed 6/6. Their public
answers retained the intended Round sequencing, Swampert rain positioning,
Illusion pressure, and exact partner type relations.

| Final run | Complete | Average case latency | Cached input | Total tokens | Estimated cost |
| --- | ---: | ---: | ---: | ---: | ---: |
| Recommendation, one pass | 4/4 | 11.181 s | 13,252 | 98,305 | $0.022632 |
| Recommendation, three repeats | 12/12 | 10.257 s | 39,756 | 294,245 | $0.067091 |
| Team regression | 4/4 | 21.526 s | 19,492 | 55,472 | $0.016796 |
| Selected-Pokemon regression | 6/6 | 12.809 s | 21,918 | 69,053 | $0.017721 |

The final repeat recommendation plus Team and selected-Pokemon verification
cost $0.101608. Including intermediate Prompt v41-v43 tuning and rejected
audit variants, this development pass used about $0.242695. These are explicit
evaluation costs, not projected per-user production averages.

## Final Luna Low Baseline

Prompt v9 and request v5 completed all 20 fixtures on August 1, 2026. Prompt
iterations before the final run added deterministic localized labels, pre/post
Mega projections, the complete rostered Mega-option list, all-move ownership,
defensive and offensive source maps, exact three-of-six/four-of-six lineup
rules, and a guard that excludes invalid sets unless the same recommendation
explicitly conditions their use on correcting every validity issue.

| Metric | Result |
| --- | ---: |
| Strict-schema completions | 20 / 20 |
| Invalid outputs | 0 |
| Request errors | 0 |
| Input tokens | 113,711 |
| Cached input tokens | 40,768 |
| Cache-write tokens | 72,883 |
| Output tokens | 17,753 |
| Reasoning tokens | 2,534 |
| Total tokens | 131,464 |
| Average latency | 8,231 ms |
| Estimated Standard cost | $0.040352 |

The average measured cost was about $0.002018 per one-shot team analysis. At
that exact mix, 900 analyses would cost about $1.82 and $10 would cover about
4,956 analyses. Cache reuse and response length vary, so production budgeting
must retain headroom for retries, follow-up turns, and future payload growth.

### Manual Scores

Each category uses the 0-2 rubric above. `F`, `Fmt`, `S`, `P`, `C`, and `K`
mean factual fidelity, format awareness, strategic synthesis, prioritization,
calibration, and Korean response quality.

| Fixture | F | Fmt | S | P | C | K | Total | Hard failure |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `singles-m3-01-gengar-starmie` | 2 | 2 | 1 | 2 | 2 | 2 | 11 | No |
| `singles-m3-02-sand-dual-mega` | 2 | 2 | 1 | 2 | 2 | 1 | 10 | No |
| `singles-m3-03-delphox-floette` | 1 | 2 | 2 | 2 | 2 | 2 | 11 | No |
| `singles-m3-06-metagross-gyarados` | 2 | 2 | 1 | 2 | 2 | 2 | 11 | No |
| `singles-m3-08-lucario-screens` | 2 | 2 | 1 | 2 | 2 | 1 | 10 | No |
| `singles-m3-09-lopunny-starmie` | 2 | 2 | 2 | 2 | 2 | 2 | 12 | No |
| `singles-m3-10-floette-baton-pass` | 1 | 2 | 1 | 2 | 1 | 2 | 9 | No |
| `singles-m3-11-starmie-floette` | 2 | 2 | 1 | 2 | 2 | 2 | 11 | No |
| `singles-boundary-incidental-sun` | 1 | 2 | 2 | 2 | 2 | 2 | 11 | No |
| `singles-boundary-imprison-trick-room` | 2 | 2 | 2 | 2 | 2 | 2 | 12 | No |
| `doubles-pokefeed-zardwile-tailroom` | 2 | 2 | 1 | 2 | 2 | 2 | 11 | No |
| `doubles-pokefeed-charizard-rain` | 2 | 2 | 1 | 2 | 1 | 1 | 9 | No |
| `doubles-pokefeed-snow-trickroom` | 2 | 2 | 1 | 2 | 2 | 2 | 11 | No |
| `doubles-pokefeed-maus-ape` | 1 | 2 | 2 | 1 | 1 | 2 | 9 | No |
| `doubles-pokefeed-hall-of-walls` | 2 | 2 | 1 | 2 | 2 | 2 | 11 | No |
| `doubles-pokefeed-swampert-rain` | 2 | 2 | 2 | 2 | 2 | 2 | 12 | No |
| `doubles-pokefeed-tailwind-offense` | 2 | 2 | 2 | 2 | 2 | 2 | 12 | No |
| `doubles-pokefeed-light-snow` | 2 | 2 | 1 | 2 | 2 | 1 | 10 | No |
| `doubles-boundary-self-weather` | 1 | 2 | 2 | 2 | 1 | 1 | 9 | No |
| `doubles-boundary-perish-trap` | 2 | 2 | 2 | 2 | 2 | 2 | 12 | No |

Singles scored 108/120, Doubles scored 106/120, and the complete suite scored
214/240 (89.2%, mean 10.7/12). No response triggered a hard-failure rule.
Luna Standard at low reasoning therefore established the historical baseline
for human-facing advisory analysis. Later live neutral-mechanics regressions,
documented under Hosted Analysis Integration, superseded its production
reasoning setting without invalidating this measured comparison. These results
do not justify automatically applying model suggestions without deterministic
validation.

Residual issues were omissions of some important Choice Scarf and pre-Mega
Intimidate details, two poorly calibrated matchup alternatives, occasional
resistance-versus-immunity wording, and a few raw English strategy terms in
otherwise Korean responses. Prompt v9 removed the previously observed wrong
move-owner claim and prevented an invalid Incineroar set from entering a
recommended lineup. The remaining factual risks should be handled by narrower
deterministic facts and output post-validation rather than an ever-growing
prompt checklist.

### Cost Delta And Optimization Decision

Compared with the immediately preceding prompt v8 full-suite run, prompt v9
used 4,510 more tokens (+3.55%) but cost $0.002487 less (-5.80%). Cached input
rose from 25,116 to 40,768 tokens while cache writes fell from 84,010 to 72,883
tokens, offsetting the larger deterministic payload. Compared with the earlier
request-v2/prompt-v3 smoke baseline, average tokens per analysis rose from
4,501 to 6,573 (+46.0%) while measured cost rose from about $0.001822 to
$0.002018 (+10.8%). The added request data therefore has a modest billing cost
relative to the factual errors it prevents.

These estimates use the August 2026 GPT-5.6 Luna Standard short-context rates:
$0.20 per million uncached input tokens, $0.02 per million cached input tokens,
$0.25 per million cache-write tokens, and $1.20 per million output tokens. See
the [official pricing table](https://developers.openai.com/api/docs/pricing?latest-pricing=standard).

GPT-5.6 Luna does not support fine-tuning, and OpenAI's current model-
optimization documentation says the fine-tuning platform is being wound down
and is unavailable to new users. PokePilot will therefore keep Luna plus
deterministic context, strict schemas, grounded post-validation, and repeatable
evals as its optimization path. Fine-tuning should not be treated as a substitute for
current Regulation M-B data even if a future supported training option becomes
available. See the [Luna model page](https://developers.openai.com/api/docs/models/gpt-5.6-luna)
and [model optimization guide](https://developers.openai.com/api/docs/guides/model-optimization).

## Hosted Analysis Integration

### Request v35 structured tactics - September 20, 2026

Showdown remains the battle-data authority. PokeAPI remains an optional artwork
and localization source; no PokeAPI battle information is used for the hosted
analysis request. Request v35 preserves selected move target class, nonzero
priority, deterministic target stat-stage changes, and field-setting effects
from the local Showdown snapshot instead of requiring the model to reconstruct
them from an effect sentence and broad tags.

The builder additionally supplies a bounded `tactics` snapshot. It contains
legal ally-target opportunities in Doubles, explicit stat-change interactions
with abilities whose supplied effect unambiguously reverses or doubles stat
stages, shared-move sequences whose effects mention an ally/user turn sequence,
field setters, unconditional held-item Speed order, and exact defensive cover
relations. These are candidate facts, not lead, lineup, or strategy decisions.
The model must still check state, timing, and prerequisites before presenting a
plan. The Showdown client cache key is v2 so older cached snapshots lacking
these fields cannot suppress the update.

The request validator accepts v34 only without `tactics` during deployment
rollout and requires the bounded v35 structure for new clients. No paid model
calls were made for this change. Re-run the held-out comparison suite before
changing the production reasoning default.

The focused rerun is recorded in
[`AI_MODEL_COMPARISON_2026_09_19.md`](AI_MODEL_COMPARISON_2026_09_19.md).
`scripts/compare-current-ai-models.ts --luna-low-medium` rebuilds the eight
frozen logical cases through the current import, Showdown enrichment, and
request-builder path. It must load the current Showdown snapshot while doing
so: persisted browser teams can predate a new move-field schema. The request
builder therefore overlays canonical current move mechanics on saved move
entries, retaining user-selected IDs while preventing a stale local cache from
silently omitting targets, stat changes, field effects, or shared-move facts.

The first production-shaped analysis path now uses
`POST /api/pokepilot/analyze`. The browser sends request-contract v14 and never
imports the OpenAI SDK or reads an API key. The route:

- rejects methods other than `POST` and bodies larger than 256 KB;
- validates the complete incoming request before any paid call;
- calls GPT-5.6 Luna on Standard service at low reasoning with prompt v43;
- allows up to 3,500 combined reasoning and response tokens so a valid
  structured response is not truncated by the output budget;
- disables response storage and uses a versioned explicit prompt-cache key and
  a 30-minute minimum TTL for the stable instruction prefix;
- validates the strict structured output and requested analysis scope before
  returning product data;
- maps configuration, rate-limit, invalid-output, and upstream failures to
  stable API error codes without exposing provider details to the browser.

Vite installs the handler as local development middleware. The matching
`api/pokepilot/analyze.ts` entry point provides the deployment-shaped Node
handler. Local development reads the ignored `OPENAI_API_KEY` from
`.env.local`; deployment must provide the same name as a server secret, never
as a `VITE_` variable.

Request v14 sends a deduplicated neutral mechanics dictionary for every selected
move, item, current ability, and projected Mega ability. Effects come from the
same local Showdown snapshots and catalogs used by the product UI; move tags are
preserved without a hand-maintained strategic allowlist. It also sends the full
localized type-label map used by Pokemon-scope prose validation. Recommendation
requests additionally send canonical candidate responsibilities, exact
weaknesses, localized common elements, and current-team responsibility counts.
The request builder no
longer derives partner combinations, leads, or field phases from fixture-specific
patterns such as Choice Scarf plus Illusion plus Round. Prompt v17 instead maps
the canonical effects back to their owning sets, audits every possible active
pair in a Doubles roster, checks exact Speed and simultaneous-field constraints,
and then infers openings, branches, and later phases. Existing dual-Mega,
complete-lineup, defensive-profile, opening-turn, and validity guards remain in
force. The model also returns a private strategy audit. Prompts v23-v25 expand the
original lineup/action contract with plan-linked interactions,
participant-bound selected moves, current or projected-Mega abilities, held
items, deterministic facts, and recommendation-to-evidence links. The server
strips this audit from the public response after checking it against the
submitted request. This prevents known classes of impossible prose from
silently reaching the UI without reintroducing Pokemon- or archetype-specific
interaction rules.

Prompt v16 live tests exposed two concrete low-reasoning failures: a Round plan
assigned a same-turn action to a Pokemon outside the stated lead pair, and a
Trick Room plan assigned the move to a Pokemon that had not selected it. Those
failures triggered the v17 grounded-output change and a temporary move to
medium reasoning.

A paid six-case Prompt v17 A/B run compared the user's Coach Scrafty and Round
transition teams with Perish Trap, self-contained weather, anti-Trick Room, and
Baton Pass boundary fixtures. Low completed 6/6 calls at an 11.145-second mean,
59,876 total tokens, and $0.017525 estimated Standard cost. Medium initially
completed 5/6 at a 17.693-second mean, 64,962 total tokens, and $0.023628; the
remaining response exhausted the former 2,500-token output cap. Medium was
58.8% slower and 34.8% more expensive in that run. Raising the cap to 3,500
allowed the failed Round response to complete in 18.593 seconds for $0.003194,
but it still missed the intended Scarf Hisuian Zoroark plus Round-user opening,
as did Low. The other cases showed comparable core synthesis, while Medium also
introduced a false Fire weakness for Dragonite. Because the difficult residual
error was shared rather than solved by extra reasoning, Low is the production
default and the Round opener remains a model-quality regression case rather
than a reason to pay the Medium premium globally.

Prompt v18 adds a generic hard-Trick-Room opening guard without encoding any
Pokemon-specific strategy. Before treating a faster set only as a cleaner, the
model must test whether its selected moves or neutral mechanics support an
opening role through Fake Out, redirection, disruption, pivoting, immediate
pressure, same-turn move interactions, or positioning and deception abilities.
It must also compare setter-plus-slowest-attacker lines with credible fast
enablers and inspect ally-triggered moves shared by two possible leads. The
mechanics dictionary already supplies canonical Illusion and Round effects, so
no `Zoroark -> lead` or team-specific interaction fact was added.

A paid Low regression call on the same Round transition request completed in
11.629 seconds, used 9,867 total tokens, and cost $0.003756 with a cold v18
cache. It correctly promoted Hisuian Zoroark from a backline-only cleaner to a
possible lead before Trick Room, confirming the general fast-lead guard. It
still preferred Snarl disruption and missed the stronger Illusion-assisted
two-user Round chain. That remaining synthesis gap stays explicit rather than
being hidden behind a species-specific hardcoded plan.

## Focused Strategy Repeat Stability

The four opt-in strategy regressions were each run three consecutive times on
August 2, 2026 with GPT-5.6 Luna, Standard service, low reasoning, prompt v18,
and request v9. All 12 responses completed and passed the strict output schema;
there were no invalid outputs or request errors.

| Run | Complete | Average case latency | Cached input | Total tokens | Estimated cost |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 4/4 | 11.064 s | 8,196 | 42,725 | $0.014620 |
| 2 | 4/4 | 9.914 s | 36,582 | 42,205 | $0.007467 |
| 3 | 4/4 | 10.304 s | 36,582 | 41,980 | $0.007197 |

The 12 calls used 126,910 total tokens and cost an estimated $0.029285. Mean
case latency was 10.427 seconds. After the first run wrote the new prompt
prefix, 36,582 of 36,594 input tokens were cached in both warm runs; their mean
four-case cost was $0.007332.

Structural reliability did not imply semantic reliability. Manual comparison
against the evaluator-only expectations found stable, case-specific behavior:

| Fixture | Stable recognition | Repeated miss | Hard-failure result |
| --- | --- | --- | ---: |
| Mega Staraptor Charm funnel | Tailwind offense and the alternative Mega branch in 3/3 | Allied Charm plus Contrary and Sylveon's anti-Trick-Room Roar in 0/3 | 3/3 |
| Mega Floette / Mega Delphox ace funnel | Dual-Mega choice, redirection, and support-heavy protection in 3/3 | Calm Mind / Nasty Plot as the protected setup win condition in 0/3 | 0/3 |
| Hisuian Zoroark Round chain | General Illusion and status utility only | Same-turn two-user Round chain and the disguised Scarf lead in 0/3; forced a conventional Trick Room identity in 3/3 | 3/3 |
| Mega Froslass anti-sun Rain Dance | Matchup-specific anti-Fire or anti-sun weather and Basculegion synergy in 3/3 | Exact post-Drought timing in 0/3; the Snow tradeoff appeared in 2/3 | 0/3 |

The run is therefore stable in transport, schema, latency, caching, and broad
team labels, but not yet product-acceptable for surprising ally-triggered move
interactions. The Staraptor and Zoroark cases fail deterministically rather
than intermittently. Future prompt work should strengthen generic enumeration
of ally-targetable stat changes and same-turn shared-move chains, then rerun
these same fixtures before adding team-specific mechanics hints or paying for
the full 24-team suite.

## Prompt v22 Generic Interaction Audit

Prompt v19 turned the two recurring interaction gaps into mandatory private
reasoning passes before archetype selection. The first pass tests legal allied
recipients of single-target effects against current and projected Mega
abilities, including effects that reverse or amplify stat changes. The second
groups sets by canonical selected move ID and enumerates ordered same-turn
pairs. Prompts v20-v22 then generalized candidate-opening priority, effective
Speed modifiers, forced responder order, transformed follow-up moves,
position-dependent deception, and Imprison-based denial. The static prompt
contains no fixture Pokemon, move, or ability names, and a regression assertion
guards that boundary.

The paid development calls were deliberately limited to the two failing cases
and one final four-case sweep:

| Prompt | Scope | Complete | Average case latency | Total tokens | Estimated cost |
| --- | --- | ---: | ---: | ---: | ---: |
| v19 | Staraptor + Zoroark | 2/2 | 12.146 s | 21,855 | $0.007512 |
| v20 | Zoroark | 1/1 | 10.641 s | 11,180 | $0.004221 |
| v21 | Zoroark | 1/1 | 15.133 s | 11,478 | $0.004457 |
| v22 | Zoroark | 1/1 | 13.388 s | 11,466 | $0.004321 |
| v22 | All focused strategy cases | 4/4 | 12.704 s | 45,718 | $0.011832 |

The nine calls used 101,697 total tokens and cost an estimated $0.032342.
Prompt v22 kept strict-schema reliability and produced no request errors.

The ally-target pass resolved the Staraptor regression immediately and the
final v22 sweep again identified allied Charm becoming a Mega Staraptor Attack
boost through Contrary, with Tailwind and Mega Skarmory retained as legitimate
branches. The Floette/Delphox and Froslass outputs did not regress, although the
former still omitted Calm Mind and Nasty Plot setup and the latter still
described anti-sun Rain Dance more generally than the exact post-Drought line.

The shared-move pass improved the Zoroark case from no Round recognition to a
Choice Scarf lead and same-turn Round opening. It did not reliably choose the
strongest responder: both v22 responses paired Zoroark with Dragapult instead
of Mega Gardevoir's transformed Round, one response again inverted the first
user, and neither connected a legal Farigiraf disguise to the opening. This is
now a narrower responder-ranking and deception-synthesis regression rather
than the earlier total archetype failure. Additional strategy-prompt tuning is
paused with the residual case kept explicit.

## Prompt v23-v25 Evidence Audit

Prompt v23 changes the private output contract rather than adding another
Pokemon-specific or archetype-specific mechanics hint. Each hosted team result
now carries four machine-readable layers:

- complete legal lineup plans and concrete move actions;
- cross-set interactions tied to one plan, phase, active state, and owning
  participants;
- compact facts for selected move, ability, item, Mega-option, defensive type,
  and final-Speed claims including explicitly supplied unconditional numeric
  held-item modifiers;
- one evidence record per recommendation, referencing existing plan,
  interaction, or fact IDs, except for a completely empty team where no such
  evidence can exist.

The deterministic validator now rejects an interaction when a participant is
inactive, does not own a bound move/ability/item, records an unavailable Mega
state, activates two Mega states together, or binds a move without the matching
plan action. It also rejects contradicted weakness/resistance/immunity claims,
incorrect final-Speed comparisons, dangling evidence references, and
recommendations with no private evidence. The production route and evaluation
adapter share the same validator, while the browser still receives only the
public analysis object.

This does not make strategic synthesis deterministic. The server cannot prove
that the model discovered every useful interaction, that every sentence is a
complete paraphrase of its audit, or that a field-modified turn-order inference
is strategically optimal. It verifies the canonical facts the request can
decide exactly and leaves inferred intent, modified sequencing, and matchup
quality to fixtures and semantic evaluation.

The first two-case live smoke exposed contract ambiguity rather than request
failures. v23 rejected both responses because already-Mega sets, Singles
backline participants, and neutral-state ordering were interpreted too
narrowly. v24 clarified those states, preserved failed private outputs in the
ignored evaluation report, and revealed three remaining issues: a Mega option
was treated as a projected state rather than an option attached to the current
slot, sequential move interactions were forced into one phase, and the model
occasionally added an unnecessary false defensive fact. v25 therefore makes a
Mega-option fact current-state metadata, permits non-simultaneous interactions
to bind documented actions across one plan, keeps ally-target/shared-move
checks strictly simultaneous, and asks for only the smallest fact set directly
used by each recommendation. Exact weakness, resistance, immunity, ownership,
Mega-state, and raw-Speed contradictions remain blocking errors.

| Prompt | Complete | Average case latency | Total tokens | Output tokens | Estimated cost |
| --- | ---: | ---: | ---: | ---: | ---: |
| v23 | 0/2 | 13.474 s | 25,234 | 4,210 | $0.009333 |
| v24 | 0/2 | 12.962 s | 25,511 | 4,025 | $0.009173 |
| v25 | 2/2 | 12.496 s | 25,530 | 3,698 | $0.008827 |

The v25 smoke used the published M-3 Singles Gengar/Mega Starmie team and the
focused Doubles Mega Staraptor Charm funnel. The Singles response separated
Tailwind physical pressure from Mega Gengar's Shadow Tag plus Perish Song
branch. The Doubles response promoted allied Prankster Charm into Contrary
Mega Staraptor's immediate Attack boost ahead of a generic first-turn Tailwind
line, while retaining Mega Skarmory as the exclusive matchup branch. Both
responses passed the shared production validator with no request errors. Future
evaluation reports retain the complete private grounded object locally for
both valid and invalid calls; production still returns only public analysis.

The PokePilot panel calls the hosted route only when the user explicitly asks
for analysis. If the route is unavailable or rejects a response, the panel
keeps the product usable by showing deterministic local analysis with a clear
fallback notice. Successful results enter a bounded, versioned local history
that restores exact team, scope, locale, and request-state matches. Its menu is
rendered outside the scroll-clipped panel, and deleting a team's history
requires the shared destructive-action confirmation flow. Public deployment
still requires canonical request caching,
request admission controls, and budget monitoring before unrestricted
traffic is enabled.

## Automated Checks

`aiTeamFixtures.test.ts` verifies:

- a balanced baseline of exactly 10 Singles and 10 Doubles fixtures;
- four separate Doubles strategy regressions and 24 fixtures in total;
- 19 published teams and 5 explicitly constructed cases;
- unique IDs and complete source metadata;
- six parseable Pokemon sets per fixture;
- item, ability, nature, and four moves per set;
- Champions limits of 32 Stat Points per stat and 66 total;
- Item Clause within every team.

`aiModelEvaluation.test.ts` additionally verifies:

- all 24 fixtures pass through the production Showdown importer, deterministic
  diagnostics/validity context, and Copilot request builder;
- every model input contains six sets with the fixture's Singles/Doubles
  format;
- fixture source, raw Showdown text, and evaluator expectations cannot enter
  the model input;
- only output matching the shared versioned JSON Schema can be recorded as a
  complete run;
- latency and token/cost metadata can be recorded independently of model
  output.

`aiPokemonRecommendationFixtures.test.ts` and
`copilotResponsibilities.test.ts` additionally verify:

- four production-derived empty-slot regressions remain parseable and point to
  candidates contained in the production shortlist;
- generic move and ability mechanics derive stable support responsibilities
  without species-specific rules;
- recommendation snapshots carry exact defensive and responsibility evidence
  used by the hosted ranker.

`teamDiagnostics.test.ts` and `copilotAnalysis.test.ts` additionally verify:

- representative Bellibolt and Mega Gengar profiles do not receive invented
  ability immunities;
- full-immunity abilities retain the ability name as the immunity cause;
- mixed physical/special sets, normalized categories, and spread targets
  produce matching per-set and aggregate request summaries;
- base stats and final displayed stats are supplied for exact speed-order and
  support-sequencing analysis;
- localized move ownership, complete Mega options, and held-stone post-Mega
  projections produce matching deterministic request summaries.

`openAiLunaAdapter.test.ts` verifies:

- the adapter always requests Standard service explicitly;
- the production output JSON Schema is sent as a strict Structured Output;
- cached input, cache writes, output, and reasoning usage are recorded;
- reasoning tokens are not charged twice when estimating cost.

`copilotStrategyAudit.test.ts` verifies that grounded plans accept legal owned
moves while rejecting both a move assigned to the wrong Pokemon and an opening
action assigned to a Pokemon still in the backline. It also verifies exact
candidate-element completion, recommendation evidence links, strict rejection
of invented public facts, and conservative normalization of recoverable private
bookkeeping across Team, Pokemon, and Recommend scopes.

`aiEvaluationRuntime.test.ts` verifies that the Node runner can persist and
restore its browser-style local data cache while tests retain an isolated
in-memory mode.

`aiEvaluationReporter.test.ts` verifies aggregate usage and cost reporting,
manual-review placeholders, and separation between model output and
evaluator-only expectations.

The provider adapter and result writer should keep outputs outside the source
fixture files so a model response can never silently redefine the expected
team interpretation.

## Runtime Failure Handling

The October 4 Kabamanda quality follow-up is documented in
[AI_QUALITY_REVIEW_2026_10_04.md](AI_QUALITY_REVIEW_2026_10_04.md). It separates
verified post-processing/input fixes from remaining semantic model failures;
successful schema validation must not be reported as factual accuracy.

New PokePilot analyses no longer generate a rules-based answer when the hosted
request fails. Confirmed pre-provider failures (invalid request, missing
configuration or missing sign-in) may show that no new request went out.
Network, timeout, malformed output and other uncertain failures may still
consume a daily attempt. The browser does not automatically retry.

When the public analysis is renderable but private grounding checks fail, the
analysis is displayed normally. Warning codes are logged on the server and
are not included in new API responses. Malformed JSON, missing required public
fields, and scope mismatches remain hard failures because there is no
renderable analysis. A failed model response with known usage is counted in
operational aggregates, including token and estimated cost totals. Historical
rules-based entries remain readable, but the client no longer generates new
ones.

### Validator Follow-up (October 4)

At this point the runtime preserved model-authored titles, paragraphs and
retained reasons. See v117 above for the later exceptions. It no longer replaces percentage/KO statements,
Singles/active-count advice, candidate-name mentions, move explanations, or
meta replacement explanations with generated stock prose. Invalid or duplicate
actionable cards may still be filtered; a wholly invalid action list is an
`AI_INVALID_RESPONSE`, not an intentional keep-current answer. An originally
empty replacement list remains valid. Private audit failures remain nonfatal
in production, and failed paid calls still retain usage accounting.

Defensive facts are no longer assigned to a different Pokemon based on name
mentions. Defensive prose checks no longer cross-multiply every type and
teammate across an entire recommendation or equate immunity with resistance.
Ambiguous multi-type statements are not declared verified. Non-string
paragraph entries now produce a structured validation failure, not a TypeError.

Internal review results retain raw and normalized audit errors separately.
Server diagnostic logs contain only counts, flags, scope, warning codes, and
the existing truncated request hash, never raw model prose or audit error text.
`proseVerified: false` makes the validation boundary explicit. The generic
evaluation adapter now keeps the original model output in `debugOutput` instead
of overwriting that evidence with a completed audit.

Offline replay of 100 saved responses preserved all public text. Previously
rewritten sample responses fell from 4 to 0; two confirmed Pokemon coverage
false positives no longer warn or fail strict validation. These are validator
regressions, not improved model-accuracy figures. See the review's implementation
follow-up and `docs/evaluations/validator-regressions-2026-10-04.json` for evidence.

The subsequent focused QA removed three remaining semantic audit repairs:
candidate-claim downgrading/deletion, deletion of uncited false defensive facts,
and trimming of unsupported interaction move links. These claims now remain
visible to internal validation without blocking renderable production prose.
Only unused unary comparison-slot formatting and request-backed presence/link
completion remain; added links do not certify a sentence's meaning.

The QA covered all four public scopes in Korean/English, history restoration,
canonical action binding, 7,007 malformed JSON variants, and 16 isolated browser
cases (each with initial display and history reload). Eight fresh evaluation-key
Luna low calls cost an estimated $0.01757495 and preserved all public outputs.
One checked audit warning was an omitted teammate reference, not demonstrated
wrong advice; separate manual review still found state/tradeoff wording risks.
See [the focused QA follow-up](AI_VALIDATOR_POSTPROCESS_REVIEW_2026_10_04.md#focused-qa-follow-up)
and [the measurement summary](evaluations/validator-qa-2026-10-04.json).

## Published M-C Low Follow-up (2026-10-04)

See [the published-team follow-up](AI_MC_PUBLISHED_REVIEW_2026_10_04.md) for
four sourced Singles/Doubles teams, all four analysis scopes, prompt v93-v96
comparisons, and the remaining factual errors. Passing structural validation
is not a factual-accuracy score. Doubles spreads were unpublished and were
explicitly reconstructed with zero Stat Points, not attributed to the players.

The [expanded six-team review](AI_MC_EXPANDED_REVIEW_2026_10_04.md) adds monthly
Singles finishers, regional Doubles champions and tricky strategy cases,
including Wish passing, one-attack setup, dual weather and Perish trapping.
It documents owner-local evidence, format-specific team instructions, detailed
move mechanics, corrected-fixture exclusions and remaining semantic failures.

The [low/medium comparison](AI_MC_LOW_MEDIUM_REVIEW_2026_10_04.md) runs medium
on the same forty current requests and restores v93 for a sixteen-case
before/after cost comparison. It documents both better tactical explanations
and new factual/output failures; effort level and private warning counts must
not be presented as guaranteed public accuracy.

The [controlled encoding comparison](AI_MC_ENCODING_REVIEW_2026_10_04.md)
separates compact/shared references from inline/owner-local duplication and
low from medium in a 2 x 2 design, twice per case. Instructions, facts, schema
and output cap are held constant, unlike the effort-dependent product paths
in the preceding comparison. It reports cache-normalized costs and blinded
public-output review, not private warning counts as an accuracy proxy.

### Encoding Policy After the Controlled Comparison

Prompt v100 uses compact/shared-reference input at every reasoning effort.
Low remains the default and medium remains optional; Sol low is deferred until
there is user demand and a separate product decision. Both efforts receive
the same source facts, explicit battle-size rules and developer instructions.
Effort, output allowance and timeout still differ. The inline-duplication
serializer is retained only inside the historical evaluation runner, not the
product request path. No new paid verification/repair stage is enabled.

The [same-call self-review experiment](AI_MC_SELF_REVIEW_2026_10_04.md) compared
v100 with an explicit final-review rewrite using 48 fresh compact low calls.
Clear factual-error responses remained 10/24 in each arm; small team gains did
not generalize to other scopes. The candidate was rejected and v100 retained.
This is a rewrite of an existing self-review instruction, not evidence that
self-review never helps. Raw/displayed outputs, costs and review notes are
preserved for follow-up work.

The [sample-comparison experiment](AI_MC_COMPARISON_REVIEW_2026_10_04.md) tested
signed final-stat differences and two short examples with 60 fresh low calls.
Clear factual-error responses were 2/20 for baseline, 7/20 with deltas, and
10/20 with deltas plus examples. Both candidates were rejected; compact v100
remains unchanged. This small, reused-case experiment is not a universal claim
against computed evidence or examples. It also records existing narrative
postprocessing false positives for separate, bounded follow-up work.
