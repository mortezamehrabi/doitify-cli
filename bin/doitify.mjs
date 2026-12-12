#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { parse } from "node:path";
import { spawn } from "node:child_process";
import { askText, selectOption } from "../src/terminal.mjs";
import { claudeStartSkill, sharedStartSkill } from "../src/commands.mjs";
import { existingFile, initWorkspace, updateWorkspace } from "../src/init.mjs";
import { schedulerCommand } from "../src/scheduler.mjs";
import { workspaceDiagnostics } from "../src/diagnostics.mjs";
import { reviewFile } from "../src/review.mjs";
import { doitifyProviderConfig } from "../src/opencode.mjs";
import { syncProvider, connectProvider, offerProviderSetup } from "../src/provider.mjs";
import { authorizeGateway, getAccessToken } from "../src/provider-auth.mjs";
import { installGatewayPlugin } from "../src/provider-plugin.mjs";
import { developmentSnapshot, reviewBaseURL, publishDevelopmentVersion } from "../src/development-review.mjs";
import { eventBaseURL, readEventJournal, savedEventAccount, watchAgentEvents } from "../src/agent-events.mjs";
import { startOpenCodeWorkspaceSetup } from "../src/workspace-mcp.mjs";

const command = parse(process.argv[1] ?? "").name === "doitifyDev" ? "doitifyDev" : "doitify";
const help = `Doitify — add MCP instructions to any project

Usage:
  ${command} init [--target PATH] [--dry-run] [--no-mcp] [--no-provider]
  ${command} update [--target PATH] [--dry-run] [--no-mcp] [--no-provider]
  ${command} scheduler --help
  ${command} doctor [--target PATH]
  ${command} status [--target PATH]
  ${command} review --input PATH
  ${command} development snapshot --file PATH [--file PATH...] --scenario TEXT [--session ID] [--check NAME=passed|failed|not-run] [--target PATH]
  ${command} development login --base-url HTTPS_URL --issuer HTTPS_URL [--target PATH]
  ${command} development publish --base-url HTTPS_URL --issuer HTTPS_URL --board-id ID --task-id ID --snapshot PATH --confirm [--target PATH]
  ${command} events login --base-url HTTPS_URL --issuer HTTPS_URL [--target PATH]
  ${command} events watch --base-url HTTPS_URL --issuer HTTPS_URL [--target PATH]
  ${command} events list --base-url HTTPS_URL [--target PATH]
  ${command} events authorize-work --base-url HTTPS_URL --issuer HTTPS_URL [--target PATH]
  ${command} events queue --base-url HTTPS_URL --issuer HTTPS_URL [--target PATH]
  ${command} events work --base-url HTTPS_URL --issuer HTTPS_URL --action start|working|waiting|reviewing|done --sequence N [--confirm] [--open-opencode] [--prompt TEXT] [--target PATH]
  ${command} provider --catalog PATH --base-url HTTPS_URL
  ${command} provider sync --base-url HTTPS_URL [--target PATH]
  ${command} provider login --base-url HTTPS_URL --wallet user|board --confirm [--max-cost-micro-units N] [--board-id ID] [--target PATH]
  ${command} --help
  ${command} --version

Adds .doitify/ and DOITIFY.md, then references DOITIFY.md from
AGENTS.md, CLAUDE.md and README.md without replacing existing content.
Registers /doitify-start for OpenCode using .doitify/commands/doitify-start.md.
Installs the Doitify start skill for Claude Code, Codex and Devin.
Update replaces only verified, unmodified managed instruction files.
Host instructions are untouched by update.
Missing user-owned folders receive starter indexes; existing contents are kept.
Interactive init/update offer to open OpenCode for MCP and Board setup using
its own connection. Use --no-mcp to skip this step.
Init/update offer an optional interactive OpenCode Provider connection or refresh.
Dry runs and non-interactive installs do not connect accounts.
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
  } else if (args[0] === "provider") {
    if (args[1] === "login") {
      const options = {};
      for (let i = 2; i < args.length; i++) {
        const flag = args[i];
        if (Object.hasOwn(options, flag)) throw new Error(`Duplicate option: ${flag}`);
        if (flag === "--confirm") options[flag] = true;
        else if (["--base-url", "--target", "--wallet", "--board-id", "--max-cost-micro-units"].includes(flag)) {
          const value = args[++i];
          if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}`);
          options[flag] = value;
        } else throw new Error(`Unknown option: ${flag}`);
      }
      const wallet = options["--wallet"];
      const boardId = options["--board-id"];
      const maxCostMicroUnits = options["--max-cost-micro-units"] === undefined ? undefined : Number(options["--max-cost-micro-units"]);
      if (!options["--confirm"] || !["user", "board"].includes(wallet) ||
          (wallet === "board" ? !/^[0-9a-fA-F]{24}$/.test(boardId ?? "") : boardId !== undefined) ||
          (maxCostMicroUnits !== undefined && (!Number.isSafeInteger(maxCostMicroUnits) || maxCostMicroUnits < 1 || maxCostMicroUnits > 10000000))) {
        throw new Error("Confirm a valid wallet before connecting.");
      }
      const baseURL = doitifyProviderConfig({ object: "list", data: [] }, options["--base-url"]).providers.doitify.settings.baseURL;
      const target = options["--target"] ?? process.cwd();
      console.log(`Billing: ${wallet}${boardId ? ` ${boardId}` : ""}; ${maxCostMicroUnits === undefined ? "pay per request from available wallet balance" : `maximum ${maxCostMicroUnits / 1000000} USD for this authorization`}.`);
      const result = await connectProvider({
        baseURL, target, wallet: { scopeType: wallet, boardId, maxCostMicroUnits, confirmed: true },
        showURL: (url) => console.log(`Open this Doitify authorization URL in your browser:\n${url}`),
      });
      console.log(JSON.stringify(result, null, 2));
    } else if (args[1] === "sync") {
      if (![4, 6].includes(args.length) || args[2] !== "--base-url" ||
          (args.length === 6 && args[4] !== "--target")) {
        throw new Error(`Usage: ${command} provider sync --base-url HTTPS_URL [--target PATH]`);
      }
      const baseURL = doitifyProviderConfig({ object: "list", data: [] }, args[3]).providers.doitify.settings.baseURL;
      const target = args[5] ?? process.cwd();
      const token = process.env.DOITIFY_GATEWAY_TOKEN || await getAccessToken({ target, baseURL });
      const result = await syncProvider({ baseURL, target, token });
      if (!process.env.DOITIFY_GATEWAY_TOKEN) await installGatewayPlugin(target, baseURL);
      console.log(JSON.stringify(result, null, 2));
    } else {
      if (args.length !== 5 || args[1] !== "--catalog" || args[3] !== "--base-url") {
        throw new Error(`Usage: ${command} provider --catalog PATH --base-url HTTPS_URL`);
      }
      const catalog = await existingFile(args[2]);
      if (!catalog) throw new Error("Model catalog not found.");
      console.log(JSON.stringify(doitifyProviderConfig(JSON.parse(catalog.content.toString("utf8")), args[4]), null, 2));
    }
  } else if (args[0] === "events" && ["authorize-work", "queue", "work"].includes(args[1])) {
    const options = {};
    for (let i = 2; i < args.length; i++) {
      const flag = args[i];
      if (Object.hasOwn(options, flag)) throw new Error(`Duplicate option: ${flag}`);
      if (["--confirm", "--open-opencode"].includes(flag)) options[flag] = true;
      else if (["--base-url", "--issuer", "--target", "--action", "--sequence", "--prompt"].includes(flag)) {
        const value = args[++i];
        if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}`);
        options[flag] = value;
      } else throw new Error(`Unknown option: ${flag}`);
    }
    const baseURL = eventBaseURL(options["--base-url"]);
    const target = options["--target"] ?? process.cwd();
    if (!options["--issuer"]) throw new Error("Select the Doitify OAuth issuer.");
    const authOptions = { baseURL, target, issuerURL: options["--issuer"], requestedScope: args[1] === "queue" ? "read" : "write" };
    if (args[1] === "authorize-work") {
      await authorizeGateway({ ...authOptions, showURL: url => console.log(`Open this Doitify work authorization URL:\n${url}`) });
      console.log("Work authorization connected.");
    } else {
      const action = options["--action"];
      const sequence = Number(options["--sequence"]);
      if (options["--prompt"] && (args[1] !== "work" || action !== "start" || !options["--open-opencode"] || !options["--confirm"])) {
        throw new Error("A work prompt requires an explicitly confirmed interactive OpenCode start.");
      }
      if (args[1] === "work" && (!["start", "working", "waiting", "reviewing", "done"].includes(action) ||
          !Number.isSafeInteger(sequence) || sequence < 1 || (action === "start" && !options["--confirm"]))) {
        throw new Error("Select a valid work item and explicitly confirm starting it.");
      }
      const token = await getAccessToken(authOptions);
      const response = await fetch(`${baseURL}/work`, {
        method: args[1] === "queue" ? "GET" : "POST", redirect: "error", signal: AbortSignal.timeout(15000),
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        ...(args[1] === "work" ? { body: JSON.stringify({ action, sequence, confirmed: Boolean(options["--confirm"]) }) } : {}),
      });
      if (!response.ok) throw new Error(`Work queue request rejected (${response.status}).`);
      const work = await response.json();
      console.log(JSON.stringify(work, null, 2));
      if (args[1] === "work" && action === "start" && options["--open-opencode"] && work.active) {
        const reference = `Doitify task ${work.active.taskId} on board ${work.active.boardId}${work.active.subtaskId ? `, subtask ${work.active.subtaskId}` : ""}.`;
        const prompt = options["--prompt"]
          ? `${reference}\n${options["--prompt"]}`
          : `${reference} Read the task using the connected Doitify MCP and present its requirements for my review.`;
        await new Promise((resolve, reject) => {
          const child = spawn("opencode", ["--prompt", prompt], { cwd: target, stdio: "inherit", shell: false });
          child.once("error", reject);
          child.once("close", code => code === 0 ? resolve() : reject(new Error(`OpenCode exited with status ${code}.`)));
        });
      }
    }
  } else if (args[0] === "events" && ["login", "watch", "list"].includes(args[1])) {
    const options = {};
    for (let i = 2; i < args.length; i++) {
      const flag = args[i];
      const value = args[++i];
      if (!["--base-url", "--issuer", "--target"].includes(flag) || Object.hasOwn(options, flag) ||
          !value || value.startsWith("--")) throw new Error(`Invalid event option: ${flag}`);
      options[flag] = value;
    }
    const baseURL = eventBaseURL(options["--base-url"]);
    const target = options["--target"] ?? process.cwd();
    const issuerURL = options["--issuer"];
    if (args[1] === "list") {
      const accountId = await savedEventAccount({ target, baseURL });
      console.log(JSON.stringify((await readEventJournal({ target, baseURL, accountId })).journal, null, 2));
    } else {
      if (!issuerURL) throw new Error("Select the Doitify OAuth issuer with --issuer.");
      const authOptions = { baseURL, target, issuerURL, requestedScope: "read" };
      if (args[1] === "login") {
        const token = await authorizeGateway({
          ...authOptions,
          showURL: url => console.log(`Open this read-only Doitify authorization URL:\n${url}`),
        });
        const response = await fetch(`${baseURL}?after=0`, {
          headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) throw new Error(`Event enrollment failed (${response.status}).`);
        console.log("Event feed enrolled. Run events watch to receive notices.");
      } else {
        const controller = new AbortController();
        const stop = () => controller.abort();
        process.once("SIGINT", stop);
        process.once("SIGTERM", stop);
        try {
          await watchAgentEvents({
            baseURL, target, signal: controller.signal,
            tokenProvider: () => getAccessToken(authOptions),
            onNotice: notice => console.log(JSON.stringify(notice)),
          });
        } finally {
          process.off("SIGINT", stop);
          process.off("SIGTERM", stop);
        }
      }
    }
  } else if (args[0] === "development" && ["login", "publish"].includes(args[1])) {
    const options = {};
    for (let i = 2; i < args.length; i++) {
      const flag = args[i];
      if (Object.hasOwn(options, flag)) throw new Error(`Duplicate option: ${flag}`);
      if (flag === "--confirm") options[flag] = true;
      else if (["--base-url", "--issuer", "--target", "--board-id", "--task-id", "--snapshot"].includes(flag)) {
        const value = args[++i];
        if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}`);
        options[flag] = value;
      } else throw new Error(`Unknown option: ${flag}`);
    }
    const baseURL = reviewBaseURL(options["--base-url"]);
    const target = options["--target"] ?? process.cwd();
    const issuerURL = options["--issuer"];
    if (!issuerURL) throw new Error("Select the Doitify OAuth issuer with --issuer.");
    const authOptions = { baseURL, target, issuerURL, requestedScope: "write" };
    if (args[1] === "login") {
      await authorizeGateway({
        ...authOptions,
        showURL: url => console.log(`Open this Doitify development authorization URL:\n${url}`),
      });
      console.log("Development review authorization connected.");
    } else {
      if (args[1] === "publish" && !options["--confirm"]) throw new Error("Confirm publication of the selected snapshot with --confirm.");
      if (!options["--snapshot"]) throw new Error("Select the saved snapshot with --snapshot.");
      const file = await existingFile(options["--snapshot"]);
      if (!file) throw new Error("Development snapshot not found.");
      const snapshot = JSON.parse(file.content.toString("utf8"));
      const controller = new AbortController();
      const stop = () => controller.abort();
      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
      try {
        const reviewOptions = {
          baseURL, target, snapshot, boardId: options["--board-id"], taskId: options["--task-id"],
          tokenProvider: () => getAccessToken(authOptions), signal: controller.signal,
        };
        const result = await publishDevelopmentVersion(reviewOptions);
        console.log(`Development report sent to task discussion: ${result.messageId}`);
      } finally {
        process.off("SIGINT", stop);
        process.off("SIGTERM", stop);
      }
    }
  } else if (args[0] === "development" && args[1] === "snapshot") {
    const options = { files: [], checks: [] };
    for (let i = 2; i < args.length; i++) {
      const flag = args[i];
      const value = args[++i];
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}`);
      if (flag === "--file") options.files.push(value);
      else if (flag === "--scenario" && options.scenario === undefined) options.scenario = value;
      else if (flag === "--session" && options.sessionId === undefined) options.sessionId = value;
      else if (flag === "--target" && options.target === undefined) options.target = value;
      else if (flag === "--check") {
        const match = /^(.*)=(passed|failed|not-run)$/.exec(value);
        if (!match || !match[1].trim() || match[1].length > 200) throw new Error("Invalid check result.");
        options.checks.push({ name: match[1].trim(), status: match[2] });
      } else throw new Error(`Unknown or duplicate option: ${flag}`);
    }
    console.log(JSON.stringify(await developmentSnapshot(options), null, 2));
  } else if (args[0] === "review") {
    if (args.length !== 3 || args[1] !== "--input" || !args[2] || args[2].startsWith("--")) {
      throw new Error(`Usage: ${command} review --input PATH`);
    }
    console.log(JSON.stringify(await reviewFile(args[2]), null, 2));
  } else if (["doctor", "status"].includes(args[0])) {
    if (args.length !== 1 && (args.length !== 3 || args[1] !== "--target" || !args[2] || args[2].startsWith("--"))) {
      throw new Error(`Usage: ${command} ${args[0]} [--target PATH]`);
    }
    const result = await workspaceDiagnostics(args[2]);
    console.log(JSON.stringify(result, null, 2));
    if (args[0] === "doctor" && result.checks.some(({ status }) => ["error", "missing"].includes(status))) process.exitCode = 1;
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
      else if (flag === "--no-mcp") options.noMcp = true;
      else if (flag === "--no-provider") options.noProvider = true;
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
      if (unchanged) console.log("\nNo files changed during installation. The installed instructions already match this CLI bundle.");
      if (updating) console.log("The instruction update preserved your settings, knowledge, follow-ups, plans, reports and agent scripts.");
      const interactive = process.stdin.isTTY && process.stdout.isTTY;
      const installed = (file) => result.actions.some((item) => item.path === file && !item.detail);
      if (installed("opencode.json") || installed("opencode.jsonc")) console.log("\nNext in OpenCode: /doitify-start");
      if (installed(claudeStartSkill)) console.log("Next in Claude Code: /doitify-start");
      if (installed(sharedStartSkill)) {
        console.log("Next in Codex: $doitify-start");
        console.log("Next in Devin: @skills:doitify-start (web) or /agents:doitify-start (CLI)");
      }
      console.log('\nNext in agent chat: "Start Doitify: read DOITIFY.md and .doitify/commands/doitify-start.md, then reconcile every setup step."');
      console.log("If you are the agent that ran this command, continue with setup now, even if no files changed.");
      if (!options.noProvider && interactive) {
        try {
          const setup = await offerProviderSetup({
            target: result.target,
            defaultBaseURL: process.env.DOITIFY_GATEWAY_BASE_URL || (command === "doitifyDev"
              ? "http://127.0.0.1:8001/AI/gateway/v1"
              : "https://ai-api.doitify.com/AI/gateway/v1"),
            ask: askText,
            select: selectOption,
          });
          if (setup.status !== "skipped") console.log(`Doitify Provider ${setup.status}: ${setup.models.length} models. Open /models in OpenCode.`);
        } catch (error) {
          console.error(`Workspace setup succeeded; optional Provider setup failed: ${error.message}`);
        }
      } else if (!options.noProvider && !interactive) {
        console.log(`Optional AI Provider: run ${command} provider login --help for connection options.`);
      }
      if (!options.noMcp && interactive) {
        try {
          const launch = await selectOption("Set up this folder’s Doitify MCP connection and Board", [
            { label: "Open OpenCode for setup", value: true },
            { label: "Use another agent or set up later", value: false },
          ]);
          if (launch) {
            console.log("If Doitify needs authorization, sign in once from /mcps in OpenCode. Board setup will use that connection.");
            await startOpenCodeWorkspaceSetup(result.target);
          }
        } catch (error) {
          console.error(`Workspace files are ready; Doitify MCP setup is pending: ${error.message}`);
          process.exitCode = 1;
        }
      } else if (!options.noMcp) {
        console.log("Doitify MCP setup skipped in non-interactive mode. Rerun from a terminal or use the agent setup above.");
      }
    }
  }
} catch (error) {
  console.error(`${command}: ${error.message}`);
  process.exitCode = 1;
}
