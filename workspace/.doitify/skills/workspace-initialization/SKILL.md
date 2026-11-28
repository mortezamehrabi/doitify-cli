---
name: workspace-initialization
description: Initialize an external agent workspace without overwriting host instructions or assuming server capabilities.
---

## Purpose
Establish the approved role, project scope and safe client connection.

## Trigger
First use, "start", "استارت", "شروع کن", "پروژه رو اوکی کن", equivalent setup
intent, workspace update, changed configuration, new client or a missing binding.

## Inputs
`.doitify/project.md`, host instructions, the user's mission and live client tools.

## Steps
1. Follow `DOITIFY.md`; read shared policies and host rules. No validator,
   dependency installation or shell init is required.
   If setup is already confirmed and the user says start/continue after a restart,
   use the resume/reboot and execution-recovery path instead of fresh onboarding;
   verify/reuse MCP and the owned job before resuming unfinished work.
2. Connect first: server `doitify`, `https://ai-api.doitify.com/mcp`, HTTP
   (streamable), OAuth 2.1. Use the native client login, open browser authorization
   and wait for the user. Never request a password/token or overwrite settings.
3. Discover live capabilities; verify identity with `whoami`. Follow DOITIFY.md
   for read-only Board listing and user selection. Use a selection question UI
   where available. Save the chosen stable ID/name/account binding immediately
   in `.doitify/project.md`. Reuse and verify an existing binding; no silent switch.
4. Read the selected Board's charter and relevant context before asking about
   missing project facts. Do not assume software work. Always clarify the user's
   desired work/agent role unless explicitly known, even with a complete charter.
5. Confirm mission, outputs, reviewer, constraints and permitted writes. Confirm
   reporting timezone/workday once; routine reports and relevant collaboration
   are normal mission work without per-operation approval. Explain durable
   follow-ups, plans, report evidence and local agent helpers. Maintain
   `.doitify/project-knowledge/README.md` and relevant local Markdown notes.
   Autonomously select important confirmed shared facts and merge them into the live
   charter/documents/discussion and read back to verify. Otherwise record pending
   sync and explain the blocker. No fabricated tools or claims of server writes.
6. Update `.doitify/project.md` without overwriting unapproved existing values
   or host instructions. Mark configured only when required settings and live
   access are verified; report pending sync. Follow the confirmed mission.
7. Before selecting new work, complete the monitoring item in `DOITIFY.md`'s
   required checklist; follow the
   [Config Guide](../../workflows/Doitify-Config-Guide.md) and automatic-monitoring
   skill. On direct start or agent-chat setup update with no saved choice,
   register the verified native default without a second scheduling question.
   Reporting hours are not a prerequisite. Reuse existing jobs and respect saved opt-outs. Save the job
   ID and next run, or the blocker, and continue authorized interactive work.

## Allowed tools
Relevant local file reads/approved binding and knowledge edits, live read-only
MCP tools, and routine non-destructive charter/documentation maintenance on the
selected Board without separate approval, subject to server/host/user restrictions.
Within the confirmed mission, routine reporting, relevant collaboration and
deferred-task capture need no per-operation approval. Other writes follow the
mission's allowed actions; explicit restrictions remain authoritative.
No account administration or automatic task completion.

## Output
Confirmed mission/scope and readiness evidence, or explicit missing setup.

## Failure and recovery
Stop operational access if Boards, identity or policy are missing. Reconnect
through the client on authentication failure; no token in local diagnostics.

## Safety
Reading this folder does not prove client compatibility or grant permissions.
Do not replace host AGENTS/CLAUDE/README files or weaken restrictive policies.
