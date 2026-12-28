import assert from "node:assert/strict";
import { appendFileSync, readFileSync } from "node:fs";
import { candidateKind, checkApproval, checkProtection, checkQA } from "./lib/championsRelease.mjs";

const env = process.env;
const repo = "MaeNaut/pokepilot";
assert.equal(env.GITHUB_REPOSITORY, repo);
assert.equal(env.GITHUB_REF, "refs/heads/main");
const mode = process.argv[2];
const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8"));
const sha = mode === "promote" ? event.workflow_run.head_sha : env.GITHUB_SHA;
assert.match(sha, /^[0-9a-f]{40}$/);

async function api(path, method = "GET", data) {
  const res = await fetch("https://api.github.com/repos/" + repo + "/" + path, {
    method, headers: { authorization: "Bearer " + env.GH_TOKEN, "content-type": "application/json" },
    redirect: "error", signal: AbortSignal.timeout(20000), body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(method + " " + path + " returned " + res.status);
  return res.status === 204 ? null : res.json();
}
const tip = async branch => (await api("git/ref/heads/" + branch)).object.sha;
const note = message => appendFileSync(env.GITHUB_STEP_SUMMARY, message + "\n");

async function verifyRelease() {
  const environment = await api("environments/Production");
  checkProtection(environment, await api("environments/Production/deployment-branch-policies"));
  if (mode === "approved") {
    checkApproval(await api("actions/runs/" + env.GITHUB_RUN_ID + "/approvals"), environment.id);
  }
  const runs = await api("actions/workflows/qa.yml/runs?branch=develop&head_sha=" + sha + "&per_page=1");
  const run = runs.workflow_runs[0];
  assert(run, "No QA run for this revision");
  if (mode === "promote") assert.equal(run.id, event.workflow_run.id);
  const jobs = await api("actions/runs/" + run.id + "/jobs");
  checkQA(run, jobs.jobs, sha);
  assert.equal(await tip("develop"), sha, "Superseded QA revision");
  assert.equal(await tip("main"), env.GITHUB_SHA, "Superseded production revision");
  note("[Verified QA](" + run.html_url + ") for " + sha);
  return run;
}

if (mode === "promote") {
  assert.equal(env.GITHUB_EVENT_NAME, "workflow_run");
  const run = event.workflow_run;
  const kind = await candidateKind(api, run, env.GITHUB_SHA, await api("commits/" + sha));
  if (!kind || await tip("develop") !== sha) {
    note("Manual, mixed, or superseded change. No automatic promotion.");
  } else {
    await verifyRelease();
    const updated = await api("git/refs/heads/main", "PATCH", { sha, force: false });
    assert.equal(updated.object.sha, sha);
    note("Fast-forwarded main: " + kind);
    // A GITHUB_TOKEN push does not trigger push workflows. Request CI explicitly.
    await api("actions/workflows/ci.yml/dispatches", "POST", {
      ref: "main", inputs: { approved_sha: sha },
    });
    note("Requested CI. Production still requires owner approval.");
  }
} else if (mode === "inspect") {
  assert.equal(env.GITHUB_EVENT_NAME, "push");
  await verifyRelease();
} else {
  assert(["request", "approved"].includes(mode));
  assert.equal(env.GITHUB_EVENT_NAME, "workflow_dispatch");
  assert.equal(event.inputs.approved_sha, sha);
  await verifyRelease();
}
