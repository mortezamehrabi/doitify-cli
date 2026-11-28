# Lifecycle policy

## Read before acting

Discover live MCP tools/schemas. Call `whoami`, then verify only approved Board
membership and task assignment. Missing capabilities must block that action;
never invent an API, status, review column, room or permission.
Read acceptance criteria, dependency state, checklist, subtasks and relevant
discussion before work. Fetch bounded, relevant context, not the whole account.

## Task and run are different

Task state belongs to Doitify. Managed lifecycle belongs to PlatformRun and
PlatformWorkUnit, not a local replacement. A successful agent run does not
mean the task has been human-approved or completed. Claim exclusivity only
when a server claim actually succeeded; local files do not establish a lease.

## Progress, waiting and recovery

Tick only work actually verified. Search before creating a task, subtask,
message or document. Record meaningful progress with task/run references.
Ask one targeted question in Task Discussion and use an existing canonical HIL
record when supported. Retain the message/question reference and concise next
step in `.doitify/follow-ups/`, including the actual channel/message IDs,
respondent, last/next check and status. Use Task/subtask/Board/direct channels
as appropriate and supported. Explicit read-only mode permits a local question
to the user, not an MCP write.

When waiting, release resources owned by this run where supported and do other
independent authorized work. Resume only after refreshing the task, permissions,
answer and relevant resource versions. Do not consume an unrelated/old reply.
Interactive clients require manual restart unless a verified Runner exists.
Check due follow-ups on return and before dependent work; do not forget an
unanswered message just because the session changed. Any scheduled check must
use a real permitted facility, have a verified job ID and bounded lifetime.
Keep local plans in `.doitify/plans/`: execute immediate plans, and capture
genuinely deferred in-scope work as a server task after checking for duplicates.

## Review and reporting

Never complete a task by default. Verify tests/evidence and post one handoff
with outputs, limitations and the human action required. Move only to a
human-confirmed existing review destination. A subtask's `Ready` status does
not imply main-task support. With no valid destination, handoff without moving.

Daily Markdown is a local view, not an official report or concurrent shared
journal. Use existing report tools with the connected agent account's own UserID
and individual scope. Do not introduce an agent-specific report model or scope.
Check existing reports before submitting; reconcile unknown outcomes before retry.
Keep evidence per Board and account. Do not delete unsent information.
Submitting factual reports is normal required mission work, not an optional draft
or a separate approval per report. Report at meaningful progress and session end;
one or many daily submissions/updates are allowed under the real server contract,
without duplicate work/time. Persist pending evidence and verified submission
references in `.doitify/reports/`; explain any tool/access/read-only blocker.
Heartbeat/connection configuration alone does not prove an agent is working.
