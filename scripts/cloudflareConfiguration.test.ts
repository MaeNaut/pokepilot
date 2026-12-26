import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const production = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
const qa = JSON.parse(readFileSync("wrangler.qa.jsonc", "utf8"));

describe("Cloudflare production / QA configuration", () => {
  it("cannot deploy the QA config over the production Worker", () => {
    expect(production.name).toBe("pokepilot");
    expect(qa.name).toBe("qa-pokepilot");
    expect(qa.routes).toBeUndefined();
    expect(qa.d1_databases[0].database_id).not.toBe(production.d1_databases[0].database_id);
  });

  it("deploys separate gate classes and scopes for production and QA", () => {
    expect(production.main).toBe("./worker/entry.ts");
    expect(qa.main).toBe("./worker/entry.ts");
    expect(production.migrations).toEqual([{ tag: "v1-analysis-gate", new_sqlite_classes: ["PokePilotAnalysisGate"] }]);
    expect(qa.migrations).toEqual([{ tag: "v1-qa-analysis-gate", new_sqlite_classes: ["PokePilotAnalysisGate"] }]);
    expect(qa.durable_objects.bindings[0]).toEqual({
      name: "POKEPILOT_ANALYSIS_GATE", class_name: "PokePilotAnalysisGate",
    });
    expect(production.vars.POKEPILOT_ANALYSIS_GATE_SCOPE).toBe("production");
    expect(qa.vars.POKEPILOT_ANALYSIS_GATE_SCOPE).toBe("qa");
    expect(production.vars.POKEPILOT_ANALYSIS_PAUSED).toBe("false");
    expect(qa.vars.POKEPILOT_ANALYSIS_PAUSED).toBe("false");
  });

  it.each([
    ["ci", "Production", "CLOUDFLARE_PRODUCTION_DEPLOY_TOKEN"],
    ["qa", "Preview", "CLOUDFLARE_QA_DEPLOY_TOKEN"],
  ])("only uses the %s environment token for deployment", (file, environment, token) => {
    const workflow = readFileSync(`.github/workflows/${file}.yml`, "utf8");
    const [verify, deploy] = workflow.split("\n  deploy:");
    expect(verify).not.toContain("secrets.CLOUDFLARE_");
    expect(deploy).not.toContain("retire-credentials.sql");
    expect(deploy).toContain(`environment: ${environment}`);
    const refs = [...deploy.matchAll(/secrets\.(CLOUDFLARE_\w*TOKEN)/g)].map(match => match[1]);
    expect(new Set(refs)).toEqual(new Set([token]));
  });

  it("keeps domain discovery out of the Worker upload but still publishes the configured domain", () => {
    const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
    expect(production.routes).toEqual([{ pattern: "pokepilot.app", custom_domain: true }]);
    expect(production.workers_dev).toBe(true);
    const commands = workflow.split(/\r?\n/).map(line => line.trim());
    const upload = commands.indexOf("npx --no-install wrangler deploy --config wrangler.worker.jsonc");
    expect(upload).toBeGreaterThan(0);
    expect(commands.slice(upload - 1, upload + 2)).toEqual([
      "jq 'del(.routes)' wrangler.jsonc > wrangler.worker.jsonc",
      "npx --no-install wrangler deploy --config wrangler.worker.jsonc",
      "npx --no-install wrangler triggers deploy --config wrangler.jsonc",
    ]);
  });

  it("deploys develop only to QA without copying production secrets", () => {
    const workflow = readFileSync(".github/workflows/qa.yml", "utf8");
    expect(workflow).toContain("branches: [develop]");
    expect(workflow).toContain("d1 migrations apply pokepilot-qa --remote --config wrangler.qa.jsonc");
    expect(workflow).toContain("wrangler deploy --config wrangler.qa.jsonc");
    expect(workflow).not.toMatch(/wrangler deploy\s*$/m);
    expect(workflow).not.toContain("secret put");
    expect(workflow).not.toContain("secret bulk");
    expect(workflow).toContain("QA bootstrap only");
    expect(workflow).toContain("OPENAI_API_KEY");
  });
});
