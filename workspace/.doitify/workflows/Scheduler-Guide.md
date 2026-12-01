# Doitify CLI scheduler

The CLI includes a bounded, cross-platform local scheduler. It works without
installing a Node package, OS service or cron entry. It invokes an existing,
verified read-only monitoring client. It does not provide another agent, MCP
login, model account or independent access to Doitify.

## Setup responsibilities

1. Before creating anything, discover `doitify scheduler --help` (or
   `doitifyDev scheduler --help` during local development). Call
   `scheduler status` from this workspace, inspect native jobs and reuse an
   existing owned schedule. Never register two jobs for the same mission.
   Follow the [Config Guide](Doitify-Config-Guide.md) for the timer choice.
2. Verify the bound account and Board. Inspect the user's actual agent client
   documentation and installed command help. Find a noninteractive executable,
   explicit model or deterministic client, a plain-text result mode and
   enforced read-only permissions for Doitify MCP. Do not guess flags, select
   a premium fallback, bypass approvals or copy credentials.
3. Run `doitify scheduler prepare` to create a local editable configuration.
   It never overwrites an existing config or starts a job. The returned path
   points into the protected agent-scripts directory. Fill the verified account,
   Board, client, model and command argument array. Do not include tokens,
   passwords, shell interpolation or task/chat text.
4. Present the viable plan during setup and get explicit approval to run it,
   including any model costs and the effective time, cadence, run count and
   tool-call policy. If the client cannot enforce the tool-call cap, ask for
   approval of an advisory cap backed by the scheduler's process timeout and
   finite run count. That approval does not waive read-only permissions.
5. On approval, save the decision in project settings and follow-ups, run
   `doitify scheduler check` and confirm the client genuinely performed the
   expected identity/Board checks. It uses a unique client-reported success
   marker and stores only an outcome and configuration fingerprint. A successful
   exit alone is not proof. If the client cannot run securely unattended, stop
   this path and ask about a verified native option or remain manual.
6. Save the monitoring approval and scope before starting. Use `doitify scheduler
   start` for the local timer, or the external mode below for a separate timer.
   The first tick is eligible immediately in either mode. Read back
   `doitify scheduler status`, save the job ID, next run and effective limits,
   and tell the user how to stop it. Mark pending-verification until the
   actual automatic tick and its read-only checkpoint have been verified.

## Configuration and command contract

The generated configuration is user-owned. Set `command` to a JSON array of
fixed arguments, with an absolute executable path and exactly one complete
`{prompt}` argument. The CLI replaces that argument without using a shell,
runs from the bound workspace, and sends no interactive input. Select the
client's supported noninteractive plain-text output; if necessary, use a
verified minimal local launcher that adapts its result to the required text
marker. On Windows use an executable or Node with a script, not a shell-only
command shim. Never recursively invoke the scheduler as its own client.

### Discover the user's client

These are documented headless entry points to inspect; they are not complete
approved command arrays. Resolve the installed executable and verify its own
model, output, authentication and tool permission options before configuring it.

| Client | Entry point to verify |
|---|---|
| OpenCode | `opencode run --help`; the run command accepts a message argument. |
| Claude Code | `claude --help`; print mode uses `-p` and text output. Do not switch to bare mode without checking its authentication and MCP behavior. |
| Codex | `codex exec --help`; the default noninteractive output includes the final response on stdout. A filesystem read-only sandbox alone does not restrict remote MCP writes. |
| Devin CLI | `devin --help`; the installed client's `--print` mode accepts a prompt. |
| Other clients | Discover their documented noninteractive invocation and permission controls; hosted-only clients require a real supported platform path. |

Use the client's narrowly scoped tool permissions, including restricted local
checkpoint writes if needed. Do not use broad automatic approval or permission
bypass flags. If its agent work can outlive the launched process (for example
a hosted session or shared background daemon), verify a supported cancellation
and bounded execution path before using it.

Defaults: intervalSeconds 600, timeoutSeconds 120, durationMinutes 1440,
maxRuns 144, maxToolCalls 20. The account and Board IDs must match live setup.
Set `toolLimit` to `client-enforced` only when verified, or `advisory-approved`
only when the user explicitly approves the missing hard tool limit. The CLI
enforces process deadlines (requests termination at the deadline), the finite
run count, expiry and single-flight scheduling. It does not independently count
MCP calls, cap model spend, prove a model's claims or grant read-only permissions.
The client must provide those capabilities. Its final output line must be the
unique success marker specified in each injected prompt.

The CLI schedules read-only monitoring only. It can record local follow-up
findings using the existing prompt; it must not implement tasks, modify Doitify,
send messages, submit reports or launch more agents in an unattended tick.

## Choose how to trigger the CLI runner

- **Native automation:** If the agent's automation can execute a fixed command
  in the intended environment, use it as the timer. After `scheduler check`,
  run `doitify scheduler start --external`, then register a single native
  interval action to invoke `doitify scheduler tick --target PATH` using the
  verified absolute CLI/Node and workspace paths. Match the approved interval
  and set the native action to expire no later than the CLI job's expiry.
  Verify that the automation allows the tick to finish within its own deadline
  and that scheduled checks run at the expected cadence. Do not launch the
  detached CLI worker or install cron for this schedule. Record both IDs and
  verify the native next run and the CLI's actual tick outcome. If registration
  fails, reconcile native state before retrying and stop any prepared CLI job
  that has no timer.
- `doitify scheduler start` launches one detached Node worker. It can survive
  closing the agent session when the host permits background processes. It
  cannot wake a powered-off machine or restart itself after a reboot, logout,
  host process cleanup, or CLI removal.
- If native scheduling cannot be used and the user requires OS-managed
  scheduling/reboot behavior, verify the host's existing user timer, cron or
  launcher and obtain explicit permission to use it. Use
  `doitify scheduler start --external` to prepare the owned job,
  then register a platform timer that invokes `doitify scheduler tick --target
  PATH` with the real absolute CLI/Node and workspace path. Use the supported
  OS mechanism and quote fixed arguments. The tick observes expiry, cadence,
  run limits and single-flight protection; extra or overlapping invocations
  do not start extra checks. External mode does not register an OS timer on
  its own. Verify the real timer and a genuine timer-triggered tick before
  declaring it operational. Expired or stopped ticks are no-ops.
- For hosted agents without local process access or a supported headless
  client, use their verified existing platform scheduler when available.
  Otherwise record why the unattended path cannot work and remain interactive.

## Status, stop and recovery

Use `doitify scheduler status` to inspect the job, its limits, last result and
next run. `doitify scheduler logs` shows only timestamped outcomes, not client
transcripts. A failure, changed config, missing proof, timeout or exhaustion
stops the job; it will not restart or silently increase the budget.

`doitify scheduler stop` requests termination and prevents new ticks. Verify
that status becomes stopped; pause or remove only the owned external timer if
one was registered, using the native automation controls for a native timer.
On an unusual crash, `doitify scheduler recover` clears a stale
lock only if its recorded owner and child can be proven inactive. An ambiguous
lock or an unconfirmed process termination requires host inspection; do not
blindly delete it or kill an unrelated PID. After reboot, inspect real job
state and existing approvals instead of creating a duplicate. A new CLI
`start` requires a fresh check and a new lifetime; never auto-renew a job.

The protected scheduler files remain local, are preserved on updates, and
must not be committed or distributed when they contain actual project bindings.
