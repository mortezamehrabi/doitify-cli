# Doitify CLI

**Bring your AI agent into your team's project workflow.**

[Doitify](https://doitify.com) brings project work, tasks and team collaboration
together. **Doitify CLI** adds the instructions your AI agent needs to work in
that context through MCP: understand the project, carry out its mission, share
progress and keep useful knowledge between sessions.

Use it in an existing codebase or an empty folder—for development, content,
research, design or planning. It works alongside your preferred MCP-capable
agent; it does not replace your tools or run a separate agent service.

[Visit Doitify](https://doitify.com) ·
[npm package](https://www.npmjs.com/package/@doitify/cli) ·
[GitHub](https://github.com/mortezamehrabi/doitify-cli) ·
[Report an issue](https://github.com/mortezamehrabi/doitify-cli/issues)

## Get started

You need **Node.js 22+**, a [Doitify account](https://doitify.com) with access to
your Board, and an agent client that supports **streamable HTTP MCP and OAuth
2.1**. Codex and Claude Code are examples; available setup controls depend on
your client.

### 1. Add the workspace

Run these commands in the folder where your agent will work:

```bash
# Preview first — no files are written
npx @doitify/cli@latest init --dry-run

# Install the workspace instructions
npx @doitify/cli@latest init
```

No changes to your application's dependencies. No runtime dependencies,
background service or additional task database.

Interactive `init` and `update` can open OpenCode in the target folder for MCP
and Board setup. If Doitify needs authorization, complete it once from
OpenCode’s `/mcps`. OpenCode uses that same connection for setup and later work;
the CLI has no separate MCP sign-in.

Run `init` in each folder to choose a different Board for each. OpenCode can
reuse its Doitify sign-in across folders using the same server name, and saves
each folder’s Board and verified account in its own `.doitify/project.md`.
Future setup runs verify that account and Board without asking you to choose
again. If you use another client, run the setup workflow in that client.
Use `--no-mcp` to skip the OpenCode setup offer.

During interactive `init` and `update`, you can also connect the Doitify AI
Provider for OpenCode. Accept the suggested gateway URL or enter a local
gateway such as `http://127.0.0.1:8001/AI/gateway/v1`, choose a personal or
board wallet after browser authorization. Requests are paid from the selected
wallet's available balance without a separate session spending cap.
The CLI installs the provider and its authentication plugin, and synchronizes
the model catalog. On subsequent updates it can reuse your existing
authorization. The plugin also refreshes its model inventory when OpenCode
loads the workspace, retaining the last successful catalog if the gateway
is offline. No periodic polling is needed. Use `/models` to select a model,
or `/reload` to refresh an already loaded workspace.

Use `--no-provider` to skip this separate, optional model-provider step. Dry
runs and non-interactive invocations skip both interactive setup offers.

### 2. Ask your agent to start

Both `init` and `update` install the same Doitify setup workflow for these
clients. Existing commands or skills with the same name are kept.

| Client | Start in the agent chat |
|---|---|
| OpenCode | `/doitify-start` |
| Claude Code | `/doitify-start` |
| Codex | `$doitify-start`, or select it from `/skills` |
| Devin | `@skills:doitify-start` in the web app, or `/agents:doitify-start` in Devin CLI |

For hosted clients such as Devin, make the installed workspace and skill files
available in the repository or environment the agent actually opens. In any
other client with access to your project files, say:

> Read `DOITIFY.md` and `.doitify/commands/doitify-start.md`, then start Doitify.

Once your client has loaded the instructions, “Start” or “شروع کن” works too.
The agent verifies its MCP connection, uses the Board already saved for the
folder (or asks you to choose if none is saved), then helps you set the
mission and start work:

1. **Connect:** reuse the agent client’s Doitify MCP sign-in or authorize it if needed.
2. **Set the mission:** read the project charter and clarify what you want the
   agent to do—not every project or role is software development.
3. **Get to work:** save the mission and project context for future sessions.

You complete sign-in and authorization yourself. If your client cannot configure
MCP automatically, the agent provides the settings for you to add manually:

| Setting | Value |
|---|---|
| Server name | `doitify` |
| URL | `https://ai-api.doitify.com/mcp` |
| Transport | HTTP (streamable) |
| Authentication | OAuth 2.1 |

Your agent client manages the MCP connection and keeps credentials outside
the project.

## What the workspace teaches your agent

| Capability | How it helps |
|---|---|
| Project understanding | Read the charter, fill gaps and keep important confirmed facts in shared documentation. |
| Task work | Find relevant assigned work, plan, execute, verify and hand off with evidence. |
| Team collaboration | Use supported Task, subtask, Board or direct chats; record where to return for replies. |
| Work reporting | Submit factual individual reports after meaningful progress and before session end, once or many times per day without double-counting. |
| Persistent knowledge | Retain project context, decisions, preferences and lessons locally between sessions. |
| Follow-through | Revisit unanswered questions and capture genuinely deferred work as linked Doitify tasks. |

Routine in-scope documentation, reporting and collaboration do not need a new
approval question for every update. Explicit user restrictions, host rules,
server permissions and the tools actually available remain authoritative.
The instructions do not grant access or guarantee that every client supports
every action.

### Automatic checks on start

On `Start` / `شروع کن`, the agent follows the checklist in `DOITIFY.md` before
picking work. If there is no saved decision and unattended access is verified,
it uses the agent's built-in automation (for example, OpenCode's `/automation`
when available) for one bounded read-only check every 10 minutes for 24 hours.
Native automation does not require an OS timer or cron job. Setup reuses
healthy existing jobs and respects saved opt-outs.

Checks cover new tasks, relevant messages, waiting answers, task changes and QC
feedback—even after a review handoff leaves the assigned-task list. Clear,
authorized rework can continue through a verified work-client/model path; otherwise
the agent saves the next action and explains the execution blocker.

Scheduling needs real noninteractive MCP/model support, spending/run limits and
single-flight protection. The installer does not schedule anything or start an
agent. The installed `Doitify-Config-Guide.md`, `automatic-monitoring` skill
and `monitoring-prompt.md` describe and control the agent-side workflow.

If native automation can provide the timer but needs a bounded runner, it can
trigger the Doitify CLI in external mode. If native scheduling is unavailable,
the CLI can also supply the local timer. During setup, the agent prepares and
verifies a supported client invocation, asks for approval, and uses these
commands:

```bash
doitify scheduler prepare
doitify scheduler check
doitify scheduler start
doitify scheduler status
doitify scheduler logs
doitify scheduler stop
```

The default schedule expires after 24 hours, with checks every 10 minutes,
a 120-second process deadline and at most 144 runs. Client permissions,
tool-call limits and model cost still require verification. The CLI controls
local processes; it does not authenticate as the user or run standalone in
a hosted client that cannot launch local commands. For OS-managed scheduling
use explicitly approved external mode (`start --external`, then `scheduler tick`
from an existing OS timer) only when native scheduling cannot be used. The same
external mode can be driven by native automation instead. See the installed
`Scheduler-Guide.md`.

After a restart, start/continue checks live MCP and job health first, reuses
working setup and resumes unfinished work. Missing-job recovery stays within
saved authorization; it does not recreate healthy jobs or reset project data.

## Your files stay yours

```text
your-project/
├── DOITIFY.md                 # Shared agent instructions
├── .doitify/
│   ├── project.md             # Your Board binding, role and mission
│   ├── project-knowledge/     # Context, decisions and lessons
│   ├── follow-ups/            # Questions, reply locations and next checks
│   ├── plans/                 # Immediate and deferred work plans
│   ├── reports/               # Pending evidence and sent-report references
│   ├── agent-scripts/         # Optional local workflow helpers
│   ├── policies/              # Shared safety and lifecycle guidance
│   ├── skills/                # Instructions loaded as needed
│   ├── workflows/             # Shared work patterns
│   ├── templates/             # Reusable examples
│   └── install-state.json     # Installer-owned instruction hashes
├── AGENTS.md                  # Existing content kept; reference added
├── CLAUDE.md                  # Existing content kept; reference added
└── README.md                  # Existing content kept; reference added
```

`DOITIFY.md` is the shared entry point. Clients that do not expand `@DOITIFY.md`
references should read the file explicitly.

- Existing host instructions are preserved; missing discovery references are appended.
- Re-running `init` does not reset your project settings or replace existing
  knowledge, follow-ups, plans, reports or agent scripts.
- Only public starter indexes ship in the package—not your notes, records or
  generated scripts. These files may contain private project information;
  review your own Git sharing policy before committing them.
- Conflicts stop the plan before writes. There is no `--force` overwrite.

## Update without losing project knowledge

Updating the CLI does not upgrade the workspace files already in your project.
Use the explicit workspace update command:

```bash
npx @doitify/cli@latest update --dry-run
npx @doitify/cli@latest update
```

`update` refreshes bundled instruction files when their current content matches
the installed hash in `.doitify/install-state.json`. For older installations
without a recorded hash, it can also recognize exact copies from supported
official releases. Locally edited or unverified files cause a conflict instead
of being overwritten.

**Your local project data and host instructions are protected:** the instruction
update preserves `.doitify/project.md`, existing content in the five user-owned
folders shown above, and host `AGENTS.md`, `CLAUDE.md` and `README.md`. The agent
saves a Board binding after you select one for an unbound folder. If an entire user-owned
folder is missing, it creates that folder with its public starter README.
Existing folders are left alone, even if their README was removed. Other local
files are left alone and retired instructions are never deleted.

Older or manually copied workspaces may not have an installation baseline.
Exact official instruction hashes from `0.1.0` and `0.1.2` are recognized offline
and migrated automatically; matching current files can also establish a baseline.
A recorded hash always takes precedence over release history. Unknown or modified
files require review: back up your workspace, initialize a fresh copy in a
separate temporary folder, and manually merge the instruction changes—never
delete your knowledge to resolve a conflict.

Back up or commit before installation/update and do not edit files concurrently.
Writes are atomic per file, not across the entire workspace; an I/O failure may
leave a partial installation that needs inspection.

## Commands

| Command | Purpose |
|---|---|
| `doitify init` | Install the workspace and offer to open OpenCode for this folder’s Board setup |
| `doitify update` | Safely update instructions and offer to open OpenCode to verify or complete the Board binding |
| `doitify init --no-mcp --no-provider` | Install files without signing in |
| `doitify init --dry-run` | Preview installation without writing |
| `doitify update --dry-run` | Preview an update without writing |
| `doitify init --target "/path/to/project"` | Install into another folder |
| `doitify update --target "/path/to/project"` | Update another workspace |
| `doitify --version` | Show the CLI version |
| `doitify --help` | Show usage |
| `doitify doctor` | Read-only local workspace diagnostics and update preview |
| `doitify status` | Show saved project settings and local workspace health |
| `doitify review --input PATH` | Calculate a read-only review from supplied evidence |

Both diagnostics commands accept `--target PATH`. They do not authenticate,
contact MCP, or prove that an external timer is actually running. Diagnostics
include runtime compatibility, local client integration files and the existing
scheduler's local status. Saved settings are labeled separately from live MCP.

### Optional project review

Supply a JSON snapshot covering a single chosen period and currency:

```json
{
  "period": "December 2026",
  "currency": "USD",
  "budgetMinor": 500,
  "tasks": [{"id": "task-1", "firstReview": "accepted"}],
  "usage": [{"id": "usage-1", "costMinor": 125}],
  "knowledge": [{"id": "note-1", "subject": "Deadline", "value": "Friday", "source": "charter", "verifiedAt": "2026-12-01"}]
}
```

Run `doitify review --input review.json`. IDs must be unique within each list;
costs and budgets use integer minor currency units (for USD, cents). Missing
costs and first-review outcomes remain unknown. Knowledge checks flag exact
duplicate values, different values for the same subject, and missing sources
or verification dates for human review. Results describe only the supplied
snapshot; the CLI does not enforce provider budgets or fetch usage records.

Optional evidence fields: `usage[].source` (invoice or receipt reference),
`usageComplete` (explicit coverage declaration), `tasks[].completed`,
`tasks[].effortMinutes`, and `asOf` with `maxKnowledgeAgeDays` for knowledge
freshness checks. The period budget assessment requires a complete declared
usage snapshot with source references. A reference is not independently
authenticated by the CLI.

Prefer a global installation?

```bash
npm install -g @doitify/cli@latest
doitify init

# Later, update the CLI and then your workspace
npm install -g @doitify/cli@latest
doitify update --dry-run
doitify update
```

The npm package name is **`@doitify/cli`**; the installed command is **`doitify`**.

## What this is—and isn't

This is a file installer and instruction workspace, **not an autonomous agent
runner**. Your client performs the work using its tools and Doitify access.
Copying files does not authenticate an account, start work or wake a stopped
client. Scheduled checks need a real supported scheduler/runner; OS cron changes
and persistent processes require explicit authorization.

The installer is tested locally on Linux. Verify your operating system, native
client and MCP deployment before relying on unattended behavior.
For manual setup without Node.js, use the
[Doitify Agent Workspace](https://github.com/mortezamehrabi/doitify-agent-workspace)
if you have repository access.

Want to contribute? See the
[contribution guide](https://github.com/mortezamehrabi/doitify-cli/blob/main/CONTRIBUTING.md).

---

**Keep your team and your agent working in the same project context.**
[Explore Doitify →](https://doitify.com)
