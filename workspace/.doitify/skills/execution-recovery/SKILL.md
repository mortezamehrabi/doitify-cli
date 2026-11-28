---
name: execution-recovery
description: Reconcile interrupted work and ambiguous effects before retrying or safely stopping.
---

## Purpose
Continue from verified state without duplicate effects or overwritten user work.

## Trigger
Every start/continue/resume after interruption or reboot, network timeout, crash,
stale context, conflicting version or partial batch.

## Inputs
Task/Board refs, known operation/message/result refs, concise previous context.

## Steps
1. Read the saved binding/mission and checkpoints first. Reconnect the existing
   MCP if needed, verify live identity/Board, then load `automatic-monitoring`
   to inspect/reuse or reconcile the actual owned job within saved authorization.
   Do not reset the workspace, reselect the Board or recreate healthy scheduling
   because the client/system/VPS restarted. Explicitly disabled jobs stay disabled.
2. Reverify current task state, assignment, review feedback and cancellation.
3. Read actual effects by stable refs; use existing server receipts if exposed.
4. Compare resource versions and human changes before further writes.
5. Retry only proven safe failures within configured limits. Inspect structured
   MCP `outcome`/`retryable` guidance and rate-limit backoff. For an explicitly
   authorized generic plan on a server supporting receipt keys, reuse the same
   `idempotency_key`. Never invent a new key to bypass pending/unknown state.
6. For ambiguous non-idempotent writes, stop and request reconciliation/review.
7. Checkpoint factual next steps and end resources owned by this run.
8. Reload relevant follow-up, plan and report records. Reconcile unknown message,
   task-creation and report outcomes at their original server references before
   retrying; resume due reply checks and preserve pending evidence.
   Continue the next unfinished step rather than replaying completed work or
   every missed scheduler interval.

## Allowed tools
Discovered targeted read tools and supported receipt/run APIs. Never direct DB
access or a fabricated recovery endpoint; Undo needs its own valid permission.

## Output
Verified next step, safely recovered result or an explicit blocked/unknown effect.

## Failure and recovery
Missing durable state or Runner does not justify replaying the entire task.
Request manual continuation with known refs and limits.

## Safety
Legacy completion toggles must not be replayed. Expired Undo, generic apply or
compensation cannot be used to silently bypass conflicts or approvals.
