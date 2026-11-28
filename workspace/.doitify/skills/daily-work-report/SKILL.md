---
name: daily-work-report
description: Prepare evidence-based daily reports using the agent account's existing individual reports.
---

## Purpose
Summarize actual activity across sessions while preserving attribution.

## Trigger
Meaningful progress, a blocker, a handoff, session end or a human request.
Reporting is required during active work, not an optional end-of-day draft.

## Inputs
Verified activity refs, Board/Task/subtask/session, configured timezone and workday,
and `.doitify/reports/README.md` with relevant pending/sent notes.

## Steps
1. Record concise factual activity using `.doitify/templates/activity.md`.
2. Separate Board data, successful effects, blocked work and unverified claims.
3. Prepare a per-Board workday report with actual results, partial work, blockers,
   evidence and next actions. Ask once for missing timezone/workday; do not invent it.
4. Identify overlap; process runtime or human waiting is not actual work time.
5. Keep unsent evidence in `.doitify/reports/`; Markdown is not a concurrent shared
   event store. Separate account, Board, workday and distinct work increments.
6. Submit through the connected agent account's existing individual report tools
   as a normal part of the mission, without asking for approval for every report.
   Respect explicit read-only restrictions and server permissions. A chat message
   or local draft does not replace an official Doitify report.
7. Report once or many times during the same day as useful. There is no workspace
   once-per-day limit: even many updates are valid when they contain real new work.
   Follow the actual server contract: if there is one report per workday, update
   that report cumulatively; if separate entries are supported, send distinct
   increments. Never erase earlier evidence or double-count work/time.
8. Check existing reports first, read back the effect, and record the report ID,
   included evidence refs, workday/timezone and verified submission time locally.
   If tools/access are missing, retain pending content and report the blocker;
   do not claim submission or silently skip required reporting.

## Allowed tools
Local draft tools and discovered `list_daily_reports` for permitted context.
Discovered `submit_daily_report`/`update_daily_report` with verified attribution,
units, deduplication and existing-report handling; no separate per-report approval
for routine in-scope reporting unless explicit restrictions require it.

## Output
Verified Doitify report/update reference and included evidence, or an explicitly
pending local report with the reason it could not be submitted.

## Failure and recovery
Unknown report submission outcome must be reconciled before another send.
Never delete local unsent data after a network error.

## Safety
Do not promise scheduled submission from an inactive client. Report under the agent's own
account, never another account or a separate agent scope. Do not leak another
Board's data or invent a duration/provider cost.
