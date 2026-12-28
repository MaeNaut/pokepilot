import assert from "node:assert/strict";

const owner = "MaeNaut";
const repo = owner + "/pokepilot";
const bot = "github-actions[bot]";
const catalogs = new Set([
  "public/data/showdown-battle-md.json",
  "public/data/showdown-regulation-md.json",
  "public/data/showdown-items-md.json",
  "public/data/showdown-abilities-md.json",
  "server/battleReference.generated.json",
]);
const source = /^src\/(?:(?:calculator|data|battleFormat)\/[\w./-]+|api\/(?:battleUsageData|pokemonIndex|showdownData)(?:\.test)?)\.ts$/;

export function checkProtection(environment, policies) {
  const reviewers = environment.protection_rules.find(rule => rule.type === "required_reviewers");
  assert.equal(environment.can_admins_bypass, false, "Production must forbid administrator bypass");
  assert.equal(reviewers?.prevent_self_review, false, "Solo owner must be able to approve manual releases");
  assert.deepEqual(reviewers.reviewers.map(r => [r.type, r.reviewer.login]), [["User", owner]]);
  assert.equal(environment.deployment_branch_policy?.custom_branch_policies, true);
  assert.equal(policies.total_count, 1);
  assert.deepEqual(policies.branch_policies.map(p => [p.type, p.name]), [["branch", "main"]]);
}

export function checkApproval(reviews, environmentId) {
  assert(reviews.some(r => r.state === "approved" && r.user.login === owner &&
    r.environments.some(e => e.id === environmentId && e.name === "Production")),
  "No owner approval for this Production deployment");
}

export function checkQA(run, jobs, sha) {
  assert.equal(run.path, ".github/workflows/qa.yml");
  assert.equal(run.head_repository.full_name, repo);
  assert.equal(run.head_branch, "develop");
  assert.equal(run.head_sha, sha);
  assert.equal(run.conclusion, "success");
  assert(jobs.some(job => job.name === "verify" && job.conclusion === "success"));
  const deploy = jobs.find(job => job.name === "deploy");
  assert.equal(deploy?.conclusion, "success");
  for (const name of [
    "Apply QA migrations and deploy the separate QA Worker",
    "Verify QA authentication boundary without paid calls",
    "Verify deployed Champions data",
    "Check QA login and analysis provisioning without reading secret values",
  ]) {
    assert(deploy.steps.some(step => step.name === name && step.conclusion === "success"), name);
  }
}

// The whole delta from main must be exactly one recognized update. Never infer
// provenance from a commit subject alone, or execute code from the QA checkout.
export async function candidateKind(get, run, main, commit) {
  if (commit.parents.length !== 1 || commit.parents[0].sha !== main ||
      commit.sha !== run.head_sha || !commit.files?.length ||
      commit.files.some(f => !["modified", "added"].includes(f.status))) return null;
  if (run.event === "workflow_dispatch" && run.actor.login === bot &&
      commit.commit.author.email === "github-actions[bot]@users.noreply.github.com" &&
      commit.commit.message.trim() === "Refresh Champions data for QA" &&
      commit.files.length <= catalogs.size && commit.files.every(f => f.status === "modified" && catalogs.has(f.filename))) {
    return "catalog";
  }
  if (run.event !== "push" || run.actor.login !== owner || commit.files.length > 6 ||
      commit.stats.total > 250 || !commit.files.every(f => source.test(f.filename)) ||
      !commit.files.some(f => f.filename.endsWith(".test.ts")) ||
      !commit.files.some(f => !f.filename.endsWith(".test.ts"))) return null;

  const prs = await get("commits/" + commit.sha + "/pulls");
  const merged = prs.filter(pr => pr.merge_commit_sha === commit.sha && pr.base.ref === "develop");
  if (merged.length !== 1) return null;
  const pr = await get("pulls/" + merged[0].number);
  const issue = /^\[Champions auto #(\d+)\] /.exec(pr.title)?.[1];
  if (!issue || !pr.merged || pr.draft || pr.merged_by?.login !== owner || pr.user.login !== owner ||
      pr.base.repo.full_name !== repo || pr.base.ref !== "develop" || pr.head.repo?.full_name !== repo ||
      pr.merge_commit_sha !== commit.sha || pr.commits !== 1 ||
      pr.head.ref !== "codex/champions-issue-" + issue + "-" + main.slice(0, 12) ||
      !pr.body?.includes(main) || !pr.body.includes(pr.head.sha)) return null;
  const ticket = await get("issues/" + issue);
  if (ticket.pull_request || ticket.user.login !== bot ||
      !["Champions: review official updates", "Champions: automatic update blocked"].includes(ticket.title)) return null;
  const head = await get("git/commits/" + pr.head.sha);
  if (head.parents.length !== 1 || head.parents[0].sha !== main || head.tree.sha !== commit.commit.tree.sha) return null;
  return "PR #" + pr.number;
}
