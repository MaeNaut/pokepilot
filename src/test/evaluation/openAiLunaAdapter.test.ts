import { describe, expect, it, vi } from "vitest";
import OpenAI from "openai";
import type { ResponseUsage } from "openai/resources/responses/responses";
import { defaultEvs } from "../../data/natures";
import { copilotGroundedModelOutputJsonSchema } from "../../utils/copilotModelSchema";
import {
  analyzeWithOpenAiLuna,
  getPokePilotLocaleInstructions,
  getPokePilotScopeInstructions,
  pokepilotCommonInstructions,
  POKEPILOT_AI_PROMPT_VERSION,
} from "../../../server/openAiLuna";
import { POKEPILOT_AI_CORE_PROMPT_VERSION } from "../../../server/pokepilotPrompts";
import {
  createCopilotTypeLabels,
  type CopilotAnalysisRequest,
} from "../../utils/copilotAnalysis";
import { createCopilotResponsibilityCounts } from "../../utils/copilotResponsibilities";
import {
  createLunaStandardUsage,
  createOpenAiLunaAdapter,
} from "./openAiLunaAdapter";

const request = {
  version: 34,
  locale: "ko",
  scope: "team",
  battleFormat: "doubles",
  teamName: "Test Team",
  selectedSlot: 0,
  typeLabels: createCopilotTypeLabels("ko"),
  sets: [],
  megaOptions: [],
  candidateFilters: [],
  recommendationCandidates: [],
  mechanics: {
    moves: [],
    abilities: [],
    items: [],
  },
  diagnostics: {
    filledSlots: 0,
    coverageCount: 0,
    coverageGaps: [],
    defensiveMatchups: [],
    alerts: [],
    roleCounts: {
      "physical-attacker": 0,
      "special-attacker": 0,
      "physical-wall": 0,
      "special-wall": 0,
      supporter: 0,
      setter: 0,
    },
    responsibilityCounts: createCopilotResponsibilityCounts([]),
    moveSources: {},
    defensiveProfile: {
      weakTo: {},
      resists: {},
      immuneTo: {},
    },
    offensiveProfile: {
      physicalMoveCount: 0,
      specialMoveCount: 0,
      spreadMoveCount: 0,
      physicalSources: {},
      specialSources: {},
      spreadSources: {},
    },
    concepts: [],
    validity: {
      status: "valid",
      errorCount: 0,
      unavailableCount: 0,
    },
  },
} satisfies CopilotAnalysisRequest;

const teamInstructions = `${pokepilotCommonInstructions}

${getPokePilotScopeInstructions("team")}`;

const modelOutput = {
  version: 2,
  scope: "team",
  title: "Test Team",
  paragraphs: ["This is a complete analysis paragraph."],
  recommendations: [],
};

const groundedModelOutput = {
  analysis: modelOutput,
  strategyAudit: {
    plans: [],
    interactions: [],
    facts: [],
    candidateFacts: [],
    recommendationEvidence: [],
  },
};

describe("OpenAI Luna evaluation adapter", () => {
  it("propagates cancellation through the SDK when headers arrive but its body stalls", async () => {
    const controller = new AbortController();
    const started = vi.fn();
    const fetch = vi.fn(async (_url: unknown, options?: RequestInit) => {
      started();
      return new Response(new ReadableStream<Uint8Array>({
        start(stream) {
          options!.signal!.addEventListener("abort", () => stream.error(new DOMException("Aborted", "AbortError")), { once: true });
        },
      }), { headers: { "Content-Type": "application/json" } });
    });
    const client = new OpenAI({ apiKey: "sk-test-only-not-a-real-key", fetch, maxRetries: 0 });
    const pending = analyzeWithOpenAiLuna(request, { client, signal: controller.signal });
    const rejected = expect(pending).rejects.toThrow();
    await vi.waitFor(() => expect(started).toHaveBeenCalledOnce());
    controller.abort();
    await rejected;
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("retains the original audit in debug output even when completion changes bookkeeping", async () => {
    const raw = { ...groundedModelOutput, strategyAudit: { ...groundedModelOutput.strategyAudit, facts: [{
      id: "ground", kind: "weak-to", subjectSlotIndex: 0, objectSlotIndex: 0, state: "current", valueId: "ground",
    }] } };
    const create = vi.fn(async () => ({ output_text: JSON.stringify(raw) }));
    const adapter = createOpenAiLunaAdapter({ client: { responses: { create } } as never });
    const result = await adapter.analyze(request);
    expect(result.debugOutput).toEqual(raw);
    expect(result.validationErrors?.length).toBeGreaterThan(0);
  });

  it.each(["gpt-5.6-terra", "gpt-6-luna", "gpt-6-sol"] as const)("forwards %s and output cap without changing production defaults", async (modelId) => {
    const create = vi.fn(async () => ({ output_text: JSON.stringify(groundedModelOutput) }));
    const adapter = createOpenAiLunaAdapter({
      modelId, reasoningEffort: "high", maxOutputTokens: 16000,
      client: { responses: { create } } as never,
    });
    await adapter.analyze(request);
    expect(adapter.modelId).toBe(modelId);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      model: modelId, max_output_tokens: 16000,
      reasoning: expect.objectContaining({ effort: "high" }),
    }));
  });
  it.each([
    [272000, 0.03005],
    [272001, 0.0583502],
  ])("prices GPT-6 Luna at the %s input-token boundary including cache writes", (inputTokens, cost) => {
    const usage = createLunaStandardUsage({
      input_tokens: inputTokens,
      input_tokens_details: { cached_tokens: 10000, cache_write_tokens: 10000 },
      output_tokens: 7000,
      output_tokens_details: { reasoning_tokens: 5000 },
      total_tokens: inputTokens + 7000,
    } as ResponseUsage, "gpt-6-luna");
    expect(usage.costUsd).toBeCloseTo(cost, 8);
  });
  it.each([
    [272000, 0.601],
    [272001, 1.167004],
  ])("prices GPT-6 Sol at the %s input-token boundary including cache writes", (inputTokens, cost) => {
    const usage = createLunaStandardUsage({
      input_tokens: inputTokens,
      input_tokens_details: { cached_tokens: 10000, cache_write_tokens: 10000 },
      output_tokens: 7000,
      output_tokens_details: { reasoning_tokens: 5000 },
      total_tokens: inputTokens + 7000,
    } as ResponseUsage, "gpt-6-sol");
    expect(usage.costUsd).toBeCloseTo(cost, 8);
  });
  it("rejects an incomplete response even when its partial text parses", async () => {
    const create = vi.fn(async () => ({
      status: "incomplete", incomplete_details: { reason: "max_output_tokens" },
      output_text: JSON.stringify(groundedModelOutput),
    }));
    await expect(analyzeWithOpenAiLuna(request, {
      client: { responses: { create } } as never,
    })).rejects.toThrow("Model response incomplete: max_output_tokens");
  });
  it.each([["gpt-5.6-luna", 1.4, 1.427], ["gpt-5.6-terra", 14, 14.27], ["gpt-5.6-sol", 24, 24.54]])(
    "uses the published Standard price for %s", (modelId, uncachedCost, cachedCost) => {
      const usage = createLunaStandardUsage({
        input_tokens: 1000000, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
        output_tokens: 1000000, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 2000000,
      } as ResponseUsage, modelId);
      expect(usage.costUsd).toBe(uncachedCost);
      const cached = createLunaStandardUsage({
        input_tokens: 1000000, input_tokens_details: { cached_tokens: 100000, cache_write_tokens: 900000 },
        output_tokens: 1000000, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 2000000,
      } as ResponseUsage, modelId);
      expect(cached.costUsd).toBeCloseTo(cachedCost);
    },
  );
  it.each([["low", 8000], ["medium", 16000]] as const)(
    "reserves sufficient output space for %s reasoning", async (reasoningEffort, maxOutputTokens) => {
      const create = vi.fn(async () => ({ output_text: JSON.stringify(groundedModelOutput) }));
      await analyzeWithOpenAiLuna(request, {
        reasoningEffort,
        client: { responses: { create } } as never,
      });
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ max_output_tokens: maxOutputTokens }));
    },
  );
  it("uses identical compact input and instructions for low and medium reasoning", async () => {
    const repeated = { id: "intimidate", displayName: "Intimidate", effect: "On entry, lowers opposing Attack. ".repeat(30) };
    const richRequest = { ...request, mechanics: { ...request.mechanics, abilities: Array.from({ length: 6 }, () => ({ ...repeated })) } };
    const create = vi.fn<(body: unknown) => Promise<{ output_text: string }>>(async () => ({ output_text: JSON.stringify(groundedModelOutput) }));
    for (const reasoningEffort of ["low", "medium"] as const) {
      await analyzeWithOpenAiLuna(richRequest, { reasoningEffort, client: { responses: { create } } as never });
    }
    const inputs = create.mock.calls.map(([body]) =>
      (body as { input: Array<{ role: string; content: Array<{ text: string }> }> }).input);
    expect(inputs[0]).toEqual(inputs[1]);
    const text = inputs[0].find(message => message.role === "user")!.content[0].text;
    expect(JSON.parse(text)).toHaveProperty("sharedData");
    expect(text).not.toContain('"abilityMechanic"');
    expect(text).not.toContain('"itemMechanic"');
  });
  it.each([["singles", 1, 0, 3], ["doubles", 2, 1, 4]] as const)("preserves explicit %s battle rules at both efforts", async (battleFormat, active, allies, selection) => {
    const create = vi.fn<(body: unknown) => Promise<{ output_text: string }>>(async () => ({ output_text: JSON.stringify(groundedModelOutput) }));
    const formatRequest = { ...request, battleFormat };
    const original = JSON.stringify(formatRequest);
    for (const reasoningEffort of ["low", "medium"] as const) {
      await analyzeWithOpenAiLuna(formatRequest, { reasoningEffort, client: { responses: { create } } as never });
    }
    for (const [body] of create.mock.calls) {
      const { input } = body as { input: Array<{ role: string; content: Array<{ text: string }> }> };
      const text = input.find(message => message.role === "user")!.content[0].text;
      expect(JSON.parse(text)).toEqual({
        ...formatRequest,
        battleRules: { activePokemonPerSide: active, activeAlliesPerPokemon: allies,
          selectedPokemonPerBattle: selection, maximumActivatedMegas: 1 },
      });
    }
    expect(JSON.stringify(formatRequest)).toBe(original);
  });
  it.each(["team", "pokemon", "recommendation", "optimization", "matchup"] as const)(
    "keeps the original output schema and shared cache key for %s", async (scope) => {
      const create = vi.fn(async () => ({ output_text: JSON.stringify(groundedModelOutput) }));
      const result = await analyzeWithOpenAiLuna({ ...request, scope }, {
        client: { responses: { create } } as never,
      });
      expect(result.output).toEqual(groundedModelOutput);
      expect(create).toHaveBeenCalledWith(expect.objectContaining({
        prompt_cache_key: `pokepilot-production-core-v${POKEPILOT_AI_CORE_PROMPT_VERSION}-low`,
        text: expect.objectContaining({ format: expect.objectContaining({
          schema: copilotGroundedModelOutputJsonSchema,
        }) }),
      }));
    },
  );
  it("rejects a missing current-sample card just like the production validator", async () => {
    const create = vi.fn(async () => ({
      id: "resp_empty_optimization", service_tier: "default",
      output_text: JSON.stringify({ ...groundedModelOutput,
        analysis: { ...modelOutput, scope: "optimization" },
      }),
    }));
    const result = await createOpenAiLunaAdapter({
      client: { responses: { create } } as never,
    }).analyze({ ...request, scope: "optimization", optimization: {
      currentBuild: { finalStats: defaultEvs },
      candidates: [{ id: "set-current", finalStats: defaultEvs, offenseBenchmarks: [], defenseBenchmarks: [],
        speedBenchmark: { current: {}, optimized: {} } }],
    } } as unknown as CopilotAnalysisRequest);
    expect(result.output).toBeNull();
    expect(result.validationErrors).toContain("Hosted optimization returned an invalid candidate list.");
    expect(result.debugOutput).toBeDefined();
  });
  it("forwards a privacy-preserving safety identifier when supplied", async () => {
    const create = vi.fn(async () => ({
      id: "resp_safety_identifier",
      service_tier: "default",
      output_text: JSON.stringify(groundedModelOutput),
      usage: {
        input_tokens: 100,
        input_tokens_details: {
          cached_tokens: 0,
          cache_write_tokens: 0,
        },
        output_tokens: 50,
        output_tokens_details: {
          reasoning_tokens: 10,
        },
        total_tokens: 150,
      },
    }));

    await analyzeWithOpenAiLuna(request, {
      client: {
        responses: {
          create,
        },
      } as never,
      safetyIdentifier: "anonymous-client-a",
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        safety_identifier: "anonymous-client-a",
      }),
    );
  });

  it("calculates Standard cost without double-counting reasoning tokens", () => {
    const usage = {
      input_tokens: 1_000,
      input_tokens_details: {
        cached_tokens: 200,
        cache_write_tokens: 100,
      },
      output_tokens: 300,
      output_tokens_details: {
        reasoning_tokens: 120,
      },
      total_tokens: 1_300,
    } satisfies ResponseUsage;

    expect(createLunaStandardUsage(usage)).toEqual({
      inputTokens: 1_000,
      cachedInputTokens: 200,
      cacheWriteTokens: 100,
      outputTokens: 300,
      reasoningTokens: 120,
      totalTokens: 1_300,
      costUsd: 0.0002345,
    });
  });

  it("forces Standard service and returns structured output with usage", async () => {
    const create = vi.fn(async (requestOptions: { instructions?: string }) => {
      void requestOptions;

      return {
        id: "resp_test",
        service_tier: "default",
        output_text: JSON.stringify(groundedModelOutput),
        usage: {
          input_tokens: 100,
          input_tokens_details: {
            cached_tokens: 0,
            cache_write_tokens: 0,
          },
          output_tokens: 50,
          output_tokens_details: {
            reasoning_tokens: 10,
          },
          total_tokens: 150,
        },
      };
    });
    const adapter = createOpenAiLunaAdapter({
      client: {
        responses: {
          create,
        },
      } as never,
    });
    const result = await adapter.analyze(request);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gpt-6-luna",
        service_tier: "default",
        store: false,
        prompt_cache_key: `pokepilot-evaluation-core-v${POKEPILOT_AI_CORE_PROMPT_VERSION}-low`,
        prompt_cache_options: {
          mode: "explicit",
          ttl: "30m",
        },
        input: [
          {
            type: "message",
            role: "developer",
            content: [
              {
                type: "input_text",
                text: pokepilotCommonInstructions,
                prompt_cache_breakpoint: { mode: "explicit" },
              },
            ],
          },
          {
            type: "message",
            role: "developer",
            content: [
              {
                type: "input_text",
                text: getPokePilotScopeInstructions("team"),
                prompt_cache_breakpoint: { mode: "explicit" },
              },
            ],
          },
          {
            type: "message",
            role: "developer",
            content: [
              {
                type: "input_text",
                text: getPokePilotLocaleInstructions("ko"),
              },
            ],
          },
          {
            type: "message",
            role: "user",
            content: [
              {
                type: "input_text",
                text: JSON.stringify({ ...request, battleRules: {
                  activePokemonPerSide: 2, activeAlliesPerPokemon: 1,
                  selectedPokemonPerBattle: 4, maximumActivatedMegas: 1,
                } }),
              },
            ],
          },
        ],
        reasoning: {
          effort: "low",
          context: "current_turn",
        },
        max_output_tokens: 8_000,
      }),
    );
    expect(result).toMatchObject({
      output: modelOutput,
      debugOutput: groundedModelOutput,
      responseMetadata: {
        responseId: "resp_test",
        serviceTier: "default",
        reasoningEffort: "low",
        promptVersion: POKEPILOT_AI_PROMPT_VERSION,
      },
      usage: {
        totalTokens: 150,
      },
    });
    expect(teamInstructions).toContain(
      "Every proposed Singles lineup must contain exactly three Pokemon",
    );
    expect(teamInstructions).toContain(
      "inspect every unordered pair of filled sets",
    );
    expect(teamInstructions).toContain(
      "Complete two mandatory cross-set passes before assigning the team an archetype",
    );
    expect(teamInstructions).toContain(
      "Group all filled sets by canonical selected move id",
    );
    expect(teamInstructions).toContain(
      "enumerate every ordered active pair",
    );
    expect(teamInstructions).toContain(
      "rank that transformed response rather than treating every owner as interchangeable",
    );
    expect(teamInstructions).toContain(
      "changes a Pokemon's apparent identity or conceals its set",
    );
    expect(teamInstructions).toContain(
      "evaluate denial as the first interpretation",
    );
    expect(teamInstructions).toContain(
      "Trick Room reverses move order within priority brackets",
    );
    expect(teamInstructions).toContain(
      "validityStatus is not valid must not appear in a recommended lineup",
    );
    expect(teamInstructions).toContain(
      "silently simulate the opening turn",
    );
    expect(teamInstructions).toContain(
      "unless priority, effective Speed, and the field state",
    );
    expect(teamInstructions).toContain(
      "Trick Room ordering applies only after Trick Room resolves",
    );
    expect(teamInstructions).toContain(
      "Return a top-level object with analysis and strategyAudit",
    );
    expect(teamInstructions).toContain(
      "Record every concrete cross-set interaction used by analysis",
    );
    expect(teamInstructions).toContain(
      "Every bound move must have a matching action",
    );
    expect(teamInstructions).toContain(
      "Create exactly one recommendationEvidence entry per recommendation",
    );
    expect(teamInstructions).toContain(
      "Resistance is not immunity",
    );
    expect(teamInstructions).not.toMatch(
      /Charm|Contrary|Staraptor|Zoroark|Gardevoir|Round/,
    );
  });

  it("keeps common cache content stable while selecting a scope prompt", async () => {
    const create = vi.fn(
      async (requestOptions: {
        prompt_cache_key: string;
        input: Array<{ content: Array<{ text: string }> }>;
      }) => {
        void requestOptions;
        return {
          id: "resp_pokemon",
          service_tier: "default",
          output_text: JSON.stringify({
            ...groundedModelOutput,
            analysis: { ...modelOutput, scope: "pokemon" },
          }),
          usage: null,
        };
      },
    );
    const adapter = createOpenAiLunaAdapter({
      client: { responses: { create } } as never,
    });
    const pokemonRequest = {
      ...request,
      scope: "pokemon",
    } satisfies CopilotAnalysisRequest;

    await adapter.analyze(pokemonRequest);

    expect(create).toHaveBeenCalledOnce();
    const modelRequest = create.mock.calls[0]![0];
    expect(modelRequest.prompt_cache_key).toBe(
      `pokepilot-evaluation-core-v${POKEPILOT_AI_CORE_PROMPT_VERSION}-low`,
    );
    expect(modelRequest.input[0].content[0].text).toBe(
      pokepilotCommonInstructions,
    );
    expect(modelRequest.input[1].content[0].text).toBe(
      getPokePilotScopeInstructions("pokemon"),
    );
    expect(modelRequest.input[2].content[0].text).toContain(
      getPokePilotLocaleInstructions("ko"),
    );
    expect(getPokePilotScopeInstructions("pokemon")).toContain(
      "resistance still takes damage",
    );
    expect(getPokePilotScopeInstructions("pokemon")).toContain(
      "Create exactly one recommendationEvidence entry per recommendation",
    );
    expect(getPokePilotScopeInstructions("pokemon")).toContain(
      "compare every legal presented teammate on four points",
    );
    expect(getPokePilotScopeInstructions("pokemon")).toContain(
      "Assign each candidate a concrete decision delta",
    );
    expect(getPokePilotScopeInstructions("pokemon")).toContain(
      "Either candidate may win when the supplied facts justify it",
    );
    expect(getPokePilotScopeInstructions("pokemon")).toContain(
      "needs to mention that runner-up only when the tradeoff is materially useful",
    );
    expect(getPokePilotScopeInstructions("pokemon")).toContain(
      "Never add a defensive fact merely to prove that a candidate exists",
    );
    expect(getPokePilotScopeInstructions("pokemon")).toContain(
      "Each named cover partner must have a supplied current or projected-Mega resistance or immunity",
    );
    expect(getPokePilotScopeInstructions("pokemon")).toContain(
      "request.typeLabels maps every canonical defensive type",
    );
    expect(getPokePilotScopeInstructions("pokemon")).toContain(
      "scan the current defensiveProfile of every other supplied set",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "Never name or recommend a Pokemon outside that array",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "create at least two minimal candidateFacts",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "one concrete fit fact and one concrete tradeoff fact",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "For addition mode, rank exactly three unique candidates",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "return an empty recommendations array when no supplied exchange is clearly worthwhile",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "Every replacement recommendation must name target.currentDisplayName",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "scan its exact supplied ability, common-move, and usage-option display names",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "must name at least one exact supplied commonSet ability, commonSet move, or usageOptions.alternativeMoves move",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "reconstruct the current team's central game plan",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "Complete three private passes",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "diagnostics.responsibilityCounts",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "weak-to to weakTo",
    );
    expect(getPokePilotScopeInstructions("recommendation")).toContain(
      "Use responsibility only for an exact candidate.responsibilityIds value",
    );
    expect(getPokePilotScopeInstructions("recommendation")).not.toContain(
      "inspect every unordered pair of filled sets",
    );
    const optimizationInstructions = getPokePilotScopeInstructions("optimization");
    expect(optimizationInstructions).toContain("broadly useful sample");
    expect(optimizationInstructions).toContain(
      "without using a configured opponent or exact matchup",
    );
    expect(optimizationInstructions).toContain(
      "independent marginal statistics rather than one observed correlated set",
    );
    expect(optimizationInstructions).toContain(
      "candidate array order as arbitrary rather than a ranking",
    );
    expect(optimizationInstructions).toContain(
      "current sample as a neutral baseline, not a preferred answer",
    );
    expect(optimizationInstructions).toContain(
      "move changes only one move slot of currentBuild",
    );
    expect(optimizationInstructions).toContain(
      "look up both the current and proposed items",
    );
    expect(optimizationInstructions).toContain(
      "use candidate.moveChanges and optimization.moveMechanics",
    );
    expect(optimizationInstructions).toContain(
      "compare every supplied sibling before selecting one",
    );
    expect(optimizationInstructions).toContain(
      "audit the move and item changes as one inseparable proposal",
    );
    expect(optimizationInstructions).toContain(
      "locks the holder into one move",
    );
    expect(optimizationInstructions).toContain(
      "rather than from a manual move-role list",
    );
    expect(optimizationInstructions).toContain(
      "Return one to three unique and strategically distinct supplied candidate ids",
    );
    expect(optimizationInstructions).toContain(
      "Do not claim exact damage, KO, survival, or turn-order results",
    );
    expect(optimizationInstructions).not.toContain(
      "optional exact-matchup candidates",
    );
    expect(optimizationInstructions).not.toContain("speedBenchmark");
  });

  it("omits simultaneous ally sequencing only from Singles Pokemon analysis", () => {
    const singles = getPokePilotScopeInstructions("pokemon", "singles");
    const doubles = getPokePilotScopeInstructions("pokemon", "doubles");
    expect(singles).not.toContain("privately build an ordered partner table");
    expect(singles).not.toContain("only the later responder receives it");
    expect(singles).toContain("A projected Mega effect applies only after activation");
    expect(singles).toContain("scan the current defensiveProfile of every other supplied set");
    expect(doubles).toContain("privately build an ordered partner table");
    expect(doubles).toContain("only the later responder receives it");
    expect(getPokePilotScopeInstructions("pokemon")).toBe(doubles);
  });

  it("uses one explicit output language without adding Hangul to English prompts", () => {
    const englishInstructions = getPokePilotLocaleInstructions("en");
    const koreanInstructions = getPokePilotLocaleInstructions("ko");

    expect(englishInstructions).toContain("English only");
    expect(englishInstructions).not.toMatch(/[\uac00-\ud7a3]/u);
    expect(koreanInstructions).toContain("Korean only");
    expect(koreanInstructions).toContain("확정 N타");
    expect(koreanInstructions).toContain("formal polite prose");
    expect(koreanInstructions).toContain("-습니다");
    expect(koreanInstructions).toContain("branch as 선택지");
    expect(koreanInstructions).toContain("role as 역할");
    expect(koreanInstructions).not.toContain("English only");
    expect(pokepilotCommonInstructions).toContain(
      "title, paragraphs, and recommendations",
    );
    expect(pokepilotCommonInstructions).toContain(
      "instead of separately labeled strengths, weaknesses, checks",
    );
  });

  it("preserves usage when Luna returns malformed structured output", async () => {
    const create = vi.fn(async () => ({
      id: "resp_incomplete",
      service_tier: "default",
      output_text: '{"analysis":',
      usage: {
        input_tokens: 1_000,
        input_tokens_details: {
          cached_tokens: 800,
          cache_write_tokens: 0,
        },
        output_tokens: 500,
        output_tokens_details: {
          reasoning_tokens: 300,
        },
        total_tokens: 1_500,
      },
    }));
    const adapter = createOpenAiLunaAdapter({
      client: {
        responses: { create },
      } as never,
      reasoningEffort: "medium",
    });

    await expect(adapter.analyze(request)).resolves.toMatchObject({
      output: null,
      validationErrors: [
      "Model returned output that could not be parsed as JSON.",
      ],
      usage: {
        inputTokens: 1_000,
        cachedInputTokens: 800,
        outputTokens: 500,
        reasoningTokens: 300,
        totalTokens: 1_500,
        costUsd: 0.000278,
      },
      responseMetadata: {
        responseId: "resp_incomplete",
        reasoningEffort: "medium",
      },
    });
  });
});
