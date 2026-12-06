---
name: review-handoff
description: Deliver verified work for human review without automatically completing a task.
---

## Purpose
Distinguish agent delivery from final human acceptance.

## Trigger
Work meets acceptance criteria or a reviewer requests changes.

## Inputs
Task, tests/evidence, limitations, reviewer and human-confirmed destination.

## Steps
1. Review acceptance and connected DOD; report failed/unrun checks honestly.
   Use `quality-improvement` for criterion-level evidence and reusable confirmed feedback.
2. Use `.doitify/templates/handoff.md` for a concise factual result.
3. When the mission permits discussion writes, post one concise handoff through
   existing Task Discussion. Reuse the message reference; do not post duplicates.
4. If the user approved a review destination, re-read columns and verify its ID
   belongs to the Board and is actually the human-approved review destination.
5. Move through existing task tools only if the mission permits it.
   A waiting_for_approval response is NOT a move; humans use the
   existing Approval lifecycle. Never approve it yourself.
6. Otherwise handoff without moving. Track review/rework separately.
7. Save the Task/subtask ID, handoff message ID/time, actual review state/version
   and expected reviewer in `.doitify/follow-ups/`. Keep it watched after handoff,
   even if it leaves the assigned-task list. Use `automatic-monitoring` for
   scheduled checks when enabled; otherwise check on return.
8. If QC requests changes, read the actual feedback and refreshed acceptance/
   assignment before fixing authorized issues. Verify the remediation and hand
   off again with evidence; unclear reasons require a targeted question.
   Never repeatedly resubmit unchanged work or approve your own result.

## Allowed tools
Discovered `get_task`, `list_columns`, `send_task_message` and `move_task`
using the connected account's existing permissions and the approved mission.
Use supported subtask `Ready` only for a subtask.

## Output
Handoff/message ref, evidence, remaining limitations and requested human action.

## Failure and recovery
If move is gated or fails, retain the handoff and report waiting/blocked state.
Do not send another handoff when only a move needs reconciliation.

## Safety
Never call `set_task_complete` by default. Agent delivery is not final acceptance.
A local column ID is not proof of current permission or a valid review mapping.
