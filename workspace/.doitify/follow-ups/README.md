# Follow-ups

Durable reminders to return to the right conversation or unresolved operation,
not a replacement for Doitify task state, HIL, a queue or an execution engine.
This folder is agent/user-owned and protected from CLI updates.

## Index

No follow-ups recorded yet. Add links to concise Markdown records as needed;
organize by Board, task or conversation when useful. Read this index at session
start and check unresolved/due items after verifying live identity and scope.

## Record for each interaction

- Account and selected Board ID; Task/subtask ID when applicable.
- Channel type: Task, subtask, Board chat or direct chat; exact room/thread ID
  and recipient ID where applicable. Never guess a destination from a title.
- Sent message/question ID, UTC sent time, expected respondent and concise
  question/decision summary (not a full private transcript).
- State: pending-send, waiting, answered, unknown-outcome or blocked.
- Last verified cursor/checkpoint and last-checked time; next check time in a
  known timezone or event trigger, such as next session or before dependent work.
- Answer message/reference and verification time when received.
- Next action, dependency/plan reference and blocker if checking is unavailable.

Return to that exact destination to retrieve replies. Verify thread correlation,
respondent, task state and permissions before resuming. No answer means waiting,
not permission. Unknown send outcomes require read/reconciliation before retry.
Use bounded checks/backoff and respect rate limits; do not spam or poll in a loop.
Keep resolved records concise and mark them resolved rather than checking forever.
Read only relevant selected-Board records; do not crawl all private conversations.

## Scheduling and reminders

Use [automatic-monitoring](../skills/automatic-monitoring/SKILL.md) as the detailed
setup/check contract and its current managed prompt. Keep a concise monitoring
record here for the owned job, last successful check, scoped cursors, tracked
active/human-review task IDs and detected-but-unhandled changes. A task handed
off for QC must remain watched even when it leaves the assigned-task list.
Record an explicit decline too; do not offer scheduling every session.

Prefer an existing, verified client/platform scheduling facility when supported
and allowed by host/user policy. A useful scheduled check must actually be able
to start the client and access MCP securely; merely running a shell command is
not proof that OAuth or agent execution will work unattended.

Record and verify the real job ID, intended account/Board/destination, timezone,
bounded cadence/end date, next run, last outcome and cancellation condition.
Also record whether valid one-time scheduling approval includes restoring this
same job after reboot. On start/continue inspect actual job health first; healthy
jobs are reused, intentionally disabled jobs remain disabled. Follow the recovery
skill for missing/stopped jobs and unknown outcomes, not fresh onboarding.
Cancel only jobs owned by this mission when answered, cancelled or no longer
needed. Never create duplicate jobs or claim automatic wakeup from text alone.
If unavailable, save the next-session checkpoint and tell the user checking
requires resuming the client.

Installing/changing OS cron, starting persistent background processes, granting
access or installing dependencies requires explicit host/user authorization.
Do not modify crontabs silently or create a new scheduler/runtime in this bundle.
An approved helper may live in `.doitify/agent-scripts/`; no embedded credentials.

## Distribution boundary

Only this public README starter is packaged. Local follow-up records, message
contents, job IDs and account/project bindings must not enter the npm package.
