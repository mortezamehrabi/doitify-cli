import path from "node:path";
import { existingFile, safePath, updateWorkspace } from "./init.mjs";
import { schedulerCommand } from "./scheduler.mjs";
import { readOpenCodeConfig, doitifyCommandStatus } from "./opencode.mjs";
import { startSkills } from "./commands.mjs";

export async function workspaceDiagnostics(target = process.cwd()) {
  const root = await safePath(target);
  const result = { target: root, checks: [], project: {}, liveMcp: "not checked" };
  const check = async (name, action) => {
    try {
      result.checks.push({ name, ...await action() });
    } catch (error) {
      result.checks.push({ name, status: "error", detail: error.message });
    }
  };
  const read = async (relative) => (await existingFile(path.join(root, relative)))?.content.toString("utf8");

  await check("runtime", async () => ({
    status: Number(process.versions.node.split(".")[0]) >= 22 ? "ok" : "error",
    version: process.versions.node,
    platform: process.platform,
  }));
  await check("workspace", async () => {
    if (!await read("DOITIFY.md")) return { status: "missing", detail: "Run doitify init." };
    const preview = await updateWorkspace({ target: root, dryRun: true });
    const pending = preview.actions.filter(({ action }) => ["create", "append", "update"].includes(action));
    return { status: pending.length ? "update available" : "ok", pendingFiles: pending.map(({ path }) => path) };
  });
  await check("project settings", async () => {
    const text = await read(".doitify/project.md");
    if (!text) return { status: "missing" };
    for (const label of ["Status", "Agent role", "Bound Board display name / workspace ID"]) {
      const line = text.split(/\r?\n/).find((line) => line.startsWith(`${label}:`) || line.startsWith(`- ${label}:`));
      if (line) result.project[label] = line.slice(line.indexOf(":") + 1).trim();
    }
    return { status: result.project.Status === "configured" ? "saved configuration" : "setup pending" };
  });
  for (const folder of ["project-knowledge", "follow-ups", "plans", "reports", "agent-scripts"]) {
    await check(folder, async () => ({
      status: await read(`.doitify/${folder}/README.md`) === undefined ? "index missing" : "ok",
    }));
  }
  await check("client integration", async () => {
    const clients = {};
    for (const file of ["opencode.jsonc", "opencode.json"]) {
      const text = await read(file);
      if (text !== undefined) {
        clients[file] = doitifyCommandStatus(readOpenCodeConfig(Buffer.from(text))) ?? "command missing";
      }
    }
    for (const file of startSkills) {
      clients[file] = await read(file) === undefined ? "missing" : "present";
    }
    return { status: "local files inspected", clients };
  });
  await check("scheduler", async () => {
    if (!await read("DOITIFY.md")) return { status: "not installed" };
    const { status, prepared, mode, expiresAt, nextRunAt, runs } =
      await schedulerCommand(["status", "--target", root]);
    return { status, prepared, mode, expiresAt, nextRunAt, runs };
  });
  return result;
}
