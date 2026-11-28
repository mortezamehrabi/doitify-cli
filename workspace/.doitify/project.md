# Project settings

Status: not configured

These are local mission instructions, not server permissions or executable
configuration. Keep secrets out. Fill in only after confirming with the user;
leave unknown values explicit rather than guessing.

- Project purpose / expected outputs: not set
- Agent role: not set
- Relevant host instructions / project context: not set
- Doitify MCP connection name: doitify (configured in the client, not here)
- Doitify MCP endpoint: https://ai-api.doitify.com/mcp
- Transport / authentication: HTTP (streamable) / OAuth 2.1 (credentials stay in the client)
- Expected agent account: not verified (account name/ID only; never credentials)
- Approved Board IDs: none selected
- Bound Board display name / workspace ID: not selected
- Binding / live access verified on: not yet
- Charter / relevant Doitify document references: not read
- Shared knowledge sync: not started (record pending items and verified references)
- Local knowledge index: .doitify/project-knowledge/README.md
- Task selection: assigned to the connected agent account, within the mission
- Acceptance criteria / reviewer: not set
- Allowed actions: read-only discovery for general operations; after Board selection, routine non-destructive charter/documentation maintenance; within the confirmed mission, factual individual reporting, relevant Task/subtask/Board/direct-chat collaboration and deferred-task capture without separate per-operation approval; all subject to server access and explicit restrictions; other writes need mission authorization
- Review destination: handoff in Task Discussion; do not move unless an existing destination is confirmed
- Completion: never automatically mark a Task complete
- Reporting: required at meaningful progress and session end using existing individual reports under the agent account; one or many daily reports/updates, without duplicate evidence/time
- Reporting timezone / workday: not set; confirm once before workday-based reporting
- Follow-up index: .doitify/follow-ups/README.md (record exact destinations and revisit due replies)
- Plan index: .doitify/plans/README.md (link deferred work to verified Doitify tasks)
- Report evidence / submission index: .doitify/reports/README.md
- Agent helper index: .doitify/agent-scripts/README.md
- Scheduled checks: none configured; use only a real verified permitted facility, otherwise next-session checks
- Monitoring decision: not reviewed; offer once after binding/mission setup via automatic-monitoring
- Monitoring interval / model / run limits: not approved; suggest 10 minutes and a verified low-cost tool-capable model
- Monitoring job / checkpoint reference: none; keep scoped evidence in follow-ups and helpers in agent-scripts
- Monitoring reboot restoration: not approved; record explicit same-job recovery permission with the scheduling decision, never override a user-disabled job
- Work limits: one active task; at most two retries for proven-safe failures

## Session handoff (optional)

Keep only concise task/message/output references and the next step here when
requested. No private transcripts, credentials, chain-of-thought or duplicate
task database. Re-read live Doitify state after a restart.

## Binding and mission maintenance

Save the user-selected Board binding immediately, even while status is not
configured. Use stable IDs, never display names alone. Reuse it next session;
do not list or select other Boards unless the user requests a switch.
Verify live identity/membership every session; an access failure must not silently
change the binding. Mark configured only after the mission is confirmed and
live access is verified. Keep detailed, evolving knowledge in the knowledge
folder rather than growing this settings file into a transcript.
