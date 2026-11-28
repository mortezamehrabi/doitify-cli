# Agent scripts

Local helpers created by the working agent to improve its Doitify workflow,
not application/project source code. This entire folder is agent/user-owned
and protected from CLI updates. No executable helper ships in the starter.

## Index

No scripts recorded yet. Create helpers only for a real need and reuse existing
host/client facilities first. Add a short description and link for each helper.
Record purpose, inputs/outputs, invocation, required permissions/dependencies,
side effects, validation, related plan/follow-up and any scheduled job ID.

## Safety and execution

- Follow host language/tooling conventions; do not assume every project is code.
- Prefer native MCP tools. Do not invent endpoints, replace MCP authorization,
  bypass permissions or automate browser login/2FA/captcha.
- Never embed credentials, copy token stores, print secrets or save private
  transcripts. Authentication stays in supported secure client mechanisms.
- A generated script is not automatically safe or authorized to execute.
  Inspect/test it; provide dry-run/read-only behavior where possible, bounded
  retries and clear failure/unknown-write handling.
- Do not install dependencies, change OS cron, start persistent processes or
  reach new network targets without required host/user authorization.
- A helper does not create a new task database, queue, agent runtime or scheduler.
  Use existing verified scheduling only under the follow-ups rules.
- Preserve user modifications. When adapting a helper, inspect its current
  content rather than overwriting it with a fresh generated version.

## Distribution boundary

The npm package contains only this public README, never local executable scripts,
credentials or generated helper outputs. Do not add these helpers to bundled
skills/policies/templates.
