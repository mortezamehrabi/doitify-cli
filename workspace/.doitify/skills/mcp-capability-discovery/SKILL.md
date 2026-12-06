---
name: mcp-capability-discovery
description: Discover real Doitify MCP tools and schemas before attempting an operation.
---

## Purpose
Separate available tools, authorized operations and supported lifecycle features.

## Trigger
New session, MCP version change, permission error or missing operation.

## Inputs
Approved Board IDs, authenticated client and live MCP tool discovery response.

## Steps
1. Discover the relevant tools and input schemas through the host MCP interface.
   If the client supports tool search, query by the current operation rather
   than loading the entire catalog. Reuse already discovered schemas within
   the session; refresh after a capability or validation error. Do not store
   a second catalog of tool names in project memory.
2. Call `whoami` if present; inspect identity, scope and token expiry.
3. Verify configured Boards with targeted `get_board_overview` reads. Use
   account-wide `list_boards` only for onboarding selection authorized by the
   user's start/setup request under DOITIFY.md (or explicit discovery approval).
   List names/IDs, not other Boards' contents. Reuse an existing saved binding.
4. Inspect `list_columns`, `list_members` and targeted context only when needed.
5. Before writes use `describe_write_action` where relevant; distinguish direct
   REST wrappers from apply-engine operations.
6. Identify missing review, question creation, resume, receipt or Office support.

## Allowed tools
Host MCP discovery; discovered read tools such as `whoami`, `list_boards`,
`list_columns`, `list_members`, `list_write_actions`, `describe_write_action`.

## Output
Capability evidence and permitted next action, with unsupported features explicit.
For a client switching tasks, retain only the relevant capability names and
the observed limitation; do not carry full schemas or raw tool responses
into unrelated context. Never treat a stale discovery result as live access.

## Failure and recovery
Do not invent tool names, routes or statuses. Ask the user to reconnect or
configure missing capabilities; do not fall back to privileged DB access.

## Safety
Annotations are hints. Tool existence and OAuth write scope do not authorize
an action outside the mission. Never probe a write to test access.
