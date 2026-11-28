#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { parse } from "node:path";
import { claudeStartSkill, sharedStartSkill } from "../src/commands.mjs";
import { initWorkspace, updateWorkspace } from "../src/init.mjs";
import { schedulerCommand } from "../src/scheduler.mjs";

const command = parse(process.argv[1] ?? "").name === "doitifyDev" ? "doitifyDev" : "doitify";
const help = `Doitify — add MCP instructions to any project

Usage:
  ${command} init [--target PATH] [--dry-run]
  ${command} update [--target PATH] [--dry-run]
  ${command} scheduler --help
  ${command} --help
  ${command} --version

Adds .doitify/ and DOITIFY.md, then references DOITIFY.md from
AGENTS.md, CLAUDE.md and README.md without replacing existing content.
Registers /doitify-start for OpenCode using .doitify/commands/doitify-start.md.
Installs the Doitify start skill for Claude Code, Codex and Devin.
Update replaces only verified, unmodified managed files. Project settings,
knowledge, follow-ups, plans, reports and agent-scripts are protected.
Host instructions are untouched by update.
Missing user-owned folders receive starter indexes; existing contents are kept.
Init/update do not log in, change MCP configuration or delete files.
Init/update print agent guidance for optional automatic monitoring; they do not schedule jobs.
`;

try {
  const args = process.argv.slice(2);
  if (!args.length || (args.length === 1 && ["--help", "-h"].includes(args[0])) ||
      (args.length === 2 && ["init", "update"].includes(args[0]) && ["--help", "-h"].includes(args[1]))) {
    console.log(help);
  } else if (args.length === 1 && ["--version", "-v"].includes(args[0])) {
    const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
    console.log(pkg.version);
  } else if (args[0] === "scheduler") {
    const result = await schedulerCommand(args.slice(1));
    console.log(typeof result === "string" ? result : JSON.stringify(result, null, 2));
    if (args[1] === "check" && result.status !== "verified") process.exitCode = 1;
  } else {
    if (!["init", "update"].includes(args[0])) throw new Error(`Unknown command. Use ${command} --help.`);
    const options = {};
    const seen = new Set();
    for (let i = 1; i < args.length; i++) {
      const flag = args[i];
      if (seen.has(flag)) throw new Error(`Duplicate option: ${flag}`);
      seen.add(flag);
      if (flag === "--dry-run") options.dryRun = true;
      else if (flag === "--target") {
        const target = args[++i];
        if (!target || target.startsWith("--")) throw new Error("--target requires a path.");
        options.target = target;
      } else throw new Error(`Unknown option: ${flag}. Use ${command} --help.`);
    }
    const updating = args[0] === "update";
    const result = await (updating ? updateWorkspace : initWorkspace)(options);
    const unchanged = result.actions.every(({ action }) => action === "unchanged" || action === "preserve");
    const appliedStatus = unchanged ? "Already up to date" : (updating ? "Updated" : "Initialized");
    console.log(`${result.dryRun ? "Preview" : appliedStatus}: ${result.target}`);
    for (const item of result.actions) {
      console.log(`  ${item.action.padEnd(9)} ${item.path}${item.detail ? ` — ${item.detail}` : ""}`);
    }
    if (result.dryRun) console.log("Dry run: no files were written.");
    else {
      if (unchanged) console.log("\nNo files changed. The installed instructions already match this CLI bundle.");
      if (updating) console.log("Your settings, knowledge, follow-ups, plans, reports and agent scripts were preserved.");
      const installed = (file) => result.actions.some((item) => item.path === file && !item.detail);
      if (installed("opencode.json") || installed("opencode.jsonc")) console.log("\nNext in OpenCode: /doitify-start");
      if (installed(claudeStartSkill)) console.log("Next in Claude Code: /doitify-start");
      if (installed(sharedStartSkill)) {
        console.log("Next in Codex: $doitify-start");
        console.log("Next in Devin: @skills:doitify-start (web) or /agents:doitify-start (CLI)");
      }
      console.log('\nNext in agent chat: "Start Doitify: read DOITIFY.md and .doitify/commands/doitify-start.md, then reconcile every setup step."');
      console.log("The installer updates files only. If you are the agent that ran this command, continue with setup now, even if no files changed.");
    }
  }
} catch (error) {
  console.error(`${command}: ${error.message}`);
  process.exitCode = 1;
}
