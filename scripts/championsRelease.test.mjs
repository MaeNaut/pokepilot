import { describe, expect, it, vi } from "vitest";
import { candidateKind, checkApproval, checkProtection, checkQA } from "./lib/championsRelease.mjs";

const repo = { full_name: "MaeNaut/pokepilot" };
const owner = { login: "MaeNaut" };
const bot = { login: "github-actions[bot]" };
const main = "a".repeat(40);
const sha = "b".repeat(40);
const tree = { sha: "c".repeat(40) };
const run = {
  path: ".github/workflows/qa.yml", head_repository: repo, head_branch: "develop",
  head_sha: sha, conclusion: "success", actor: bot, event: "workflow_dispatch",
};
const commit = {
  sha, parents: [{ sha: main }], commit: {
    author: { email: "github-actions[bot]@users.noreply.github.com" }, message: "Refresh Champions data for QA", tree,
  },
  files: [{ filename: "public/data/showdown-items-md.json", status: "modified" }],
};
const steps = [
  "Apply QA migrations and deploy the separate QA Worker",
  "Verify QA authentication boundary without paid calls",
  "Verify deployed Champions data",
  "Check QA login and analysis provisioning without reading secret values",
].map(name => ({ name, conclusion: "success" }));
const jobs = [{ name: "verify", conclusion: "success" }, { name: "deploy", conclusion: "success", steps }];

describe("Champions production gate", () => {
  it("requires the real QA deployment and every live check for the exact commit", () => {
    checkQA(run, jobs, sha);
    expect(() => checkQA(run, jobs, main)).toThrow();
    expect(() => checkQA({ ...run, head_branch: "main" }, jobs, sha)).toThrow();
    expect(() => checkQA({ ...run, head_repository: { full_name: "fork" } }, jobs, sha)).toThrow();
    expect(() => checkQA(run, jobs.slice(1), sha)).toThrow();
    for (const step of steps) {
      const copy = structuredClone(jobs);
      copy[1].steps.find(s => s.name === step.name).conclusion = "skipped";
      expect(() => checkQA(run, copy, sha)).toThrow();
    }
  });

  it("requires the sole owner, no bypass and exactly one branch policy", () => {
    const environment = {
      can_admins_bypass: false, deployment_branch_policy: { custom_branch_policies: true },
      protection_rules: [{ type: "required_reviewers", prevent_self_review: false, reviewers: [{ type: "User", reviewer: owner }] }],
    };
    const policies = { total_count: 1, branch_policies: [{ type: "branch", name: "main" }] };
    checkProtection(environment, policies);
    expect(() => checkProtection({ ...environment, can_admins_bypass: true }, policies)).toThrow();
    expect(() => checkProtection({ ...environment, protection_rules: [] }, policies)).toThrow();
    expect(() => checkProtection(environment, { ...policies, total_count: 2 })).toThrow();
    expect(() => checkProtection(environment, { ...policies, branch_policies: [{ type: "tag", name: "main" }] })).toThrow();
  });

  it("never accepts a missing, rejected, bot or wrong-environment approval", () => {
    const approval = { state: "approved", user: owner, environments: [{ id: 1, name: "Production" }] };
    checkApproval([approval], 1);
    expect(() => checkApproval([], 1)).toThrow();
    expect(() => checkApproval([approval], 2)).toThrow();
    expect(() => checkApproval([{ ...approval, state: "rejected" }], 1)).toThrow();
    expect(() => checkApproval([{ ...approval, user: bot }], 1)).toThrow();
  });

  it("permits a bot refresh but not extra commits, unrelated files or manual imitations", async () => {
    const get = vi.fn();
    expect(await candidateKind(get, run, main, commit)).toBe("catalog");
    for (const delta of [
      { commit: { ...commit.commit, author: { email: "manual" } } }, { parents: [{ sha }] }, { parents: [{ sha: main }, { sha }] },
      { files: [...commit.files, { filename: "worker/entry.ts", status: "modified" }] },
      { files: [{ ...commit.files[0], status: "removed" }] },
    ]) expect(await candidateKind(get, run, main, { ...commit, ...delta })).toBeNull();
    expect(await candidateKind(get, { ...run, actor: owner }, main, commit)).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it("matches the actual owner-merged PR, bot issue, tested files and entire tree", async () => {
    const push = { ...run, actor: owner, event: "push" };
    const change = { ...commit, stats: { total: 120 }, files: [
      { filename: "src/calculator/damage.ts", status: "modified" },
      { filename: "src/calculator/damage.test.ts", status: "added" },
    ] };
    const head = "d".repeat(40);
    const pr = {
      number: 13, title: "[Champions auto #12] update", user: owner, merged_by: owner, merged: true,
      base: { repo, ref: "develop" }, merge_commit_sha: sha, commits: 1, body: main + " " + head,
      head: { repo, sha: head, ref: "codex/champions-issue-12-" + main.slice(0, 12) },
    };
    const issue = { user: bot, title: "Champions: review official updates" };
    const original = { parents: commit.parents, tree };
    const get = async path => ({
      ["commits/" + sha + "/pulls"]: [pr], "pulls/13": pr, "issues/12": issue, ["git/commits/" + head]: original,
    })[path];
    const check = () => candidateKind(get, push, main, change);
    expect(await check()).toBe("PR #13");
    change.stats.total = 251;
    expect(await check()).toBeNull();
    change.stats.total = 120;
    original.tree = { sha };
    expect(await check()).toBeNull();
    original.tree = tree;
    issue.user = owner;
    expect(await check()).toBeNull();
    issue.user = bot;
    change.files.pop();
    expect(await check()).toBeNull();
  });
});
