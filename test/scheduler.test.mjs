import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { test } from "node:test";

const binary = fileURLToPath(new URL("../bin/doitify.mjs", import.meta.url));
const runAsync = promisify(execFile);
const mockClient = `
const prompt = process.argv[1];
const marker = prompt.match(/DOITIFY_MONITOR_OK [a-f0-9-]{36}/)?.[0];
console.log("PRIVATE_TRANSCRIPT_NOT_IN_LOGS");
if (prompt.includes("preflight check only")) console.log(marker);
else setTimeout(() => console.log(marker), Number(process.argv[2] ?? 0));
`;

async function workspace(t) {
  const target = await mkdtemp(path.join(tmpdir(), "doitify-scheduler-"));
  const directory = path.join(target, ".doitify/agent-scripts/scheduler");
  await mkdir(path.join(target, ".doitify/templates"), { recursive: true });
  await writeFile(path.join(target, "DOITIFY.md"), "fixture\n");
  await writeFile(path.join(target, ".doitify/project.md"), "fixture\n");
  await writeFile(path.join(target, ".doitify/templates/monitoring-prompt.md"), "fixture\n");
  const args = (action, extra = []) => [binary, "scheduler", action, "--target", target, ...extra];
  const call = (action, extra) => JSON.parse(execFileSync(process.execPath, args(action, extra), { encoding: "utf8" }));
  t.after(async () => {
    try {
      call("stop");
      await waitUntil(() => call("status").status !== "stopping");
    } finally {
      await rm(target, { recursive: true, force: true });
    }
  });
  return { target, directory, args, call };
}

async function configure(fixture, changes = {}) {
  fixture.call("prepare");
  const file = path.join(fixture.directory, "config.json");
  const config = JSON.parse(await readFile(file, "utf8"));
  Object.assign(config, {
    accountId: "fixture-account",
    boardId: "fixture-board",
    client: "fixture",
    model: "none",
    command: [process.execPath, "-e", mockClient, "{prompt}", "0"],
    intervalSeconds: 60,
    timeoutSeconds: 3,
    durationMinutes: 2,
    maxRuns: 2,
    ...changes,
  });
  await writeFile(file, JSON.stringify(config));
  return { file, config };
}

async function waitUntil(predicate) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await delay(100);
  }
  assert.fail("Scheduler did not reach the expected state.");
}

test("prepare is non-executing and start requires current verified access proof", async (t) => {
  const fixture = await workspace(t);
  assert.equal(fixture.call("status").status, "not-configured");
  const { file, config } = await configure(fixture);
  assert.equal(fixture.call("prepare").status, "preserved");
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), config);
  assert.throws(() => fixture.call("start"), /Run scheduler check successfully/);
  assert.equal(fixture.call("check").status, "verified");
  await writeFile(file, JSON.stringify({ ...config, intervalSeconds: 120 }));
  assert.throws(() => fixture.call("start"), /current config/);
  assert.equal(fixture.call("status").jobId, null);
});

test("external ticks enforce cadence, expiry, single registration and stop", async (t) => {
  const fixture = await workspace(t);
  await configure(fixture);
  assert.equal(fixture.call("check").status, "verified");
  const initial = fixture.call("start", ["--external"]);
  assert.equal(initial.mode, "external");
  assert.equal(initial.externalTickObserved, false);
  assert.equal(fixture.call("start", ["--external"]).jobId, initial.jobId);
  const tick = fixture.call("tick");
  assert.equal(tick.runs, 1);
  assert.equal(tick.externalTickObserved, true);
  assert.equal(tick.lastRun.outcome, "verified");
  assert.equal(fixture.call("tick").status, "not-due");
  assert.equal(fixture.call("stop").status, "stopped");
  assert.equal(fixture.call("tick").status, "inactive");
  assert.throws(() => fixture.call("start", ["--external"]), /Run scheduler check successfully/);
  const logs = fixture.call("logs");
  assert.ok(logs.some((entry) => entry.outcome === "verified"));
  assert.doesNotMatch(JSON.stringify(logs), /PRIVATE_TRANSCRIPT/);
});

test("detached local scheduler really runs and stops at its approved run count", async (t) => {
  const fixture = await workspace(t);
  await configure(fixture, { maxRuns: 1 });
  fixture.call("check");
  const initial = fixture.call("start");
  assert.equal(initial.mode, "local");
  await waitUntil(() => fixture.call("status").status === "expired");
  const result = fixture.call("status");
  assert.equal(result.jobId, initial.jobId);
  assert.equal(result.runs, 1);
  assert.equal(result.verified, true);
  assert.equal(result.nextRunAt, null);
});

test("overlapping ticks skip and stop cancels an active process", async (t) => {
  const fixture = await workspace(t);
  await configure(fixture, {
    command: [process.execPath, "-e", mockClient, "{prompt}", "30000"],
    timeoutSeconds: 9,
  });
  fixture.call("check");
  fixture.call("start", ["--external"]);
  const pending = runAsync(process.execPath, fixture.args("tick"));
  await waitUntil(() => fixture.call("status").lock?.phase === "running");
  assert.equal(fixture.call("tick").status, "busy");
  assert.ok(["stopping", "stopped"].includes(fixture.call("stop").status));
  await pending;
  const result = fixture.call("status");
  assert.equal(result.status, "stopped");
  assert.equal(result.lastRun.outcome, "stopped");
  assert.equal(result.runs, 1);
});

test("timeouts and missing client proof halt jobs and never claim success", async (t) => {
  const fixture = await workspace(t);
  await configure(fixture, {
    command: [process.execPath, "-e", mockClient, "{prompt}", "30000"],
    timeoutSeconds: 1,
    toolLimit: "advisory-approved",
  });
  assert.equal(fixture.call("check").toolLimit, "advisory-approved");
  fixture.call("start", ["--external"]);
  const result = fixture.call("tick");
  assert.equal(result.status, "failed");
  assert.equal(result.lastRun.outcome, "timeout");
  assert.equal(result.verified, false);
  assert.equal(fixture.call("tick").status, "inactive");

  await configure(fixture, { command: [process.execPath, "-e", "console.log('done')", "{prompt}"] });
  const check = spawnSync(process.execPath, fixture.args("check"), { encoding: "utf8" });
  assert.equal(check.status, 1);
  assert.equal(JSON.parse(check.stdout).status, "missing-proof");
});

test("changed approved config stops future ticks and live locks are never reclaimed", async (t) => {
  const fixture = await workspace(t);
  const { file, config } = await configure(fixture);
  fixture.call("check");
  fixture.call("start", ["--external"]);
  await writeFile(file, JSON.stringify({ ...config, maxRuns: 10 }));
  assert.equal(fixture.call("tick").status, "config-changed");
  assert.equal(fixture.call("status").runs, 0);

  const lock = path.join(fixture.directory, "run.lock");
  await writeFile(lock, JSON.stringify({ pid: process.pid, phase: "idle", childPid: null }));
  assert.throws(() => fixture.call("recover"), /Cannot prove this lock/);
  const exitedPid = Number(execFileSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" }));
  await writeFile(lock, JSON.stringify({ pid: exitedPid, phase: "idle", childPid: null }));
  assert.equal(fixture.call("recover").status, "recovered-lock");
  assert.equal(fixture.call("recover").status, "no-lock");
});
