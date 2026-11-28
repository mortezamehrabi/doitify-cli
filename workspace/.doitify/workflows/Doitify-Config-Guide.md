# Doitify Config Guide

Start with the required checklist in [DOITIFY.md](../../DOITIFY.md). Use the
[automatic-monitoring skill](../skills/automatic-monitoring/SKILL.md) for client
discovery, registration, verification and recovery.

## Reconcile required setup

Use the agent-owned `setup.md` in the [follow-ups folder](../follow-ups/README.md)
as the setup record. Create it on first reconciliation and update each row as you
finish it. Compare against the table below, not the installed npm version or a
saved “configured” flag. This also applies after a no-op update.

| Required step | Evidence to verify or action to take |
|---|---|
| `connection@1` | Verify live Doitify MCP and `whoami`. Reuse the existing account; reconnect only if needed. |
| `board@1` | Verify live access to the saved Board. If none is saved, ask the user to choose and persist the verified binding. |
| `context@1` | Read the selected Board's charter and relevant documents; record the references or explain the access blocker. |
| `mission@1` | Read the approved purpose, role and actions. Confirm only missing decisions and save them in project settings. |
| `knowledge@1` | Check local knowledge and pending sync. Reuse existing notes and merge only relevant, confirmed missing shared knowledge through supported tools. |
| `monitoring@3` | Inspect native and Doitify CLI scheduler state; register or reconcile as described below. If a supported fallback needs approval, ask during setup. Record the job evidence or the exact blocker, unanswered question, or opt-out. |
| `reporting@1` | Check reporting timezone/workday and pending report evidence. Ask only for unresolved inputs and do not use them to delay monitoring. |

For each row save its ID/revision, status (`verified`, `pending-verification`,
`awaiting-user`, `blocked`, or `opted-out`), evidence or exact blocker, and next
action. Do not put credentials or private content in the record. On each
reconciliation:

- Reuse evidence for an unchanged step when still applicable. Always recheck
  live identity, Board access and scheduler state, even for a verified row.
- A new ID, changed revision, missing evidence or an unresolved blocker
  requires action. Recheck the affected step; do not repeat unrelated work or
  discard existing Board and mission settings. When changing this guide, give
  new requirements stable IDs or increment the affected row's revision.
- Finish all unblocked steps in the same session. If a prerequisite is missing,
  list the affected steps as blocked and ask only for the missing input. On the
  next reply continue from the record without asking the user to restart setup.
- Before ending, state which steps were verified, which remain blocked, and
  whether monitoring was registered, verified, or skipped with a reason.

## Decide before selecting work

| What you find | What to do in this session |
|---|---|
| Account, Board or mission still unverified | Complete that setup first. Keep the start request in context across setup replies; do not ask the user to repeat `Start`. |
| A registered job for this workspace and mission | Inspect its health, next run and last outcome. Reuse it if healthy. If the saved record is missing, inspect the scheduler for an existing job before creating one. |
| Declined, deferred, deliberately disabled, revoked or expired | Preserve the choice. Resume or update alone does not turn it back on. |
| A saved job is unexpectedly missing or inactive | Use the recovery rules. Restore only the same job if its saved authorization covers restoration. |
| Direct Start or an agent-chat request to update/reconcile setup, with no previous decision | The request authorizes the native default below when host policy permits. After the live and unattended access checks, register it without a second scheduling question. Legacy placeholders such as `not reviewed` or `none configured` are not a decision. |
| A prior attempt was blocked before registration | Recheck the blocker on a direct start or agent-requested setup reconciliation. A capability failure is not an opt-out. |
| Plain resume or reboot with no previous decision | Inspect and record the state. A terminal-only install/update does not invoke an agent or create a job. |
| No compatible native scheduler or the native path cannot enforce a required limit | Load the [Scheduler Guide](Scheduler-Guide.md), inspect the built-in CLI scheduler before considering OS-managed scheduling, and ask for the required decision during setup. Do not wait for the user to ask about cron. |

## Ask for missing approval during setup

If the native default can register, do it without asking again. If it cannot:

1. State which prerequisite failed. Discover the built-in Doitify CLI scheduler,
   a supported native alternative or an existing OS timer. A scheduler alone
   does not establish that its unattended launcher enforces those limits.
2. If a viable fallback needs approval, present it and **ask a direct question
   in this setup session, before handing off or picking new work**. Use a
   choice UI if available, or ask in chat. Offer the verified alternative and
   a manual option. State what would run, its cadence, expiry, limits and scope.
   For example: “The native scheduler cannot enforce the tool-call cap.
   Doitify's scheduler can limit the run time and number of runs; this client
   can only target 20 calls, not enforce that number. May I verify and set up
   the read-only check every 10 minutes for 24 hours with that advisory cap,
   or should checks stay manual?”
   If the fallback is only a candidate and verification needs user input or
   permission, ask for that specific prerequisite now. Say it is not ready
   to install yet.
3. Record the proposed option and unanswered question as `awaiting-user`;
   silence is neither approval nor an opt-out. Group independent setup questions
   (such as reporting hours) into the same exchange without making reporting a
   prerequisite for monitoring. Do not repeat a pending question in the same
   session or re-offer an explicit opt-out unless the user reopens the decision.
4. After explicit approval, resume this step without another `Start`: verify any
   remaining prerequisites. For the CLI fallback, use its prepare/check/start
   and status commands as described in the Scheduler Guide. Register the agreed
   job and save its evidence. If no
   alternative is viable, explain the exact blocker and continue interactively;
   don't seek approval for a job that cannot meet its limits.

## Native default

- One owned read-only monitoring job for the confirmed workspace, account, Board
  and mission. It checks relevant changes and records follow-ups; it cannot start
  another worker, implement tasks, send messages or submit reports by default.
- Run every **10 minutes**, with a **24-hour expiry** from registration (at most
  144 triggers). No auto-renewal or restore from this default. Use a verified
  low-cost, tool-capable model and the skill's single-flight and run limits.
  Use at most two minutes and 20 tool calls per tick; resume from the saved
  checkpoint when the limit is reached.
- Use elapsed time or an equivalent native schedule. When a timezone is required,
  use UTC for this default; daily-report timezone and working hours can be
  confirmed separately. Honor any user-specified quiet hours or cost restrictions.
- If the scheduler cannot enforce the default bounds, verify unattended access,
  or run an agent in the intended workspace, record the blocker rather than
  registering an unbounded or nonfunctional job. Get explicit approval for any
  expansion of scope, cadence, lifetime or cost.

## Leave a verifiable result

After registration, read back the job and next run and save the ID, effective
limits, and disable/remove instructions in the follow-up record linked from
`.doitify/project.md`. Until a real scheduled read-only run is verified, report
`pending-verification`. Verify the first scheduled outcome when observable or
at the next checkpoint; don't poll in a loop. If no job was registered, state
why. Continue permitted interactive work without waiting for the first tick.
