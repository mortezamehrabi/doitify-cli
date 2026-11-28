---
name: checklist-subtask-management
description: Maintain actual task work items without duplicate creation or false completion.
---

## Purpose
Keep checklist and subtask progress faithful to verified work.

## Trigger
Planning task decomposition or recording a completed step.

## Inputs
Current task, existing item IDs, expected result and evidence.

## Steps
1. Fetch current checklist and subtasks; reuse existing items.
2. Create new work only if it is necessary and inside the approved mission.
3. For a verified item, use its stable ID and explicit desired checked value.
4. Re-read the result before claiming success.
5. For subtask review discover the real status contract and required fields.
6. Keep main-task review separate from subtask `Ready`.

## Allowed tools
Discovered `get_task_checklist`, `list_subtasks`, `create_subtask`,
`update_subtask`, `add_checklist_items`, `toggle_checklist_item`,
`update_checklist_item`, `set_subtask_status`; writes require authorization.

## Output
Actual item refs and verified changes, or a proposed decomposition.

## Failure and recovery
If create/tick response is ambiguous, read current items before retry.
Do not repeat a whole successful batch when only some operations failed.

## Safety
The existing checklist tool accepts `checked`; inspect the schema rather than
assuming behavior from its name. No direct task completion as a shortcut.
