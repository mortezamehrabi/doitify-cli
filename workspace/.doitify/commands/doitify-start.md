---
name: doitify-start
description: Start or repair Doitify setup in this workspace
disable-model-invocation: true
---

Run this workflow only on a user request to start or repair Doitify setup,
including when the user explicitly invokes this skill.

Start Doitify in this workspace. Explicitly read the current DOITIFY.md and
.doitify/workflows/Doitify-Config-Guide.md from disk and execute their required
setup reconciliation now. A successful file update or a saved configuration is
not setup evidence. Reuse the saved account, Board and mission. Complete missing
or revised steps and record each verified result or exact blocker. If a viable
monitoring fallback needs permission, ask the user directly before handing off
setup or selecting new work. Resume that step from their answer without requiring
another start request.
