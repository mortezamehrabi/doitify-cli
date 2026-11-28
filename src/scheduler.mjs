import { spawn, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, open, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { existingFile, safePath } from "./init.mjs";

const modulePath = fileURLToPath(import.meta.url);
const schedulerPath = ".doitify/agent-scripts/scheduler";
const promptPath = ".doitify/templates/monitoring-prompt.md";
const proofLifetime = 30 * 60 * 1000;
const defaults = {
  schemaVersion: 1,
  accountId: "",
  boardId: "",
  client: "",
  model: "",
  command: [],
  intervalSeconds: 600,
  timeoutSeconds: 120,
  durationMinutes: 1440,
  maxRuns: 144,
  maxToolCalls: 20,
  toolLimit: "client-enforced",
};
const help = `Usage:
  doitify scheduler prepare [--target PATH]
  doitify scheduler check [--target PATH]
  doitify scheduler start [--target PATH] [--external]
  doitify scheduler tick [--target PATH]
  doitify scheduler status [--target PATH]
  doitify scheduler stop [--target PATH]
  doitify scheduler logs [--target PATH]
  doitify scheduler recover [--target PATH]

Prepare creates a local config template; fill it with an approved, verified
read-only client command before check/start. Start requires a successful check.
External mode requires separately registering a platform timer to call tick.
`;

function digest(content) {
  return createHash("sha256").update(content).digest("hex");
}

async function readJson(file) {
  const previous = await existingFile(file);
  return previous ? parseJson(previous.content, file) : null;
}

function parseJson(content, file) {
  try {
    return JSON.parse(content);
  } catch {
    throw new Error(`Invalid scheduler JSON: ${file}`);
  }
}

async function writeJson(file, value) {
  await safePath(file);
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { flag: "wx", mode: 0o600 });
    await rename(temporary, file);
  } finally {
    await unlink(temporary).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

async function workspaceAt(target) {
  const root = await safePath(target);
  if (!await existingFile(path.join(root, "DOITIFY.md"))) throw new Error("Run doitify init first.");
  const directory = await safePath(path.join(root, schedulerPath));
  return {
    root,
    directory,
    config: path.join(directory, "config.json"),
    proof: path.join(directory, "proof.json"),
    state: path.join(directory, "job.json"),
    lock: path.join(directory, "run.lock"),
    recoveryLock: path.join(directory, "recover.lock"),
  };
}

async function makeDirectory(workspace) {
  await mkdir(workspace.directory, { recursive: true, mode: 0o700 });
}

async function withLock(workspace, action, skipBusy = false) {
  let handle;
  try {
    await safePath(workspace.lock);
    handle = await open(workspace.lock, "wx", 0o600);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (skipBusy) return { status: "busy" };
    throw new Error("Scheduler is busy or has a stale run.lock. Inspect its owner before recovery.");
  }
  let retain = false;
  try {
    const owner = { pid: process.pid, startedAt: Date.now(), phase: "idle", childPid: null };
    const updateOwner = async (phase, childPid = null) => {
      if (phase === "uncertain") retain = true;
      const content = Buffer.from(JSON.stringify({ ...owner, phase, childPid }));
      await handle.truncate(0);
      const { bytesWritten } = await handle.write(content, 0, content.length, 0);
      if (bytesWritten !== content.length) throw new Error("Could not write scheduler lock ownership.");
    };
    await updateOwner("idle");
    return await action(updateOwner);
  } finally {
    await handle.close();
    if (!retain) await unlink(workspace.lock);
  }
}

function validText(value) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 256 && !/[\r\n\0]/.test(value);
}

function integerBetween(value, minimum, maximum) {
  return Number.isInteger(value) && value >= minimum && value <= maximum;
}

async function loadConfig(workspace) {
  const file = await existingFile(workspace.config);
  if (!file) throw new Error("Run scheduler prepare and fill config.json first.");
  const config = parseJson(file.content, workspace.config);
  if (!config || config.schemaVersion !== 1 ||
      !["accountId", "boardId", "client", "model"].every((field) => validText(config[field]))) {
    throw new Error("Set the verified accountId, boardId, client and model in scheduler/config.json.");
  }
  if (!Array.isArray(config.command) || config.command.length < 2 || config.command.length > 64 ||
      !config.command.every((argument) => typeof argument === "string" && argument.length <= 8192 && !argument.includes("\0")) ||
      !path.isAbsolute(config.command[0]) || config.command.slice(1).filter((argument) => argument === "{prompt}").length !== 1) {
    throw new Error("Set command to an argument array with an absolute executable path and one {prompt} argument.");
  }
  if (!integerBetween(config.intervalSeconds, 60, 86400) ||
      !integerBetween(config.timeoutSeconds, 1, config.intervalSeconds) ||
      !integerBetween(config.durationMinutes, 1, 10080) ||
      !integerBetween(config.maxRuns, 1, 10080) ||
      !integerBetween(config.maxToolCalls, 1, 1000) ||
      !["client-enforced", "advisory-approved"].includes(config.toolLimit)) {
    throw new Error("Invalid scheduler limits or toolLimit. Use finite, approved limits; timeout must not exceed the interval.");
  }
  return { config, fingerprint: digest(file.content) };
}

async function readJob(workspace) {
  const job = await readJson(workspace.state);
  if (job && (typeof job.id !== "string" || !/^[a-f0-9-]{36}$/.test(job.id) ||
      !["local", "external"].includes(job.mode) || !Array.isArray(job.history) ||
      !Number.isFinite(job.expiresAt) || !Number.isInteger(job.runs) || job.runs < 0 ||
      (job.status === "active" && !Number.isFinite(job.nextRunAt)))) {
    throw new Error("Invalid scheduler job record.");
  }
  return job;
}

function stopPath(workspace, job) {
  return path.join(workspace.directory, `stop-${job.id}`);
}

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}

function processGroupAlive(pid) {
  if (process.platform === "win32") return true;
  try {
    process.kill(-pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}

function effectiveStatus(workspace, job) {
  if (!job) return "not-configured";
  if (job.status !== "active") return job.status;
  if (existsSync(stopPath(workspace, job))) return "stopping";
  if (Date.now() >= job.expiresAt) return "expired";
  if (job.mode === "local" && !processAlive(job.pid)) return "interrupted";
  return "active";
}

function addEvent(job, outcome, details = {}) {
  job.history = [...job.history, { at: new Date().toISOString(), outcome, ...details }].slice(-50);
}

function finish(job, status) {
  job.status = status;
  job.nextRunAt = null;
  addEvent(job, status);
}

function terminate(child) {
  if (!child.pid) return;
  if (process.platform === "win32") {
    const taskkill = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "taskkill.exe");
    const result = spawnSync(taskkill, ["/PID", String(child.pid), "/T", "/F"], {
      stdio: "ignore", windowsHide: true, timeout: 5000,
    });
    if (result.status !== 0) {
      child.kill();
      throw new Error("Could not confirm process-tree termination.");
    }
    return;
  }
  try {
    process.kill(-child.pid, "SIGKILL");
  } catch (error) {
    if (error.code !== "ESRCH") child.kill("SIGKILL");
  }
}

async function runCheck(workspace, config, { probe = false, job, track } = {}) {
  if (!await existingFile(path.join(workspace.root, ".doitify/project.md"))) {
    throw new Error("Project settings are missing.");
  }
  const template = await existingFile(path.join(workspace.root, promptPath));
  if (!template) throw new Error("Monitoring prompt is missing. Update Doitify first.");
  const marker = `DOITIFY_MONITOR_OK ${randomUUID()}`;
  const prompt = [
    "Perform one bounded Doitify read-only monitoring check in this working directory.",
    `Expected account: ${JSON.stringify(config.accountId)}; expected Board: ${JSON.stringify(config.boardId)}.`,
    "Read DOITIFY.md and the current project settings; verify live whoami and Board access before proceeding.",
    probe ? "This is a preflight check only: verify access and stop without reading task content." :
      `Read and follow the current ${promptPath} for relevant read-only checks.`,
    `Use at most ${config.maxToolCalls} tool calls. Do not modify Doitify data, send messages, submit reports, execute tasks, launch agents or manage schedules.`,
    "If access, permissions, scope or a required check fails, do not emit the success marker.",
    `On verified success, output exactly this final line: ${marker}`,
  ].join("\n");
  const args = config.command.slice(1).map((argument) => argument === "{prompt}" ? prompt : argument);
  const startedAt = Date.now();
  const timeout = Math.min(config.timeoutSeconds * 1000, job ? job.expiresAt - startedAt : Infinity);
  if (timeout <= 0) return { outcome: "expired", durationMs: 0 };
  await track("launching");

  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(config.command[0], args, {
        cwd: workspace.root, stdio: ["ignore", "pipe", "pipe"],
        detached: true, windowsHide: true, shell: false,
      });
    } catch {
      void track("idle").catch(() => {}).then(() => resolve({ outcome: "spawn-failed", durationMs: Date.now() - startedAt }));
      return;
    }
    let tail = "";
    let stopped;
    let completed = false;
    let grace;
    const tracked = track("running", child.pid ?? null).catch(() => false);
    const complete = async (outcome, code = null) => {
      if (completed) return;
      completed = true;
      clearTimeout(deadline);
      clearTimeout(grace);
      clearInterval(stopCheck);
      child.stdout.destroy();
      child.stderr.destroy();
      if (outcome === "termination-unconfirmed") child.unref();
      const trackedResult = await tracked;
      try {
        if (outcome === "termination-unconfirmed") await track("uncertain", child.pid);
        else await track("idle");
      } catch {
        outcome = "lock-write-failed";
      }
      resolve({ outcome: trackedResult === false && outcome !== "termination-unconfirmed" ? "lock-write-failed" : outcome, code, durationMs: Date.now() - startedAt });
    };
    const cancel = (outcome) => {
      if (stopped || completed) return;
      stopped = outcome;
      try {
        terminate(child);
      } catch {
        stopped = "termination-unconfirmed";
      } finally {
        grace = setTimeout(() => complete("termination-unconfirmed"), 6000);
      }
    };
    const deadline = setTimeout(() => cancel("timeout"), timeout);
    const stopCheck = setInterval(() => {
      if (job && existsSync(stopPath(workspace, job))) cancel("stopped");
    }, 250);
    void tracked.then((result) => { if (result === false) cancel("lock-write-failed"); });
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      // Never persist transcripts, tokens, or task content.
      tail = (tail + chunk).slice(-8192);
    });
    child.stderr.resume();
    child.once("error", () => complete(stopped || "spawn-failed"));
    child.once("close", (code) => {
      const verified = tail.trimEnd().split(/\r?\n/).at(-1)?.trim() === marker;
      if (!stopped && process.platform !== "win32" && child.pid && processGroupAlive(child.pid)) {
        try {
          terminate(child);
          stopped = "lingering-processes";
        } catch {
          stopped = "termination-unconfirmed";
        }
      }
      complete(stopped || (code === 0 && verified ? "verified" : code === 0 ? "missing-proof" : "failed"), code);
    });
  });
}

async function prepare(workspace) {
  await makeDirectory(workspace);
  try {
    await writeFile(workspace.config, `${JSON.stringify(defaults, null, 2)}\n`, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    return { status: "preserved", config: workspace.config };
  }
  return { status: "prepared", config: workspace.config };
}

async function status(workspace) {
  const job = await readJob(workspace);
  const proof = await readJson(workspace.proof);
  const effective = effectiveStatus(workspace, job);
  const lock = await readJson(workspace.lock).catch(() => ({ phase: "unknown" }));
  return {
    status: effective,
    prepared: Boolean(await existingFile(workspace.config)),
    jobId: job?.id ?? null,
    mode: job?.mode ?? null,
    expiresAt: job?.expiresAt ?? null,
    nextRunAt: effective === "active" ? job.nextRunAt : null,
    runs: job?.runs ?? 0,
    lastRun: job?.lastRun ?? null,
    verified: Boolean(job?.verifiedAt),
    limits: job?.limits ?? null,
    externalTickObserved: job?.mode === "external" ? Boolean(job.verifiedAt) : null,
    lock,
    proof,
  };
}

async function check(workspace) {
  await makeDirectory(workspace);
  return withLock(workspace, async (track) => {
    const job = await readJob(workspace);
    if (["active", "stopping"].includes(effectiveStatus(workspace, job))) throw new Error("Stop the existing job first.");
    const { config, fingerprint } = await loadConfig(workspace);
    const result = await runCheck(workspace, config, { probe: true, track });
    const proof = { ...result, fingerprint, checkedAt: Date.now() };
    await writeJson(workspace.proof, proof);
    return { status: result.outcome, durationMs: result.durationMs, code: result.code ?? null, toolLimit: config.toolLimit };
  });
}

async function start(workspace, external) {
  await makeDirectory(workspace);
  const current = await readJob(workspace);
  if (["active", "stopping"].includes(effectiveStatus(workspace, current))) return status(workspace);
  return withLock(workspace, async () => {
    const previous = await readJob(workspace);
    if (["active", "stopping"].includes(effectiveStatus(workspace, previous))) return status(workspace);
    const { config, fingerprint } = await loadConfig(workspace);
    const proof = await readJson(workspace.proof);
    if (proof?.outcome !== "verified" || proof.fingerprint !== fingerprint ||
        !Number.isFinite(proof.checkedAt) || proof.checkedAt > Date.now() || Date.now() - proof.checkedAt > proofLifetime ||
        previous?.proofAt === proof.checkedAt) {
      throw new Error("Run scheduler check successfully with the current config before starting.");
    }
    const now = Date.now();
    const job = {
      id: randomUUID(), mode: external ? "external" : "local", status: "active",
      fingerprint, proofAt: proof.checkedAt, expiresAt: now + config.durationMinutes * 60000, nextRunAt: now,
      limits: {
        intervalSeconds: config.intervalSeconds, timeoutSeconds: config.timeoutSeconds,
        durationMinutes: config.durationMinutes, maxRuns: config.maxRuns,
        maxToolCalls: config.maxToolCalls, toolLimit: config.toolLimit,
      },
      pid: null, runs: 0, verifiedAt: null, lastRun: null, history: [],
    };
    if (!external) {
      const worker = spawn(process.execPath, [modulePath, "--worker", workspace.root, job.id], {
        cwd: workspace.root, detached: true, stdio: "ignore", windowsHide: true,
      });
      await new Promise((resolve, reject) => {
        worker.once("spawn", resolve);
        worker.once("error", reject);
      });
      job.pid = worker.pid;
      worker.unref();
    }
    addEvent(job, "registered");
    await writeJson(workspace.state, job);
    return status(workspace);
  });
}

async function tick(workspace, mode, expectedId) {
  return withLock(workspace, async (track) => {
    const job = await readJob(workspace);
    if (!job || job.mode !== mode || (expectedId && job.id !== expectedId) || job.status !== "active") {
      return { status: "inactive" };
    }
    if (existsSync(stopPath(workspace, job))) {
      finish(job, "stopped");
    } else if (Date.now() >= job.expiresAt) {
      finish(job, "expired");
    } else if (job.nextRunAt > Date.now()) {
      return { status: "not-due" };
    } else {
      const loaded = await loadConfig(workspace).catch(() => null);
      if (!loaded || loaded.fingerprint !== job.fingerprint) {
        finish(job, "config-changed");
      } else if (job.runs >= loaded.config.maxRuns) {
        finish(job, "expired");
      } else {
        const { config } = loaded;
        const startedAt = Date.now();
        job.runs++;
        addEvent(job, "running", { run: job.runs });
        await writeJson(workspace.state, job);
        const result = await runCheck(workspace, config, { job, track }).catch(() => ({ outcome: "failed" }));
        job.lastRun = { ...result, startedAt };
        addEvent(job, result.outcome, { run: job.runs, durationMs: result.durationMs });
        if (result.outcome === "verified") job.verifiedAt = Date.now();
        if (result.outcome === "termination-unconfirmed") finish(job, "failed");
        else if (existsSync(stopPath(workspace, job)) || result.outcome === "stopped") finish(job, "stopped");
        else if (result.outcome !== "verified") finish(job, "failed");
        else if (Date.now() >= job.expiresAt || job.runs >= config.maxRuns) finish(job, "expired");
        else job.nextRunAt = Math.min(job.expiresAt, Math.max(startedAt + config.intervalSeconds * 1000, Date.now()));
      }
    }
    await writeJson(workspace.state, job);
    return status(workspace);
  }, true);
}

async function stop(workspace) {
  const job = await readJob(workspace);
  if (!job || job.status !== "active") return status(workspace);
  try {
    await writeFile(stopPath(workspace, job), "", { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  await withLock(workspace, async () => {
    const current = await readJob(workspace);
    if (current?.id === job.id && current.status === "active") {
      finish(current, "stopped");
      await writeJson(workspace.state, current);
    }
  }, true);
  return status(workspace);
}

async function recover(workspace) {
  if (!await existingFile(workspace.lock)) return { status: "no-lock" };
  await safePath(workspace.recoveryLock);
  const gate = await open(workspace.recoveryLock, "wx", 0o600);
  try {
    const owner = await readJson(workspace.lock);
    if (!owner) return { status: "no-lock" };
    if (!Number.isInteger(owner.pid) || owner.pid <= 0 || processAlive(owner.pid) ||
        !["idle", "running"].includes(owner.phase) ||
        (owner.phase === "running" && (!Number.isInteger(owner.childPid) || owner.childPid <= 0 ||
          processAlive(owner.childPid) || processGroupAlive(owner.childPid)))) {
      throw new Error("Cannot prove this lock and its child are inactive. Inspect the recorded process owner before recovery.");
    }
    const job = await readJob(workspace);
    if (job?.status === "active" && job.history.at(-1)?.outcome === "running") {
      job.lastRun = { outcome: "interrupted" };
      finish(job, existsSync(stopPath(workspace, job)) ? "stopped" : "interrupted");
      await writeJson(workspace.state, job);
    }
    await unlink(workspace.lock);
    return { status: "recovered-lock" };
  } finally {
    await gate.close();
    await unlink(workspace.recoveryLock);
  }
}

async function worker(target, id) {
  const workspace = await workspaceAt(target);
  // The parent must publish the owned job before the detached worker can run.
  for (let attempt = 0; attempt < 20; attempt++) {
    const job = await readJob(workspace);
    if (job?.id === id && job.pid === process.pid) break;
    if (attempt === 19) return;
    await delay(250);
  }
  while (true) {
    const job = await readJob(workspace);
    if (job?.id !== id || job.status !== "active") return;
    if (job.nextRunAt <= Date.now() || existsSync(stopPath(workspace, job)) || Date.now() >= job.expiresAt) {
      await tick(workspace, "local", id);
    }
    await delay(1000);
  }
}

export async function schedulerCommand(args) {
  if (!args.length || ["--help", "-h"].includes(args[0])) return help;
  const [action, ...flags] = args;
  let target = process.cwd();
  let external = false;
  const seen = new Set();
  for (let index = 0; index < flags.length; index++) {
    const flag = flags[index];
    if (seen.has(flag)) throw new Error(`Duplicate scheduler option: ${flag}`);
    seen.add(flag);
    if (flag === "--target" && flags[index + 1] && !flags[index + 1].startsWith("--")) target = flags[++index];
    else if (flag === "--external" && action === "start") external = true;
    else throw new Error(`Invalid scheduler option: ${flag}`);
  }
  const workspace = await workspaceAt(target);
  if (action === "prepare") return prepare(workspace);
  if (action === "status") return status(workspace);
  if (action === "logs") return (await readJob(workspace))?.history ?? [];
  if (action === "check") return check(workspace);
  if (action === "start") return start(workspace, external);
  if (action === "stop") return stop(workspace);
  if (action === "recover") return recover(workspace);
  if (action === "tick") {
    if (!await readJob(workspace)) return { status: "inactive" };
    return tick(workspace, "external");
  }
  throw new Error(`Unknown scheduler command: ${action}. Use scheduler --help.`);
}

if (process.argv[1] === modulePath && process.argv[2] === "--worker") {
  await worker(process.argv[3], process.argv[4]).catch(() => {
    process.exitCode = 1;
  });
}
